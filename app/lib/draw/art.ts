// Turns a drawing into lines, shapes and words. The screen and the PDF draw the same list, so they always match.
import earcut from 'earcut';
import type { MultiPolygon } from 'polygon-clipping';
import { combine } from './combine.ts';
import { cornersOf, ways, type Drawing, type Flat, type Material, type Solid, type Vec, type View } from './models.ts';
import { areaOf, hullOf } from './shapes.ts';
import { carved, kernelReady } from './kernel.ts';
import { finishes, type Finish, type Look } from './more.ts';
import { isMetal, stuff } from './stuff.ts';
import { boxRound } from './solid.ts';
import { cross, dot, minus } from './vec.ts';

export type { View };

export type Point = [number, number];
export type Art =
  | { k: 'poly'; pts: Point[]; fill?: string; stroke?: string; w?: number; open?: boolean; dash?: boolean }
  | { k: 'path'; loops: Point[][]; fill?: string; stroke?: string; w?: number }
  | { k: 'circle'; x: number; y: number; r: number; fill?: string; stroke?: string; w?: number }
  | { k: 'text'; x: number; y: number; s: string; size: number; anchor?: 'start' | 'middle' | 'end'; turn?: boolean; bold?: boolean; fill?: string };
export type Box = { x: number; y: number; w: number; h: number };

export const ink = { line: '#14152e', dim: '#2a2a72', quiet: '#4f5667' };
// A colour made lighter, or darker below nothing.
const toned = (hex: string, by: number) => `#${[1, 3, 5].map((i) => { const n = parseInt(hex.slice(i, i + 2), 16); return Math.round(by > 0 ? n + (255 - n) * by : n * (1 + by)).toString(16).padStart(2, '0'); }).join('')}`;
const finished: Partial<Record<Finish, [string, string, string]>> = { galvanised: ['#e6ebee', '#c6ced3', '#9ea9b0'], rusted: ['#c07a4c', '#9c5630', '#6f3a1f'], polished: ['#ffffff', '#dfe5e9', '#a5b0b8'] };
const tonesOf = (id: Material, look?: Look): readonly string[] => (id === 'panel' ? ['#3b3f8f', '#2a2a72', '#1d1d57'] : look?.c && finishes[look.f].colour ? [toned(look.c, 0.32), toned(look.c, 0.1), toned(look.c, -0.25)] : look && isMetal(id) && ['steel', 'chequer'].includes(id) && finished[look.f] ? finished[look.f]! : stuff[id].tones);

const unit = (a: Vec): Vec => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
const mix = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// One flat side of a part. `real` marks the edges to draw: cuts made only to sort the sides out are never drawn.
type Side = { face: object; pts: Vec[]; real: boolean[]; normal: Vec; off: number; fill: string; hole?: boolean; deep?: number; thin?: boolean }; // deep: part of a skin this thick, whose lines wait until nothing beside them can paint over them
type Camera = { eye: Vec; right: Vec; up: Vec };
const cameras: Record<View | 'picture', Camera> = {
  front: { eye: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0] },
  side: { eye: [1, 0, 0], right: [0, 0, 1], up: [0, 1, 0] },
  top: { eye: [0, 1, 0], right: [1, 0, 0], up: [0, 0, 1] },
  picture: { eye: unit([1, 1, -1]), right: [Math.cos(Math.PI / 6), 0, Math.cos(Math.PI / 6)], up: [-0.5, 1, 0.5] },
};

// The sides of a part that can be seen from the camera.
// The skin of a piece that is not simply pushed, or has had others taken out of it, once the kernel is here to do that.
const lights = new WeakMap<Solid, Solid>();
const lightOf = (solid: Solid): Solid => { const { made } = solid; if (!made?.light) return solid; if (!lights.has(solid)) lights.set(solid, { ...solid, made: { ...made.light, id: `light ${made.id}` } }); return lights.get(solid)!; };
const worked = new WeakMap<Solid, { points: number[]; faces: number[][] } | null>();
function skinIn(given: Solid) {
  const solid = lightOf(given);
  if (!solid.less?.length && !solid.only?.length && !solid.more?.length) return solid.made ?? null;
  if (!kernelReady()) return solid.made ?? null;
  if (!worked.has(solid)) { const mesh = carved(solid); worked.set(solid, mesh && { points: Array.from(mesh.points, (n, i) => (i % 3 === 2 ? -n : n)), faces: Array.from({ length: mesh.triangles.length / 3 }, (_, i) => [mesh.triangles[i * 3], mesh.triangles[i * 3 + 2], mesh.triangles[i * 3 + 1]]) }); }
  return worked.get(solid) ?? solid.made ?? null;
}
// Its sides that can be seen, with lines only where it turns sharply or turns away.
function skinSides({ points, faces }: { points: number[]; faces: number[][] }, eye: Vec, shade: (n: Vec) => string, thick?: number): Side[] {
  const at = (i: number): Vec => [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]];
  // Normals in the drawing's own space, turned to look outwards whichever way the skin was wound.
  let volume = 0;
  const normals = faces.map(([a, b, c]) => { const [p, q, r] = [at(a), at(b), at(c)]; volume += dot(p, cross(q, r)); return cross(minus(q, p), minus(r, p)); });
  const way = volume < 0 ? -1 : 1;
  const units = normals.map((n) => { const long = Math.hypot(...n); return long > 1e-9 ? (n.map((one) => (one * way) / long) as Vec) : null; });
  const beside = new Map<string, number>();
  faces.forEach((face, i) => face.forEach((a, k) => beside.set(`${a},${face[(k + 1) % face.length]}`, i)));
  const lined = (i: number, a: number, b: number) => { const other = units[beside.get(`${b},${a}`) ?? i]; const own = units[i]!; return other ? dot(own, other) < 0.94 || dot(other, eye) < 0.001 : false; };
  const out: Side[] = [];
  const whole = {};
  const wide = [0, 1, 2].map((k) => { let [lo, hi] = [Infinity, -Infinity]; for (let i = k; i < points.length; i += 3) { lo = Math.min(lo, points[i]); hi = Math.max(hi, points[i]); } return hi - lo; });
  const deep = thick ? thick * 4 : Math.max(1, Math.min(...wide));
  for (let i = 0; i < faces.length; i += 1) {
    const normal = units[i];
    if (!normal || dot(normal, eye) < 0.001) continue;
    const [a, b, c] = faces[i];
    const next = faces[i + 1];
    const near = units[i + 1];
    const four = next && near && next[0] === a && next[1] === c && dot(near, normal) > 0.99999; // two halves of one flat side
    const ids = four ? [a, b, c, next[2]] : [a, b, c];
    const real = four ? [lined(i, a, b), lined(i, b, c), lined(i + 1, c, next[2]), lined(i + 1, next[2], a)] : [lined(i, a, b), lined(i, b, c), lined(i, c, a)];
    out.push({ face: whole, pts: ids.map(at), real, normal, off: dot(normal, at(a)), fill: shade(normal), deep });
    if (four) i += 1;
  }
  return out;
}

// The two directions a flat view does not look along, and back again.
const levelWith = (eye: Vec): [0 | 1 | 2, 0 | 1 | 2] => (Math.abs(eye[2]) > 0.5 ? [0, 1] : Math.abs(eye[0]) > 0.5 ? [2, 1] : [0, 2]);
const liftTo = ([x, y]: Point, eye: Vec, deep: number): Vec => { const [a, b] = levelWith(eye); const p: Vec = [0, 0, 0]; const c = 3 - a - b; p[a] = x; p[b] = y; p[c] = deep * eye[c]; return p; };
// What a round bar covers from here: a pipe, straight or bent. Null for anything that is not one shape carried along.
const covered = new WeakMap<Solid, Map<string, Point[][][] | null>>();
function outlineFrom(solid: Solid, eye: Vec): Point[][][] | null {
  const views = covered.get(solid) ?? covered.set(solid, new Map()).get(solid)!;
  const key = eye.join();
  if (!views.has(key)) views.set(key, workOutline(solid, eye));
  return views.get(key)!;
}
function workOutline(solid: Solid, eye: Vec): Point[][][] | null {
  const [a, b] = levelWith(eye);
  const flat = (p: Vec): Point => [p[a], p[b]];
  // Anticlockwise as the eye sees it, which is what the painting below counts as facing you.
  const side = cross(unitOf(a), unitOf(b));
  const facing = (loop: Point[], way: number) => (areaOf(loop) * dot(side, eye) * way < 0 ? [...loop].reverse() : loop);
  if (solid.face && solid.face.length > 20 && !solid.made && Math.abs(dot(unit(solid.w), eye)) < 0.001) return [[facing(hullOf(cornersOf(solid).map(flat)), 1)]];
  const rings = solid.made?.rings;
  if (!rings || rings[0] < 12) return null;
  const [n, m] = rings;
  const points = cornersOf(solid).slice(0, n * m).map(flat);
  const closed = Math.abs(points.length / n - m) < 1e-9 && solid.made!.faces.some((face) => { const spots = face.map((i) => Math.floor(i / n)); return spots.includes(0) && spots.includes(m - 1) && m > 2; });
  const hulls = Array.from({ length: closed ? m : m - 1 }, (_, i) => [hullOf([...points.slice(i * n, (i + 1) * n), ...points.slice(((i + 1) % m) * n, ((i + 1) % m) * n + n)])]);
  const all = hulls.length > 1 ? combine('union', hulls[0], ...hulls.slice(1)) : [hulls[0]];
  return all.map((polygon) => polygon.map((loop, i) => facing(loop.length > 1 && loop[0][0] === loop[loop.length - 1][0] && loop[0][1] === loop[loop.length - 1][1] ? (loop.slice(0, -1) as Point[]) : (loop as Point[]), i ? -1 : 1)));
}
const unitOf = (axis: number): Vec => [axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0];

function sidesOf(solid: Solid, { eye }: Camera, flatView: boolean): Side[] {
  const { at, u, v, w } = solid;
  const U = unit(u);
  const V = unit(v);
  const W = unit(w);
  const outer: Point[] = solid.face ?? [[0, 0], [Math.hypot(...u), 0], [Math.hypot(...u), Math.hypot(...v)], [0, Math.hypot(...v)]];
  const place = ([x, y]: Point, far: boolean): Vec => [0, 1, 2].map((i) => at[i] + U[i] * x + V[i] * y + (far ? w[i] : 0)) as Vec;
  const [light, mid, dark] = tonesOf(solid.material, solid.look);
  const shade = (n: Vec) => (flatView ? (solid.material === 'panel' ? mid : light) : n[1] > 0.6 ? light : n[0] > -n[2] ? dark : mid);
  // Seen square on, something round is one flat shape with a line round it. A pipe cut to sit on another goes behind it.
  const plain = flatView && !solid.bites?.length && !solid.only?.length && !solid.more?.length && (!solid.less?.length || solid.coped) ? outlineFrom(solid, eye) : null;
  if (plain) { const deep = Math.max(...cornersOf(solid).map((p) => dot(p, eye))) - (solid.coped ?? 0) * 0.5; const [tone] = tonesOf(solid.material, solid.look); return plain.flatMap(([outer_, ...inner_]) => { const face = {}; return plainPieces(outer_, inner_).map(({ pts, real }) => ({ face, pts: pts.map((p) => liftTo(p, eye, deep)), real, normal: eye, off: deep, fill: tone })); }); }
  const skin = skinIn(solid);
  if (skin) { const all = skinSides(skin, eye, shade, solid.whole); if (solid.slit) for (const side of all) side.thin = true; return solid.made && solid.bites?.length ? all.flatMap((side) => bitten(side, solid.bites!)) : all; }
  const out: Side[] = [];
  for (const far of [false, true]) {
    const normal: Vec = far ? W : [-W[0], -W[1], -W[2]];
    if (dot(normal, eye) < 0.001) continue;
    const off = dot(normal, place([0, 0], far));
    const fill = shade(normal);
    const face = {};
    for (const { pts, real } of plainPieces(outer, solid.inner ?? [])) out.push({ face, pts: pts.map((p) => place(p, far)), real: solid.seam ? real.map((_, i) => i % 2 === 1) : real, normal, off, fill });
    for (const hole of solid.holes ?? []) {
      const pts = Array.from({ length: 24 }, (_, i) => place([hole.x + (hole.d / 2) * Math.cos((i * Math.PI) / 12), hole.y + (hole.d / 2) * Math.sin((i * Math.PI) / 12)], far));
      out.push({ face: {}, pts, real: pts.map(() => true), normal, off, fill: flatView ? '#ffffff' : '#4f5667', hole: true });
    }
  }
  // Looking square on at a pipe, none of the inside of it can be seen.
  const shut = (solid.face?.length ?? 0) > 20 && Math.abs(dot(W, eye)) < 0.001;
  for (const loop of [outer, ...(shut ? [] : solid.inner ?? [])]) loop.forEach((a, i) => {
    if (solid.seam && i % 2 === 0) return; // between two slices of the same bend
    const b = loop[(i + 1) % loop.length];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const normal = unit([0, 1, 2].map((k) => U[k] * dy - V[k] * dx) as Vec);
    if (dot(normal, eye) < 0.001) return;
    // A line down each corner, but not down the many small steps of a curve.
    const sharp = (p: Point, q: Point, r: Point) => { const t = Math.atan2(r[1] - q[1], r[0] - q[0]) - Math.atan2(q[1] - p[1], q[0] - p[0]); return !solid.seam && Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) > 0.35; };
    const before = loop[(i - 1 + loop.length) % loop.length];
    const after = loop[(i + 2) % loop.length];
    const away = (p: Point, q: Point) => !solid.seam && dot([0, 1, 2].map((k) => U[k] * (q[1] - p[1]) - V[k] * (q[0] - p[0])) as Vec, eye) < 0.001; // the edge of what can be seen of a round side
    out.push({ face: {}, pts: [place(a, false), place(b, false), place(b, true), place(a, true)], real: [true, sharp(a, b, after) || away(b, after), true, sharp(before, a, b) || away(before, a)], normal, off: dot(normal, place(a, false)), fill: shade(normal) });
  });
  // A round bar has many narrow sides, so its lines wait like those of any other skin.
  const thin = Math.min(Math.hypot(...u), Math.hypot(...v));
  if ((solid.face?.length ?? 0) > 20 && Math.hypot(...w) > thin) { const whole = {}; for (const side of out) if (!side.hole) { side.face = whole; side.deep = thin; } }
  return solid.bites?.length ? out.flatMap((side) => bitten(side, solid.bites!)) : out;
}

// A side with the shapes cut through it. One seen edge on loses the stretch the cut runs along.
function bitten(side: Side, bites: NonNullable<Solid['bites']>): Side[] {
  const { pts, normal, off } = side;
  const [first] = pts;
  const e1 = unit([0, 1, 2].map((i) => pts[1][i] - first[i]) as Vec);
  const e2: Vec = [normal[1] * e1[2] - normal[2] * e1[1], normal[2] * e1[0] - normal[0] * e1[2], normal[0] * e1[1] - normal[1] * e1[0]];
  const down = (p: Vec): Point => { const d: Vec = [p[0] - first[0], p[1] - first[1], p[2] - first[2]]; return [dot(d, e1), dot(d, e2)]; };
  const gone = bites.flatMap(({ view, loops, span }): MultiPolygon[] => {
    const { across: a, up: b, into: c } = ways[view];
    if (span && pts.every((p) => p[c] < span[0]) || span && pts.every((p) => p[c] > span[1])) return []; // it stops before this side, or starts past it
    const spot = (x: number, y: number, z: number): Vec => { const p: Vec = [0, 0, 0]; p[a] = x; p[b] = y; p[c] = z; return p; };
    if (Math.abs(normal[c]) > 0.01) return [combine('xor', [], ...loops.map((loop): [Point[]] => [loop.map(([x, y]) => down(spot(x, y, (off - normal[a] * x - normal[b] * y) / normal[c])))]))];
    // Edge on: where the line of this side runs inside the shape.
    const [wx, wy] = [-normal[b], normal[a]];
    const hits = loops.flatMap((loop) => loop.flatMap(([x, y], i) => { const [x2, y2] = loop[(i + 1) % loop.length]; const m = x * normal[a] + y * normal[b] - off; const n = x2 * normal[a] + y2 * normal[b] - off; const t = m / (m - n); return m > 0 !== n > 0 ? [(x + (x2 - x) * t) * wx + (y + (y2 - y) * t) * wy] : []; })).sort((x, y) => x - y);
    const deep = pts.map((p) => p[c]);
    const [lo, hi] = [span ? span[0] : Math.min(...deep) - 1, span ? span[1] : Math.max(...deep) + 1];
    const at = (run: number, z: number) => down(spot(run * wx + off * normal[a], run * wy + off * normal[b], z));
    return Array.from({ length: Math.floor(hits.length / 2) }, (_, i): MultiPolygon => [[[at(hits[i * 2], lo), at(hits[i * 2 + 1], lo), at(hits[i * 2 + 1], hi), at(hits[i * 2], hi)]]]);
  });
  if (!gone.length) return [side];
  const face = {};
  return combine('difference', [pts.map(down)], ...gone).flatMap((polygon) => {
    const [outer, ...inner] = polygon.map((ring) => ring.slice(0, -1) as Point[]);
    return plainPieces(areaOf(outer) < 0 ? [...outer].reverse() : outer, inner).map(({ pts: flat, real }) => ({ ...side, face, pts: flat.map(([x, y]) => [0, 1, 2].map((i) => first[i] + e1[i] * x + e2[i] * y) as Vec), real }));
  });
}

// A face as pieces with no dents or openings, which is what the painting below needs. Only edges of the real shape are drawn.
function plainPieces(outer: Point[], inner: Point[][]): { pts: Point[]; real: boolean[] }[] {
  const turns = outer.map((p, i) => { const q = outer[(i + 1) % outer.length]; const r = outer[(i + 2) % outer.length]; return (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]); });
  if (!inner.length && turns.every((turn) => turn > -1e-6)) return [{ pts: outer, real: outer.map(() => true) }];
  const all = [outer, ...inner];
  const points = all.flat();
  const starts = all.reduce<number[]>((list, loop) => [...list, list[list.length - 1] + loop.length], [0]);
  const edges = new Set(all.flatMap((loop, n) => loop.map((_, i) => [starts[n] + i, starts[n] + ((i + 1) % loop.length)].sort((a, b) => a - b).join())));
  const cut = earcut(points.flat(), starts.slice(1, -1));
  return Array.from({ length: cut.length / 3 }, (_, i) => { const ids = [cut[i * 3], cut[i * 3 + 1], cut[i * 3 + 2]]; return { pts: ids.map((id) => points[id]), real: ids.map((id, k) => edges.has([id, ids[(k + 1) % 3]].sort((a, b) => a - b).join())) }; });
}

// Puts the sides in painting order, cutting any that pass through each other (a binary space partition).
function inOrder(sides: Side[]): Side[] {
  const done: Side[] = [];
  // Work through a list instead of calling itself, so long railings cannot run out of stack.
  const work: (Side[] | Side)[] = [sides];
  while (work.length) {
    const next = work.pop()!;
    if (!Array.isArray(next)) { done.push(next); continue; }
    if (!next.length) continue;
    const root = pickRoot(next);
    const front: Side[] = [];
    const back: Side[] = [];
    const level: Side[] = [];
    for (const side of next) {
      const [f, b, l] = split(side, root);
      if (l) level.push(l);
      if (f) front.push(f);
      if (b) back.push(b);
    }
    // Every side here looks at the camera, so what is behind is painted first.
    work.push(front, ...level.reverse(), back);
  }
  return done;
}

const reach = 0.05; // mm
function split(side: Side, root: Side): [Side | null, Side | null, Side | null] {
  if (side === root) return [null, null, side];
  const d = side.pts.map((p) => dot(root.normal, p) - root.off);
  const ahead = d.some((n) => n > reach);
  const behind = d.some((n) => n < -reach);
  if (!ahead && !behind) return [null, null, side];
  if (!behind) return [side, null, null];
  if (!ahead) return [null, side, null];
  const parts = [1, -1].map((way) => {
    const pts: Vec[] = [];
    const real: boolean[] = [];
    side.pts.forEach((p, i) => {
      const j = (i + 1) % side.pts.length;
      const a = d[i] * way;
      const b = d[j] * way;
      if (a >= 0) { pts.push(p); real.push(b >= 0 ? side.real[i] : side.real[i]); }
      if ((a > 0 && b < 0) || (a < 0 && b > 0)) { pts.push(mix(p, side.pts[j], a / (a - b))); real.push(a > 0 ? false : side.real[i]); }
    });
    return pts.length > 2 ? { ...side, pts, real } : null;
  });
  return [parts[0], parts[1], null];
}

function pickRoot(sides: Side[]) {
  if (sides.length < 4) return sides[0];
  let best = sides[0];
  let least = Infinity;
  for (let n = 0; n < 6; n += 1) {
    const side = sides[Math.floor(((n + 0.5) * sides.length) / 6)];
    let front = 0;
    let back = 0;
    let cut = 0;
    for (const other of sides) {
      let lo = Infinity;
      let hi = -Infinity;
      for (const p of other.pts) { const d = dot(side.normal, p) - side.off; lo = Math.min(lo, d); hi = Math.max(hi, d); }
      if (hi > reach && lo < -reach) cut += 1; else if (hi > reach) front += 1; else if (lo < -reach) back += 1;
    }
    const cost = cut * 8 + Math.abs(front - back);
    if (cost < least) { least = cost; best = side; }
  }
  return best;
}

function paint(drawing: Drawing, view: View | 'picture', place: (p: Vec) => Point, line: number): Art[] {
  const camera = cameras[view];
  const art: Art[] = [];
  // A face in several pieces gets its lines last, so no piece paints over them.
  let face: object | null = null;
  let edges: Art[] = [];
  let held: { art: Art; box: [number, number, number, number]; mid: Vec; face: object; deep: number }[] = [];
  const boxed = (pts: Point[]): [number, number, number, number] => { const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])]; return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  // A tray is several shapes pushed together. Each is drawn, so nothing is missing before the kernel is here.
  const solids = drawing.solids.flatMap((solid): Solid[] => (solid.whole && solid.more && !skinIn(solid) ? [solid, ...solid.more.map((one) => ({ ...one, look: solid.look }))].map((one) => ({ ...one, whole: undefined, more: undefined })) : [solid]));
  for (const side of inOrder([...solids, ...(view === 'picture' ? drawing.fixed ?? [] : [])].flatMap((solid) => sidesOf(solid, camera, view !== 'picture')))) {
    if (side.face !== face) { art.push(...edges); edges = []; face = side.face; }
    const pts = side.pts.map(place);
    if (held.length) { // lines this side is in front of go down first
      const box = boxed(pts);
      held = held.filter((one) => { if (one.box[0] > box[2] || one.box[2] < box[0] || one.box[1] > box[3] || one.box[3] < box[1] || (one.face === side.face && side.off - dot(side.normal, one.mid) <= one.deep * 0.25)) return true; art.push(one.art); return false; });
    }
    if (side.deep) {
      art.push({ k: 'poly', pts, fill: side.fill, stroke: side.fill, w: line * 0.6 });
      side.real.forEach((real, i) => { if (!real) return; const j = (i + 1) % pts.length; held.push({ art: { k: 'poly', open: true, pts: [pts[i], pts[j]], stroke: ink.line, w: side.thin ? line * 0.2 : line }, box: boxed([pts[i], pts[j]]), mid: mix(side.pts[i], side.pts[j], 0.5), face: side.face, deep: side.deep! }); });
      continue;
    }
    if (side.real.every(Boolean)) { art.push({ k: 'poly', pts, fill: side.fill, stroke: ink.line, w: line }); continue; }
    art.push({ k: 'poly', pts, fill: side.fill, stroke: side.fill, w: line * 0.6 });
    side.real.forEach((real, i) => { if (real) edges.push({ k: 'poly', open: true, pts: [pts[i], pts[(i + 1) % pts.length]], stroke: ink.line, w: line }); });
  }
  art.push(...edges, ...held.map((one) => one.art));
  return art;
}

const flatten = ({ right, up }: Camera) => (p: Vec): Point => [dot(right, p), -dot(up, p)];
const boundsOf = (drawing: Drawing) => { const all = drawing.solids.flatMap(cornersOf); if (!all.length) return { min: [0, 0, 0] as Vec, max: [0, 0, 0] as Vec }; const { lo, hi } = boxRound(all); return { min: lo, max: hi }; };

const say = (value: number) => String(Math.round(value));

function across(x1: number, x2: number, y: number, label: string, size: number): Art[] {
  const tick = size * 0.45;
  return [
    { k: 'poly', open: true, pts: [[x1, y], [x2, y]], stroke: ink.dim, w: size * 0.07 },
    ...[x1, x2].map((x): Art => ({ k: 'poly', open: true, pts: [[x - tick, y + tick], [x + tick, y - tick]], stroke: ink.dim, w: size * 0.12 })),
    { k: 'text', x: (x1 + x2) / 2, y: y - size * 0.5, s: label, size, anchor: 'middle', fill: ink.dim },
  ];
}
function upright(x: number, y1: number, y2: number, label: string, size: number): Art[] {
  const tick = size * 0.45;
  return [
    { k: 'poly', open: true, pts: [[x, y1], [x, y2]], stroke: ink.dim, w: size * 0.07 },
    ...[y1, y2].map((y): Art => ({ k: 'poly', open: true, pts: [[x - tick, y + tick], [x + tick, y - tick]], stroke: ink.dim, w: size * 0.12 })),
    { k: 'text', x: x - size * 0.5, y: (y1 + y2) / 2, s: label, size, anchor: 'middle', turn: true, fill: ink.dim },
  ];
}

// A view in real millimetres, up being negative, for the editor to zoom and pan over.
export const plainView = (drawing: Drawing, view: View) => paint(drawing, view, flatten(cameras[view]), 1);

export function viewSize(drawing: Drawing, view: View): Point {
  const [x, y, z] = drawing.span;
  return view === 'front' ? [x, y] : view === 'side' ? [z, y] : [x, z];
}

// One flat view, to scale, with its overall sizes and, from the front, the height of each level.
export function viewArt(drawing: Drawing, view: View, box: Box, size: number, fixed?: number, tags: { x: number; y: number; n: number }[] = [], also?: (place: (p: Point) => Point) => Art[]): Art[] {
  if (!drawing.solids.length) return [];
  const { min, max } = boundsOf(drawing);
  const [realW, realH] = viewSize(drawing, view);
  const levels = view === 'front' ? levelsOf(drawing, min[1], realH) : [];
  const left = size * 2.2;
  const top = size * 2.4;
  const right = levels.length ? size * 3.4 : size * 0.5;
  const scale = fixed ?? Math.min((box.w - left - right) / realW, (box.h - top - size * 0.5) / realH);
  // On a sheet the views share a scale and line up. On screen each one is centred.
  const x0 = box.x + left + (fixed ? 0 : (box.w - left - right - realW * scale) / 2);
  const y0 = box.y + top + (fixed ? 0 : (box.h - top - size * 0.5 - realH * scale) / 2);
  const flat = flatten(cameras[view]);
  const [ox] = flat(min);
  const [, oy] = flat(max);
  const art = paint(drawing, view, (p) => { const [x, y] = flat(p); return [x0 + (x - ox) * scale, y0 + (y - oy) * scale]; }, size * 0.06);
  art.push(...across(x0, x0 + realW * scale, y0 - size * 0.9, say(realW), size));
  art.push(...upright(x0 - size * 0.9, y0, y0 + realH * scale, say(realH), size));
  const { across: h, up: v } = ways[view];
  for (const tag of tags) {
    const [x, y] = [x0 + (tag.x - min[h]) * scale, y0 + (max[v] - tag.y) * scale];
    art.push({ k: 'circle', x, y, r: size * 0.72, fill: ink.dim }, { k: 'text', x, y: y + size * 0.3, s: String(tag.n), size: size * 0.8, anchor: 'middle', bold: true, fill: '#ffffff' });
  }
  if (also) art.push(...also(([x, y]) => [x0 + (x - min[h]) * scale, y0 + (max[v] - y) * scale]));
  for (const level of levels) {
    const y = y0 + (realH - level) * scale;
    const x = x0 + realW * scale;
    art.push({ k: 'poly', open: true, pts: [[x + size * 0.3, y], [x + size * 1.1, y]], stroke: ink.dim, w: size * 0.07 });
    art.push({ k: 'text', x: x + size * 1.3, y: y + size * 0.3, s: say(level), size: size * 0.85, fill: ink.dim });
  }
  return art;
}

// Heights from the floor to the top of each rail or shelf, leaving out any too close together to read.
function levelsOf(drawing: Drawing, floor: number, height: number) {
  const tops = drawing.solids.filter((solid) => /shelf$|rail$|bottom/i.test(solid.label)).map((solid) => Math.max(...cornersOf(solid).map((c) => c[1])) - floor);
  const kept: number[] = [];
  for (const level of [...new Set(tops.map((n) => Math.round(n * 10) / 10))].sort((a, b) => a - b)) if (level < height * 0.94 && level > height * 0.02 && (!kept.length || level - kept[kept.length - 1] > height * 0.06)) kept.push(level);
  return kept;
}

// The part seen from the front right and above.
export function pictureArt(drawing: Drawing, box: Box, line = 0.25): Art[] {
  if (!drawing.solids.length) return [];
  const flat = flatten(cameras.picture);
  const all = drawing.solids.flatMap((solid) => cornersOf(solid).map(flat));
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  const scale = Math.min(box.w / w, box.h / h);
  const ox = box.x + (box.w - w * scale) / 2 - Math.min(...xs) * scale;
  const oy = box.y + (box.h - h * scale) / 2 - Math.min(...ys) * scale;
  return paint(drawing, 'picture', (p) => { const [x, y] = flat(p); return [ox + x * scale, oy + y * scale]; }, line);
}

// Where a flat part lands in its box, so the hole editor can turn a tap back into millimetres.
export function flatPlace(flat: Flat, box: Box, size: number) {
  const left = size * 2.2;
  const top = size * 2.4;
  const scale = Math.min((box.w - left - size) / flat.width, (box.h - top - size) / flat.height);
  return { scale, x0: box.x + left + (box.w - left - size - flat.width * scale) / 2, y0: box.y + top + (box.h - top - size - flat.height * scale) / 2 };
}

// A flat part the way it is cut, with where to bend it.
export function flatArt(flat: Flat, box: Box, size: number): Art[] {
  const { scale, x0, y0 } = flatPlace(flat, box, size);
  const P = (x: number, y: number): Point => [x0 + x * scale, y0 + (flat.height - y) * scale];
  return [
    { k: 'path', loops: (flat.loops ?? [flat.outline]).map((loop) => loop.map(([x, y]) => P(x, y))), fill: '#f1f4f6', stroke: ink.line, w: size * 0.09 },
    ...(flat.slits ?? []).map(([x1, y1, x2, y2]): Art => ({ k: 'poly', open: true, pts: [P(x1, y1), P(x2, y2)], stroke: ink.line, w: size * 0.06 })),
    ...flat.bends.map(([x1, y1, x2, y2]): Art => ({ k: 'poly', open: true, dash: true, pts: [P(x1, y1), P(x2, y2)], stroke: ink.dim, w: size * 0.09 })),
    ...flat.holes.map((hole): Art => { const [x, y] = P(hole.x, hole.y); return { k: 'circle', x, y, r: (hole.d / 2) * scale, fill: '#ffffff', stroke: ink.line, w: size * 0.09 }; }),
    ...across(x0, x0 + flat.width * scale, y0 - size * 0.9, say(flat.width), size),
    ...upright(x0 - size * 0.9, y0, y0 + flat.height * scale, say(flat.height), size),
  ];
}
