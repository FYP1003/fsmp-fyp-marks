/**
 * Fill the coordinator's KOMPILASI MASTER workbook (the PPKA template with its own formulas)
 * with submitted marks. Formatting, dropdowns and the CLO / CAP / SEMAKAN CV formulas are kept:
 * only the input cells are written, so Excel recomputes everything exactly as the master does.
 */
import { markValue } from '../engine/compile';
import { LPPA } from '../engine/rubric';
import type { Role } from '../engine/types';
import { compileStudent, initOf, students, toast } from '../store/store';

const FIRST_ROW = 8, LAST_ROW = 50, SENARAI_FIRST = 4;
const E1_COLS = ['G', 'H', 'I', 'J', 'K', 'L'], E2_COLS = ['S', 'T', 'U', 'V', 'W', 'X'], SV_COLS = ['AD', 'AE', 'AF', 'AG', 'AH', 'AI'];

export async function exportMaster() {
  const ExcelJS = await import('exceljs');
  const res = await fetch('NN00306_KOMPILASI_MASTER_template.xlsx');
  if (!res.ok) { toast('Master template not found on the server.', 'error'); return; }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await res.arrayBuffer());
  const K = wb.getWorksheet('KOMPILASI'); const S = wb.getWorksheet('SENARAI PELAJAR');
  if (!K || !S) { toast('The template is missing the KOMPILASI or SENARAI PELAJAR sheet.', 'error'); return; }
  const list = students.value;
  const capacity = LAST_ROW - FIRST_ROW + 1;
  if (list.length > capacity) toast(`The master has room for ${capacity} students; ${list.length - capacity} were left out. Extend the master's rows and re-export.`, 'error');

  const inputCols = ['E', 'F', ...E1_COLS, 'N', 'O', 'R', ...E2_COLS, 'Z', 'AA', ...SV_COLS, 'AK', 'AL', 'AN'];
  for (let i = 0; i < capacity; i++) {
    const r = FIRST_ROW + i, sr = SENARAI_FIRST + i;
    const s = list[i];
    // student list sheet
    S.getCell(`B${sr}`).value = s ? s.matric : null;
    S.getCell(`C${sr}`).value = s ? s.name : null;
    // compilation sheet: dropdown cell points at the list row; inputs cleared then filled
    K.getCell(`B${r}`).value = s ? { formula: `'SENARAI PELAJAR'!D${sr}`, result: `${s.matric} - ${s.name}` } : null;
    for (const c of inputCols) K.getCell(`${c}${r}`).value = null;
    const note = K.getCell(`AO${r}`); note.value = null;
    if (!s) continue;
    const c = compileStudent(s);
    const put = (addr: string, v: number | null | undefined) => { if (v !== null && v !== undefined) K.getCell(addr).value = Math.round(v * 100) / 100; };
    K.getCell(`E${r}`).value = initOf(s.sv) || null;
    K.getCell(`F${r}`).value = initOf(s.e1) || null;
    K.getCell(`R${r}`).value = initOf(s.e2) || null;
    const fill = (role: Role, cols: string[]) => { if (!c.A[role]) return; LPPA.forEach((k, j) => put(`${cols[j]}${r}`, c.P[role][k])); };
    fill('E1', E1_COLS); fill('E2', E2_COLS); fill('SV', SV_COLS);
    if (c.A.E1) { put(`N${r}`, c.P.E1.B1); put(`O${r}`, c.P.E1.B2); }
    if (c.A.E2) { put(`Z${r}`, c.P.E2.B1); put(`AA${r}`, c.P.E2.B2); }
    if (c.A.SV) { put(`AK${r}`, c.P.SV.C); put(`AL${r}`, c.P.SV.D); }
    if (s.late) K.getCell(`AN${r}`).value = s.late;
    // anything the master cannot express is noted beside the row
    const notes: string[] = [];
    const mod = (s.moderation || {}) as Record<string, unknown>;
    const modList = LPPA.filter((k) => markValue(mod[k]) !== null).map((k) => `${k}=${mod[k]}`);
    if (modList.length) notes.push(`Moderasi (markah dipersetujui): ${modList.join(', ')}`);
    if (c.avgSet.slice().sort().join(',') !== 'E1,E2,SV') notes.push(`Purata dalam app: ${c.avgSet.join('+')}`);
    if (s.e3 && c.A.E3) notes.push(`E3 ${initOf(s.e3)}: LPPA ${c.lppa.E3 ?? ''}, C1 ${c.P.E3.B1 ?? ''}, C2 ${c.P.E3.B2 ?? ''}`);
    if (notes.length) { note.value = notes.join(' | '); note.font = { italic: true, color: { argb: 'FFB3261E' } }; }
  }
  if (!K.getCell('AO5').value) K.getCell('AO5').value = 'NOTA DARI APP (moderasi / E3 / purata)';
  for (const sh of [K, S]) sh.getCell('A1').value = sh.getCell('A1').value; // touch to keep order
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `NN00306_FYP2_KOMPILASI_MARKAH_MASTER_${new Date().toISOString().slice(0, 10)}.xlsx`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Master workbook filled. Open it in Excel; the CLO, CAP and SEMAKAN CV sheets recalculate from the marks.', 'ok');
}
