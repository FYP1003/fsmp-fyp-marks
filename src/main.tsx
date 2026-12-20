import { render } from 'preact';
import { useEffect } from 'preact/hooks';
import './styles.css';
import { boot, booted, isAdmin, me, recovery } from './store/store';
import { Modal, Toasts, go, route } from './ui/primitives';
import { AccountView, PasswordView } from './views/Account';
import { AdminCompile } from './views/AdminCompile';
import { AdminLecturers } from './views/AdminLecturers';
import { AdminOverview } from './views/AdminOverview';
import { AdminStudents, AdminViva } from './views/AdminStudents';
import { AdminAudit, AdminRubric, AdminSettings } from './views/AdminSettings';
import { EvaluateView } from './views/Evaluate';
import { HomeView, NotifsView } from './views/Home';
import { Login } from './views/Login';
import { Shell } from './views/Shell';
import { PrintView, StudentView } from './views/Student';

function App() {
  const u = me.value;
  const r = route.value;
  useEffect(() => { void boot(); }, []);
  // first sign-in or recovery: force the password page
  useEffect(() => { if (u && (u.mustChange || recovery.value) && r.v !== 'password') go({ v: 'password' }); }, [u?.mustChange, recovery.value, r.v]);
  // coordinator lands on the overview
  useEffect(() => { if (u && isAdmin.value && r.v === 'home' && !location.hash) go({ v: 'adm-overview' }); }, [u?.id]);

  if (!booted.value) return <div class="login"><div class="muted">Loading…</div></div>;
  if (!u) return <><Login /><Toasts /></>;

  const admin = isAdmin.value;
  let title = 'My students'; let body: preact.ComponentChildren = <HomeView />; let evalMode = false;
  switch (r.v) {
    case 'notifs': title = 'Notifications'; body = <NotifsView />; break;
    case 'password': title = 'Change password'; body = <PasswordView />; break;
    case 'account': title = 'Account'; body = <AccountView />; break;
    case 'eval': title = 'Assessment'; body = <EvaluateView key={r.sid + r.role} sid={r.sid} role={r.role} />; evalMode = true; break;
    case 'student': title = 'Student marks'; body = <StudentView sid={r.sid} />; break;
    case 'print': title = 'Print'; body = <PrintView sid={r.sid} role={r.role} />; break;
    case 'adm-overview': title = 'Overview'; body = admin ? <AdminOverview /> : <HomeView />; break;
    case 'adm-students': title = 'Students'; body = admin ? <AdminStudents /> : <HomeView />; break;
    case 'adm-lecturers': title = 'Lecturers'; body = admin ? <AdminLecturers /> : <HomeView />; break;
    case 'adm-viva': title = 'Viva schedule'; body = admin ? <AdminViva /> : <HomeView />; break;
    case 'adm-compile': title = 'Compilation'; body = admin ? <AdminCompile /> : <HomeView />; break;
    case 'adm-rubric': title = 'Rubric'; body = admin ? <AdminRubric /> : <HomeView />; break;
    case 'adm-settings': title = 'Settings'; body = admin ? <AdminSettings /> : <HomeView />; break;
    case 'adm-audit': title = 'Audit log'; body = admin ? <AdminAudit /> : <HomeView />; break;
  }
  return <><Shell title={title} evalMode={evalMode}>{body}</Shell><Modal /><Toasts /></>;
}

render(<App />, document.getElementById('app')!);

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => { /* optional */ });
}
