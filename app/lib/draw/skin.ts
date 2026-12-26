// The kernel works in triangles. This turns them back into the faces and edges they came from: whole flat sides, and true curves where the outline was round.
import { plainLoop, stretches } from './arcs.ts';
import type { Mesh } from './kernel.ts';
import type { Push } from './solid.ts';
import { cross, dot, minus, plus, scaled, size, type Vec } from './vec.ts';

// Part of a round wall: a line up its middle, how far out it stands, and which part of the way round it goes.
export type Curve = { middle: Vec; U: Vec; V: Vec; W: Vec; r: number; start: number; sweep: number };
export type Edge = { from: number; to: number; via: number; back: number; curve?: Curve }; // via and back: the next corner along from each end, which tells two halves of a circle apart
export type Face = { edges: Edge[][]; out: Vec; curve?: Curve }; // the outside edge first, then any openings. out: which way it looks, at its first triangle if it is round

// The round walls an outline leaves when it is pushed.
export const curvesOf = ({ at, U, V, W, loops }: Push): Curve[] => loops.flatMap((loop) => {
  const ring = plainLoop(loop);
  return stretches(ring).flatMap(({ from, arc }) => (arc ? [{ middle: plus(at, plus(scaled(U, arc.x), scaled(V, arc.y))), U, V, W, r: arc.r, sweep: arc.sweep, start: Math.atan2(ring[from][1] - arc.y, ring[from][0] - arc.x) }] : []));
});

// The faces of a solid, in one list for each separate lump of it.
export const cornersIn = ({ points }: Mesh): Vec[] => Array.from({ length: points.length / 3 }, (_, i) => [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]]);
export function skinOf(mesh: Mesh, points: Vec[], curves: Curve[]): Face[][] {
  // Every triangle has three edges, numbered 3i to 3i + 2, and each is met by one going the other way.
  const corners = Array.from(mesh.triangles);
  const triangles = Array.from({ length: corners.length / 3 }, (_, i) => corners.slice(i * 3, i * 3 + 3));
  const next = (e: number) => (e % 3 === 2 ? e - 2 : e + 1);
  const ends = (e: number): [number, number] => [corners[e], corners[next(e)]];
  const met = new Map<number, number>();
  corners.forEach((_, e) => { const [a, b] = ends(e); met.set(a * points.length + b, e); });
  const twin = corners.map((_, e) => { const [a, b] = ends(e); return met.get(b * points.length + a)!; });
  const sides = (i: number) => [3 * i, 3 * i + 1, 3 * i + 2];
  const beyond = (e: number) => Math.floor(twin[e] / 3);
  const normals = triangles.map(([a, b, c]) => cross(minus(points[b], points[a]), minus(points[c], points[a])));

  // Spreads from one triangle to its neighbours for as long as they belong together.
  const spread = (home: number[], seeds: number[], goes: (from: number, to: number, seed: number) => boolean) => {
    for (const seed of seeds) {
      if (home[seed] >= 0) continue;
      home[seed] = seed;
      const work = [seed];
      while (work.length) { const i = work.pop()!; for (const e of sides(i)) { const to = beyond(e); if (home[to] < 0 && goes(i, to, seed)) { home[to] = seed; work.push(to); } } }
    }
    return home;
  };
  const all = triangles.map((_, i) => i);
  const none = () => triangles.map(() => -1);
  const lump = spread(none(), all, () => true);

  // Flat sides. The biggest triangles go first, since a sliver cannot say which way it looks.
  const flat = spread(none(), [...all].sort((a, b) => size(normals[b]) - size(normals[a])), (_, to, seed) => {
    const N = scaled(normals[seed], 1 / (size(normals[seed]) || 1));
    return dot(normals[to], N) > 0.99999 * size(normals[to]) - 1e-7 && triangles[to].every((k) => Math.abs(dot(minus(points[k], points[triangles[seed][0]]), N)) < 1e-5);
  });

  // Which curve each flat side is one step of, if any.
  const steps = new Map<number, number[]>();
  flat.forEach((seed, i) => { const found = steps.get(seed); if (found) found.push(i); else steps.set(seed, [i]); });
  const place = ({ middle, U, V }: Curve, p: Vec) => { const d = minus(p, middle); return [dot(d, U), dot(d, V)]; };
  const on = (curve: Curve, k: number) => Math.abs(Math.hypot(...place(curve, points[k])) - curve.r) < 0.004;
  const curveOf = triangles.map(() => -1);
  let last = 0; // the next step is nearly always on the same curve as the one before
  if (curves.length) for (const [seed, list] of steps) {
    const N = normals[seed];
    const fits = (curve: Curve) => {
      if (!on(curve, triangles[seed][0]) || Math.abs(dot(N, curve.W)) > 1e-4 * size(N) || !list.every((i) => triangles[i].every((k) => on(curve, k)))) return false;
      const [x, y] = place(curve, scaled(plus(plus(points[triangles[seed][0]], points[triangles[seed][1]]), points[triangles[seed][2]]), 1 / 3));
      const round = ((Math.atan2(y, x) - curve.start) * Math.sign(curve.sweep)) % (2 * Math.PI);
      return (round + 2 * Math.PI) % (2 * Math.PI) < Math.abs(curve.sweep);
    };
    const found = fits(curves[last]) ? last : curves.findIndex(fits);
    if (found >= 0) { last = found; for (const i of list) curveOf[i] = found; }
  }
  // Steps side by side on one curve are one round face, as long as its ends are square to it.
  const joined = spread(none(), all, (from, to) => (curveOf[from] >= 0 ? curveOf[to] === curveOf[from] : flat[to] === flat[from]));
  const level = (e: number, { W }: Curve) => { const [a, b] = ends(e); return Math.abs(dot(minus(points[b], points[a]), W)) < 1e-4; };
  const upright = (e: number, { W }: Curve) => { const [a, b] = ends(e); const run = minus(points[b], points[a]); return Math.abs(dot(run, W)) > size(run) - 1e-4; };
  const ragged = new Set<number>();
  corners.forEach((_, e) => { const i = Math.floor(e / 3); const curve = curves[curveOf[i]]; if (curve && joined[beyond(e)] !== joined[i] && !level(e, curve) && !upright(e, curve)) ragged.add(joined[i]); });
  const home = all.map((i) => (ragged.has(joined[i]) ? flat[i] : joined[i]));
  const bent = (i: number): Curve | undefined => (ragged.has(joined[i]) ? undefined : curves[curveOf[i]]);

  // Walk round the rim of each face. Steps along the same curve, against the same neighbour, are one edge.
  const rim = (e: number) => home[beyond(e)] !== home[Math.floor(e / 3)];
  const along = (e: number) => { let to = next(e); while (!rim(to)) to = next(twin[to]); return to; };
  const curveAt = (e: number) => { const curve = bent(Math.floor(e / 3)) ?? bent(beyond(e)); return curve && level(e, curve) ? curve : undefined; };
  const seen = new Set<number>();
  const faces = new Map<number, Face>();
  corners.forEach((_, first) => {
    if (seen.has(first) || !rim(first)) return;
    const ring = [first];
    for (let e = along(first); e !== first; e = along(e)) ring.push(e);
    for (const e of ring) seen.add(e);
    const same = (i: number) => { const [a, b] = [ring[(i - 1 + ring.length) % ring.length], ring[i % ring.length]]; const curve = curveAt(b); return curve !== undefined && curveAt(a) === curve && home[beyond(a)] === home[beyond(b)]; };
    let begin = 0;
    while (begin < ring.length && same(begin)) begin += 1;
    const edges: Edge[] = [];
    for (let i = begin, end = begin + ring.length; i < end;) {
      let to = i + 1;
      while (to < end && same(to)) to += 1;
      const [e, last] = [ring[i % ring.length], ring[(to - 1) % ring.length]];
      edges.push({ from: ends(e)[0], via: ends(e)[1], back: ends(last)[0], to: ends(last)[1], curve: curveAt(e) });
      i = to;
    }
    const i = Math.floor(first / 3);
    const face = faces.get(home[i]);
    if (face) face.edges.push(edges); else faces.set(home[i], { edges: [edges], out: normals[home[i]], curve: bent(i) });
  });
  const lumps = new Map<number, Face[]>();
  const spanOf = (edges: Edge[]) => size(edges.reduce<Vec>((sum, { from, via, to }) => plus(sum, plus(cross(points[from], points[via]), cross(points[via], points[to]))), [0, 0, 0]));
  for (const [seed, face] of faces) {
    if (face.edges.length > 1) face.edges.sort((a, b) => spanOf(b) - spanOf(a));
    lumps.set(lump[seed], [...(lumps.get(lump[seed]) ?? []), face]);
  }
  return [...lumps.values()];
}
