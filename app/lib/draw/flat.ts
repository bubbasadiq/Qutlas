// A drawing as separate named values, one for each size, piece and comment. Two people's changes meet value by value,
// so only a change to the very same thing replaces another.
import type { Item, Move } from './models.ts';
import type { More } from './more.ts';
import type { Spec } from './read.ts';
import type { Note } from './review.ts';

export type Flat = Record<string, unknown>;
export type Patch = Record<string, unknown>; // null takes a value away

const single = ['id', 'model', 'units', 'load', 'name', 'holes', 'ok'] as const;
export const known = (key: string) => key.length < 110 && /^(id|model|units|load|name|holes|ok|(size|made|gone|moved|item|locked|note|reply|more)\..+)$/.test(key);
export const aboutComments = (key: string) => key === 'ok' || /^(note|reply)\./.test(key); // all that someone who may only comment can touch

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

export function flatten(spec: Spec): Flat {
  const out: Flat = {};
  for (const key of single) if (spec[key] !== undefined) out[key] = spec[key];
  for (const [key, value] of Object.entries(spec.sizes)) out[`size.${key}`] = value;
  for (const [key, value] of Object.entries(spec.edits?.made ?? {})) if (value !== undefined) out[`made.${key}`] = value;
  for (const id of spec.edits?.gone ?? []) out[`gone.${id}`] = 1;
  for (const [id, move] of Object.entries(spec.edits?.moved ?? {})) out[`moved.${id}`] = move;
  for (const item of spec.edits?.items ?? []) out[`item.${item.id}`] = item;
  for (const [name, map] of Object.entries(spec.edits?.more ?? {})) for (const [key, value] of Object.entries(map ?? {})) out[`more.${name}.${key}`] = value;
  for (const id of spec.locked ?? []) out[`locked.${id}`] = 1;
  for (const { re, ...note } of spec.notes ?? []) {
    out[`note.${note.id}`] = note;
    for (const one of re ?? []) out[`reply.${note.id}.${one.at}.${[...one.who + one.text].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)!) >>> 0, 7).toString(36)}`] = one;
  }
  return out;
}

export function raise(flat: Flat): Spec {
  const under = (start: string) => Object.entries(flat).filter(([key]) => key.startsWith(start)).map(([key, value]) => [key.slice(start.length), value] as const);
  const some = <T>(list: T[]) => (list.length ? list : undefined);
  const edits = { made: Object.fromEntries(under('made.')), gone: under('gone.').map(([id]) => id), moved: Object.fromEntries(under('moved.')) as Record<string, Move>, items: under('item.').map(([, item]) => item as Item).sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1))) }; // in the order they were made, so every screen lists them the same
  const more: Record<string, Record<string, unknown>> = {};
  for (const [key, value] of under('more.')) { const at = key.indexOf('.'); (more[key.slice(0, at)] ??= {})[key.slice(at + 1)] = value; }
  const replies = under('reply.');
  const notes = under('note.').map(([id, note]) => { const re = replies.filter(([key]) => key.startsWith(`${id}.`)).map(([, one]) => one as NonNullable<Note['re']>[number]).sort((a, b) => a.at - b.at); return { ...(note as Note), ...(re.length ? { re } : {}) }; }).sort((a, b) => a.at - b.at);
  return {
    ...Object.fromEntries(single.filter((key) => flat[key] !== undefined).map((key) => [key, flat[key]])),
    sizes: Object.fromEntries(under('size.')), ...(edits.items.length || edits.gone.length || Object.keys({ ...edits.moved, ...edits.made, ...more }).length ? { edits: { ...edits, ...(Object.keys(more).length ? { more: more as More } : {}) } } : {}), notes: some(notes), locked: some(under('locked.').map(([id]) => id)),
  } as Spec;
}

export function diff(from: Flat, to: Flat): Patch {
  const out: Patch = {};
  for (const key of Object.keys(from)) if (!(key in to)) out[key] = null;
  for (const [key, value] of Object.entries(to)) if (!same(from[key], value)) out[key] = value;
  return out;
}

export function apply(flat: Flat, patch: Patch): Flat {
  const out = { ...flat };
  for (const [key, value] of Object.entries(patch)) if (value === null) delete out[key]; else out[key] = value;
  return out;
}
export const isEmpty = (patch: Patch) => { for (const _ in patch) return false; return true; };

// Something put back only because the hand was working from a drawing a moment old. before: what each value was when others changed it.
export const withoutStale = (patch: Patch, before: Map<string, unknown>): Patch => Object.fromEntries(Object.entries(patch).filter(([key, value]) => !(before.has(key) && same(before.get(key) ?? null, value))));
