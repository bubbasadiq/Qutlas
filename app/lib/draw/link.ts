// A drawing as an address, so it can be sent to someone, reopened or refreshed without losing it.
import { deflateSync, Inflate } from 'fflate';
import { sideList, type Bit } from './block.ts';
import { settled } from './craft.ts';
import { hasEdits, tubeSizes } from './edit.ts';
import { crowded, draw, findModel, settle, startSizes, ways, type Edits, type Fill, type FormItem } from './models.ts';
import { isStuff } from './stuff.ts';
import { isFileId } from './brought.ts';
import { formStart } from './forms.ts';
import { moreIn } from './more.ts';
import type { Node } from './outline.ts';
import { mostPulls } from './pull.ts';
import { profileOf } from './section.ts';
import { shapeList, type Loop } from './shapes.ts';
import type { Spec } from './read.ts';
import type { Hole } from './solid.ts';
import { approvalIn, notesIn, printOf } from './review.ts';

const unpack = (text: string) => new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (letter) => letter.charCodeAt(0)));

// Squeezed, so a drawing with many pieces still makes a link people can send.
const letters = (bytes: Uint8Array) => { let text = ''; for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const squeeze = (text: string) => letters(deflateSync(new TextEncoder().encode(text), { level: 9 }));
function open(text: string): string {
  const bytes = Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (letter) => letter.charCodeAt(0));
  const parts: Uint8Array[] = [];
  let size = 0;
  const tap = new Inflate((part) => { size += part.length; if (size > 3e6) throw new Error('too big'); parts.push(part); });
  for (let i = 0; i < bytes.length; i += 1024) tap.push(bytes.subarray(i, i + 1024), i + 1024 >= bytes.length);
  const whole = new Uint8Array(size);
  parts.reduce((at, part) => { whole.set(part, at); return at + part.length; }, 0);
  return new TextDecoder().decode(whole);
}

// Outlines are long, so each point goes as four letters instead of two numbers.
const digits = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const tight = (loops: Loop[]) => loops.map((loop) => loop.flat().map((n) => { const v = Math.round(Math.min(1, Math.max(0, n)) * 4000); return digits[v >> 6] + digits[v & 63]; }).join('')).join('.');
const loose = (text: string): Loop[] => text.split('.').map((loop) => { const all = (loop.match(/../g) ?? []).map((pair) => (digits.indexOf(pair[0]) * 64 + digits.indexOf(pair[1])) / 4000); return Array.from({ length: Math.floor(all.length / 2) }, (_, i) => [all[i * 2], all[i * 2 + 1]]); });

// Worked outlines go as whole numbers, a hundred thousandth of the size each.
const packed = (path: Node[][]) => path.map((nodes) => nodes.map(([x, y, bow, corner]) => [Math.round(x * 1e5), Math.round(y * 1e5), Math.round(bow * 1e5), Math.round(corner * 100)].map((n) => n.toString(36)).join(' ')).join(',')).join(';');
const unpacked = (text: string): Node[][] => text.split(';').map((nodes) => nodes.split(',').map((one): Node => { const [x, y, bow, corner] = one.split(' ').map((n) => parseInt(n, 36)); return [x / 1e5, y / 1e5, bow / 1e5, corner / 100]; }));

// One drawing holds this much. The page stops there and says so, instead of losing pieces when the link is opened.
const mostPieces = 400;
const mostLetters = 120000;
export const fits = (edits: Edits | undefined) => (edits?.items?.length ?? 0) <= mostPieces && Object.keys(edits?.moved ?? {}).length <= mostPieces && (edits?.gone?.length ?? 0) <= mostPieces && ((edits?.items?.length ?? 0) < 20 || (toQuery({ model: 'own', sizes: {}, units: 1, edits }).length < mostLetters));

const within = (n: number | undefined) => n === undefined || Math.abs(n) <= 20000;
export const makeable = (edits: Edits | undefined) => (edits?.items ?? []).every((item) => within(item.x) && within(item.y) && within(item.z) && (item.type === 'bar' ? within(item.length) : within(item.w) && within(item.h)))
  && Object.values(edits?.moved ?? {}).every((move) => (move.d ?? []).every(within) && within(move.run) && within(move.w) && within(move.h));

// The screen and the link hold the same rounded numbers, so a drawing never shifts when it is reopened.
const r3 = (n: number) => Math.round(n * 1000) / 1000;
export function rounded(edits: Edits | undefined): Edits | undefined {
  const plain = <T extends object>(one: T): T => Object.fromEntries(Object.entries(one).map(([key, value]) => [key, typeof value === 'number' ? r3(value) : ['d', 'line', 'runs', 'turns', 'tilt'].includes(key) && Array.isArray(value) ? value.map((one) => (Array.isArray(one) ? one.map(r3) : r3(one as number))) : key === 'loops' && Array.isArray(value) ? (value as Loop[]).map((loop) => loop.map((p) => p.map((n) => Math.round(Math.min(1, Math.max(0, n)) * 4000) / 4000))) : key === 'p' && value ? Object.fromEntries(Object.entries(value).map(([name, one]) => [name, r3(one as number)])) : key === 'fill' && value ? Object.fromEntries(Object.entries(value).map(([name, one]) => [name, typeof one === 'number' ? r3(one) : one])) : value])) as T;
  return edits && { ...edits, ...(edits.items ? { items: edits.items.map(plain) } : {}), ...(edits.moved ? { moved: Object.fromEntries(Object.entries(edits.moved).map(([id, move]) => [id, plain(move)])) } : {}) };
}

export function toQuery({ model, sizes, units, load, holes, edits, name, id, notes, locked, ok }: Spec) {
  const start = startSizes(findModel(model)!);
  const query = new URLSearchParams({ part: model });
  for (const [key, value] of Object.entries(sizes)) if (value !== start[key]) query.set(key, String(value));
  if (units > 1) query.set('n', String(units));
  if (load) query.set('hold', String(load));
  if (name) query.set('called', name.slice(0, 60));
  if (holes) query.set('at', holes.map((hole) => [hole.x, hole.y, hole.d].join('.')).join('_'));
  if (id) query.set('id', id);
  const by = hasEdits(edits) ? { ...(Object.keys(edits!.made ?? {}).length ? { made: edits!.made } : {}), ...(edits!.gone?.length ? { gone: edits!.gone } : {}), ...(Object.keys(edits!.moved ?? {}).length ? { moved: edits!.moved } : {}), ...(edits!.items?.length ? { items: edits!.items } : {}), ...(edits!.more ? { more: edits!.more } : {}) } : undefined;
  const rest = { ...(by ? { by } : {}), ...(notes?.length ? { notes } : {}), ...(locked?.length ? { locked } : {}), ...(ok ? { ok } : {}) };
  if (Object.keys(rest).length) query.set('z', squeeze(JSON.stringify(rest, (key, value) => (key === 'loops' && Array.isArray(value) ? tight(value) : key === 'path' && Array.isArray(value) ? packed(value) : typeof value === 'number' ? r3(value) : value))));
  return query.toString();
}

export function fromQuery(query: URLSearchParams): Spec | null {
  const model = findModel(query.get('part') ?? '');
  if (!model) return null;
  const sizes = startSizes(model);
  for (const { key } of model.params) { const value = Number(query.get(key)); if (query.has(key) && Number.isFinite(value)) sizes[key] = value; }
  const at = query.get('at')?.split('_').slice(0, 200).map((item) => item.split('.').map(Number)).map(([x, y, d]) => ({ x, y, d }));
  const rest = restIn(query);
  return sane({ model: model.id, sizes, units: Number(query.get('n')), load: Number(query.get('hold')), holes: at, edits: rest.by, name: query.get('called') ?? undefined, id: query.get('id') ?? undefined, notes: rest.notes, locked: rest.locked, ok: rest.ok });
}

// A drawing can come from anyone, in a link or from someone working on it too, so only what makes sense is let in.
export function sane(raw: { [key in keyof Spec]?: unknown }): Spec | null {
  const model = findModel(String(raw.model ?? ''));
  if (!model) return null;
  const sizes = { ...startSizes(model) };
  for (const { key } of model.params) { const value = (raw.sizes as Record<string, unknown> | undefined)?.[key]; if (typeof value === 'number' && Number.isFinite(value)) sizes[key] = value; }
  const whole = (given: unknown, most: number) => { const value = Math.round(Number(given)); return value >= 1 && value <= most ? value : 0; };
  let holes = ['plate', 'bracket', 'box', 'channel'].includes(model.id) && Array.isArray(raw.holes) ? (raw.holes as Hole[]).slice(0, 200).filter((hole) => [hole?.x, hole?.y, hole?.d].every((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)).map(({ x, y, d }) => ({ x, y, d })) : undefined;
  // Holes that no longer fit, from an old or altered link, go back to the usual ones.
  if (holes) { const { flat, thickness } = draw(model, sizes, 1, holes).pieces[0] ?? {}; if (!flat || crowded(flat, thickness!)) holes = undefined; }
  const load = whole(raw.load, 100000);
  const edits = editsIn(raw.edits);
  const id = typeof raw.id === 'string' && /^[a-z0-9]{4,16}$/.test(raw.id) ? raw.id : undefined;
  const name = typeof raw.name === 'string' ? raw.name.slice(0, 60) : '';
  const notes = notesIn(raw.notes);
  const locked = Array.isArray(raw.locked) ? raw.locked.filter((one): one is string => typeof one === 'string' && one.length < 60).slice(0, mostPieces) : [];
  const ok = approvalIn(raw.ok);
  return { model: model.id, sizes: settle(model, sizes), units: whole(raw.units, 500) || 1, ...(load ? { load } : {}), ...(holes ? { holes } : {}), ...(edits ? { edits } : {}), ...(name ? { name } : {}), ...(id ? { id } : {}), ...(notes ? { notes } : {}), ...(locked.length ? { locked } : {}), ...(ok ? { ok } : {}) };
}

// What makes this design this design, whatever it is called and whoever has written on it.
export const designOf = (spec: Spec) => toQuery({ ...spec, name: undefined, id: undefined, notes: undefined, locked: undefined, ok: undefined });
export const approved = (spec: Spec) => Boolean(spec.ok && spec.ok.key === printOf(designOf(spec)));

type Rest = { by?: unknown; notes?: unknown; locked?: unknown; ok?: unknown };
function restIn(query: URLSearchParams): Rest {
  const [now, old] = [query.get('z'), query.get('by')];
  try {
    if (now && now.length <= mostLetters) return (JSON.parse(open(now)) as Rest) ?? {};
    if (old && old.length <= mostLetters) return { by: JSON.parse(unpack(old)) }; // links from before they were squeezed
  } catch { /* a damaged link still gives the drawing's sizes */ }
  return {};
}

// A link can come from anyone, so only changes that make sense are let in.
function editsIn(found: unknown): Edits | undefined {
  if (!found || typeof found !== 'object') return undefined;
  try {
    const raw = JSON.parse(JSON.stringify(found), (key, value) => (key === 'loops' && typeof value === 'string' ? loose(value) : key === 'path' && typeof value === 'string' ? unpacked(value) : value)) as Edits;
    const num = (value: unknown, least = -20000, most = 20000) => typeof value === 'number' && Number.isFinite(value) && value >= least && value <= most;
    const maybe = (value: unknown, least?: number, most?: number) => value === undefined || num(value, least, most);
    const name = (value: unknown) => typeof value === 'string' && value.length < 60;
    const filling = (fill: Fill | undefined) => fill === undefined || (['circle', 'hexagon', 'diamond', 'square'].includes(fill?.shape) && num(fill.size, 3, 1000) && num(fill.gap, 1, 1000) && num(fill.edge, 0, 1000));
    const loop = (value: unknown) => Array.isArray(value) && value.length > 2 && value.every((p) => Array.isArray(p) && p.length === 2 && num(p[0], -1, 2) && num(p[1], -1, 2));
    const section = (id: unknown) => typeof id === 'string' && id.length < 40 && profileOf(id) !== null;
    const path = (value: unknown) => Array.isArray(value) && value.length > 0 && value.length < 200 && value.every((nodes) => Array.isArray(nodes) && nodes.length > 1 && nodes.length < 2000 && nodes.every((node) => Array.isArray(node) && node.length === 4 && num(node[0], -2, 3) && num(node[1], -2, 3) && num(node[2], -1, 1) && num(node[3], -5000, 5000)));
    const cutting = (one: Bit) => name(one?.id) && one.id.length > 0 && (sideList as readonly string[]).includes(one.on) && ['hole', 'pocket', 'boss'].includes(one.kind) && ['round', 'square', 'slot'].includes(one.shape) && num(one.x) && num(one.y) && num(one.w, 0.5, 5000) && num(one.h, 0.5, 5000) && num(one.d, 0, 5000) && (one.kind !== 'boss' || one.d > 0) && maybe(one.r, 0, 2500) && maybe(one.turn, -3600, 3600) && (one.fit === undefined || ['tapped', 'countersunk', 'bored'].includes(one.fit));
    const formed = (item: FormItem) => { // only what this kind of piece needs, each within reason
      const start = item.type === 'form' && Object.keys(formStart).includes(item.form) ? formStart[item.form] : undefined;
      if (item.core !== undefined) { const { kind, wall, cell, web, drain } = item.core ?? {}; if (!['gyroid', 'struts'].includes(kind) || !num(wall, 0.3, 100) || !num(cell, 2, 400) || !num(web, 0.2, 100) || !num(drain, 0, 40)) return false; item.core = { kind, wall, cell, web, drain }; }
      if (item.form === 'block' && item.cuts !== undefined) { if (!Array.isArray(item.cuts)) return false; item.cuts = item.cuts.filter(cutting).slice(0, 80); }
      return Boolean(start && item.p && Object.keys(start).every((key) => num(item.p[key], 0, 20000)) && ['d', 'long', 'w', 'h', 'r'].every((key) => !(key in start) || (key === 'r' && item.form === 'block') || (item.form === 'file' && item.p[key] >= 0.1) || item.p[key] >= 1) && (!('t' in start) || item.form === 'blend' || item.form === 'free' || item.p.t >= 0.3) && maybe(item.p.t, 0, 60) && (item.section === undefined || section(item.section)) && maybe(item.roll, 0, 3)
        && (item.form !== 'path' || (Array.isArray(item.line) && item.line.length > 1 && item.line.length <= 60 && item.line.every((p) => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1])))) && (item.form !== 'tray' || (item.p.w >= 20 && item.p.deep >= 20)) && (item.form !== 'fold' || (Array.isArray(item.runs) && Array.isArray(item.turns) && item.runs.length > 1 && item.runs.length <= 20 && item.turns.length === item.runs.length - 1 && item.runs.every((n) => num(n, 1)) && item.turns.every((n) => num(n, -180, 180))))
        && (item.form !== 'flex' || (num(item.p.deg, 5, 350) && num(item.p.d, 5, 6000) && num(item.p.long, 20, 3000) && num(item.p.a, 0, 3000) && num(item.p.b, 0, 3000) && item.p.t <= 25))
        && (item.form !== 'free' || (Array.isArray(item.ribs) && item.ribs.length > 1 && item.ribs.length <= 24 && item.ribs.every((rib) => name(rib?.id) && Array.isArray(rib.at) && rib.at.length === 3 && rib.at.every((n) => num(n, -5000, 5000)) && num(rib.w, 1, 3000) && num(rib.h, 1, 3000) && num(rib.k, 0, 1) && maybe(rib.turn, -720, 720) && maybe(rib.r, 0, 1500)) && (item.pulls === undefined || (Array.isArray(item.pulls) && item.pulls.length <= mostPulls && item.pulls.every((pull) => name(pull?.id) && ['side', 'start', 'end'].includes(pull.on) && Array.isArray(pull.at) && pull.at.length === 2 && pull.at.every((n) => num(n, -720, 720)) && num(pull.d, -1000, 1000) && num(pull.r, 1, 3000) && maybe(pull.f, 0, 1) && [undefined, 1, 2, 3].includes(pull.m) && maybe(pull.n, 1, 36)))) && [0, 1, 2].includes(item.p.way) && (!item.p.layer || item.p.layer >= 0.5) && maybe(item.p.rod, 0, 60)))
        && (item.form !== 'file' || (isFileId(item.file) && item.p.deep >= 0.1))
        && (item.form !== 'spin' || (Array.isArray(item.loops) && item.loops.length > 0 && item.loops.length < 20 && item.loops.every(loop))));
    };
    const items = (Array.isArray(raw.items) ? raw.items : []).slice(0, mostPieces).filter((item) => name(item.id) && /^\+\d+$/.test(item.id) && item.view in ways && num(item.x) && num(item.y) && num(item.z) && maybe(item.turn, -3600, 3600) && (item.tilt === undefined || (Array.isArray(item.tilt) && item.tilt.length === 2 && item.tilt.every((n) => num(n, -360, 360)))) && (item.like === undefined || (typeof item.like === 'string' && item.like.length < 13)) && (item.m === undefined || isStuff(item.m))
      && (item.type === 'bar' ? num(item.length, 1, 20000) && (item.section === undefined ? tubeSizes.includes(item.size) : section(item.section) && num(item.size, 1, 600)) && maybe(item.roll, 0, 3) : item.type === 'shape' ? ([...shapeList, 'own'] as string[]).includes(item.shape) && num(item.w, 1, 20000) && num(item.h, 1, 20000) && num(item.t, 0.5, 3000) && maybe(item.shell, 0.5, 1000) && (item.on === undefined || name(item.on)) && [undefined, 'tapped', 'countersunk'].includes(item.hole) && [undefined, 'all', 'far'].includes(item.thru) && (item.fit === undefined || (typeof item.fit === 'string' && /^[\w .,+/-]{1,60}$/.test(item.fit))) && maybe(item.band, 0, 3000) && maybe(item.corner, 0, 3000) && maybe(item.ease, 0, 30) && filling(item.fill)
        && (item.text === undefined || (typeof item.text === 'string' && item.text.length < 41)) && (item.shape !== 'own' || (item.path ? path(item.path) : Array.isArray(item.loops) && item.loops.length < 400 && item.loops.every(loop))) : formed(item))).map((item) => (item.type === 'form' ? settled(item) : item));
    const moved = Object.fromEntries(Object.entries(raw.moved ?? {}).slice(0, 400).filter(([id, move]) => name(id) && (move.d === undefined || (Array.isArray(move.d) && move.d.length === 3 && move.d.every((n) => num(n)))) && maybe(move.run, 1, 20000) && (move.size === undefined || tubeSizes.includes(move.size)) && maybe(move.w, 1, 20000) && maybe(move.h, 1, 20000) && maybe(move.t, 0.5, 60) && maybe(move.corner, 0, 3000) && maybe(move.ease, 0, 30) && (move.m === undefined || isStuff(move.m)) && filling(move.fill)));
    const made = { ...(isStuff(raw.made?.steel) ? { steel: raw.made!.steel } : {}), ...(isStuff(raw.made?.wood) ? { wood: raw.made!.wood } : {}), ...(num(raw.made?.thick, 0.5, 60) ? { thick: raw.made!.thick } : {}) };
    const more = moreIn(raw.more);
    return { ...(Object.keys(made).length ? { made } : {}), ...(more ? { more } : {}), gone: (Array.isArray(raw.gone) ? raw.gone : []).filter(name).slice(0, 400), moved, items };
  } catch { return undefined; }
}
