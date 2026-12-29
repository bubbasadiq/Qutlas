// A freeform piece: sections set along a line, with one smooth skin through them all. The line can bend any way, and each section has its own size, corners and turn.
// It is made in one piece, or sliced into flat layers that are cut from sheet and stacked.
import { combine } from './combine.ts';
import type { FormItem } from './job.ts';
import { volumeOf, type Made, type Params } from './forms.ts';
import { copiesOf, pulledSkin, type Place, type Pull } from './pull.ts';
import { areaOf, type Loop } from './shapes.ts';
import { cross, dot, minus, plus, scaled, size, type Vec } from './vec.ts';

// at: x across, y up, z going away. w and h: its two sizes. k: 0 round to 1 square. r: how far an end is rounded over.
export type Rib = { id: string; at: Vec; w: number; h: number; k: number; turn?: number; r?: number };
export type Frame = { at: Vec; T: Vec; U: Vec; V: Vec; w: number; h: number; k: number; turn: number };

const ringSteps = 48; // a corner falls exactly on one
const unit = (one: Vec): Vec => scaled(one, 1 / (size(one) || 1));
const r1 = (n: number) => Math.round(n * 10) / 10;
export const ribsOf = (item: Pick<FormItem, 'ribs'>): Rib[] => item.ribs ?? [];

// Ends sit square to the nearest of the three ways, so they meet a floor, a wall or a door flat.
const squared = (way: Vec): Vec => { const one = unit(way); const k = [0, 1, 2].reduce((best, i) => (Math.abs(one[i]) > Math.abs(one[best]) ? i : best), 0); return Math.abs(one[k]) > 0.8 ? ([0, 1, 2].map((i) => (i === k ? Math.sign(one[k]) : 0)) as Vec) : one; };

// Everything about the piece at any point along it. s runs from 0 to its length, measured straight from section to section.
export function lineOf(ribs: Rib[], sharp = false): { long: number; stops: number[]; at: (s: number) => Omit<Frame, 'U' | 'V'> } {
  const n = ribs.length;
  const gap = ribs.slice(1).map((rib, i) => Math.max(0.5, size(minus(rib.at, ribs[i].at))));
  const stops = gap.reduce<number[]>((all, one) => [...all, all[all.length - 1] + one], [0]);
  const way = gap.map((one, i) => scaled(minus(ribs[i + 1].at, ribs[i].at), 1 / one));
  const mid = way.slice(1).map((one, i) => scaled(plus(scaled(one, gap[i]), scaled(way[i], gap[i + 1])), 1 / (gap[i] + gap[i + 1])));
  const speed: Vec[] = [squared(way[0]), ...mid, squared(way[n - 2])];
  // Sizes never swell past the sections on either side.
  const slopes = (value: (rib: Rib) => number) => {
    const rise = gap.map((one, i) => (value(ribs[i + 1]) - value(ribs[i])) / one);
    return ribs.map((_, i) => { if (!i || i === n - 1) return n === 2 ? 0 : rise[i ? n - 2 : 0] * 0.5; const [a, b] = [rise[i - 1], rise[i]]; return a * b <= 0 ? 0 : (2 * a * b) / (a + b); });
  };
  const values = ([(rib) => rib.w, (rib) => rib.h, (rib) => rib.k, (rib) => rib.turn ?? 0] as ((rib: Rib) => number)[]).map((of) => ({ of, slope: slopes(of) }));
  return { long: stops[n - 1], stops, at: (s) => {
    const i = Math.min(n - 2, Math.max(0, stops.findIndex((_, j) => j === n - 2 || s < stops[j + 1])));
    const g = gap[i];
    const t = Math.min(1, Math.max(0, (s - stops[i]) / g));
    const [a, b] = [ribs[i], ribs[i + 1]];
    const [h0, h1, h2, h3] = [2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t, -2 * t ** 3 + 3 * t ** 2, t ** 3 - t ** 2];
    const [w, h, k, turn] = values.map(({ of, slope }) => (sharp ? of(a) + (of(b) - of(a)) * t : h0 * of(a) + h1 * g * slope[i] + h2 * of(b) + h3 * g * slope[i + 1]));
    if (sharp) return { at: plus(a.at, scaled(minus(b.at, a.at), t)), T: unit(t < 1e-6 ? speed[i] : t > 1 - 1e-6 ? speed[i + 1] : way[i]), w, h, k, turn };
    const spot = plus(plus(scaled(a.at, h0), scaled(speed[i], h1 * g)), plus(scaled(b.at, h2), scaled(speed[i + 1], h3 * g)));
    const [d0, d1, d2, d3] = [6 * t * t - 6 * t, 3 * t * t - 4 * t + 1, -6 * t * t + 6 * t, 3 * t * t - 2 * t];
    return { at: spot, T: unit(plus(plus(scaled(a.at, d0 / g), scaled(speed[i], d1)), plus(scaled(b.at, d2 / g), scaled(speed[i + 1], d3)))), w, h, k, turn };
  } };
}

// Carried along the line without twisting: across first, then up or away.
function framed(list: Omit<Frame, 'U' | 'V'>[]): Frame[] {
  const first = list[0].T;
  const k = [0, 1, 2].reduce((best, i) => (Math.abs(first[i]) > Math.abs(first[best]) ? i : best), 0);
  const start: Vec = k === 0 ? [0, 0, 1] : [1, 0, 0];
  let U = unit(minus(start, scaled(first, dot(start, first))));
  let V: Vec = k === 1 ? [0, 0, 1] : [0, 1, 0];
  V = unit(minus(minus(V, scaled(first, dot(V, first))), scaled(U, dot(V, U))));
  return list.map((one, i) => {
    if (i) { // the smallest swing that brings the last way round to this one
      const [a, b] = [list[i - 1].T, one.T];
      const axis = cross(a, b);
      const s = size(axis);
      if (s > 1e-9) { const w = scaled(axis, 1 / s); const c = dot(a, b); const swing = (p: Vec) => plus(plus(scaled(p, c), scaled(cross(w, p), s)), scaled(w, dot(w, p) * (1 - c))); [U, V] = [swing(U), swing(V)]; }
    }
    const [c, s] = [Math.cos((one.turn * Math.PI) / 180), Math.sin((one.turn * Math.PI) / 180)];
    return { ...one, U: plus(scaled(U, c), scaled(V, s)), V: plus(scaled(V, c), scaled(U, -s)) };
  });
}

// Round, square, or anywhere between, always with the same number of corners.
export function sectionLoop(w: number, h: number, k: number): Loop {
  const power = k >= 0.995 ? Infinity : 2 / (1 - k) ** 1.4;
  return Array.from({ length: ringSteps }, (_, i) => {
    const a = (i * 2 * Math.PI) / ringSteps;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const far = power === Infinity ? Math.max(Math.abs(c), Math.abs(s)) : (Math.abs(c) ** power + Math.abs(s) ** power) ** (1 / power);
    return [(c / far) * (w / 2), (s / far) * (h / 2)];
  });
}
const ringAt = ({ at, U, V, w, h, k }: Frame): Vec[] => sectionLoop(w, h, k).map(([x, y]) => plus(at, plus(scaled(U, x), scaled(V, y))));

export type Shape = { made: Made; plain: Made; frames: Frame[]; folds: string[]; steep: string[]; hollow: boolean; from: number }; // plain: before anything was pulled. steep: pulls the skin cannot follow. frames: one for each section. folds: the sections where it is too wide for how tightly it bends
// Every step along it that is drawn, with its ends rounded over.
function framesAlong(ribs: Rib[], p: Params) {
  const line = lineOf(ribs, Boolean(p.sharp));
  const { long, stops } = line;
  const n = ribs.length;
  // Hollow all the way or not at all, so there is never a place where the inside runs out.
  const hollow = p.t > 0 && ribs.every((rib) => Math.min(rib.w, rib.h) > 2 * p.t + 1);
  const ends = [ribs[0], ribs[n - 1]].map((rib) => (hollow ? 0 : Math.max(0, Math.min(rib.r ?? 0, rib.w / 2 - 0.2, rib.h / 2 - 0.2, long / 2 - 0.5))));
  const spots = new Set<number>(stops);
  const steps = new Set<number>(); // only there to keep it smooth
  const each = Math.max(4, Math.min(14, Math.floor(72 / (n - 1))));
  if (!p.sharp || ribs.some((rib) => rib.turn)) stops.slice(1).forEach((stop, i) => { for (let j = 1; j < each; j += 1) { const at = stops[i] + ((stop - stops[i]) * j) / each; spots.add(at); steps.add(at); } });
  ends.forEach((r, end) => { if (r > 0.2) for (let j = 1; j <= 7; j += 1) { const d = r * (1 - Math.cos((j * Math.PI) / 14)); spots.add(end ? long - d : d); } });
  if (hollow && p.base) spots.add(Math.min(p.t, long / 2));
  // Two steps almost in one place would leave slivers between them.
  const kept = [...spots].filter((s) => !steps.has(s) || ![...spots].some((other) => !steps.has(other) && Math.abs(other - s) < Math.min(1, long / 60)));
  const list = kept.sort((a, b) => a - b).filter((s, i, all) => !i || s - all[i - 1] > 1e-3 || stops.includes(s));
  const all = framed(list.map(line.at)).map((frame, i): Frame => {
    const inset = ends.reduce((sum, r, end) => { const d = end ? long - list[i] : list[i]; return d < r ? sum + r - Math.sqrt(Math.max(0, r * r - (r - d) ** 2)) : sum; }, 0);
    return { ...frame, w: Math.max(0.2, frame.w - 2 * inset), h: Math.max(0.2, frame.h - 2 * inset) };
  });
  return { all, list, long, stops, hollow };
}
// The last few are kept, since the drawing, the checks and the dots on it all ask for the same one.
const lately = new Map<string, Shape>();
export function freeShape(ribs: Rib[], p: Params, pulls: Pull[] = []): Shape {
  const name = JSON.stringify([ribs, p.t, p.base, p.sharp, pulls]);
  const found = lately.get(name);
  if (found) return found;
  const shape = shapeOf(ribs, p, pulls);
  if (lately.size > 24) lately.delete(lately.keys().next().value!);
  lately.set(name, shape);
  return shape;
}
function shapeOf(ribs: Rib[], p: Params, pulls: Pull[]): Shape {
  const { all, list, long, stops, hollow } = framesAlong(ribs, p);
  const outer = all.map(ringAt);
  const folds = new Set<string>();
  outer.slice(1).forEach((ring, i) => { const step = minus(all[i + 1].at, all[i].at); if (ring.some((q, j) => dot(minus(q, outer[i][j]), all[i].T) < -0.02 * size(step))) folds.add(ribs[stops.reduce((best, stop, k) => (Math.abs(stop - list[i]) < Math.abs(stops[best] - list[i]) ? k : best), 0)].id); });
  const from = hollow && p.base ? list.findIndex((s) => s >= Math.min(p.t, long / 2) - 1e-6) : 0;
  const inner = hollow ? all.slice(from).map((frame) => ringAt({ ...frame, w: frame.w - 2 * p.t, h: frame.h - 2 * p.t })) : null;
  const plain = closed(outer, inner, from > 0);
  const hollowFrom = inner ? outer.length * ringSteps : Infinity;
  const { made, bad } = pulledSkin(plain, hollowFrom, p.t, pulls.map((pull) => ({ pull, places: copiesOf(pull).map((at) => placeIn(all, list, long, pull.on, at)) })));
  return { made, plain, frames: stops.map((stop) => all[list.indexOf(stop)]), folds: [...folds], steep: bad, hollow, from: hollowFrom };
}

// ---- places on the skin
const spoke = ({ w, h, k }: Pick<Frame, 'w' | 'h' | 'k'>, deg: number): [number, number] => { const a = (((deg % 360) + 360) % 360) / (360 / ringSteps); const i = Math.floor(a) % ringSteps; const ring = sectionLoop(w, h, k); const [p, q] = [ring[i], ring[(i + 1) % ringSteps]]; const t = a - Math.floor(a); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
const inFrame = ({ at, U, V }: Frame, [x, y]: [number, number]): Vec => plus(at, plus(scaled(U, x), scaled(V, y)));
function placeIn(all: Frame[], list: number[], long: number, on: Pull['on'], [a, b]: [number, number]): Place {
  if (on !== 'side') {
    const end = on === 'end' ? all[all.length - 1] : all[0];
    // What is asked for past the edge of a round end is brought back onto it.
    const [ex, ey] = spoke(end, (Math.atan2(b, a) * 180) / Math.PI);
    const far = Math.hypot(a * end.w, b * end.h) / 2;
    const most = Math.hypot(ex, ey);
    const k = far > most ? most / far : 1;
    return { at: inFrame(end, [(a * k * end.w) / 2, (b * k * end.h) / 2]), out: scaled(end.T, on === 'end' ? 1 : -1) };
  }
  const s = Math.min(1, Math.max(0, a)) * long;
  const i = Math.min(list.length - 2, Math.max(0, list.findIndex((_, j) => j === list.length - 2 || s < list[j + 1])));
  const t = Math.min(1, Math.max(0, (s - list[i]) / (list[i + 1] - list[i] || 1)));
  const on_ = (deg: number, k: 0 | 1) => inFrame(all[i + k], spoke(all[i + k], deg));
  const mix = (deg: number) => { const [p, q] = [on_(deg, 0), on_(deg, 1)]; return plus(p, scaled(minus(q, p), t)); };
  const out = unit(cross(minus(mix(b + 4), mix(b - 4)), minus(on_(b, 1), on_(b, 0))));
  const at = mix(b);
  const mid = plus(all[i].at, scaled(minus(all[i + 1].at, all[i].at), t));
  return { at, out: dot(out, minus(at, mid)) < 0 ? scaled(out, -1) : out };
}
// Where a pull stands on the piece before anything is pulled.
export function placesOf(ribs: Rib[], p: Params, pull: Pull): Place[] { const { all, list, long } = framesAlong(ribs, p); return copiesOf(pull).map((at) => placeIn(all, list, long, pull.on, at)); }
// The nearest part of the skin to a point.
export function spotNear(ribs: Rib[], p: Params, point: Vec): Pick<Pull, 'on' | 'at'> {
  const { all, list, long } = framesAlong(ribs, p);
  let best: Pick<Pull, 'on' | 'at'> = { on: 'side', at: [0.5, 0] };
  let far = Infinity;
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  all.forEach((frame, i) => {
    const d = minus(point, frame.at);
    const deg = (Math.atan2(dot(d, frame.V) / frame.h, dot(d, frame.U) / frame.w) * 180) / Math.PI;
    for (const by of [-6, -3, 0, 3, 6]) { const gap = size(minus(point, inFrame(frame, spoke(frame, deg + by)))); if (gap < far - 1e-6) { far = gap; best = { on: 'side', at: [r3(list[i] / long), Math.round(deg + by)] }; } }
  });
  for (let step = 0.5 / (list.length - 1); best.on === 'side' && step > 2e-4; step /= 2) for (const by of [-step, step]) {
    const at: [number, number] = [Math.min(1, Math.max(0, best.at[0] + by)), best.at[1]];
    const gap = size(minus(point, placeIn(all, list, long, 'side', at).at));
    if (gap < far) { far = gap; best = { on: 'side', at: [r3(at[0]), at[1]] }; }
  }
  if (!(p.t > 0)) for (const on of ['start', 'end'] as const) {
    const end = on === 'end' ? all[all.length - 1] : all[0];
    const d = minus(point, end.at);
    const [x, y] = [dot(d, end.U), dot(d, end.V)];
    const [ex, ey] = spoke(end, (Math.atan2(y / end.h, x / end.w) * 180) / Math.PI);
    const inside = Math.hypot(x, y) <= Math.hypot(ex, ey) * 1.001;
    const gap = Math.abs(dot(d, end.T));
    if (inside && gap < far + 1e-6) { far = gap; best = { on, at: [r3((2 * x) / end.w), r3((2 * y) / end.h)] }; }
  }
  return best;
}
// The skin: walls, ends, and the hollow inside with a floor to it or open at both ends.
function closed(outer: Vec[][], inner: Vec[][] | null, floor: boolean): Made {
  const points: number[] = [];
  const faces: number[][] = [];
  const put = (rings: Vec[][]) => { const at = points.length / 3; for (const ring of rings) for (const q of ring) points.push(...q.map((x) => Math.round(x * 1e6) / 1e6)); return at; };
  const n = ringSteps;
  const wall = (from: number, count: number, out: boolean) => { for (let i = 0; i < count - 1; i += 1) for (let j = 0; j < n; j += 1) { const [a, b, c, d] = [from + i * n + j, from + i * n + ((j + 1) % n), from + (i + 1) * n + ((j + 1) % n), from + (i + 1) * n + j]; faces.push(...(out ? [[a, b, c], [a, c, d]] : [[a, c, b], [a, d, c]])); } };
  const cap = (from: number, ring: Vec[], up: boolean) => { const mid = put([[scaled(ring.reduce((sum, q) => plus(sum, q), [0, 0, 0] as Vec), 1 / n)]]); for (let j = 0; j < n; j += 1) faces.push(up ? [mid, from + j, from + ((j + 1) % n)] : [mid, from + ((j + 1) % n), from + j]); };
  const band = (a: number, b: number, up: boolean) => { for (let j = 0; j < n; j += 1) { const q = (j + 1) % n; faces.push(...(up ? [[a + j, a + q, b + q], [a + j, b + q, b + j]] : [[a + j, b + q, a + q], [a + j, b + j, b + q]])); } };
  const one = put(outer);
  const last = one + (outer.length - 1) * n;
  wall(one, outer.length, true);
  if (!inner) { cap(one, outer[0], false); cap(last, outer[outer.length - 1], true); } else {
    const two = put(inner);
    wall(two, inner.length, false);
    band(last, two + (inner.length - 1) * n, true);
    if (floor) { cap(one, outer[0], false); cap(two, inner[0], true); } else band(one, two, false);
  }
  const made = { points, faces };
  return volumeOf(made) < 0 ? { points, faces: faces.map((face) => [...face].reverse()) } : made;
}

// ---- in layers
export type Layer = { at: number; loops: Loop[] }; // at: how far up its underside is. loops: its edge, then any openings in it
export type Stack = { way: 0 | 1 | 2; across: [0 | 1 | 2, 0 | 1 | 2]; t: number; layers: Layer[]; rods: [number, number][]; loose: number }; // rods: where rods run through every layer. loose: how many pieces rest on nothing
const planes: [0 | 1 | 2, 0 | 1 | 2][] = [[2, 1], [0, 2], [0, 1]];

// Where a flat plane goes through a closed skin.
function sliced({ points }: Made, faces: number[][], way: 0 | 1 | 2, level: number): Loop[] {
  const [a, b] = planes[way];
  const next = new Map<string, string>();
  const spot = new Map<string, [number, number]>();
  const over = (i: number) => points[i * 3 + way] > level;
  const cut = (i: number, j: number) => { const [p, q] = i < j ? [i, j] : [j, i]; const key = `${p},${q}`; if (!spot.has(key)) { const [m, n] = [points[p * 3 + way], points[q * 3 + way]]; const k = (level - m) / (n - m); spot.set(key, [points[p * 3 + a] + (points[q * 3 + a] - points[p * 3 + a]) * k, points[p * 3 + b] + (points[q * 3 + b] - points[p * 3 + b]) * k]); } return key; };
  for (const [i, j, k] of faces) {
    const sides = [[i, j], [j, k], [k, i]].filter(([p, q]) => over(p) !== over(q));
    if (sides.length !== 2) continue;
    const [down, up] = over(sides[0][0]) ? [sides[0], sides[1]] : [sides[1], sides[0]];
    next.set(cut(down[0], down[1]), cut(up[0], up[1]));
  }
  const out: Loop[] = [];
  while (next.size) {
    const [start] = next.keys();
    const loop: Loop = [];
    for (let key: string | undefined = start; key !== undefined && next.has(key);) { loop.push(spot.get(key)!); const to: string = next.get(key)!; next.delete(key); key = to; }
    const lean = thinned(loop);
    if (lean.length > 2 && Math.abs(areaOf(lean)) > 4) out.push(lean);
  }
  return out;
}
// Leaves out points that make no difference to a cutter.
function thinned(loop: Loop, off = 0.04): Loop {
  const keep = (from: number, to: number): number[] => {
    const [a, b] = [loop[from], loop[to % loop.length]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let [far, at] = [off, -1];
    for (let i = from + 1; i < to; i += 1) { const p = loop[i]; const d = long < 1e-6 ? Math.hypot(p[0] - a[0], p[1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / long; if (d > far) [far, at] = [d, i]; }
    return at < 0 ? [from] : [...keep(from, at), ...keep(at, to)];
  };
  const half = Math.floor(loop.length / 2);
  return loop.length < 4 ? loop : [...keep(0, half), ...keep(half, loop.length)].map((i) => loop[i]);
}
const inside = (loops: Loop[], [x, y]: [number, number]) => loops.reduce((odd, loop) => { for (let i = 0, j = loop.length - 1; i < loop.length; j = i, i += 1) { const [[ax, ay], [bx, by]] = [loop[i], loop[j]]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd; } return odd; }, false);
const edgeFrom = (loops: Loop[], [x, y]: [number, number]) => { let least = Infinity; for (const loop of loops) loop.forEach((a, i) => { const b = loop[(i + 1) % loop.length]; const [dx, dy] = [b[0] - a[0], b[1] - a[1]]; const k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); least = Math.min(least, Math.hypot(x - a[0] - dx * k, y - a[1] - dy * k)); }); return least; };

export const mostLayers = 80;
export function stacked(made: Made, t: number, way: 0 | 1 | 2, rod: number): Stack {
  const along = made.points.filter((_, i) => i % 3 === way);
  const [lo, hi] = [Math.min(...along), Math.max(...along)];
  const count = Math.min(mostLayers, Math.max(1, Math.round((hi - lo) / t)));
  const from = (lo + hi) / 2 - (count * t) / 2;
  const cuts = Array.from({ length: count }, (_, i) => Math.min(hi - 1e-3, Math.max(lo + 1e-3, from + (i + 0.5) * t)) + 1.7e-5);
  // Each triangle is only looked at by the layers it goes through.
  const through = cuts.map((): number[][] => []);
  for (const face of made.faces) {
    const [a, b, c] = face.map((k) => made.points[k * 3 + way]);
    const [least, most] = [Math.min(a, b, c), Math.max(a, b, c)];
    for (let i = Math.max(0, Math.floor((least - from) / t - 0.5) - 1); i < count && cuts[i] <= most; i += 1) if (cuts[i] >= least) through[i].push(face);
  }
  const levels = cuts.map((level, i): Layer[] => {
    const loops = sliced(made, through[i], way, level);
    const parts = loops.length > 1 ? combine('xor', [loops[0]], ...loops.slice(1).map((loop): [Loop] => [loop])).map((polygon) => polygon.map((loop) => (loop as Loop).slice(0, -1))) : loops.map((loop) => [loop]);
    return parts.map((part) => ({ at: from + i * t, loops: part.map((loop, k) => (areaOf(loop) > 0 === !k ? loop : [...loop].reverse())) }));
  });
  const touch = (one: Layer, other: Layer) => one.loops[0].some((p) => inside(other.loops, p)) || other.loops[0].some((p) => inside(one.loops, p)) || combine('intersection', one.loops, other.loops).length > 0;
  let loose = 0;
  levels.forEach((level, i) => { if (levels.length > 1) for (const one of level) if (![...(levels[i - 1] ?? []), ...(levels[i + 1] ?? [])].some((other) => touch(one, other))) loose += 1; });
  return { way, across: planes[way], t, layers: levels.flat(), rods: rod > 0 && count > 1 ? rodsIn(levels, rod) : [], loose };
}
// Two places, well apart, that are inside every layer.
function rodsIn(levels: Layer[][], rod: number): [number, number][] {
  if (levels.some((level) => level.length !== 1)) return [];
  const all = levels.map(([one]) => one.loops);
  const flat = all.flatMap((loops) => loops[0]);
  const [x0, x1, y0, y1] = [Math.min(...flat.map((p) => p[0])), Math.max(...flat.map((p) => p[0])), Math.min(...flat.map((p) => p[1])), Math.max(...flat.map((p) => p[1]))];
  const need = rod / 2 + Math.max(4, rod * 0.6);
  const good: [number, number][] = [];
  for (let i = 0; i <= 28; i += 1) for (let j = 0; j <= 28; j += 1) { const p: [number, number] = [r1(x0 + ((x1 - x0) * i) / 28), r1(y0 + ((y1 - y0) * j) / 28)]; if (all.every((loops) => inside(loops, p)) && all.every((loops) => edgeFrom(loops, p) >= need)) good.push(p); }
  if (!good.length) return [];
  let best: [number, number][] = [];
  let far = rod * 3;
  for (const p of good) for (const q of good) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]) - (Math.abs(p[0] + q[0] - x0 - x1) + Math.abs(p[1] + q[1] - y0 - y1)) * 0.3; if (d > far) { far = d; best = [p, q]; } }
  if (best.length) return best;
  const mid: [number, number] = [(x0 + x1) / 2, (y0 + y1) / 2];
  return [good.reduce((a, p) => (Math.hypot(p[0] - mid[0], p[1] - mid[1]) < Math.hypot(a[0] - mid[0], a[1] - mid[1]) ? p : a))];
}
// The way of stacking that gives the fewest pieces, none of them loose.
export function bestWay(ribs: Rib[], p: Params, t: number, pulls: Pull[] = []): 0 | 1 | 2 {
  const { made } = freeShape(ribs, { ...p, layer: 0 }, pulls);
  const score = ([1, 2, 0] as const).map((way) => { const one = stacked(made, t, way, 0); return { way, n: one.layers.length + one.loose * 100 }; });
  return score.reduce((best, one) => (one.n < best.n * 0.6 ? one : best)).way;
}

// ---- changing it
const freshId = (ribs: Rib[]) => { let n = ribs.length + 1; while (ribs.some((one) => one.id === `s${n}`)) n += 1; return `s${n}`; };
// One more section halfway to the next, shaped as the piece already is there.
export function withRib(ribs: Rib[], id: string, sharp = false): { ribs: Rib[]; id: string } {
  const i = Math.max(0, Math.min(ribs.length - 2, ribs.findIndex((one) => one.id === id)));
  const { stops, at } = lineOf(ribs, sharp);
  const one = at((stops[i] + stops[i + 1]) / 2);
  const fresh = freshId(ribs);
  return { ribs: [...ribs.slice(0, i + 1), { id: fresh, at: one.at.map(r1) as Vec, w: r1(one.w), h: r1(one.h), k: Math.round(one.k * 100) / 100, ...(Math.abs(one.turn) > 0.05 ? { turn: r1(one.turn) } : {}) }, ...ribs.slice(i + 1)], id: fresh };
}
// The whole of it brought to a new size, as if it were stretched.
export const stretched = (ribs: Rib[], by: Vec, frames: Frame[]): Rib[] => ribs.map((rib, i) => { const along = (way: Vec) => Math.hypot(...way.map((n, k) => n * by[k])); return { ...rib, at: rib.at.map((n, k) => r1(n * by[k])) as Vec, w: Math.max(1, r1(rib.w * along(frames[i].U))), h: Math.max(1, r1(rib.h * along(frames[i].V))) }; });

// ---- somewhere to start
export type FreeStart = 'handle' | 'knob' | 'leg' | 'planter' | 'stool' | 'duct' | 'plain';
export const freeStarts: Record<FreeStart, { name: string; make: (sizes?: { across?: number; long?: number }) => { ribs: Rib[]; p: Params; m?: 'hardwood' | 'plywood' | 'aluminium' | 'steel' } }> = {
  plain: { name: 'Freeform', make: ({ across = 80, long = 200 } = {}) => ({ ribs: made([[0, 0, 0, across, across, 0.3], [0, 0.5, 0, across * 0.7, across * 0.7, 0.3], [0, 1, 0, across, across, 0.3]], long), p: {}, m: 'hardwood' }) },
  handle: { name: 'Pull handle', make: ({ long = 200 } = {}) => ({ ribs: [[0, 0, 0, 22, 22], [0, 0.05, -32, 20, 24], [0, 0.5, -46, 18, 28], [0, 0.95, -32, 20, 24], [0, 1, 0, 22, 22]].map(([, y, z, w, h], i) => ({ id: `s${i + 1}`, at: [0, r1(y * long), z], w, h, k: 0.25 })), p: {}, m: 'aluminium' }) },
  knob: { name: 'Knob', make: ({ across = 40, long = 34 } = {}) => ({ ribs: made([[0, 0, 0, across * 0.6, across * 0.6, 0], [0, 0.36, 0, across * 0.46, across * 0.46, 0], [0, 0.78, 0, across, across, 0], [0, 1, 0, across * 0.94, across * 0.94, 0]], long).map((rib, i) => (i < 3 ? rib : { ...rib, r: r1(across * 0.18) })), p: {}, m: 'aluminium' }) },
  leg: { name: 'Furniture leg', make: ({ across = 60, long = 420 } = {}) => ({ ribs: made([[0, 0, 0, across * 0.5, across * 0.5, 0], [across * 0.1, 0.45, 0, across * 0.62, across * 0.62, 0], [0, 0.86, 0, across, across, 0.2], [0, 1, 0, across, across, 1]], long).map((rib, i) => (i ? rib : { ...rib, r: 6 })), p: {}, m: 'hardwood' }) },
  planter: { name: 'Planter', make: ({ across = 280, long = 306 } = {}) => ({ ribs: made([[0, 0, 0, across * 0.62, across * 0.62, 0.1], [0, 0.45, 0, across, across, 0.1], [0, 1, 0, across * 0.8, across * 0.8, 0.1]], long), p: { t: 24, base: 1, layer: 18, way: 1, rod: 0 }, m: 'plywood' }) },
  stool: { name: 'Stool', make: ({ across = 340, long = 450 } = {}) => ({ ribs: made([[0, 0, 0, across * 0.85, across * 0.85, 0.2], [0, 0.5, 0, across * 0.45, across * 0.45, 0.1], [0, 1, 0, across, across, 0.2]], long), p: { layer: 18, way: 1, rod: 12 }, m: 'plywood' }) },
  duct: { name: 'Duct', make: ({ across = 200, long = 400 } = {}) => ({ ribs: made([[0, 0, 0, across * 1.5, across, 1], [0, 0.3, 0, across * 1.35, across, 0.8], [across * 0.6, 1, 0, across, across, 0]], long), p: { t: 1.5 }, m: 'steel' }) },
};
function made(list: number[][], long: number): Rib[] { return list.map(([x, y, z, w, h, k], i) => ({ id: `s${i + 1}`, at: [r1(x), r1(y * long), r1(z)], w: r1(w), h: r1(h), k })); }
