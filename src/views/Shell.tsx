import type { ComponentChildren } from 'preact';
import { isAdmin, me, online, saveState, settings, signOut, unread } from '../store/store';
import { go, route, sideOpen, type Route } from '../ui/primitives';

const LECT_NAV: { v: Route['v']; label: string; ic: string }[] = [
  { v: 'home', label: 'My students', ic: '🗂' },
  { v: 'notifs', label: 'Notifications', ic: '🔔' },
  { v: 'account', label: 'Account', ic: '👤' },
];
const ADMIN_NAV: { v: Route['v']; label: string; ic: string }[] = [
  { v: 'adm-overview', label: 'Overview', ic: '📊' },
  { v: 'adm-compile', label: 'Compilation', ic: '🧮' },
  { v: 'adm-students', label: 'Students', ic: '🎓' },
  { v: 'adm-lecturers', label: 'Lecturers', ic: '👥' },
  { v: 'adm-viva', label: 'Viva schedule', ic: '📅' },
  { v: 'adm-rubric', label: 'Rubric', ic: '📋' },
  { v: 'adm-settings', label: 'Settings', ic: '⚙️' },
  { v: 'adm-audit', label: 'Audit log', ic: '🧾' },
];

export function Shell({ title, children, evalMode }: { title: string; children: ComponentChildren; evalMode?: boolean }) {
  const u = me.value!;
  const cur = route.value.v;
  const nav = (n: { v: Route['v']; label: string; ic: string }) => (
    <button key={n.v} class={'nav' + (cur === n.v ? ' on' : '')} onClick={() => go({ v: n.v } as Route)}>
      <span>{n.ic}</span>{n.label}{n.v === 'notifs' && unread.value ? <span class="badge">{unread.value}</span> : null}
    </button>
  );
  const ss = saveState.value;
  const bottom = isAdmin.value ? [ADMIN_NAV[0], ADMIN_NAV[1], LECT_NAV[0], LECT_NAV[1]] : LECT_NAV;
  return (
    <div class={'shell' + (evalMode ? ' evalview' : '')}>
      <aside class={'side' + (sideOpen.value ? ' open' : '')}>
        <button class="closebtn sm" aria-label="Close menu" onClick={() => (sideOpen.value = false)}>✕</button>
        <div class="brandmark"><div class="logo">FYP</div><div><b>Nutrition FYP2 Marks</b><div class="tiny" style="color:#9db3b9">{settings.value.course}</div></div></div>
        {LECT_NAV.map(nav)}
        {isAdmin.value && <><div class="sec">Coordinator</div>{ADMIN_NAV.map(nav)}</>}
        <div style="flex:1" />
        <button class="nav" onClick={() => void signOut()}><span>⏻</span>Sign out</button>
        <div class="side-copy">© Nutrition Programme, FSMP UMS · by NOORAA</div>
      </aside>
      <div class="side-bg" onClick={() => (sideOpen.value = false)} />
      <main class="main">
        {!online.value && <div class="offline noprint">You are offline. Changes cannot be saved until the connection returns.</div>}
        <div class="topbar noprint">
          <div class="row"><button class="menubtn sm" aria-label="Menu" onClick={() => (sideOpen.value = true)}>☰</button><h1>{title}</h1></div>
          <div class="who">
            <span class={'savestate ' + ss.s} title={ss.msg || ''}><i />{ss.s === 'saving' ? 'Saving' : ss.s === 'saved' ? 'Saved' : ss.s === 'error' ? 'Save failed' : 'Live'}</span>
            <div class="whotext"><b>{u.name}</b><div class="tiny muted">{u.role === 'admin' ? 'Coordinator' : 'Lecturer'}</div></div>
            <div class="avatar" title={u.name}>{u.initials || '?'}</div>
          </div>
        </div>
        {children}
      </main>
      <nav class="bnav noprint">
        {bottom.map((n) => (
          <button key={n.v} class={cur === n.v ? 'on' : ''} onClick={() => go({ v: n.v } as Route)}>
            <span class="ic">{n.ic}</span>{n.label.replace('My students', 'Students')}{n.v === 'notifs' && unread.value ? <span class="badge">{unread.value}</span> : null}
          </button>
        ))}
      </nav>
    </div>
  );
}
