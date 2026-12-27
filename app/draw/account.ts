// The person signed in, and their drawings kept online. Off, and unseen, until NEXT_PUBLIC_LIVE_URL is set.
import { useSyncExternalStore } from 'react';
import { diff, flatten, type Flat } from '../lib/draw/flat';
import { fromQuery } from '../lib/draw/link';
import { findModel } from '../lib/draw/models';
import type { Spec } from '../lib/draw/read';
import type { Can } from '../lib/draw/together';
import { all, drop, iAm, me } from '../lib/draw/shelf';

export const liveUrl = (process.env.NEXT_PUBLIC_LIVE_URL ?? '').replace(/\/+$/, '');
const HERE = 'qutlas-signed-in';
export type Listed = { room: string; title: string; at: number; can: Can; mine: boolean; link: string | null };
export type Account = { email: string; name: string; drawings: Listed[] };

let now: Account | null = null;
const watching = new Set<() => void>();
const tell = (next: Account | null) => { now = next; watching.forEach((one) => one()); };
export const useAccount = () => useSyncExternalStore((one) => { watching.add(one); return () => { watching.delete(one); }; }, () => now, () => null);
export const account = () => now;

async function ask<T>(method: string, path: string, data?: unknown): Promise<T> {
  const answer = await fetch(`${liveUrl}${path}`, { method, credentials: 'include', ...(data === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }) }).catch(() => null);
  const said = await answer?.json().catch(() => null) as (T & { error?: string }) | null;
  if (!answer?.ok || !said) throw new Error(said?.error ?? 'No connection. Try again.');
  return said;
}

// Only someone who has signed in on this device is looked up, so everyone else costs nothing.
const here = (yes: boolean) => { try { if (yes) window.localStorage.setItem(HERE, '1'); else window.localStorage.removeItem(HERE); } catch { /* asked to sign in again next time */ } };
export async function refresh(sure = false) {
  try { if (!liveUrl || (!sure && !window.localStorage.getItem(HERE))) return; } catch { return; }
  try { const { me: got } = await ask<{ me: Account | null }>('GET', '/me'); if (!got) here(false); else for (const one of all()) if (one.live && !one.live.key && !one.live.base && !got.drawings.some((other) => other.room === one.live!.room)) drop(one.id); tell(got); } catch { /* no connection: this device's own list still shows */ }
}
export const sendCode = (email: string) => ask('POST', '/code', { email });
export async function signIn(email: string, code: string) { const { me: got } = await ask<{ me: Account }>('POST', '/in', { email, code, name: me() }); here(true); if (got.name && !me()) iAm(got.name); await refresh(true); }
// Leaves nothing of the account behind on a shared computer, apart from work that has not gone up yet.
const clear = () => { for (const one of all()) if (one.live && !one.live.key && !one.live.base) drop(one.id); here(false); tell(null); };
export async function signOut() { await ask('POST', '/out'); clear(); }
export async function closeAccount() { await ask('DELETE', '/me'); clear(); }
export const callMe = (name: string) => { if (now && name && name !== now.name) { tell({ ...now, name }); void ask('POST', '/me', { name }).catch(() => {}); } };

export const titleOf = (spec: Spec) => spec.name || findModel(spec.model)?.name || 'Drawing';
export async function putOnline(spec: Spec, link: string): Promise<{ room: string; base: Flat }> {
  const base = JSON.parse(JSON.stringify(flatten(spec))) as Flat;
  const { room } = await ask<{ room: string }>('POST', '/drawings', { state: base, title: titleOf(spec), link });
  void refresh();
  return { room, base };
}
export async function removeOnline(room: string) { if (now) tell({ ...now, drawings: now.drawings.filter((one) => one.room !== room) }); await ask('DELETE', `/drawings/${room}`); }
export async function bringBack(room: string) { await ask('POST', `/drawings/${room}/back`); await refresh(); }
export const newLinks = (room: string) => ask<{ links: Record<Can, string> }>('POST', `/drawings/${room}/links`).then((said) => said.links);

// What this device holds of a drawing that has not reached the others yet.
export const unsent = (spec: Spec, base: Flat) => Object.keys(diff(base, flatten(spec))).length > 0;
export const specOf = (link: string | null) => (link ? fromQuery(new URLSearchParams(link)) : null);
