import { useState } from 'preact/hooks';
import type { Student } from '../engine/types';
import { vivaMail } from '../store/actions';
import { deleteStudent, initOf, notify, profiles, saveStudent, saveStudents, students, toast, uid } from '../store/store';
import { Chip, closeModal, confirmDialog, go, openModal } from '../ui/primitives';

function LectSelect({ value, onChange, allowNone = true }: { value: string | null; onChange: (v: string | null) => void; allowNone?: boolean }) {
  return <select value={value || ''} onChange={(e) => onChange((e.target as HTMLSelectElement).value || null)}>
    {allowNone && <option value="">Not assigned</option>}
    {profiles.value.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.initials})</option>)}
  </select>;
}

function blank(): Student {
  return { id: uid(), matric: '', name: '', title: '', sv: null, e1: null, e2: null, e3: null, avgSet: null, vivaDate: null, vivaTime: null, vivaVenue: null, late: 0, moderation: null };
}

function StudentForm({ s0, isNew }: { s0: Student; isNew: boolean }) {
  const [s, setS] = useState<Student>({ ...s0 });
  const set = (k: keyof Student, v: any) => setS({ ...s, [k]: v });
  async function submit(e: Event) {
    e.preventDefault();
    if (s.sv && (s.sv === s.e1 || s.sv === s.e2)) { toast('The supervisor cannot also be an examiner.', 'error'); return; }
    if (s.e1 && s.e1 === s.e2) { toast('Examiner 1 and Examiner 2 must be different.', 'error'); return; }
    if (isNew && students.value.some((x) => x.matric.toLowerCase() === s.matric.trim().toLowerCase())) { toast('A student with this matric number already exists.', 'error'); return; }
    if (await saveStudent({ ...s, matric: s.matric.trim().toUpperCase(), name: s.name.trim(), title: s.title.trim() })) { closeModal(); toast('Student saved.', 'ok'); }
  }
  return (
    <form class="stack" onSubmit={submit}>
      <div class="grid2"><div class="field"><label>Matric no.</label><input type="text" required value={s.matric} onInput={(e) => set('matric', (e.target as HTMLInputElement).value)} /></div>
        <div class="field"><label>Name</label><input type="text" required value={s.name} onInput={(e) => set('name', (e.target as HTMLInputElement).value)} /></div></div>
      <div class="field"><label>Project title</label><input type="text" value={s.title} onInput={(e) => set('title', (e.target as HTMLInputElement).value)} /></div>
      <div class="grid3">
        <div class="field"><label>Supervisor (SV)</label><LectSelect value={s.sv} onChange={(v) => set('sv', v)} /></div>
        <div class="field"><label>Examiner 1</label><LectSelect value={s.e1} onChange={(v) => set('e1', v)} /></div>
        <div class="field"><label>Examiner 2</label><LectSelect value={s.e2} onChange={(v) => set('e2', v)} /></div>
        <div class="field"><label>Examiner 3 (if appointed)</label><LectSelect value={s.e3} onChange={(v) => set('e3', v)} /></div>
      </div>
      <div class="grid3">
        <div class="field"><label>Viva date</label><input type="date" value={s.vivaDate || ''} onInput={(e) => set('vivaDate', (e.target as HTMLInputElement).value || null)} /></div>
        <div class="field"><label>Viva time</label><input type="time" value={s.vivaTime || ''} onInput={(e) => set('vivaTime', (e.target as HTMLInputElement).value || null)} /></div>
        <div class="field"><label>Venue</label><input type="text" value={s.vivaVenue || ''} onInput={(e) => set('vivaVenue', (e.target as HTMLInputElement).value || null)} /></div>
        <div class="field"><label>Late penalty (marks)</label><input type="number" min={0} step={0.5} value={s.late || ''} onInput={(e) => set('late', Number((e.target as HTMLInputElement).value) || 0)} /></div>
      </div>
      <div class="row" style="justify-content:flex-end"><button type="button" onClick={closeModal}>Cancel</button><button class="primary" type="submit">Save</button></div>
    </form>
  );
}

function matchLecturer(txt: string): { txt: string; id: string | null } {
  const t = (txt || '').trim(); if (!t) return { txt: '', id: null };
  const low = t.toLowerCase();
  const hit = profiles.value.find((p) => p.initials.toLowerCase() === low || p.email.toLowerCase() === low || p.name.toLowerCase() === low)
    || profiles.value.find((p) => p.name.toLowerCase().includes(low) || low.includes(p.name.toLowerCase().replace(/^(dr|prof|pm)\.?\s+/i, '')));
  return { txt: t, id: hit?.id || null };
}

const HEADERS: Record<string, string[]> = {
  matric: ['matric', 'matric no', 'no matrik', 'no. matrik', 'no pelajar', 'no. pelajar', 'student id'],
  name: ['student name', 'name', 'nama', 'nama pelajar'],
  title: ['fyp title', 'title', 'tajuk', 'project title'],
  sv: ['supervisor', 'supervisor (initials)', 'sv', 'penyelia'],
  e1: ['examiner 1', 'examiner 1 (initials)', 'e1', 'pemeriksa 1'],
  e2: ['examiner 2', 'examiner 2 (initials)', 'e2', 'pemeriksa 2'],
};
function mapHeaders(h: string[]): Record<string, number> | null {
  const idx: Record<string, number> = {};
  h.forEach((x, i) => { const k = x.trim().toLowerCase().replace(/\s+/g, ' '); for (const [key, names] of Object.entries(HEADERS)) if (idx[key] === undefined && names.includes(k)) idx[key] = i; });
  return idx.matric !== undefined && idx.name !== undefined ? idx : null;
}

type ImpRow = { matric: string; name: string; title: string; sv: ReturnType<typeof matchLecturer>; e1: ReturnType<typeof matchLecturer>; e2: ReturnType<typeof matchLecturer>; exists: Student | undefined; problem?: string };

function ImportForm() {
  const [grid, setGrid] = useState<string[][]>([]);
  const [update, setUpdate] = useState(false);
  const [src, setSrc] = useState('');
  const rows = parse(grid);
  function parse(g: string[][]): ImpRow[] {
    if (!g.length) return [];
    const header = g[0].map((x) => String(x ?? ''));
    let idx = mapHeaders(header);
    let body = g.slice(1);
    if (!idx) { // no recognisable header: assume the template order
      idx = { matric: 0, name: 1, title: 2, sv: 3, e1: 4, e2: 5 };
      body = /^[A-Z]{2}\d/i.test(header[0] || '') ? g : g.slice(1);
    }
    const out: ImpRow[] = [];
    for (const r of body) {
      const c = (k: string) => (idx![k] === undefined ? '' : String(r[idx![k]] ?? '').trim());
      const matric = c('matric').toUpperCase(); const name = c('name');
      if (!matric && !name) continue;
      if (/EXAMPLE/i.test(name) || matric === 'BN23110001' && /EXAMPLE/i.test(name)) continue;
      const row: ImpRow = { matric, name, title: c('title'), sv: matchLecturer(c('sv')), e1: matchLecturer(c('e1')), e2: matchLecturer(c('e2')), exists: students.value.find((s) => s.matric.toLowerCase() === matric.toLowerCase()) };
      if (!matric || !name) row.problem = 'Matric and name are required';
      else if (row.sv.id && (row.sv.id === row.e1.id || row.sv.id === row.e2.id)) row.problem = 'Supervisor is also an examiner';
      else if (row.e1.id && row.e1.id === row.e2.id) row.problem = 'Examiner 1 and 2 are the same';
      out.push(row);
    }
    return out;
  }
  async function onFile(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return;
    const XLSX = await import('xlsx');
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
    const name = wb.SheetNames.find((n) => /student/i.test(n)) || wb.SheetNames[0];
    const aoa = XLSX.utils.sheet_to_json<string[]>(wb.Sheets[name], { header: 1, raw: false, defval: '' });
    setGrid(aoa.filter((r) => r.some((x) => String(x).trim()))); setSrc(f.name + ' (sheet ' + name + ')');
  }
  function onPaste(text: string) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    setGrid(lines.map((l) => (l.includes('\t') ? l.split('\t') : l.split(/,|;/)).map((x) => x.trim().replace(/^"|"$/g, ''))));
    setSrc('pasted text');
  }
  async function doImport() {
    const todo = rows.filter((r) => !r.problem && (!r.exists || update));
    const list: Student[] = todo.map((r) => r.exists
      ? { ...r.exists, name: r.name, title: r.title || r.exists.title, sv: r.sv.txt ? r.sv.id : r.exists.sv, e1: r.e1.txt ? r.e1.id : r.exists.e1, e2: r.e2.txt ? r.e2.id : r.exists.e2 }
      : { ...blank(), matric: r.matric, name: r.name, title: r.title, sv: r.sv.id, e1: r.e1.id, e2: r.e2.id });
    if (!list.length) { toast('Nothing to import.', 'error'); return; }
    if (await saveStudents(list)) { closeModal(); toast(`${list.filter((s) => !todo.find((r) => r.exists && r.exists.id === s.id)).length} added, ${todo.filter((r) => r.exists).length} updated.`, 'ok'); }
  }
  const cell = (m: { txt: string; id: string | null }) => m.txt ? (m.id ? <Chip kind="submitted">{initOf(m.id)}</Chip> : <Chip kind="semak" title="Not matched to a lecturer; assign in the app after import">{m.txt} · unmatched</Chip>) : <span class="muted">–</span>;
  const nNew = rows.filter((r) => !r.problem && !r.exists).length, nUpd = rows.filter((r) => !r.problem && r.exists).length, nBad = rows.filter((r) => r.problem).length;
  return (
    <div class="stack">
      <div class="row between"><p class="small" style="max-width:560px">Upload the Excel template (Matric No, Student Name, FYP Title, Supervisor, Examiner 1, Examiner 2; initials as in the Lecturers sheet) or paste rows from a spreadsheet. Download the template first so the format matches; it also contains the current list, so you can edit and re-upload it.</p>
        <button class="sm" onClick={() => void import('../export/xlsx').then((m) => m.exportStudentTemplate())}>⬇ Download template</button></div>
      <div class="row"><input type="file" accept=".xlsx,.xls,.csv" onChange={onFile} />{src && <span class="small muted">{src}</span>}</div>
      <textarea rows={4} placeholder={'Or paste rows here: matric, name, title, SV, E1, E2'} onInput={(e) => onPaste((e.target as HTMLTextAreaElement).value)} />
      {rows.length > 0 && <>
        <div class="tablewrap" style="max-height:40vh;overflow:auto"><table><thead><tr><th>Matric</th><th>Name</th><th>Title</th><th>SV</th><th>E1</th><th>E2</th><th></th></tr></thead><tbody>
          {rows.map((r, i) => <tr key={i}><td>{r.matric}</td><td>{r.name}</td><td class="small">{r.title}</td><td>{cell(r.sv)}</td><td>{cell(r.e1)}</td><td>{cell(r.e2)}</td>
            <td>{r.problem ? <Chip kind="semak">{r.problem}</Chip> : r.exists ? <Chip kind="info">{update ? 'will update' : 'exists, skipped'}</Chip> : <Chip kind="submitted">new</Chip>}</td></tr>)}
        </tbody></table></div>
        <label class="row" style="gap:6px;margin:0"><input type="checkbox" style="width:auto" checked={update} onChange={(e) => setUpdate((e.target as HTMLInputElement).checked)} /> Update students that already exist (name, title and assessors from the file; marks are kept)</label>
        <p class="small muted">{nNew} new · {nUpd} existing · {nBad} with problems (skipped)</p>
      </>}
      <div class="row" style="justify-content:flex-end"><button onClick={closeModal}>Cancel</button><button class="primary" disabled={!(nNew || (update && nUpd))} onClick={() => void doImport()}>Import {nNew + (update ? nUpd : 0)}</button></div>
    </div>
  );
}

export function AdminStudents() {
  const [q, setQ] = useState('');
  const list = students.value.filter((s) => !q || (s.name + ' ' + s.matric + ' ' + s.title).toLowerCase().includes(q.toLowerCase()));
  return (
    <div class="stack">
      <div class="row between">
        <div class="row"><button class="primary" onClick={() => openModal(<StudentForm s0={blank()} isNew />, { title: 'Add student', wide: true })}>+ Add student</button><button onClick={() => openModal(<ImportForm />, { title: 'Import students', wide: true })}>⬆ Import list</button></div>
        <input type="text" placeholder="Search" value={q} style="max-width:260px" onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
      </div>
      <div class="tablewrap"><table><thead><tr><th>Matric</th><th>Student</th><th>SV</th><th>E1</th><th>E2</th><th>E3</th><th>Viva</th><th class="num">Late</th><th></th></tr></thead><tbody>
        {list.map((s) => <tr key={s.id}>
          <td>{s.matric}</td><td><b>{s.name}</b><div class="small muted">{s.title}</div></td>
          <td>{initOf(s.sv) || <span class="muted">–</span>}</td><td>{initOf(s.e1) || <span class="muted">–</span>}</td><td>{initOf(s.e2) || <span class="muted">–</span>}</td><td>{initOf(s.e3) || <span class="muted">–</span>}</td>
          <td class="small">{s.vivaDate || <span class="muted">–</span>}</td><td class="num">{s.late || ''}</td>
          <td><div class="row" style="gap:6px">
            <button class="sm" onClick={() => openModal(<StudentForm s0={s} isNew={false} />, { title: 'Edit student', wide: true })}>Edit</button>
            <button class="sm" onClick={() => go({ v: 'student', sid: s.id })}>Marks</button>
            <button class="sm danger" onClick={async () => { if (await confirmDialog(`Delete ${s.name} and all marks entered for this student? This cannot be undone.`, { ok: 'Delete', danger: true, typed: 'DELETE' })) await deleteStudent(s.id); }}>Delete</button>
          </div></td>
        </tr>)}
        {!list.length && <tr><td colSpan={9} class="muted">No students.</td></tr>}
      </tbody></table></div>
    </div>
  );
}

export function AdminViva() {
  const list = students.value.slice().sort((a, b) => ((a.vivaDate || '9') + (a.vivaTime || '')) > ((b.vivaDate || '9') + (b.vivaTime || '')) ? 1 : -1);
  const [draft, setDraft] = useState<Record<string, Partial<Student>>>({});
  const val = (s: Student, k: 'vivaDate' | 'vivaTime' | 'vivaVenue') => (draft[s.id]?.[k] !== undefined ? draft[s.id]![k] : s[k]) || '';
  const edit = (s: Student, k: 'vivaDate' | 'vivaTime' | 'vivaVenue', v: string) => setDraft({ ...draft, [s.id]: { ...(draft[s.id] || {}), [k]: v || null } });
  async function save(s: Student) {
    const d = draft[s.id]; if (!d) return;
    if (await saveStudent({ ...s, ...d })) { const n = { ...draft }; delete n[s.id]; setDraft(n); }
  }
  async function notifyPanel(s: Student) {
    for (const id of [s.sv, s.e1, s.e2, s.e3]) if (id) await notify(id, 'viva', s.id);
    window.open(vivaMail(s), '_self');
  }
  const dirtyCount = Object.keys(draft).length;
  return (
    <div class="stack">
      <div class="row between"><p class="small muted">Set the viva date, time and venue for each student. Changes save when you press Save on the row, or Save all.</p>{dirtyCount > 0 && <button class="primary" onClick={async () => { for (const s of list) if (draft[s.id]) await save(s); }}>Save all ({dirtyCount})</button>}</div>
      <div class="tablewrap"><table><thead><tr><th>Date</th><th>Time</th><th>Venue</th><th>Student</th><th>Panel</th><th></th></tr></thead><tbody>
        {list.map((s) => <tr key={s.id}>
          <td><input type="date" value={val(s, 'vivaDate')} style="width:150px" onInput={(e) => edit(s, 'vivaDate', (e.target as HTMLInputElement).value)} /></td>
          <td><input type="time" value={val(s, 'vivaTime')} style="width:110px" onInput={(e) => edit(s, 'vivaTime', (e.target as HTMLInputElement).value)} /></td>
          <td><input type="text" value={val(s, 'vivaVenue')} style="min-width:160px" onInput={(e) => edit(s, 'vivaVenue', (e.target as HTMLInputElement).value)} /></td>
          <td><b>{s.name}</b><div class="small muted">{s.matric}</div></td>
          <td class="small">SV {initOf(s.sv)} · E1 {initOf(s.e1)} · E2 {initOf(s.e2)}{s.e3 ? ` · E3 ${initOf(s.e3)}` : ''}</td>
          <td><div class="row" style="gap:6px">{draft[s.id] ? <button class="sm primary" onClick={() => void save(s)}>Save</button> : s.vivaDate ? <button class="sm" onClick={() => void notifyPanel(s)}>✉ Notify panel</button> : null}</div></td>
        </tr>)}
      </tbody></table></div>
    </div>
  );
}
