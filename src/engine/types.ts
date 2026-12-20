export type Role = 'SV' | 'E1' | 'E2' | 'E3';
export type UserRole = 'admin' | 'lecturer';
export type AssessStatus = 'draft' | 'submitted';

export interface Profile {
  id: string;
  email: string;
  name: string;
  initials: string;
  role: UserRole;
  mustChange: boolean;
}

export interface Student {
  id: string;
  matric: string;
  name: string;
  title: string;
  sv: string | null;
  e1: string | null;
  e2: string | null;
  e3: string | null;
  avgSet: Role[] | null;
  vivaDate: string | null;
  vivaTime: string | null;
  vivaVenue: string | null;
  late: number;
  moderation: Moderation | null;
}

export interface Moderation {
  note?: string;
  by?: string;
  at?: string;
  A1?: number | null;
  A2?: number | null;
  A3?: number | null;
  A4?: number | null;
  A5?: number | null;
  A6?: number | null;
}

export interface MarkEntry {
  m?: number | string | null;
  c?: string;
}
export type Marks = Record<string, MarkEntry>;

export interface Assessment {
  id: string;
  studentId: string;
  assessorId: string;
  role: Role;
  marks: Marks;
  status: AssessStatus;
  submittedAt: string | null;
  updatedAt: string;
  unlockRequested: boolean;
  override: boolean;
}

export interface Notif {
  id: string;
  to: string;
  from: string | null;
  type: string;
  studentId: string | null;
  at: string;
  read: boolean;
}

export interface Settings {
  course: string;
  session: string;
  coordinator: string;
  cvThreshold: number;
  dueDate?: string;
}

export interface Invite {
  email: string;
  name: string;
  initials: string;
  role: UserRole;
  createdAt: string;
  usedAt: string | null;
}

export interface RubricAttr {
  id: string;
  w: number;
  text_en: string;
  d_en: [string, string, string, string];
}
export interface RubricComp {
  id: string;
  tab: string;
  clo: string;
  title_en: string;
  pct: number;
  assessors_en: string;
  clo_text_en: string;
  attrs: RubricAttr[];
  max: number;
}
