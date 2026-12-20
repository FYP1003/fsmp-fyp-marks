import type { Role } from '../engine/types';
import { reminderLink, unlock } from '../store/actions';
import { assessments, assessorOf, compileStudent, initOf, pastDue, pendingFor, profiles, settings, statusOf, studentById, students } from '../store/store';
import { Chip, RoleChip, fmtDate, go } from '../ui/primitives';

export function AdminOverview() {
  const list = students.value;
  const anyE3 = list.some((s) => s.e3);
  const roles: Role[] = anyE3 ? ['SV', 'E1', 'E2', 'E3'] : ['SV', 'E1', 'E2'];
  const cnt = { submitted: 0, draft: 0, none: 0 };
  const rows = list.map((s) => {
    const cells = roles.map((r) => { const id = assessorOf(s, r); if (!id) return null; const st = statusOf(s.id, r); cnt[st]++; return { r, id, st }; });
    const c = compileStudent(s);
    return { s, cells, c };
  });
  const tot = cnt.submitted + cnt.draft + cnt.none;
  const semak = rows.filter((r) => r.c.cvStatus === 'SEMAK').length;
  const complete = rows.filter((r) => r.cells.every((x) => !x || x.st === 'submitted')).length;
  const unlockReqs = assessments.value.filter((a) => a.unlockRequested).map((a) => ({ a, s: studentById.value[a.studentId] })).filter((x) => x.s);
  const byL = profiles.value.map((u) => { const p = pendingFor(u.id); const all = list.filter((s) => [s.sv, s.e1, s.e2, s.e3].includes(u.id)).length; return { u, p, all }; }).filter((x) => x.all);
  return (
    <div class="stack">
      {settings.value.dueDate && <div class={pastDue.value ? 'warnbox' : 'note'}>📌 Assessment due date: <b>{fmtDate(settings.value.dueDate)}</b>{pastDue.value ? ' · Passed. Lecturers can no longer edit unless you unlock.' : ''}</div>}
      <div class="grid3">
        <div class="card stat"><span class="v">{list.length}</span><span class="l">Students</span></div>
        <div class="card stat"><span class="v">{cnt.submitted} <span class="small muted">/ {tot}</span></span><span class="l">Assessments submitted</span><div class="bar"><i style={{ width: (tot ? cnt.submitted / tot * 100 : 0) + '%' }} /></div></div>
        <div class="card stat"><span class="v">{complete} <span class="small muted">/ {list.length}</span></span><span class="l">Students fully assessed</span></div>
        <div class="card stat"><span class="v" style={{ color: semak ? 'var(--bad)' : 'var(--ok)' }}>{semak}</span><span class="l">Need moderation (CV ≥ {settings.value.cvThreshold}%)</span></div>
      </div>
      {unlockReqs.length > 0 && <div class="card"><h3>🔓 Unlock requests</h3><div class="tablewrap stk"><table><thead><tr><th>Student</th><th>Assessor</th><th></th></tr></thead><tbody>
        {unlockReqs.map(({ a, s }) => <tr key={a.id}><td data-l="Student"><b>{s.name}</b><div class="small muted">{s.matric}</div></td><td data-l="Assessor"><RoleChip role={a.role} /> {initOf(a.assessorId)}</td><td><button class="sm primary" onClick={() => void unlock(s, a.role)}>Unlock</button></td></tr>)}
      </tbody></table></div></div>}
      <div class="card"><h3>Progress by student</h3>
        <div class="tablewrap"><table class="matrix"><thead><tr><th>Matric</th><th>Student</th>{roles.map((r) => <th key={r}>{r}</th>)}<th>CV</th><th>Result</th><th></th></tr></thead><tbody>
          {rows.map(({ s, cells, c }) => <tr key={s.id}>
            <td>{s.matric}</td><td><b>{s.name}</b></td>
            {cells.map((x, i) => <td key={i}>{x ? <span class={'cell ' + x.st}>{initOf(x.id)} · {x.st === 'none' ? 'not started' : x.st}</span> : <span class="muted">–</span>}</td>)}
            <td>{c.cvStatus ? <Chip kind={c.cvStatus === 'SEMAK' ? 'semak' : 'ok'}>{c.cv!.toFixed(1)}% {c.cvStatus === 'SEMAK' ? 'CHECK' : ''}</Chip> : <span class="muted">–</span>}</td>
            <td class="num">{c.total === null ? <span class="muted">–</span> : <><b>{c.round}</b> {c.grade}</>}</td>
            <td><button class="sm" onClick={() => go({ v: 'student', sid: s.id })}>View</button></td>
          </tr>)}
          {!rows.length && <tr><td colSpan={8} class="muted">No students yet. Add them under Students.</td></tr>}
        </tbody></table></div></div>
      <div class="card"><h3>Progress by lecturer</h3>
        <div class="tablewrap"><table><thead><tr><th>Lecturer</th><th class="num">Submitted</th><th style="min-width:140px"></th><th>Pending</th><th></th></tr></thead><tbody>
          {byL.map(({ u, p, all }) => <tr key={u.id}><td><b>{u.name}</b></td><td class="num">{all - p.length} / {all}</td><td><div class="bar"><i style={{ width: (all ? (all - p.length) / all * 100 : 0) + '%' }} /></div></td>
            <td class="small">{p.map(({ s, r }) => `${r} ${s.name.split(' ')[0]}`).join(', ')}</td>
            <td>{p.length ? <a class="sm" style="padding:4px 9px;border:1px solid var(--line);border-radius:6px;text-decoration:none;color:inherit" href={reminderLink(u.id)} target="_blank" rel="noopener">✉ Remind</a> : <Chip kind="submitted">Done</Chip>}</td></tr>)}
        </tbody></table></div></div>
    </div>
  );
}
