import * as XLSX from 'xlsx';
import { avg, compPct, markValue, sumNZ } from '../engine/compile';
import { LPPA, MASTER_LABEL, ROLE_COMPS } from '../engine/rubric';
import type { Role } from '../engine/types';
import { assessmentOf, assessorOf, compileStudent, comps, initOf, nameOf, rubric, settings, students } from '../store/store';

const v = (x: number | null | undefined) => (x === null || x === undefined ? '' : Math.round(x * 100) / 100);

function fmtSheet(ws: XLSX.WorkSheet, intHeaders: string[], headerRow: number) {
  const ref = ws['!ref']; if (!ref) return ws;
  const range = XLSX.utils.decode_range(ref);
  const ints = new Set<number>();
  for (let c = range.s.c; c <= range.e.c; c++) { const h = ws[XLSX.utils.encode_cell({ r: headerRow, c })]; if (h && intHeaders.some((x) => String(h.v).toUpperCase().startsWith(x.toUpperCase()))) ints.add(c); }
  for (let r = headerRow + 1; r <= range.e.r; r++) for (let c = range.s.c; c <= range.e.c; c++) { const cell = ws[XLSX.utils.encode_cell({ r, c })]; if (cell && cell.t === 'n') cell.z = ints.has(c) ? '0' : '0.00'; }
  ws['!cols'] = Array.from({ length: range.e.c + 1 }, (_, c) => ({ wch: c <= 2 ? 14 : 10 }));
  return ws;
}

/** KOMPILASI workbook in the master's column order, plus CLO, CAP and CV sheets. */
export function exportCompilation() {
  const st = settings.value; const cols = [...LPPA];
  const K: any[][] = [[`KOMPILASI MARKAH ${st.course} - ${st.session}`], [], ['Bil.', 'No. Pelajar', 'Nama Pelajar', 'Penyelia (inisial)', 'Inisial E1', ...cols.map((c) => MASTER_LABEL[c]), 'JUMLAH A - LPPA (60%)', 'C1 Kognitif', 'C2 Komunikasi', 'JUMLAH C - LISAN (30%)', 'JUMLAH E1 (90%)', 'Inisial E2', ...cols.map((c) => MASTER_LABEL[c]), 'JUMLAH A - LPPA (60%)', 'C1 Kognitif', 'C2 Komunikasi', 'JUMLAH C - LISAN (30%)', 'JUMLAH E2 (90%)', ...cols.map((c) => MASTER_LABEL[c]), 'JUMLAH A - LPPA (60%)', 'D Etika dan Profesionalisme', 'E Kemahiran Personal', 'JUMLAH SV (70%)', 'MARKAH DIPOTONG (lewat hantar)', 'MODERASI (LPPA)', 'NOTA MODERASI', 'Inisial E3', ...cols.map((c) => 'E3 ' + MASTER_LABEL[c]), 'E3 JUMLAH A', 'E3 C1', 'E3 C2', 'PENILAI DALAM PURATA']];
  const CLO: any[][] = [[`CLO ${st.course} - ${st.session}`], [], ['Bil.', 'MATRIC NO', 'NAME', 'CLO1 (PLO7)', 'CLO2 (PLO3)', 'CLO3 (PLO6)', 'CLO4 (PLO8)', 'CLO5 (PLO5)', 'JUMLAH']];
  const CAP: any[][] = [[`CAP ${st.course} - ${st.session}`], [], ['Bil.', 'MATRIC NO', 'NAME', 'A: LPPA (60%)', 'C: ORAL (30%)', 'D: ETHICS (5%)', 'E: PERSONAL (5%)', 'LATE SUBMISSION', 'TOTAL (100%)', 'MARKAH AKHIR (BULAT)', 'GRED']];
  const CV: any[][] = [[`SEMAKAN CV ${st.course} - ${st.session}`], [], ['Bil.', 'No. Pelajar', 'Nama', 'LPPA E1 (60)', 'LPPA E2 (60)', 'LPPA SV (60)', 'Purata', 'CV %', 'Status']];
  students.value.forEach((s, i) => {
    const c = compileStudent(s);
    const ex = (r: 'E1' | 'E2') => [initOf(assessorOf(s, r)), ...cols.map((k) => (c.A[r] ? v(c.P[r][k]) : '')), v(c.lppa[r]), c.A[r] ? v(c.P[r].B1) : '', c.A[r] ? v(c.P[r].B2) : '', v(c.oral[r]), v(sumNZ([c.lppa[r], c.oral[r]]))];
    const mod = (s.moderation || {}) as Record<string, any>;
    K.push([i + 1, s.matric, s.name, initOf(s.sv), ...ex('E1'), ...ex('E2'), ...cols.map((k) => (c.A.SV ? v(c.P.SV[k]) : '')), v(c.lppa.SV), c.A.SV ? v(c.P.SV.C) : '', c.A.SV ? v(c.P.SV.D) : '', v(sumNZ([c.lppa.SV, c.P.SV.C, c.P.SV.D])), s.late || '', c.moderated ? cols.map((k) => (markValue(mod[k]) !== null ? `${k}=${mod[k]}` : '')).filter(Boolean).join('; ') : '', mod.note || '', s.e3 ? initOf(s.e3) : '', ...cols.map((k) => (c.A.E3 ? v(c.P.E3[k]) : '')), v(c.lppa.E3), c.A.E3 ? v(c.P.E3.B1) : '', c.A.E3 ? v(c.P.E3.B2) : '', c.avgSet.join('+')]);
    CLO.push([i + 1, s.matric, s.name, ...c.clo.map(v), v(sumNZ(c.clo))]);
    CAP.push([i + 1, s.matric, s.name, v(c.capA), v(c.capC), v(c.compAvg.C), v(c.compAvg.D), s.late || '', v(c.total), c.round ?? '', c.grade]);
    const lp = [c.lppa.E1, c.lppa.E2, c.lppa.SV];
    CV.push([i + 1, s.matric, s.name, v(lp[0]), v(lp[1]), v(lp[2]), v(avg(lp)), c.cv === null ? '' : Math.round(c.cv * 10) / 10, c.cvStatus]);
  });
  const wb = XLSX.utils.book_new();
  ([['KOMPILASI', K], ['CLO', CLO], ['CAP', CAP], ['SEMAKAN CV', CV]] as [string, any[][]][]).forEach(([n, d]) => XLSX.utils.book_append_sheet(wb, fmtSheet(XLSX.utils.aoa_to_sheet(d), ['Bil.', 'MARKAH AKHIR (BULAT)'], 2), n));
  XLSX.writeFile(wb, `NN00306_KOMPILASI_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/** Every attribute mark and comment, one sheet wide, one long, one summary. */
export function exportFull() {
  const st = settings.value; const R = rubric.value; const C = comps.value;
  const attrs = R.flatMap((c) => c.attrs.map((a) => ({ cid: c.id, a })));
  const roles: Role[] = ['SV', 'E1', 'E2', 'E3'];
  const W: any[][] = [[`FULL MARKS ${st.course} - ${st.session} (0 to 4 per attribute; weight in brackets)`], [], ['Bil.', 'Matric', 'Student', 'Role', 'Assessor', 'Initials', 'Status', 'Submitted at', ...attrs.map((x) => `${x.a.id} (x${x.a.w})`), ...R.map((c) => `${c.id} %`), 'ASSESSOR TOTAL (%)']];
  const L: any[][] = [[`ATTRIBUTE MARKS AND COMMENTS ${st.course} - ${st.session}`], [], ['Matric', 'Student', 'Role', 'Assessor', 'Component', 'Attribute', 'Mark (0 to 4)', 'Weight', 'Weighted', 'Comment']];
  const S: any[][] = [[`STUDENT SUMMARY ${st.course} - ${st.session}`], [], ['Bil.', 'Matric', 'Student', 'Title', 'SV', 'E1', 'E2', 'E3', 'Assessors in average', ...R.map((c) => `${c.id} average`), 'A LPPA (60)', 'C Oral (30)', 'D Ethics (5)', 'E Personal (5)', 'Late penalty', 'TOTAL', 'Rounded', 'Grade', 'CV %', 'CV status', 'Moderation', 'Moderation note']];
  let bil = 0;
  students.value.forEach((s, i) => {
    for (const r of roles) {
      const id = assessorOf(s, r); if (!id) continue;
      const a = assessmentOf(s.id, r); const marks = a ? a.marks : {}; bil++;
      W.push([bil, s.matric, s.name, r, nameOf(id), initOf(id), a ? (a.status === 'submitted' ? 'Submitted' : 'Draft') : 'Not started', a?.submittedAt ? new Date(a.submittedAt).toLocaleString('en-GB') : '', ...attrs.map((x) => (ROLE_COMPS[r].includes(x.cid) ? (markValue(marks[x.a.id]?.m) ?? '') : 'n/a')), ...R.map((c) => (ROLE_COMPS[r].includes(c.id) ? v(compPct(c, marks)) : 'n/a')), v(sumNZ(ROLE_COMPS[r].map((cid) => compPct(C[cid], marks))))]);
      for (const x of attrs) {
        if (!ROLE_COMPS[r].includes(x.cid)) continue;
        const m = marks[x.a.id]; const mv = markValue(m?.m);
        if (!m || (mv === null && !(m.c && m.c.trim()))) continue;
        L.push([s.matric, s.name, r, nameOf(id), x.cid, x.a.id, mv ?? '', x.a.w, mv === null ? '' : Math.round(mv * x.a.w * 100) / 100, m.c || '']);
      }
    }
    const c = compileStudent(s); const mod = (s.moderation || {}) as Record<string, any>;
    S.push([i + 1, s.matric, s.name, s.title, initOf(s.sv), initOf(s.e1), initOf(s.e2), s.e3 ? initOf(s.e3) : '', c.avgSet.join('+'), ...R.map((x) => v(c.compAvg[x.id])), v(c.capA), v(c.capC), v(c.compAvg.C), v(c.compAvg.D), s.late || '', v(c.total), c.round ?? '', c.grade, c.cv === null ? '' : Math.round(c.cv * 10) / 10, c.cvStatus, c.moderated ? LPPA.map((k) => (markValue(mod[k]) !== null ? `${k}=${mod[k]}` : '')).filter(Boolean).join('; ') : '', mod.note || '']);
  });
  const wb = XLSX.utils.book_new();
  ([['Marks by assessor', W], ['Attributes and comments', L], ['Student summary', S]] as [string, any[][]][]).forEach(([n, d]) => XLSX.utils.book_append_sheet(wb, fmtSheet(XLSX.utils.aoa_to_sheet(d), ['Bil.', 'Rounded', 'Weight', 'Mark'], 2), n));
  XLSX.writeFile(wb, `NN00306_FULL_MARKS_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportBackupJson() {
  const data = { exportedAt: new Date().toISOString(), settings: settings.value, rubric: rubric.value, students: students.value, assessments: students.value.flatMap((s) => (['SV', 'E1', 'E2', 'E3'] as Role[]).map((r) => assessmentOf(s.id, r)).filter(Boolean)) };
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `NN00306_backup_${new Date().toISOString().slice(0, 10)}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Student list template: fixed headers, an example row, and a sheet of lecturer initials to copy from. */
export function exportStudentTemplate() {
  const rows: any[][] = [
    ['Matric No', 'Student Name', 'FYP Title', 'Supervisor (initials)', 'Examiner 1 (initials)', 'Examiner 2 (initials)'],
    ['BN23110001', 'EXAMPLE STUDENT (delete this row)', 'EXAMPLE TITLE OF THE PROJECT', 'ABC', 'DEF', 'GHI'],
  ];
  for (const s of students.value) rows.push([s.matric, s.name, s.title, initOf(s.sv), initOf(s.e1), initOf(s.e2)]);
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 14 }, { wch: 38 }, { wch: 70 }, { wch: 20 }, { wch: 20 }, { wch: 20 }];
  const lect: any[][] = [['Initials', 'Name', 'Email']];
  for (const p of (Object.values(profilesSnapshot()) as any[])) lect.push([p.initials, p.name, p.email]);
  const wl = XLSX.utils.aoa_to_sheet(lect);
  wl['!cols'] = [{ wch: 10 }, { wch: 40 }, { wch: 32 }];
  const notes = XLSX.utils.aoa_to_sheet([
    ['How to use this template'],
    ['1. Keep the header row exactly as it is. Column order does not matter, but the header text does.'],
    ['2. One student per row. Matric No and Student Name are required; title and assessors may be left blank and filled in the app later.'],
    ['3. Use the initials from the Lecturers sheet for Supervisor, Examiner 1 and Examiner 2. Email or full name also works.'],
    ['4. Delete the example row before uploading.'],
    ['5. Upload under Coordinator, Students, Import list. Existing matric numbers are updated only if you tick "Update existing".'],
  ]);
  notes['!cols'] = [{ wch: 120 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Students');
  XLSX.utils.book_append_sheet(wb, wl, 'Lecturers');
  XLSX.utils.book_append_sheet(wb, notes, 'How to use');
  XLSX.writeFile(wb, `NN00306_student_list_template.xlsx`);
}
function profilesSnapshot() { return Object.fromEntries(profilesList().map((p) => [p.id, p])); }
import { profiles as _profiles } from '../store/store';
function profilesList() { return _profiles.value; }
