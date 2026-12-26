// Comments and sign-off. They travel inside the drawing's own link and file, so no account or server is needed.
import type { View } from './job.ts';

export type Reply = { who: string; at: number; text: string }; // at: seconds since 1970
export type Note = Reply & { id: string; view?: View; x?: number; y?: number; done?: boolean; re?: Reply[] }; // view, x, y: where its pin sits, in mm
export type Approval = { who: string; at: number; key: string }; // key: the exact design that was approved. Change anything and it no longer counts

export const mostNotes = 100;
export const newKey = () => Array.from({ length: 10 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 32)]).join('');
export const nowAt = () => Math.floor(Date.now() / 1000);
export const whenWas = (at: number) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(at * 1000));

const words = (value: unknown, most: number) => (typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, most) : '');
const time = (value: unknown) => (typeof value === 'number' && value > 1e9 && value < 5e9 ? Math.floor(value) : 0);
const reply = (raw: Reply): Reply | null => { const [who, text, at] = [words(raw?.who, 40), words(raw?.text, 500), time(raw?.at)]; return who && text && at ? { who, at, text } : null; };

// A link can come from anyone, so only what makes sense is let in.
export function notesIn(raw: unknown): Note[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = raw.slice(0, mostNotes).flatMap((one: Note): Note[] => {
    const base = reply(one);
    if (!base || !/^[a-z0-9]{4,16}$/.test(String(one.id))) return [];
    const pinned = ['front', 'side', 'top'].includes(one.view as string) && [one.x, one.y].every((n) => typeof n === 'number' && Math.abs(n) <= 20000);
    const re = (Array.isArray(one.re) ? one.re : []).slice(0, 50).flatMap((item) => reply(item) ?? []);
    return [{ id: one.id, ...base, ...(pinned ? { view: one.view, x: Math.round(one.x!), y: Math.round(one.y!) } : {}), ...(one.done === true ? { done: true } : {}), ...(re.length ? { re } : {}) }];
  });
  return list.length ? list : undefined;
}
export const approvalIn = (raw: unknown): Approval | undefined => { const one = raw as Approval; const [who, at, key] = [words(one?.who, 40), time(one?.at), words(one?.key, 20)]; return who && at && key ? { who, at, key } : undefined; };

// Two copies of the same drawing put back together. Nothing anyone wrote is lost.
export function mergeNotes(ours: Note[] = [], theirs: Note[] = []): Note[] {
  const out = new Map(ours.map((note) => [note.id, note]));
  for (const note of theirs) {
    const mine = out.get(note.id);
    if (!mine) { out.set(note.id, note); continue; }
    const re = [...(mine.re ?? [])];
    for (const one of note.re ?? []) if (!re.some((other) => other.at === one.at && other.text === one.text && other.who === one.who)) re.push(one);
    re.sort((a, b) => a.at - b.at);
    out.set(note.id, { ...mine, ...(re.length ? { re } : {}), ...(mine.done || note.done ? { done: true } : {}) });
  }
  return [...out.values()].sort((a, b) => a.at - b.at).slice(0, mostNotes);
}

// A short fingerprint of a design.
export function printOf(text: string) {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i += 1) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
