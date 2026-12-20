import type { Role, Student } from '../engine/types';
import { ROLE_LABEL, requestExaminers, requestUnlock } from '../store/actions';
import { assessmentOf, assessorOf, initOf, isAdmin, markRead, me, myRoles, notifs, pastDue, settings, statusOf, studentById, nameOf } from '../store/store';
import { Chip, RoleChip, StatusChip, fmtDate, fmtDateTime, go } from '../ui/primitives';
import { unlock } from '../store/actions';

function StudentRow({ s, role }: { s: Student; role: Role }) {
  const mine = statusOf(s.id, role);
  const a = assessmentOf(s.id, role);
  const others = (['SV', 'E1', 'E2', 'E3'] as Role[]).filter((r) => r !== role && assessorOf(s, r));
  return (
    <tr>
      <td data-l="Student"><b>{s.name}</b><div class="small muted">{s.matric}</div></td>
      <td data-l="Title" class="small">{s.title}</td>
      <td data-l="Viva">{s.vivaDate ? <>{fmtDate(s.vivaDate)}<div class="small muted">{s.vivaTime} {s.vivaVenue}</div></> : <span class="muted">Not scheduled</span>}</td>
      <td data-l="Status">
        <StatusChip st={mine} />
        {role === 'SV' && <div class="row" style="gap:4px;margin-top:4px">{others.map((r) => <Chip key={r} kind={statusOf(s.id, r)}>{r} {initOf(assessorOf(s, r))}</Chip>)}</div>}
      </td>
      <td data-l="Action"><div class="row" style="gap:6px">
        {mine === 'submitted'
          ? <><button class="sm" onClick={() => go({ v: 'eval', sid: s.id, role })}>View</button>
            {a?.unlockRequested ? <Chip kind="info">Unlock requested</Chip> : <button class="sm" onClick={() => void requestUnlock(s, role)}>🔓 Request unlock</button>}</>
          : <button class="sm primary" onClick={() => go({ v: 'eval', sid: s.id, role })}>{mine === 'draft' ? 'Continue' : 'Evaluate'}</button>}
        {role === 'SV' && <button class="sm" onClick={() => go({ v: 'student', sid: s.id })}>All marks</button>}
        {role === 'SV' && others.some((r) => statusOf(s.id, r) !== 'submitted') && <button class="sm" onClick={() => void requestExaminers(s)}>✉ Remind examiners</button>}
        <button class="sm" onClick={() => go({ v: 'print', sid: s.id, role: role === 'SV' ? 'ALL' : role })}>🖨 Print</button>
      </div></td>
    </tr>
  );
}

export function HomeView() {
  const r = myRoles();
  const blocks = (['SV', 'E1', 'E2', 'E3'] as Role[]).filter((role) => role !== 'E3' || r.E3.length);
  const mine = blocks.flatMap((role) => r[role].map((s) => [s, role] as const)).sort((a, b) => ((a[0].vivaDate || '9') + (a[0].vivaTime || '')) > ((b[0].vivaDate || '9') + (b[0].vivaTime || '')) ? 1 : -1);
  const total = mine.length, done = mine.filter(([s, role]) => statusOf(s.id, role) === 'submitted').length;
  return (
    <div class="stack">
      {settings.value.dueDate && <div class={pastDue.value ? 'warnbox' : 'note'}>📌 Assessment due date: <b>{fmtDate(settings.value.dueDate)}</b>{pastDue.value ? ' · The due date has passed. Ask the coordinator to unlock if you still need to enter marks.' : ''}</div>}
      {total > 0 && <div class="grid3">
        <div class="card stat"><span class="v">{done} <span class="small muted">/ {total}</span></span><span class="l">Assessments submitted</span><div class="bar"><i style={{ width: (total ? done / total * 100 : 0) + '%' }} /></div></div>
        <div class="card stat"><span class="v">{mine.filter(([s]) => s.vivaDate && s.vivaDate >= new Date().toISOString().slice(0, 10)).length}</span><span class="l">Upcoming viva sessions</span></div>
      </div>}
      {total === 0 && <div class="card"><p class="muted">No students are assigned to you yet.{isAdmin.value ? ' Assign supervisors and examiners under Coordinator, Students.' : ' Contact the coordinator if this is not right.'}</p></div>}
      {blocks.map((role) => r[role].length ? (
        <div class="card" key={role}>
          <div class="row between" style="margin-bottom:8px"><h3><RoleChip role={role} /> As {ROLE_LABEL[role].toLowerCase()}</h3><span class="small muted">{r[role].length} student{r[role].length === 1 ? '' : 's'}</span></div>
          <div class="tablewrap stk"><table><thead><tr><th>Student</th><th>Title</th><th>Viva</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>{r[role].map((s) => <StudentRow key={s.id + role} s={s} role={role} />)}</tbody></table></div>
        </div>
      ) : null)}
      {mine.length > 0 && <div class="card"><h3>📅 My viva schedule</h3>
        <div class="tablewrap stk"><table><thead><tr><th>Date</th><th>Time</th><th>Venue</th><th>Student</th><th>My role</th><th>Panel</th></tr></thead><tbody>
          {mine.map(([s, role]) => <tr key={s.id + role}>
            <td data-l="Date">{s.vivaDate ? fmtDate(s.vivaDate) : <span class="muted">Not scheduled</span>}</td><td data-l="Time">{s.vivaTime}</td><td data-l="Venue">{s.vivaVenue}</td>
            <td data-l="Student"><b>{s.name}</b><div class="small muted">{s.matric}</div></td><td data-l="My role"><RoleChip role={role} /></td>
            <td data-l="Panel" class="small">SV {initOf(s.sv)} · E1 {initOf(s.e1)} · E2 {initOf(s.e2)}{s.e3 ? ` · E3 ${initOf(s.e3)}` : ''}</td>
          </tr>)}
        </tbody></table></div></div>}
    </div>
  );
}

const NOTIF_TEXT: Record<string, (who: string, st: string) => string> = {
  request: (who, st) => `${who} asks you to complete the assessment for ${st}.`,
  unlockReq: (who, st) => `${who} requests an unlock for ${st}.`,
  unlocked: (who, st) => `${who} unlocked your assessment for ${st}. You may edit and submit again.`,
  viva: (_who, st) => `Viva voce scheduled for ${st}.`,
  submitted: (who, st) => `${who} submitted marks for ${st}.`,
  e3: (who, st) => `${who} appointed you as Examiner 3 for ${st}.`,
};
const NOTIF_ICON: Record<string, string> = { request: '✉', unlockReq: '🔓', unlocked: '🔓', viva: '📅', submitted: '✔', e3: '👤' };

export function NotifsView() {
  const list = notifs.value.filter((n) => n.to === me.value?.id);
  const unreadIds = list.filter((n) => !n.read).map((n) => n.id);
  return (
    <div class="card">
      <div class="row between" style="margin-bottom:8px"><span class="small muted">{list.length} notification{list.length === 1 ? '' : 's'}</span>{unreadIds.length > 0 && <button class="sm" onClick={() => void markRead(unreadIds)}>Mark all as read</button>}</div>
      {list.length === 0 && <p class="muted">Nothing yet.</p>}
      {list.map((n) => {
        const s = n.studentId ? studentById.value[n.studentId] : null;
        const st = s ? `${s.name} (${s.matric})` : '';
        const text = (NOTIF_TEXT[n.type] || ((w) => `${w}: ${n.type}`))(nameOf(n.from) || 'The coordinator', st);
        const a = n.type === 'unlockReq' && s ? (['SV', 'E1', 'E2', 'E3'] as Role[]).map((r) => assessmentOf(s.id, r)).find((x) => x && x.assessorId === n.from) : null;
        return (
          <div key={n.id} class={'notif' + (n.read ? '' : ' unread')}>
            <div class="ic">{NOTIF_ICON[n.type] || '•'}</div>
            <div style="flex:1">
              <div>{text}{s && n.type === 'viva' && <span class="small"> {fmtDate(s.vivaDate)} {s.vivaTime}, {s.vivaVenue}</span>}</div>
              <div class="small muted">{fmtDateTime(n.at)}</div>
              <div class="row" style="margin-top:6px;gap:6px">
                {isAdmin.value && a && a.unlockRequested && <button class="sm primary" onClick={() => void unlock(s!, a.role)}>🔓 Unlock {a.role}</button>}
                {s && (n.type === 'request' || n.type === 'e3' || n.type === 'unlocked') && <button class="sm" onClick={() => { const role = (['SV', 'E1', 'E2', 'E3'] as Role[]).find((rr) => assessorOf(s, rr) === me.value?.id); if (role) go({ v: 'eval', sid: s.id, role }); }}>Open assessment</button>}
                {!n.read && <button class="sm ghost" onClick={() => void markRead([n.id])}>Mark read</button>}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
