// Real solids: joining pieces into one, cutting shapes through them, and finding pieces that run into each other.
// The work is done by Manifold (Apache 2.0), which runs on the visitor's own device. It is only fetched when a drawing needs it.
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { cornersOf, ways, type Drawing, type Solid, type Vec } from './job.ts';
import { areaOf, type Loop } from './shapes.ts';

export type Mesh = { points: Vec[]; triangles: [number, number, number][]; faces: number[] }; // faces: which flat face each triangle belongs to. Depth comes towards you, as three.js and STEP have it
export type Clash = { ids: [string, string]; labels: [string, string]; cm3: number };
export type Fit = { clashes: Clash[]; apart: { id: string; label: string }[] }; // apart: a cut went right across, so the piece falls in two

let engine: ManifoldToplevel | null = null;
let coming: Promise<boolean> | null = null;
export const kernelReady = () => engine !== null;
// Says whether it is there. Without it everything else still works, so a failure is only tried again next time.
export function loadKernel(): Promise<boolean> {
  coming ??= import('manifold-3d').then(async ({ default: open }) => { const found = await open(); found.setup(); engine = found; return true; }).catch(() => { coming = null; return false; });
  return coming;
}

const turn = ([x, y, z]: Vec): Vec => [x, y, -z];
const size = (a: Vec) => Math.hypot(...a);
const scaled = (a: Vec, by: number): Vec => [a[0] * by, a[1] * by, a[2] * by];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const steps = 48;
const ring = (x: number, y: number, r: number): Loop => Array.from({ length: steps }, (_, i) => [x + r * Math.cos((i * 2 * Math.PI) / steps), y + r * Math.sin((i * 2 * Math.PI) / steps)]);

// Runs some work and hands back the memory the kernel used for it.
function using<T>(work: (keep: <K extends { delete: () => void }>(one: K) => K) => T): T {
  const all: { delete: () => void }[] = [];
  try { return work((one) => { all.push(one); return one; }); } finally { for (const one of all) one.delete(); }
}
type Keep = Parameters<Parameters<typeof using>[0]>[0];

// Edges run one way round and the openings in them the other, which is how the kernel tells them apart.
const within = ([x, y]: [number, number], loop: Loop) => loop.reduce((hit, [ax, ay], i) => { const [bx, by] = loop[(i + 1) % loop.length]; return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !hit : hit; }, false);
const facing = (loops: Loop[]): Loop[] => loops.map((loop, i) => { const hole = loops.filter((other, j) => i !== j && within(loop[0], other)).length % 2 === 1; return areaOf(loop) > 0 === !hole ? loop : [...loop].reverse(); });

// An outline pushed along `deep`, standing where `at`, `right` and `up` put it.
function push(keep: Keep, loops: Loop[], at: Vec, right: Vec, up: Vec, deep: Vec): Manifold {
  const { Manifold: M, CrossSection } = engine!;
  const back = dot(cross(right, up), deep) < 0; // the kernel wants it right handed, so turn the outline over
  const face = keep(new CrossSection(facing(back ? loops.map((loop) => loop.map(([x, y]): [number, number] => [y, x])) : loops)));
  const [a, b] = back ? [up, right] : [right, up];
  const way = scaled(deep, 1 / size(deep));
  return keep(keep(M.extrude(face, size(deep))).transform([...a, 0, ...b, 0, ...way, 0, ...at, 1]));
}

function solidOf(keep: Keep, solid: Solid): Manifold {
  let edges = [turn(solid.u), turn(solid.v), turn(solid.w)];
  if (solid.hollow) { const all = edges.map(size); const long = all.indexOf(Math.max(...all)); edges = [edges[(long + 1) % 3], edges[(long + 2) % 3], edges[long]]; }
  const [u, v, w] = edges;
  const [a, b] = [size(u), size(v)];
  const t = solid.hollow ?? 0;
  const loops: Loop[] = [solid.face ?? [[0, 0], [a, 0], [a, b], [0, b]], ...(t ? [[[t, t], [a - t, t], [a - t, b - t], [t, b - t]] as Loop] : []), ...(solid.inner ?? []), ...(solid.holes ?? []).map((hole) => ring(hole.x, hole.y, hole.d / 2))];
  const whole = push(keep, loops, turn(solid.at), scaled(u, 1 / a), scaled(v, 1 / b), w);
  if (!solid.bites?.length) return whole;
  const unit = (i: number): Vec => turn([Number(i === 0), Number(i === 1), Number(i === 2)]);
  const tools = solid.bites.map(({ view, loops: cut }) => {
    const { across, up, into } = ways[view];
    const deep = cornersOf(solid).map((p) => p[into]);
    const from: Vec = [0, 0, 0];
    from[into] = Math.min(...deep) - 5;
    return push(keep, cut, turn(from), unit(across), unit(up), scaled(unit(into), Math.max(...deep) - Math.min(...deep) + 10));
  });
  return keep(whole.subtract(tools.length > 1 ? keep(engine!.Manifold.union(tools)) : tools[0]));
}

function meshOf(whole: Manifold): Mesh {
  const mesh = whole.getMesh();
  const points: Vec[] = Array.from({ length: mesh.numVert }, (_, i) => [mesh.vertProperties[i * mesh.numProp], mesh.vertProperties[i * mesh.numProp + 1], mesh.vertProperties[i * mesh.numProp + 2]]);
  const same = Array.from({ length: mesh.numVert }, (_, i) => i); // corners the kernel keeps twice, once for each side they belong to
  mesh.mergeFromVert.forEach((from, i) => { same[from] = mesh.mergeToVert[i]; });
  const triangles = Array.from({ length: mesh.numTri }, (_, i): [number, number, number] => [same[mesh.triVerts[i * 3]], same[mesh.triVerts[i * 3 + 1]], same[mesh.triVerts[i * 3 + 2]]]);
  return { points, triangles, faces: triangles.map((_, i) => mesh.faceID[i] ?? i) };
}

const real = (drawing: Drawing) => drawing.solids.filter((solid) => solid.material !== 'panel');

// One piece with its shapes cut through it. Null until the kernel is here.
export function carved(solid: Solid): Mesh | null {
  if (!engine) return null;
  try { return using((keep) => { const one = solidOf(keep, solid); return one.isEmpty() ? null : meshOf(one); }); } catch { return null; }
}

// The whole drawing as one closed skin, with nothing hidden inside it.
export function joined(drawing: Drawing): Mesh | null {
  if (!engine) return null;
  try { return using((keep) => { const one = keep(engine!.Manifold.union(real(drawing).map((solid) => solidOf(keep, solid)))); return one.isEmpty() || one.status() !== 'NoError' ? null : meshOf(one); }); } catch { return null; }
}

// Pieces that take up the same space, and pieces a cut has gone right across.
export function fitOf(drawing: Drawing): Fit | null {
  if (!engine) return null;
  const named = new Map(drawing.parts.map((part) => [part.id, part.label]));
  try {
    return using((keep) => {
      const list = real(drawing).filter((solid) => solid.part && !solid.seam).map((solid) => { const c = cornersOf(solid); return { solid, lo: [0, 1, 2].map((i) => Math.min(...c.map((p) => p[i]))), hi: [0, 1, 2].map((i) => Math.max(...c.map((p) => p[i]))), made: null as Manifold | null }; });
      const get = (one: (typeof list)[number]) => (one.made ??= solidOf(keep, one.solid));
      const clashes: Clash[] = [];
      for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length; j += 1) {
        const [a, b] = [list[i], list[j]];
        if (a.solid.part === b.solid.part || [0, 1, 2].some((k) => Math.min(a.hi[k], b.hi[k]) - Math.max(a.lo[k], b.lo[k]) < 0.5)) continue;
        const both = keep(get(a).intersect(get(b)));
        const cm3 = both.isEmpty() ? 0 : both.volume() / 1000;
        // The tip of a brace in a corner is trimmed at the bench. More than that is a mistake in the drawing.
        if (cm3 > 0.2 && cm3 > Math.min(10, (Math.min(get(a).volume(), get(b).volume()) / 1000) * 0.015)) clashes.push({ ids: [a.solid.part!, b.solid.part!], labels: [a.solid, b.solid].map((one) => named.get(one.part!) ?? one.label) as [string, string], cm3 });
      }
      const apart = list.filter((one) => one.solid.bites?.length).flatMap((one) => { const bits = get(one).decompose(); bits.forEach(keep); const big = bits.filter((bit) => bit.volume() > 50); return big.length === 1 ? [] : [{ id: one.solid.part!, label: named.get(one.solid.part!) ?? one.solid.label }]; });
      return { clashes: clashes.sort((a, b) => b.cm3 - a.cm3), apart };
    });
  } catch { return null; }
}
