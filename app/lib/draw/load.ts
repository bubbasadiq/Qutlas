// How hard a design works under a load: every bar as a real beam, every plate and folded sheet as small triangles that stretch and bend, joined where they meet, standing on the floor or fixed to a wall.
// It covers bending, squashing, twisting, buckling and sag. Joints that have been chosen are checked too, in holding.ts. Everything else is taken to be welded or fixed as strongly as the pieces themselves. It does not cover knocks, wear or shaking.
import { bodyOf } from './body.ts';
import { bought } from './forms.ts';
import { meetsOf } from './joinery.ts';
import { tubes, worldAt, type Drawing, type FormItem } from './job.ts';
import { boltHolding, boltIn, checkJoints, shared, sizesFor, type Pulls, type Wall } from './holding.ts';
import { insideOf } from './mesh.ts';
import { flatOn as flatFor, meshAll, nearestOn, patchesOf, spotOn, type Patch } from './plates.ts';
import { profileOf } from './section.ts';
import { rulesOf } from './shop.ts';
import type { Loop } from './shapes.ts';
import { carried, mises, stressOf, triangle, type Made, type Six } from './shell.ts';
import { felt, landing, lastingIn, type Detail, type Life } from './shake.ts';
import { reachOf, standing, type Solid } from './solid.ts';
import { isMetal, stuff, type Stuff } from './stuff.ts';
import { cross, dot, minus, plus, scaled, size, type Vec } from './vec.ts';

export type Held = 'floor' | 'bolted' | 'back' | 'left' | 'right' | 'sides' | 'holes'; // floor: only standing on it. holes: by every hole but the largest
export type Way = 'down' | 'side' | 'front'; // side: pushed left to right. front: pushed from the front
export type Load = { kg: number; ids: string[]; way: Way; held: Held; on?: 'edge' | 'bore'; life?: Life; wall?: Wall }; // on: a load on the edge of a plate furthest from what holds it, or on its largest hole. life: when it does not just stand there
export type Result = {
  use: Record<string, number>; // how hard each piece works: 1 is all it should
  worst: { id: string; use: number } | null;
  sag: number; // the furthest anything moves, mm
  sagOk: boolean;
  most: number; // the load it takes, kg, before the hardest worked bar has done all it should
  tips: boolean; // a foot would lift
  buckles?: boolean; // the sheet gives way sideways before it is worked too hard
  skin?: { id: string; at: number[]; use: number[] }[]; // how hard each plate works from place to place: x, y, z of each spot, and its use
  held?: { key: string; use: number }[]; // how hard each chosen joint works, hardest first
  weld?: number; // the smallest fillet, all round, that would do wherever metal meets metal and no joint was chosen
  bolts?: { d: number | null; pull: number; side: number; n: number; need: number; into: Wall }; // what holds it to a wall or floor by its holes: the smallest that would do, or none, the hardest pull and slide on one, N, how many there are and how many it would take
  rings?: number; // how many times a second it shakes by itself, with the load on
  cracks?: boolean; // what stops it is cracking from being loaded again and again, not bending
  pulls?: Pulls[]; // what passes between each two pieces that touch
  solid?: true; // worked out all through, as a block
  notch?: true; // the hardest place is a sharp inside corner, which a little rounding would ease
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

// Two rows against two others at once: this is where nearly all the time goes.
function pairs(K: Float64Array, a: number, b: number, c: number, d: number, n: number, out: Float64Array) {
  let [ac, ad, bc, bd] = [0, 0, 0, 0];
  for (let k = 0; k < n; k += 1) { const x = K[a + k]; const y = K[b + k]; const z = K[c + k]; const w = K[d + k]; ac += x * z; ad += x * w; bc += y * z; bd += y * w; }
  out[0] = ac; out[1] = ad; out[2] = bc; out[3] = bd;
}
// Splits the sum into two triangles, in place (Cholesky), six rows at a time as every place has six ways to move. Rows start at `first`, and `row` is where each would begin if it were full.
function factored(K: Float64Array, first: Int32Array, row: Int32Array): boolean {
  const out = new Float64Array(4);
  for (let i = 0; i < first.length; i += 6) for (let j = first[i]; j <= i; j += 6) {
    const from = Math.max(first[i], first[j]);
    for (let r = 0; r < 6; r += 2) for (let c = 0; c < (i === j ? r + 2 : 6); c += 2) {
      const [a, b] = [row[i + r], row[i + r + 1]];
      pairs(K, a + from, b + from, row[j + c] + from, row[j + c + 1] + from, j - from, out);
      K[a + j + c] -= out[0]; K[b + j + c] -= out[2]; K[b + j + c + 1] -= out[3];
      if (i !== j || c < r) K[a + j + c + 1] -= out[1];
    }
    for (let r = 0; r < 6; r += 1) for (let c = 0; c < (i === j ? r + 1 : 6); c += 1) {
      const [a, b] = [row[i + r] + j, row[j + c] + j];
      let left = K[a + c];
      for (let k = 0; k < c; k += 1) left -= K[a + k] * K[b + k];
      if (i !== j || c < r) K[a + c] = left / K[b + c]; else if (left > 1e-9) K[a + c] = Math.sqrt(left); else return false;
    }
  }
  return true;
}
type P2 = [number, number];
const offLine = (p: P2, q: P2, [x, y]: P2) => { const [ux, uy] = [q[0] - p[0], q[1] - p[1]]; const k = Math.max(0, Math.min(1, ((x - p[0]) * ux + (y - p[1]) * uy) / (ux * ux + uy * uy || 1))); return Math.hypot(p[0] + ux * k - x, p[1] + uy * k - y); };
type Beam = { id: string; i: number; j: number; m: Stuff; shape: Shape; long: number; R: [Vec, Vec, Vec]; whole: number }; // whole: which straight run it is part of, for buckling
// The same, asked for from another thread.
export const loadWork = ({ drawing, load }: { drawing: Drawing; load: Load }): Result => loadOf(drawing, load);
export function loadOf(drawing: Drawing, load: Load): Result {
  if (load.held === 'floor' && load.life && !['often', 'knock'].includes(load.life)) return { use: {}, worst: null, sag: 0, sagOk: true, most: 0, tips: false, why: 'Shaken like this, it would walk across the floor. Bolt it down.' };
  const none = (why: string): Result => ({ use: {}, worst: null, sag: 0, sagOk: true, most: 0, tips: false, why });
  const members = membersOf(drawing);
  const named = new Set(members.map((one) => one.id));
  const sheet = (part: Drawing['parts'][number]) => part.kind === 'form' && part.item?.type === 'form' && (part.item.form === 'fold' || part.item.form === 'tray');
  const sidesOf = (id: string) => { const all = drawing.solids.filter((solid) => solid.part === id).map(reachOf); return [0, 1, 2].map((k) => Math.max(...all.map((one) => one.hi[k])) - Math.min(...all.map((one) => one.lo[k]))).sort((a, b) => b - a); };
  const joining = (id: string) => { const [long, wide] = sidesOf(id); return long <= 420 || (wide <= 200 && long <= 1500); }; // small, or a long strip like the back of a row of hooks
  // Among bars, a deck is taken as strips between them, which is quick and careful. The plates that join things, and folded sheet, are worked out in full.
  const plates = drawing.parts.filter((part) => !named.has(part.id) && (sheet(part) || (part.kind === 'board' && (!members.length || (joining(part.id) && isMetal((drawing.solids.find((solid) => solid.part === part.id)?.material ?? 'panel') as Stuff))))));
  const whole_ = new Set((members.length && plates.length > 24 ? plates.filter(sheet).slice(0, 12) : plates).map((part) => part.id));
  const { patches, folds } = patchesOf(drawing, (part) => whole_.has(part.id));
  const soft = drawing.parts.find((part) => part.item?.type === 'form' && part.item.form === 'flex' && ((!members.length && !patches.length) || load.ids.includes(part.id)));
  if (soft) return none(`${soft.label} bends, so it cannot carry a load. Put a frame behind it and load that.`);
  if (!members.length && !patches.length) return none('A load works on bars, plates and folded sheet. There are none here.');
  const shelled = new Set(patches.map((one) => one.id));
  const lowest = Math.min(...drawing.solids.flatMap((solid) => reachOf(solid).lo[1]));
  const deepest = Math.max(...drawing.solids.flatMap((solid) => reachOf(solid).hi[2]));
  const [leftmost, rightmost] = [Math.min(...drawing.solids.map((solid) => reachOf(solid).lo[0])), Math.max(...drawing.solids.map((solid) => reachOf(solid).hi[0]))];

  // ---- places along each bar that matter: its ends, and where others meet it
  const nodes: Vec[] = [];
  const at = new Map<string, number>();
  // Each piece has places of its own, even where two run through each other, so that what passes between them can be told.
  const spot = (p: Vec, owner: string) => { const key = `${owner}|${p.map((n) => Math.round(n * 2)).join()}`; const found = at.get(key); if (found !== undefined) return found; at.set(key, nodes.length); nodes.push(p); return nodes.length - 1; };
  const marks: Map<number, Vec>[][] = members.map((one) => one.pts.slice(1).map(() => new Map()));
  const segs = members.flatMap((one, n) => one.pts.slice(1).map((q, k) => ({ n, k, p: one.pts[k], q })));
  const mark = (seg: (typeof segs)[number], p: Vec) => { const long = size(minus(seg.q, seg.p)); const along = dot(minus(p, seg.p), minus(seg.q, seg.p)) / long; const list = marks[seg.n][seg.k]; const near = along < Math.min(4, long / 2) ? 0 : along > long - 4 ? long : [...list.keys()].find((one) => Math.abs(one - along) < 4) ?? along; const found = list.get(near); if (found) return found; const place = plus(seg.p, scaled(minus(seg.q, seg.p), near / long)); list.set(near, place); return place; };
  for (const seg of segs) { mark(seg, seg.p); mark(seg, seg.q); }
  const links: { p: Vec; a: string; q: Vec; b: string; area: number }[] = [];
  const touch = (a: (typeof segs)[number], b: (typeof segs)[number], p: Vec, q: Vec) => {
    const way = minus(q, p);
    const d = size(way);
    const unit: Vec = d > 1e-6 ? scaled(way, 1 / d) : [0, 1, 0];
    if (d > 1e-6 && d > members[a.n].reach(unit) + members[b.n].reach(unit) + 3) return;
    links.push({ p: mark(a, p), a: members[a.n].id, q: mark(b, q), b: members[b.n].id, area: Math.max(members[a.n].shape.A, members[b.n].shape.A) });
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

  // Two rails that meet at a post also touch each other along one corner. Nobody joins them there, so what they carry goes through the post.
  const met_ = new Map<string, Set<string>>();
  for (const { a, b } of links) for (const [x, y] of [[a, b], [b, a]]) met_.set(x, (met_.get(x) ?? new Set()).add(y));
  if (links.length < 1500) for (const [i, { p, a, b }] of [...links.entries()].reverse()) {
    const shared = [...met_.get(a)!].filter((c) => met_.get(b)!.has(c) && links.some((one) => [one.a, one.b].every((id) => id === a || id === c) && size(minus(one.p, p)) < 200));
    if (shared.length && meetsOf(drawing, a, b).every((meet) => meet.how === 'corner')) { links.splice(i, 1); if (!links.some((one) => (one.a === a && one.b === b) || (one.a === b && one.b === a))) { met_.get(a)!.delete(b); met_.get(b)!.delete(a); } }
  }

  // Where a bar lies on a plate or runs into one: at both ends of the stretch they share, and every so often between.
  const met: { n: number; p: Vec; patch: Patch }[] = [];
  const boxes = patches.map((one) => { const all = one.rings[0].map((p) => spotOn(one, p)); return { lo: [0, 1, 2].map((k) => Math.min(...all.map((p) => p[k]))), hi: [0, 1, 2].map((k) => Math.max(...all.map((p) => p[k]))) }; });
  const onto = (one: Patch, p: Vec): Vec => { const q = flatFor(one, p); if (insideOf(one.rings, q)) return spotOn(one, q); let [best, d] = [q, Infinity]; for (const ring of one.rings) ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; const [ux, uy] = [b[0] - a[0], b[1] - a[1]]; const k = Math.max(0, Math.min(1, ((q[0] - a[0]) * ux + (q[1] - a[1]) * uy) / (ux * ux + uy * uy || 1))); const spot_: [number, number] = [a[0] + ux * k, a[1] + uy * k]; const far = Math.hypot(spot_[0] - q[0], spot_[1] - q[1]); if (far < d) [best, d] = [spot_, far]; }); return spotOn(one, best); };
  patches.forEach((patch, n) => segs.forEach((seg) => {
    const room = Math.hypot(members[seg.n].shape.cy, members[seg.n].shape.cz) + patch.t + 5;
    if ([0, 1, 2].some((k) => Math.min(seg.p[k], seg.q[k]) - room > boxes[n].hi[k] || Math.max(seg.p[k], seg.q[k]) + room < boxes[n].lo[k])) return;
    const long = size(minus(seg.q, seg.p));
    const steps = Math.max(12, Math.min(200, Math.ceil(long / 15)));
    let last = -Infinity;
    let end: Vec | null = null;
    for (let k = 0; k <= steps + 1; k += 1) {
      const p = k <= steps ? plus(seg.p, scaled(minus(seg.q, seg.p), k / steps)) : seg.q;
      const way = minus(onto(patch, p), p);
      const d = size(way);
      const touches = k <= steps && d <= (d > 1e-6 ? members[seg.n].reach(scaled(way, 1 / d)) + Math.abs(dot(way, patch.N) / d) * (patch.t / 2) : 0) + 2.5;
      if (touches) { if (((k * long) / steps) - last >= 110) { met.push({ n: seg.n, p: mark(seg, p), patch }); last = (k * long) / steps; end = null; } else end = p; } else { if (end) met.push({ n: seg.n, p: mark(seg, end), patch }); end = null; }
    }
  }));

  // ---- plates, brackets and bought things that hold bars together, and what stands on the floor
  const down: { p: Vec; id: string }[] = [];
  const boards: { id: string; lo: number[]; hi: number[]; kg: number; m: Stuff; t: number }[] = [];
  const hubs: { p: Vec; id: string; patch: Patch; lo: number[]; hi: number[] }[] = [];
  const kgOf = new Map<string, number>();
  for (const piece of drawing.pieces) { const mine = [...new Set(drawing.solids.filter((solid) => solid.piece === piece.key && solid.part).map((solid) => solid.part!))]; for (const id of mine) kgOf.set(id, piece.kg); }
  for (const part of drawing.parts) {
    if (named.has(part.id) || shelled.has(part.id)) continue;
    const mine = drawing.solids.filter((solid) => solid.part === part.id && solid.material !== 'panel');
    if (!mine.length) continue;
    const ends = mine.map(reachOf);
    const lo = [0, 1, 2].map((k) => Math.min(...ends.map((one) => one.lo[k])));
    const hi = [0, 1, 2].map((k) => Math.max(...ends.map((one) => one.hi[k])));
    const facts = { m: (part.label === 'Slat' && mine[0].material === 'wood' ? 'pine' : mine[0].material) as Stuff, // slats are softwood, along the grain
      t: part.kind === 'board' ? part.t : 0 };
    const small = Math.max(...hi.map((n, k) => n - lo[k])) <= 420;
    const stands = part.kind === 'form' && part.item?.type === 'form' && (bought.includes(part.item.form) || part.item.form === 'flex'); // a board that bends carries nothing
    if (small || stands) {
      const mid = lo.map((n, k) => (n + hi[k]) / 2) as Vec;
      const near = segs.flatMap((seg) => { const inBox = (p: Vec) => p.map((n, k) => Math.max(lo[k], Math.min(hi[k], n))) as Vec; let best: { p: Vec; d: number } | null = null; for (let k = 0; k <= 24; k += 1) { const p = plus(seg.p, scaled(minus(seg.q, seg.p), k / 24)); const d = size(minus(p, inBox(p))); if (!best || d < best.d - 1e-6) best = { p, d }; } const way = minus(inBox(best!.p), best!.p); const d = size(way); return d <= (d > 1e-6 ? members[seg.n].reach(scaled(way, 1 / d)) : 0) + 4 ? [{ p: mark(seg, best!.p), id: members[seg.n].id }] : []; });
      const under = patches.filter((patch) => { const held_ = mid.map((n, k) => (Math.abs(patch.N[k]) > 0.9 ? patch.o[k] : n)) as Vec; const p = onto(patch, held_); return p.every((n, k) => n > lo[k] - 3 - patch.t / 2 && n < hi[k] + 3 + patch.t / 2); });
      for (const patch of under) hubs.push({ p: mid, id: part.id, patch, lo, hi });
      if (near.length || under.length) { for (const { p, id } of near) links.push({ p, a: id, q: mid, b: part.id, area: 0 }); if (lo[1] < lowest + 3) down.push({ p: mid, id: part.id }); if (!stands) boards.push({ id: part.id, lo, hi, kg: kgOf.get(part.id) ?? 0, ...facts }); continue; }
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
        let from = spot(p, one.id);
        if (along[along.length - 1] !== from) along.push(from);
        for (let i = 1; i <= parts; i += 1) {
          const to = spot(i === parts ? q : plus(p, scaled(minus(q, p), i / parts)), one.id);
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
  // ---- the plates as triangles, with a corner wherever something meets them
  meshAll(patches, [...met.map(({ p, patch }) => onto(patch, p)), ...hubs.map(({ p, patch }) => onto(patch, p))], Math.min(members.length || load.held === 'floor' ? 640 : 900, Math.max(420, patches.length * 70)));
  type Bit = { n: number[]; K: Float64Array };
  const bits: Bit[] = [];
  const faces: { patch: number; made: Made }[][] = patches.map(() => []);
  const skin: { patch: Patch; n: [number, number, number]; made: Made }[] = [];
  patches.forEach((one, at_) => {
    one.nodes = one.at.map((p) => { nodes.push(spotOn(one, p)); return nodes.length - 1; });
    const { E: e } = rulesOf(one.m);
    for (const v of one.tris) { const n = v.map((i) => one.nodes[i]) as [number, number, number]; const made = triangle(n.map((i) => nodes[i]) as [Vec, Vec, Vec], { E: e * one.solid, nu: 0.3, t: one.t }, one.U); bits.push({ n, K: made.K }); skin.push({ patch: one, n, made }); faces[at_].push({ patch: at_, made }); }
  });
  const between: { a: string; b: string; n: number; bit?: number; beam?: number }[] = []; // what joins two different pieces. n: the place on the first
  const tie = (from: number, on: number[], share: number[], a = '', b = '') => { if (on.includes(from)) return; if (a !== b) between.push({ a, b, n: from, bit: bits.length }); bits.push({ n: [from, ...on], K: carried(nodes[from], on.map((n) => nodes[n]), share, 1e9) }); };
  const tieTo = (from: number, one: Patch, near: NonNullable<ReturnType<typeof nearestOn>>, a = one.id) => { const keep = one.tris[near.tri].map((v, i) => [one.nodes[v], near.share[i]]).filter(([, w]) => w > 1e-6); tie(from, keep.map(([n]) => n), keep.map(([, w]) => w), a, one.id); };
  // A bend: the edge on one side of it is carried by the edge on the other.
  for (const [a, b] of folds) {
    const edge = ([from, to]: [Patch, Patch]) => { const all = from.nodes.map((n) => ({ n, near: nearestOn(to, nodes[n])! })).filter(({ near }) => near); const least = Math.min(...all.map(({ near }) => near.d)); return { to, all: all.filter(({ near }) => near.d < least + 0.3) }; };
    const [one, two] = [edge([patches[a], patches[b]]), edge([patches[b], patches[a]])];
    const best = one.all.length >= two.all.length ? one : two;
    for (const { n, near } of best.all) tieTo(n, best.to, near);
  }
  // Two plates that touch.
  patches.forEach((a, i) => patches.forEach((b, j) => {
    if (j <= i || a.id === b.id) return;
    const room = (a.t + b.t) / 2 + 2;
    if ([0, 1, 2].some((k) => boxes[i].lo[k] - room > boxes[j].hi[k] || boxes[j].lo[k] - room > boxes[i].hi[k])) return;
    const touching = ([from, to, box]: [Patch, Patch, (typeof boxes)[number]]) => ({ to, all: from.nodes.flatMap((n) => { if (nodes[n].some((x, k) => x < box.lo[k] - room || x > box.hi[k] + room)) return []; const near = nearestOn(to, nodes[n]); if (!near) return []; const way = minus(near.spot, nodes[n]); return near.d <= (near.d > 1e-6 ? (Math.abs(dot(way, from.N)) * from.t + Math.abs(dot(way, to.N)) * to.t) / near.d / 2 : 0) + 1.6 ? [{ n, near }] : []; }) });
    const [one, two] = [touching([a, b, boxes[j]]), touching([b, a, boxes[i]])];
    const best = one.all.length >= two.all.length ? one : two;
    for (const { n, near } of best.all) tieTo(n, best.to, near, best.to === a ? b.id : a.id);
  }));
  // A bar on a plate holds all of the plate under it.
  const holdTo = (hub: number, id: string, one: Patch, covers: (way: Vec) => boolean) => { const mine = one.nodes.filter((n) => covers(minus(nodes[n], nodes[hub]))); if (mine.length) for (const n of mine) tie(n, [hub], [1], one.id, id); else { const near = nearestOn(one, nodes[hub]); if (near) tieTo(hub, one, near, id); } };
  for (const { n, p, patch } of met) { const { reach } = members[n]; const flat = [patch.U, patch.V]; holdTo(spot(p, members[n].id), members[n].id, patch, (way) => flat.every((U) => Math.abs(dot(way, U)) <= Math.max(6, reach(U) + 1)) && size(minus(way, scaled(patch.N, dot(way, patch.N)))) <= reach(scaled(way, 1 / (size(way) || 1))) + Math.hypot(...flat.map(reach)) + 8); }
  for (const { p, id, patch, lo, hi } of hubs) { const mid = p; holdTo(spot(p, id), id, patch, (way) => [patch.U, patch.V].every((U) => way.every((x, k) => Math.abs(U[k]) < 0.5 || (mid[k] + x > lo[k] - 1 && mid[k] + x < hi[k] + 1)))); }
  let stiffCount = 0;
  const stiff: Beam[] = links.flatMap(({ p, a, q, b, area }): Beam[] => { const [i, j] = [spot(p, a), spot(q, b)]; const run = minus(nodes[j], nodes[i]); const long = size(run); if (i === j) return []; if (long < 0.3) { tie(i, [j], [1], a, b); return []; } between.push({ a, b, n: i, beam: beams.length + stiffCount }); stiffCount += 1; const A = Math.max(area, 500) * 20; const I = A * 900; return [{ id: '', i, j, m: 'steel', shape: { A, Iy: I, Iz: I, J: I, cy: 1, cz: 1, U: [0, 0, 0], V: [0, 0, 0] }, long, R: frameOf(scaled(run, 1 / long)), whole: 0 }]; });
  const all = [...beams, ...stiff];
  if (nodes.length > 3400) return none('There are too many pieces here to work out at once. Choose fewer, or hide some.');

  // ---- what it stands on
  const fixed = new Set<number>();
  const loose = new Set<number>(); // held in place but free to turn, like metal under a bolt head
  const against: { n: number; axis: number; way: number; grips: boolean }[] = []; // resting on the floor or a wall, which can push but not pull
  const rim = (one: Patch, k: number) => { const { c, small, ring } = one.openings[k]; const at_ = small ? one.at.reduce((best, p, i) => (Math.hypot(p[0] - c[0], p[1] - c[1]) < Math.hypot(one.at[best][0] - c[0], one.at[best][1] - c[1]) ? i : best), 0) : -1; return one.nodes.filter((_, i) => (small ? i === at_ : one.ring[i] === ring)); };
  const holes = patches.flatMap((one) => one.openings.map((opening, k) => ({ one, k, r: opening.r, small: opening.small })));
  const bore = holes.length ? holes.reduce((best, item) => (item.r > best.r + 0.01 ? item : best)) : null;
  const bolted = new Map<Patch, { r: number; p: Vec }[]>();
  const bolt = (item: (typeof holes)[number]) => { bolted.set(item.one, [...(bolted.get(item.one) ?? []), { r: item.r, p: spotOn(item.one, item.one.openings[item.k].c) }]); for (const n of rim(item.one, item.k)) { fixed.add(n); if (!item.small) loose.add(n); } };
  // A side of the drawing that holds it, and every plate that lies on it or meets it.
  const lean = (axis: number, way: number, level: number) => patches.forEach((one) => {
    const flat = Math.abs(one.N[axis]) > 0.99;
    const off = (n: number) => (level - nodes[n][axis]) * way - (Math.abs(one.N[axis]) * one.t) / 2;
    if (flat) {
      if (off(one.nodes[0]) > 3) return;
      const bolts = load.held === 'floor' ? [] : holes.filter((item) => item.one === one);
      bolts.forEach(bolt);
      for (const n of one.nodes) if (load.held === 'floor' || bolts.length) against.push({ n, axis, way, grips: load.held === 'floor' }); else fixed.add(n);
    } else for (const n of one.nodes) if (off(n) < 1.5) { if (load.held === 'floor') against.push({ n, axis, way, grips: true }); else fixed.add(n); }
  });
  if (load.held === 'holes') holes.filter((item) => item !== bore || holes.length < 2).forEach(bolt);
  if (load.held === 'floor' || load.held === 'bolted') lean(1, -1, lowest);
  if (load.held === 'back') lean(2, 1, deepest);
  if (load.held === 'left' || load.held === 'sides') lean(0, -1, leftmost);
  if (load.held === 'right' || load.held === 'sides') lean(0, 1, rightmost);
  const standing_ = load.held === 'floor' || load.held === 'bolted';
  if (load.held === 'holes') { /* done above */ } else if (standing_) { for (const { p, id } of down) fixed.add(spot(p, id)); members.forEach((one, n) => { for (const i of lineOf.get(n)!) if (nodes[i][1] - one.reach([0, -1, 0]) < lowest + 3 && (one.pts.length > 2 || ends(one, nodes[i]) || flatOn(one))) fixed.add(i); }); } else members.forEach((one, n) => {
    const sides: [Vec, (p: Vec) => number][] = [...(load.held === 'back' ? [[[0, 0, 1], (p: Vec) => deepest - p[2]] as [Vec, (p: Vec) => number]] : []), ...(load.held === 'left' || load.held === 'sides' ? [[[-1, 0, 0], (p: Vec) => p[0] - leftmost] as [Vec, (p: Vec) => number]] : []), ...(load.held === 'right' || load.held === 'sides' ? [[[1, 0, 0], (p: Vec) => rightmost - p[0]] as [Vec, (p: Vec) => number]] : [])];
    for (const i of lineOf.get(n)!) if (sides.some(([way, off]) => off(nodes[i]) - one.reach(way) < 3)) fixed.add(i);
  });
  if (!fixed.size && !against.length) return none(load.held === 'holes' ? 'There are no holes to hold it by.' : standing_ ? 'Nothing stands on the floor.' : 'Nothing touches that side.');

  // ---- the load, shared out over what is under it
  const force = nodes.map((): Vec => [0, 0, 0]);
  const own = nodes.map((): Vec => [0, 0, 0]);
  const dir: Vec = load.way === 'down' ? [0, -1, 0] : load.way === 'side' ? [1, 0, 0] : [0, 0, 1];
  const push = (list: Vec[], i: number, by: Vec) => { list[i] = plus(list[i], by); };
  for (const one of beams) { const w = one.shape.A * one.long * stuff[one.m].kgPerM3 * 1e-9 * g; push(own, one.i, [0, -w / 2, 0]); push(own, one.j, [0, -w / 2, 0]); }
  for (const { patch, n, made } of skin) for (const i of n) push(own, i, [0, (-made.area * patch.t * stuff[patch.m].kgPerM3 * 1e-9 * g * patch.solid) / 3, 0]);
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
  // Which flat parts of a plate a load lies on: the ones that face it.
  const facing = (all: Patch[]) => { const level = all.filter((one) => Math.abs(dot(one.N, dir)) > 0.7); const most = Math.max(...level.map((one) => one.area)); return level.length ? level.filter((one) => one.area > most * 0.3) : all; };
  const heldAt = [...fixed, ...against.map(({ n }) => n)];
  const line = () => { // the straight edge furthest from what holds it
    let [best, d]: [{ one: Patch; i: number } | null, number] = [null, -1];
    const away = (n: number) => Math.min(...heldAt.map((h) => size(minus(nodes[h], nodes[n]))));
    for (const one of patches) one.nodes.forEach((n, i) => { if (one.ring[i] !== 0) return; const far = away(n); if (far > d + 0.01) [best, d] = [{ one, i }, far]; });
    if (!best) return [];
    const { one, i } = best as { one: Patch; i: number };
    const rimmed = one.at.map((_, k) => k).filter((k) => one.ring[k] === 0);
    const [x, y] = one.at[i];
    const edges = rimmed.filter((k) => k !== i).map((k) => { const [ux, uy] = [one.at[k][0] - x, one.at[k][1] - y]; const long = Math.hypot(ux, uy); const side = rimmed.map((q) => ((one.at[q][0] - x) * uy - (one.at[q][1] - y) * ux) / long); if (!(side.every((s_) => s_ < 0.05) || side.every((s_) => s_ > -0.05))) return null; const on = rimmed.filter((_, q) => Math.abs(side[q]) < 0.05); return { on, far: on.reduce((sum, q) => sum + away(one.nodes[q]), 0) / on.length }; }).filter((item): item is NonNullable<typeof item> => item !== null).sort((a, b) => b.far - a.far || b.on.length - a.on.length);
    return (edges[0]?.on ?? [i]).map((k) => one.nodes[k]);
  };
  const spotted = load.on && patches.length ? (load.on === 'bore' ? (bore ? rim(bore.one, bore.k) : []) : line()) : [];
  const flats = members.length ? patches.flatMap((one, i) => (boxes[i].lo[1] > lowest + one.t + 3 ? [{ id: one.id, lo: boxes[i].lo, hi: boxes[i].hi }] : [])).filter((one) => [0, 1, 2].filter((k) => one.hi[k] - one.lo[k] > 1).length < 3) : [];
  const lying = (id: string) => facing(patches.filter((one) => one.id === id));
  const upper = () => { const all = facing(patches); const mid = (one: Patch) => one.nodes.reduce((sum, n) => sum + nodes[n][1], 0) / one.nodes.length; const top = Math.max(...all.map(mid)); return load.way === 'down' ? all.filter((one) => mid(one) > top - 30) : all; };
  const wanted = load.ids.length ? load.ids : spotted.length || !members.length ? [] : topOf([...boards, ...flats], members, load.way);
  type Target = { size: number; n?: number; board?: (typeof boards)[number]; lies?: Patch[] };
  const targets = spotted.length ? [] : !wanted.length ? (patches.length ? [{ lies: upper(), size: 1 }] : []) as Target[] : [...new Set(wanted)].flatMap((id): Target[] => { if (shelled.has(id)) { const lies = lying(id); return [{ lies, size: lies.reduce((sum, one) => sum + one.area, 0) / 100 }]; } const n = members.findIndex((one) => one.id === id); const board = boards.find((one) => one.id === id); return n >= 0 ? [{ n, size: members[n].pts.slice(1).reduce((sum, q, k) => sum + size(minus(q, members[n].pts[k])), 0) }] : board ? [{ board, size: [0, 1, 2].map((k) => board.hi[k] - board.lo[k]).sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a * b, 1) / 100 }] : []; });
  const total = targets.reduce((sum, one) => sum + one.size, 0);
  let landed = 0;
  if (spotted.length) { // shared along the line by how much of it is nearest each point
    const [a] = spotted;
    const end = spotted.reduce((best, n) => (size(minus(nodes[n], nodes[a])) > size(minus(nodes[best], nodes[a])) ? n : best), a);
    const run = minus(nodes[end], nodes[a]);
    const along = load.on === 'edge' && size(run) > 1 ? spotted.map((n) => ({ n, s: dot(minus(nodes[n], nodes[a]), run) / size(run) })).sort((p, q) => p.s - q.s) : spotted.map((n) => ({ n, s: 0 }));
    const share = along.map(({ s }, i) => (load.on === 'edge' && along.length > 1 ? ((along[i + 1]?.s ?? s) - (along[i - 1]?.s ?? s)) / 2 : 1));
    const all_ = share.reduce((p, q) => p + q, 0);
    along.forEach(({ n }, i) => push(force, n, scaled(dir, (load.kg * g * share[i]) / all_)));
    landed = 1;
  }
  const carries = new Map<string, number>(); // N on each board
  for (const one of targets) {
    const newtons = (load.kg * g * one.size) / total;
    if (one.lies) { const mine = skin.filter(({ patch }) => one.lies!.includes(patch)); const area = mine.reduce((sum, { made }) => sum + made.area, 0); for (const { n, made } of mine) for (const i of n) push(force, i, scaled(dir, (newtons * made.area) / area / 3)); landed += 1; continue; }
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
  for (const { n } of bits) for (const a of n) for (const b of n) if (a !== b) next[a].add(b);
  // Everything has to reach something held, or it would fall away.
  const seen = new Set<number>([...fixed, ...against.map(({ n }) => n)]);
  const queue = [...seen];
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
  for (const { n } of bits) { if (!live[n[0]]) continue; const low = Math.min(...n.map((i) => place[i])) * 6; for (const i of n) for (let k = 0; k < 6; k += 1) first[place[i] * 6 + k] = Math.min(first[place[i] * 6 + k], low); }
  const starts = new Float64Array(dofs + 1);
  for (let i = 0; i < dofs; i += 1) starts[i + 1] = starts[i] + (i - first[i] + 1);
  if (starts[dofs] > 3e7) return none('There are too many pieces here to work out at once. Choose fewer, or hide some.');
  let K = new Float64Array(starts[dofs]);
  const cell = (r: number, c: number) => starts[r] + c - first[r];
  const local = all.map((one) => stiffness(one, E(one.m)));
  all.forEach((one, n) => { if (!live[one.i]) return; const k = local[n].K; const ids = [one.i, one.j].flatMap((node) => [0, 1, 2, 3, 4, 5].map((d) => place[node] * 6 + d)); for (let r = 0; r < 12; r += 1) for (let c = 0; c < 12; c += 1) if (ids[c] <= ids[r]) K[cell(ids[r], ids[c])] += k[r * 12 + c]; });
  for (const { n, K: k } of bits) { if (!live[n[0]]) continue; const ids = n.flatMap((node) => [0, 1, 2, 3, 4, 5].map((d) => place[node] * 6 + d)); const w = ids.length; for (let r = 0; r < w; r += 1) for (let c = 0; c < w; c += 1) if (ids[c] <= ids[r]) K[cell(ids[r], ids[c])] += k[r * w + c]; }
  const big = 1e12;
  for (const n of fixed) for (let k = 0; k < 3; k += 1) { const d = place[n] * 6 + k; K[cell(d, d)] += big; }
  if (load.held !== 'floor') for (const n of fixed) if (!loose.has(n)) for (let k = 3; k < 6; k += 1) { const d = place[n] * 6 + k; K[cell(d, d)] += big * 100; } // welded or bolted flat to a wall
  // Free to spin about its own line, a straight bar on two pins still has one answer, so a hair of stiffness is added everywhere.
  for (let i = 3; i < dofs; i += 6) for (let k = 0; k < 3; k += 1) K[cell(i + k, i + k)] += 10;
  const row = Int32Array.from(starts.subarray(0, dofs), (from, i) => from - first[i]);
  const spread_ = (loads: Vec[]) => { const x = new Float64Array(dofs); loads.forEach((f, n) => { if (live[n]) for (let k = 0; k < 3; k += 1) x[place[n] * 6 + k] = f[k]; }); return x; };
  const solve = (x: Float64Array) => {
    for (let i = 0; i < dofs; i += 1) { const si = row[i]; let sum = x[i]; for (let k = first[i]; k < i; k += 1) sum -= K[si + k] * x[k]; x[i] = sum / K[si + i]; }
    for (let i = dofs - 1; i >= 0; i -= 1) { const si = row[i]; x[i] /= K[si + i]; for (let k = first[i]; k < i; k += 1) x[k] -= K[si + k] * x[i]; }
    return x;
  };
  // Standing on plates, it stays up while the weight of it all still comes down inside its feet.
  let steady = Infinity; // how many times the load it takes to tip it
  if (load.held === 'floor' && against.length) {
    const feet = [...fixed, ...against.map(({ n }) => n)].map((n): P2 => [nodes[n][0], nodes[n][2]]);
    const sum = (list: Vec[]) => list.reduce(([d, x, z], [fx, fy, fz], n) => { const [px, py, pz] = nodes[n]; return [d - fy, x - px * fy + (py - lowest) * fx, z - pz * fy + (py - lowest) * fz]; }, [0, 0, 0]);
    const [a, b] = [sum(force), sum(own)];
    // Inside, if no line through its feet has all of them on the other side.
    const ways = Array.from({ length: 72 }, (_, i) => [Math.cos((i * Math.PI) / 36), Math.sin((i * Math.PI) / 36)]);
    const reach = ways.map(([u, v]) => Math.max(...feet.map(([x, z]) => x * u + z * v)));
    const stays = (k: number) => { const [d, x, z] = a.map((one, i) => one * k + b[i]); return d > 0 && ways.every(([u, v], i) => (x / d) * u + (z / d) * v < reach[i] + 0.01); };
    if (!stays(1)) return none('It falls over. Bolt it down, or give it more depth.');
    if (!stays(1e4)) { let [low, high] = [1, 1e4]; for (let i = 0; i < 40; i += 1) { const mid = Math.sqrt(low * high); if (stays(mid)) low = mid; else high = mid; } steady = low; }
  }

  // What rests on the floor or a wall is let go where it would pull, and caught where it would go through, until neither happens.
  const plain = against.length ? K.slice() : K;
  let holding = new Set(load.held === 'floor' ? against.map((_, i) => i) : []); // bolts hold it by themselves, so the wall is added where it is pressed, which settles far sooner
  let pressed = holding; // what was pressing when it was last worked out
  let [byLoad, byOwn]: Float64Array[] = [new Float64Array(0), new Float64Array(0)];
  let moved = 0;
  for (let go = 0; go < 24; go += 1) {
    pressed = holding;
    if (against.length) { if (go) K = plain.slice(); against.forEach(({ n, axis, grips }, i) => { if (holding.has(i) && !fixed.has(n)) for (let k = 0; k < 3; k += 1) if (k === axis || grips) { const d = place[n] * 6 + k; K[cell(d, d)] += big / 100; } }); }
    if (!factored(K, first, row)) return none(load.held === 'floor' && against.length ? 'It falls over. Bolt it down, or give it more depth.' : 'Part of this can move freely, so it would fold up. Join it, or add a brace.');
    [byLoad, byOwn] = [solve(spread_(force)), solve(spread_(own))];
    const now = new Set(against.flatMap(({ n, axis, way }, i) => ((byLoad[place[n] * 6 + axis] + byOwn[place[n] * 6 + axis]) * way > (holding.has(i) ? -1e-13 : 1e-7) ? [i] : [])));
    const changed = [...now].filter((i) => !holding.has(i)).length + [...holding].filter((i) => !now.has(i)).length;
    const far = byLoad.reduce((most, x, i) => (i % 6 < 3 ? Math.max(most, Math.abs(x)) : most), 0);
    if (!changed || (go > 2 && Math.abs(far - moved) < 0.001 * far)) break; // a point or two going back and forth makes no difference once nothing moves
    moved = far;
    holding = now;
  }

  // ---- how hard each beam works, for itself and for each share of the load
  const inside = (x: Float64Array, n: number) => { const one = all[n]; const u = [one.i, one.j].flatMap((node) => { const s = place[node] * 6; return [0, 3].flatMap((d) => { const v: Vec = [x[s + d], x[s + d + 1], x[s + d + 2]]; return one.R.map((axis) => dot(axis, v)); }); }); return local[n].k.map((row) => row.reduce((sum, k, i) => sum + k * u[i], 0)); };
  const runs = new Map<number, number>();
  beams.forEach((one) => runs.set(one.whole, (runs.get(one.whole) ?? 0) + one.long));
  const stress = beams.map((one, n) => (live[one.i] ? { one, a: inside(byLoad, n), b: inside(byOwn, n) } : null)).filter((item): item is NonNullable<typeof item> => item !== null);
  const boardUse = new Map<string, number>();
  // What each two pieces do to each other, at every place they are joined.
  const pullsFrom = (parts: [Float64Array, Float64Array]): Pulls[] => {
    const pulls: Pulls[] = [];
    for (const { a, b, n, bit, beam } of between) {
      if (!live[n]) continue;
      const [load_, own_] = parts.map((x) => {
        if (beam !== undefined) { const f = inside(x, beam); const { R } = all[beam]; return [0, 3].flatMap((k) => [0, 1, 2].map((i) => R.reduce((sum, axis, j) => sum + axis[i] * f[k + j], 0))) as Six; }
        const { n: on, K: k } = bits[bit!];
        const u = on.flatMap((node) => [0, 1, 2, 3, 4, 5].map((d) => x[place[node] * 6 + d]));
        return [0, 1, 2, 3, 4, 5].map((r) => u.reduce((sum, one, c) => sum + k[r * u.length + c] * one, 0)) as Six;
      });
      let one = pulls.find((each) => (each.a === a && each.b === b) || (each.a === b && each.b === a));
      if (!one) { const slim = [a, b].flatMap((id) => members.filter((each) => each.id === id)).sort((p, q) => p.shape.A - q.shape.A)[0]; one = { a, b, list: [], ...(slim && size(slim.shape.U) > 0.5 && size(slim.shape.V) > 0.5 ? { round: { U: slim.shape.U, V: slim.shape.V, w: slim.shape.cz, h: slim.shape.cy } } : {}) }; pulls.push(one); }
      const way = one.a === a ? 1 : -1;
      one.list.push({ p: nodes[n], load: load_.map((x) => x * way) as Six, own: own_.map((x) => x * way) as Six });
    }
    return pulls;
  };
  const pulls = pullsFrom([byLoad, byOwn]);

  // ---- when it does not just stand there
  const heavy = [force, own].map((list) => { const m = new Float64Array(dofs); list.forEach((f, n) => { if (live[n]) for (let k = 0; k < 3; k += 1) m[place[n] * 6 + k] = size(f) / (g * 1000); }); return m; }) as [Float64Array, Float64Array]; // tonnes, so that N, mm and seconds agree
  const { life } = load;
  // Shaken by 1g each way, with the load fixed to it.
  const swings = !life || life === 'knock' ? [] : life === 'often' ? [[byLoad, new Float64Array(dofs)] as [Float64Array, Float64Array]] : [0, 1, 2].map((axis) => heavy.map((m) => solve(m.map((one, i) => (i % 6 === axis ? one * g * 1000 : 0)))) as [Float64Array, Float64Array]);
  // Its slowest ringing: the shape it settles into when it is let go, found by letting it settle.
  let [springs, massLoad, massOwn] = [1, 0, 1];
  if (life && !['often', 'knock'].includes(life)) {
    let x: Float64Array = byLoad.map((one, i) => (i % 6 < 3 ? one : 0) + 1e-6 * Math.sin(i * 12.9898));
    let was = 0;
    for (let go = 0; go < 60; go += 1) {
      const push_ = x.map((one, i) => one * (heavy[0][i] + heavy[1][i]));
      const y = solve(push_.slice());
      let [xy, yy, top] = [0, 0, 0];
      for (let i = 0; i < dofs; i += 1) { const m = heavy[0][i] + heavy[1][i]; xy += y[i] * push_[i]; yy += y[i] * y[i] * m; top = Math.max(top, Math.abs(y[i])); }
      springs = xy / yy;
      massLoad = y.reduce((sum, one, i) => sum + one * one * heavy[0][i], 0) / yy;
      massOwn = 1 - massLoad;
      x = y.map((one) => one / (top || 1));
      if (go > 4 && Math.abs(springs - was) < 0.002 * springs) break;
      was = springs;
    }
  }
  const ringing = (k: number) => Math.sqrt(springs / Math.max(1e-9, massOwn + k * massLoad)) / (2 * Math.PI);
  const feels = (k: number) => (life === 'often' ? { range: 1, peak: 0, n: 1e6 } : felt(life!, ringing(k)));
  if (swings.length) { const { range, n } = feels(1); const ways = swings.map(pullsFrom); pulls.forEach((one, i) => { one.ways = ways.map((way) => way[i].list); one.swing = { range, n }; }); } // the same pairs come out in the same order each time
  // What each bolt through a hole has to hold. Pressed against a wall, it only holds what pulls away from it.
  const out: Vec | null = { back: [0, 0, 1], left: [-1, 0, 0], right: [1, 0, 0], bolted: [0, -1, 0] }[load.held as string] as Vec ?? null;
  const into: Wall = load.held === 'holes' ? 'through' : load.wall ?? (load.life && !['often', 'knock'].includes(load.life) ? 'through' : load.held === 'bolted' ? 'concrete' : 'block');
  // Shaken or knocked, an anchor feels the hardest swing, and works loose in time.
  const jolt = (k: number) => (!life ? 1 : life === 'knock' ? lands_(k) / 1.5 : life === 'often' ? 1.5 : (1 + felt(life, ringing(k)).peak) * 1.5);
  const lands_ = (k: number) => landing(k * byLoad.reduce((most, x, i) => (i % 6 < 3 ? Math.max(most, Math.abs(x)) : most), 0));
  const gripped = [...bolted].map(([one, list]) => {
    const c = list[0].p;
    const pushes = new Set([...pressed].map((i) => against[i].n));
    const from = (x: Float64Array) => one.nodes.reduce<[Vec, Vec]>(([f, m], n) => {
      if (!live[n] || !(fixed.has(n) || pushes.has(n))) return [f, m];
      const R = [0, 1, 2].map((k) => (fixed.has(n) ? -big : k === against.find((each) => each.n === n)!.axis ? -big / 100 : 0) * x[place[n] * 6 + k]) as Vec;
      return [plus(f, R), plus(m, cross(minus(nodes[n], c), R))];
    }, [[0, 0, 0], [0, 0, 0]]);
    const [byL, byO] = [from(byLoad), from(byOwn)];
    const span = [one.U, one.V].map((i) => { const at_ = one.rings[0].map((p) => dot(spotOn(one, p), i)); return { i, lo: Math.min(...at_), hi: Math.max(...at_) }; });
    return (k: number) => {
      const [F, M] = [0, 1].map((i) => scaled(plus(scaled(byL[i], k), byO[i]), jolt(k)));
      const N = out && Math.abs(dot(out, one.N)) > 0.9 ? out : dot(F, one.N) < 0 ? scaled(one.N, -1) : one.N;
      const { pulls: pull, sides } = shared(list.map(({ p }) => p), { F, M }, c, N, -1, span);
      return list.map(({ r }, i) => ({ pull: pull[i], side: sides[i], hole: r * 2 + 0.01 }));
    };
  });
  // The biggest bolt its holes will take is what it has to be held by.
  const wallUse = (k: number) => Math.min(99, Math.max(0, ...gripped.flatMap((one) => one(k)).map(({ pull, side, hole }) => Math.min(99, ...sizesFor(hole).map((d) => boltIn(into, d, pull, side))))));
  if (life === 'knock') for (const one of pulls) one.drop = lands_(1);
  const chosen = checkJoints(drawing, drawing.joints ?? {}, pulls, swings.length ? feels : undefined);
  // Each corner of a plate takes the average of the triangles round it.
  const spots = patches.map((one) => ({ one, allow: rulesOf(one.m).allow * one.solid, a: one.at.map((): Six => [0, 0, 0, 0, 0, 0]), b: one.at.map((): Six => [0, 0, 0, 0, 0, 0]), w: one.at.map(() => 0) }));
  const flatPull: Six[] = [];
  faces.forEach((list, i) => { const { one, a, b, w } = spots[i]; list.forEach(({ made }, k) => { const v = one.tris[k]; if (!live[one.nodes[v[0]]]) { flatPull.push([0, 0, 0, 0, 0, 0]); return; } const of = (x: Float64Array) => stressOf(made, one.t, (corner, d) => x[place[one.nodes[v[corner]]] * 6 + d]); const [p, q] = [of(byLoad), of(byOwn)]; flatPull.push(p); for (const n of v) { w[n] += made.area; for (let c = 0; c < 6; c += 1) { a[n][c] += p[c] * made.area; b[n][c] += q[c] * made.area; } } }); w.forEach((area, n) => { if (area) for (let c = 0; c < 6; c += 1) { a[n][c] /= area; b[n][c] /= area; } }); });
  const hardAt = (one: (typeof spots)[number], n: number, k: number) => mises(one.a[n].map((x, c) => x * k + one.b[n][c]) as Six) / one.allow;
  const buckle = skin.length && !adrift.length ? bucklesAt() : null;
  // Sheet that is squeezed gives way sideways. Found by letting the shape that gives way first grow out of a random one.
  function bucklesAt(): { id: string; use: number } | null {
    const pull = skin.flatMap(({ patch, n, made }, i) => { if (!live[n[0]]) return []; const [sx, sy, xy] = flatPull[i]; const p = n.map((k) => flatFor(patch, nodes[k])); const [A, dx, dy] = [made.area, [1, 2, 0].map((k, j) => (p[k][1] - p[[2, 0, 1][j]][1]) / (2 * made.area)), [1, 2, 0].map((k, j) => (p[[2, 0, 1][j]][0] - p[k][0]) / (2 * made.area))]; const k = [0, 1, 2].map((r) => [0, 1, 2].map((c) => -A * patch.t * (sx * dx[r] * dx[c] + sy * dy[r] * dy[c] + xy * (dx[r] * dy[c] + dy[r] * dx[c])))); return [{ n: n.map((one) => place[one] * 6), N: patch.N, k }]; });
    const apply = (x: Float64Array) => { const y = new Float64Array(dofs); for (const { n, N, k } of pull) { const w = n.map((at_) => N[0] * x[at_] + N[1] * x[at_ + 1] + N[2] * x[at_ + 2]); for (let r = 0; r < 3; r += 1) { const f = k[r][0] * w[0] + k[r][1] * w[1] + k[r][2] * w[2]; for (let c = 0; c < 3; c += 1) y[n[r] + c] += f * N[c]; } } return solve(y); };
    let x: Float64Array = new Float64Array(dofs).map((_, i) => (i % 6 < 3 ? Math.sin(i * 12.9898 + 1) : 0));
    const grow = (shift: number, times: number) => { let ratio = 0; for (let go = 0; go < times; go += 1) { const y = apply(x); let [xy, xx, yy] = [0, 0, 0]; for (let i = 0; i < dofs; i += 1) { y[i] -= shift * x[i]; xy += x[i] * y[i]; xx += x[i] * x[i]; yy += y[i] * y[i]; } const now = xy / xx; const s_ = 1 / Math.sqrt(yy || 1); for (let i = 0; i < dofs; i += 1) y[i] *= s_; x = y; if (go > 6 && Math.abs(now - ratio) < 0.004 * Math.abs(now)) return now + shift; ratio = now; } return ratio + shift; };
    let top = grow(0, 40);
    if (top < 0) top = grow(top, 60); // the strongest pull was found first, so that is set aside
    if (!(top > 1e-6)) return null;
    let [best, most] = ['', 0];
    for (const one of patches) for (const n of one.nodes) { if (!live[n]) continue; const s_ = place[n] * 6; const d = Math.abs(dot(one.N, [x[s_], x[s_ + 1], x[s_ + 2]])); if (d > most) [best, most] = [one.id, d]; }
    return { id: best, use: 2 * top };
  }
  const still = (k: number) => {
    const use: Record<string, number> = Object.fromEntries([...boardUse].map(([id, n]) => [id, n * k]));
    for (const one of spots) for (let n = 0; n < one.a.length; n += 1) { const now = hardAt(one, n, k); if (!(use[one.one.id] >= now)) use[one.one.id] = now; }
    for (const one of chosen.list) use[`joint:${one.key}`] = one.use(k);
    if (gripped.length) use.wall = wallUse(k);
    if (buckle) use[buckle.id] = Math.max(use[buckle.id] ?? 0, buckle.use * k);
    for (const { one, a, b } of stress) {
      const { A, Iy, Iz, cy, cz } = one.shape;
      const f = a.map((n, i) => n * k + b[i]);
      const { allow } = rulesOf(one.m);
      let top = 0;
      for (const end of [0, 6]) {
        top = Math.max(top, barStress(one.shape, f, end) / allow);
      }
      const squash = f[0]; // over 0 when it is squeezed
      if (squash > 0) { const crit = (Math.PI ** 2 * rulesOf(one.m).E * Math.min(Iy, Iz)) / runs.get(one.whole)! ** 2; const lean = Math.max(...[0, 6].map((end) => Math.abs((f[end + 5] * cz) / Iz) + Math.abs((f[end + 4] * cy) / Iy))) / allow; top = Math.max(top, (2 * squash) / crit + lean, squash / A / allow + lean); }
      use[one.id] = Math.max(use[one.id] ?? 0, top);
    }
    return use;
  };
  // How close each piece is to cracking, from how far its stress swings.
  const joinedAt = new Set(between.flatMap(({ n, bit, beam }) => (beam !== undefined ? [n, all[beam].j] : [n, ...bits[bit!].n])));
  const detail = (n: number): Detail => (loose.has(n) ? 'hole' : joinedAt.has(n) || fixed.has(n) ? 'weld' : 'plain');
  const bars = swings.map(([x, y]) => stress.map(({ one }) => { const n = beams.indexOf(one); return { one, a: inside(x, n), b: inside(y, n) }; }));
  const flats_ = swings.map((pair) => patches.map((one, i) => { const [a, b] = pair.map((x) => { const sum = one.at.map((): Six => [0, 0, 0, 0, 0, 0]); const w = one.at.map(() => 0); faces[i].forEach(({ made }, k) => { const v = one.tris[k]; if (!live[one.nodes[v[0]]]) return; const p = stressOf(made, one.t, (corner, d) => x[place[one.nodes[v[corner]]] * 6 + d]); for (const n of v) { w[n] += made.area; for (let c = 0; c < 6; c += 1) sum[n][c] += p[c] * made.area; } }); return sum.map((six, n) => six.map((x) => x / (w[n] || 1)) as Six); }); return { a, b }; }));
  const five = (list: number[]) => list.reduce((sum, x) => sum + x ** 5, 0) ** 0.2; // harm from shaking each way adds up
  const tiredAt = (i: number, n: number, k: number, { range, peak: top, n: times }: ReturnType<typeof feels>) => {
    const { one, allow } = spots[i];
    const each = flats_.map((way) => mises(way[i].a[n].map((x, c) => x * k + way[i].b[n][c]) as Six));
    return Math.max((five(each) * range) / (lastingIn(one.m, detail(one.nodes[n]), times) * one.solid), top ? hardAt(spots[i], n, k) / 1.5 + (Math.max(...each) * top) / allow / 1.5 : 0);
  };
  const working = (k: number) => {
    const use = still(k);
    if (life === 'knock') { for (const [id, n] of Object.entries(still(k * lands_(k)))) if (id !== 'wall') use[id] = Math.max(use[id], n / 1.5); return use; } // once in a while it may go near the point where it bends for good
    if (!swings.length) return use;
    const feel = feels(k);
    spots.forEach(({ one }, i) => { for (let n = 0; n < one.at.length; n += 1) use[one.id] = Math.max(use[one.id], tiredAt(i, n, k, feel)); });
    for (const board of boards) { const hard = boardUse.get(board.id); if (hard) use[board.id] = Math.max(use[board.id], (hard * k * feel.range * rulesOf(board.m).allow) / lastingIn(board.m, 'plain', feel.n)); }
    stress.forEach(({ one }, i) => { for (const end of [0, 6]) { const each = bars.map((way) => barStress(one.shape, way[i].a.map((n, j) => n * k + way[i].b[j]), end)); use[one.id] = Math.max(use[one.id], (five(each) * feel.range) / lastingIn(one.m, detail(end ? one.j : one.i), feel.n), feel.peak ? (barStress(one.shape, stress[i].a.map((n, j) => n * k + stress[i].b[j]), end) + Math.max(...each) * feel.peak) / rulesOf(one.m).allow / 1.5 : 0); } });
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
  const anchors = gripped.flatMap((one) => one(1)).map((one) => ({ ...one, d: boltHolding(one.pull, one.side, one.hole, into) }));
  const peak = (k: number) => Math.max(...Object.values(working(k)));
  let [low, high] = [0, 1];
  if (peak(0) >= 1) high = 0; else { while (peak(high) < 1 && high < 1e4) { low = high; high *= 2; } for (let i = 0; i < 24; i += 1) { const mid = (low + high) / 2; if (peak(mid) < 1) low = mid; else high = mid; } }
  const worst = Object.entries(use).sort((a, b) => b[1] - a[1])[0];
  let [sag, sagOwn, sagLoad] = [0, 0, 0];
  for (const n of order) { const s = place[n] * 6; const far = (list: Float64Array[]) => Math.hypot(...[0, 1, 2].map((k) => list.reduce((sum, x) => sum + x[s + k], 0))); sag = Math.max(sag, far([byLoad, byOwn])); sagOwn = Math.max(sagOwn, far([byOwn])); sagLoad = Math.max(sagLoad, far([byLoad])); }
  const longest = Math.max(...drawing.span);
  const slack = members.length ? longest / 200 : longest / (patches.every((one) => isMetal(one.m)) ? 100 : 200); // a plate on its own may move twice as far as a frame
  if (sag > longest) return none(load.held === 'floor' ? 'It falls over. Bolt its feet down, or give it more depth.' : 'Part of this can move freely, so it would fold up. Join it, or add a brace.');
  sag += boardSag;
  // A foot that pulls up would leave the floor.
  let tips = false;
  if (load.held === 'floor') { const lift = new Map<number, number>([...fixed].map((n) => { const s = place[n] * 6 + 1; return [n, -(byLoad[s] + byOwn[s]) * big]; })); const total_ = [...lift.values()].reduce((a, b) => a + Math.abs(b), 0); tips = [...clumped(lift, nodes)].some((f) => f < -0.02 * total_); }
  return { use, worst: worst ? { id: worst[0], use: worst[1] } : null, sag, sagOk: sag <= slack, most: load.kg * Math.max(0, Math.min(low, steady, (slack - sagOwn) / (sagLoad || 1e-9))), tips, ...(life && !['often', 'knock'].includes(life) ? { rings: ringing(1) } : {}), ...(life && worst && !(still(1)[worst[0]] >= worst[1] * 0.98) ? { cracks: life !== 'knock' } : {}), pulls, ...(anchors.length ? { bolts: { d: anchors.some((one) => one.d === null) ? null : Math.max(...anchors.map((one) => one.d!)), pull: Math.max(...anchors.map((one) => one.pull)), side: Math.max(...anchors.map((one) => one.side)), n: anchors.length, need: Math.max(anchors.length, Math.ceil(anchors.length * use.wall)), into } } : {}), ...(chosen.weld ? { weld: chosen.weld } : {}), ...(chosen.list.length ? { held: chosen.list.map(({ key }) => ({ key, use: use[`joint:${key}`] })).sort((a, b) => b.use - a.use) } : {}), ...(buckle && worst && worst[0] === buckle.id && buckle.use > worst[1] * 0.98 ? { buckles: true } : {}), ...(spots.length ? { skin: spots.map((one) => ({ id: one.one.id, at: one.one.nodes.flatMap((n) => nodes[n]), use: one.a.map((_, n) => Math.max(hardAt(one, n, 1), swings.length ? tiredAt(spots.indexOf(one), n, 1, feels(1)) : 0, life === 'knock' ? hardAt(one, n, lands_(1)) / 1.5 : 0)) })) } : {}), ...(adrift.length && adrift.length === members.length ? { why: 'Nothing here is held up.' } : {}) };
}
// The hardest stress at one end of a beam, from what is done to it there.
function barStress({ A, Iy, Iz, J, cy, cz }: Shape, f: number[], end: number): number {
  const bend = Math.abs(f[end] / A) + Math.abs((f[end + 5] * cz) / Iz) + Math.abs((f[end + 4] * cy) / Iy); // about the third axis it bends along the second, which is U
  const twist = Math.abs((f[end + 3] * Math.max(cy, cz)) / J) + (2 * Math.hypot(f[end + 1], f[end + 2])) / A;
  return Math.hypot(bend, Math.sqrt(3) * twist);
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
