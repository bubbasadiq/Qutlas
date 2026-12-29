// The flat parts of everything cut or folded from sheet, where they meet, and the triangles that stand in for them when a load is put on.
import { bodyOf } from './body.ts';
import { combine } from './combine.ts';
import { worldAt, type Drawing, type Part } from './job.ts';
import { insideOf, meshOf, type P2 } from './mesh.ts';
import { bitesOf, cornersOf, standing, type Push, type Solid } from './solid.ts';
import type { Stuff } from './stuff.ts';
import { cross, dot, minus, plus, scaled, size, type Vec } from './vec.ts';

export type Opening = { c: P2; r: number; small: boolean; ring: number }; // small: too small to cut out of the triangles, so it is one point
export type Patch = { id: string; m: Stuff; t: number; o: Vec; U: Vec; V: Vec; N: Vec; rings: P2[][]; area: number; short: number; openings: Opening[]; solid: number; // solid: the share of it left between holes too small to cut out
  nodes: number[]; at: P2[]; ring: number[]; tris: [number, number, number][] };
export type Fold = [number, number]; // two patches with a bend between them

const turned = ([x, y, z]: Vec): Vec => [x, y, -z];
const areaOf = (ring: P2[]) => ring.reduce((sum, [x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return sum + x * b - a * y; }, 0) / 2;
export const spotOn = (one: Pick<Patch, 'o' | 'U' | 'V'>, [x, y]: P2): Vec => plus(one.o, plus(scaled(one.U, x), scaled(one.V, y)));
export const flatOn = (one: Pick<Patch, 'o' | 'U' | 'V'>, p: Vec): P2 => [dot(minus(p, one.o), one.U), dot(minus(p, one.o), one.V)];
type Raw = { id: string; m: Stuff; t: number; o: Vec; U: Vec; V: Vec; loops: P2[][]; bites: Push[] };

// Holes and cuts taken out, where they reach this flat part.
function cut({ id, m, t, o, U, V, loops, bites }: Raw): Omit<Patch, 'nodes' | 'at' | 'ring' | 'tris' | 'openings' | 'solid'>[] {
  const N = cross(U, V);
  const gone: P2[][][] = loops.slice(1).map((loop) => [loop]);
  for (const bite of bites) {
    const [bo, bu, bv, bw] = [bite.at, bite.U, bite.V, bite.W].map(turned);
    const lean = dot(bw, N);
    if (Math.abs(lean) < 0.15) continue;
    const middle = dot(minus(o, bo), N) / lean;
    const loopsHere = bite.loops.map((loop) => loop.map(([x, y]): P2 => { const p = plus(bo, plus(scaled(bu, x), scaled(bv, y))); return flatOn({ o, U, V }, plus(p, scaled(bw, dot(minus(o, p), N) / lean))); }));
    if (Math.abs(lean) > 0.999 && (middle < -t || middle > bite.deep + t)) continue;
    gone.push(loopsHere);
  }
  const [x0, y0, x1, y1] = [0, 1].map((k) => Math.min(...loops[0].map((p) => p[k]))).concat([0, 1].map((k) => Math.max(...loops[0].map((p) => p[k]))));
  const near = gone.filter(([one]) => Math.max(...one.map((p) => p[0])) > x0 && Math.min(...one.map((p) => p[0])) < x1 && Math.max(...one.map((p) => p[1])) > y0 && Math.min(...one.map((p) => p[1])) < y1);
  const left = near.length ? combine('difference', [loops[0]] as never, ...(near.map((one) => [one]) as never[])) : [[loops[0]]];
  return (left as P2[][][]).map((rings) => {
    const plain = rings.map((ring) => (ring.length > 3 && Math.hypot(ring[0][0] - ring[ring.length - 1][0], ring[0][1] - ring[ring.length - 1][1]) < 1e-6 ? ring.slice(0, -1) : ring)).filter((ring) => ring.length > 2);
    const area = Math.abs(areaOf(plain[0])) - plain.slice(1).reduce((sum, ring) => sum + Math.abs(areaOf(ring)), 0);
    const round = plain[0].reduce((sum, p, i) => sum + Math.hypot(plain[0][(i + 1) % plain[0].length][0] - p[0], plain[0][(i + 1) % plain[0].length][1] - p[1]), 0);
    const half = round / 4;
    return { id, m, t, o, U, V, N, rings: plain, area, short: half - Math.sqrt(Math.max(0, half * half - Math.abs(areaOf(plain[0])))) }; // the short side of the rectangle that is as far round and as large
  }).filter((one) => one.area > 1);
}

// The metal in a bend is as strong as the rest, so each side of it is run on to the middle of the bend.
function meeting(a: Raw, b: Raw): void {
  if (a.loops[0].length !== 4 || b.loops[0].length !== 4) return;
  const sides = (one: Raw) => { const ring = one.loops[0]; const c: P2 = [0, 1].map((k) => ring.reduce((sum, p) => sum + p[k] / 4, 0)) as P2; return ring.map((p, i) => { const q = ring[(i + 1) % 4]; const [ux, uy] = [q[0] - p[0], q[1] - p[1]]; const long = Math.hypot(ux, uy); const mid: P2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; let out: P2 = [uy / long, -ux / long]; if (out[0] * (mid[0] - c[0]) + out[1] * (mid[1] - c[1]) < 0) out = [-out[0], -out[1]]; const world = ([x, y]: P2) => plus(scaled(one.U, x), scaled(one.V, y)); return { i, out, long, at: plus(one.o, world(mid)), run: world([ux / long, uy / long]), way: world(out) }; }); };
  let best: { x: ReturnType<typeof sides>[number]; y: ReturnType<typeof sides>[number]; d: number } | null = null;
  for (const x of sides(a)) for (const y of sides(b)) { if (Math.abs(dot(x.run, y.run)) < 0.999) continue; const gap = minus(y.at, x.at); const d = size(minus(gap, scaled(x.run, dot(gap, x.run)))); if (Math.abs(dot(gap, x.run)) < (x.long + y.long) / 2 && (!best || d < best.d)) best = { x, y, d }; }
  if (!best) return;
  const { x, y, d } = best as { x: ReturnType<typeof sides>[number]; y: ReturnType<typeof sides>[number]; d: number };
  for (const [one, side] of [[a, x], [b, y]] as const) one.loops = [one.loops[0].map((p, i): P2 => (i === side.i || i === (side.i + 1) % 4 ? [p[0] + (side.out[0] * d) / 2, p[1] + (side.out[1] * d) / 2] : p)), ...one.loops.slice(1)];
}

const facing = (solid: Solid): { t: number; o: Vec; U: Vec; V: Vec; loops: P2[][] } => {
  const push = standing(solid);
  const [U, V, W] = [push.U, push.V, push.W].map(turned);
  const o = turned(push.at);
  const span = [0, 1].map((k) => Math.max(...push.loops[0].map((p) => p[k])) - Math.min(...push.loops[0].map((p) => p[k])));
  if (push.deep <= Math.min(...span) || push.loops[0].length !== 4) return { t: push.deep, o: plus(o, scaled(W, push.deep / 2)), U, V, loops: push.loops };
  // Drawn end on: its thickness is one side of the outline.
  const [a, b] = [Math.min(...push.loops[0].map((p) => p[0])), Math.min(...push.loops[0].map((p) => p[1]))];
  const thin = span[0] < span[1] ? 0 : 1;
  const long = span[1 - thin];
  const from = plus(o, plus(scaled(U, a + (thin ? 0 : span[0] / 2)), scaled(V, b + (thin ? span[1] / 2 : 0))));
  return { t: span[thin], o: from, U: thin ? U : V, V: W, loops: [[[0, 0], [long, 0], [long, push.deep], [0, push.deep]]] };
};

// What a drawing has that a load can be put on besides bars. thin: the way through it, if it is one flat plate.
export function platesIn(drawing: Drawing): { sheet: boolean; holes: number; thin: 0 | 1 | 2 | null } {
  const sheets = drawing.parts.filter((part) => part.kind === 'board' || (part.kind === 'form' && part.item?.type === 'form' && (part.item.form === 'fold' || part.item.form === 'tray')));
  const ready = !drawing.parts.length && drawing.pieces.some((piece) => piece.flat);
  const blocks = drawing.parts.flatMap((part) => (part.kind === 'form' && part.item?.type === 'form' && part.item.form === 'block' ? [part.item] : []));
  const holes = drawing.pieces.reduce((sum, { flat }) => sum + (flat ? Math.max(flat.holes.length, (flat.loops?.length ?? 1) - 1) : 0), 0) + blocks.reduce((sum, item) => sum + (item.cuts ?? []).filter((one) => one.shape === 'round' && one.kind !== 'boss').length, 0);
  const [only] = drawing.solids;
  if (drawing.solids.length !== 1 || !only || !(ready || (sheets.length === 1 && sheets[0].kind === 'board'))) return { sheet: ready || sheets.length > 0 || blocks.length > 0, holes, thin: null };
  const { N } = (({ U, V }) => ({ N: cross(U, V) }))(facing(only));
  return { sheet: true, holes, thin: ([0, 1, 2] as const).find((k) => Math.abs(N[k]) > 0.9) ?? null };
}

// Every flat part of what is asked for, and which of them are one piece folded.
export function patchesOf(drawing: Drawing, wants: (part: Part) => boolean): { patches: Patch[]; folds: Fold[] } {
  const out: Omit<Patch, 'nodes' | 'at' | 'ring' | 'tris' | 'openings' | 'solid'>[] = [];
  const folds: Fold[] = [];
  const add = (raws: Raw[], joins: Fold[]) => {
    for (const [a, b] of joins) meeting(raws[a], raws[b]);
    const where = raws.map((raw) => { const from = out.length; out.push(...cut(raw)); return Array.from({ length: out.length - from }, (_, i) => from + i); });
    for (const [a, b] of joins) for (const i of where[a]) for (const j of where[b]) folds.push([i, j]);
  };
  for (const part of drawing.parts) {
    const mine = drawing.solids.filter((solid) => solid.part === part.id);
    if (!mine.length || mine[0].material === 'panel' || !wants(part)) continue;
    const m = mine[0].material as Stuff;
    const bites = [...new Map(mine.flatMap(bitesOf).map((one) => [JSON.stringify([one.at, one.loops, one.W]), one])).values()];
    if (part.kind === 'board') { add(mine.filter((one) => !one.seam && !one.made).map((solid): Raw => ({ id: part.id, m, ...facing(solid), bites })), []); continue; }
    if (part.kind !== 'form' || part.item?.type !== 'form') continue;
    const { item } = part;
    const body = bodyOf(item);
    const place = (p: Vec) => worldAt(item, p[0] - body.middle[0], p[1] - body.middle[1], p[2] - body.middle[2]);
    const box = (o: Vec, U: Vec, V: Vec, w: number, h: number): Raw => { const at = place(o); const way = (v: Vec) => { const d = minus(place(plus(o, v)), at); return scaled(d, 1 / size(d)); }; return { id: part.id, m, t: item.p.t, o: at, U: way(U), V: way(V), loops: [[[0, 0], [w, 0], [w, h], [0, h]]], bites }; };
    if (item.form === 'fold' && body.flat?.sides) { const { sides } = body.flat; add(sides.map((side) => box([side.from[0], side.from[1], 0], [side.way[0], side.way[1], 0], [0, 0, 1], side.run, item.p.long)), sides.slice(1).map((_, i): Fold => [i, i + 1])); }
    if (item.form === 'tray' && body.flat?.faces) {
      const { faces } = body.flat;
      const joins: Fold[] = [];
      const bend = item.p.t * 2.6;
      // Laid flat, two sides with a bend between them lie along each other. Two that only meet at a corner do not.
      faces.forEach((a, i) => faces.forEach((b, j) => { if (j <= i) return; const gap = [Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w), Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h)]; if ((gap[0] >= -0.01 && gap[0] < bend && gap[1] < -1) || (gap[1] >= -0.01 && gap[1] < bend && gap[0] < -1)) joins.push([i, j]); }));
      add(faces.map((face) => box(face.o, face.U, face.V, face.w, face.h)), joins);
    }
  }
  if (!drawing.parts.length) { // a ready-made shape is one piece: its flats, and the bends between them
    const plain = drawing.solids.filter((one) => !one.seam && !one.made && !one.hollow && one.material !== 'panel');
    const bends = new Map<string, Vec[]>();
    for (const one of drawing.solids) if (one.seam) { const key = JSON.stringify([one.at, one.u, one.v, one.w]); bends.set(key, [...(bends.get(key) ?? []), ...cornersOf(one)]); }
    const reach = (all: Vec[]) => [0, 1, 2].map((k) => [Math.min(...all.map((p) => p[k])), Math.max(...all.map((p) => p[k]))]);
    const boxes = plain.map((one) => reach(cornersOf(one)));
    const joins = [...bends.values()].flatMap((all): Fold[] => { const seam = reach(all); const met = boxes.flatMap((box, i) => (box.every(([lo, hi], k) => lo < seam[k][1] + 0.1 && hi > seam[k][0] - 0.1) ? [i] : [])); return met.length === 2 ? [[met[0], met[1]]] : []; });
    add(plain.map((solid): Raw => ({ id: solid.piece ?? '', m: solid.material as Stuff, ...facing(solid), bites: bitesOf(solid) })), joins);
  }
  return { patches: out.map((one) => ({ ...one, openings: [], solid: 1, nodes: [], at: [], ring: [], tris: [] })), folds };
}

// Cut into triangles, about `count` corners between them all. seeds: places that need a corner of their own.
export function meshAll(patches: Patch[], seeds: Vec[], count: number): void {
  const total = patches.reduce((sum, one) => sum + one.area, 0);
  let h = Math.sqrt((total / count) * 1.15);
  for (let go = 0; go < 6; go += 1) {
    let made = 0;
    for (const one of patches) {
      const size_ = Math.min(h, Math.max(one.short / 2.4, h / 3));
      const [outer, ...inner] = one.rings;
      const openings = inner.map((ring): Opening => { const c = [0, 1].map((k) => (Math.min(...ring.map((p) => p[k])) + Math.max(...ring.map((p) => p[k]))) / 2) as P2; const r = Math.max(...ring.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1]))); return { c, r, small: r * 2 < size_ / 2.6, ring: 0 }; });
      const cutOut = inner.filter((_, i) => !openings[i].small);
      let n = 0;
      for (const opening of openings) if (!opening.small) { n += 1; opening.ring = n; }
      const lost = inner.reduce((sum, ring, i) => sum + (openings[i].small ? Math.abs(areaOf(ring)) : 0), 0) / one.area;
      const rings = [outer, ...cutOut];
      const wanted = [...openings.filter((opening) => opening.small && openings.length <= 24).map(({ c }) => c), ...seeds.flatMap((p) => (Math.abs(dot(minus(p, one.o), one.N)) < 1 ? [flatOn(one, p)] : []))].filter((p) => insideOf(rings, p));
      const mesh = meshOf(rings, size_, wanted, count * 2);
      Object.assign(one, { openings, solid: lost > 0.02 ? Math.max(0.1, 1 - Math.sqrt((4 * lost) / Math.PI)) : 1, at: mesh.points, ring: mesh.ring, tris: mesh.tris });
      made += mesh.points.length;
      if (made > count * 1.9) break;
    }
    if (made <= count * 1.9) return;
    h *= 1.35;
  }
}

// The nearest place on a patch to a point, and how much each corner of the triangle there has to do with it.
export function nearestOn(one: Patch, p: Vec): { tri: number; share: [number, number, number]; spot: Vec; d: number } | null {
  const [q, high] = [flatOn(one, p), dot(minus(p, one.o), one.N)];
  let best: { tri: number; share: [number, number, number]; d2: number } | null = null;
  one.tris.forEach((v, tri) => {
    const [a, b, c] = v.map((i) => one.at[i]);
    const full = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const s = [[b, c], [c, a], [a, b]].map(([m, n]) => ((m[0] - q[0]) * (n[1] - q[1]) - (m[1] - q[1]) * (n[0] - q[0])) / full) as [number, number, number];
    let share = s;
    if (Math.min(...s) < -1e-9) { // off it: the nearest place along its three sides
      let near = Infinity;
      for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) { const [m, n] = [one.at[v[i]], one.at[v[j]]]; const [ux, uy] = [n[0] - m[0], n[1] - m[1]]; const k = Math.max(0, Math.min(1, ((q[0] - m[0]) * ux + (q[1] - m[1]) * uy) / (ux * ux + uy * uy))); const d = Math.hypot(m[0] + ux * k - q[0], m[1] + uy * k - q[1]); if (d < near) { near = d; share = [0, 0, 0]; share[i] = 1 - k; share[j] = k; } }
    }
    const at = [0, 1].map((k) => share[0] * a[k] + share[1] * b[k] + share[2] * c[k]);
    const d2 = (at[0] - q[0]) ** 2 + (at[1] - q[1]) ** 2;
    if (!best || d2 < best.d2 - 1e-9) best = { tri, share, d2 };
  });
  if (!best) return null;
  const { tri, share, d2 } = best as { tri: number; share: [number, number, number]; d2: number };
  const flat = [0, 1].map((k) => one.tris[tri].reduce((sum, n, i) => sum + one.at[n][k] * share[i], 0)) as P2;
  return { tri, share, spot: spotOn(one, flat), d: Math.hypot(Math.sqrt(d2), high) };
}
