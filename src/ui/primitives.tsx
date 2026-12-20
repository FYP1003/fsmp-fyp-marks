import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { toasts } from '../store/store';

export type Route =
  | { v: 'home' } | { v: 'notifs' } | { v: 'password' } | { v: 'account' }
  | { v: 'eval'; sid: string; role: 'SV' | 'E1' | 'E2' | 'E3' }
  | { v: 'student'; sid: string }
  | { v: 'print'; sid: string; role: 'SV' | 'E1' | 'E2' | 'E3' | 'ALL' }
  | { v: 'adm-overview' } | { v: 'adm-students' } | { v: 'adm-lecturers' } | { v: 'adm-viva' }
  | { v: 'adm-compile' } | { v: 'adm-rubric' } | { v: 'adm-settings' } | { v: 'adm-audit' };

export const route = signal<Route>(parseHash());
export const sideOpen = signal(false);

function parseHash(): Route {
  const h = location.hash.replace(/^#\/?/, '');
  const [v, a, b] = h.split('/');
  if (v === 'eval' && a && b) return { v: 'eval', sid: a, role: b as any };
  if (v === 'student' && a) return { v: 'student', sid: a };
  if (v === 'print' && a) return { v: 'print', sid: a, role: (b as any) || 'ALL' };
  const simple = ['home', 'notifs', 'password', 'account', 'adm-overview', 'adm-students', 'adm-lecturers', 'adm-viva', 'adm-compile', 'adm-rubric', 'adm-settings', 'adm-audit'];
  if (simple.includes(v)) return { v } as Route;
  return { v: 'home' };
}
export function go(r: Route) {
  const parts: string[] = [r.v];
  if ('sid' in r) parts.push(r.sid);
  if ('role' in r) parts.push(r.role);
  location.hash = '/' + parts.join('/');
  sideOpen.value = false;
  window.scrollTo({ top: 0 });
}
window.addEventListener('hashchange', () => { route.value = parseHash(); });

export function Chip({ kind, children, title }: { kind: string; children: ComponentChildren; title?: string }) {
  return <span class={'chip ' + kind} title={title}>{children}</span>;
}
export function RoleChip({ role }: { role: string }) {
  return <span class={'chip role-' + role}>{role}</span>;
}
export function StatusChip({ st }: { st: 'none' | 'draft' | 'submitted' }) {
  return <span class={'chip ' + st}>{st === 'none' ? 'Not started' : st === 'draft' ? 'Draft' : 'Submitted'}</span>;
}

export function Toasts() {
  return <div class="toasts">{toasts.value.map((t) => <div key={t.id} class={'toast ' + t.kind}>{t.text}</div>)}</div>;
}

/* ---------- modal ---------- */
export const modal = signal<{ title?: string; wide?: boolean; body: ComponentChildren } | null>(null);
export function openModal(body: ComponentChildren, opts: { title?: string; wide?: boolean } = {}) { modal.value = { body, ...opts }; }
export function closeModal() { modal.value = null; }
export function Modal() {
  const m = modal.value;
  if (!m) return null;
  return (
    <div class="modal-bg" onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
      <div class={'modal' + (m.wide ? ' wide' : '')} role="dialog" aria-modal="true">
        {m.title && <div class="row between" style="margin-bottom:10px"><h2>{m.title}</h2><button class="ghost sm" aria-label="Close" onClick={closeModal}>✕</button></div>}
        {m.body}
      </div>
    </div>
  );
}

/* ---------- confirm (replaces window.confirm) ---------- */
export function confirmDialog(text: string, opts: { ok?: string; danger?: boolean; typed?: string } = {}): Promise<boolean> {
  return new Promise((resolve) => {
    let typedVal = '';
    const Body = () => (
      <div class="stack">
        <p>{text}</p>
        {opts.typed && <div class="field"><label>Type <b>{opts.typed}</b> to confirm</label><input type="text" onInput={(e) => { typedVal = (e.target as HTMLInputElement).value; }} /></div>}
        <div class="row" style="justify-content:flex-end">
          <button onClick={() => { closeModal(); resolve(false); }}>Cancel</button>
          <button class={opts.danger ? 'danger' : 'primary'} onClick={() => { if (opts.typed && typedVal.trim() !== opts.typed) return; closeModal(); resolve(true); }}>{opts.ok || 'OK'}</button>
        </div>
      </div>
    );
    openModal(<Body />);
  });
}

export function fmtDate(d: string | null | undefined): string {
  if (!d) return '';
  const [y, m, dd] = d.split('-');
  if (!y || !m || !dd) return d;
  return `${dd}/${m}/${y}`;
}
export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
