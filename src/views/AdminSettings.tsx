import { useEffect, useState } from 'preact/hooks';
import { RUBRIC_DEFAULT, cloneRubric } from '../engine/rubric';
import type { RubricComp } from '../engine/types';
import { sb } from '../lib/supabase';
import { nameOf, rubric, rubricIsCustom, saveRubric, saveSettings, settings, studentById, toast } from '../store/store';
import { confirmDialog, fmtDateTime } from '../ui/primitives';

export function AdminSettings() {
  const [st, setSt] = useState({ ...settings.value });
  const set = (k: string, v: any) => setSt({ ...st, [k]: v });
  return (
    <div class="stack" style="max-width:620px">
      <div class="card"><h3>Course and session</h3>
        <form class="stack" onSubmit={async (e) => { e.preventDefault(); if (await saveSettings({ ...st, cvThreshold: Number(st.cvThreshold) || 10, dueDate: st.dueDate || undefined })) toast('Settings saved.', 'ok'); }}>
          <div class="field"><label>Course</label><input type="text" value={st.course} onInput={(e) => set('course', (e.target as HTMLInputElement).value)} /></div>
          <div class="field"><label>Session</label><input type="text" value={st.session} onInput={(e) => set('session', (e.target as HTMLInputElement).value)} /></div>
          <div class="field"><label>Coordinator (name on reports and emails)</label><input type="text" value={st.coordinator} onInput={(e) => set('coordinator', (e.target as HTMLInputElement).value)} /></div>
          <div class="grid2">
            <div class="field"><label>CV threshold for moderation (%)</label><input type="number" min={1} max={50} value={st.cvThreshold} onInput={(e) => set('cvThreshold', Number((e.target as HTMLInputElement).value))} /></div>
            <div class="field"><label>Assessment due date</label><input type="date" value={st.dueDate || ''} onInput={(e) => set('dueDate', (e.target as HTMLInputElement).value)} /><span class="small muted">After this date lecturers cannot enter or edit marks unless you unlock. Enforced by the database, not only the screen.</span></div>
          </div>
          <div class="row"><button class="primary" type="submit">Save</button></div>
        </form>
      </div>
      <div class="card"><h3>Handover</h3>
        <p class="small">The Supabase project, the hosting account and the coordinator login should all belong to the programme's FYP mailbox, not to a person. To hand over: give the next coordinator that mailbox, make their personal account a coordinator under Lecturers, and remove coordinator rights from the outgoing person. Marks, lecturers and the audit log stay in place.</p>
      </div>
    </div>
  );
}

export function AdminRubric() {
  const [r, setR] = useState<RubricComp[]>(cloneRubric(rubric.value));
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (!dirty) setR(cloneRubric(rubric.value)); }, [rubric.value]);
  const upd = (ci: number, patch: Partial<RubricComp>) => { const n = cloneRubric(r); Object.assign(n[ci], patch); setR(n); setDirty(true); };
  const updA = (ci: number, ai: number, patch: any) => { const n = cloneRubric(r); Object.assign(n[ci].attrs[ai], patch); setR(n); setDirty(true); };
  const total = r.reduce((p, c) => p + (Number(c.pct) || 0), 0);
  async function save() {
    if (total !== 100) { toast(`Component percentages must total 100 (now ${total}).`, 'error'); return; }
    if (r.some((c) => c.attrs.some((a) => !(Number(a.w) > 0)))) { toast('Every attribute needs a weight above 0.', 'error'); return; }
    if (await saveRubric(r)) { setDirty(false); toast('Rubric saved. Existing marks keep their values; percentages are recalculated.', 'ok'); }
  }
  return (
    <div class="stack redit">
      <div class="row between">
        <div class="small muted">Edit wording, weights, band descriptors and component percentages; add or remove attributes. Component codes are fixed because the compilation and CLO columns depend on them. Attributes are marked 0 to 4 and multiplied by the weight. Component total ÷ max × percentage gives the component mark. {rubricIsCustom.value ? 'A customised rubric is in use.' : 'The built-in NN00306 2026/2027 rubric is in use.'} Percentages now total <b style={{ color: total === 100 ? 'var(--ok)' : 'var(--bad)' }}>{total}</b>.</div>
        <div class="row">
          <button class="danger" onClick={async () => { if (await confirmDialog('Replace the rubric with the built-in default? Marks already entered keep their values.', { ok: 'Reset', danger: true })) { await saveRubric(null); setR(cloneRubric(RUBRIC_DEFAULT)); setDirty(false); } }}>Reset to default</button>
          <button class="primary" disabled={!dirty} onClick={() => void save()}>Save rubric</button>
        </div>
      </div>
      {r.map((c, ci) => (
        <div class="comp" key={c.id}>
          <div class="head">
            <div class="field"><label>Code</label><input type="text" value={c.id} disabled /></div>
            <div class="field"><label>Title</label><input type="text" value={c.title_en} onInput={(e) => upd(ci, { title_en: (e.target as HTMLInputElement).value })} /></div>
            <div class="field"><label>CLO text</label><input type="text" value={c.clo_text_en} onInput={(e) => upd(ci, { clo_text_en: (e.target as HTMLInputElement).value })} /></div>
            <div class="field"><label>%</label><input type="number" min={0} max={100} value={c.pct} onInput={(e) => upd(ci, { pct: Number((e.target as HTMLInputElement).value) })} /></div>
          </div>
          {c.attrs.map((a, ai) => (
            <div class="arow" key={a.id}>
              <div class="field"><label>ID</label><input type="text" value={a.id} disabled /></div>
              <div class="field"><label>Attribute</label><textarea value={a.text_en} onInput={(e) => updA(ci, ai, { text_en: (e.target as HTMLTextAreaElement).value })} /></div>
              <div class="field"><label>Weight</label><input type="number" min={0.5} step={0.5} value={a.w} onInput={(e) => updA(ci, ai, { w: Number((e.target as HTMLInputElement).value) })} /></div>
              <div><label>&nbsp;</label><button type="button" class="sm danger" title="Remove attribute" disabled={c.attrs.length <= 1} onClick={async () => { if (await confirmDialog(`Remove attribute ${a.id}? Marks already entered for it will no longer count.`, { ok: 'Remove', danger: true })) { const n = cloneRubric(r); n[ci].attrs.splice(ai, 1); n[ci].attrs.forEach((x, k) => { x.id = `${c.id}.${k + 1}`; }); setR(n); setDirty(true); } }}>✕</button></div>
              <div class="d4">{[0, 1, 2, 3].map((i) => <div class="field" key={i}><label>{['Very weak', 'Weak', 'Satisfactory', 'Good'][i]}</label><textarea value={a.d_en[i]} onInput={(e) => { const d = [...a.d_en] as any; d[i] = (e.target as HTMLTextAreaElement).value; updA(ci, ai, { d_en: d }); }} /></div>)}</div>
            </div>
          ))}
          <div class="foot"><span class="small muted">Max raw {c.attrs.reduce((p, a) => p + (Number(a.w) || 0) * 4, 0)} → {c.pct}%</span>
            <button type="button" class="sm" onClick={() => { const n = cloneRubric(r); n[ci].attrs.push({ id: `${c.id}.${c.attrs.length + 1}`, w: 1, text_en: '', d_en: ['', '', '', ''] }); setR(n); setDirty(true); }}>+ Add attribute</button></div>
        </div>
      ))}
    </div>
  );
}

export function AdminAudit() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => { void (async () => { const { data, error } = await sb.from('assessment_log').select('*').order('at', { ascending: false }).limit(500); if (error) toast(error.message, 'error'); setRows(data || []); setLoading(false); })(); }, []);
  return (
    <div class="card">
      <p class="small muted" style="margin-bottom:10px">Every insert, update and delete on marks, recorded by the database. Latest 500 entries.</p>
      {loading ? <p class="muted">Loading…</p> : (
        <div class="tablewrap" style="max-height:70vh;overflow:auto"><table><thead><tr><th>When</th><th>Who</th><th>Student</th><th>Role</th><th>Action</th><th>Status</th></tr></thead><tbody>
          {rows.map((r) => <tr key={r.id}><td class="small">{fmtDateTime(r.at)}</td><td>{nameOf(r.actor) || <span class="muted">system</span>}</td><td>{studentById.value[r.student_id]?.name || r.student_id}</td><td>{r.role}</td><td class="small">{r.action}</td><td class="small">{r.old_status || '–'} → {r.new_status || '–'}</td></tr>)}
          {!rows.length && <tr><td colSpan={6} class="muted">No entries yet.</td></tr>}
        </tbody></table></div>)}
    </div>
  );
}
