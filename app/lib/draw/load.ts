// How hard a frame works under a load: every bar as a real beam in three directions, joined where bars meet, standing on the floor or fixed to a wall.
// It covers bending, squashing, twisting, buckling and sag. It takes joints to be as strong as the bars, and does not cover knocks, wear or shaking.
import { bodyOf } from './body.ts';
import { bought } from './forms.ts';
import { tubes, worldAt, type Drawing, type FormItem } from './job.ts';
import { profileOf } from './section.ts';
import { rulesOf } from './shop.ts';
import type { Loop } from './shapes.ts';
import { reachOf, standing, type Solid } from './solid.ts';
import { isMetal, stuff, type Stuff } from './stuff.ts';
import { cross, dot, minus, plus, scaled, size, type Vec } from './vec.ts';

export type Held = 'floor' | 'bolted' | 'back' | 'left' | 'right' | 'sides'; // floor: only standing on it
export type Way = 'down' | 'side' | 'front'; // side: pushed left to right. front: pushed from the front
export type Load = { kg: number; ids: string[]; way: Way; held: Held };
export type Result = {
  use: Record<string, number>; // how hard each piece works: 1 is all it should
  worst: { id: string; use: number } | null;
  sag: number; // the furthest anything moves, mm
  sagOk: boolean;
  most: number; // the load it takes, kg, before the hardest worked bar has done all it should
  tips: boolean; // a foot would lift
  why?: string; // it could not be worked out, and why
};
type Shape = { A: number; Iy: number; Iz: number; J: number; cy: number; cz: number; U: Vec; V: Vec }; // Iy: bending that moves it along V. Iz: along U
type Member = { id: string; m: Stuff; pts: Vec[]; shape: Shape; reach: (way: Vec) => number };
const g = 9.81;

// How stiff a section is each way, from its outline.
function shapeOf(loops: Loop[], U: Vec, V: Vec): Shape {
  let [A, Sx, Sy, Ixx, Iyy, edge] = [0, 0, 0, 0, 0, 0];
  loops.forEach((loop, n) => {
    let [a, sx, sy, ix, iy] = [0, 0, 0, 0, 0];
    loop.forEach(([x0, y0], i) => { const [x1, y1] = loop[(i + 1) % loop.length]; const c = x0 * y1 - x1 * y0; a += c / 2; sx += ((y0 + y1) * c) / 6; sy += ((x0 + x1) * c) / 6; ix += ((y0 * y0 + y0 * y1 + y1 * y1) * c) / 12; iy += ((x0 * x0 + x0 * x1 + x1 * x1) * c) / 12; edge += Math.hypot(x1 - x0, y1 - y0); });
    const k = Math.sign(a) * (n ? -1 : 1);
    A += a * k; Sx += sx * k; Sy += sy * k; Ixx += ix * k; Iyy += iy * k;
  });
  const [cx, cy] = [Sy / A, Sx / A];
  const all = loops[0];
  const [Ix, Iy] = [Ixx - A * cy * cy, Iyy - A * cx * cx];
  const hollow = loops.length > 1;
  const open = !hollow && (4 * A) / edge < Math.sqrt(A) * 0.55; // thin and not closed, like an angle or a channel
  const t = (2 * A) / edge;
  const inside = hollow ? Math.abs(loops.map((loop) => loop.reduce((sum, [x, y], i) => { const [a, b] = loop[(i + 1) % loop.length]; return sum + x * b - a * y; }, 0) / 2).map(Math.abs).reduce((a, b) => (a + b) / 2)) : 0;
  const J = hollow ? (4 * inside ** 2 * t) / (edge / 2) : open ? (A * t * t) / 3 : A ** 4 / (40 * (Ix + Iy));
  return { A, Iy: Ix, Iz: Iy, J, cy: Math.max(...all.map(([, y]) => Math.abs(y - cy))), cz: Math.max(...all.map(([x]) => Math.abs(x - cx))), U, V };
}
const turned_ = ([x, y, z]: Vec): Vec => [x, y, -z];

function membersOf(drawing: Drawing): Member[] {
  const solids = new Map<string, Solid>();
  for (const solid of drawing.bare ?? drawing.solids) if (solid.part && !solids.has(solid.part)) solids.set(solid.part, solid);
  return drawing.parts.flatMap((part): Member[] => {
    const solid = solids.get(part.id);
    if (!solid || solid.material === 'panel') return [];
    const m = solid.material as Stuff;
    if (part.kind === 'tube' || part.kind === 'slant') {
      const [from, to] = part.kind === 'tube' ? [0, part.length].map((k) => part.at.map((n, i) => n + (i === part.axis ? k : part.size / 2)) as Vec) : [part.from, part.to];
      const run = minus(to, from);
      const long = size(run);
      if (long < 1) return [];
      const X = scaled(run, 1 / long);
      let shape: Shape | null = null;
      if (!solid.made) { const push = standing(solid); if (Math.abs(Math.abs(dot(turned_(push.W), X)) - 1) < 1e-4 && !(solid.face && part.kind === 'tube')) shape = shapeOf(push.loops, turned_(push.U), turned_(push.V)); }
      if (!shape) { // cut at a slope, so its outline is seen from the side: the plain section stands in for it
        const profile = profileOf(part.kind === 'slant' && part.section ? part.section : tubes[part.size])!;
        const side = part.kind === 'slant' ? part.side : ([0, 1, 2] as const).filter((i) => i !== part.axis).map((i) => [0, 1, 2].map((k) => (k === i ? 1 : 0)) as Vec)[0];
        const D = scaled(side, 1 / size(side));
        const quarter = part.kind === 'slant' ? part.roll ?? 0 : 0;
        const N = part.kind === 'slant' && part.up ? part.up : cross(D, X);
        shape = shapeOf(profile.loops.slice(0, stuff[m].bends || profile.kind !== 'tube' ? undefined : 1), quarter % 2 ? N : D, quarter % 2 ? D : N);
      }
      const s = shape;
      return [{ id: part.id, m, pts: [from, to], shape: s, reach: (way) => Math.abs(dot(way, s.U)) * s.cz + Math.abs(dot(way, s.V)) * s.cy }];
    }
    if (part.kind === 'form' && part.item?.type === 'form' && ['path', 'ring', 'spiral', 'handle'].includes(part.item.form)) {
      const item = part.item as FormItem;
      const body = bodyOf(item);
      const bit = body.bits[0];
      if (!('made' in bit) || !bit.made.rings || !body.profile) return [];
      const [n, count] = bit.made.rings;
      const middles = Array.from({ length: count }, (_, i) => { let sum: Vec = [0, 0, 0]; for (let k = 0; k < n; k += 1) sum = plus(sum, bit.made.points.slice((i * n + k) * 3, (i * n + k) * 3 + 3) as Vec); const p = minus(scaled(sum, 1 / n), body.middle); return worldAt(item, ...p); });
      const each = Math.max(1, Math.floor(count / 40));
      const pts = middles.filter((_, i) => i % each === 0 || i === count - 1);
      if (item.form === 'ring' && item.p.deg >= 359.9) pts.push(pts[0]);
      const D = minus(worldAt(item, 0, 0, 1), worldAt(item, 0, 0, 0));
      const s = shapeOf(body.profile.loops, D, [0, 0, 0]);
      const r = Math.max(body.profile.w, body.profile.h) / 2;
      return [{ id: part.id, m, pts, shape: s, reach: () => r }];
    }
    return [];
  });
}

// The two nearest points of two straight runs.
function closest(p1: Vec, q1: Vec, p2: Vec, q2: Vec): { a: Vec; b: Vec; d: number } {
  const [d1, d2, r] = [minus(q1, p1), minus(q2, p2), minus(p1, p2)];
  const [a, e, f, c, b] = [dot(d1, d1), dot(d2, d2), dot(d2, r), dot(d1, r), dot(d1, d2)];
  const hold = (n: number) => Math.max(0, Math.min(1, n));
  const by = a * e - b * b;
  let s = by > 1e-9 * a * e ? hold((b * f - c * e) / by) : 0;
  let t = (b * s + f) / e;
  if (t < 0) { t = 0; s = hold(-c / a); } else if (t > 1) { t = 1; s = hold((b - c) / a); }
  const [x, y] = [plus(p1, scaled(d1, s)), plus(p2, scaled(d2, t))];
  return { a: x, b: y, d: size(minus(x, y)) };
}

type P2 = [number, number];
const offLine = (p: P2, q: P2, [x, y]: P2) => { const [ux, uy] = [q[0] - p[0], q[1] - p[1]]; const k = Math.max(0, Math.min(1, ((x - p[0]) * ux + (y - p[1]) * uy) / (ux * ux + uy * uy || 1))); return Math.hypot(p[0] + ux * k - x, p[1] + uy * k - y); };
type Beam = { id: string; i: number; j: number; m: Stuff; shape: Shape; long: number; R: [Vec, Vec, Vec]; whole: number }; // whole: which straight run it is part of, for buckling
// The same, asked for from another thread.
export const loadWork = ({ drawing, load }: { drawing: Drawing; load: Load }): Result => loadOf(drawing, load);
export function loadOf(drawing: Drawing, load: Load): Result {
  const none = (why: string): Result => ({ use: {}, worst: null, sag: 0, sagOk: true, most: 0, tips: false, why });
  const members = membersOf(drawing);
  if (!members.length) return none('There are no bars here to carry a load.');
  const lowest = Math.min(...drawing.solids.flatMap((solid) => reachOf(solid).lo[1]));
  const deepest = Math.max(...drawing.solids.flatMap((solid) => reachOf(solid).hi[2]));
  const [leftmost, rightmost] = [Math.min(...drawing.solids.map((solid) => reachOf(solid).lo[0])), Math.max(...drawing.solids.map((solid) => reachOf(solid).hi[0]))];

  // ---- places along each bar that matter: its ends, and where others meet it
  const nodes: Vec[] = [];
  const at = new Map<string, number>();
  const spot = (p: Vec) => { const key = p.map((n) => Math.round(n * 2)).join(); const found = at.get(key); if (found !== undefined) return found; at.set(key, nodes.length); nodes.push(p); return nodes.length - 1; };
  const marks: Map<number, Vec>[][] = members.map((one) => one.pts.slice(1).map(() => new Map()));
  const segs = members.flatMap((one, n) => one.pts.slice(1).map((q, k) => ({ n, k, p: one.pts[k], q })));
  const mark = (seg: (typeof segs)[number], p: Vec) => { const long = size(minus(seg.q, seg.p)); const along = dot(minus(p, seg.p), minus(seg.q, seg.p)) / long; const list = marks[seg.n][seg.k]; const near = along < 4 ? 0 : along > long - 4 ? long : [...list.keys()].find((one) => Math.abs(one - along) < 4) ?? along; const found = list.get(near); if (found) return found; const place = plus(seg.p, scaled(minus(seg.q, seg.p), near / long)); list.set(near, place); return place; };
  for (const seg of segs) { mark(seg, seg.p); mark(seg, seg.q); }
  const links: [Vec, Vec, number][] = [];
  const touch = (a: (typeof segs)[number], b: (typeof segs)[number], p: Vec, q: Vec) => {
    const way = minus(q, p);
    const d = size(way);
    const unit: Vec = d > 1e-6 ? scaled(way, 1 / d) : [0, 1, 0];
    if (d > 1e-6 && d > members[a.n].reach(unit) + members[b.n].reach(unit) + 3) return;
    links.push([mark(a, p), mark(b, q), Math.max(members[a.n].shape.A, members[b.n].shape.A)]);
  };
  for (let i = 0; i < segs.length; i += 1) for (let j = i + 1; j < segs.length; j += 1) {
    const [a, b] = [segs[i], segs[j]];
    if (a.n === b.n) continue;
    const room = Math.max(members[a.n].shape.cy, members[a.n].shape.cz) + Math.max(members[b.n].shape.cy, members[b.n].shape.cz) + 5;
    if ([0, 1, 2].some((k) => Math.min(a.p[k], a.q[k]) - room * 1.5 > Math.max(b.p[k], b.q[k]) || Math.min(b.p[k], b.q[k]) - room * 1.5 > Math.max(a.p[k], a.q[k]))) continue;
    const near = closest(a.p, a.q, b.p, b.q);
    touch(a, b, near.a, near.b);
    // Side by side they touch at both ends of the stretch they share.
    const par = Math.abs(dot(minus(a.q, a.p), minus(b.q, b.p))) > 0.999 * size(minus(a.q, a.p)) * size(minus(b.q, b.p));
    if (par) for (const end of [a.p, a.q]) { const one = closest(end, plus(end, scaled(minus(a.q, a.p), 1e-6)), b.p, b.q); touch(a, b, one.a, one.b); }
  }

  // ---- plates, brackets and bought things that hold bars together, and what stands on the floor
  const down: Vec[] = [];
  const boards: { id: string; lo: number[]; hi: number[]; kg: number; m: Stuff; t: number }[] = [];
  const named = new Set(members.map((one) => one.id));
  const kgOf = new Map<string, number>();
  for (const piece of drawing.pieces) { const mine = [...new Set(drawing.solids.filter((solid) => solid.piece === piece.key && solid.part).map((solid) => solid.part!))]; for (const id of mine) kgOf.set(id, piece.kg); }
  for (const part of drawing.parts) {
    if (named.has(part.id)) continue;
    const mine = drawing.solids.filter((solid) => solid.part === part.id && solid.material !== 'panel');
    if (!mine.length) continue;
    const ends = mine.map(reachOf);
    const lo = [0, 1, 2].map((k) => Math.min(...ends.map((one) => one.lo[k])));
    const hi = [0, 1, 2].map((k) => Math.max(...ends.map((one) => one.hi[k])));
    const facts = { m: (part.label === 'Slat' && mine[0].material === 'wood' ? 'pine' : mine[0].material) as Stuff, // slats are softwood, along the grain
      t: part.kind === 'board' ? part.t : 0 };
    const small = Math.max(...hi.map((n, k) => n - lo[k])) <= 420;
    const stands = part.kind === 'form' && part.item?.type === 'form' && bought.includes(part.item.form);
    if (small || stands) {
      const mid = lo.map((n, k) => (n + hi[k]) / 2) as Vec;
      const near = segs.flatMap((seg) => { const inBox = (p: Vec) => p.map((n, k) => Math.max(lo[k], Math.min(hi[k], n))) as Vec; let best: { p: Vec; d: number } | null = null; for (let k = 0; k <= 24; k += 1) { const p = plus(seg.p, scaled(minus(seg.q, seg.p), k / 24)); const d = size(minus(p, inBox(p))); if (!best || d < best.d - 1e-6) best = { p, d }; } const way = minus(inBox(best!.p), best!.p); const d = size(way); return d <= (d > 1e-6 ? members[seg.n].reach(scaled(way, 1 / d)) : 0) + 4 ? [mark(seg, best!.p)] : []; });
      if (near.length) { for (const p of near) links.push([p, mid, 0]); if (lo[1] < lowest + 3) down.push(mid); if (!stands) boards.push({ id: part.id, lo, hi, kg: kgOf.get(part.id) ?? 0, ...facts }); continue; }
    }
    boards.push({ id: part.id, lo, hi, kg: kgOf.get(part.id) ?? 0, ...facts });
  }

  // ---- split into short beams, fine enough to see the sag between joints
  const beams: Beam[] = [];
  let whole = 0;
  const E = (m: Stuff) => rulesOf(m).E;
  const frameOf = (X: Vec, shape?: Shape): [Vec, Vec, Vec] => { let Y = shape && size(shape.U) > 0.5 ? minus(shape.U, scaled(X, dot(shape.U, X))) : ([0, 0, 0] as Vec); if (size(Y) < 1e-3) { const any: Vec = Math.abs(X[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; Y = minus(any, scaled(X, dot(any, X))); } Y = scaled(Y, 1 / size(Y)); return [X, Y, cross(X, Y)]; };
  const lineOf = new Map<number, number[]>(); // the nodes along each member, for putting loads on
  members.forEach((one, n) => {
    const along: number[] = [];
    marks[n].forEach((list) => {
      const stops = [...list].sort((a, b) => a[0] - b[0]);
      for (let k = 0; k + 1 < stops.length; k += 1) {
        const [[s, p], [e, q]] = [stops[k], stops[k + 1]];
        const parts = marks[n].length > 1 ? 1 : Math.max(1, Math.min(8, Math.ceil((e - s) / 120)));
        whole += 1;
        let from = spot(p);
        if (along[along.length - 1] !== from) along.push(from);
        for (let i = 1; i <= parts; i += 1) {
          const to = spot(i === parts ? q : plus(p, scaled(minus(q, p), i / parts)));
          const run = minus(nodes[to], nodes[from]);
          const long = size(run);
          if (long < 0.3 || to === from) continue;
          beams.push({ id: one.id, i: from, j: to, m: one.m, shape: one.shape, long, R: frameOf(scaled(run, 1 / long), one.shape), whole });
          along.push(to);
          from = to;
        }
      }
    });
    lineOf.set(n, along);
  });
  const stiff: Beam[] = links.flatMap(([a, b, area]): Beam[] => { const [i, j] = [spot(a), spot(b)]; const run = minus(nodes[j], nodes[i]); const long = size(run); if (i === j || long < 0.3) return []; const A = Math.max(area, 500) * 20; const I = A * 900; return [{ id: '', i, j, m: 'steel', shape: { A, Iy: I, Iz: I, J: I, cy: 1, cz: 1, U: [0, 0, 0], V: [0, 0, 0] }, long, R: frameOf(scaled(run, 1 / long)), whole: 0 }]; });
  const all = [...beams, ...stiff];
  if (nodes.length > 2600) return none('There are too many bars here to work out at once. Choose fewer, or hide some.');

  // ---- what it stands on
  const fixed = new Set<number>();
  const standing_ = load.held === 'floor' || load.held === 'bolted';
  if (standing_) { for (const p of down) fixed.add(spot(p)); members.forEach((one, n) => { for (const i of lineOf.get(n)!) if (nodes[i][1] - one.reach([0, -1, 0]) < lowest + 3 && (one.pts.length > 2 || ends(one, nodes[i]) || flatOn(one))) fixed.add(i); }); } else members.forEach((one, n) => {
    const sides: [Vec, (p: Vec) => number][] = [...(load.held === 'back' ? [[[0, 0, 1], (p: Vec) => deepest - p[2]] as [Vec, (p: Vec) => number]] : []), ...(load.held === 'left' || load.held === 'sides' ? [[[-1, 0, 0], (p: Vec) => p[0] - leftmost] as [Vec, (p: Vec) => number]] : []), ...(load.held === 'right' || load.held === 'sides' ? [[[1, 0, 0], (p: Vec) => rightmost - p[0]] as [Vec, (p: Vec) => number]] : [])];
    for (const i of lineOf.get(n)!) if (sides.some(([way, off]) => off(nodes[i]) - one.reach(way) < 3)) fixed.add(i);
  });
  if (!fixed.size) return none(standing_ ? 'Nothing stands on the floor.' : 'Nothing touches that side.');

  // ---- the load, shared out over what is under it
  const force = nodes.map((): Vec => [0, 0, 0]);
  const own = nodes.map((): Vec => [0, 0, 0]);
  const dir: Vec = load.way === 'down' ? [0, -1, 0] : load.way === 'side' ? [1, 0, 0] : [0, 0, 1];
  const push = (list: Vec[], i: number, by: Vec) => { list[i] = plus(list[i], by); };
  for (const one of beams) { const w = one.shape.A * one.long * stuff[one.m].kgPerM3 * 1e-9 * g; push(own, one.i, [0, -w / 2, 0]); push(own, one.j, [0, -w / 2, 0]); }
  const spans = new Map<string, number>(); // the widest stretch of each board with nothing under it
  const spread = (list: Vec[], box: (typeof boards)[number], newtons: number, way: Vec): boolean => { // each patch of a board leans on the bar nearest to it
    const under = beams.filter((beam) => !beam.id || [nodes[beam.i], nodes[beam.j]].every((p) => p.every((n, k) => n > box.lo[k] - 130 && n < box.hi[k] + 130))).flatMap((beam) => [beam.i, beam.j]);
    const near = [...new Set(under)].filter((i) => { const p = nodes[i]; const off = p.map((n, k) => (n < box.lo[k] ? box.lo[k] - n : n > box.hi[k] ? n - box.hi[k] : 0)) as Vec; const d = size(off); const n = beams.find((beam) => beam.i === i || beam.j === i)!; return d <= Math.max(n.shape.cy, n.shape.cz) * 1.45 + 4; });
    if (!near.length) return false;
    const thin = [0, 1, 2].reduce((best, k) => (box.hi[k] - box.lo[k] < box.hi[best] - box.lo[best] ? k : best), 0);
    const [a, b] = [0, 1, 2].filter((k) => k !== thin);
    const count = 24;
    const lines = beams.filter((beam) => near.includes(beam.i) && near.includes(beam.j)).map((beam): [P2, P2] => [beam.i, beam.j].map((n): P2 => [nodes[n][a], nodes[n][b]]) as [P2, P2]);
    let gap = 0;
    for (let i = 0; i < count; i += 1) for (let j = 0; j < count; j += 1) {
      const [x, y] = [box.lo[a] + ((i + 0.5) * (box.hi[a] - box.lo[a])) / count, box.lo[b] + ((j + 0.5) * (box.hi[b] - box.lo[b])) / count];
      let [best, d] = [near[0], Infinity];
      for (const n of near) { const far = Math.hypot(nodes[n][a] - x, nodes[n][b] - y); if (far < d) [best, d] = [n, far]; }
      push(list, best, scaled(way, newtons / count ** 2));
      gap = Math.max(gap, Math.min(d, ...lines.map(([p, q]) => offLine(p, q, [x, y]))));
    }
    spans.set(box.id, 2 * gap);
    return true;
  };
  for (const board of boards) if (board.kg) spread(own, board, board.kg * g, [0, -1, 0]);
  const wanted = load.ids.length ? load.ids : topOf(boards, members, load.way);
  type Target = { size: number; n?: number; board?: (typeof boards)[number] };
  const targets = wanted.flatMap((id): Target[] => { const n = members.findIndex((one) => one.id === id); const board = boards.find((one) => one.id === id); return n >= 0 ? [{ n, size: members[n].pts.slice(1).reduce((sum, q, k) => sum + size(minus(q, members[n].pts[k])), 0) }] : board ? [{ board, size: [0, 1, 2].map((k) => board.hi[k] - board.lo[k]).sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a * b, 1) / 100 }] : []; });
  const total = targets.reduce((sum, one) => sum + one.size, 0);
  let landed = 0;
  const carries = new Map<string, number>(); // N on each board
  for (const one of targets) {
    const newtons = (load.kg * g * one.size) / total;
    if (one.board) { carries.set(one.board.id, newtons); if (spread(force, one.board, newtons, dir)) landed += 1; continue; }
    const mine = beams.filter((beam) => beam.id === members[one.n!].id);
    const long = mine.reduce((sum, beam) => sum + beam.long, 0);
    for (const beam of mine) { const by = scaled(dir, (newtons * beam.long) / long / 2); push(force, beam.i, by); push(force, beam.j, by); }
    landed += 1;
  }
  if (!landed) return none('Nothing under that carries it. Choose the bars or board that take the load.');

  // ---- put together and solved
  const count = nodes.length;
  const next: Set<number>[] = nodes.map(() => new Set());
  for (const one of all) { next[one.i].add(one.j); next[one.j].add(one.i); }
  // Everything has to reach something held, or it would fall away.
  const seen = new Set<number>(fixed);
  const queue = [...fixed];
  while (queue.length) for (const n of next[queue.pop()!]) if (!seen.has(n)) { seen.add(n); queue.push(n); }
  const adrift = members.filter((_, n) => !seen.has(lineOf.get(n)![0]));
  const live = nodes.map((_, i) => seen.has(i));
  if (force.some((f, i) => !live[i] && size(f) > 0)) return none('What carries the load is not joined to what holds it up.');
  // Numbered outwards from one end, so what is joined is close together and the sum stays small.
  const order: number[] = [];
  const done = new Set<number>();
  const begin = [...seen].sort((a, b) => next[a].size - next[b].size);
  for (const start of begin) { if (done.has(start)) continue; const line = [start]; done.add(start); for (let k = 0; k < line.length; k += 1) for (const n of [...next[line[k]]].sort((a, b) => next[a].size - next[b].size)) if (!done.has(n)) { done.add(n); line.push(n); } order.push(...line); }
  order.reverse();
  const place = new Array<number>(count).fill(-1);
  order.forEach((n, i) => { place[n] = i; });
  const dofs = order.length * 6;
  const first = new Int32Array(dofs).map((_, i) => i);
  for (const one of all) { if (!live[one.i]) continue; const low = Math.min(place[one.i], place[one.j]) * 6; for (const n of [one.i, one.j]) for (let k = 0; k < 6; k += 1) first[place[n] * 6 + k] = Math.min(first[place[n] * 6 + k], low); }
  const starts = new Float64Array(dofs + 1);
  for (let i = 0; i < dofs; i += 1) starts[i + 1] = starts[i] + (i - first[i] + 1);
  if (starts[dofs] > 3e7) return none('There are too many bars here to work out at once. Choose fewer, or hide some.');
  const K = new Float64Array(starts[dofs]);
  const cell = (r: number, c: number) => starts[r] + c - first[r];
  const local = all.map((one) => stiffness(one, E(one.m)));
  all.forEach((one, n) => { if (!live[one.i]) return; const k = local[n].K; const ids = [one.i, one.j].flatMap((node) => [0, 1, 2, 3, 4, 5].map((d) => place[node] * 6 + d)); for (let r = 0; r < 12; r += 1) for (let c = 0; c < 12; c += 1) if (ids[c] <= ids[r]) K[cell(ids[r], ids[c])] += k[r * 12 + c]; });
  const big = 1e12;
  for (const n of fixed) for (let k = 0; k < 3; k += 1) { const d = place[n] * 6 + k; K[cell(d, d)] += big; }
  if (load.held !== 'floor') for (const n of fixed) for (let k = 3; k < 6; k += 1) { const d = place[n] * 6 + k; K[cell(d, d)] += big * 100; } // welded or bolted flat to a wall
  // Free to spin about its own line, a straight bar on two pins still has one answer, so a hair of stiffness is added everywhere.
  for (let i = 3; i < dofs; i += 6) for (let k = 0; k < 3; k += 1) K[cell(i + k, i + k)] += 10;
  for (let i = 0; i < dofs; i += 1) {
    const si = starts[i] - first[i];
    for (let j = first[i]; j < i; j += 1) { const sj = starts[j] - first[j]; let sum = K[si + j]; for (let k = Math.max(first[i], first[j]); k < j; k += 1) sum -= K[si + k] * K[sj + k]; K[si + j] = sum / K[sj + j]; }
    let diagonal = K[si + i];
    for (let k = first[i]; k < i; k += 1) diagonal -= K[si + k] ** 2;
    if (!(diagonal > 1e-9)) return none('Part of this can move freely, so it would fold up. Join it, or add a brace.');
    K[si + i] = Math.sqrt(diagonal);
  }
  const solve = (loads: Vec[]) => {
    const x = new Float64Array(dofs);
    loads.forEach((f, n) => { if (live[n]) for (let k = 0; k < 3; k += 1) x[place[n] * 6 + k] = f[k]; });
    for (let i = 0; i < dofs; i += 1) { const si = starts[i] - first[i]; let sum = x[i]; for (let k = first[i]; k < i; k += 1) sum -= K[si + k] * x[k]; x[i] = sum / K[si + i]; }
    for (let i = dofs - 1; i >= 0; i -= 1) { const si = starts[i] - first[i]; x[i] /= K[si + i]; for (let k = first[i]; k < i; k += 1) x[k] -= K[si + k] * x[i]; }
    return x;
  };
  const [byLoad, byOwn] = [solve(force), solve(own)];

  // ---- how hard each beam works, for itself and for each share of the load
  const inside = (x: Float64Array, n: number) => { const one = all[n]; const u = [one.i, one.j].flatMap((node) => { const s = place[node] * 6; return [0, 3].flatMap((d) => { const v: Vec = [x[s + d], x[s + d + 1], x[s + d + 2]]; return one.R.map((axis) => dot(axis, v)); }); }); return local[n].k.map((row) => row.reduce((sum, k, i) => sum + k * u[i], 0)); };
  const runs = new Map<number, number>();
  beams.forEach((one) => runs.set(one.whole, (runs.get(one.whole) ?? 0) + one.long));
  const stress = beams.map((one, n) => (live[one.i] ? { one, a: inside(byLoad, n), b: inside(byOwn, n) } : null)).filter((item): item is NonNullable<typeof item> => item !== null);
  const boardUse = new Map<string, number>();
  const working = (k: number) => {
    const use: Record<string, number> = Object.fromEntries([...boardUse].map(([id, n]) => [id, n * k]));
    for (const { one, a, b } of stress) {
      const { A, Iy, Iz, J, cy, cz } = one.shape;
      const f = a.map((n, i) => n * k + b[i]);
      const { allow } = rulesOf(one.m);
      let top = 0;
      for (const end of [0, 6]) {
        const bend = Math.abs(f[end] / A) + Math.abs((f[end + 5] * cz) / Iz) + Math.abs((f[end + 4] * cy) / Iy); // about the third axis it bends along the second, which is U
        const twist = Math.abs((f[end + 3] * Math.max(cy, cz)) / J) + (2 * Math.hypot(f[end + 1], f[end + 2])) / A;
        top = Math.max(top, Math.hypot(bend, Math.sqrt(3) * twist) / allow);
      }
      const squash = f[0]; // over 0 when it is squeezed
      if (squash > 0) { const crit = (Math.PI ** 2 * rulesOf(one.m).E * Math.min(Iy, Iz)) / runs.get(one.whole)! ** 2; const lean = Math.max(...[0, 6].map((end) => Math.abs((f[end + 5] * cz) / Iz) + Math.abs((f[end + 4] * cy) / Iy))) / allow; top = Math.max(top, (2 * squash) / crit + lean, squash / A / allow + lean); }
      use[one.id] = Math.max(use[one.id] ?? 0, top);
    }
    return use;
  };
  // A board between bars bends too. It is taken as a strip across its widest gap, which is on the careful side.
  let boardSag = 0;
  for (const board of boards) {
    const [span, newtons] = [spans.get(board.id), carries.get(board.id)];
    if (!span || !newtons || !board.t || span < board.t * 4) continue;
    const [a, b] = [0, 1, 2].map((k) => board.hi[k] - board.lo[k]).sort((x, y) => y - x);
    const { E: e, allow } = rulesOf(board.m);
    const q = newtons / (a * b);
    const dip = (5 * q * span ** 4 * 12) / (384 * e * board.t ** 3);
    // Wood and board go on sagging for years, so they are held to less.
    boardUse.set(board.id, Math.max((0.75 * q * span ** 2) / board.t ** 2 / allow, (dip * (isMetal(board.m) ? 1 : 1.5)) / (span / 200)));
    boardSag = Math.max(boardSag, dip);
  }
  const use = working(1);
  const peak = (k: number) => Math.max(...Object.values(working(k)));
  let [low, high] = [0, 1];
  if (peak(0) >= 1) high = 0; else { while (peak(high) < 1 && high < 1e4) { low = high; high *= 2; } for (let i = 0; i < 24; i += 1) { const mid = (low + high) / 2; if (peak(mid) < 1) low = mid; else high = mid; } }
  const worst = Object.entries(use).sort((a, b) => b[1] - a[1])[0];
  let [sag, sagOwn, sagLoad] = [0, 0, 0];
  for (const n of order) { const s = place[n] * 6; const far = (list: Float64Array[]) => Math.hypot(...[0, 1, 2].map((k) => list.reduce((sum, x) => sum + x[s + k], 0))); sag = Math.max(sag, far([byLoad, byOwn])); sagOwn = Math.max(sagOwn, far([byOwn])); sagLoad = Math.max(sagLoad, far([byLoad])); }
  const longest = Math.max(...drawing.span);
  if (sag > longest) return none(load.held === 'floor' ? 'It falls over. Bolt its feet down, or give it more depth.' : 'Part of this can move freely, so it would fold up. Join it, or add a brace.');
  sag += boardSag;
  // A foot that pulls up would leave the floor.
  let tips = false;
  if (load.held === 'floor') { const lift = new Map<number, number>([...fixed].map((n) => { const s = place[n] * 6 + 1; return [n, -(byLoad[s] + byOwn[s]) * big]; })); const total_ = [...lift.values()].reduce((a, b) => a + Math.abs(b), 0); tips = [...clumped(lift, nodes)].some((f) => f < -0.02 * total_); }
  return { use, worst: worst ? { id: worst[0], use: worst[1] } : null, sag, sagOk: sag <= longest / 200, most: load.kg * Math.max(0, Math.min(low, (longest / 200 - sagOwn) / (sagLoad || 1e-9))), tips, ...(adrift.length && adrift.length === members.length ? { why: 'Nothing here is held up.' } : {}) };
}
const flatOn = (one: Member) => Math.abs(one.pts[0][1] - one.pts[1][1]) < 1;
const ends = (one: Member, p: Vec) => [one.pts[0], one.pts[one.pts.length - 1]].some((q) => size(minus(p, q)) < 5);
// A foot is more than one point, and only the whole of it counts.
function* clumped(lift: Map<number, number>, nodes: Vec[]): Generator<number> { const left = new Map(lift); while (left.size) { const [[n]] = left; let sum = 0; for (const [other, f] of [...left]) if (size(minus(nodes[n], nodes[other])) < 150) { sum += f; left.delete(other); } yield sum; } }
// Without being told, the load goes on the widest boards that face it, or the highest bars.
function topOf(boards: { id: string; lo: number[]; hi: number[] }[], members: Member[], way: Way): string[] {
  const face = way === 'down' ? 1 : way === 'side' ? 0 : 2;
  const flat = way === 'down' ? boards.filter((one) => { const d = [0, 1, 2].map((k) => one.hi[k] - one.lo[k]); return d[face] === Math.min(...d) && Math.max(...d) > 200; }) : [];
  if (flat.length) return flat.map((one) => one.id);
  const high = (one: Member) => Math.max(...one.pts.map((p) => p[1]));
  const level = members.filter((one) => one.pts.length > 2 || Math.abs(one.pts[0][1] - one.pts[1][1]) < size(minus(one.pts[1], one.pts[0])) * 0.5);
  const from = level.length ? level : members;
  const top = Math.max(...from.map(high));
  return from.filter((one) => high(one) > top - 60).map((one) => one.id);
}

// One beam: how much force it takes to move each end, in its own directions (k) and in the drawing's (K).
function stiffness({ shape: { A, Iy, Iz, J }, long: L, R }: Beam, E: number): { k: number[][]; K: Float64Array } {
  const G = E / 2.6;
  const k = Array.from({ length: 12 }, () => new Array<number>(12).fill(0));
  const put = (i: number, j: number, n: number) => { k[i][j] = n; k[j][i] = n; };
  const [a, t] = [(E * A) / L, (G * J) / L];
  put(0, 0, a); put(6, 6, a); put(0, 6, -a); put(3, 3, t); put(9, 9, t); put(3, 9, -t);
  // Along its second direction, U, it bends by Iz. Along its third by Iy.
  for (const [I, v, r, s] of [[Iz, 1, 5, 1], [Iy, 2, 4, -1]] as const) {
    const [p, q, u, w] = [(12 * E * I) / L ** 3, ((6 * E * I) / L ** 2) * s, (4 * E * I) / L, (2 * E * I) / L];
    put(v, v, p); put(v + 6, v + 6, p); put(v, v + 6, -p); put(v, r, q); put(v, r + 6, q); put(v + 6, r, -q); put(v + 6, r + 6, -q); put(r, r, u); put(r + 6, r + 6, u); put(r, r + 6, w);
  }
  const K = new Float64Array(144);
  for (let bi = 0; bi < 4; bi += 1) for (let bj = 0; bj < 4; bj += 1) for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) { let sum = 0; for (let m = 0; m < 3; m += 1) for (let n = 0; n < 3; n += 1) sum += R[m][r] * k[bi * 3 + m][bj * 3 + n] * R[n][c]; K[(bi * 3 + r) * 12 + bj * 3 + c] = sum; }
  return { k, K };
}
