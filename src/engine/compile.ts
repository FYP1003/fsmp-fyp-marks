/**
 * Calculation engine. Mirrors the coordinator's KOMPILASI master workbook:
 * component percentages per assessor, LPPA (report) totals, CLO totals,
 * averaging set, moderation overrides, late penalty, CV check and grade.
 * Pure functions: no store access, so they can be unit-tested and reused for export.
 */
import { GRADES, LPPA, ORAL, ROLE_COMPS } from './rubric';
import type { Assessment, Marks, Role, RubricComp, Student } from './types';

export const r2 = (x: number) => Math.round(x * 100) / 100;

export function markValue(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
}

/** Weighted raw sum of a component (sum of mark x weight). */
function rawSum(comp: RubricComp, marks: Marks | undefined): number | null {
  let sum = 0, n = 0;
  for (const a of comp.attrs) {
    const v = markValue(marks?.[a.id]?.m);
    if (v !== null) { sum += v * a.w; n++; }
  }
  return n ? sum : null;
}
export function compRaw(comp: RubricComp, marks: Marks | undefined): number | null {
  const s = rawSum(comp, marks);
  return s === null ? null : r2(s);
}

/** Component percentage: raw / max x pct, rounded to 2 dp (as in the master). */
export function compPct(comp: RubricComp, marks: Marks | undefined): number | null {
  const s = rawSum(comp, marks);
  if (s === null) return null;
  return r2(s / comp.max * comp.pct);
}

export function compComplete(comp: RubricComp, marks: Marks | undefined): { done: number; total: number } {
  const done = comp.attrs.filter((a) => markValue(marks?.[a.id]?.m) !== null).length;
  return { done, total: comp.attrs.length };
}

export function assessorPcts(a: Assessment | null, comps: Record<string, RubricComp>): Record<string, number | null> {
  const o: Record<string, number | null> = {};
  if (!a) return o;
  for (const cid of ROLE_COMPS[a.role]) {
    const c = comps[cid];
    o[cid] = c ? compPct(c, a.marks) : null;
  }
  return o;
}

export const sumNZ = (arr: (number | null | undefined)[]): number | null => {
  const v = arr.filter((x): x is number => x !== null && x !== undefined);
  return v.length ? r2(v.reduce((p, c) => p + c, 0)) : null;
};
export const avg = (arr: (number | null | undefined)[]): number | null => {
  const v = arr.filter((x): x is number => x !== null && x !== undefined);
  return v.length ? v.reduce((p, c) => p + c, 0) / v.length : null;
};
export function stdevS(arr: number[]): number | null {
  if (arr.length < 2) return null;
  const m = avg(arr) as number;
  return Math.sqrt(arr.reduce((p, x) => p + (x - m) ** 2, 0) / (arr.length - 1));
}
export function grade(x: number | null): string {
  if (x === null) return '';
  const r = Math.round(x);
  for (const [th, g] of GRADES) if (r >= th) return g;
  return 'E';
}

export function avgSetOf(s: Student): Role[] {
  const set = (s.avgSet && s.avgSet.length) ? s.avgSet.filter((r) => r !== 'E3' || s.e3) : (['E1', 'E2', 'SV'] as Role[]);
  return set;
}
export function isDefaultAvg(s: Student): boolean {
  return avgSetOf(s).slice().sort().join(',') === 'E1,E2,SV';
}

export interface Compiled {
  A: Record<Role, Assessment | null>;
  P: Record<Role, Record<string, number | null>>;
  lppa: Record<Role, number | null>;
  oral: Record<'E1' | 'E2' | 'E3', number | null>;
  compAvg: Record<string, number | null>;
  clo: (number | null)[];
  capA: number | null;
  capC: number | null;
  late: number;
  total: number | null;
  round: number | null;
  grade: string;
  cv: number | null;
  cvStatus: '' | 'OK' | 'SEMAK';
  useE3: boolean;
  avgSet: Role[];
  moderated: boolean;
}

export interface CompileInput {
  student: Student;
  /** assessments for this student, any status */
  assessments: Assessment[];
  comps: Record<string, RubricComp>;
  cvThreshold: number;
}

export function compile({ student: s, assessments, comps, cvThreshold }: CompileInput): Compiled {
  const get = (role: Role) => {
    const a = assessments.find((x) => x.studentId === s.id && x.role === role);
    return a && a.status === 'submitted' ? a : null;
  };
  const A: Record<Role, Assessment | null> = { SV: get('SV'), E1: get('E1'), E2: get('E2'), E3: s.e3 ? get('E3') : null };
  const P: Record<Role, Record<string, number | null>> = {
    SV: assessorPcts(A.SV, comps), E1: assessorPcts(A.E1, comps), E2: assessorPcts(A.E2, comps), E3: assessorPcts(A.E3, comps),
  };
  const lppa: Record<Role, number | null> = {
    SV: sumNZ(LPPA.map((c) => P.SV[c])), E1: sumNZ(LPPA.map((c) => P.E1[c])), E2: sumNZ(LPPA.map((c) => P.E2[c])), E3: sumNZ(LPPA.map((c) => P.E3[c])),
  };
  const oral = {
    E1: sumNZ(ORAL.map((c) => P.E1[c])), E2: sumNZ(ORAL.map((c) => P.E2[c])), E3: sumNZ(ORAL.map((c) => P.E3[c])),
  };
  const SET = avgSetOf(s);
  const useE3 = SET.includes('E3') && !!A.E3;
  const pick = (c: string, roles: Role[]) => roles.filter((r) => SET.includes(r)).map((r) => P[r][c]).filter((x): x is number => x !== null && x !== undefined);
  const mod = (s.moderation || {}) as Record<string, unknown>;
  const compAvg: Record<string, number | null> = {};
  for (const c of LPPA) {
    const m = markValue(mod[c]);
    compAvg[c] = m !== null ? m : avg(pick(c, ['E1', 'E2', 'SV', 'E3']));
  }
  for (const c of ORAL) compAvg[c] = avg(pick(c, ['E1', 'E2', 'E3']));
  compAvg.C = P.SV.C ?? null;
  compAvg.D = P.SV.D ?? null;
  const clo1 = sumNZ([compAvg.A2, compAvg.A3, compAvg.A4]);
  const clo2 = sumNZ([compAvg.A1, compAvg.A5, compAvg.A6, compAvg.B1]);
  const clo3 = compAvg.B2, clo4 = compAvg.D, clo5 = compAvg.C;
  const capA = sumNZ(LPPA.map((c) => compAvg[c]));
  const capC = sumNZ([compAvg.B1, compAvg.B2]);
  const late = Number(s.late) || 0;
  const parts = [capA, capC, compAvg.C, compAvg.D].filter((x): x is number => x !== null && x !== undefined);
  const total = parts.length ? r2(parts.reduce((p, c) => p + c, 0) - late) : null;
  const lp = [lppa.E1, lppa.E2, lppa.SV].filter((x): x is number => x !== null && x !== undefined);
  const cvMean = avg(lp);
  const cv = (lp.length >= 2 && cvMean) ? (stdevS(lp) as number) / cvMean * 100 : null;
  const thr = Number(cvThreshold) || 10;
  return {
    A, P, lppa, oral, compAvg, clo: [clo1, clo2, clo3, clo4, clo5], capA, capC, late, total,
    round: total === null ? null : Math.round(total), grade: grade(total), cv,
    cvStatus: cv === null ? '' : (cv < thr ? 'OK' : 'SEMAK'), useE3, avgSet: SET,
    moderated: LPPA.some((c) => markValue(mod[c]) !== null),
  };
}

export function fmt2(x: number | null | undefined): string {
  return x === null || x === undefined ? '' : x.toFixed(2);
}
export function fmt1(x: number | null | undefined): string {
  return x === null || x === undefined ? '' : (Math.round(x * 100) / 100).toString();
}
