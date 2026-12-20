import { describe, expect, it } from 'vitest';
import { compile, compPct, grade } from './compile';
import { RUBRIC_DEFAULT, ROLE_COMPS, rubricMap } from './rubric';
import type { Assessment, Marks, Role, Student } from './types';
// @ts-ignore legacy JS extracted from the September app
import { legacyCompile, legacyStore } from '../../test/legacy_engine.mjs';

const comps = rubricMap(RUBRIC_DEFAULT);

function rng(seed: number) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
}

function marksFor(role: Role, r: () => number, partial = false): Marks {
  const m: Marks = {};
  for (const cid of ROLE_COMPS[role]) for (const a of comps[cid].attrs) {
    if (partial && r() < 0.2) continue;
    m[a.id] = { m: Math.round(r() * 40) / 10, c: '' };
  }
  return m;
}

function student(i: number, extra: Partial<Student> = {}): Student {
  return { id: 's' + i, matric: 'BN' + i, name: 'S' + i, title: 'T', sv: 'u1', e1: 'u2', e2: 'u3', e3: null, avgSet: null, vivaDate: null, vivaTime: null, vivaVenue: null, late: 0, moderation: null, ...extra };
}
function assess(s: Student, role: Role, marks: Marks, status: 'draft' | 'submitted' = 'submitted'): Assessment {
  return { id: s.id + role, studentId: s.id, assessorId: 'x', role, marks, status, submittedAt: null, updatedAt: '', unlockRequested: false, override: false };
}

function legacy(s: Student, as: Assessment[]) {
  legacyStore.d.assessments = as;
  return legacyCompile(s);
}

describe('engine matches the legacy app', () => {
  it('component pct: 2-dp rounding and max', () => {
    expect(comps.A4.max).toBe(20);
    expect(compPct(comps.A1, { 'A1.1': { m: 4 }, 'A1.2': { m: 4 } })).toBe(5);
    expect(compPct(comps.A1, { 'A1.1': { m: 3 } })).toBe(1.88);
    expect(compPct(comps.A1, {})).toBeNull();
  });
  it('grades', () => {
    expect(grade(89.5)).toBe('A+');
    expect(grade(89.4)).toBe('A');
    expect(grade(0)).toBe('E');
    expect(grade(null)).toBe('');
  });
  it('random full cases agree with legacy compile', () => {
    const r = rng(42);
    for (let i = 0; i < 300; i++) {
      const s = student(i, { late: r() < 0.2 ? Math.round(r() * 10) / 2 : 0 });
      if (r() < 0.3) s.e3 = 'u4';
      if (r() < 0.3) s.avgSet = (['E1', 'E2', 'SV', 'E3'] as Role[]).filter(() => r() < 0.7);
      if (r() < 0.3) s.moderation = { A1: r() < 0.5 ? Math.round(r() * 500) / 100 : null, A3: r() < 0.5 ? 2.5 : null };
      const as: Assessment[] = [];
      for (const role of ['SV', 'E1', 'E2', 'E3'] as Role[]) {
        if (role === 'E3' && !s.e3) continue;
        if (r() < 0.15) continue;
        as.push(assess(s, role, marksFor(role, r, r() < 0.3), r() < 0.2 ? 'draft' : 'submitted'));
      }
      const n = compile({ student: s, assessments: as, comps, cvThreshold: 10 });
      const l = legacy(s, as);
      expect(n.total).toBe(l.total);
      expect(n.round).toBe(l.round);
      expect(n.grade).toBe(l.grade);
      expect(n.capA).toBe(l.capA);
      expect(n.capC).toBe(l.capC);
      expect(n.clo).toEqual(l.clo);
      expect(n.cv === null ? null : n.cv.toFixed(6)).toBe(l.cv === null ? null : l.cv.toFixed(6));
      expect(n.cvStatus).toBe(l.cvStatus);
      expect(n.lppa).toEqual(l.lppa);
      expect(n.compAvg).toEqual(l.compAvg);
      expect(n.moderated).toBe(l.moderated);
      expect(n.avgSet).toEqual(l.avgSet);
    }
  });
});
