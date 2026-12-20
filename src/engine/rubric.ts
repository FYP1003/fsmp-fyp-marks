import raw from './rubric_default.json';
import type { Role, RubricAttr, RubricComp } from './types';

export const ROLE_COMPS: Record<Role, string[]> = {
  SV: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'C', 'D'],
  E1: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'B1', 'B2'],
  E2: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'B1', 'B2'],
  E3: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'B1', 'B2'],
};
export const LPPA = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'] as const;
export const ORAL = ['B1', 'B2'] as const;

/** Column labels used in the coordinator's KOMPILASI master workbook. */
export const MASTER_LABEL: Record<string, string> = {
  A1: 'A1 Abstract', A2: 'A2 Chapter 1', A3: 'A3 Chapter 2', A4: 'A4 Chapter 3', A5: 'A5 Chapter 4', A6: 'A6 Chapter 5',
  B1: 'C1 Cognitive', B2: 'C2 Communication', C: 'D Ethics', D: 'E Personal Skills',
};

export const GRADES: [number, string][] = [
  [90, 'A+'], [80, 'A'], [75, 'A-'], [70, 'B+'], [65, 'B'], [60, 'B-'], [55, 'C+'], [50, 'C'], [45, 'C-'], [40, 'D+'], [35, 'D'], [0, 'E'],
];

export const LEVELS = ['Very weak 0 to 1.0', 'Weak 1.1 to 2.0', 'Satisfactory 2.1 to 3.0', 'Good 3.1 to 4.0'];

/** Normalise any stored rubric (legacy bilingual shapes included) into the English-only shape. */
export function normaliseRubric(input: unknown): RubricComp[] {
  const list = Array.isArray(input) ? (input as any[]) : [];
  return list.map((c) => {
    const attrs: RubricAttr[] = (c.attrs || []).map((a: any) => {
      const text = a.text_en ?? splitFirst(a.text);
      const d = a.d_en ?? (a.d || ['', '', '', '']).map(splitFirst);
      return { id: String(a.id), w: Number(a.w) || 1, text_en: text || '', d_en: pad4(d) };
    });
    const max = attrs.reduce((s, a) => s + a.w * 4, 0);
    return {
      id: String(c.id), tab: c.tab || String(c.id)[0], clo: c.clo || '',
      title_en: c.title_en ?? c.title ?? '', pct: Number(c.pct) || 0,
      assessors_en: c.assessors_en ?? c.assessors ?? '', clo_text_en: c.clo_text_en ?? c.clo_text ?? '',
      attrs, max,
    };
  });
}
function splitFirst(s: unknown): string {
  const L = String(s || '').split('\n');
  const k = Math.floor(L.length / 2);
  return L.slice(0, L.length - k).join('\n').trim();
}
function pad4(d: string[]): [string, string, string, string] {
  return [d[0] || '', d[1] || '', d[2] || '', d[3] || ''];
}

export const RUBRIC_DEFAULT: RubricComp[] = normaliseRubric(raw);

export function rubricMap(r: RubricComp[]): Record<string, RubricComp> {
  return Object.fromEntries(r.map((c) => [c.id, c]));
}

export function cloneRubric(r: RubricComp[]): RubricComp[] {
  return JSON.parse(JSON.stringify(r));
}
