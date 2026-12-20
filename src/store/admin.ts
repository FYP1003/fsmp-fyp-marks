import { sb } from '../lib/supabase';
import { load, profiles, reloadInvites, toast } from './store';

type Action =
  | { action: 'create'; email: string; name: string; initials: string; role: 'admin' | 'lecturer'; password: string }
  | { action: 'set_password'; id: string; password: string }
  | { action: 'set_role'; id: string; role: 'admin' | 'lecturer' }
  | { action: 'delete'; id: string };

/** Calls the coordinator-only edge function. Returns null on success or an error message. */
export async function adminUsers(body: Action): Promise<string | null> {
  const { data, error } = await sb.functions.invoke('admin-users', { body });
  if (error) {
    // supabase-js hides the JSON body of a non-2xx answer; try to read it
    let msg = error.message;
    try { const ctx = (error as any).context; if (ctx && typeof ctx.json === 'function') { const j = await ctx.json(); if (j?.error) msg = j.error; } } catch { /* ignore */ }
    return msg;
  }
  if (data?.error) return String(data.error);
  return null;
}

export async function refreshPeople() {
  try { await load(); await reloadInvites(); } catch (e: any) { toast('Reload failed: ' + (e.message || e), 'error'); }
  return profiles.value;
}

export function makePassword(len = 10): string {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const arr = new Uint32Array(len); crypto.getRandomValues(arr);
  return Array.from(arr, (n) => chars[n % chars.length]).join('');
}
