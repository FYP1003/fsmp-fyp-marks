import { computed, signal } from '@preact/signals';
import type { RealtimeChannel, Session } from '@supabase/supabase-js';
import { compile, type Compiled } from '../engine/compile';
import { RUBRIC_DEFAULT, cloneRubric, normaliseRubric, rubricMap } from '../engine/rubric';
import type { Assessment, Invite, Notif, Profile, Role, RubricComp, Settings, Student } from '../engine/types';
import { sb } from '../lib/supabase';
import { assessmentToRow, rowToAssessment, rowToInvite, rowToNotif, rowToProfile, rowToStudent, studentToRow } from './rows';

export const DEFAULT_SETTINGS: Settings = {
  course: 'NN00306 Research Project II', session: 'Session 2026/2027 Semester 1', cvThreshold: 10,
  coordinator: 'Dr. Noor Atiqah Aizan Abdul Kadir',
};

/* ---------- state ---------- */
export const session = signal<Session | null>(null);
export const me = signal<Profile | null>(null);
export const booted = signal(false);
export const profiles = signal<Profile[]>([]);
export const students = signal<Student[]>([]);
export const assessments = signal<Assessment[]>([]);
export const notifs = signal<Notif[]>([]);
export const invites = signal<Invite[]>([]);
export const settings = signal<Settings>({ ...DEFAULT_SETTINGS });
export const rubric = signal<RubricComp[]>(cloneRubric(RUBRIC_DEFAULT));
export const rubricIsCustom = signal(false);
export const online = signal(navigator.onLine);
export const saveState = signal<{ s: 'idle' | 'saving' | 'saved' | 'error'; msg?: string }>({ s: 'idle' });
export const toasts = signal<{ id: number; text: string; kind: 'info' | 'error' | 'ok' }[]>([]);

window.addEventListener('online', () => { online.value = true; void load(); });
window.addEventListener('offline', () => { online.value = false; });

let toastId = 0;
export function toast(text: string, kind: 'info' | 'error' | 'ok' = 'info') {
  const id = ++toastId;
  toasts.value = [...toasts.value, { id, text, kind }];
  setTimeout(() => { toasts.value = toasts.value.filter((t) => t.id !== id); }, kind === 'error' ? 7000 : 3500);
}

/* ---------- derived ---------- */
export const isAdmin = computed(() => me.value?.role === 'admin');
export const comps = computed(() => rubricMap(rubric.value));
export const profileById = computed(() => Object.fromEntries(profiles.value.map((p) => [p.id, p])));
export const studentById = computed(() => Object.fromEntries(students.value.map((s) => [s.id, s])));
export const assessmentsByStudent = computed(() => {
  const m: Record<string, Assessment[]> = {};
  for (const a of assessments.value) (m[a.studentId] ||= []).push(a);
  return m;
});
export const unread = computed(() => notifs.value.filter((n) => !n.read && n.to === me.value?.id).length);
export const pastDue = computed(() => {
  const d = settings.value.dueDate;
  if (!d) return false;
  return new Date() > new Date(d + 'T23:59:59');
});

export function nameOf(id: string | null | undefined): string {
  return (id && profileById.value[id]?.name) || '';
}
export function initOf(id: string | null | undefined): string {
  return (id && profileById.value[id]?.initials) || '';
}
export function assessmentOf(sid: string, role: Role): Assessment | undefined {
  return (assessmentsByStudent.value[sid] || []).find((a) => a.role === role);
}
export function statusOf(sid: string, role: Role): 'none' | 'draft' | 'submitted' {
  return assessmentOf(sid, role)?.status || 'none';
}
export function assessorOf(s: Student, role: Role): string | null {
  return role === 'SV' ? s.sv : role === 'E1' ? s.e1 : role === 'E2' ? s.e2 : s.e3;
}
export function compileStudent(s: Student): Compiled {
  return compile({ student: s, assessments: assessmentsByStudent.value[s.id] || [], comps: comps.value, cvThreshold: settings.value.cvThreshold });
}
export function myRoles(): Record<Role, Student[]> {
  const uid = me.value?.id;
  const r: Record<Role, Student[]> = { SV: [], E1: [], E2: [], E3: [] };
  if (!uid) return r;
  for (const s of students.value) {
    if (s.sv === uid) r.SV.push(s);
    if (s.e1 === uid) r.E1.push(s);
    if (s.e2 === uid) r.E2.push(s);
    if (s.e3 === uid) r.E3.push(s);
  }
  return r;
}
export function pendingFor(uid: string): { s: Student; r: Role }[] {
  const out: { s: Student; r: Role }[] = [];
  for (const s of students.value) for (const r of ['SV', 'E1', 'E2', 'E3'] as Role[]) {
    if (assessorOf(s, r) === uid && statusOf(s.id, r) !== 'submitted') out.push({ s, r });
  }
  return out;
}

/* ---------- loading ---------- */
export async function load() {
  const [pr, st, as, nt, se] = await Promise.all([
    sb.from('profiles').select('*'),
    sb.from('students').select('*'),
    sb.from('assessments').select('*'),
    sb.from('notifs').select('*').order('at', { ascending: false }),
    sb.from('settings').select('*').eq('id', 1).maybeSingle(),
  ]);
  for (const r of [pr, st, as, nt, se]) if (r.error) throw r.error;
  profiles.value = (pr.data || []).map(rowToProfile).sort((a, b) => a.name.localeCompare(b.name));
  students.value = (st.data || []).map(rowToStudent).sort((a, b) => a.name.localeCompare(b.name));
  assessments.value = (as.data || []).map(rowToAssessment);
  notifs.value = (nt.data || []).map(rowToNotif);
  applySettingsRow(se.data);
  if (me.value?.role === 'admin') {
    const inv = await sb.from('invites').select('*').order('created_at', { ascending: false });
    if (!inv.error) invites.value = (inv.data || []).map(rowToInvite);
  }
}
function applySettingsRow(row: any) {
  const data = row?.data || {};
  settings.value = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
  if (data.rubric && Array.isArray(data.rubric) && data.rubric.length) {
    rubric.value = normaliseRubric(data.rubric); rubricIsCustom.value = true;
  } else { rubric.value = cloneRubric(RUBRIC_DEFAULT); rubricIsCustom.value = false; }
}

/* ---------- realtime ---------- */
let channel: RealtimeChannel | null = null;
/** ids of assessments currently being edited locally; realtime must not overwrite them */
export const editing = new Set<string>();

export function subscribe() {
  if (channel) return;
  channel = sb.channel('fyp-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'assessments' }, (p) => {
      if (p.eventType === 'DELETE') { assessments.value = assessments.value.filter((a) => a.id !== (p.old as any).id); return; }
      const a = rowToAssessment(p.new);
      if (editing.has(a.id) && a.assessorId === me.value?.id) return;
      upsertLocal(assessments, a);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'students' }, (p) => {
      if (p.eventType === 'DELETE') { students.value = students.value.filter((s) => s.id !== (p.old as any).id); return; }
      upsertLocal(students, rowToStudent(p.new), true);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, (p) => {
      if (p.eventType === 'DELETE') { profiles.value = profiles.value.filter((s) => s.id !== (p.old as any).id); return; }
      const prof = rowToProfile(p.new);
      upsertLocal(profiles, prof, true);
      if (prof.id === me.value?.id) me.value = prof;
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'notifs' }, (p) => {
      if (p.eventType === 'DELETE') { notifs.value = notifs.value.filter((s) => s.id !== (p.old as any).id); return; }
      const n = rowToNotif(p.new);
      notifs.value = [n, ...notifs.value.filter((x) => x.id !== n.id)].sort((a, b) => (a.at < b.at ? 1 : -1));
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, (p) => { if (p.eventType !== 'DELETE') applySettingsRow(p.new); })
    .subscribe();
}
export function unsubscribe() { if (channel) { void sb.removeChannel(channel); channel = null; } }

function upsertLocal<T extends { id: string }>(sig: { value: T[] }, item: T, sortByName = false, force = false) {
  const cur = sig.value.find((x) => x.id === item.id) as any;
  // ignore an older snapshot of a row we already hold (late realtime echo)
  if (!force && cur && cur.updatedAt && (item as any).updatedAt && String((item as any).updatedAt) < String(cur.updatedAt)) return;
  const list = sig.value.some((x) => x.id === item.id) ? sig.value.map((x) => (x.id === item.id ? item : x)) : [...sig.value, item];
  sig.value = sortByName ? list.sort((a: any, b: any) => String(a.name).localeCompare(String(b.name))) : list;
}

/* ---------- writes ---------- */
async function run(label: string, fn: () => PromiseLike<{ error: any }>): Promise<boolean> {
  saveState.value = { s: 'saving' };
  try {
    const { error } = await fn();
    if (error) throw error;
    saveState.value = { s: 'saved' };
    setTimeout(() => { if (saveState.value.s === 'saved') saveState.value = { s: 'idle' }; }, 1500);
    return true;
  } catch (e: any) {
    const msg = e?.message || String(e);
    saveState.value = { s: 'error', msg };
    toast(`${label}: ${msg}`, 'error');
    return false;
  }
}

export const uid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12);
export const nowIso = () => new Date().toISOString();

export async function saveAssessment(a: Assessment): Promise<Assessment | null> {
  upsertLocal(assessments, a);
  // update first, insert only when the row does not exist yet: an upsert would run the
  // INSERT trigger and its stricter rules against an existing row
  let saved: Assessment | null = null;
  const ok = await run('Save marks', async () => {
    const row = assessmentToRow(a);
    const { id, ...rest } = row;
    const u = await sb.from('assessments').update(rest).eq('id', id).select('*');
    if (u.error) return u;
    if (u.data && u.data.length) { saved = rowToAssessment(u.data[0]); return u; }
    const i = await sb.from('assessments').insert(row).select('*');
    if (!i.error && i.data && i.data.length) saved = rowToAssessment(i.data[0]);
    return i;
  });
  if (!ok) {
    // reload the row from the server so the UI shows the truth
    const { data } = await sb.from('assessments').select('*').eq('id', a.id).maybeSingle();
    if (data) upsertLocal(assessments, rowToAssessment(data), false, true);
    return null;
  }
  if (saved) upsertLocal(assessments, saved, false, true);
  return saved;
}
export async function deleteAssessment(id: string) {
  assessments.value = assessments.value.filter((a) => a.id !== id);
  return run('Delete marks', () => sb.from('assessments').delete().eq('id', id));
}
export async function saveStudent(s: Student) {
  upsertLocal(students, s, true);
  return run('Save student', () => sb.from('students').upsert(studentToRow(s)));
}
export async function saveStudents(list: Student[]) {
  for (const s of list) upsertLocal(students, s, true);
  return run('Save students', () => sb.from('students').upsert(list.map(studentToRow)));
}
export async function deleteStudent(id: string) {
  students.value = students.value.filter((s) => s.id !== id);
  assessments.value = assessments.value.filter((a) => a.studentId !== id);
  return run('Delete student', () => sb.from('students').delete().eq('id', id));
}
export async function saveSettings(next: Settings) {
  settings.value = next;
  return run('Save settings', () => sb.from('settings').upsert({ id: 1, data: { settings: next, rubric: rubricIsCustom.value ? rubric.value : null } }));
}
export async function saveRubric(next: RubricComp[] | null) {
  if (next) { rubric.value = normaliseRubric(next); rubricIsCustom.value = true; }
  else { rubric.value = cloneRubric(RUBRIC_DEFAULT); rubricIsCustom.value = false; }
  return run('Save rubric', () => sb.from('settings').upsert({ id: 1, data: { settings: settings.value, rubric: next ? rubric.value : null } }));
}
export async function saveProfile(p: Profile) {
  upsertLocal(profiles, p, true);
  if (p.id === me.value?.id) me.value = p;
  return run('Save lecturer', () => sb.from('profiles').update({ name: p.name, initials: p.initials, role: p.role, must_change: p.mustChange }).eq('id', p.id));
}
export async function notify(to: string, type: string, studentId: string | null) {
  const n: Notif = { id: uid(), to, from: me.value?.id || null, type, studentId, at: nowIso(), read: false };
  notifs.value = [n, ...notifs.value];
  return run('Notify', () => sb.from('notifs').insert({ id: n.id, to_id: n.to, from_id: n.from, type: n.type, student_id: n.studentId, at: n.at, read: false }));
}
export async function markRead(ids: string[]) {
  notifs.value = notifs.value.map((n) => (ids.includes(n.id) ? { ...n, read: true } : n));
  return run('Notifications', () => sb.from('notifs').update({ read: true }).in('id', ids));
}
export async function saveInvite(inv: Invite) {
  invites.value = [inv, ...invites.value.filter((i) => i.email !== inv.email)];
  return run('Invite', () => sb.from('invites').upsert({ email: inv.email, name: inv.name, initials: inv.initials, role: inv.role, created_by: me.value?.id }));
}
export async function deleteInvite(email: string) {
  invites.value = invites.value.filter((i) => i.email !== email);
  return run('Invite', () => sb.from('invites').delete().eq('email', email));
}
export async function reloadInvites() {
  const inv = await sb.from('invites').select('*').order('created_at', { ascending: false });
  if (!inv.error) invites.value = (inv.data || []).map(rowToInvite);
}

/* ---------- auth ---------- */
export async function boot() {
  const { data } = await sb.auth.getSession();
  await applySession(data.session);
  sb.auth.onAuthStateChange((ev, s) => {
    if (ev === 'PASSWORD_RECOVERY') recovery.value = true;
    if (ev === 'SIGNED_OUT') { void applySession(null); }
    else if (s && s.user.id !== session.value?.user.id) void applySession(s);
    else if (s) session.value = s;
  });
  booted.value = true;
}
export const recovery = signal(false);

async function applySession(s: Session | null) {
  session.value = s;
  if (!s) { me.value = null; unsubscribe(); profiles.value = []; students.value = []; assessments.value = []; notifs.value = []; invites.value = []; return; }
  const { data, error } = await sb.from('profiles').select('*').eq('id', s.user.id).maybeSingle();
  if (error || !data) { toast('Your account has no profile. Ask the coordinator.', 'error'); await sb.auth.signOut(); return; }
  me.value = rowToProfile(data);
  try { await load(); } catch (e: any) { toast('Could not load data: ' + (e.message || e), 'error'); }
  subscribe();
}
export async function signIn(email: string, password: string): Promise<string | null> {
  const { error } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  return error ? error.message : null;
}
export async function signOut() { await sb.auth.signOut(); }
export async function changePassword(pw: string): Promise<string | null> {
  const { error } = await sb.auth.updateUser({ password: pw });
  if (error) return error.message;
  if (me.value?.mustChange || recovery.value) {
    await sb.from('profiles').update({ must_change: false }).eq('id', me.value!.id);
    me.value = { ...me.value!, mustChange: false }; recovery.value = false;
  }
  return null;
}
export async function requestReset(email: string): Promise<string | null> {
  const { error } = await sb.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: location.origin + location.pathname });
  return error ? error.message : null;
}
