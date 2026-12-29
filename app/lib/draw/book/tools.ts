// How recipes are drawn. Everything is placed in the drawing itself, in mm: x to the right, y up from the floor, z away.
import { newForm } from '../craft.ts';
import type { NewItem } from '../edit.ts';
import type { FormItem, ShapeItem } from '../job.ts';
import { profileOf } from '../section.ts';
import { rulesOf } from '../shop.ts';
import { stuff, type Stuff } from '../stuff.ts';
import type { FormName, Params } from '../forms.ts';
import type { Rib } from '../free.ts';

export type Spot = [number, number, number];
export type Axis = 'x' | 'y' | 'z';
export type P = [number, number];
export type Loop = P[];
export type Thing = NewItem & { as: string; std?: string }; // std: bought in, as this standard part
type View = 'front' | 'side' | 'top';
export type Sizes = Record<string, number>;

const r2 = (n: number) => Math.round(n * 100) / 100;
const deg = 180 / Math.PI;
const viewOf: Record<Axis, View> = { x: 'side', y: 'top', z: 'front' }; // the side it is seen square on from, looking along an axis
const inView = (view: View, [x, y, z]: Spot) => (view === 'front' ? { x: r2(x), y: r2(y), z: r2(z) } : view === 'side' ? { x: r2(z), y: r2(y), z: r2(x) } : { x: r2(x), y: r2(z), z: r2(y) });
export const range = (n: number) => Array.from({ length: Math.max(0, Math.round(n)) }, (_, i) => i);
export const even = (from: number, to: number, n: number) => (n < 2 ? [(from + to) / 2] : range(n).map((i) => from + ((to - from) * i) / (n - 1)));
// How many bars, and where their middles go, so that no gap between them is wider than asked.
export const spaced = (from: number, to: number, wide: number, gap: number) => { const n = Math.max(0, Math.ceil((to - from - gap) / (gap + wide))); const clear = (to - from - n * wide) / (n + 1); return range(n).map((i) => from + clear * (i + 1) + wide * (i + 0.5)); };
export const sold = (t: number, m: Stuff = 'steel') => stuff[m].sheet.reduce((best, one) => (Math.abs(one - t) < Math.abs(best - t) ? one : best));

// ---- long pieces
const plainTube: Record<string, number> = { 'tube-25x25x1.5': 25, 'tube-40x40x2': 40 };
export const deepOf = (section: string) => profileOf(section)!.h;
// A bar from one spot to another, along its middle. join: drawn to the middle of what it meets, and cut to fit there.
export function bar(as: string, section: string, a: Spot, b: Spot, o: { m?: Stuff; roll?: number; join?: true } = {}): Thing {
  const d = b.map((n, i) => n - a[i]) as Spot;
  const length = Math.hypot(...d);
  const mid = a.map((n, i) => n + d[i] / 2) as Spot;
  const flat = (n: number) => Math.abs(n) < 0.01;
  const view: View = flat(d[2]) ? 'front' : flat(d[0]) ? 'side' : flat(d[1]) ? 'top' : 'front';
  const [run, rise] = view === 'front' ? [d[0], d[1]] : view === 'side' ? [d[2], d[1]] : [d[0], d[2]];
  const lean = view === 'front' && !flat(d[2]) ? -Math.asin(d[2] / length) * deg : 0;
  return { type: 'bar', view, ...inView(view, mid), length: r2(length), size: deepOf(section), turn: r2(Math.atan2(rise, run) * deg), ...(lean ? { tilt: [0, r2(lean)] } : {}), ...(plainTube[section] ? {} : { section }), ...(o.m ? { m: o.m } : {}), ...(o.roll ? { roll: o.roll } : {}), ...(o.join ? { join: true } : {}), as } as Thing;
}

// One longer than the 6m it is sold in is made in as many lengths as it takes.
export const bars = (as: string, section: string, a: Spot, b: Spot, o: { m?: Stuff; roll?: number } = {}): Thing[] => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 5990); const at = (k: number) => a.map((one, i) => one + ((b[i] - one) * k) / n) as Spot; return range(n).map((i) => bar(as, section, at(i), at(i + 1), o)); };

// ---- flat pieces
export const circle = (r: number, x = 0, y = 0, n = Math.min(96, Math.max(32, Math.round(r)))): Loop => range(n).map((i) => [x + r * Math.cos((i * 2 * Math.PI) / n), y + r * Math.sin((i * 2 * Math.PI) / n)]);
export const rect = (x: number, y: number, w: number, h: number): Loop => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
export const round = (n: number, r: number, d: number, from = 0): Loop[] => range(n).map((i) => { const a = from + (i * 2 * Math.PI) / n; return circle(d / 2, r * Math.cos(a), r * Math.sin(a), 32); }); // holes in a circle
type FlatMore = { m?: Stuff; corner?: number; fill?: ShapeItem['fill']; turn?: number; tilt?: [number, number]; ease?: number };
// Any outline, with whatever is cut out of it, square to an axis. The spot is where the outline's own nought is, half way through its thickness.
export function cut(as: string, axis: Axis, at: Spot, loops: Loop[], t: number, o: FlatMore = {}): Thing {
  const xs = loops[0].map((p) => p[0]); const ys = loops[0].map((p) => p[1]);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - x0, Math.max(...ys) - y0];
  const [mx, my] = [x0 + w / 2, y0 + h / 2];
  const a = (o.turn ?? 0) / deg;
  const view = viewOf[axis];
  const spot = inView(view, at);
  const ready = loops.map((loop) => loop.map(([x, y]): P => [Math.round(((x - x0) / w) * 1e5) / 1e5, Math.round(((y - y0) / h) * 1e5) / 1e5]));
  return { type: 'shape', shape: 'own', view, x: r2(spot.x + mx * Math.cos(a) - my * Math.sin(a)), y: r2(spot.y + mx * Math.sin(a) + my * Math.cos(a)), z: spot.z, w: r2(w), h: r2(h), t: r2(t), loops: ready, ...(o.turn ? { turn: r2(o.turn) } : {}), ...(o.tilt ? { tilt: o.tilt } : {}), ...(o.m ? { m: o.m } : {}), ...(o.fill ? { fill: o.fill } : {}), as } as Thing;
}
export const disc = (as: string, axis: Axis, at: Spot, d: number, t: number, o: FlatMore & { bore?: number; holes?: Loop[] } = {}) => cut(as, axis, at, [circle(d / 2), ...(o.bore ? [circle(o.bore / 2)] : []), ...(o.holes ?? [])], t, o);
// A plain sheet or board filling a box, thin whichever way the box is thinnest. One bigger than a sheet is made in as many as it takes.
export function sheet(as: string, [x0, x1]: P, [y0, y1]: P, [z0, z1]: P, o: FlatMore & { open?: [number, number, number, number][] } = {}): Thing[] { // open: gaps cut in it, as x, y, width and height seen square on
  const box = [x1 - x0, y1 - y0, z1 - z0];
  const thin = box.indexOf(Math.min(...box));
  const axis = (['x', 'y', 'z'] as const)[thin];
  const view = viewOf[axis];
  const from = inView(view, [x0, y0, z0]); const to = inView(view, [x1, y1, z1]);
  const [w, h] = [to.x - from.x, to.y - from.y];
  const [long, wide] = rulesOf(o.m ?? 'steel').sheet;
  const parts = (n: number, most: number) => Math.max(1, Math.ceil(n / most - 1e-6));
  const [a, b] = [[parts(w, long), parts(h, wide)], [parts(w, wide), parts(h, long)]].sort((p, q) => p[0] * p[1] - q[0] * q[1])[0];
  return range(a).flatMap((i) => range(b).map((j): Thing => {
    const [x, y, ww, hh] = [from.x + (w * i) / a, from.y + (h * j) / b, w / a, h / b];
    const open = (o.open ?? []).filter(([p, q, k, l]) => p < x + ww && p + k > x && q < y + hh && q + l > y);
    const base = { type: 'shape' as const, view, x: r2(x + ww / 2), y: r2(y + hh / 2), z: r2((from.z + to.z) / 2), w: r2(ww), h: r2(hh), t: r2(box[thin]), ...(o.m ? { m: o.m } : {}), ...(o.corner ? { corner: o.corner } : {}), ...(o.fill ? { fill: o.fill } : {}), ...(o.ease ? { ease: o.ease } : {}) };
    if (!open.length) return { ...base, shape: 'square', as } as Thing;
    // A gap that runs out of the edge is a notch in the outline, not a hole.
    const mm = notched(x, y, ww, hh, open);
    return { ...base, shape: 'own', loops: mm.map((loop) => loop.map(([p, q]): P => [Math.round(((p - x) / ww) * 1e5) / 1e5, Math.round(((q - y) / hh) * 1e5) / 1e5])), as } as Thing;
  }));
}
function notched(x: number, y: number, w: number, h: number, open: [number, number, number, number][]): Loop[] {
  const inner: Loop[] = [];
  let outer: Loop = rect(x, y, w, h);
  for (const [p, q, k, l] of open) {
    const [x0, x1, y0, y1] = [Math.max(p, x), Math.min(p + k, x + w), Math.max(q, y), Math.min(q + l, y + h)];
    if (y0 <= y + 0.5) outer = outer.flatMap((one, i) => (i === 0 ? [one, [x0, y] as P, [x0, y1] as P, [x1, y1] as P, [x1, y] as P] : [one])); // a doorway
    else inner.push(rect(x0, y0, x1 - x0, y1 - y0));
  }
  return [outer, ...inner];
}

// ---- pieces that are turned, rolled, bent or bought
const turnTo: Record<Axis, Partial<FormItem>> = { y: {}, x: { turn: -90 }, z: { tilt: [90, 0] } }; // something that stands up, laid along an axis
export const form = (as: string, name: FormName, at: Spot, o: Partial<FormItem> = {}, view: View = 'front'): Thing => { const spot = inView(view, at); return { ...newForm(name, view, 0, 0, 0, o), ...spot, as } as Thing; };
export const solid = (as: string, axis: Axis, at: Spot, d: number, long: number, m?: Stuff) => form(as, 'block', at, { p: { w: d, h: long, deep: d, r: 0, round: 1 }, ...turnTo[axis], ...(m ? { m } : {}) });
export const block = (as: string, at: Spot, w: number, h: number, deep: number, m?: Stuff, r = 0, cuts?: FormItem['cuts']) => form(as, 'block', at, { p: { w, h, deep, r, round: 0 }, ...(m ? { m } : {}), ...(cuts ? { cuts } : {}) });
// Turned on a lathe. profile: how far out it is, and how far along, from one end to the other. bore: the hole through it.
export function turnedPart(as: string, axis: Axis, at: Spot, outside: Loop, o: { bore?: number; m?: Stuff } = {}): Thing {
  const profile: Loop = [...(outside[0][0] > 0.01 ? [[0, outside[0][1]] as P] : []), ...outside, ...(outside[outside.length - 1][0] > 0.01 ? [[0, outside[outside.length - 1][1]] as P] : [])];
  const R = Math.max(...profile.map((p) => p[0]));
  const ys = profile.map((p) => p[1]);
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const right = profile.map(([r, y]): P => [0.5 + r / R / 2, (y - y0) / (y1 - y0)]);
  const loop = [...right, ...[...right].reverse().map(([x, y]): P => [1 - x, y])].filter(([x, y], i, all) => { const [p, q] = all[(i + 1) % all.length]; return Math.hypot(p - x, q - y) > 1e-6; });
  const mid: Spot = [...at];
  mid[{ x: 0, y: 1, z: 2 }[axis]] += (y0 + y1) / 2;
  return form(as, 'spin', mid, { p: { deg: 360, w: r2(2 * R), h: r2(y1 - y0), ...(o.bore ? { bore: r2(o.bore) } : {}) }, loops: [loop.map(([x, y]): P => [Math.round(x * 1e5) / 1e5, Math.round(y * 1e5) / 1e5])], ...turnTo[axis], ...(o.m ? { m: o.m } : {}) });
}
export const cone = (as: string, axis: Axis, at: Spot, d1: number, d2: number, long: number, t = 0, m?: Stuff) => form(as, 'blend', at, { p: { w: d1, h: d1, w2: d2, h2: d2, long, t, a: 0, b: 0 }, ...turnTo[axis], ...(m ? { m } : {}) });
export const taper = (as: string, at: Spot, w: number, deep: number, w2: number, deep2: number, high: number, t: number, o: { a?: 0 | 1; b?: 0 | 1; m?: Stuff } = {}) => form(as, 'blend', at, { p: { w, h: deep, w2, h2: deep2, long: high, t, a: o.a ?? 1, b: o.b ?? 1 }, ...(o.m ? { m: o.m } : {}) });
const rollTo: Record<Axis, Partial<FormItem>> = { x: {}, y: { turn: 90 }, z: { tilt: [0, -90] } };
export const rolled = (as: string, axis: Axis, at: Spot, d: number, long: number, t: number, o: { deg?: number; m?: Stuff; turn?: number; tilt?: [number, number] } = {}) => form(as, 'roll', at, { p: { d, deg: o.deg ?? 360, long, t }, ...rollTo[axis], ...(o.turn !== undefined ? { turn: o.turn } : {}), ...(o.tilt ? { tilt: o.tilt } : {}), ...(o.m ? { m: o.m } : {}) });
const ringTo: Record<Axis, Partial<FormItem>> = { z: {}, y: { tilt: [90, 0] }, x: { tilt: [0, 90] } };
export const hoop = (as: string, axis: Axis, at: Spot, d: number, section: string, o: { deg?: number; turn?: number } = {}) => form(as, 'ring', at, { section, p: { d, deg: o.deg ?? 360 }, ...ringTo[axis], ...(o.turn ? { turn: o.turn } : {}) });
// A bar bent along a line, in a view. It is placed by the middle of all it covers, and that reaches half its own thickness past any run that lies along the edge.
export function bent(as: string, view: View, line: Loop, deepAt: number, section: string, r: number): Thing {
  const half = deepOf(section) / 2;
  const middle = (k: 0 | 1) => { const all = line.map((p) => p[k]); const [lo, hi] = [Math.min(...all), Math.max(...all)]; const past = (edge: number) => (all.some((n, i) => i > 0 && n === edge && all[i - 1] === edge) ? half : 0); return (lo - past(lo) + hi + past(hi)) / 2; };
  return { ...(newForm('path', view, 0, 0, 0, { section, p: { r }, line }) as Omit<FormItem, 'id'>), x: r2(middle(0)), y: r2(middle(1)), z: r2(deepAt), as } as unknown as Thing;
}
export const folded = (as: string, view: View, at: Spot, runs: number[], turns: number[], long: number, t: number, o: { m?: Stuff; turn?: number } = {}) => form(as, 'fold', at, { runs, turns, p: { long, t }, ...(o.m ? { m: o.m } : {}), ...(o.turn ? { turn: o.turn } : {}) }, view);
export const tray = (as: string, at: Spot, w: number, deep: number, high: number, t: number, o: { m?: Stuff; front?: number; turn?: number; lip?: number } = {}) => form(as, 'tray', at, { p: { w, deep, front: o.front ?? high, back: high, left: high, right: high, lip: o.lip ?? 0, t }, ...(o.m ? { m: o.m } : {}), ...(o.turn ? { turn: o.turn } : {}) });
export const castor = (at: Spot, d = 75, as = 'Wheel') => form(as, 'castor', [at[0], at[1] + (d * 1.12 + 4) / 2, at[2]], { p: { d } }); // standing on the spot
export const castorHigh = (d = 75) => d * 1.12 + 4;
// at: half way along what it holds together. Its nut makes one end longer, so its own middle is a little further on.
export const bolt = (axis: Axis, at: Spot, d: number, long: number) => { const spot: Spot = [...at]; spot[{ x: 0, y: 1, z: 2 }[axis]] += d * 0.175; return form('Bolt', 'bolt', spot, { p: { d, long }, ...(axis === 'z' ? {} : axis === 'x' ? { tilt: [0, 90] } : { tilt: [-90, 0] }) } as Partial<FormItem>); };
export const hinge = (at: Spot, h = 75) => form('Hinge', 'hinge', at, { p: { h, w: 40 } });
// One smooth piece through a row of sections. at: x, y and z from the first, wide, deep, squareness from 0 to 1, and turn.
export function flowing(as: string, at: Spot, list: [number, number, number, number, number, number, number?][], o: { p?: Params; m?: Stuff; turn?: number; tilt?: [number, number] } = {}): Thing {
  const ribs = list.map(([x, y, z, w, h, k, turn], i): Rib => ({ id: `s${i + 1}`, at: [r2(x), r2(y), r2(z)], w: r2(w), h: r2(h), k, ...(turn ? { turn: r2(turn) } : {}) }));
  return form(as, 'free', at, { ribs, p: { t: 0, base: 0, sharp: 0, layer: 0, way: 1, rod: 0, ...o.p }, ...(o.m ? { m: o.m } : {}), ...(o.turn ? { turn: r2(o.turn) } : {}), ...(o.tilt ? { tilt: o.tilt } : {}) });
}
// The same thing set round a middle, seen from the front: turned by each angle in degrees, r out from the middle.
export const spoked = (n: number, r: number, [cx, cy, cz]: Spot, make: (at: Spot, turn: number, i: number) => Thing | Thing[], from = 0) => range(n).flatMap((i) => { const a = from + (i * 360) / n; return make([cx - r * Math.sin(a / deg), cy + r * Math.cos(a / deg), cz], a, i); }); // at no turn it stands straight up from the middle

// ---- frames
export type Frame = { w: number; d: number; h: number; section?: string; from?: number; levels?: number[]; m?: Stuff; low?: boolean };
// Four posts with a square of rails between them at each level. levels: where the middle of each square is.
export function frame({ w, d, h, section = 'tube-40x40x2', from = 0, levels = [h - deepOf(section) / 2], m }: Frame, words: [string, string, string] = ['Leg', 'Long rail', 'Short rail']): Thing[] {
  const a = deepOf(section);
  const [xs, zs] = [[a / 2, w - a / 2], [a / 2, d - a / 2]];
  return [
    ...xs.flatMap((x) => zs.map((z) => bar(words[0], section, [x, from, z], [x, h, z], { m }))),
    ...levels.flatMap((y) => [...zs.map((z) => bar(words[1], section, [a, y, z], [w - a, y, z], { m })), ...xs.map((x) => bar(words[2], section, [x, y, a], [x, y, d - a], { m }))]),
  ];
}
// A cupboard of board: sides, back, bottom, top and shelves. x, y and z: its lowest front left corner.
export function carcass([x, y, z]: Spot, w: number, h: number, d: number, o: { shelves?: number; m?: Stuff; t?: number; doors?: number; drawers?: number; back?: boolean; split?: number } = {}): Thing[] {
  const { shelves = 0, m = 'plywood', t = 18, doors = 0, drawers = 0, back = true, split = 0 } = o;
  const bt = back ? sold(6, m) : 0;
  const face = doors || drawers ? t : 0;
  const [z0, z1] = [z + face, z + d - bt];
  const room: P = [y + t, y + h - t];
  const cols = split + 1;
  const wide = (w - 2 * t - split * t) / cols;
  const gap = 3;
  return [
    ...[x, x + w - t].flatMap((at) => sheet('Side', [at, at + t], [y, y + h], [z0, z1], { m })),
    ...[y, y + h - t].flatMap((at, i) => sheet(i ? 'Top' : 'Bottom', [x + t, x + w - t], [at, at + t], [z0, z1], { m })),
    ...(back ? sheet('Back', [x, x + w], [y, y + h], [z1, z + d], { m }) : []),
    ...range(split).flatMap((i) => { const at = x + t + wide * (i + 1) + t * i; return sheet('Divider', [at, at + t], room, [z0, z1], { m }); }),
    ...range(cols).flatMap((c) => { const at = x + t + (wide + t) * c; return range(shelves).flatMap((i) => { const s = room[0] + ((room[1] - room[0] - shelves * t) * (i + 1)) / (shelves + 1) + t * i; return sheet('Shelf', [at, at + wide], [s, s + t], [z0, z1], { m }); }); }),
    ...range(doors).flatMap((i) => sheet('Door', [x + (w * i) / doors + gap / 2, x + (w * (i + 1)) / doors - gap / 2], [y + gap / 2, y + h - gap / 2], [z, z + t], { m })),
    ...range(drawers).flatMap((i) => { const [lo, hi] = [y + (h * i) / drawers, y + (h * (i + 1)) / drawers]; return [
      ...sheet('Drawer front', [x + gap / 2, x + w - gap / 2], [lo + gap / 2, hi - gap / 2], [z, z + t], { m }),
      ...drawerBox([x + t + 13, Math.max(lo, y + t) + 12, z + t], w - 2 * t - 26, Math.max(50, (hi - lo) * 0.6 - (i ? 0 : t)), d - t - bt - 30, m)]; }),
  ];
}
export function drawerBox([x, y, z]: Spot, w: number, h: number, d: number, m: Stuff = 'plywood'): Thing[] {
  const t = sold(12, m); const b = sold(6, m);
  return [
    ...sheet('Drawer bottom', [x, x + w], [y, y + b], [z, z + d], { m }),
    ...[x, x + w - t].flatMap((at) => sheet('Drawer side', [at, at + t], [y + b, y + b + h], [z, z + d], { m })),
    ...[z, z + d - t].flatMap((at) => sheet('Drawer end', [x + t, x + w - t], [y + b, y + b + h], [at, at + t], { m })),
  ];
}
// Moves a part of a recipe.
export const shifted = (things: Thing[], [dx, dy, dz]: Spot): Thing[] => things.map((one) => { const d = inView(one.view, [dx, dy, dz]); return { ...one, x: r2(one.x + d.x), y: r2(one.y + d.y), z: r2(one.z + d.z) }; });

// Sheet rolled to part of a circle, going from one spot to another across its run. axis: which way the run goes. R: how tight. side: which way it bulges.
export function curved(as: string, axis: 'y' | 'z', p: P, q: P, mid: number, long: number, t: number, R: number, side: 1 | -1 = 1, m?: Stuff): Thing { // p and q are x and z for a run that stands up, x and y for one going away
  const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
  const c = Math.hypot(dx, dy);
  const r = Math.max(R, c * 0.51);
  const half = Math.asin(c / 2 / r);
  const n: P = [(-dy / c) * side, (dx / c) * side];
  const up = ((r * Math.cos(half) + r + t) / 2) - r * Math.cos(half);
  const [x, y] = [(p[0] + q[0]) / 2 + n[0] * up, (p[1] + q[1]) / 2 + n[1] * up];
  return axis === 'y'
    ? rolled(as, 'y', [x, mid, y], 2 * r, long, t, { deg: 2 * half * deg, turn: 90, tilt: [r2(Math.atan2(n[1], -n[0]) * deg), 0], m })
    : rolled(as, 'z', [x, y, mid], 2 * r, long, t, { deg: 2 * half * deg, turn: r2(Math.atan2(-n[0], n[1]) * deg), tilt: [0, -90], m });
}
// The same thing running away from you instead of to the right.
export const across = (things: Thing[]): Thing[] => things.map((one): Thing => {
  if (one.view !== 'top') return { ...one, view: one.view === 'front' ? 'side' : 'front' };
  const swap = { ...one, x: one.y, y: one.x };
  if (one.type === 'bar') return { ...swap, turn: 90 - (one.turn ?? 0) } as Thing;
  if (one.type === 'shape') return { ...swap, w: one.h, h: one.w, turn: -(one.turn ?? 0), ...(one.loops ? { loops: one.loops.map((loop) => loop.map(([x, y]): P => [y, x])) } : {}) } as Thing;
  return swap as Thing;
});
// Bought in rather than made. name: what to ask for.
export const buy = (name: string, things: Thing | Thing[]): Thing[] => [things].flat().map((one) => ({ ...one, std: name }));
