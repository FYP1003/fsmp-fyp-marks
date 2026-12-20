import { useEffect, useRef, useState } from 'preact/hooks';
import { compComplete, compPct, compRaw, fmt2, markValue, sumNZ } from '../engine/compile';
import { LEVELS, ROLE_COMPS } from '../engine/rubric';
import type { Assessment, Marks, Role } from '../engine/types';
import { ROLE_LABEL, ensureAssessment, requestUnlock, unlock } from '../store/actions';
import { assessmentOf, assessorOf, comps, editing, isAdmin, me, nameOf, notify, pastDue, profileById, saveAssessment, studentById, toast } from '../store/store';
import { RoleChip, confirmDialog, go } from '../ui/primitives';

export function EvaluateView({ sid, role }: { sid: string; role: Role }) {
  const s = studentById.value[sid];
  const C = comps.value;
  const assessorId = s ? assessorOf(s, role) : null;
  const uid = me.value!.id;
  const admin = isAdmin.value;
  const mine = assessorId === uid;
  const stored = assessmentOf(sid, role);
  const [a, setA] = useState<Assessment | null>(stored || null);
  const [tab, setTab] = useState(ROLE_COMPS[role][0]);
  const [showDesc, setShowDesc] = useState(true);
  const [dirty, setDirty] = useState(false);
  const timer = useRef<number | null>(null);
  const latest = useRef<Assessment | null>(a);
  latest.current = a;

  // create the draft row on first open (own assessment only)
  useEffect(() => {
    if (!s || a || !mine) return;
    void ensureAssessment(s, role).then((x) => { if (x) setA(x); });
  }, [s?.id, role]);
  // adopt server changes when not editing (e.g. coordinator unlock while the page is open)
  useEffect(() => {
    if (!stored) return;
    if (!a) { setA(stored); return; }
    if (stored.updatedAt <= a.updatedAt) return; // same or older than what we hold
    if (!dirty) setA(stored);
    else setA({ ...latest.current!, status: stored.status, override: stored.override, unlockRequested: stored.unlockRequested, submittedAt: stored.submittedAt, updatedAt: stored.updatedAt });
  }, [stored]);
  useEffect(() => () => { if (a) editing.delete(a.id); if (timer.current) { clearTimeout(timer.current); void flush(); } }, []);

  if (!s) return <div class="card">Student not found.</div>;
  if (!admin && !mine) return <div class="card">You are not the {ROLE_LABEL[role].toLowerCase()} for this student.</div>;
  if (!a) return <div class="card muted">Preparing assessment…</div>;

  const due = pastDue.value && !admin && !a.override;
  const locked = (a.status === 'submitted' || due) && !admin;
  const readOnly = locked || (admin && !mine);
  const list = ROLE_COMPS[role];
  const comp = C[tab] || C[list[0]];
  const ti = list.indexOf(comp.id);

  function setMarks(marks: Marks) {
    const next = { ...latest.current!, marks };
    latest.current = next; setA(next); setDirty(true); editing.add(next.id);
    if (timer.current) clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 900);
  }
  async function flush() {
    timer.current = null;
    const cur = latest.current; if (!cur) return;
    const saved = await saveAssessment(cur);
    if (saved) {
      // keep whatever was typed meanwhile; take the server's timestamps
      const merged = { ...latest.current!, updatedAt: saved.updatedAt, submittedAt: saved.submittedAt };
      latest.current = merged; setA(merged);
      if (merged.marks === cur.marks) setDirty(false);
    }
    editing.delete(cur.id);
  }
  function setMark(id: string, v: string) {
    const n = v === '' ? null : Number(v);
    if (n !== null && (Number.isNaN(n) || n < 0 || n > 4)) return;
    setMarks({ ...a!.marks, [id]: { ...(a!.marks[id] || {}), m: n } });
  }
  function setComment(id: string, c: string) { setMarks({ ...a!.marks, [id]: { ...(a!.marks[id] || {}), c } }); }

  async function submit() {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const missing: string[] = [];
    for (const cid of list) for (const x of C[cid].attrs) if (markValue(a!.marks[x.id]?.m) === null) missing.push(x.id);
    if (missing.length) { toast(`Please enter a mark for: ${missing.slice(0, 6).join(', ')}${missing.length > 6 ? ` and ${missing.length - 6} more` : ''}`, 'error'); setTab(missing[0].split('.')[0]); return; }
    if (!(await confirmDialog(`Submit marks for ${s.name} as ${ROLE_LABEL[role]}? After submission you can only edit again if the coordinator unlocks it.`, { ok: 'Submit' }))) return;
    const next: Assessment = { ...latest.current!, status: 'submitted' };
    const saved = await saveAssessment(next);
    if (!saved) return;
    latest.current = saved; setA(saved); setDirty(false); editing.delete(next.id);
    if (s.sv && s.sv !== uid) await notify(s.sv, 'submitted', s.id);
    for (const ad of Object.values(profileById.value).filter((p) => p.role === 'admin' && p.id !== uid)) await notify(ad.id, 'submitted', s.id);
    toast('Marks submitted.', 'ok');
    go({ v: 'home' });
  }

  const total = sumNZ(list.map((cid) => compPct(C[cid], a.marks)));
  const maxTot = list.reduce((p, cid) => p + C[cid].pct, 0);

  return (
    <div>
      <div class="focusbar noprint">
        <button class="ghost sm" onClick={() => go({ v: admin && !mine ? 'student' : 'home', sid } as any)}>← Back</button>
        <RoleChip role={role} /><b>{s.name}</b><span class="muted small">{s.matric}</span>
        <div style="flex:1" />
        <button class="sm" onClick={() => setShowDesc(!showDesc)}>{showDesc ? 'Hide descriptors' : 'Show descriptors'}</button>
        <button class="sm" onClick={() => go({ v: 'print', sid, role })}>🖨 Print</button>
      </div>
      {!mine && admin && <div class="note" style="margin-bottom:10px">Viewing {nameOf(assessorId)}'s {ROLE_LABEL[role].toLowerCase()} assessment (read-only).</div>}
      {locked && <div class="lock" style="margin-bottom:10px">🔒 {due ? 'The due date has passed; marks are locked.' : 'Submitted and locked.'} {a.unlockRequested ? 'Unlock request sent to the coordinator.' : ''}
        {!a.unlockRequested && mine && <button class="sm" style="margin-left:10px" onClick={() => void requestUnlock(s, role)}>Request unlock</button>}</div>}
      {!locked && a.override && !admin && <div class="note" style="margin-bottom:10px">The coordinator unlocked this assessment. Edit and submit again.</div>}
      <div class="evalgrid">
        <div>
          <div class="card tight" style="margin-bottom:12px"><div class="small muted">{s.title}</div></div>
          <div class="tabs">{list.map((cid) => { const { done, total } = compComplete(C[cid], a.marks); return (
            <button key={cid} class={'tab' + (comp.id === cid ? ' on' : '')} onClick={() => setTab(cid)}>{cid} {C[cid].title_en} ({C[cid].pct}%)<span class={'dot ' + (done === total ? 'full' : done ? 'part' : '')} /></button>); })}</div>
          <div class="rub">
            <div class="head"><h3>{comp.id} {comp.title_en} <span class="muted">· {comp.pct}%</span></h3><div class="clo">{comp.clo_text_en}{comp.assessors_en ? ` · Assessed by ${comp.assessors_en}` : ''}</div></div>
            {comp.attrs.map((x) => {
              const m = markValue(a.marks[x.id]?.m); const cm = a.marks[x.id]?.c || '';
              const lvl = m === null ? -1 : m <= 1 ? 0 : m <= 2 ? 1 : m <= 3 ? 2 : 3;
              return (
                <div class="attr" key={x.id}>
                  <div class="t"><b>[{x.id}]</b>{x.text_en}</div>
                  {showDesc && <div class="desc">{[0, 1, 2, 3].map((i) => <div key={i} class={`l${i}${lvl === i ? ' hit' : ''}`} title={readOnly ? '' : 'Click to use the top of this band'} onClick={() => { if (!readOnly) setMark(x.id, String(i + 1)); }}><b>{LEVELS[i]}</b>{x.d_en[i]}</div>)}</div>}
                  <div class="ctl">
                    <div><span class="lbl">Mark (0 to 4)</span><input type="number" min={0} max={4} step={0.1} inputMode="decimal" value={m ?? ''} disabled={readOnly} onInput={(e) => setMark(x.id, (e.target as HTMLInputElement).value)} /></div>
                    <div class="w"><span class="lbl">Weight</span>{x.w}</div>
                    <div class="final"><span class="lbl">Weighted</span>{m === null ? '' : (m * x.w).toFixed(1)}</div>
                    <div><span class="lbl">Comment</span><textarea rows={2} value={cm} disabled={readOnly} placeholder="Optional feedback shown to the supervisor and coordinator" onInput={(e) => setComment(x.id, (e.target as HTMLTextAreaElement).value)} /></div>
                  </div>
                </div>);
            })}
            <div class="foot"><span>Raw {fmt2(compRaw(comp, a.marks)) || '0.00'} / {comp.max}</span><span>{comp.id}: <b>{fmt2(compPct(comp, a.marks)) || '0.00'}</b> / {comp.pct}</span><span />
            </div>
          </div>
          <div class="rubnav">
            <button disabled={ti === 0} onClick={() => setTab(list[ti - 1])}>← {ti > 0 ? list[ti - 1] : ''}</button>
            <span class="mid">Component {ti + 1} of {list.length}</span>
            <button disabled={ti === list.length - 1} onClick={() => setTab(list[ti + 1])}>{ti < list.length - 1 ? list[ti + 1] : ''} →</button>
          </div>
        </div>
        <div class="sum">
          <div class="card">
            <h3>Summary</h3>
            {list.map((cid) => <div class="sumrow" key={cid}><span>{cid} <span class="small muted">/{C[cid].pct}</span></span><b>{fmt2(compPct(C[cid], a.marks)) || '–'}</b></div>)}
            <div class="sumrow total"><span>Total</span><span>{fmt2(total) || '–'} / {maxTot}</span></div>
            <div class="small muted" style="margin:8px 0 10px">{readOnly ? (a.status === 'submitted' ? `Submitted ${a.submittedAt ? new Date(a.submittedAt).toLocaleString('en-GB') : ''}` : 'Read-only') : dirty ? 'Unsaved changes, saving…' : 'Draft saved automatically'}</div>
            {!readOnly && <div class="row"><button onClick={() => void flush()}>Save draft</button><button class="primary" onClick={() => void submit()}>Submit marks</button></div>}
            {admin && a.status === 'submitted' && <button class="danger sm" style="margin-top:8px" onClick={async () => { if (await confirmDialog(`Unlock ${role} marks for ${s.name}? The assessor can then edit and resubmit.`, { ok: 'Unlock', danger: true })) await unlock(s, role); }}>🔓 Unlock for assessor</button>}
          </div>
        </div>
      </div>
      {!readOnly && <div class="evalbar noprint"><div class="tot"><b>{fmt2(total) || '0.00'}</b> / {maxTot}<span class="small muted" style="display:block">{dirty ? 'Saving…' : 'Draft saved'}</span></div><button class="sm" onClick={() => void flush()}>Save</button><button class="sm primary" onClick={() => void submit()}>Submit</button></div>}
    </div>
  );
}
