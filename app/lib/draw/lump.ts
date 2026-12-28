// How hard a solid block works under a load. Unlike bars and sheet, which are taken as lines and skins, every part of the inside is worked out.
// Pieces that touch are taken as one, as if they were cut from the same lump.
import { resized } from './block.ts';
import { bodyOf } from './body.ts';
import { setForm } from './craft.ts';
import { itemOf, setItem } from './edit.ts';
import { boltHolding, boltIn, shared, sizesFor, type Wall } from './holding.ts';
import { worldAt, type Drawing, type FormItem } from './job.ts';
import { carved, joined, type Mesh } from './kernel.ts';
import type { Load, Result } from './load.ts';
import { depthsIn, fullness, softened } from './core.ts';
import { draw, findModel, type Edits, type Item, type Sizes } from './models.ts';
import { rulesOf } from './shop.ts';
import { felt, landing, lastingIn } from './shake.ts';
import { type Solid } from './solid.ts';
import { bodyFrom, facesOf, hard, pulled, solver, type Face3 } from './solve.ts';
import { isMetal, stuff, type Stuff } from './stuff.ts';
import { fill } from './tets.ts';
import { cross, dot, minus, plus, scaled, size, type Vec } from './vec.ts';

const g = 9.81;
const solidForms = ['block', 'spin'];
// Whether it is chunky all through, so that it has to be worked out as a solid.
export function blocky(drawing: Drawing): boolean {
  const all = drawing.solids.filter((one) => one.material !== 'panel');
  if (!all.length || all.length > 40 || drawing.parts.some((part) => part.kind === 'tube' || part.kind === 'slant')) return false;
  const formOf = (solid: Solid) => { const part = drawing.parts.find((one) => one.id === solid.part); return part?.kind === 'form' && part.item?.type === 'form' ? part.item as FormItem : null; };
  const thick = all.map((solid) => {
    const form = formOf(solid);
    if (form) return solidForms.includes(form.form) || (form.form === 'blend' && !form.p.t) || (form.form === 'free' && (!form.p.t || form.p.t >= 10)) ? 1 : 0;
    if (solid.made || solid.hollow || solid.seam) return 0;
    const [a, b] = [size(solid.u), size(solid.v), size(solid.w)].sort((p, q) => p - q);
    return a / b;
  });
  return thick.some((n) => n >= 0.25) && thick.every((n) => n >= 0.12);
}

// Every round hole: a place on its middle line, which way it runs, and how wide it is.
type Bore = { at: Vec; way: Vec; r: number };
const unit = (one: Vec) => scaled(one, 1 / size(one));
function roundIn({ face, at, u, v, w }: Solid): Bore | null {
  if (!face || face.length < 24) return null;
  const mid = face.reduce<[number, number]>(([a, b], [x, y]) => [a + x / face.length, b + y / face.length], [0, 0]);
  const all = face.map(([x, y]) => Math.hypot(x - mid[0], y - mid[1]));
  if (Math.max(...all) - Math.min(...all) > 0.05 * Math.max(...all)) return null;
  return { at: plus(at, plus(scaled(unit(u), mid[0]), scaled(unit(v), mid[1]))), way: unit(w), r: Math.max(...all) };
}
const boresOf = (drawing: Drawing): Bore[] => drawing.solids.flatMap((solid) => [
  ...(solid.holes ?? []).map(({ x, y, d }): Bore => ({ at: plus(solid.at, plus(scaled(unit(solid.u), x), scaled(unit(solid.v), y))), way: unit(solid.w), r: d / 2 })),
  ...(solid.less ?? []).flatMap((one) => roundIn(one) ?? []),
]).filter((one, i, all) => !all.some((other, j) => i !== j && Math.abs(dot(other.way, one.way)) > 0.999 && size(cross(minus(other.at, one.at), one.way)) < 0.1 && (other.r < one.r - 0.01 || (Math.abs(other.r - one.r) <= 0.01 && j < i)))); // the wider mouth of a countersunk one is the same hole

// Whether a place is inside a closed skin: a line from it goes out through the skin an odd number of times.
function insideOf({ points: P, triangles: T }: Mesh, [x, y, z]: Vec): boolean {
  let hits = 0;
  for (let t = 0; t < T.length; t += 3) {
    const [a, b, c] = [T[t] * 3, T[t + 1] * 3, T[t + 2] * 3];
    const [ay, az, by, bz, cy, cz] = [P[a + 1] - y, P[a + 2] - z, P[b + 1] - y, P[b + 2] - z, P[c + 1] - y, P[c + 2] - z];
    const [p, q, r] = [by * cz - bz * cy, cy * az - cz * ay, ay * bz - az * by];
    if (((p >= 0 && q >= 0 && r >= 0) || (p <= 0 && q <= 0 && r <= 0)) && p + q + r && (P[a] * p + P[b] * q + P[c] * r) / (p + q + r) > x) hits += 1;
  }
  return hits % 2 === 1;
}

// A piece in layers is worked out as the smooth shape they make. The steps up its side are only as sharp as they are cut.
function smoothed(drawing: Drawing): Drawing {
  const items = drawing.parts.flatMap((part) => (part.kind === 'form' && part.item?.type === 'form' && part.item.form === 'free' && part.item.p.layer ? [{ id: part.id, item: part.item as FormItem }] : []));
  if (!items.length) return drawing;
  const solids = drawing.solids.filter((solid) => !items.some((one) => one.id === solid.part));
  for (const { id, item } of items) {
    const was = drawing.solids.find((solid) => solid.part === id)!;
    const body = bodyOf({ ...item, p: { ...item.p, layer: 0 } });
    const bit = body.bits[0];
    if (!('made' in bit)) continue;
    const points = bit.made.points.flatMap((_, i, all) => (i % 3 ? [] : worldAt(item, all[i] - body.middle[0], all[i + 1] - body.middle[1], all[i + 2] - body.middle[2])));
    solids.push({ label: was.label, material: was.material, piece: was.piece, part: id, bites: was.bites, at: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], w: [0, 0, 1], made: { points, faces: bit.made.faces } });
  }
  return { ...drawing, solids };
}
export function lumpOf({ drawing: given, load }: { drawing: Drawing; load: Load }, cells = 1000): Result {
  const drawing = smoothed(given);
  const none = (why: string): Result => ({ use: {}, worst: null, sag: 0, sagOk: true, most: 0, tips: false, why });
  if (load.held === 'floor' && load.life && !['often', 'knock'].includes(load.life)) return none('Shaken like this, it would walk across the floor. Bolt it down.');
  const whole = joined(drawing);
  if (!whole) return none('This shape could not be worked out.');
  const points = whole.points.map((n, i) => (i % 3 === 2 ? -n : n)); // the drawing measures depth going away
  const filled = fill({ points, triangles: whole.triangles }, cells);
  if (!filled) return none('This shape could not be worked out.');
  // Which piece each small block belongs to, where there is more than one.
  const pieces = drawing.solids.filter((one) => one.material !== 'panel').map((one) => ({ id: one.part ?? one.piece ?? '', material: one.material as Stuff, mesh: carved(one) }));
  const mats = pieces.map((one) => one.material);
  const homes = new Int32Array(filled.tets.length / 4);
  if (pieces.length > 1) for (let e = 0; e < homes.length; e += 1) { const p = [0, 1, 2].map((k) => [0, 1, 2, 3].reduce((sum, i) => sum + filled.points[filled.tets[e * 4 + i] * 3 + k], 0) / 4) as Vec; homes[e] = Math.max(0, pieces.findIndex((one) => one.mesh && insideOf(one.mesh, [p[0] + 1.3e-5, p[1] + 0.7e-5, -p[2] + 1.1e-5]))); }
  // A lattice inside gives more than solid does. Each small block is taken as part skin and part lattice, by how much of it is within the skin.
  const cores = drawing.solids.filter((one) => one.material !== 'panel').map((one) => one.core);
  const skins = cores.map((core, m) => { const mesh = pieces[m].mesh; return core && mesh ? depthsIn(mesh, core.wall * 3, core.wall) : null; });
  const soft = cores.map((core) => (core ? { ...softened(core), full: fullness(core) } : null));
  const skinned = Float64Array.from(homes, (m, e) => {
    const [deep, core] = [skins[m], cores[m]];
    if (!deep || !core) return 1;
    let inSkin = 0;
    const spread = 48;
    for (let s = 0; s < spread; s += 1) { // evenly through the block
      let [a, b, c] = [(s + 0.5) / spread, (s * 0.6180339887 + 0.31) % 1, (s * 0.7548776662 + 0.17) % 1].sort((x, y) => x - y);
      [a, b, c] = [a, b - a, c - b];
      const share = [a, b, c, 1 - a - b - c];
      const [x, y, z] = [0, 1, 2].map((k) => share.reduce((sum, n, i) => sum + n * filled.points[filled.tets[e * 4 + i] * 3 + k], 0));
      if (deep.at(x, y, -z) < core.wall) inSkin += 1;
    }
    return inSkin / spread;
  });
  const stiffAt = (e: number) => { const m = homes[e]; const E = rulesOf(mats[m]).E; return soft[m] ? E * (skinned[e] + (1 - skinned[e]) * soft[m]!.E) : E; };
  const body = bodyFrom(filled.points, filled.tets, stiffAt);
  const { nodes, ten, vol } = body;
  const n = nodes.length / 3;
  const at = (i: number): Vec => [nodes[i * 3], nodes[i * 3 + 1], nodes[i * 3 + 2]];
  const faces = facesOf(body);
  const lo = [0, 1, 2].map((k) => { let a = Infinity; for (let i = k; i < nodes.length; i += 3) a = Math.min(a, nodes[i]); return a; });
  const hi = [0, 1, 2].map((k) => { let a = -Infinity; for (let i = k; i < nodes.length; i += 3) a = Math.max(a, nodes[i]); return a; });
  const span = hi.map((one, k) => one - lo[k]);
  const bores = boresOf(drawing);
  const inBore = (p: Vec, bore: Bore) => { const d = minus(p, bore.at); return size(minus(d, scaled(bore.way, dot(d, bore.way)))) < bore.r * 1.04 + 0.05; };

  // ---- what holds it
  const { held } = load;
  const stuck = new Uint8Array(n * 3);
  const levels: [number, number][] = held === 'floor' || held === 'bolted' ? [[1, -1]] : held === 'back' ? [[2, 1]] : held === 'left' ? [[0, -1]] : held === 'right' ? [[0, 1]] : held === 'sides' ? [[0, -1], [0, 1]] : [];
  const level = ([k, way]: [number, number]) => (way > 0 ? hi[k] : lo[k]);
  const resting = levels.map((one) => { const [k, way] = one; const list = new Set<number>(); for (const face of faces) if (face.out[k] * way > 0.7 && Math.abs(face.middle[k] - level(one)) < span[k] * 0.02 + 0.3) for (const i of face.n) list.add(i); return { k, way, list: [...list] }; });
  const boltsIn: Bore[][] = [];
  const pressed = new Set<number>(); // resting against the wall, which can push but not pull
  const heads = new Set<number>(); // under the head of a bolt, which stops it lifting and nothing else
  // A bolt into a wall stops the block sliding, and its head stops it coming away. It is not glued to its hole.
  const catchBolt = (bore: Bore, k: number, way: number) => {
    const mine = new Set<number>();
    for (const face of faces) if (inBore(face.middle as Vec, bore) && Math.abs(dot(face.out as Vec, bore.way)) < 0.5) for (const i of face.n) mine.add(i);
    if (!mine.size) return false;
    const up = [...mine].map((i) => (way > 0 ? hi[k] - at(i)[k] : at(i)[k] - lo[k]));
    const top = Math.max(...up);
    [...mine].forEach((i, m) => { for (let j = 0; j < 3; j += 1) if (j !== k && up[m] <= top / 2 + 0.01) stuck[i * 3 + j] = 1; if (up[m] >= top - Math.max(0.01, Math.min(bore.r, top * 0.2))) heads.add(i * 3 + k); });
    return true;
  };
  const catchHole = (bore: Bore) => { let got = 0; for (const face of faces) if (inBore(face.middle as Vec, bore) && Math.abs(dot(face.out as Vec, bore.way)) < 0.5) for (const i of face.n) { stuck.fill(1, i * 3, i * 3 + 3); got += 1; } return got > 0; };
  // A hole too small to be drawn in the grid still has a bolt in it, which holds what is round it.
  const catchNear = (bore: Bore, list: number[]) => { const away = (i: number) => { const d = minus(at(i), bore.at); return size(minus(d, scaled(bore.way, dot(d, bore.way)))); }; const near = [...list].sort((a, b) => away(a) - away(b)).slice(0, 3); for (const i of near) stuck.fill(1, i * 3, i * 3 + 3); return near.length > 0; };
  const biggest = bores.reduce<Bore | null>((best, one) => (!best || one.r > best.r + 0.01 ? one : best), null);
  if (held === 'holes') { const mine = bores.filter((one) => one !== biggest || bores.length < 2).filter(catchHole); if (!mine.length) return none('There are no holes to hold it by.'); boltsIn.push(mine); }
  else for (const { k, list } of resting) {
    if (!list.length) return none(held === 'floor' || held === 'bolted' ? 'Nothing stands on the floor.' : 'Nothing touches that side.');
    const mine = held === 'floor' ? [] : bores.filter((bore) => bore.r <= 16 && !(load.on === 'bore' && bore === biggest) && Math.abs(bore.way[k]) > 0.99 && list.some((i) => { const d = minus(at(i), bore.at); return size(minus(d, scaled(bore.way, dot(d, bore.way)))) < Math.max(bore.r * 1.5, Math.max(...span) * 0.08); })).filter((bore) => catchBolt(bore, k, levels.length ? resting.find((one) => one.k === k && one.list === list)!.way : 1) || catchNear(bore, list));
    if (mine.length) { boltsIn.push(mine); for (const i of list) if (!stuck[i * 3 + k]) pressed.add(i * 3 + k); } else for (const i of list) stuck.fill(1, i * 3, i * 3 + 3);
  }

  // ---- what is put on it
  const dir: Vec = load.way === 'down' ? [0, -1, 0] : load.way === 'side' ? [1, 0, 0] : [0, 0, 1];
  const off = levels.length === 1 ? (p: Vec) => Math.abs(p[levels[0][0]] - level(levels[0])) : () => 0;
  const facing = faces.filter((face) => dot(face.out as Vec, dir) < -0.6);
  const top = Math.max(...facing.map((face) => -dot(face.middle as Vec, dir)));
  const upper = facing.filter((face) => -dot(face.middle as Vec, dir) > top - Math.abs(dot(span as Vec, dir)) * 0.04 - 0.2);
  let on: { face: Face3; share: number }[] = [];
  if (load.on === 'bore' && biggest) on = faces.filter((face) => inBore(face.middle as Vec, biggest) && dot(face.out as Vec, dir) < -0.1).map((face) => ({ face, share: face.area * -dot(face.out as Vec, dir) }));
  else if (load.on === 'edge') { const far = Math.max(...facing.map((face) => off(face.middle as Vec))); on = facing.filter((face) => off(face.middle as Vec) > far * 0.9 - 0.1).map((face) => ({ face, share: face.area })); }
  if (!on.length) on = upper.map((face) => ({ face, share: face.area }));
  if (!on.length) return none('Nothing there to push on.');
  const all = on.reduce((sum, one) => sum + one.share, 0);
  const force = new Float64Array(n * 3);
  const under = new Uint8Array(n);
  for (const { face, share } of on) { for (const i of face.n.slice(3)) for (let k = 0; k < 3; k += 1) force[i * 3 + k] += (load.kg * g * dir[k] * share) / all / 3; for (const i of face.n) under[i] = 1; }
  // Its own weight, spread through it: a block with middles carries it at the middles, and a little less than nothing at the corners.
  const mass = new Float64Array(n); // tonnes, so that N, mm and seconds agree
  for (let e = 0; e < vol.length; e += 1) { const own_ = soft[homes[e]]; const m = (vol[e] * (own_ ? skinned[e] + (1 - skinned[e]) * own_.full : 1) * stuff[mats[homes[e]]].kgPerM3) / 1e12; for (let i = 0; i < 10; i += 1) mass[ten[e * 10 + i]] += i < 4 ? -m / 20 : m / 5; }
  const pushedBy = (way: Vec) => { const f = new Float64Array(n * 3); for (let i = 0; i < n; i += 1) for (let k = 0; k < 3; k += 1) f[i * 3 + k] = mass[i] * g * 1000 * way[k]; return f; };
  const own = pushedBy([0, -1, 0]);

  // Standing free, it stays up while everything on it still comes down inside its foot.
  let steady = Infinity;
  if (held === 'floor') {
    const feet = resting[0].list.map((i) => [nodes[i * 3], nodes[i * 3 + 2]]);
    const sum = (f: Float64Array) => { let [d, x, z] = [0, 0, 0]; for (let i = 0; i < n; i += 1) { const [fx, fy, fz] = [f[i * 3], f[i * 3 + 1], f[i * 3 + 2]]; const [px, py, pz] = at(i); d -= fy; x += -px * fy + (py - lo[1]) * fx; z += -pz * fy + (py - lo[1]) * fz; } return [d, x, z]; };
    const [a, b] = [sum(force), sum(own)];
    const ways = Array.from({ length: 72 }, (_, i) => [Math.cos((i * Math.PI) / 36), Math.sin((i * Math.PI) / 36)]);
    const reach = ways.map(([u, v]) => Math.max(...feet.map(([x, z]) => x * u + z * v)));
    const stays = (k: number) => { const [d, x, z] = a.map((one, i) => one * k + b[i]); return d > 0 && ways.every(([u, v], i) => (x / d) * u + (z / d) * v < reach[i] + 0.01); };
    if (!stays(1)) return none('It falls over. Bolt it down, or give it more depth.');
    if (!stays(1e4)) { let [low, high] = [1, 1e4]; for (let i = 0; i < 40; i += 1) { const mid = Math.sqrt(low * high); if (stays(mid)) low = mid; else high = mid; } steady = low; }
  }

  // ---- worked out. Where it only rests on the wall it is let go if it would pull, and caught if it would go through.
  let holding = new Set<number>([...pressed, ...heads]);
  const fixed = stuck.slice();
  let solve = pressed.size ? null : solver(body, fixed);
  if (pressed.size) {
    const both = force.map((f, i) => f + own[i]);
    let x: Float64Array | undefined;
    for (let go = 0; go < 6; go += 1) {
      fixed.set(stuck);
      for (const d of holding) fixed[d] = 1;
      solve = solver(body, fixed);
      const now = solve(both, x, 1e-2);
      if (!now) return none('Part of this can move freely. Hold it by more of its sides.');
      x = now;
      const back = pushOn(now, both);
      const next = new Set<number>();
      for (const d of pressed) { const { way } = resting.find((one) => one.k === d % 3)!; if (holding.has(d) ? back[d] * way < 0 : now[d] * way > 1e-9) next.add(d); }
      for (const d of heads) { const { way } = resting.find((one) => one.k === d % 3)!; if (holding.has(d) ? back[d] * way > 0 : now[d] * way < -1e-9) next.add(d); }
      const changed = [...next].filter((d) => !holding.has(d)).length + [...holding].filter((d) => !next.has(d)).length;
      if (changed <= (pressed.size + heads.size) * 0.02) break;
      holding = next;
    }
  }
  const settle = solve!;
  const [a, b] = [settle(force), settle(own)];
  if (!a || !b) return none('Part of this can move freely. Hold it by more of its sides.');
  // The push back at every point that is held.
  function pushOn(x: Float64Array, f: Float64Array): Float64Array {
    const { start, col, val } = body;
    const out = new Float64Array(n * 3);
    for (let i = 0; i < n; i += 1) { for (let q = start[i]; q < start[i + 1]; q += 1) for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) out[i * 3 + r] += val[q * 9 + r * 3 + c] * x[col[q] * 3 + c]; for (let r = 0; r < 3; r += 1) out[i * 3 + r] -= f[i * 3 + r]; }
    return out;
  }

  // ---- how hard every place works
  const [sa, sb] = [pulled(body, a), pulled(body, b)];
  const home = new Int32Array(n).fill(-1);
  for (let e = 0; e < homes.length; e += 1) for (let i = 0; i < 10; i += 1) home[ten[e * 10 + i]] = homes[e];
  // Right under a hold or a load, and in the bottom of a perfectly sharp corner, the sum climbs without end. Metal gives a hair there and it goes no further, so those places are read a set step away, the same however fine the blocks are there.
  const skip = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) if (fixed[i * 3] || fixed[i * 3 + 1] || fixed[i * 3 + 2]) skip[i] = 1;
  const edges = new Map<string, Face3>();
  const notch = new Uint8Array(n);
  for (const face of faces) for (const [p, q, m] of [[0, 1, 3], [1, 2, 4], [0, 2, 5]]) {
    const key = [face.n[p], face.n[q]].sort((x, y) => x - y).join();
    const other = edges.get(key);
    if (!other) { edges.set(key, face); continue; }
    const turn = dot(face.out as Vec, other.out as Vec);
    const inward = dot(face.out as Vec, minus(other.middle as Vec, face.middle as Vec)) > 0; // the metal is on the outside of the bend
    if (turn < 0.75 && inward) for (const i of [face.n[p], face.n[q], face.n[m]]) { skip[i] = 1; notch[i] = 1; }
  }
  const edgy = Array.from({ length: n }, (_, i) => i).filter((i) => skip[i]).map(at);
  const step = filled.size * 0.12;
  for (let i = 0; i < n; i += 1) if (!skip[i]) { const p = at(i); if (edgy.some((one) => Math.abs(one[0] - p[0]) < step && size(minus(one, p)) < step)) skip[i] = 1; }
  // Beside a sharp corner a quick grid reads low: up to a third, held against ones six times as fine. This makes it up.
  const corners = Array.from({ length: n }, (_, i) => i).filter((i) => notch[i]).map(at);
  const short = Float64Array.from({ length: n }, (_, i) => { const p = at(i); return corners.some((one) => Math.abs(one[0] - p[0]) < filled.size && size(minus(one, p)) < filled.size) ? 1.3 : 1; });
  const allow = mats.map((m) => rulesOf(m).allow);
  const read = Array.from({ length: n }, (_, i) => i).filter((i) => !skip[i] && home[i] >= 0);
  // The skin of a lattice piece is far stiffer than what is behind it, so it works harder than the two of them do on average.
  const harder = new Float64Array(n).fill(1);
  if (soft.some(Boolean)) {
    const [sum, held_, skin_] = [new Float64Array(n), new Float64Array(n), new Uint8Array(n)];
    for (let e = 0; e < vol.length; e += 1) for (let i = 0; i < 10; i += 1) { const at_ = ten[e * 10 + i]; sum[at_] += vol[e]; held_[at_] += vol[e] * stiffAt(e); if (skinned[e] > 0.02) skin_[at_] = 1; }
    for (let i = 0; i < n; i += 1) { const own_ = home[i] >= 0 && soft[home[i]]; if (own_ && sum[i]) harder[i] = (rulesOf(mats[home[i]]).E / (held_[i] / sum[i])) * Math.max(skin_[i], own_.E / own_.allow); }
  }
  const stressAt = (i: number, k: number) => short[i] * harder[i] * hard([0, 1, 2, 3, 4, 5].map((c) => sa[i * 6 + c] * k + sb[i * 6 + c]));
  // ---- shaken, or loaded again and again
  const { life } = load;
  const shaking = life && !['often', 'knock'].includes(life);
  const swings: Float64Array[] = [];
  let rings: number | undefined;
  if (life === 'often') swings.push(sa);
  if (shaking) {
    let slow = Infinity;
    for (let axis = 0; axis < 3; axis += 1) {
      const way: Vec = [axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0];
      const f = pushedBy(way);
      const heavy = mass.slice();
      for (const { face, share } of on) for (const i of face.n.slice(3)) { heavy[i] += ((load.kg / 1000) * share) / all / 3; f[i * 3 + axis] += (load.kg * g * share) / all / 3; }
      const x = settle(f);
      if (!x) return none('Part of this can move freely. Hold it by more of its sides.');
      // How it sags under its own weight each way says how fast it rings that way.
      let [push, move] = [0, 0];
      for (let i = 0; i < n; i += 1) for (let k = 0; k < 3; k += 1) { push += f[i * 3 + k] * x[i * 3 + k]; move += heavy[i] * x[i * 3 + k] ** 2; }
      slow = Math.min(slow, Math.sqrt(push / Math.max(1e-30, move)) / (2 * Math.PI));
      swings.push(pulled(body, x));
    }
    rings = slow;
  }
  const feel = life ? (life === 'often' ? { range: 1, peak: 0, n: 1e6 } : shaking ? felt(life, rings!) : null) : null;
  const farOf = (list: Float64Array[]) => { let most = 0; for (let i = 0; i < n; i += 1) most = Math.max(most, Math.hypot(...[0, 1, 2].map((k) => list.reduce((sum, x) => sum + x[i * 3 + k], 0)))); return most; };
  const drops = life === 'knock' ? landing(farOf([a])) : 1;
  const workAt = (i: number, k: number) => {
    const m = home[i];
    let use = stressAt(i, k) / allow[m];
    if (life === 'knock') use = Math.max(use, stressAt(i, k * drops) / allow[m] / 1.5);
    if (feel) { const each = swings.map((s) => hard(s, i * 6) * (life === 'often' ? k : 1)); const five = each.reduce((sum, x) => sum + x ** 5, 0) ** 0.2; use = Math.max(use, (five * feel.range) / lastingIn(mats[m], 'plain', feel.n), feel.peak ? (stressAt(i, k) + Math.max(...each) * feel.peak) / allow[m] / 1.5 : 0); }
    return use;
  };

  // ---- what its bolts hold
  const into: Wall = held === 'holes' ? 'through' : load.wall ?? (shaking ? 'through' : held === 'bolted' ? 'concrete' : 'block');
  const jolt = !life ? 1 : life === 'knock' ? drops / 1.5 : life === 'often' ? 1.5 : (1 + (feel?.peak ?? 0)) * 1.5;
  const bolts = boltsIn.map((list) => {
    const [ra, rb] = [pushOn(a, force), pushOn(b, own)];
    const c = list[0].at;
    const from = (back: Float64Array) => { let [F, M]: [Vec, Vec] = [[0, 0, 0], [0, 0, 0]]; for (let i = 0; i < n; i += 1) { const R = [0, 1, 2].map((k) => (fixed[i * 3 + k] ? back[i * 3 + k] : 0)) as Vec; if (R[0] || R[1] || R[2]) { F = plus(F, R); M = plus(M, cross(minus(at(i), c), R)); } } return { F, M }; };
    const [p, q] = [from(ra), from(rb)];
    const way = list[0].way;
    const [U, V] = ((): [Vec, Vec] => { const u = cross(way, Math.abs(way[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]); const one = scaled(u, 1 / size(u)); return [one, cross(way, one)]; })();
    const edgesOf = [U, V].map((i) => { let [low, high] = [Infinity, -Infinity]; for (let m = 0; m < n; m += 1) { const d = dot(at(m), i); low = Math.min(low, d); high = Math.max(high, d); } return { i, lo: low, hi: high }; });
    const out = held === 'holes' ? null : scaled([0, 0, 0].map((_, k) => (k === resting[0].k ? resting[0].way : 0)) as Vec, 1);
    return (k: number) => { const F = scaled(plus(scaled(p.F, k), q.F), jolt); const M = scaled(plus(scaled(p.M, k), q.M), jolt); const N = out ?? (dot(F, way) < 0 ? scaled(way, -1) : way); const { pulls, sides } = shared(list.map((one) => one.at), { F, M }, c, N, -1, edgesOf); return list.map(({ r }, i) => ({ pull: pulls[i], side: sides[i], hole: r * 2 + 0.01 })); };
  });
  const wallUse = (k: number) => Math.min(99, Math.max(0, ...bolts.flatMap((one) => one(k)).map(({ pull, side, hole }) => Math.min(99, ...sizesFor(hole).map((d) => boltIn(into, d, pull, side))))));

  // ---- the answer
  const slim = squeezed();
  // Tall and thin, and pressed from the end, it bows before it is crushed.
  function squeezed(): number {
    const k = Math.abs(dir[0]) ? 0 : Math.abs(dir[1]) ? 1 : 2;
    if (held === 'holes' || levels[0][0] !== k || span[k] < 5 * Math.max(...[0, 1, 2].filter((one) => one !== k).map((one) => span[one]))) return 0;
    const bits = 10;
    const cut = Array.from({ length: bits }, () => ({ A: 0, x: 0, y: 0, xx: 0, yy: 0 }));
    const [p, q] = [0, 1, 2].filter((one) => one !== k);
    for (let e = 0; e < vol.length; e += 1) { const mid = [0, 1, 2].map((one) => [0, 1, 2, 3].reduce((sum, i) => sum + nodes[ten[e * 10 + i] * 3 + one], 0) / 4); const one = cut[Math.min(bits - 1, Math.floor(((mid[k] - lo[k]) / span[k]) * bits))]; one.A += vol[e]; one.x += vol[e] * mid[p]; one.y += vol[e] * mid[q]; one.xx += vol[e] * mid[p] ** 2; one.yy += vol[e] * mid[q] ** 2; }
    const I = Math.min(...cut.flatMap(({ A, x, y, xx, yy }) => [(xx - x ** 2 / A) / (span[k] / bits), (yy - y ** 2 / A) / (span[k] / bits)]));
    const E = Math.min(...mats.map((m) => rulesOf(m).E));
    return (2 * load.kg * g * 4 * span[k] ** 2) / (Math.PI ** 2 * E * I);
  }
  const idOf = (m: number) => pieces[m].id;
  const working = (k: number, list: number[]) => { const use: Record<string, number> = {}; for (const i of list) { const id = idOf(home[i]); const now = workAt(i, k); if (!(use[id] >= now)) use[id] = now; } if (slim) { const id = idOf(0); use[id] = Math.max(use[id] ?? 0, slim * k); } if (bolts.length) use.wall = wallUse(k); return use; };
  const use = working(1, read);
  // Only the hardest worked places can set the limit, so only they are looked at again and again.
  const hot = new Set<number>();
  for (const k of [0, 1, 100]) for (const { i } of read.map((i) => ({ i, u: workAt(i, k) })).sort((x, y) => y.u - x.u).slice(0, 60)) hot.add(i);
  const peak = (k: number) => Math.max(...Object.values(working(k, [...hot])));
  let [low, high] = [0, 1];
  if (peak(0) >= 1) high = 0; else { while (peak(high) < 1 && high < 1e6) { low = high; high *= 2; } for (let i = 0; i < 26; i += 1) { const mid = (low + high) / 2; if (peak(mid) < 1) low = mid; else high = mid; } }
  const worst = Object.entries(use).sort((x, y) => y[1] - x[1])[0];
  const [sag, sagOwn, sagLoad] = [farOf([a, b]), farOf([b]), farOf([a])];
  const slack = Math.max(...span) / (mats.every((m) => isMetal(m)) ? 100 : 200);
  const anchors = bolts.flatMap((one) => one(1)).map((one) => ({ ...one, d: boltHolding(one.pull, one.side, one.hole, into) }));
  // Colours for the outside: every point on the skin and how hard it works there.
  const outside = [...new Set(faces.flatMap((face) => face.n))];
  const skin = pieces.map((one, m) => { const mine = outside.filter((i) => home[i] === m || pieces.length === 1); return { id: one.id, at: mine.flatMap((i) => at(i)), use: mine.map((i) => workAt(i, 1)) }; }).filter((one) => one.use.length);
  const hottest = read.reduce((best, i) => (workAt(i, 1) > workAt(best, 1) ? i : best), read[0]);
  const byNotch = notch.some((is, i) => is && size(minus(at(i), at(hottest))) < filled.size * 1.3);
  return {
    use, worst: worst ? { id: worst[0], use: worst[1] } : null, sag, sagOk: sag <= slack, most: load.kg * Math.max(0, Math.min(low, steady, (slack - sagOwn) / (sagLoad || 1e-12))), tips: false, skin, solid: true, ...(byNotch ? { notch: true } : {}),
    ...(rings ? { rings } : {}), ...(life && worst && !(stressAt(hottest, 1) / allow[home[hottest]] >= worst[1] * 0.98) ? { cracks: life !== 'knock' } : {}), pulls: [],
    ...(anchors.length ? { bolts: { d: anchors.some((one) => one.d === null) ? null : Math.max(...anchors.map((one) => one.d!)), pull: Math.max(...anchors.map((one) => one.pull)), side: Math.max(...anchors.map((one) => one.side)), n: anchors.length, need: Math.max(anchors.length, Math.ceil(anchors.length * use.wall)), into } } : {}),
  };
}

// Thick enough for its load. Each block that works too hard grows the way that helps most: along the push, or its thinnest way if it is pushed end on.
export function sturdier({ model, sizes, edits, load }: { model: string; sizes: Sizes; edits: Edits; load: Load }): { sizes: Sizes; edits: Edits; result: Result; done: boolean; changed: string[] } {
  let next = edits;
  // Looked for with bigger blocks, which is quick, then made sure of with the usual ones.
  let cells = 350;
  const work = () => lumpOf({ drawing: draw(findModel(model)!, sizes, 1, undefined, next), load }, cells);
  let result = work();
  let changed = false;
  for (let go = 0; go < 8; go += 1) {
    let good = !result.why && result.most >= load.kg * 0.999;
    if (cells < 1000 && (good || go === 5 || result.why)) { cells = 1000; result = work(); good = !result.why && result.most >= load.kg * 0.999; }
    if (good || result.why || !result.worst) return { sizes, edits: next, result, done: good, changed: changed ? ['block'] : [] };
    const ids = Object.entries(result.use).filter(([id, use]) => id !== 'wall' && use > 0.8 * Math.min(1, result.worst!.use)).map(([id]) => id);
    const before = next;
    for (const id of ids.length ? ids : [result.worst.id]) {
      const item = itemOf(next, id);
      const more = Math.max(Math.sqrt(result.use[id] ?? 1), result.sagOk ? 1 : Math.cbrt(load.kg / Math.max(result.most, load.kg / 60)), 1.04);
      const up = (n: number) => Math.min(2000, Math.ceil((n * more) / 5 - 0.01) * 5);
      if (item?.type === 'form' && item.form === 'block') {
        const { p } = item;
        const along = load.way === 'down' ? 'h' : load.way === 'side' ? 'w' : 'deep';
        const box: Record<string, number> = { w: p.w, h: p.h, deep: p.round ? p.w : p.deep };
        const endOn = (load.held === 'floor' || load.held === 'bolted') && load.way === 'down';
        const key = p.round ? 'w' : endOn ? (box.w <= box.deep ? 'w' : 'deep') : along;
        next = setForm(next, id, resized(item, { [key]: up(box[key]) }));
      } else if (item?.type === 'shape') next = setItem(next, id, { t: up(item.t) } as Partial<Item>);
    }
    if (next === before) break;
    changed = true;
    result = work();
  }
  return { sizes, edits: next, result, done: false, changed: changed ? ['block'] : [] };
}
