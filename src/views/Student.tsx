import { useState } from 'preact/hooks';
import { avgSetOf, compPct, compRaw, fmt2, isDefaultAvg, markValue, sumNZ } from '../engine/compile';
import { LPPA, MASTER_LABEL, ROLE_COMPS } from '../engine/rubric';
import type { Role, Student } from '../engine/types';
import { ROLE_LABEL, e3Mail } from '../store/actions';
import { assessmentOf, assessorOf, compileStudent, comps, initOf, isAdmin, me, nameOf, notify, profiles, rubric, saveStudent, settings, statusOf, studentById, toast } from '../store/store';
import { Chip, RoleChip, StatusChip, closeModal, confirmDialog, go, openModal } from '../ui/primitives';
import { Logos } from './Login';

export function StudentView({ sid }: { sid: string }) {
  const s = studentById.value[sid];
  if (!s) return <div class="card">Student not found.</div>;
  const admin = isAdmin.value;
  const isSV = s.sv === me.value?.id;
  if (!admin && !isSV) return <div class="card">Only the supervisor and the coordinator can see all marks for a student.</div>;
  const c = compileStudent(s);
  const roles: Role[] = s.e3 ? ['E1', 'E2', 'E3', 'SV'] : ['E1', 'E2', 'SV'];
  return (
    <div class="stack">
      <div class="row between noprint">
        <button class="ghost" onClick={() => go({ v: admin ? 'adm-compile' : 'home' })}>← Back</button>
        <div class="row">
          <button class="sm" onClick={() => go({ v: 'print', sid: s.id, role: 'ALL' })}>🖨 Print all</button>
          {admin && <><button class="sm" onClick={() => openModal(<ModerationForm s={s} />, { title: 'Moderation', wide: true })}>Moderate</button>
            <button class="sm" onClick={() => openModal(<E3Form s={s} />, { title: 'Examiner 3' })}>👤 {s.e3 ? `E3: ${initOf(s.e3)}` : 'Appoint E3'}</button></>}
        </div>
      </div>
      <div class="card tight"><b>{s.name}</b> · {s.matric}<div class="small muted">{s.title}</div>
        <div class="small" style="margin-top:4px">SV {nameOf(s.sv)} · E1 {nameOf(s.e1)} · E2 {nameOf(s.e2)}{s.e3 ? <> · <b>E3 {nameOf(s.e3)}</b></> : null}{isDefaultAvg(s) ? null : <> · <Chip kind="info">Average of {c.avgSet.join(' + ')}</Chip></>}</div></div>
      <div class="grid3">
        <div class="card stat"><span class="v">{fmt2(c.capA) || '–'}<span class="small muted"> /60</span></span><span class="l">Report (LPPA)</span></div>
        <div class="card stat"><span class="v">{fmt2(c.capC) || '–'}<span class="small muted"> /30</span></span><span class="l">Oral presentation</span></div>
        <div class="card stat"><span class="v">{c.total === null ? '–' : fmt2(c.total)} <span class="small muted">→ {c.round ?? ''} {c.grade}</span></span><span class="l">Final mark · grade{c.late ? ` (late penalty ${c.late})` : ''}</span></div>
        <div class="card stat"><span class="v">{c.cv === null ? '–' : c.cv.toFixed(1) + '%'} {c.cvStatus && <Chip kind={c.cvStatus === 'SEMAK' ? 'semak' : 'ok'}>{c.cvStatus === 'SEMAK' ? 'CHECK' : 'OK'}</Chip>}</span><span class="l">CV of LPPA totals (E1, E2, SV)</span></div>
      </div>
      <div class="tablewrap"><table>
        <thead><tr><th>Component</th>{roles.map((r) => <th class="num" key={r}>{r} {initOf(assessorOf(s, r))}<div class="small" style="font-weight:400">{c.A[r] ? 'Submitted' : <StatusChip st={statusOf(s.id, r)} />}</div></th>)}<th class="num">Average</th></tr></thead>
        <tbody>{rubric.value.map((comp) => <tr key={comp.id}>
          <td><b>{comp.id}</b> {comp.title_en} <span class="small muted">/{comp.pct}</span></td>
          {roles.map((r) => <td class="num" key={r}>{ROLE_COMPS[r].includes(comp.id) ? (c.A[r] ? fmt2(c.P[r][comp.id]) : <span class="muted">–</span>) : <span class="muted">n/a</span>}</td>)}
          <td class="num"><b>{fmt2(c.compAvg[comp.id])}</b>{comp.id.startsWith('A') && markValue((s.moderation as any)?.[comp.id]) !== null ? <> <Chip kind="info">moderated</Chip></> : null}</td>
        </tr>)}</tbody>
      </table></div>
      <div class="card"><h3>Comments from assessors</h3>
        {roles.map((r) => { const a = c.A[r] || assessmentOf(s.id, r); if (!a || (!admin && r !== 'SV' && a.status !== 'submitted')) return null;
          const list = Object.entries(a.marks).filter(([, v]) => v.c && v.c.trim());
          return <div key={r} style="margin-bottom:8px"><b><RoleChip role={r} /> {nameOf(assessorOf(s, r))}</b>{list.length ? <ul class="small" style="margin:4px 0 8px 18px">{list.map(([k, v]) => <li key={k}><b>[{k}]</b> {v.c}</li>)}</ul> : <p class="small muted">No comments.</p>}</div>; })}
      </div>
      {s.moderation?.note && <div class="card"><h3>Moderation note</h3><p class="small" style="white-space:pre-wrap">{s.moderation.note}</p></div>}
    </div>
  );
}

function ModerationForm({ s }: { s: Student }) {
  const c = compileStudent(s);
  const C = comps.value;
  const m = (s.moderation || {}) as Record<string, any>;
  const [vals, setVals] = useState<Record<string, string>>(Object.fromEntries(LPPA.map((k) => [k, m[k] ?? ''])));
  const [set, setSet] = useState<Role[]>(avgSetOf(s));
  const [note, setNote] = useState(m.note || '');
  const rolesAvail: Role[] = s.e3 ? ['E1', 'E2', 'SV', 'E3'] : ['E1', 'E2', 'SV'];
  async function save(clear = false) {
    const mod: Record<string, any> = clear ? {} : { note, by: me.value!.id, at: new Date().toISOString() };
    if (!clear) for (const k of LPPA) mod[k] = vals[k] === '' ? null : Number(vals[k]);
    const any = !clear && (LPPA.some((k) => mod[k] !== null) || note.trim());
    const avgSet = clear ? null : (set.length && set.slice().sort().join(',') !== 'E1,E2,SV' ? set : null);
    if (await saveStudent({ ...s, moderation: any ? (mod as any) : null, avgSet })) { closeModal(); toast(clear ? 'Moderation cleared.' : 'Moderation saved.', 'ok'); }
  }
  return (
    <div class="stack">
      <div class="small muted">{s.name} · {s.matric} · CV {c.cv === null ? '–' : c.cv.toFixed(1) + '%'}</div>
      <p class="small">Enter an agreed mark for any report component to replace the average. Leave blank to keep the average of the selected assessors. The master compilation uses the same rule.</p>
      <div class="tablewrap"><table><thead><tr><th>Component</th><th class="num">E1</th><th class="num">E2</th><th class="num">SV</th>{s.e3 && <th class="num">E3</th>}<th class="num">Average</th><th>Agreed mark</th></tr></thead><tbody>
        {LPPA.map((k) => <tr key={k}><td>{MASTER_LABEL[k]} <span class="small muted">/{C[k].pct}</span></td>
          <td class="num">{c.A.E1 ? fmt2(c.P.E1[k]) : '–'}</td><td class="num">{c.A.E2 ? fmt2(c.P.E2[k]) : '–'}</td><td class="num">{c.A.SV ? fmt2(c.P.SV[k]) : '–'}</td>{s.e3 && <td class="num">{c.A.E3 ? fmt2(c.P.E3[k]) : '–'}</td>}
          <td class="num">{fmt2(c.compAvg[k])}</td><td><input type="number" step={0.01} min={0} max={C[k].pct} value={vals[k]} style="width:90px" onInput={(e) => setVals({ ...vals, [k]: (e.target as HTMLInputElement).value })} /></td></tr>)}
      </tbody></table></div>
      <div class="field"><label>Assessors included in the average</label><div class="row">{rolesAvail.map((r) => <label key={r} class="row" style="margin:0;gap:6px"><input type="checkbox" style="width:auto" checked={set.includes(r)} onChange={(e) => setSet((e.target as HTMLInputElement).checked ? [...set, r] : set.filter((x) => x !== r))} /> {r} {initOf(assessorOf(s, r))}</label>)}</div><span class="small muted">Default is E1, E2 and SV. Untick an assessor to exclude them, for example when E3 replaces one examiner.</span></div>
      <div class="field"><label>Moderation note</label><textarea rows={3} value={note} onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)} /></div>
      <div class="row between"><button class="danger" type="button" onClick={async () => { if (await confirmDialog('Clear moderation and averaging settings for this student?', { ok: 'Clear', danger: true })) await save(true); }}>Clear moderation</button>
        <div class="row"><button type="button" onClick={closeModal}>Cancel</button><button class="primary" onClick={() => void save()}>Save</button></div></div>
    </div>
  );
}

function E3Form({ s }: { s: Student }) {
  const [e3, setE3] = useState(s.e3 || '');
  const [set, setSet] = useState<Role[]>(avgSetOf(s));
  const rolesAvail: Role[] = ['E1', 'E2', 'SV', 'E3'];
  async function save() {
    const prev = s.e3;
    const next = e3 || null;
    const avgSet = next ? set.filter((r) => r !== 'E3' || next) : set.filter((r) => r !== 'E3');
    const normalized = avgSet.length && avgSet.slice().sort().join(',') !== 'E1,E2,SV' ? avgSet : null;
    if (!(await saveStudent({ ...s, e3: next, avgSet: normalized }))) return;
    closeModal();
    if (next && next !== prev) { await notify(next, 'e3', s.id); window.open(e3Mail({ ...s, e3: next }), '_self'); }
    toast(next ? 'Examiner 3 appointed.' : 'Examiner 3 removed.', 'ok');
  }
  return (
    <div class="stack">
      <div class="small muted">{s.name} · {s.matric}</div>
      <div class="field"><label>Examiner 3</label><select value={e3} onChange={(e) => setE3((e.target as HTMLSelectElement).value)}><option value="">None</option>{profiles.value.filter((p) => ![s.sv, s.e1, s.e2].includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.initials})</option>)}</select></div>
      <div class="field"><label>Assessors included in the average</label><div class="row">{rolesAvail.filter((r) => r !== 'E3' || e3).map((r) => <label key={r} class="row" style="margin:0;gap:6px"><input type="checkbox" style="width:auto" checked={set.includes(r)} onChange={(ev) => setSet((ev.target as HTMLInputElement).checked ? [...set, r] : set.filter((x) => x !== r))} /> {r}</label>)}</div></div>
      <div class="row" style="justify-content:flex-end"><button onClick={closeModal}>Cancel</button><button class="primary" onClick={() => void save()}>Save</button></div>
    </div>
  );
}

/* ---------- printable report ---------- */
export function PrintView({ sid, role }: { sid: string; role: Role | 'ALL' }) {
  const s = studentById.value[sid];
  if (!s) return <div class="card">Student not found.</div>;
  const admin = isAdmin.value; const uid = me.value!.id;
  const roles: Role[] = role === 'ALL' ? (s.e3 ? ['SV', 'E1', 'E2', 'E3'] : ['SV', 'E1', 'E2']) : [role];
  if (role === 'ALL' && !(admin || s.sv === uid)) return <div class="card">Only the supervisor and the coordinator can print all marks.</div>;
  if (role !== 'ALL' && !(admin || assessorOf(s, role) === uid)) return <div class="card">Not authorised.</div>;
  const A: Partial<Record<Role, ReturnType<typeof assessmentOf>>> = {};
  for (const r of roles) { const a = assessmentOf(s.id, r); A[r] = a && (admin || assessorOf(s, r) === uid || a.status === 'submitted') ? a : undefined; }
  const C = comps.value; const st = settings.value;
  const c = roles.length >= 3 ? compileStudent(s) : null;
  return (
    <div>
      <div class="row between noprint" style="margin-bottom:10px"><button class="ghost" onClick={() => history.back()}>← Back</button><button class="primary" onClick={() => window.print()}>🖨 Print / Save as PDF</button></div>
      <div class="psheet">
        <div class="phead"><Logos small /><div style="text-align:right"><b>{st.course}</b><div class="small">{st.session} · Assessment record</div></div></div>
        <table class="ptable pinfo"><tbody>
          <tr><td>Student</td><td><b>{s.name}</b></td><td>Matric no.</td><td>{s.matric}</td></tr>
          <tr><td>Title</td><td colSpan={3}>{s.title}</td></tr>
          <tr><td>Supervisor</td><td>{nameOf(s.sv)}</td><td>Examiners</td><td>E1 {nameOf(s.e1)}; E2 {nameOf(s.e2)}{s.e3 ? `; E3 ${nameOf(s.e3)}` : ''}</td></tr>
          <tr><td>Viva</td><td>{s.vivaDate || '–'} {s.vivaTime || ''}</td><td>Venue</td><td>{s.vivaVenue || '–'}</td></tr>
        </tbody></table>
        {rubric.value.filter((comp) => roles.some((r) => ROLE_COMPS[r].includes(comp.id))).map((comp) => {
          const rs = roles.filter((r) => ROLE_COMPS[r].includes(comp.id));
          return (
            <div class="pcomp" key={comp.id}>
              <h3>[{comp.id}] {comp.title_en} ({comp.pct}%) <span class="small muted">· {comp.clo}</span></h3>
              <table class="ptable"><thead><tr><th style="width:48%">Attribute</th>{rs.map((r) => <th class="num" key={r}>{r} · {initOf(assessorOf(s, r))}<div class="small" style="font-weight:400">{A[r] ? (A[r]!.status === 'submitted' ? 'Submitted' : 'Draft') : 'Not yet'}</div></th>)}</tr></thead>
                <tbody>
                  {comp.attrs.map((x) => <tr key={x.id}>
                    <td><b>[{x.id}]</b> {x.text_en.split('\n').map((l, i) => <span key={i}>{i > 0 && <br />}{l}</span>)}
                      {rs.some((r) => A[r]?.marks?.[x.id]?.c?.trim()) && <div class="pcms">{rs.map((r) => { const cm = A[r]?.marks?.[x.id]?.c; return cm && cm.trim() ? <div class="pcm" key={r}><b>{r} {initOf(assessorOf(s, r))}:</b> {cm}</div> : null; })}</div>}
                    </td>
                    {rs.map((r) => { const m = markValue(A[r]?.marks?.[x.id]?.m); return <td class="num" key={r}>{m === null ? <span class="muted">–</span> : <><b>{m}</b> × {x.w} = {(m * x.w).toFixed(1)}</>}</td>; })}
                  </tr>)}
                  <tr class="ptot"><td>Total (max {comp.max}) → % of {comp.pct}%</td>{rs.map((r) => <td class="num" key={r}>{A[r] ? <>{fmt2(compRaw(comp, A[r]!.marks)) || '–'} / {comp.max} → <b>{fmt2(compPct(comp, A[r]!.marks)) || '–'} %</b></> : '–'}</td>)}</tr>
                </tbody></table>
            </div>);
        })}
        <div class="pcomp"><h3>Summary</h3><table class="ptable"><thead><tr><th>Component</th>{roles.map((r) => <th class="num" key={r}>{r} {initOf(assessorOf(s, r))}</th>)}</tr></thead><tbody>
          {rubric.value.map((comp) => <tr key={comp.id}><td>{comp.id} {comp.title_en} <span class="muted">/{comp.pct}</span></td>{roles.map((r) => <td class="num" key={r}>{ROLE_COMPS[r].includes(comp.id) ? (A[r] ? fmt2(compPct(comp, A[r]!.marks)) || '–' : '–') : <span class="muted">n/a</span>}</td>)}</tr>)}
          <tr class="ptot"><td>Total</td>{roles.map((r) => <td class="num" key={r}><b>{A[r] ? fmt2(sumNZ(ROLE_COMPS[r].map((cid) => compPct(C[cid], A[r]!.marks)))) || '–' : '–'}</b> / {ROLE_COMPS[r].reduce((p, cid) => p + C[cid].pct, 0)}</td>)}</tr>
        </tbody></table></div>
        {c && <div class="pcomp"><h3>Compiled result (submitted marks only)</h3><table class="ptable"><tbody>
          <tr><td>Report (LPPA), average of {c.avgSet.join(', ')}{c.moderated ? ', with moderation' : ''}</td><td class="num">{fmt2(c.capA) || '–'} / 60</td></tr>
          <tr><td>Oral presentation</td><td class="num">{fmt2(c.capC) || '–'} / 30</td></tr>
          <tr><td>Ethics and professionalism (SV)</td><td class="num">{fmt2(c.compAvg.C) || '–'} / 5</td></tr>
          <tr><td>Personal skills (SV)</td><td class="num">{fmt2(c.compAvg.D) || '–'} / 5</td></tr>
          {c.late ? <tr><td>Late submission penalty</td><td class="num">-{c.late}</td></tr> : null}
          <tr class="ptot"><td>Final mark · grade</td><td class="num">{c.total === null ? '–' : `${fmt2(c.total)} → ${c.round} ${c.grade}`}</td></tr>
          <tr><td>CV of LPPA totals (E1, E2, SV)</td><td class="num">{c.cv === null ? '–' : `${c.cv.toFixed(1)}% ${c.cvStatus === 'SEMAK' ? 'CHECK' : 'OK'}`}</td></tr>
        </tbody></table></div>}
        <div class="psign">{roles.map((r) => <div key={r}><div class="line" />{ROLE_LABEL[r]}: {nameOf(assessorOf(s, r))}<div class="small muted">Date: {A[r]?.submittedAt ? new Date(A[r]!.submittedAt!).toLocaleDateString('en-GB') : '____________'}</div></div>)}<div><div class="line" />Coordinator: {st.coordinator}<div class="small muted">Printed {new Date().toLocaleDateString('en-GB')}</div></div></div>
      </div>
    </div>
  );
}
