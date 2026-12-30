// What goes with a drawing besides its pieces: names, groups, finishes, rules, measurements and notes for the workshop.
// Each is a list of named values, so two people's changes meet one by one.
import { isFixing, type FixingId, type Run } from './fixings.ts';
import { isTold, type Told } from './program.ts';
import type { Vec } from './vec.ts';
import type { View } from './solid.ts';

export type Finish = 'raw' | 'galvanised' | 'painted' | 'polished' | 'brushed' | 'rusted' | 'stained' | 'varnished' | 'anodised';
export type Look = { f: Finish; c?: string; gloss?: number }; // c: a colour like #1f2a44. gloss: 0 matt to 1 full
export type Op = { op: 'cut' | 'keep' | 'add'; with: string[] };
export type Dim = { view: View; a: [number, number]; b: [number, number]; off: number };
export type Guide = { view: View; way: 'x' | 'y'; at: number };
export type Weld = { a: string; b: string; kind: 'fillet' | 'butt' | 'spot'; size: number; round?: boolean };
// How two pieces are held together. how: which joint. by: what the weld is made with. flip: the other one is cut, or gets the heads. edge: how far in the first one goes.
export type Fix = { a: string; b: string; how: FixingId; size?: number; n?: number; run?: Run; by?: string; flip?: 1; flush?: 1; edge?: number };
export type Swing = { ids: string[]; at: Vec; axis: 0 | 1 | 2; to: number };
export type Step = { at: number; ids: string[]; words?: string };
export type More = {
  names?: Record<string, string>; // what a piece is called
  notes?: Record<string, string>; // for the workshop, about one piece
  groups?: Record<string, string>; // which group a piece is in
  called?: Record<string, string>; // what a group is called
  hidden?: Record<string, 1>;
  order?: Record<string, number>;
  looks?: Record<string, Look>; // all: the whole design
  ops?: Record<string, Op>;
  told?: Record<string, Told>; // steel that is treated to do something
  rules?: Record<string, string>; // a size and the sum that sets it
  vars?: Record<string, string>; // sizes with names
  fits?: Record<string, string[]>; // pieces cut to suit others that stay where they are: a plate drilled for its bolts, a hub bored for its shaft
  std?: Record<string, string>; // pieces that are bought in as a standard part, and what to ask for
  from?: Record<string, string>; // the recipe it was drawn from, and what was added to it
  dims?: Record<string, Dim>;
  guides?: Record<string, Guide>;
  joints?: Record<string, Fix>;
  welds?: Record<string, Weld>; // from drawings made before joints. Read as joints
  swings?: Record<string, Swing>;
  steps?: Record<string, Step>;
  close?: Record<string, { view: View; x: number; y: number; r: number }>; // spots drawn bigger on a page of their own
  sheet?: Record<string, string>; // the title block
};
export type MapName = keyof More;
export const finishes: Record<Finish, { name: string; words: string; metal: boolean; wood: boolean; colour: boolean }> = {
  raw: { name: 'As it is', words: '', metal: true, wood: true, colour: false },
  painted: { name: 'Painted', words: 'painted', metal: true, wood: true, colour: true },
  galvanised: { name: 'Galvanised', words: 'galvanised', metal: true, wood: false, colour: false },
  brushed: { name: 'Brushed', words: 'brushed', metal: true, wood: false, colour: false },
  polished: { name: 'Polished', words: 'polished', metal: true, wood: true, colour: false },
  anodised: { name: 'Anodised', words: 'anodised', metal: true, wood: false, colour: true },
  rusted: { name: 'Left to rust', words: 'left to rust, then sealed', metal: true, wood: false, colour: false },
  stained: { name: 'Stained', words: 'stained', metal: false, wood: true, colour: true },
  varnished: { name: 'Varnished', words: 'varnished', metal: false, wood: true, colour: false },
};
export const colours: [string, string][] = [['Black', '#17181c'], ['Charcoal', '#3b3f45'], ['Grey', '#8a9097'], ['White', '#f3f3ef'], ['Cream', '#e9dfc4'], ['Navy', '#1f2a56'], ['Blue', '#2563b8'], ['Green', '#1f5a3d'], ['Olive', '#6a6b3a'], ['Yellow', '#e9b21c'], ['Orange', '#d9641e'], ['Red', '#b3261e'], ['Brown', '#5a3a26'], ['Gold', '#b08d3c'], ['Oak', '#b98a52'], ['Walnut', '#5b3b26'], ['Mahogany', '#6e2f22'], ['Teak', '#9a6634']];
export const colourName = (hex = '') => colours.find(([, one]) => one === hex.toLowerCase())?.[0].toLowerCase() ?? hex;
export const sayLook = (look?: Look) => (!look || look.f === 'raw' ? '' : `${finishes[look.f].words}${finishes[look.f].colour && look.c ? ` ${colourName(look.c)}` : ''}${look.f === 'painted' && look.gloss !== undefined ? (look.gloss > 0.66 ? ', gloss' : look.gloss < 0.33 ? ', matt' : ', satin') : ''}`);

const num = (n: unknown, most = 20000) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= most;
const text = (s: unknown, most: number) => typeof s === 'string' && s.length > 0 && s.length <= most;
const ids = (list: unknown) => Array.isArray(list) && list.length > 0 && list.length <= 400 && list.every((id) => text(id, 60));
const view = (one: unknown) => one === 'front' || one === 'side' || one === 'top';
const spot = (p: unknown) => Array.isArray(p) && p.length === 2 && p.every((n) => num(n));
const checks: { [K in MapName]-?: (one: never) => boolean } = {
  names: (one: unknown) => text(one, 60), notes: (one: unknown) => text(one, 400), groups: (one: unknown) => text(one, 12), called: (one: unknown) => text(one, 60), hidden: (one: unknown) => one === 1, order: (one: unknown) => num(one, 1e7),
  looks: (one: Look) => Object.keys(finishes).includes(one?.f) && (one.c === undefined || /^#[0-9a-f]{6}$/.test(one.c)) && (one.gloss === undefined || (num(one.gloss, 1) && one.gloss >= 0)),
  fits: (one: unknown) => ids(one as string[]),
  ops: (one: Op) => ['cut', 'keep', 'add'].includes(one?.op) && ids(one.with),
  rules: (one: unknown) => text(one, 200), vars: (one: unknown) => text(one, 200), from: (one: unknown) => text(one, 60), std: (one: unknown) => text(one, 60),
  told: (one: Told) => isTold(one),
  dims: (one: Dim) => view(one?.view) && spot(one.a) && spot(one.b) && num(one.off),
  guides: (one: Guide) => view(one?.view) && (one.way === 'x' || one.way === 'y') && num(one.at),
  welds: (one: Weld) => text(one?.a, 60) && text(one.b, 60) && ['fillet', 'butt', 'spot'].includes(one.kind) && num(one.size, 50) && one.size > 0,
  joints: (one: Fix) => text(one?.a, 60) && text(one.b, 60) && one.a !== one.b && isFixing(one.how) && [one.size, one.n, one.edge].every((n) => n === undefined || (num(n, 500) && n >= 0)) && (one.run === undefined || ['round', 'sides', 'one', 'stitch'].includes(one.run)) && (one.by === undefined || text(one.by, 12)) && [one.flip, one.flush].every((n) => n === undefined || n === 1),
  swings: (one: Swing) => ids(one?.ids) && Array.isArray(one.at) && one.at.length === 3 && one.at.every((n) => num(n)) && [0, 1, 2].includes(one.axis) && num(one.to, 360),
  steps: (one: Step) => num(one?.at, 1e7) && ids(one.ids) && (one.words === undefined || (typeof one.words === 'string' && one.words.length <= 200)),
  close: (one: { view: View; x: number; y: number; r: number }) => view(one?.view) && num(one.x) && num(one.y) && num(one.r, 5000) && one.r >= 5,
  sheet: (one: unknown) => text(one, 120),
};
export const mapNames = Object.keys(checks) as MapName[];
export function moreIn(raw: unknown): More | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, Record<string, unknown>> = {};
  for (const name of mapNames) {
    const map = (raw as Record<string, unknown>)[name];
    if (!map || typeof map !== 'object') continue;
    const good = Object.entries(map as Record<string, unknown>).slice(0, 1000).filter(([key, value]) => /^[^\s]{1,70}$|^.{1,70}$/u.test(key) && !['__proto__', 'constructor', 'prototype'].includes(key) && value !== null && (checks[name] as (one: unknown) => boolean)(value));
    if (good.length) out[name] = Object.fromEntries(good);
  }
  if (out.welds) { // the old three kinds of weld
    out.joints = { ...Object.fromEntries(Object.entries(out.welds as Record<string, Weld>).filter(([, one]) => one.a !== one.b).map(([key, one]): [string, Fix] => [key, { a: one.a, b: one.b, how: one.kind, ...(one.kind === 'butt' ? {} : { size: one.size }) }])), ...out.joints };
    delete out.welds;
  }
  return Object.keys(out).length ? (out as More) : undefined;
}

type HasMore = { more?: More };
// Puts a value in one of the lists, or takes it out when there is none.
export function put<K extends MapName, E extends HasMore>(edits: E, name: K, key: string, value: NonNullable<More[K]>[string] | undefined): E {
  const map = { ...(edits.more?.[name] as Record<string, unknown> | undefined) };
  if (value === undefined || value === '') delete map[key]; else map[key] = value;
  const more: Record<string, unknown> = { ...edits.more, [name]: map };
  if (!Object.keys(map).length) delete more[name];
  return { ...edits, more: Object.keys(more).length ? (more as More) : undefined };
}
export const putAll = <K extends MapName, E extends HasMore>(edits: E, name: K, list: [string, NonNullable<More[K]>[string] | undefined][]): E => list.reduce((next, [key, value]) => put(next, name, key, value), edits);
export const newKeyIn = (map: Record<string, unknown> | undefined, start: string) => { let key = ''; do key = start + Math.random().toString(36).slice(2, 7); while (map && key in map); return key; };

// Nothing said about pieces that are gone.
export function forget<E extends HasMore>(edits: E, gone: string[]): E {
  if (!edits.more || !gone.length) return edits;
  let next = edits;
  for (const id of gone) for (const name of ['names', 'notes', 'groups', 'hidden', 'order', 'looks', 'ops', 'std', 'fits', 'told'] as const) if (next.more?.[name]?.[id] !== undefined) next = put(next, name, id, undefined);
  for (const [key, one] of Object.entries(next.more?.fits ?? {})) if (one.some((id) => gone.includes(id))) { const left = one.filter((id) => !gone.includes(id)); next = put(next, 'fits', key, left.length ? left : undefined); }
  for (const [key, one] of Object.entries(next.more?.ops ?? {})) if (one.with.some((id) => gone.includes(id))) { const left = one.with.filter((id) => !gone.includes(id)); next = put(next, 'ops', key, left.length ? { ...one, with: left } : undefined); }
  for (const [key, one] of Object.entries(next.more?.joints ?? {})) if (gone.includes(one.a) || gone.includes(one.b)) next = put(next, 'joints', key, undefined);
  for (const name of ['swings', 'steps'] as const) for (const [key, one] of Object.entries(next.more?.[name] ?? {})) if ((one.ids as string[]).some((id) => gone.includes(id))) { const left = (one.ids as string[]).filter((id) => !gone.includes(id)); next = put(next, name, key, left.length ? ({ ...one, ids: left } as never) : undefined); }
  for (const key of Object.keys(next.more?.rules ?? {})) if (gone.some((id) => key.startsWith(`${id}.`) || next.more!.rules![key].includes(`{${id}.`))) next = put(next, 'rules', key, undefined);
  return next;
}
// Everyone in the same groups as these.
export const together = (more: More | undefined, picked: string[]): string[] => { const groups = more?.groups; if (!groups) return picked; const mine = new Set(picked.flatMap((id) => groups[id] ?? [])); return mine.size ? [...new Set([...picked, ...Object.keys(groups).filter((id) => mine.has(groups[id]))])] : picked; };
