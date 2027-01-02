import { isFileId, pack, unpack, type Brought } from './brought.ts';
import type { Flat } from './flat.ts';

// Drawings kept on this device, one entry each, so two open tabs never overwrite one another's list.
const START = 'qutlas-drawing-';
const ME = 'qutlas-me';
const mostVersions = 25;

export type Version = { at: number; name: string; link: string };
export type Online = { room: string; key?: string; base?: Flat }; // key: came by a link. base: what the others have, kept only while this device holds work they have not got
export type Saved = { id: string; link: string; at: number; live?: Online; can?: string; sent?: string; versions?: Version[]; folder?: string }; // link: the drawing itself. can: what the person who shared it allows. sent: what became of it

const now = () => Math.floor(Date.now() / 1000);
const good = (raw: unknown): raw is Saved => { const one = raw as Saved; return Boolean(one) && typeof one.id === 'string' && typeof one.link === 'string' && typeof one.at === 'number' && (one.folder === undefined || typeof one.folder === 'string') && (one.live === undefined || typeof one.live?.room === 'string') && (one.versions === undefined || (Array.isArray(one.versions) && one.versions.every((item) => typeof item?.link === 'string' && typeof item.at === 'number' && typeof item.name === 'string'))); };

export function find(id: string | undefined): Saved | null {
  if (!id) return null;
  try { const raw = JSON.parse(window.localStorage.getItem(START + id) ?? 'null'); return good(raw) ? raw : null; } catch { return null; }
}
export function all(): Saved[] {
  try { return Object.keys(window.localStorage).filter((key) => key.startsWith(START)).flatMap((key) => find(key.slice(START.length)) ?? []).sort((a, b) => b.at - a.at); } catch { return []; }
}
function put(one: Saved): boolean {
  // When the device is full, the oldest versions of this drawing make room.
  for (let versions = one.versions ?? []; ; versions = versions.slice(1)) {
    try { window.localStorage.setItem(START + one.id, JSON.stringify({ ...one, versions })); return true; } catch { if (!versions.length) return false; }
  }
}
export const keep = (id: string, link: string, can?: string, live?: Online) => { const old = find(id); return old?.link === link && old.can === can && JSON.stringify(old.live) === JSON.stringify(live) ? true : put({ ...old, id, link, at: old?.link === link ? old.at : now(), can, live }); };
export function keepVersion(id: string, name: string, link: string, sent?: string): boolean {
  const old = find(id) ?? { id, link, at: now() };
  const last = old.versions?.[old.versions.length - 1];
  const versions = last?.link === link ? [...old.versions!.slice(0, -1), { ...last, name: `${last.name}`.includes(name) ? last.name : `${last.name}, ${name[0].toLowerCase()}${name.slice(1)}`.slice(0, 80) }] : [...(old.versions ?? []), { at: now(), name, link }];
  return put({ ...old, versions: versions.slice(-mostVersions), ...(sent ? { sent } : {}) });
}
export const file = (id: string, folder: string) => { const one = find(id); if (one) put({ ...one, folder: folder.trim().slice(0, 40) || undefined }); };
export const restore = (one: Saved) => put(one);
export const drop = (id: string) => { try { window.localStorage.removeItem(START + id); } catch { /* nothing was kept */ } };

export const me = () => { try { return window.localStorage.getItem(ME) ?? ''; } catch { return ''; } };
export const iAm = (name: string) => { try { window.localStorage.setItem(ME, name); } catch { /* asked again next time */ } };

// A drawing as a file, to keep, send or carry on a flash drive.
// parts: the shapes of anything brought in, which are too big for the link.
export const toFile = (link: string, versions: Version[] = [], parts: Record<string, Brought> = {}) => { const whole = { app: 'Qutlas drawing', format: 1, saved: new Date().toISOString(), link, versions }; return Object.keys(parts).length ? JSON.stringify({ ...whole, parts: Object.fromEntries(Object.entries(parts).map(([id, one]) => [id, pack(one)])) }) : JSON.stringify(whole, null, 1); };
export function fromFile(text: string): { link: string; versions: Version[]; parts: Record<string, Brought> } | null {
  try {
    const raw = JSON.parse(text);
    if (raw?.app !== 'Qutlas drawing' || typeof raw.link !== 'string') return null;
    const parts = Object.fromEntries(Object.entries(raw.parts ?? {}).slice(0, 400).flatMap(([id, one]) => { const part = isFileId(id) && unpack(one); return part ? [[id, part]] : []; }));
    return { link: raw.link, parts, versions: (Array.isArray(raw.versions) ? raw.versions : []).filter((item: Version) => typeof item?.link === 'string' && typeof item.at === 'number' && typeof item.name === 'string').slice(-mostVersions) };
  } catch { return null; }
}
