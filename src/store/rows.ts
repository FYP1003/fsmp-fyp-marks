import type { Assessment, Invite, Notif, Profile, Student } from '../engine/types';

const nz = <T,>(v: T | '' | undefined): T | null => (v === '' || v === undefined ? null : (v as T));

export const rowToProfile = (r: any): Profile => ({
  id: r.id, email: r.email, name: r.name || '', initials: r.initials || '', role: r.role === 'admin' ? 'admin' : 'lecturer', mustChange: !!r.must_change,
});

export const rowToStudent = (r: any): Student => ({
  id: r.id, matric: r.matric, name: r.name, title: r.title || '',
  sv: r.sv || null, e1: r.e1 || null, e2: r.e2 || null, e3: r.e3 || null,
  avgSet: Array.isArray(r.avg_set) && r.avg_set.length ? r.avg_set : null,
  vivaDate: r.viva_date || null, vivaTime: r.viva_time || null, vivaVenue: r.viva_venue || null,
  late: Number(r.late) || 0, moderation: r.moderation || null,
});
export const studentToRow = (s: Student) => ({
  id: s.id, matric: s.matric, name: s.name, title: s.title,
  sv: nz(s.sv), e1: nz(s.e1), e2: nz(s.e2), e3: nz(s.e3),
  avg_set: s.avgSet && s.avgSet.length ? s.avgSet : null,
  viva_date: nz(s.vivaDate), viva_time: nz(s.vivaTime), viva_venue: nz(s.vivaVenue),
  late: Number(s.late) || 0, moderation: s.moderation || null,
});

export const rowToAssessment = (r: any): Assessment => ({
  id: r.id, studentId: r.student_id, assessorId: r.assessor_id, role: r.role, marks: r.marks || {},
  status: r.status, submittedAt: r.submitted_at, updatedAt: r.updated_at, unlockRequested: !!r.unlock_requested, override: !!r.override,
});
export const assessmentToRow = (a: Assessment) => ({
  id: a.id, student_id: a.studentId, assessor_id: a.assessorId, role: a.role, marks: a.marks || {},
  status: a.status, unlock_requested: !!a.unlockRequested, override: !!a.override,
});

export const rowToNotif = (r: any): Notif => ({
  id: r.id, to: r.to_id, from: r.from_id || null, type: r.type, studentId: r.student_id || null, at: r.at, read: !!r.read,
});

export const rowToInvite = (r: any): Invite => ({
  email: r.email, name: r.name || '', initials: r.initials || '', role: r.role === 'admin' ? 'admin' : 'lecturer', createdAt: r.created_at, usedAt: r.used_at || null,
});
