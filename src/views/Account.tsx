import { useState } from 'preact/hooks';
import { changePassword, me, recovery, saveProfile, toast } from '../store/store';
import { go } from '../ui/primitives';

export function PasswordView() {
  const [a, setA] = useState(''); const [b, setB] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const must = me.value?.mustChange || recovery.value;
  async function submit(e: Event) {
    e.preventDefault(); setErr('');
    if (a.length < 8) return setErr('Use at least 8 characters.');
    if (a !== b) return setErr('The two passwords do not match.');
    setBusy(true);
    const m = await changePassword(a);
    setBusy(false);
    if (m) return setErr(m);
    toast('Password updated.', 'ok');
    go({ v: 'home' });
  }
  return (
    <div class="card" style="max-width:480px">
      {must && <div class="note" style="margin-bottom:12px">This is your first sign-in (or a password reset). Please set a password of your own before continuing.</div>}
      <form onSubmit={submit} class="stack">
        <div class="field"><label>New password</label><input type="password" autocomplete="new-password" required value={a} onInput={(e) => setA((e.target as HTMLInputElement).value)} /></div>
        <div class="field"><label>Confirm new password</label><input type="password" autocomplete="new-password" required value={b} onInput={(e) => setB((e.target as HTMLInputElement).value)} /></div>
        {err && <div class="warnbox">{err}</div>}
        <div class="row"><button class="primary" type="submit" disabled={busy}>Save password</button>{!must && <button type="button" onClick={() => go({ v: 'home' })}>Cancel</button>}</div>
      </form>
    </div>
  );
}

export function AccountView() {
  const u = me.value!;
  const [name, setName] = useState(u.name); const [ini, setIni] = useState(u.initials);
  return (
    <div class="stack" style="max-width:560px">
      <div class="card">
        <h3>Your details</h3>
        <form class="stack" onSubmit={async (e) => { e.preventDefault(); if (await saveProfile({ ...u, name: name.trim(), initials: ini.trim().toUpperCase() })) toast('Saved.', 'ok'); }}>
          <div class="field"><label>Name (as shown on reports)</label><input type="text" required value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} /></div>
          <div class="field"><label>Initials</label><input type="text" required maxLength={8} value={ini} onInput={(e) => setIni((e.target as HTMLInputElement).value)} /></div>
          <dl class="kv"><dt>Email</dt><dd>{u.email}</dd><dt>Role</dt><dd>{u.role === 'admin' ? 'Coordinator' : 'Lecturer'}</dd></dl>
          <div class="row"><button class="primary" type="submit">Save</button><button type="button" onClick={() => go({ v: 'password' })}>Change password</button></div>
        </form>
      </div>
    </div>
  );
}
