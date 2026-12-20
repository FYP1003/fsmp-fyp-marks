import { useState } from 'preact/hooks';
import { fmt2, isDefaultAvg } from '../engine/compile';
import { LPPA } from '../engine/rubric';
import { compileStudent, initOf, saveStudent, settings, students } from '../store/store';
import { Chip, go } from '../ui/primitives';

export function AdminCompile() {
  const cols = [...LPPA];
  const [late, setLate] = useState<Record<string, string>>({});
  return (
    <div class="stack">
      <div class="row between">
        <p class="small muted" style="max-width:640px">Only submitted marks are counted. Columns follow the KOMPILASI master workbook; CLO, CAP and CV are computed exactly as in the master sheets. Edit the late penalty inline (press Enter or leave the box to save). "Fill KOMPILASI MASTER" writes the marks into your official master workbook (PPKA template); its CLO, CAP and SEMAKAN CV sheets then recalculate in Excel.</p>
        <div class="row"><button class="primary" onClick={() => void import('../export/master').then((m) => m.exportMaster())}>⬇ Fill KOMPILASI MASTER</button><button onClick={() => void import('../export/xlsx').then((m) => m.exportCompilation())}>⬇ Simple compilation</button><button onClick={() => void import('../export/xlsx').then((m) => m.exportFull())}>⬇ Full marks and comments</button><button onClick={() => void import('../export/xlsx').then((m) => m.exportBackupJson())}>⬇ Backup (json)</button></div>
      </div>
      <div class="tablewrap" style="max-height:72vh;overflow:auto"><table style="font-size:.84rem">
        <thead>
          <tr><th rowSpan={2}>Bil.</th><th rowSpan={2}>Matric</th><th rowSpan={2}>Student</th><th rowSpan={2}>SV</th>
            <th colSpan={10} class="center" style="color:var(--e1)">Examiner 1</th><th colSpan={10} class="center" style="color:var(--e2)">Examiner 2</th><th colSpan={10} class="center" style="color:var(--sv)">Supervisor</th>
            <th rowSpan={2}>Late</th><th colSpan={5} class="center">CLO</th><th rowSpan={2}>A/60</th><th rowSpan={2}>C/30</th><th rowSpan={2}>Total</th><th rowSpan={2}>Grade</th><th rowSpan={2}>CV</th><th rowSpan={2}></th></tr>
          <tr>{(['E1', 'E2'] as const).map((r) => <>{[<th key={r + 'i'}>Ini.</th>, ...cols.map((c) => <th class="num" key={r + c}>{c}</th>), <th class="num" key={r + 'A'}>A</th>, <th class="num" key={r + 'C1'}>C1</th>, <th class="num" key={r + 'C2'}>C2</th>]}</>)}
            <th>Ini.</th>{cols.map((c) => <th class="num" key={'sv' + c}>{c}</th>)}<th class="num">A</th><th class="num">D</th><th class="num">E</th>{[1, 2, 3, 4, 5].map((i) => <th class="num" key={i}>CLO{i}</th>)}</tr>
        </thead>
        <tbody>
          {students.value.map((s, i) => { const c = compileStudent(s); const ex = (r: 'E1' | 'E2') => <>{[<td key="i">{initOf(r === 'E1' ? s.e1 : s.e2)}</td>, ...cols.map((k) => <td class="num" key={k}>{c.A[r] ? fmt2(c.P[r][k]) : ''}</td>), <td class="num" key="A"><b>{fmt2(c.lppa[r])}</b></td>, <td class="num" key="B1">{c.A[r] ? fmt2(c.P[r].B1) : ''}</td>, <td class="num" key="B2">{c.A[r] ? fmt2(c.P[r].B2) : ''}</td>]}</>;
            return (
              <tr key={s.id}>
                <td>{i + 1}</td><td>{s.matric}</td><td style="white-space:nowrap"><b>{s.name}</b>{c.moderated && <> <Chip kind="info">moderated</Chip></>}{!isDefaultAvg(s) && <> <Chip kind="info">{c.avgSet.join('+')}</Chip></>}{s.e3 && <> <Chip kind="role-E3">E3 {initOf(s.e3)}</Chip></>}</td><td>{initOf(s.sv)}</td>
                {ex('E1')}{ex('E2')}
                <td>{initOf(s.sv)}</td>{cols.map((k) => <td class="num" key={k}>{c.A.SV ? fmt2(c.P.SV[k]) : ''}</td>)}<td class="num"><b>{fmt2(c.lppa.SV)}</b></td><td class="num">{c.A.SV ? fmt2(c.P.SV.C) : ''}</td><td class="num">{c.A.SV ? fmt2(c.P.SV.D) : ''}</td>
                <td><input type="number" min={0} step={0.5} value={late[s.id] ?? (s.late || '')} style="width:70px;text-align:right" title="Late submission penalty (marks)"
                  onInput={(e) => setLate({ ...late, [s.id]: (e.target as HTMLInputElement).value })}
                  onBlur={async () => { if (late[s.id] === undefined) return; const n = Number(late[s.id]) || 0; if (n !== s.late) await saveStudent({ ...s, late: n }); const nx = { ...late }; delete nx[s.id]; setLate(nx); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} /></td>
                {c.clo.map((x, j) => <td class="num" key={j}>{fmt2(x)}</td>)}
                <td class="num">{fmt2(c.capA)}</td><td class="num">{fmt2(c.capC)}</td><td class="num"><b>{c.total === null ? '' : c.round}</b> <span class="small muted">{fmt2(c.total)}</span></td><td><b>{c.grade}</b></td>
                <td>{c.cvStatus ? <Chip kind={c.cvStatus === 'SEMAK' ? 'semak' : 'ok'}>{c.cv!.toFixed(1)}%{c.cvStatus === 'SEMAK' ? ' CHECK' : ''}</Chip> : ''}</td>
                <td><button class="sm" onClick={() => go({ v: 'student', sid: s.id })}>View</button></td>
              </tr>);
          })}
        </tbody>
      </table></div>
      <p class="small muted">CV threshold {settings.value.cvThreshold}%. Students marked CHECK need moderation or an Examiner 3, both from the student's marks page.</p>
    </div>
  );
}
