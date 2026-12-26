// A drawing as an address, so it can be sent to someone, reopened or refreshed without losing it.
import { hasEdits, tubeSizes } from './edit.ts';
import { findModel, settle, startSizes, ways, type Edits } from './models.ts';
import { shapeList, type Loop } from './shapes.ts';
import type { Spec } from './read.ts';

const pack = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unpack = (text: string) => new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (letter) => letter.charCodeAt(0)));

// Outlines are long, so each point goes as four letters instead of two numbers.
const digits = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const tight = (loops: Loop[]) => loops.map((loop) => loop.flat().map((n) => { const v = Math.round(Math.min(1, Math.max(0, n)) * 4000); return digits[v >> 6] + digits[v & 63]; }).join('')).join('.');
const loose = (text: string): Loop[] => text.split('.').map((loop) => { const all = (loop.match(/../g) ?? []).map((pair) => (digits.indexOf(pair[0]) * 64 + digits.indexOf(pair[1])) / 4000); return Array.from({ length: Math.floor(all.length / 2) }, (_, i) => [all[i * 2], all[i * 2 + 1]]); });

export function toQuery({ model, sizes, units, load, holes, edits, name }: Spec) {
  const start = startSizes(findModel(model)!);
  const query = new URLSearchParams({ part: model });
  for (const [key, value] of Object.entries(sizes)) if (value !== start[key]) query.set(key, String(value));
  if (units > 1) query.set('n', String(units));
  if (load) query.set('hold', String(load));
  if (name) query.set('called', name.slice(0, 60));
  if (holes) query.set('at', holes.map((hole) => [hole.x, hole.y, hole.d].join('.')).join('_'));
  if (hasEdits(edits)) query.set('by', pack(JSON.stringify(edits, (key, value) => (key === 'loops' ? tight(value) : typeof value === 'number' ? Math.round(value * 1000) / 1000 : value))));
  return query.toString();
}

export function fromQuery(query: URLSearchParams): Spec | null {
  const model = findModel(query.get('part') ?? '');
  if (!model) return null;
  const sizes = startSizes(model);
  for (const { key } of model.params) { const value = Number(query.get(key)); if (query.has(key) && Number.isFinite(value)) sizes[key] = value; }
  const whole = (key: string, most: number) => { const value = Math.round(Number(query.get(key))); return value >= 1 && value <= most ? value : 0; };
  const at = model.id === 'plate' ? query.get('at') : null;
  const holes = at?.split('_').slice(0, 200).map((item) => item.split('.').map(Number)).filter((item) => item.length === 3 && item.every((n) => Number.isFinite(n) && n > 0)).map(([x, y, d]) => ({ x, y, d }));
  const load = whole('hold', 100000);
  const edits = editsIn(query.get('by'));
  return { model: model.id, sizes: settle(model, sizes), units: whole('n', 500) || 1, ...(load ? { load } : {}), ...(holes ? { holes } : {}), ...(edits ? { edits } : {}), ...(query.get('called') ? { name: query.get('called')!.slice(0, 60) } : {}) };
}

// A link can come from anyone, so only changes that make sense are let in.
function editsIn(text: string | null): Edits | undefined {
  if (!text || text.length > 60000) return undefined;
  try {
    const raw = JSON.parse(unpack(text), (key, value) => (key === 'loops' && typeof value === 'string' ? loose(value) : value)) as Edits;
    const num = (value: unknown, least = -20000, most = 20000) => typeof value === 'number' && Number.isFinite(value) && value >= least && value <= most;
    const maybe = (value: unknown, least?: number, most?: number) => value === undefined || num(value, least, most);
    const name = (value: unknown) => typeof value === 'string' && value.length < 60;
    const loop = (value: unknown) => Array.isArray(value) && value.length > 2 && value.every((p) => Array.isArray(p) && p.length === 2 && num(p[0], -1, 2) && num(p[1], -1, 2));
    const items = (Array.isArray(raw.items) ? raw.items : []).slice(0, 200).filter((item) => name(item.id) && /^\+\d+$/.test(item.id) && item.view in ways && num(item.x) && num(item.y) && num(item.z) && maybe(item.turn, -3600, 3600)
      && (item.type === 'bar' ? num(item.length, 1, 6000) && tubeSizes.includes(item.size) : item.type === 'shape' && ([...shapeList, 'own'] as string[]).includes(item.shape) && num(item.w, 1, 6000) && num(item.h, 1, 6000) && num(item.t, 0.5, 60) && maybe(item.band, 0, 3000) && maybe(item.corner, 0, 3000)
        && (item.text === undefined || (typeof item.text === 'string' && item.text.length < 41)) && (item.shape !== 'own' || (Array.isArray(item.loops) && item.loops.length < 400 && item.loops.every(loop)))));
    const moved = Object.fromEntries(Object.entries(raw.moved ?? {}).slice(0, 400).filter(([id, move]) => name(id) && (move.d === undefined || (Array.isArray(move.d) && move.d.length === 3 && move.d.every((n) => num(n)))) && maybe(move.run, 1, 6000) && (move.size === undefined || tubeSizes.includes(move.size)) && maybe(move.w, 1, 6000) && maybe(move.h, 1, 6000) && maybe(move.t, 0.5, 60) && maybe(move.corner, 0, 3000)));
    return { gone: (Array.isArray(raw.gone) ? raw.gone : []).filter(name).slice(0, 400), moved, items };
  } catch { return undefined; }
}
