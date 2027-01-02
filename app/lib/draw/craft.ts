// The bigger jobs done to pieces: bending, wrapping, capping, bolting, splitting, copying round a circle. Each takes the changes so far and gives back new ones.
import { resized } from './block.ts';
import { bodyOf } from './body.ts';
import { asItem, itemOf, partRects, setItem, shift, putDown, type NewItem } from './edit.ts';
import { bestWay, freeShape, freeStarts, stretched, type FreeStart, type Rib } from './free.ts';
import { bought, formStart, type FormName, type Params } from './forms.ts';
import { endsOf, fromEnds } from './joints.ts';
import { ways, type View } from './solid.ts';
import { outlineIn, worldAt, type BarItem, type Drawing, type Edits, type FormItem, type Item, type ShapeItem } from './job.ts';
import { fitted, loopsOf, nodesOf, offset, refit, type Node, type Spot } from './outline.ts';
import { profileOf } from './section.ts';
import type { Pull } from './pull.ts';
import type { Stuff } from './stuff.ts';
import { areaOf, boxOf, turned, type Loop } from './shapes.ts';

const r1 = (n: number) => Math.round(n * 10) / 10;
type Done = { edits: Edits; ids: string[] };
type P = [number, number];

// A formed piece with the box round it brought up to date.
export const settled = <T extends Omit<FormItem, 'id'>>(item: T): T => { const [w, h, t] = bodyOf(item).span; return { ...item, w: Math.max(1, w), h: Math.max(1, h), t: Math.max(0.5, t) }; };
export const newForm = (form: FormName, view: View, x: number, y: number, z: number, more: Partial<FormItem> = {}): NewItem => settled({ type: 'form', form, view, x: r1(x), y: r1(y), z: r1(z), ...(['path', 'ring', 'spiral'].includes(form) ? { section: 'pipe-48.3x2.5' } : {}), ...(form === 'path' ? { line: [[0, 0], [400, 0], [400, 300]] as P[] } : {}), ...(form === 'free' ? { ribs: freeStarts.plain.make().ribs } : {}), ...(form === 'flex' ? { m: 'plywood' as Stuff } : {}), ...(form === 'fold' ? { runs: [50, 100, 50], turns: [90, 90] } : {}), ...(form === 'spin' ? { loops: [[[0, 0], [1, 0], [1, 0.12], [0.62, 0.3], [0.62, 0.8], [0.85, 1], [0.15, 1], [0.38, 0.8], [0.38, 0.3], [0, 0.12]]] as Loop[] } : {}), w: 1, h: 1, t: 1, ...more, p: { ...formStart[form], ...more.p } });
export function setForm(edits: Edits, id: string, change: Partial<FormItem>): Edits { const item = itemOf(edits, id); return item?.type === 'form' ? setItem(edits, id, settled({ ...item, ...change })) : edits; }
// A new line for a bent bar, with the parts of it that did not change staying where they are.
export function setLine(edits: Edits, id: string, line: P[]): Edits {
  const item = itemOf(edits, id);
  if (item?.type !== 'form' || line.length < 2) return edits;
  const next = settled({ ...item, line: line.map(([x, y]): P => [r1(x), r1(y)]) });
  const [a, b] = [bodyOf(item).middle, bodyOf(next).middle];
  const [dx, dy] = turned([b[0] - a[0], b[1] - a[1]], item.turn ?? 0);
  return setItem(edits, id, { ...next, x: r1(item.x + dx), y: r1(item.y + dy) });
}
// New sections for a freeform piece, with everything that did not change staying where it is.
export function setRibs(edits: Edits, id: string, ribs: Rib[], p?: Params, pulls?: Pull[]): Edits {
  const item = itemOf(edits, id);
  if (item?.type !== 'form' || item.form !== 'free' || ribs.length < 2) return edits;
  const next = settled({ ...item, ribs, ...(pulls ? { pulls: pulls.length ? pulls : undefined } : {}), p: { ...item.p, ...p } });
  const [a, b] = [bodyOf(item).middle, bodyOf(next).middle];
  const [o, to] = [worldAt(item, 0, 0), worldAt(item, b[0] - a[0], b[1] - a[1], b[2] - a[2])];
  const { across, up, into } = ways[item.view];
  return setItem(edits, id, { ...next, ...Object.fromEntries((['x', 'y', 'z'] as const).map((key, i) => { const k = [across, up, into][i]; return [key, Math.round((item[key] + to[k] - o[k]) * 100) / 100]; })) });
}
// A freeform piece to start from, standing on the floor at x.
export function newFree(start: FreeStart, x: number, floor: number, sizes?: { across?: number; long?: number }, m?: Stuff): NewItem {
  const { ribs, p, m: own } = freeStarts[start].make(sizes);
  const one = newForm('free', 'front', 0, 0, 0, { ribs, p, m: m ?? own }) as Omit<FormItem, 'id'>;
  return { ...one, x: r1(x + one.w / 2), y: r1(floor + one.h / 2), z: r1(one.t / 2) };
}
// Cut in layers of sheet, or back in one piece.
export const inLayers = (edits: Edits, id: string, t: number): Edits => { const item = itemOf(edits, id); return item?.type === 'form' && item.form === 'free' ? setRibs(edits, id, item.ribs!, t ? { layer: t, way: bestWay(item.ribs!, item.p, t, item.pulls) } : { layer: 0 }) : edits; };
export const lineOf = (item: FormItem): P[] => { const [mx, my] = bodyOf(item).middle; return (item.line ?? []).map(([x, y]) => { const [a, b] = turned([x - mx, y - my], item.turn ?? 0); return [item.x + a, item.y + b]; }); };
export const ontoLine = (item: FormItem, [x, y]: P): P => { const [mx, my] = bodyOf(item).middle; const [a, b] = turned([x - item.x, y - item.y], -(item.turn ?? 0)); return [a + mx, b + my]; };

// A formed piece pulled to a new width or height.
export function grown(item: FormItem, w: number, h: number): FormItem {
  const [kx, ky] = [w / item.w, h / item.h];
  const k = Math.abs(kx - 1) > Math.abs(ky - 1) ? kx : ky;
  const by = (keys: string[], times: number): Params => ({ ...item.p, ...Object.fromEntries(keys.filter((key) => key in item.p).map((key) => [key, Math.max(1, r1(item.p[key] * times))])) });
  if (item.form === 'free') return settled({ ...item, ...(item.pulls ? { pulls: item.pulls.map((one) => ({ ...one, r: Math.max(2, r1(one.r * Math.sqrt(Math.max(0.0025, kx * ky)))) })) } : {}), ribs: stretched(item.ribs!, [kx, ky, 1], freeShape(item.ribs!, { ...item.p, layer: 0 }).frames) });
  if (item.form === 'file') return settled({ ...item, p: { ...item.p, w: Math.max(0.1, r1(w)), h: Math.max(0.1, r1(h)) } });
  if (item.form === 'block') return settled({ ...item, ...resized(item, { w: Math.max(1, r1(w)), h: Math.max(1, r1(h)) }) });
  const own = { path: () => { const deep = profileOf(item.section ?? '')?.h ?? 0; const [sx, sy] = [[w, item.w], [h, item.h]].map(([to, from]) => (from - deep > 5 ? Math.max(0.05, (to - deep) / (from - deep)) : 1)); return { line: item.line!.map(([x, y]): P => [r1(x * sx), r1(y * sy)]) }; }, ring: () => ({ p: by(['d'], k) }), roll: () => ({ p: { ...by(['long'], kx), ...(Math.abs(ky - 1) > 0.001 ? { d: Math.max(5, r1(item.p.d * ky)) } : {}) } }), flex: () => ({ p: { ...item.p, ...Object.fromEntries(['d', 'a', 'b'].map((key) => [key, r1(item.p[key] * k)])) } }), fold: () => ({ runs: item.runs!.map((run) => Math.max(5, r1(run * k))) }), blend: () => ({ p: { ...by(['w', 'w2'], kx), long: Math.max(5, r1(item.p.long * ky)) } }), spin: () => ({ p: { ...item.p, w: r1(w), h: r1(h) } }) }[item.form as 'path'];
  return settled({ ...item, ...(own ? own() : { p: by(Object.keys(item.p), k) }) });
}

// A straight bar as one that can be bent.
export function bendable(edits: Edits, drawing: Drawing, id: string, angle: number, r: number, at = 0.5): Done {
  const part = drawing.parts.find((one) => one.id === id);
  const bar = itemOf(edits, id) ?? (part && asItem(part));
  if (bar?.type !== 'bar') return { edits, ids: [] };
  const [a, b] = endsOf(bar as BarItem);
  const mid: P = [a[0] + (b[0] - a[0]) * at, a[1] + (b[1] - a[1]) * at];
  const [dx, dy] = turned([b[0] - mid[0], b[1] - mid[1]], angle);
  const line: P[] = [a, mid, [mid[0] + dx, mid[1] + dy]];
  const start = settled({ type: 'form', form: 'path', view: bar.view, x: 0, y: 0, z: bar.z, m: bar.m, section: bar.section ?? sectionOf(bar as BarItem), roll: bar.roll, p: { r }, line: line.map(([x, y]): P => [r1(x), r1(y)]), w: 1, h: 1, t: 1 } as Omit<FormItem, 'id'>);
  const [mx, my] = bodyOf(start).middle;
  return swap(edits, id, { ...start, x: r1(mx), y: r1(my) });
}
export const sectionOf = (bar: { size: number; section?: string }) => bar.section ?? { 20: 'tube-20x20x1.5', 25: 'tube-25x25x1.5', 40: 'tube-40x40x2', 50: 'tube-50x50x2', 60: 'tube-60x60x2', 75: 'tube-75x75x3', 100: 'tube-100x100x3' }[bar.size] ?? 'tube-40x40x2';
// One piece in place of another. One added by hand keeps its number, so what was said about it still holds.
export function swap(edits: Edits, id: string, item: NewItem): Done {
  if (itemOf(edits, id)) return { edits: { ...edits, items: edits.items!.map((one) => (one.id === id ? ({ ...item, id } as Item) : one)) }, ids: [id] };
  return putDown({ ...edits, gone: [...(edits.gone ?? []), id] }, [item]);
}
// A bar in another section, or as it is but free to be turned.
export function asSection(edits: Edits, drawing: Drawing, id: string, section?: string): Edits {
  const part = drawing.parts.find((one) => one.id === id);
  const now = itemOf(edits, id) ?? (part && asItem(part));
  if (now?.type !== 'bar') return edits;
  const to = section ?? sectionOf(now as BarItem);
  const profile = profileOf(to)!;
  return swap(edits, id, { ...now, section: to, size: profile.h, roll: section ? undefined : (now as BarItem).roll } as NewItem).edits;
}
// The bar a piece is, whether the drawing made it or a hand did.
function barAt(edits: Edits, drawing: Drawing, id: string): BarItem | null {
  const part = drawing.parts.find((one) => one.id === id);
  const one = itemOf(edits, id) ?? (part && asItem(part));
  return one?.type === 'bar' ? ({ ...one, id } as BarItem) : null;
}

// Sheet wrapped round a bar: a full sleeve, a saddle half way round, or a clamp with two ears.
export function wrap(edits: Edits, drawing: Drawing, id: string, kind: 'sleeve' | 'saddle' | 'clamp', t = 2): Done {
  const bar = barAt(edits, drawing, id);
  if (!bar) return { edits, ids: [] };
  const profile = profileOf(sectionOf(bar))!;
  const long = Math.max(40, Math.min(300, r1(bar.length * 0.2)));
  if (profile.round) {
    const deg = kind === 'sleeve' ? 360 : 180;
    // Half a sleeve has its middle above the middle of the pipe.
    const [dx, dy] = turned([0, deg < 360 ? (profile.w / 2 + 0.2 + t) / 2 : 0], bar.turn ?? 0);
    const band = { ...newForm('roll', bar.view, bar.x + dx, bar.y + dy, bar.z, { p: { d: profile.w + 0.4, deg, long: kind === 'clamp' ? 40 : long, t } }), turn: bar.turn } as NewItem;
    if (kind !== 'clamp') return putDown(edits, [band]);
    const [ex, ey] = turned([0, t / 2], bar.turn ?? 0);
    const ear = (side: number): NewItem => ({ type: 'shape', shape: 'square', view: bar.view, turn: bar.turn, tilt: [90, 0], x: r1(bar.x + ex), y: r1(bar.y + ey), z: r1(bar.z + side * (profile.w / 2 + t + 14)), w: 40, h: 28, t });
    return putDown(edits, [band, ear(-1), ear(1)]);
  }
  // Round a square bar it is folded, three sides or all but a gap.
  const room = t * 1.4; // the inside of a fold is round, and the bar's corner is not
  const [w, h] = [profile.w + room + 2 * t, profile.h + room + 2 * t];
  // Its first run goes into the drawing, so what it goes round is as deep as the bar.
  const leg = kind === 'saddle' ? profile.w * 0.8 : profile.h * 0.9;
  const [runs, turns] = kind === 'sleeve' ? [[w / 2 - 1, h, w, h, w / 2 - 1], [90, 90, 90, 90]] : kind === 'saddle' ? [[leg, h, leg], [90, 90]] : [[30, leg, w, leg, 30], [-90, 90, 90, -90]];
  const [dx, dy] = turned([0, kind === 'clamp' ? leg / 2 - h / 2 : 0], bar.turn ?? 0);
  return putDown(edits, [{ ...newForm('fold', bar.view, bar.x + dx, bar.y + dy, bar.z - (kind === 'saddle' ? (w - leg) / 2 : 0), { runs: runs.map(r1), turns, p: { long, t } }), turn: bar.turn, tilt: [0, 90] } as NewItem]);
}

// Where the steel of a bar really stops, once it is cut to meet its neighbours.
export function steelEnds(drawing: Drawing, bar: BarItem): number[][] {
  const part = drawing.parts.find((one) => one.id === bar.id);
  return part?.kind === 'slant' ? [part.from, part.to] : part?.kind === 'tube' ? [0, part.length].map((k) => part.at.map((n, i) => n + (i === part.axis ? k : part.size / 2))) : [worldAt(bar, -bar.length / 2, 0), worldAt(bar, bar.length / 2, 0)];
}
// Something flat on the end of a bar, square to it: a cap, a base plate with four holes, or a round flange.
export function capEnd(edits: Edits, drawing: Drawing, id: string, end: 0 | 1, kind: 'cap' | 'plate' | 'flange'): Done {
  const bar = barAt(edits, drawing, id);
  if (!bar) return { edits, ids: [] };
  const profile = profileOf(sectionOf(bar))!;
  const spot = steelEnds(drawing, bar)[end];
  const { across, up, into } = ways[bar.view];
  const t = kind === 'cap' ? 2 : 8;
  const out = turned([(end ? 1 : -1) * (t / 2), 0], bar.turn ?? 0);
  const big = kind === 'cap' ? Math.max(profile.w, profile.h) : Math.round(Math.max(profile.w, profile.h) * (kind === 'plate' ? 2.4 : 2.1) / 5) * 5;
  const round = profile.round && kind !== 'plate';
  const made = putDown(edits, [{ type: 'shape', shape: round || kind === 'flange' ? 'circle' : 'square', view: bar.view, turn: bar.turn, tilt: [0, 90], x: r1(spot[across] + out[0]), y: r1(spot[up] + out[1]), z: r1(spot[into]), w: round || kind !== 'cap' ? big : profile.w, h: round || kind !== 'cap' ? big : profile.h, t }]);
  if (kind === 'cap') return made;
  const on = made.ids[0];
  const d = big > 150 ? 14 : 11;
  const holes = kind === 'plate' ? [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => { const inset = Math.max(d * 1.5, 18); return [x ? big - inset : inset, y ? big - inset : inset]; }) : Array.from({ length: 4 }, (_, i) => { const r = (big / 2 + Math.max(profile.w, profile.h) / 2) / 2; return [big / 2 + r * Math.cos(((i + 0.5) * Math.PI) / 2), big / 2 + r * Math.sin(((i + 0.5) * Math.PI) / 2)]; });
  return { ...putDown(made.edits, holes.map(([x, y]): NewItem => ({ type: 'shape', shape: 'circle', view: 'front', on, cut: true, x: r1(x), y: r1(y), z: 0, w: d, h: d, t: 5 }))), ids: [on] };
}

// A bolt through everything lying at one spot, and the holes for it.
export function bolt(edits: Edits, drawing: Drawing, view: View, x: number, y: number, d = 10): Done {
  const under = [...partRects(drawing, view)].filter(([id, rect]) => x > rect.x && x < rect.x + rect.w && y > rect.y && y < rect.y + rect.h && !bought.includes((itemOf(edits, id) as FormItem | undefined)?.form as FormName)).map(([, rect]) => rect).sort((a, b) => a.near - b.near);
  if (!under.length) return { edits, ids: [] };
  // The pieces that touch, from the one nearest you.
  if (view !== 'front') under.sort((a, b) => b.far - a.far);
  const stack = [under[0]];
  for (const one of under.slice(1)) if (Math.min(...stack.map((other) => Math.max(one.near - other.far, other.near - one.far))) < 1) stack.push(one);
  const [near, far] = [Math.min(...stack.map((one) => one.near)), Math.max(...stack.map((one) => one.far))];
  const cuts = stack.map((one): NewItem => ({ type: 'shape', shape: 'circle', view, cut: true, x: r1(x), y: r1(y), z: r1((one.near + one.far) / 2), w: d + 1, h: d + 1, t: 5 }));
  const made = putDown(edits, [newForm('bolt', view, x, y, (near + far) / 2, { p: { d, long: r1(far - near) } }), ...cuts]);
  // The nut and head are not the same, so its middle is not the middle of what it holds.
  const item = itemOf(made.edits, made.ids[0]) as FormItem;
  return { edits: setItem(made.edits, item.id, { z: r1((near + far) / 2 + bodyOf(item).middle[2]) }), ids: [item.id] };
}

const centreOf = (drawing: Drawing, edits: Edits, ids: string[], view: View): P => { const rects = partRects(drawing, view); const all = ids.flatMap((id) => rects.get(id) ?? []); if (!all.length) { const item = itemOf(edits, ids[0]); return [item?.x ?? 0, item?.y ?? 0]; } const [x0, x1, y0, y1] = [Math.min(...all.map((r) => r.x)), Math.max(...all.map((r) => r.x + r.w)), Math.min(...all.map((r) => r.y)), Math.max(...all.map((r) => r.y + r.h))]; return [(x0 + x1) / 2, (y0 + y1) / 2]; };
// Copies set round a point, or along a line, each turned to suit.
export function atSpots(edits: Edits, drawing: Drawing, ids: string[], view: View, spots: { x: number; y: number; turn: number }[]): Done {
  const [cx, cy] = centreOf(drawing, edits, ids, view);
  const made: string[] = [];
  let next = edits;
  for (const spot of spots) for (const id of ids) {
    const part = drawing.parts.find((one) => one.id === id);
    const from = itemOf(edits, id) ?? (part && asItem(part));
    if (!from) continue;
    const done = putDown(next, [from as NewItem]);
    const item = itemOf(done.edits, done.ids[0])!;
    if (item.view !== view) next = shift(done.edits, done.ids, view, spot.x - cx, spot.y - cy);
    else { const [dx, dy] = turned([item.x - cx, item.y - cy], spot.turn); next = setItem(done.edits, item.id, { x: r1(spot.x + dx), y: r1(spot.y + dy), turn: Math.round(((item.turn ?? 0) + spot.turn) * 100) / 100 }); }
    made.push(...done.ids);
  }
  return { edits: next, ids: made };
}
export const roundSpots = (centre: P, from: P, count: number, whole: number) => Array.from({ length: count - 1 }, (_, i) => { const turn = (whole / (whole >= 359.9 ? count : count - 1)) * (i + 1); const [dx, dy] = turned([from[0] - centre[0], from[1] - centre[1]], turn); return { x: centre[0] + dx, y: centre[1] + dy, turn }; });
export { centreOf };
export function alongLine(line: P[], count: number) {
  const lengths = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i][0], p[1] - line[i][1]));
  const total = lengths.reduce((sum, n) => sum + n, 0);
  return Array.from({ length: count }, (_, i) => {
    let left = (total * i) / Math.max(1, count - 1);
    let k = 0;
    while (k < lengths.length - 1 && left > lengths[k]) { left -= lengths[k]; k += 1; }
    const [a, b] = [line[k], line[k + 1]];
    const by = Math.min(1, left / (lengths[k] || 1));
    return { x: a[0] + (b[0] - a[0]) * by, y: a[1] + (b[1] - a[1]) * by, turn: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI };
  });
}

// Bars: cut in two, run on to the next thing, or two in line made one.
export function split(edits: Edits, drawing: Drawing, id: string, x?: number, y?: number): Done {
  const bar = barAt(edits, drawing, id);
  if (!bar) return { edits, ids: [] };
  const [a, b] = endsOf(bar);
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const k = x === undefined || y === undefined ? 0.5 : Math.max(0.02, Math.min(0.98, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / (long * long)));
  const mid: P = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const one = swap(edits, id, { ...bar, ...fromEnds(a, mid) } as NewItem);
  const { id: _, ...rest } = bar; void _;
  const two = putDown(one.edits, [{ ...rest, ...fromEnds(mid, b) } as NewItem]);
  return { edits: two.edits, ids: [...one.ids, ...two.ids] };
}
export function extend(edits: Edits, drawing: Drawing, id: string, from?: P): Done {
  const bar = barAt(edits, drawing, id);
  if (!bar) return { edits, ids: [] };
  const [a, b] = endsOf(bar);
  const near = from && Math.hypot(from[0] - a[0], from[1] - a[1]) < Math.hypot(from[0] - b[0], from[1] - b[1]);
  const [still, end] = near ? [b, a] : [a, b];
  const [dx, dy] = [(end[0] - still[0]) / bar.length, (end[1] - still[1]) / bar.length];
  // The first middle line, or edge of a board, it would meet.
  let best = Infinity;
  for (const [other, rect] of partRects(drawing, bar.view)) {
    if (other === id || Math.min(rect.far, bar.z + bar.size / 2) - Math.max(rect.near, bar.z - bar.size / 2) < 1) continue;
    const line = barAt(edits, drawing, other);
    if (line && line.view === bar.view) {
      const [p, q] = endsOf(line);
      const [vx, vy] = [q[0] - p[0], q[1] - p[1]];
      const sin = dx * vy - dy * vx;
      if (Math.abs(sin) < 1e-6 * line.length) continue;
      const t = ((p[0] - end[0]) * vy - (p[1] - end[1]) * vx) / sin;
      const s = ((p[0] - end[0]) * dy - (p[1] - end[1]) * dx) / sin;
      if (t > 1 && s > -0.01 && s < 1.01) best = Math.min(best, t);
    } else for (const [n, p, d, side, size, across] of [[rect.x, end[0], dx, rect.y, rect.h, 1], [rect.x + rect.w, end[0], dx, rect.y, rect.h, 1], [rect.y, end[1], dy, rect.x, rect.w, 0], [rect.y + rect.h, end[1], dy, rect.x, rect.w, 0]] as const) { if (Math.abs(d) < 1e-6) continue; const t = (n - p) / d; const at = across ? end[1] + dy * t : end[0] + dx * t; if (t > 1 && at >= side && at <= side + size) best = Math.min(best, t); }
  }
  if (!Number.isFinite(best)) return { edits, ids: [] };
  return swap(edits, id, { ...bar, ...fromEnds(still, [end[0] + dx * best, end[1] + dy * best]) } as NewItem);
}
export function joinBars(edits: Edits, drawing: Drawing, ids: string[]): Done {
  const bars = ids.map((id) => barAt(edits, drawing, id));
  const [one, two] = bars;
  if (bars.length !== 2 || !one || !two || one.view !== two.view || one.size !== two.size || one.section !== two.section) return { edits, ids: [] };
  const ends = [...endsOf(one), ...endsOf(two)];
  const [ux, uy] = [(ends[1][0] - ends[0][0]) / one.length, (ends[1][1] - ends[0][1]) / one.length];
  if (ends.some(([x, y]) => Math.abs((x - ends[0][0]) * uy - (y - ends[0][1]) * ux) > one.size / 4)) return { edits, ids: [] };
  const run = ends.map(([x, y]) => (x - ends[0][0]) * ux + (y - ends[0][1]) * uy);
  const at = (n: number): P => [ends[0][0] + ux * n, ends[0][1] + uy * n];
  const made = swap(edits, ids[0], { ...one, ...fromEnds(at(Math.min(...run)), at(Math.max(...run))) } as NewItem);
  return { edits: itemOf(made.edits, ids[1]) ? { ...made.edits, items: made.edits.items!.filter((item) => item.id !== ids[1]) } : { ...made.edits, gone: [...(made.edits.gone ?? []), ids[1]] }, ids: made.ids };
}

// The outline of a flat piece with corners and edges to work on.
export function nodesIn(item: ShapeItem): Node[][] {
  if (item.path && !item.flip) return item.path;
  // Something drawn with a pen or traced has hundreds of points, too many to take hold of.
  return outlineIn(item).flat().map((loop) => { const plain = nodesOf(loop, item.w, item.h); return plain.length > 24 ? fitted(loop, item.w, item.h, Math.max(0.05, Math.max(item.w, item.h) * 0.0025)) : plain; });
}
// Puts worked nodes back, letting the box round the shape follow them.
export function setPath(edits: Edits, id: string, path: Node[][]): Edits {
  const item = itemOf(edits, id);
  if (item?.type !== 'shape') return edits;
  const next = refit(path, item.w, item.h);
  const [dx, dy] = turned([next.dx + (next.w - item.w) / 2, next.dy + (next.h - item.h) / 2], item.turn ?? 0);
  return setItem(edits, id, { shape: 'own', path: next.path, loops: undefined, band: undefined, corner: undefined, flip: undefined, text: undefined, w: next.w, h: next.h, x: r1(item.x + dx), y: r1(item.y + dy) });
}
// A board the drawing made, as one of our own, so its edge can be worked on.
export function ownShape(edits: Edits, drawing: Drawing, id: string): Done {
  if (itemOf(edits, id)) return { edits, ids: [id] };
  const part = drawing.parts.find((one) => one.id === id);
  const item = part && asItem(part);
  return item ? swap(edits, id, item) : { edits, ids: [] };
}
export function offsetShape(edits: Edits, id: string, by: number): Done {
  const item = itemOf(edits, id);
  if (item?.type !== 'shape') return { edits, ids: [] };
  const loops = outlineIn(item).flatMap((polygon) => polygon.slice(0, 1).map((loop) => offset(loop as Loop, by))).filter((loop) => loop.length > 2);
  if (!loops.length) return { edits, ids: [] };
  const box = boxOf(loops);
  const [dx, dy] = turned([box.x + box.w / 2 - item.w / 2, box.y + box.h / 2 - item.h / 2], item.turn ?? 0);
  const { id: _, ...rest } = item; void _;
  return putDown(edits, [{ ...rest, shape: 'own', loops: undefined, band: undefined, corner: undefined, flip: undefined, text: undefined, path: loops.map((loop) => nodesOf(loop.map(([x, y]) => [x - box.x, y - box.y]), box.w, box.h)), w: r1(box.w), h: r1(box.h), x: r1(item.x + dx), y: r1(item.y + dy) } as NewItem]);
}
// Tabs along one edge, to slot into another piece.
export function tabs(edits: Edits, id: string, spot: Spot, count: number, deep: number): Edits {
  const item = itemOf(edits, id);
  if (item?.type !== 'shape') return edits;
  const path = nodesIn(item);
  const nodes = path[spot.loop];
  const [a, b] = [nodes[spot.at], nodes[(spot.at + 1) % nodes.length]];
  if (a[2]) return edits;
  const loop = loopsOf([nodes], item.w, item.h)[0];
  const out = (areaOf(loop) > 0 ? 1 : -1) * (spot.loop ? -1 : 1);
  const [dx, dy] = [(b[0] - a[0]) * item.w, (b[1] - a[1]) * item.h];
  const long = Math.hypot(dx, dy);
  const [nx, ny] = [((dy / long) * out * deep) / item.w, ((-dx / long) * out * deep) / item.h];
  const parts = count * 2 + 1;
  const at = (k: number, up: boolean): Node => [a[0] + ((b[0] - a[0]) * k) / parts + (up ? nx : 0), a[1] + ((b[1] - a[1]) * k) / parts + (up ? ny : 0), 0, 0];
  const more = Array.from({ length: count }, (_, i) => [at(i * 2 + 1, false), at(i * 2 + 1, true), at(i * 2 + 2, true), at(i * 2 + 2, false)]).flat();
  return setPath(edits, id, path.map((one, k) => (k === spot.loop ? [...one.slice(0, spot.at + 1), ...more, ...one.slice(spot.at + 1)] : one)));
}
// A flat shape turned about its middle into something round.
export function spinShape(edits: Edits, id: string): Done {
  const item = itemOf(edits, id);
  if (item?.type !== 'shape') return { edits, ids: [] };
  const loops = outlineIn(item).flatMap((polygon) => polygon.slice(0, 1).map((loop) => (loop as Loop).map(([x, y]): P => [x / item.w, y / item.h])));
  return swap(edits, id, settled({ type: 'form', form: 'spin', view: item.view, x: item.x, y: item.y, z: item.z, turn: item.turn, m: item.m ?? 'steel', p: { deg: 360, w: item.w, h: item.h }, loops, w: 1, h: 1, t: 1 }));
}

// Copies that follow each other. What changes about one, other than where it is, changes about all.
const placed = ['id', 'x', 'y', 'z', 'turn', 'tilt', 'view', 'like', 'on'];
export function follow(before: Edits | undefined, after: Edits): Edits {
  if (!after.items?.some((item) => item.like)) return after;
  const old = new Map((before?.items ?? []).map((item) => [item.id, item]));
  const lead = new Map<string, Item>();
  for (const item of after.items) { const was = old.get(item.id); if (item.like && was && was !== item && Object.keys({ ...was, ...item }).some((key) => !placed.includes(key) && JSON.stringify((was as Record<string, unknown>)[key]) !== JSON.stringify((item as Record<string, unknown>)[key]))) lead.set(item.like, item); }
  if (!lead.size) return after;
  return { ...after, items: after.items.map((item) => { const from = item.like ? lead.get(item.like) : undefined; return from && from.id !== item.id ? ({ ...from, ...Object.fromEntries(placed.map((key) => [key, (item as Record<string, unknown>)[key]])) } as Item) : item; }) };
}
