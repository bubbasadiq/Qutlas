// Shapes that are not simply cut and stood up: bent pipe, rolled and folded sheet, tapers, turned parts and the small things that are bought in.
// Each is worked out here as a closed skin, or as an outline pushed along a line where that is enough, which keeps its true curves.
import earcut from 'earcut';
import type { Loop } from './shapes.ts';
import { cross, dot, minus, plus, scaled, size, type Vec } from './vec.ts';

export type Made = { points: number[]; faces: number[][]; rings?: [number, number]; id?: string; light?: { points: number[]; faces: number[][] } }; // id: says which shape this is and how it stands, so a big one is not read through to tell. light: the same with fewer sides // rings: how many corners each ring along it has, and how many rings, when it is one shape carried along a line // a closed skin: corners, and each side as the numbers of its corners, anticlockwise from outside
export type FormName = 'free' | 'block' | 'path' | 'ring' | 'spiral' | 'roll' | 'flex' | 'fold' | 'tray' | 'blend' | 'spin' | 'bolt' | 'hinge' | 'castor' | 'foot' | 'handle' | 'lock' | 'file';
export const formNames: Record<FormName, string> = { free: 'Freeform', block: 'Block', path: 'Bent bar', ring: 'Ring', spiral: 'Spiral', roll: 'Rolled sheet', flex: 'Curved board', fold: 'Folded sheet', tray: 'Tray', blend: 'Taper', spin: 'Turned part', bolt: 'Bolt', hinge: 'Hinge', castor: 'Wheel', foot: 'Foot', handle: 'Handle', lock: 'Lock', file: 'Your part' };
export const bought: FormName[] = ['bolt', 'hinge', 'castor', 'foot', 'handle', 'lock'];
export type Params = Record<string, number>;
export const formStart: Record<FormName, Params> = {
  block: { w: 100, h: 40, deep: 60, r: 0, round: 0 },
  free: { t: 0, base: 0, sharp: 0, layer: 0, way: 1, rod: 0 }, // t: how thick its wall is, 0 for solid. base: closed at the first end. layer: how thick the sheet is that it is stacked from, 0 for one piece. way: which way up they stack
  path: { r: 100 }, ring: { d: 600, deg: 360 }, spiral: { d: 200, rise: 100, turns: 3 }, roll: { d: 100, deg: 360, long: 300, t: 2 }, flex: { d: 200, deg: 90, long: 300, a: 100, b: 100, t: 6 }, // a, b: the flat before the curve and after it
  fold: { long: 600, t: 2 }, tray: { w: 300, deep: 200, front: 60, back: 60, left: 60, right: 60, lip: 0, t: 1.5 }, blend: { w: 200, h: 200, w2: 100, h2: 100, long: 200, t: 2, a: 1, b: 0 },
  spin: { deg: 360, w: 100, h: 200 }, bolt: { d: 10, long: 40 }, hinge: { h: 75, w: 50 }, castor: { d: 75 }, foot: { d: 40, h: 30 }, handle: { long: 150, out: 40, d: 12 }, lock: { w: 60, h: 90 },
  file: { w: 100, h: 100, deep: 100, flip: 0 }, // flip: turned over in a mirror, left for right
};

const clean = (n: number) => Math.round(n * 1e6) / 1e6;
type Rings = Vec[][];
// Rings of the same number of corners joined into one skin. inner: the same again for the hollow inside.
export function skin(outer: Rings, inner: Rings | null, closed: boolean, fan = false): Made { return { ...welded(skinned(outer, inner, closed, fan)), rings: [outer[0].length, outer.length] }; }
function skinned(outer: Rings, inner: Rings | null, closed: boolean, fan: boolean): Made {
  const points: number[] = [];
  const faces: number[][] = [];
  const put = (rings: Rings) => { const from = points.length / 3; for (const ring of rings) for (const p of ring) points.push(...p.map(clean)); return from; };
  const n = outer[0].length;
  const m = outer.length;
  const wall = (from: number, across: number, count: number, out: boolean) => {
    for (let i = 0; i < (closed ? count : count - 1); i += 1) for (let j = 0; j < across; j += 1) {
      const [a, b] = [from + i * across + j, from + i * across + ((j + 1) % across)];
      const [c, d] = [from + ((i + 1) % count) * across + ((j + 1) % across), from + ((i + 1) % count) * across + j];
      const sides = [[a, b, c], [a, c, d]];
      faces.push(...(out ? sides : sides.map((side) => [...side].reverse())));
    }
  };
  const one = put(outer);
  wall(one, n, m, true);
  const two = inner ? put(inner) : 0;
  const k = inner ? inner[0].length : 0;
  if (inner) wall(two, k, m, false);
  // The two ends. Going round the same way as the ring at the far end, and the other way at the near one, so every edge is shared once each way.
  if (!closed) for (const end of [0, m - 1]) {
    const put3 = (list: number[]) => { for (let i = 0; i < list.length; i += 3) faces.push(end ? [list[i], list[i + 1], list[i + 2]] : [list[i], list[i + 2], list[i + 1]]); };
    const [o, h] = [one + end * n, two + end * k];
    if (inner && k === n) { for (let j = 0; j < n; j += 1) { const q = (j + 1) % n; put3([o + j, o + q, h + q, o + j, h + q, h + j]); } continue; }
    if (fan) { const mid = points.length / 3; const sum = outer[end].reduce((all, p) => plus(all, p), [0, 0, 0] as Vec); points.push(...scaled(sum, 1 / n).map(clean)); for (let j = 0; j < n; j += 1) put3([mid, o + j, o + ((j + 1) % n)]); continue; }
    const ring = inner ? [...outer[end], ...inner[end]] : outer[end];
    const [U, V] = flatWay(outer[end]);
    const cut = earcut(ring.flatMap((p) => { const d = minus(p, ring[0]); return [dot(d, U), dot(d, V)]; }), inner ? [n] : undefined);
    // earcut goes round the same way for every piece, so one look at the whole tells which way that is.
    let turn = 0;
    for (let i = 0; i < cut.length; i += 3) { const [x, y, z] = [ring[cut[i]], ring[cut[i + 1]], ring[cut[i + 2]]]; turn += dot(cross(minus(y, x), minus(z, x)), cross(U, V)); }
    const ids = cut.map((i) => (i < n ? o + i : h + i - n));
    if (turn < 0) for (let i = 0; i < ids.length; i += 3) [ids[i + 1], ids[i + 2]] = [ids[i + 2], ids[i + 1]];
    put3(ids);
  }
  return outward({ points, faces });
}
// Corners in the same place made one, and any side that shrinks to a line left out.
function welded({ points, faces }: Made): Made {
  const first = new Map<string, number>();
  const same = Array.from({ length: points.length / 3 }, (_, i) => { const key = `${points[i * 3]},${points[i * 3 + 1]},${points[i * 3 + 2]}`; const found = first.get(key); if (found === undefined) first.set(key, i); return found ?? i; });
  return { points, faces: faces.map((face) => face.map((i) => same[i])).filter(([a, b, c]) => a !== b && b !== c && c !== a) };
}
const cornerAt = (points: number[], i: number): Vec => [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]];
function flatWay(ring: Vec[]): [Vec, Vec] {
  let N: Vec = [0, 0, 0];
  ring.forEach((p, i) => { N = plus(N, cross(minus(p, ring[0]), minus(ring[(i + 1) % ring.length], ring[0]))); });
  N = scaled(N, 1 / (size(N) || 1));
  const U0 = Math.abs(N[0]) < 0.9 ? cross(N, [1, 0, 0]) : cross(N, [0, 1, 0]);
  const U = scaled(U0, 1 / size(U0));
  return [U, cross(N, U)];
}
export const volumeOf = ({ points, faces }: Made) => faces.reduce((sum, face) => sum + face.slice(2).reduce((part, _, i) => { const [a, b, c] = [face[0], face[i + 1], face[i + 2]].map((k) => cornerAt(points, k)); return part + dot(a, cross(b, c)); }, 0), 0) / 6;
export const skinOf = ({ points, faces }: Made) => faces.reduce((sum, face) => { const [a, b, c] = face.map((k) => cornerAt(points, k)); return sum + size(cross(minus(b, a), minus(c, a))) / 2; }, 0);
const outward = (made: Made): Made => (volumeOf(made) < 0 ? { ...made, faces: made.faces.map((face) => [...face].reverse()) } : made);

// A profile carried along a line that lies in the x-y plane, bending round each corner by a radius.
export function along(points: [number, number][], r: number, loops: Loop[], ringed = false): { made: Made; length: number; bends: { angle: number; r: number }[] } {
  const spots: { p: [number, number]; a: number }[] = []; // where the middle is, and which way it runs
  const bends: { angle: number; r: number }[] = [];
  let length = 0;
  const n = points.length;
  const way = (a: [number, number], b: [number, number]) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  let from = points[0];
  spots.push({ p: from, a: way(points[0], points[1]) });
  for (let i = 1; i < n - 1; i += 1) {
    const [p, q, s] = [points[i - 1], points[i], points[i + 1]];
    const [a, b] = [way(p, q), way(q, s)];
    const turn = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    if (Math.abs(turn) < 0.002) continue;
    const room = Math.min(Math.hypot(q[0] - p[0], q[1] - p[1]) * (i === 1 ? 1 : 0.5), Math.hypot(s[0] - q[0], s[1] - q[1]) * (i === n - 2 ? 1 : 0.5)) - 0.5;
    const R = Math.max(1, Math.min(r, room / Math.tan(Math.abs(turn) / 2)));
    const back = R * Math.tan(Math.abs(turn) / 2);
    const start: [number, number] = [q[0] - Math.cos(a) * back, q[1] - Math.sin(a) * back];
    const centre = [start[0] - Math.sin(a) * R * Math.sign(turn), start[1] + Math.cos(a) * R * Math.sign(turn)];
    length += Math.hypot(start[0] - from[0], start[1] - from[1]) + R * Math.abs(turn);
    bends.push({ angle: Math.abs((turn * 180) / Math.PI), r: R });
    const steps = Math.max(3, Math.ceil(Math.abs(turn) / 0.13), Math.min(60, Math.ceil(Math.abs(turn) / (2 * Math.acos(1 - Math.min(0.5, 0.4 / R)))))); // finer on a big sweep, so it stays within half a millimetre
    for (let k = 0; k <= steps; k += 1) { const at = a + (turn * k) / steps; spots.push({ p: [centre[0] + Math.sin(at) * R * Math.sign(turn), centre[1] - Math.cos(at) * R * Math.sign(turn)], a: at }); }
    from = spots[spots.length - 1].p;
  }
  const end = points[n - 1];
  length += Math.hypot(end[0] - from[0], end[1] - from[1]);
  if (!ringed) spots.push({ p: end, a: way(points[n - 2], end) });
  const list = spots.filter((spot, i) => i === 0 || Math.hypot(spot.p[0] - spots[i - 1].p[0], spot.p[1] - spots[i - 1].p[1]) > 0.01);
  const rings = (loop: Loop): Rings => list.map(({ p, a }) => loop.map(([deep, up]): Vec => [p[0] - Math.sin(a) * up, p[1] + Math.cos(a) * up, deep]));
  return { made: skin(rings(loops[0]), loops[1] ? rings(loops[1]) : null, false), length, bends };
}
// The same round a circle, or part of one, centred on nothing.
export function round(d: number, deg: number, loops: Loop[]): { made: Made; length: number } {
  const R = d / 2;
  const sweep = (Math.min(360, deg) * Math.PI) / 180;
  const full = deg >= 359.9;
  const steps = Math.max(6, Math.ceil(sweep / 0.1), Math.min(160, Math.ceil(sweep / (2 * Math.acos(1 - Math.min(0.5, 0.4 / R))))));
  const from = Math.PI / 2 - sweep / 2;
  const rings = (loop: Loop): Rings => Array.from({ length: full ? steps : steps + 1 }, (_, i) => { const a = from + (sweep * i) / steps; return loop.map(([deep, up]): Vec => [Math.cos(a) * (R + up), Math.sin(a) * (R + up), deep]); });
  return { made: skin(rings(loops[0]), loops[1] ? rings(loops[1]) : null, full), length: R * sweep };
}
// Wound upwards: d across its middle line, rising so much each time round.
export function wound({ d, rise, turns }: Params, loops: Loop[]): { made: Made; length: number } {
  const R = d / 2;
  const steps = Math.max(8, Math.ceil(turns * 40));
  const each = Math.hypot(2 * Math.PI * R, rise);
  const [flat, climb] = [(2 * Math.PI * R) / each, rise / each];
  const rings = (loop: Loop): Rings => Array.from({ length: steps + 1 }, (_, i) => { const a = (turns * 2 * Math.PI * i) / steps; const [c, s] = [Math.cos(a), Math.sin(a)]; return loop.map(([deep, up]): Vec => [c * (R + up) + s * climb * deep, (rise * turns * i) / steps + flat * deep, s * (R + up) - c * climb * deep]); });
  return { made: skin(rings(loops[0]), loops[1] ? rings(loops[1]) : null, false), length: each * turns };
}
// From one outline to another a distance on: tapers, cones, and square to round. a and b: 1 square, 0 round.
export function blend({ w, h, w2, h2, long, t, a, b }: Params): Made {
  // Square to round has four flat sides, with a rounded fan at each corner, the way sheet is really bent for it.
  const mixed = Boolean(a) !== Boolean(b);
  const turns = mixed ? [0, 1, 2, 3].flatMap((q) => Array.from({ length: 13 }, (_, k): [number, number] => [((q + k / 12) * Math.PI) / 2, q])) : a ? [0, 1, 2, 3].map((q): [number, number] => [0, q]) : Array.from({ length: 64 }, (_, i): [number, number] => [(i * Math.PI) / 32, 0]);
  const ring = (W: number, H: number, square: number, z: number) => turns.map(([angle, q]): Vec => { const [x, y] = square ? [[1, 1], [-1, 1], [-1, -1], [1, -1]][q] : [Math.cos(angle), Math.sin(angle)]; return [(Math.max(0.5, W) / 2) * x, (Math.max(0.5, H) / 2) * y, z]; });
  const outer = [ring(w, h, a, -long / 2), ring(w2, h2, b, long / 2)];
  const hollow = t > 0 && Math.min(w, h, w2, h2) > 2 * t + 1;
  return skin(outer, hollow ? [ring(w - 2 * t, h - 2 * t, a, -long / 2), ring(w2 - 2 * t, h2 - 2 * t, b, long / 2)] : null, false, true);
}
// The right half of an outline turned about the line up its middle. bore: the hole left through it.
export function spin(loop: Loop, deg: number, bore = 0): Made {
  const half: Loop = [];
  const mid = (Math.min(...loop.map((p) => p[0])) + Math.max(...loop.map((p) => p[0]))) / 2;
  const edge = mid + bore / 2;
  loop.forEach((p, i) => { // keep what is right of the middle, or of the bore
    const q = loop[(i + 1) % loop.length];
    if (p[0] >= edge - 1e-6) half.push([p[0] - mid, p[1]]);
    if (p[0] > edge !== q[0] > edge && Math.abs(q[0] - p[0]) > 1e-9) { const k = (edge - p[0]) / (q[0] - p[0]); half.push([bore / 2, p[1] + (q[1] - p[1]) * k]); }
  });
  const low = (Math.min(...half.map((p) => p[1])) + Math.max(...half.map((p) => p[1]))) / 2;
  // Points in the middle of a straight run would leave the flat ends of a part turn open.
  const profile = half.map(([x, y]): [number, number] => [deg >= 359.9 ? Math.max(0, x) : Math.max(0.02, x), y - low]).filter((q, i, all) => { const r = all[(i + 1) % all.length]; return Math.hypot(r[0] - q[0], r[1] - q[1]) > 1e-4; }).filter((q, i, all) => { const [p, r] = [all[(i + all.length - 1) % all.length], all[(i + 1) % all.length]]; return Math.abs((q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0])) > 1e-4; });
  const full = deg >= 359.9;
  const steps = Math.max(8, Math.ceil(((Math.min(360, deg) * Math.PI) / 180) / 0.13));
  return skin(Array.from({ length: full ? steps : steps + 1 }, (_, i) => { const a = ((Math.min(360, deg) * Math.PI) / 180) * (i / steps); return profile.map(([x, y]): Vec => [Math.cos(a) * x, y, Math.sin(a) * x]); }), null, full);
}

// A band of sheet rolled round: its cross section, inside diameter d.
export function rolled(d: number, deg: number, t: number): Loop[] {
  const [r, R] = [d / 2, d / 2 + t];
  const arc = (rad: number, from: number, sweep: number, n: number): Loop => Array.from({ length: n + 1 }, (_, i) => [rad * Math.cos(from + (sweep * i) / n), rad * Math.sin(from + (sweep * i) / n)]);
  if (deg >= 359.9) return [arc(R, 0, 2 * Math.PI, 96).slice(0, -1), arc(r, 0, 2 * Math.PI, 96).slice(0, -1)];
  const sweep = (deg * Math.PI) / 180;
  const n = Math.max(6, Math.ceil(sweep / 0.0655));
  const from = Math.PI / 2 - sweep / 2;
  return [[...arc(R, from, sweep, n), ...arc(r, from + sweep, -sweep, n)]];
}
const kept = 0.4; // where in the thickness a sheet neither stretches nor shrinks
export const flatRoll = (d: number, deg: number, t: number) => ((d / 2 + kept * t) * deg * Math.PI) / 180;

// One straight side of a folded sheet: where it starts in the flat, how long it is, and where its middle runs once folded.
export type Side = { at: number; run: number; from: [number, number]; way: [number, number] };
// Sheet folded along straight lines. runs: outside lengths. turns: how far each fold turns, in degrees, up or down.
export function folded(runs: number[], turns: number[], t: number, inside = t): { loop: Loop; flat: number; folds: { at: number; angle: number }[]; sides: Side[] } {
  const [left, right]: [Loop, Loop] = [[], []];
  let [x, y, a] = [0, 0, 0];
  let flat = 0;
  const folds: { at: number; angle: number }[] = [];
  const sides: Side[] = [];
  const spot = () => { left.push([x - Math.sin(a) * t, y + Math.cos(a) * t]); right.push([x, y]); };
  spot();
  runs.forEach((run, i) => {
    const setback = (turn: number | undefined) => (turn ? (inside + t) * Math.tan((Math.min(170, Math.abs(turn)) * Math.PI) / 360) : 0);
    const straight = Math.max(0.5, run - setback(turns[i - 1]) - setback(turns[i]));
    sides.push({ at: flat, run: straight, from: [x - (Math.sin(a) * t) / 2, y + (Math.cos(a) * t) / 2], way: [Math.cos(a), Math.sin(a)] });
    x += Math.cos(a) * straight; y += Math.sin(a) * straight;
    flat += straight;
    spot();
    const turn = i < runs.length - 1 ? ((turns[i] ?? 0) * Math.PI) / 180 : 0;
    if (!turn) return;
    // Turning up, the inside of the fold is on the left. Turning down, on the right.
    const up = turn > 0;
    const r = up ? inside + t : inside;
    const [cx, cy] = up ? [x - Math.sin(a) * r, y + Math.cos(a) * r] : [x + Math.sin(a) * r, y - Math.cos(a) * r];
    const steps = Math.max(6, Math.ceil(Math.abs(turn) / 0.13));
    const from = a;
    for (let k = 1; k <= steps; k += 1) { a = from + (turn * k) / steps; [x, y] = up ? [cx + Math.sin(a) * r, cy - Math.cos(a) * r] : [cx - Math.sin(a) * r, cy + Math.cos(a) * r]; spot(); }
    const stretch = Math.abs(turn) * (inside + kept * t);
    folds.push({ at: flat + stretch / 2, angle: (turn * 180) / Math.PI });
    flat += stretch;
  });
  return { loop: [...right, ...left.reverse()], flat, folds, sides };
}

// The flat sheet a round cone is rolled from. Null when it is not a round cone.
export function coneFlat({ w, h, w2, h2, long, a, b, t }: Params): Loop | null {
  if (a || b || Math.abs(w - h) > 0.1 || Math.abs(w2 - h2) > 0.1 || !(t > 0) || Math.abs(w - w2) < 1) return null;
  const [r1, r2] = [Math.max(w, w2) / 2 - t / 2, Math.min(w, w2) / 2 - t / 2];
  const slant = Math.hypot(long, r1 - r2);
  const [outer, inner] = [(slant * r1) / (r1 - r2), (slant * r2) / (r1 - r2)];
  const sweep = (2 * Math.PI * r1) / outer;
  const n = Math.max(12, Math.ceil(sweep / 0.06));
  const arc = (r: number, from: number, by: number): Loop => Array.from({ length: n + 1 }, (_, i) => [r * Math.cos(from + (by * i) / n), r * Math.sin(from + (by * i) / n)]);
  return [...arc(outer, 0, sweep), ...(inner > 0.5 ? arc(inner, sweep, -sweep) : [[0, 0] as [number, number]])];
}

// How a pipe end is cut to sit on another: the drop at each step round it, to print, wrap round and cut along.
export function saddle(d: number, on: number, degrees: number, steps = 72): { drop: number[]; reach: number } { // reach: how near the middle of the other pipe it comes
  const [r, R] = [d / 2, Math.max(on, d) / 2];
  const lean = (Math.max(20, Math.min(90, degrees)) * Math.PI) / 180;
  const cut = Array.from({ length: steps + 1 }, (_, i) => { const a = (i * 2 * Math.PI) / steps; const across = r * Math.sin(a); return Math.sqrt(Math.max(0, R * R - across * across)) / Math.sin(lean) + (r * Math.cos(a)) / Math.tan(lean); });
  const low = Math.min(...cut);
  return { drop: cut.map((n) => n - low), reach: low };
}

// Things bought in, simple but the right size. Each is an outline pushed along z, or turned.
type Bit = { loops: Loop[]; from: number; to: number; x?: number; y?: number };
const disc = (d: number, n = 32): Loop => Array.from({ length: n }, (_, i) => [(d / 2) * Math.cos((i * 2 * Math.PI) / n), (d / 2) * Math.sin((i * 2 * Math.PI) / n)]);
const slab = (x: number, y: number, w: number, h: number): Loop => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
export function bits(form: FormName, p: Params): Bit[] {
  const hex = (flats: number): Loop => Array.from({ length: 6 }, (_, i) => [(flats / Math.sqrt(3)) * Math.cos((i * Math.PI) / 3), (flats / Math.sqrt(3)) * Math.sin((i * Math.PI) / 3)]);
  if (form === 'bolt') { const { d, long } = p; return [{ loops: [hex(d * 1.6)], from: -long / 2 - d * 0.65, to: -long / 2 }, { loops: [disc(d)], from: -long / 2, to: long / 2 + d }, { loops: [hex(d * 1.6), disc(d)], from: long / 2, to: long / 2 + d * 0.85 }]; }
  if (form === 'hinge') return [{ loops: [slab(-p.w - 4, -p.h / 2, p.w, p.h)], from: -1.5, to: 1.5 }, { loops: [slab(4, -p.h / 2, p.w, p.h)], from: -1.5, to: 1.5 }, { loops: [slab(-4, -p.h / 2, 8, p.h)], from: -5, to: 3 }];
  if (form === 'castor') return [{ loops: [disc(p.d, 48)], from: -p.d * 0.15, to: p.d * 0.15 }, { loops: [slab(-p.d * 0.1, 0, p.d * 0.2, p.d * 0.62)], from: -p.d * 0.24, to: -p.d * 0.18 }, { loops: [slab(-p.d * 0.1, 0, p.d * 0.2, p.d * 0.62)], from: p.d * 0.18, to: p.d * 0.24 }, { loops: [slab(-p.d * 0.45, p.d * 0.62, p.d * 0.9, 4)], from: -p.d * 0.4, to: p.d * 0.4 }];
  if (form === 'foot') return [{ loops: [slab(-p.d / 2, -p.h / 2, p.d, p.h * 0.4)], from: -p.d / 2, to: p.d / 2 }, { loops: [slab(-p.d * 0.15, -p.h * 0.1, p.d * 0.3, p.h * 0.6)], from: -p.d * 0.15, to: p.d * 0.15 }];
  if (form === 'lock') return [{ loops: [slab(-p.w / 2, -p.h / 2, p.w, p.h * 0.6)], from: -12, to: 12 }, { loops: [[...disc(p.w * 0.8, 48).filter(([, y]) => y >= 0), ...disc(p.w * 0.55, 48).filter(([, y]) => y >= 0).reverse()].map(([x, y]): [number, number] => [x, y + p.h * 0.1])], from: -5, to: 5 }];
  return [];
}
export const handlePath = ({ long, out }: Params): [number, number][] => [[-long / 2, 0], [-long / 2, out], [long / 2, out], [long / 2, 0]];
