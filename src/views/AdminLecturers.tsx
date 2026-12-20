import { useState } from 'preact/hooks';
import type { Profile } from '../engine/types';
import { adminUsers, makePassword, refreshPeople } from '../store/admin';
import { me, pendingFor, profiles, saveProfile, students, toast } from '../store/store';
import { Chip, closeModal, confirmDialog, openModal } from '../ui/primitives';

function initialsFrom(name: string): string {
  const w = name.replace(/^(dr\.?|prof\.?|pm|ts\.?|en\.?|pn\.?|cik)\s+/gi, '').replace('@', ' ').split(/\s+/).filter((x) => x && !/^(binti|bin|a\/l|a\/p|anak|@)$/i.test(x));
  return w.map((x) => x[0]).join('').slice(0, 5).toUpperCase();
}

function CreateForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [ini, setIni] = useState(''); const [role, setRole] = useState<'lecturer' | 'admin'>('lecturer');
  const [pw, setPw] = useState(makePassword()); const [busy, setBusy] = useState(false); const [done, setDone] = useState<string | null>(null);
  async function submit(e: Event) {
    e.preventDefault(); setBusy(true);
    const err = await adminUsers({ action: 'create', email, name, initials: ini || initialsFrom(name), role, password: pw });
    setBusy(false);
    if (err) { toast(err, 'error'); return; }
    setDone(pw); await refreshPeople(); onDone();
  }
  if (done) return <div class="stack"><div class="lock">Account created for {email}.</div><p>Temporary password (give this to the lecturer; they must change it at first sign-in):</p><div class="card tight" style="font-family:monospace;font-size:1.2rem;letter-spacing:.05em">{done}</div>
    <div class="row" style="justify-content:flex-end"><button onClick={() => { void navigator.clipboard?.writeText(`Nutrition FYP2 Marks\n${location.origin}${location.pathname}\nEmail: ${email}\nTemporary password: ${done}`); toast('Copied.', 'ok'); }}>Copy sign-in details</button><button class="primary" onClick={closeModal}>Close</button></div></div>;
  return (
    <form class="stack" onSubmit={submit}>
      <div class="field"><label>Full name with title</label><input type="text" required value={name} onInput={(e) => { const v = (e.target as HTMLInputElement).value; setName(v); if (!ini) setIni(''); }} /></div>
      <div class="grid2"><div class="field"><label>UMS email</label><input type="email" required value={email} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} /></div>
        <div class="field"><label>Initials (as in the master workbook)</label><input type="text" maxLength={8} value={ini} placeholder={initialsFrom(name)} onInput={(e) => setIni((e.target as HTMLInputElement).value.toUpperCase())} /></div></div>
      <div class="grid2"><div class="field"><label>Role</label><select value={role} onChange={(e) => setRole((e.target as HTMLSelectElement).value as any)}><option value="lecturer">Lecturer (assessor)</option><option value="admin">Coordinator</option></select></div>
        <div class="field"><label>Temporary password</label><div class="row" style="flex-wrap:nowrap"><input type="text" required minLength={8} value={pw} onInput={(e) => setPw((e.target as HTMLInputElement).value)} /><button type="button" class="sm" onClick={() => setPw(makePassword())}>New</button></div></div></div>
      <div class="row" style="justify-content:flex-end"><button type="button" onClick={closeModal}>Cancel</button><button class="primary" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button></div>
    </form>
  );
}

function BulkForm({ onDone }: { onDone: () => void }) {
  const [text, setText] = useState(''); const [pw, setPw] = useState(makePassword()); const [log, setLog] = useState<string[]>([]); const [busy, setBusy] = useState(false);
  const rows = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const p = (l.includes('\t') ? l.split('\t') : l.split(/,|;/)).map((x) => x.trim().replace(/^"|"$/g, ''));
    let name = p[0] || '', initials = '', email = '';
    p.slice(1).forEach((x) => { if (/@/.test(x)) email = x.toLowerCase(); else if (!initials) initials = x.toUpperCase(); });
    if (!initials) initials = initialsFrom(name);
    const status = !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? 'bad' : profiles.value.some((u) => u.email.toLowerCase() === email) ? 'exists' : 'ok';
    return { name, initials, email, status };
  }).filter((r) => r.name && !/^(name|nama)$/i.test(r.name));
  async function run() {
    setBusy(true); const out: string[] = [];
    for (const r of rows.filter((x) => x.status === 'ok')) {
      const err = await adminUsers({ action: 'create', email: r.email, name: r.name, initials: r.initials, role: 'lecturer', password: pw });
      out.push(`${err ? '✕' : '✓'} ${r.email}${err ? ' · ' + err : ''}`); setLog([...out]);
    }
    setBusy(false); await refreshPeople(); onDone();
  }
  return (
    <div class="stack">
      <p class="small">One lecturer per line: name, initials (optional), email. All accounts get the same temporary password and must change it at first sign-in.</p>
      <textarea rows={6} value={text} placeholder={'Dr. Khor Ban Hock\tKBH\tkhorbanhock@ums.edu.my'} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
      <div class="field" style="max-width:300px"><label>Temporary password for all</label><input type="text" minLength={8} value={pw} onInput={(e) => setPw((e.target as HTMLInputElement).value)} /></div>
      {rows.length > 0 && <div class="tablewrap" style="max-height:30vh;overflow:auto"><table><thead><tr><th>Name</th><th>Initials</th><th>Email</th><th></th></tr></thead><tbody>
        {rows.map((r, i) => <tr key={i}><td>{r.name}</td><td>{r.initials}</td><td>{r.email}</td><td>{r.status === 'ok' ? <Chip kind="submitted">new</Chip> : r.status === 'exists' ? <Chip kind="info">exists</Chip> : <Chip kind="semak">invalid email</Chip>}</td></tr>)}
      </tbody></table></div>}
      {log.length > 0 && <div class="card tight small" style="font-family:monospace">{log.map((l, i) => <div key={i}>{l}</div>)}</div>}
      <div class="row" style="justify-content:flex-end"><button onClick={closeModal}>Close</button><button class="primary" disabled={busy || !rows.some((r) => r.status === 'ok')} onClick={() => void run()}>{busy ? 'Creating…' : `Create ${rows.filter((r) => r.status === 'ok').length} accounts`}</button></div>
    </div>
  );
}

function PasswordForm({ u }: { u: Profile }) {
  const [pw, setPw] = useState(makePassword()); const [busy, setBusy] = useState(false);
  return (
    <div class="stack">
      <p class="small">Set a new temporary password for <b>{u.name}</b>. They will be asked to change it at next sign-in.</p>
      <div class="row" style="flex-wrap:nowrap"><input type="text" minLength={8} value={pw} onInput={(e) => setPw((e.target as HTMLInputElement).value)} /><button class="sm" onClick={() => setPw(makePassword())}>New</button></div>
      <div class="row" style="justify-content:flex-end"><button onClick={closeModal}>Cancel</button><button class="primary" disabled={busy} onClick={async () => { setBusy(true); const err = await adminUsers({ action: 'set_password', id: u.id, password: pw }); setBusy(false); if (err) return toast(err, 'error'); void navigator.clipboard?.writeText(`Nutrition FYP2 Marks\n${location.origin}${location.pathname}\nEmail: ${u.email}\nTemporary password: ${pw}`); toast('Password set and sign-in details copied to clipboard.', 'ok'); closeModal(); await refreshPeople(); }}>Set password</button></div>
    </div>
  );
}

function EditForm({ u }: { u: Profile }) {
  const [name, setName] = useState(u.name); const [ini, setIni] = useState(u.initials);
  return (
    <form class="stack" onSubmit={async (e) => { e.preventDefault(); if (await saveProfile({ ...u, name: name.trim(), initials: ini.trim().toUpperCase() })) { closeModal(); toast('Saved.', 'ok'); } }}>
      <div class="field"><label>Name</label><input type="text" required value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} /></div>
      <div class="field"><label>Initials</label><input type="text" required maxLength={8} value={ini} onInput={(e) => setIni((e.target as HTMLInputElement).value)} /></div>
      <dl class="kv"><dt>Email</dt><dd>{u.email}</dd></dl>
      <div class="row" style="justify-content:flex-end"><button type="button" onClick={closeModal}>Cancel</button><button class="primary" type="submit">Save</button></div>
    </form>
  );
}

export function AdminLecturers() {
  const [, bump] = useState(0);
  const list = profiles.value;
  return (
    <div class="stack">
      <div class="row">
        <button class="primary" onClick={() => openModal(<CreateForm onDone={() => bump((n) => n + 1)} />, { title: 'Add lecturer account' })}>+ Add lecturer</button>
        <button onClick={() => openModal(<BulkForm onDone={() => bump((n) => n + 1)} />, { title: 'Add several lecturers', wide: true })}>⬆ Add several</button>
      </div>
      <div class="note small">Accounts are created here by the coordinator; lecturers cannot register themselves. Give each lecturer their email and temporary password; the app forces a password change at first sign-in. Use "Set password" if someone forgets theirs.</div>
      <div class="tablewrap"><table><thead><tr><th>Lecturer</th><th>Initials</th><th>Email</th><th>Role</th><th class="num">Assigned</th><th class="num">Pending</th><th></th></tr></thead><tbody>
        {list.map((u) => { const all = students.value.filter((s) => [s.sv, s.e1, s.e2, s.e3].includes(u.id)).length; const p = pendingFor(u.id).length; const self = u.id === me.value?.id; return (
          <tr key={u.id}>
            <td><b>{u.name}</b>{self && <span class="small muted"> (you)</span>}{u.mustChange && <div><Chip kind="draft">temporary password</Chip></div>}</td><td>{u.initials}</td><td class="small">{u.email}</td>
            <td><Chip kind={u.role === 'admin' ? 'role-ADMIN' : 'none'}>{u.role === 'admin' ? 'Coordinator' : 'Lecturer'}</Chip></td>
            <td class="num">{all}</td><td class="num">{p || ''}</td>
            <td><div class="row" style="gap:6px">
              <button class="sm" onClick={() => openModal(<EditForm u={u} />, { title: 'Edit lecturer' })}>Edit</button>
              <button class="sm" onClick={() => openModal(<PasswordForm u={u} />, { title: 'Set password' })}>Set password</button>
              {!self && <button class="sm" onClick={async () => { const toAdmin = u.role !== 'admin'; if (!(await confirmDialog(toAdmin ? `Make ${u.name} a coordinator? They will see and be able to change all marks and settings.` : `Remove coordinator rights from ${u.name}?`, { ok: toAdmin ? 'Make coordinator' : 'Remove rights' }))) return; const err = await adminUsers({ action: 'set_role', id: u.id, role: toAdmin ? 'admin' : 'lecturer' }); if (err) toast(err, 'error'); else await refreshPeople(); }}>{u.role === 'admin' ? 'Remove coordinator' : 'Make coordinator'}</button>}
              {!self && !all && <button class="sm danger" onClick={async () => { if (!(await confirmDialog(`Delete the account of ${u.name}?`, { ok: 'Delete', danger: true }))) return; const err = await adminUsers({ action: 'delete', id: u.id }); if (err) toast(err, 'error'); else { toast('Account deleted.', 'ok'); await refreshPeople(); } }}>Delete</button>}
            </div></td>
          </tr>); })}
      </tbody></table></div>
    </div>
  );
}
