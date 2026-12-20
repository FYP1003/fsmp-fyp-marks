import type { Assessment, Role, Student } from '../engine/types';
import { assessmentOf, assessorOf, me, nameOf, notify, nowIso, pendingFor, profileById, saveAssessment, settings, statusOf, toast, uid } from './store';
import { openModal } from '../ui/primitives';
import { EmailDraft } from '../ui/EmailDraft';

export const ROLE_LABEL: Record<Role, string> = { SV: 'Supervisor', E1: 'Examiner 1', E2: 'Examiner 2', E3: 'Examiner 3' };

export interface Draft { to: string; subject: string; body: string }
export function mailto(to: string, subject: string, body: string): Draft { return { to, subject, body }; }
export const outlookLink = (d: Draft) => `https://outlook.office.com/mail/deeplink/compose?to=${encodeURIComponent(d.to)}&subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.body)}`;
export const mailtoLink = (d: Draft) => `mailto:${encodeURIComponent(d.to)}?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.body)}`;
/** Show the draft with a choice of Outlook on the web, the device's mail app, or copy. */
export function openMail(d: Draft) {
  openModal(<EmailDraft d={d} />, { title: 'Email draft', wide: true });
}

/** Create the draft row for an assessor if none exists yet. */
export async function ensureAssessment(s: Student, role: Role): Promise<Assessment | null> {
  const ex = assessmentOf(s.id, role);
  if (ex) return ex;
  const assessorId = assessorOf(s, role);
  if (!assessorId) return null;
  const a: Assessment = { id: uid(), studentId: s.id, assessorId, role, marks: {}, status: 'draft', submittedAt: null, updatedAt: nowIso(), unlockRequested: false, override: false };
  return saveAssessment(a);
}

export async function requestUnlock(s: Student, role: Role) {
  const a = assessmentOf(s.id, role);
  if (!a) return;
  const ok = await saveAssessment({ ...a, unlockRequested: true });
  if (!ok) return;
  const admins = Object.values(profileById.value).filter((p) => p.role === 'admin');
  for (const ad of admins) await notify(ad.id, 'unlockReq', s.id);
  toast('Unlock request sent to the coordinator.', 'ok');
}

/** Coordinator: unlock a submitted assessment so the assessor can edit once more. */
export async function unlock(s: Student, role: Role) {
  const a = assessmentOf(s.id, role);
  if (!a) return;
  const ok = await saveAssessment({ ...a, status: 'draft', override: true, unlockRequested: false });
  if (!ok) return;
  await notify(a.assessorId, 'unlocked', s.id);
  toast(`${role} for ${s.name} unlocked.`, 'ok');
}

/** Supervisor: nudge examiners who have not submitted. */
export async function requestExaminers(s: Student) {
  const targets = (['E1', 'E2', 'E3'] as Role[]).map((r) => [r, assessorOf(s, r)] as const).filter(([r, id]) => id && statusOf(s.id, r) !== 'submitted');
  for (const [, id] of targets) await notify(id!, 'request', s.id);
  const emails = targets.map(([, id]) => profileById.value[id!]?.email).filter(Boolean).join(',');
  toast(targets.length ? 'Reminder sent in the app.' : 'All examiners have submitted.', 'ok');
  if (emails) {
    const body = `Dear colleague,\n\nA gentle reminder that the FYP2 (NN00306) assessment for the student below is still pending in Nutrition FYP2 Marks:\n\n${s.name} (${s.matric})\n${s.title}\n\nThank you.\n${me.value?.name}`;
    openMail(mailto(emails, `FYP2 NN00306 assessment reminder: ${s.name}`, body));
  }
}

export function reminderLink(uidv: string): Draft {
  const u = profileById.value[uidv];
  const list = pendingFor(uidv).map(({ s, r }) => `- ${s.name} (${s.matric}): ${ROLE_LABEL[r]}`).join('\n');
  const body = `Dear ${u?.name || 'colleague'},\n\nThe following FYP2 (NN00306) assessments are still pending in Nutrition FYP2 Marks:\n\n${list}\n\nPlease sign in and complete them${settings.value.dueDate ? ` by ${settings.value.dueDate}` : ''}. Thank you.\n\n${settings.value.coordinator}`;
  return mailto(u?.email || '', 'FYP2 NN00306: pending assessments', body);
}

export function vivaMail(s: Student): Draft {
  const to = [s.sv, s.e1, s.e2, s.e3].map((id) => id && profileById.value[id]?.email).filter(Boolean).join(',');
  const body = `Dear colleagues,\n\nViva voce for FYP2 (NN00306):\n\nStudent: ${s.name} (${s.matric})\nTitle: ${s.title}\nDate: ${s.vivaDate || ''}\nTime: ${s.vivaTime || ''}\nVenue: ${s.vivaVenue || ''}\n\nSupervisor: ${nameOf(s.sv)}\nExaminer 1: ${nameOf(s.e1)}\nExaminer 2: ${nameOf(s.e2)}${s.e3 ? `\nExaminer 3: ${nameOf(s.e3)}` : ''}\n\nPlease key in your marks in Nutrition FYP2 Marks after the session. Thank you.\n\n${settings.value.coordinator}`;
  return mailto(to, `FYP2 NN00306 viva voce: ${s.name}`, body);
}

export function e3Mail(s: Student): Draft {
  const u = s.e3 ? profileById.value[s.e3] : null;
  const body = `Dear ${u?.name || ''},\n\nYou are appointed as Examiner 3 (E3) for the student below because the marks differ beyond the threshold:\n\nStudent: ${s.name} (${s.matric})\nTitle: ${s.title}\n\nPlease sign in to Nutrition FYP2 Marks and complete the assessment under E3. Thank you.\n\n${settings.value.coordinator}`;
  return mailto(u?.email || '', `FYP2 NN00306 Examiner 3 (E3) appointment: ${s.name}`, body);
}
