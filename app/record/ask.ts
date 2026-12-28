'use client';

// Talking to the part record. It lives on the order server, so none of these pages holds anything of its own.
import { useSyncExternalStore } from 'react';
import { apiUrl } from '../lib/email-form';

export class Refused extends Error { constructor(readonly status: number, message: string) { super(message); } }
export async function ask<T>(path: string, body?: unknown): Promise<T> {
  if (!apiUrl) throw new Refused(0, 'This is not switched on yet.');
  const answer = await fetch(`${apiUrl}/api${path}`, { method: body === undefined ? 'GET' : 'POST', credentials: 'include', ...(body === undefined ? {} : { body: JSON.stringify(body) }) }).catch(() => null);
  const said = (await answer?.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!answer?.ok || !said) throw new Refused(answer?.status ?? 0, said?.error ?? 'No connection. Nothing was lost. Try again.');
  return said;
}
export const why = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong. Try again.');

// What follows the # in the address. Browsers keep it to themselves, so a private link is never sent on to another site.
const watch = (tell: () => void) => { window.addEventListener('hashchange', tell); return () => window.removeEventListener('hashchange', tell); };
export const useHash = () => useSyncExternalStore(watch, () => window.location.hash.slice(1), () => null);

const NAME = 'qutlas-maker';
export const nameHere = () => { try { return window.localStorage.getItem(NAME) ?? ''; } catch { return ''; } };
export const nameIs = (name: string) => { try { window.localStorage.setItem(NAME, name); } catch { /* asked again next time */ } };
export const day = (at: number) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' }).format(new Date(at));
export const spaced = (code: string) => code.replace(/(.{4})(?=.)/g, '$1 '); // easier to write on a part
