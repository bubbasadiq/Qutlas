// Real solids: joining pieces into one, cutting shapes through them, and finding pieces that run into each other.
// The work is done by Manifold (Apache 2.0), which runs on the visitor's own device. It is only fetched when a drawing needs it.
import type { Brought } from './brought.ts';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { Drawing } from './job.ts';
import { cellsIn, depthsIn, gapAt, gapsOf, mostCells } from './core.ts';
import { easedMesh } from './ease.ts';
import { volumeOf, type Made } from './forms.ts';
import { mend, readStl } from './mend.ts';
import { bitesOf, reachOf, standing, type Push, type Solid } from './solid.ts';
import { stuff, type Stuff } from './stuff.ts';
import type { Vec } from './vec.ts';

// Corners as x, y, z one after another, and three corner numbers for each triangle. Depth comes towards you, as three.js and STEP have it.
export type Mesh = { points: Float64Array; triangles: Uint32Array };
type Clash = { ids: [string, string]; labels: [string, string]; cm3: number };
type Piece = { id: string; label: string };
export type Fit = { clashes: Clash[]; apart: Piece[]; gone: Piece[] }; // apart: a cut went right across, so the piece falls in two. gone: a cut took all of it

let engine: ManifoldToplevel | null = null;
let coming: Promise<boolean> | null = null;
export const kernelReady = () => engine !== null;
// Says whether it is there. Without it everything else still works, so a failure is only tried again next time.
export function loadKernel(from?: string): Promise<boolean> { // from: where the kernel's file is, for work done away from the page
  coming ??= import('manifold-3d').then(async ({ default: open }) => { const found = await open(from ? { locateFile: () => from } : undefined); found.setup(); engine = found; return true; }).catch(() => { coming = null; return false; });
  return coming;
}

// Runs some work and hands back the memory the kernel used for it.
function using<T>(work: (keep: <K extends { delete: () => void }>(one: K) => K) => T): T {
  const all: { delete: () => void }[] = [];
  try { return work((one) => { all.push(one); return one; }); } finally { for (const one of all) one.delete(); }
}
type Keep = Parameters<Parameters<typeof using>[0]>[0];

function push(keep: Keep, { at, U, V, W, deep, loops }: Push): Manifold {
  const { Manifold: M, CrossSection } = engine!;
  return keep(keep(M.extrude(keep(CrossSection.evenOdd(loops)), deep)).transform([...U, 0, ...V, 0, ...W, 0, ...at, 1]));
}
const solidFrom = (keep: Keep, { points, triangles }: Mesh): Manifold => { const { Mesh64, Manifold: M } = engine!; return keep(new M(new Mesh64({ numProp: 3, vertProperties: points, triVerts: triangles }))); };
function solidOf(keep: Keep, solid: Solid): Manifold {
  const { ease, holes } = solid;
  // Rounding follows the outline and the shapes cut in it. Drilled holes stay sharp, so they are taken out after.
  const eased = ease && !solid.made ? solidFrom(keep, easedMesh(standing({ ...solid, holes: undefined }), ease)) : null;
  const whole = solid.made ? solidFrom(keep, meshFrom(solid.made)) : eased ? (holes?.length ? keep(eased.intersect(push(keep, standing({ ...solid, inner: undefined })))) : eased) : push(keep, standing(solid));
  const tools = bitesOf(solid).map((bite) => push(keep, bite));
  const group = (list: Solid[]) => keep(engine!.Manifold.union(list.map((one) => solidOf(keep, one))));
  let one = tools.length ? keep(whole.subtract(keep(engine!.Manifold.union(tools)))) : whole;
  if (solid.more?.length) one = keep(one.add(group(solid.more)));
  if (solid.only?.length) one = keep(one.intersect(group(solid.only)));
  if (solid.less?.length) one = keep(one.subtract(group(solid.less)));
  if (solid.coped) { const lumps = one.decompose().map(keep); if (lumps.length > 1) one = lumps.reduce((big, lump) => (lump.volume() > big.volume() ? lump : big)); }
  return one;
}
// Every closed skin in a mesh with at least this much inside it, each on its own.
function apartIn({ points: P, triangles: T }: Mesh, least: number, together = false): Mesh[] { // together: back as one, less anything too small
  const lead = Int32Array.from({ length: T.length / 3 }, (_, i) => i); // sides that share an edge go together. Sharing a corner is only touching
  const of = (i: number) => { let n = i; while (lead[n] !== n) { lead[n] = lead[lead[n]]; n = lead[n]; } return n; };
  const edges = new Map<number, number>();
  const many = P.length / 3;
  for (let i = 0; i < T.length; i += 1) { const [a, b] = [T[i], T[i % 3 === 2 ? i - 2 : i + 1]]; const other = edges.get(b * many + a); if (other === undefined) edges.set(a * many + b, Math.floor(i / 3)); else lead[of(other)] = of(Math.floor(i / 3)); }
  const all = new Map<number, { mm3: number; triangles: number[] }>();
  for (let i = 0; i < T.length; i += 3) {
    const [a, b, c] = [T[i] * 3, T[i + 1] * 3, T[i + 2] * 3];
    const key = of(i / 3);
    let one = all.get(key);
    if (!one) all.set(key, one = { mm3: 0, triangles: [] });
    one.mm3 += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6;
    one.triangles.push(T[i], T[i + 1], T[i + 2]);
  }
  const worth = [...all.values()].filter((one) => (together ? Math.abs(one.mm3) : one.mm3) > least);
  return (together ? [{ triangles: worth.flatMap((one) => one.triangles) }] : worth).map(({ triangles }) => {
    const at = new Map<number, number>();
    const points: number[] = [];
    const own = triangles.map((i) => { let n = at.get(i); if (n === undefined) { n = at.size; at.set(i, n); points.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); } return n; });
    return { points: Float64Array.from(points), triangles: Uint32Array.from(own) };
  });
}
// The same with its lattice cut inside it. Gaps too small to be worth opening stay solid, and every other one gets a way out underneath.
function latticed(keep: Keep, whole: Manifold, solid: Solid): Manifold {
  const { core } = solid;
  if (!core) return whole;
  const { Manifold: M } = engine!;
  if (cellsIn(core, whole.volume(), whole.surfaceArea()) > mostCells * 1.5) return whole; // far too fine to work out
  const step = Math.min(core.cell / 7, core.kind === 'struts' ? core.web * 0.8 : core.cell);
  const deep = depthsIn(meshOf(whole), core.wall + 2.5 * step, Math.min(step, core.wall));
  const box = { min: deep.lo.map((n) => n + core.wall * 0.9) as Vec, max: deep.hi.map((n) => n - core.wall * 0.9) as Vec };
  if (box.min.some((n, k) => box.max[k] - n < step)) return whole;
  const gaps = gapsOf(core).flatMap((side) => {
    const open = gapAt(core, side, true);
    return apartIn(meshOf(keep(M.levelSet(([x, y, z]) => Math.min(open(x, y, z), deep.at(x, y, z) - core.wall), box, step))), core.cell ** 3 * 0.4).map((one) => solidFrom(keep, one));
  });
  if (!gaps.length) return whole;
  const out: Manifold[] = [];
  const r = core.drain / 2;
  if (r) for (const gap of gaps) {
    const { points } = meshOf(gap);
    let low = Infinity;
    for (let i = 1; i < points.length; i += 3) low = Math.min(low, points[i]);
    const floor: Vec[] = [];
    for (let i = 0; i < points.length; i += 3) if (points[i + 1] < low + step * 0.25) floor.push([points[i], points[i + 1], points[i + 2]]);
    const mid = [0, 2].map((k) => floor.reduce((sum, p) => sum + p[k] / floor.length, 0));
    const from = ([x, , z]: Vec, [a, b]: number[]) => Math.hypot(x - a, z - b);
    const first = floor.reduce((best, p) => (from(p, mid) < from(best, mid) ? p : best));
    const second = floor.reduce((best, p) => (from(p, [first[0], first[2]]) > from(best, [first[0], first[2]]) ? p : best)); // one to empty it, one to let air in
    const long = core.wall * 2 + 1 + core.cell / 4;
    for (const [x, y, z] of from(second, [first[0], first[2]]) > core.drain * 2 ? [first, second] : [first]) out.push(keep(keep(keep(M.cylinder(long, r, r, 20)).rotate([90, 0, 0])).translate([x, y + core.cell / 4, z])));
  }
  // Gaps that only touched others along a line are shut off once it is cut, and nothing would ever come out of them.
  const [clean] = apartIn(meshOf(keep(whole.subtract(keep(M.union([...gaps, ...out]))))), core.cell ** 3 * 0.4, true);
  return solidFrom(keep, clean);
}
// A skin worked out by us, with depth turned to come towards you.
function meshFrom({ points, faces }: Made): Mesh {
  const stood = { points: points.map((n, i) => (i % 3 === 2 ? -n : n)), faces };
  const way = volumeOf(stood) < 0 ? [0, 2, 1] : [0, 1, 2];
  return { points: Float64Array.from(stood.points), triangles: Uint32Array.from(faces.flatMap((face) => way.map((i) => face[i]))) };
}

// Pieces and pairs worked out before, so changing one bar does not mean checking the whole gate again.
const known = new Map<string, Manifold>();
const pairs = new Map<string, number>();
const nameFor = ({ core, at, u, v, w, hollow, face, inner, holes, bites, ease, made, less, more, only, coped }: Solid): string => JSON.stringify([core, coped, at, u, v, w, hollow, face, inner, holes, bites, ease, made?.id ?? made?.points, ...[less, more, only].map((list) => list?.map(nameFor))]);
function kept(solid: Solid, inside = false): Manifold { // inside: with its lattice
  const name = `${inside && solid.core ? 'in' : ''}${nameFor(solid)}`;
  const found = known.get(name);
  if (found) { known.delete(name); known.set(name, found); return found; } // last used goes to the end
  const made = using((keep) => { const own = (inside ? latticed(keep, solidOf(keep, solid), solid) : solidOf(keep, solid)).translate([0, 0, 0]); own.numTri(); return own; }); // settled now, so it does not hang on to what it was made from
  known.set(name, made);
  return made;
}
function tidy() { // kept to what a busy drawing needs
  const inner = [...known.keys()].filter((name) => name.startsWith('in')); // a lattice is a hundred times the size of anything else
  for (const name of inner.slice(0, -6)) { known.get(name)!.delete(); known.delete(name); }
  for (const [name, one] of known) { if (known.size <= 600) break; one.delete(); known.delete(name); }
  if (pairs.size > 40000) pairs.clear();
}

function meshOf(whole: Manifold): Mesh {
  const mesh = whole.getMesh64();
  const each = mesh.numProp;
  const points = each === 3 ? Float64Array.from(mesh.vertProperties) : Float64Array.from({ length: mesh.numVert * 3 }, (_, i) => mesh.vertProperties[Math.floor(i / 3) * each + (i % 3)]);
  // The kernel keeps some corners twice, once for each side they belong to.
  const same = Uint32Array.from({ length: mesh.numVert }, (_, i) => i);
  mesh.mergeFromVert.forEach((from, i) => { same[Number(from)] = Number(mesh.mergeToVert[i]); });
  return { points, triangles: Uint32Array.from(mesh.triVerts, (i) => same[Number(i)]) };
}

// Everything we make. A solar panel is only there so the drawing makes sense.
export const realOf = (drawing: Drawing) => drawing.solids.filter((solid) => solid.material !== 'panel');

// One piece with its shapes cut through it. Null until the kernel is here.
export function carved(solid: Solid, inside = false): Mesh | null {
  if (!engine) return null;
  try { return using((keep) => { const one = inside && solid.core ? kept(solid, true) : solidOf(keep, solid); return one.isEmpty() ? null : meshOf(one); }); } catch { return null; }
}

// How much there is of some pieces: metal or wood, the skin to paint, and the point it balances on.
export type About = { cm3: number; m2: number; at: Vec };
export function aboutOf({ drawing, ids }: { drawing: Drawing; ids: string[] }): About | null {
  if (!engine) return null;
  const list = realOf(drawing).filter((solid) => !ids.length || ids.includes(solid.part ?? ''));
  let [mm3, mm2, mass] = [0, 0, 0];
  const sum: Vec = [0, 0, 0];
  for (const solid of list) {
    const mesh = carved(solid, true);
    if (!mesh) continue;
    const { points: p, triangles: t } = mesh;
    const dense = stuff[solid.material as Stuff]?.kgPerM3 ?? 1;
    for (let i = 0; i < t.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k): Vec => [p[t[i + k] * 3], p[t[i + k] * 3 + 1], p[t[i + k] * 3 + 2]]);
      const [u, v] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      mm2 += Math.hypot(...n) / 2;
      const six = (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]) / 6;
      mm3 += six; mass += six * dense;
      for (const k of [0, 1, 2]) sum[k] += (six * dense * (a[k] + b[k] + c[k])) / 4;
    }
  }
  return mass ? { cm3: Math.abs(mm3) / 1000, m2: mm2 / 1e6, at: [sum[0] / mass, sum[1] / mass, -sum[2] / mass] } : null;
}

// Every piece as its own closed skin, for the 3D files that keep them apart.
export type Skin = Mesh & { label: string; part: string; material: Stuff; colour: string };
export function skinsOf(drawing: Drawing): Skin[] | null {
  if (!engine) return null;
  tidy();
  const labels = new Map(drawing.parts.map((part) => [part.id, part.label]));
  return [...realOf(drawing), ...(drawing.fixed ?? [])].flatMap((solid) => { const mesh = carved(solid, true); const material = solid.material as Stuff; return mesh ? [{ ...mesh, label: labels.get(solid.part ?? '') ?? solid.label, part: solid.part ?? '', material, colour: solid.look?.c ?? stuff[material].look.color }] : []; });
}

// The whole drawing as one closed skin, with nothing hidden inside it.
export function joined(drawing: Drawing, inside = false): Mesh | null {
  if (!engine) return null;
  try { return using((keep) => { const one = keep(engine!.Manifold.union(realOf(drawing).map((solid) => kept(solid, inside)))); return one.isEmpty() || one.status() !== 'NoError' ? null : meshOf(one); }); } catch { return null; }
}

// The drawing as it is inside, for looking at once it is cut open: every piece with a lattice as the closed skin it really is.
export function openedUp(drawing: Drawing): Drawing | null {
  if (!engine) return null;
  tidy();
  return { ...drawing, solids: drawing.solids.map((solid) => {
    const mesh = solid.core && carved(solid, true);
    if (!mesh) return solid;
    const faces = Array.from({ length: mesh.triangles.length / 3 }, (_, i) => [...mesh.triangles.subarray(i * 3, i * 3 + 3)]);
    return { ...solid, core: undefined, ease: undefined, face: undefined, bites: undefined, holes: undefined, more: undefined, less: undefined, only: undefined, fine: true, made: { points: Array.from(mesh.points, (n, i) => (i % 3 === 2 ? -n : n)), faces } };
  }) };
}

// Pieces that take up the same space, and pieces a cut has gone right across.
export function fitOf(drawing: Drawing): Fit | null {
  if (!engine) return null;
  const labels = new Map(drawing.parts.map((part) => [part.id, part.label]));
  try {
    tidy();
    const list = realOf(drawing).filter((solid) => solid.part && !solid.seam).map((solid) => ({ solid, name: nameFor(solid), ...reachOf(solid) })).sort((a, b) => a.lo[0] - b.lo[0]);
    const clashes: Clash[] = [];
    for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length && list[j].lo[0] < list[i].hi[0]; j += 1) {
      const [a, b] = [list[i], list[j]];
      if (a.solid.part === b.solid.part || [0, 1, 2].some((k) => Math.min(a.hi[k], b.hi[k]) - Math.max(a.lo[k], b.lo[k]) < 0.5)) continue;
      const both = a.name < b.name ? `${a.name}${b.name}` : `${b.name}${a.name}`;
      let cm3 = pairs.get(both);
      if (cm3 === undefined) {
        const [one, two] = [kept(a.solid), kept(b.solid)];
        const shared = using((keep) => { const common = keep(one.intersect(two)); return common.isEmpty() ? 0 : common.volume() / 1000; });
        // The tip of a brace in a corner is trimmed at the bench. More than that is a mistake in the drawing.
        cm3 = shared > 0.2 && shared > Math.min(10, (Math.min(one.volume(), two.volume()) / 1000) * 0.015) ? shared : 0;
        pairs.set(both, cm3);
      }
      if (cm3) clashes.push({ ids: [a.solid.part!, b.solid.part!], labels: [a.solid, b.solid].map((one) => labels.get(one.part!) ?? one.label) as [string, string], cm3 });
    }
    const [apart, gone]: [Piece[], Piece[]] = [[], []];
    for (const { solid } of list) {
      if (!solid.bites?.length && !solid.less?.length && !solid.only?.length) continue;
      const bits = using((keep) => kept(solid).decompose().map(keep).filter((bit) => bit.volume() > 50).length);
      if (bits !== 1) (bits ? apart : gone).push({ id: solid.part!, label: labels.get(solid.part!) ?? solid.label });
    }
    return { clashes: clashes.sort((a, b) => b.cm3 - a.cm3), apart, gone };
  } catch { return null; }
}

// A 3D file from somewhere else (STL), closed up if it was broken, with its size and how much of it there is. Null if it is not a solid at all.
export type Checked = { mesh: Mesh; span: Vec; cm3: number; gaps: number; turned: number };
export function checkFile(bytes: ArrayBuffer): Checked | null {
  if (!engine) return null;
  const mended = mend(readStl(bytes));
  if (!mended) return null;
  try {
    return using((keep) => {
      const one = solidFrom(keep, mended);
      if (one.status() !== 'NoError' || one.isEmpty()) return null;
      const { min, max } = one.boundingBox();
      return { mesh: meshOf(one), span: [max[0] - min[0], max[1] - min[1], max[2] - min[2]], cm3: one.volume() / 1000, gaps: mended.gaps, turned: mended.turned };
    });
  } catch { return null; }
}

// A part from a file, ready to work on: closed, about its own middle, with no more sides than a phone can turn round. Files stand on their z, the drawing on its y.
export type Came = { part: Brought; at: Vec; gaps: number };
export function bringFile(bytes: ArrayBuffer): Came | null {
  if (!engine) return null;
  const mended = mend(readStl(bytes));
  if (!mended) return null;
  try {
    return using((keep) => {
      const one = solidFrom(keep, mended);
      if (one.status() !== 'NoError' || one.isEmpty()) return null;
      const { min, max } = one.boundingBox();
      const size = [0, 1, 2].map((i) => max[i] - min[i]);
      const mid = [0, 1, 2].map((i) => (max[i] + min[i]) / 2);
      const under = (most: number, least: number) => { let now = keep(one.simplify(least)); if (now.isEmpty()) now = one; for (let by = least; now.numTri() > most && by < Math.max(...size) / 20; by *= 2) { const next = keep(one.simplify(by)); if (next.isEmpty()) break; now = next; } return now; };
      const skin = (whole: Manifold) => { const { points: p, triangles: t } = meshOf(whole); return { points: Array.from({ length: p.length }, (_, i) => { const k = [0, 2, 1][i % 3]; return p[i - (i % 3) + k] - mid[k]; }), faces: Array.from({ length: t.length / 3 }, (_, i) => [t[i * 3], t[i * 3 + 1], t[i * 3 + 2]]) }; };
      const full = under(12000, Math.max(...size) / 1e5);
      return { part: { ...skin(full), light: skin(under(2500, Math.max(...size) / 5000)), span: [size[0], size[2], size[1]], mm3: one.volume(), mm2: one.surfaceArea() }, at: [mid[0], mid[2], mid[1]], gaps: mended.gaps };
    });
  } catch { return null; }
}

// What a cut across the whole drawing shows: the metal of each piece where the knife went, as seen from the front, the side or above.
export type Cross = { part?: string; material: Solid['material']; loops: [number, number][][] }[];
export function crossOf({ drawing, axis, at }: { drawing: Drawing; axis: 0 | 1 | 2; at: number }): Cross | null { // at: in mm of the drawing
  if (!engine) return null;
  tidy();
  // The way through becomes up, so the kernel's own slice can do it. Columns of a 4 by 4.
  const turn = ([[0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1], [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1], [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]] as const)[axis];
  try {
    return realOf(drawing).flatMap((solid) => { const { lo, hi } = reachOf(solid); if (lo[axis] >= at || hi[axis] <= at) return []; return using((keep) => { const loops = keep(keep(kept(solid, true).transform([...turn])).slice(axis === 2 ? -at : at)).toPolygons().map((loop) => loop.map(([x, y]): [number, number] => [x, y])); return loops.length ? [{ part: solid.part, material: solid.material, loops }] : []; }); });
  } catch { return null; }
}

// Swings some pieces about a line and says how far they get before they hit something, in degrees.
export function swingOf({ drawing, ids, at, axis, to }: { drawing: Drawing; ids: string[]; at: Vec; axis: 0 | 1 | 2; to: number }): { free: number; hits?: string } | null {
  if (!engine) return null;
  try {
    return using((keep) => {
      const all = realOf(drawing);
      const moving = all.filter((solid) => ids.includes(solid.part ?? ''));
      const still = all.filter((solid) => !ids.includes(solid.part ?? ''));
      if (!moving.length || !still.length) return { free: Math.abs(to) };
      const M = engine!.Manifold;
      const leaf = keep(keep(M.union(moving.map((solid) => kept(solid)))).translate([-at[0], -at[1], at[2]]));
      const touch = (angle: number, solid: Solid) => { const turned = keep(keep(leaf.rotate([axis === 0 ? -angle : 0, axis === 1 ? -angle : 0, axis === 2 ? angle : 0])).translate([at[0], at[1], -at[2]])); const both = keep(turned.intersect(kept(solid))); return both.isEmpty() ? 0 : both.volume(); };
      const start = still.map((solid) => touch(0, solid)); // hinges already overlap a little
      const steps = Math.max(4, Math.ceil(Math.abs(to) / 5));
      for (let i = 1; i <= steps; i += 1) {
        const angle = (to * i) / steps;
        const hit = still.findIndex((solid, j) => touch(angle, solid) > start[j] + 300);
        if (hit >= 0) return { free: Math.abs((to * (i - 1)) / steps), hits: drawing.parts.find((part) => part.id === still[hit].part)?.label ?? still[hit].label };
      }
      return { free: Math.abs(to) };
    });
  } catch { return null; }
}
// How far a pin needs to turn a point about a line, in the drawing's own space.
export function turnedAbout(p: Vec, at: Vec, axis: 0 | 1 | 2, degrees: number): Vec {
  const [i, j] = ([[1, 2], [2, 0], [0, 1]] as const)[axis];
  const a = (degrees * Math.PI) / 180;
  const out: Vec = [...p];
  const [x, y] = [p[i] - at[i], p[j] - at[j]];
  out[i] = at[i] + x * Math.cos(a) - y * Math.sin(a);
  out[j] = at[j] + x * Math.sin(a) + y * Math.cos(a);
  return out;
}
