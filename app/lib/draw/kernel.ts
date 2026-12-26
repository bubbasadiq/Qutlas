// Real solids: joining pieces into one, cutting shapes through them, and finding pieces that run into each other.
// The work is done by Manifold (Apache 2.0), which runs on the visitor's own device. It is only fetched when a drawing needs it.
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { cornersOf, ways, type Drawing, type Solid, type Vec } from './job.ts';
import { areaOf, type Loop } from './shapes.ts';

export type Mesh = { points: Vec[]; triangles: [number, number, number][]; faces: number[] }; // faces: which flat face each triangle belongs to, for a single piece. Depth comes towards you, as three.js and STEP have it
export type Clash = { ids: [string, string]; labels: [string, string]; cm3: number };
export type Fit = { clashes: Clash[]; apart: { id: string; label: string }[] }; // apart: a cut went right across, so the piece falls in two

let engine: ManifoldToplevel | null = null;
let coming: Promise<boolean> | null = null;
export const kernelReady = () => engine !== null;
// Says whether it is there. Without it everything else still works, so a failure is only tried again next time.
export function loadKernel(from?: string): Promise<boolean> { // from: where the kernel's file is, for work done away from the page
  coming ??= import('manifold-3d').then(async ({ default: open }) => { const found = await open(from ? { locateFile: () => from } : undefined); found.setup(); engine = found; return true; }).catch(() => { coming = null; return false; });
  return coming;
}

const turn = ([x, y, z]: Vec): Vec => [x, y, -z];
const size = (a: Vec) => Math.hypot(...a);
const scaled = (a: Vec, by: number): Vec => [a[0] * by, a[1] * by, a[2] * by];
const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// Enough steps that a round hole is never more than a hundredth of a millimetre out.
const ring = (x: number, y: number, r: number): Loop => { const steps = Math.min(160, Math.max(24, 4 * Math.ceil(Math.PI / Math.acos(1 - Math.min(0.5, 0.01 / r)) / 4))); return Array.from({ length: steps }, (_, i) => [x + r * Math.cos((i * 2 * Math.PI) / steps), y + r * Math.sin((i * 2 * Math.PI) / steps)]); };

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

// Pieces and pairs worked out before, so changing one bar does not mean checking the whole gate again.
const known = new Map<string, Manifold>();
const pairs = new Map<string, number>();
const nameFor = ({ at, u, v, w, hollow, face, inner, holes, bites }: Solid) => JSON.stringify([at, u, v, w, hollow, face, inner, holes, bites]);
function kept(solid: Solid, name = nameFor(solid)): Manifold {
  const found = known.get(name);
  if (found) { known.delete(name); known.set(name, found); return found; } // last used goes to the end
  const made = using((keep) => { const own = solidOf(keep, solid).translate([0, 0, 0]); own.numTri(); return own; }); // settled now, so it does not hang on to what it was made from
  known.set(name, made);
  return made;
}
function tidy() { // kept to what a busy drawing needs
  for (const [name, one] of known) { if (known.size <= 600) break; one.delete(); known.delete(name); }
  if (pairs.size > 40000) pairs.clear();
}

function meshOf(whole: Manifold): Mesh {
  const mesh = whole.getMesh64();
  const points: Vec[] = Array.from({ length: mesh.numVert }, (_, i) => [mesh.vertProperties[i * mesh.numProp], mesh.vertProperties[i * mesh.numProp + 1], mesh.vertProperties[i * mesh.numProp + 2]]);
  const same = Array.from({ length: mesh.numVert }, (_, i) => i); // corners the kernel keeps twice, once for each side they belong to
  mesh.mergeFromVert.forEach((from, i) => { same[Number(from)] = Number(mesh.mergeToVert[i]); });
  const triangles = Array.from({ length: mesh.numTri }, (_, i): [number, number, number] => [same[Number(mesh.triVerts[i * 3])], same[Number(mesh.triVerts[i * 3 + 1])], same[Number(mesh.triVerts[i * 3 + 2])]]);
  return { points, triangles, faces: [] };
}

// Gives triangles that lie in one plane, side by side, the same number.
export function facesOf({ points, triangles }: Mesh): number[] {
  const normals = triangles.map(([a, b, c]) => cross(minus(points[b], points[a]), minus(points[c], points[a])));
  const owner = new Map<string, number>();
  triangles.forEach(([a, b, c], i) => { owner.set(`${a},${b}`, i); owner.set(`${b},${c}`, i); owner.set(`${c},${a}`, i); });
  const faces = triangles.map(() => -1);
  // The biggest first, since a sliver cannot say which way it looks.
  for (const seed of triangles.map((_, i) => i).sort((a, b) => size(normals[b]) - size(normals[a]))) {
    if (faces[seed] >= 0) continue;
    const N = scaled(normals[seed], 1 / (size(normals[seed]) || 1));
    const off = dot(N, points[triangles[seed][0]]);
    faces[seed] = seed;
    const work = [seed];
    while (work.length) {
      const [a, b, c] = triangles[work.pop()!];
      for (const key of [`${b},${a}`, `${c},${b}`, `${a},${c}`]) {
        const next = owner.get(key);
        if (next === undefined || faces[next] >= 0 || dot(normals[next], N) < 0.99999 * size(normals[next]) - 1e-7 || triangles[next].some((i) => Math.abs(dot(points[i], N) - off) > 1e-5)) continue;
        faces[next] = seed;
        work.push(next);
      }
    }
  }
  return faces;
}

const real = (drawing: Drawing) => drawing.solids.filter((solid) => solid.material !== 'panel');

// One piece with its shapes cut through it. Null until the kernel is here.
export function carved(solid: Solid): Mesh | null {
  if (!engine) return null;
  try { return using((keep) => { const one = solidOf(keep, solid); if (one.isEmpty()) return null; const mesh = meshOf(one); return { ...mesh, faces: facesOf(mesh) }; }); } catch { return null; }
}

// The whole drawing as one closed skin, with nothing hidden inside it.
export function joined(drawing: Drawing): Mesh | null {
  if (!engine) return null;
  try { return using((keep) => { const one = keep(engine!.Manifold.union(real(drawing).map((solid) => kept(solid)))); return one.isEmpty() || one.status() !== 'NoError' ? null : meshOf(one); }); } catch { return null; }
}

// Pieces that take up the same space, and pieces a cut has gone right across.
export function fitOf(drawing: Drawing): Fit | null {
  if (!engine) return null;
  const labels = new Map(drawing.parts.map((part) => [part.id, part.label]));
  try {
    tidy();
    const list = real(drawing).filter((solid) => solid.part && !solid.seam).map((solid) => { const c = cornersOf(solid); return { solid, name: nameFor(solid), lo: [0, 1, 2].map((i) => Math.min(...c.map((p) => p[i]))), hi: [0, 1, 2].map((i) => Math.max(...c.map((p) => p[i]))) }; }).sort((a, b) => a.lo[0] - b.lo[0]);
    const clashes: Clash[] = [];
    for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length && list[j].lo[0] < list[i].hi[0]; j += 1) {
      const [a, b] = [list[i], list[j]];
      if (a.solid.part === b.solid.part || [0, 1, 2].some((k) => Math.min(a.hi[k], b.hi[k]) - Math.max(a.lo[k], b.lo[k]) < 0.5)) continue;
      const both = a.name < b.name ? `${a.name}${b.name}` : `${b.name}${a.name}`;
      let cm3 = pairs.get(both);
      if (cm3 === undefined) {
        const [one, two] = [kept(a.solid, a.name), kept(b.solid, b.name)];
        const shared = using((keep) => { const common = keep(one.intersect(two)); return common.isEmpty() ? 0 : common.volume() / 1000; });
        // The tip of a brace in a corner is trimmed at the bench. More than that is a mistake in the drawing.
        cm3 = shared > 0.2 && shared > Math.min(10, (Math.min(one.volume(), two.volume()) / 1000) * 0.015) ? shared : 0;
        pairs.set(both, cm3);
      }
      if (cm3) clashes.push({ ids: [a.solid.part!, b.solid.part!], labels: [a.solid, b.solid].map((one) => labels.get(one.part!) ?? one.label) as [string, string], cm3 });
    }
    const apart = list.filter((one) => one.solid.bites?.length && using((keep) => kept(one.solid, one.name).decompose().map(keep).filter((bit) => bit.volume() > 50).length) !== 1).map(({ solid }) => ({ id: solid.part!, label: labels.get(solid.part!) ?? solid.label }));
    return { clashes: clashes.sort((a, b) => b.cm3 - a.cm3), apart };
  } catch { return null; }
}
