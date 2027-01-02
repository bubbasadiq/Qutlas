// One piece as it stands in space: where it is, what shape it is, and which way you look at it.
import type { Core } from './core.ts';
import type { Material } from './job.ts';
import type { Made } from './forms.ts';
import type { Look } from './more.ts';
import { inLoop, type Loop } from './shapes.ts';
import { cross, dot, minus, plus, scaled, size, unitAt, type Vec } from './vec.ts';

export type Hole = { x: number; y: number; d: number; kind?: 'tapped' | 'countersunk'; fit?: string; joint?: true }; // joint: drilled for a bolt or rivet, and charged with the joining
// Which way you look at something to work on it. Across and up are the directions on screen, into is away from you.
export type View = 'front' | 'side' | 'top';
export const ways: Record<View, { across: 0 | 1 | 2; up: 0 | 1 | 2; into: 0 | 1 | 2 }> = { front: { across: 0, up: 1, into: 2 }, side: { across: 2, up: 1, into: 0 }, top: { across: 0, up: 2, into: 1 } };

// A box: a corner, and its three edges, at any angle. `face` cuts the u-v side to another shape: a disc, rounded corners, a bend.
// slit: full of narrow cuts, so its lines are drawn light. core: a lattice inside it. It is only worked out where it is needed, as it is far finer than the rest of the drawing.
export type Solid = { label: string; material: Material; hollow?: number; at: Vec; u: Vec; v: Vec; w: Vec; holes?: Hole[]; face?: Loop; inner?: Loop[]; seam?: boolean; piece?: string; part?: string; bites?: Bite[]; ease?: number; core?: Core; fine?: boolean; slit?: boolean; made?: Made; whole?: number; less?: Solid[]; more?: Solid[]; only?: Solid[]; look?: Look; coped?: number; joint?: string }; // joint: the joint it belongs to, for a weld or a bolt. // ease: how far its edges are rounded, top and bottom. bites: shapes cut right through it, from one side to the other. holes sit on the u-v face; a seam is one slice of a bend; piece links to the cut list and part to the piece as it was placed; coped has its ends shaped to others (1, or more when those are shaped to others too), and any scrap left past them goes; inner are openings through the face; made is a closed skin of its own, and at to w is then the box round it; less, more and only are other shapes taken out of it, joined to it, or shared with it
// A shape cut through a bar, as seen in the view it was drawn in, in millimetres of the whole drawing.
export type Bite = { view: View; loops: Loop[]; span?: [number, number] }; // span: how deep it reaches, when it does not go right through

// The points round a part. One cut to a shape gives its real edge, not the box it was cut from.
export const cornersIn = ({ points }: { points: ArrayLike<number> }): Vec[] => Array.from({ length: points.length / 3 }, (_, i) => [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]]);
export function cornersOf({ at, u, v, w, face, made, whole, more }: Solid): Vec[] {
  if (whole && more) return [...cornersOf({ at, u, v, w, face, made } as Solid), ...more.flatMap(cornersOf)];
  if (made) return cornersIn(made);
  if (face) {
    const U = scaled(u, 1 / Math.hypot(...u));
    const V = scaled(v, 1 / Math.hypot(...v));
    return face.flatMap(([x, y]) => { const p = plus(at, plus(scaled(U, x), scaled(V, y))); return [p, plus(p, w)]; });
  }
  return [0, 1, 2, 3, 4, 5, 6, 7].map((n) => [0, 1, 2].map((i) => at[i] + (n & 1 ? u[i] : 0) + (n & 2 ? v[i] : 0) + (n & 4 ? w[i] : 0)) as Vec);
}

// The box round a part, square to the drawing.
export function boxRound(all: Vec[]) { const lo: Vec = [Infinity, Infinity, Infinity]; const hi: Vec = [-Infinity, -Infinity, -Infinity]; for (const p of all) for (const i of [0, 1, 2]) { if (p[i] < lo[i]) lo[i] = p[i]; if (p[i] > hi[i]) hi[i] = p[i]; } return { lo, hi }; }
export const reachOf = (solid: Solid) => boxRound(cornersOf(solid));

// An outline and its openings, pushed `deep` along W. U, V and W are square to each other and right handed.
// Here depth comes towards you, as every 3D program has it. In the drawing it goes away.
export type Push = { at: Vec; U: Vec; V: Vec; W: Vec; deep: number; loops: Loop[] };
const turn = ([x, y, z]: Vec): Vec => [x, y, -z];
function pushOf(at: Vec, u: Vec, v: Vec, w: Vec, loops: Loop[]): Push {
  const [U, V, W] = [u, v, w].map((side) => scaled(side, 1 / size(side)));
  if (dot(cross(U, V), W) > 0) return { at, U, V, W, deep: size(w), loops };
  return { at, U: V, V: U, W, deep: size(w), loops: loops.map((loop) => loop.map(([x, y]): [number, number] => [y, x])) };
}

// A round hole as short straight steps, never further than `fine` millimetres from the true circle.
const ring = ({ x, y, d }: Hole, fine: number): Loop => {
  const r = d / 2;
  const steps = Math.min(160, Math.max(24, 4 * Math.ceil(Math.PI / Math.acos(1 - Math.min(0.5, fine / r)) / 4)));
  return Array.from({ length: steps }, (_, i) => [x + r * Math.cos((i * 2 * Math.PI) / steps), y + r * Math.sin((i * 2 * Math.PI) / steps)]);
};

export function standing(solid: Solid, fine = 0.01): Push {
  let edges = [solid.u, solid.v, solid.w].map(turn);
  if (solid.hollow) { // a tube is open along its run, which is the side unlike the other two
    const long = edges.map(size);
    const run = Math.max(0, [0, 1, 2].findIndex((i) => Math.abs(long[(i + 1) % 3] - long[(i + 2) % 3]) < 0.01));
    edges = [edges[(run + 1) % 3], edges[(run + 2) % 3], edges[run]];
  }
  const [a, b] = edges.map(size);
  const box = (t: number): Loop => [[t, t], [a - t, t], [a - t, b - t], [t, b - t]];
  return pushOf(turn(solid.at), edges[0], edges[1], edges[2], [solid.face ?? box(0), ...(solid.hollow ? [box(solid.hollow)] : []), ...(solid.inner ?? []), ...(solid.holes ?? []).map((hole) => ring(hole, fine))]);
}

// The shapes cut through a piece, each reaching a little past both sides of it.
export function bitesOf(solid: Solid): Push[] {
  const { lo, hi } = reachOf(solid);
  return (solid.bites ?? []).map(({ view, loops, span }) => {
    const { across, up, into } = ways[view];
    return pushOf(turn(unitAt(into, span ? span[0] : lo[into] - 5)), turn(unitAt(across, 1)), turn(unitAt(up, 1)), turn(unitAt(into, span ? span[1] - span[0] : hi[into] - lo[into] + 10)), loops);
  });
}

// Whether a place is on or in a piece, give or take 2mm: a hub against a flange, a wheel on its shaft.
function touches(p: Vec, { made, at, u, v, w, face, inner }: Solid): boolean {
  if (made) return false;
  const d = minus(p, at);
  const [a, b, c] = [u, v, w].map((side) => Math.hypot(...side));
  const [x, y, z] = [dot(d, u) / a, dot(d, v) / b, dot(d, w) / c];
  if (z < -2 || z > c + 2) return false;
  if (!face) return x > -2 && x < a + 2 && y > -2 && y < b + 2;
  const by = (loop: Loop) => loop.some(([p0, q0], i) => { const [p1, q1] = loop[(i + 1) % loop.length]; const [ex, ey] = [p1 - p0, q1 - q0]; const k = Math.max(0, Math.min(1, ((x - p0) * ex + (y - q0) * ey) / (ex * ex + ey * ey || 1))); return Math.hypot(x - p0 - ex * k, y - q0 - ey * k) < 2; });
  return by(face) || Boolean(inner?.some(by)) || (inLoop([x, y], face) && !inner?.some((loop) => inLoop([x, y], loop)));
}

// Names of anything not touching the rest, so nothing is made that would fall out.
export function looseParts(solids: Solid[]) {
  const boxes = solids.map(reachOf);
  const slack = 2;
  const near = (a: number, b: number) => [0, 1, 2].every((i) => boxes[a].lo[i] <= boxes[b].hi[i] + slack && boxes[b].lo[i] <= boxes[a].hi[i] + slack);
  const long = ({ u, v, w }: Solid) => Math.hypot(...w) > 1.5 * Math.max(Math.hypot(...u), Math.hypot(...v)); // a pipe or bar, followed along its run
  const plain = ({ face, inner, u, v }: Solid) => face!.length === 4 && !inner?.length && face!.every(([x, y]) => (Math.abs(x) < 0.01 || Math.abs(x - Math.hypot(...u)) < 0.01) && (Math.abs(y) < 0.01 || Math.abs(y - Math.hypot(...v)) < 0.01));
  // Points along the real edge of a shape or an angled bar, since its box can touch where it does not.
  const edge = solids.map((solid) => {
    const { at, u, v, w } = solid;
    const U = scaled(u, 1 / Math.hypot(...u));
    const V = scaled(v, 1 / Math.hypot(...v));
    const flat = [at, u, v, w].slice(1).every((side) => (side as Vec).filter((n) => Math.abs(n) > 0.01).length === 1);
    if (solid.made) { // its corners, and points along any long straight side between them
      const all = cornersIn(solid.made);
      return [...all, ...solid.made.faces.flatMap((face) => face.flatMap((a, i) => { const b = face[(i + 1) % face.length]; if (a > b) return []; const run = minus(all[b], all[a]); const n = Math.ceil(Math.hypot(...run) / 40); return Array.from({ length: Math.max(0, n - 1) }, (_, k) => plus(all[a], scaled(run, (k + 1) / n))); }))];
    }
    if (flat && (!solid.face || plain(solid))) return null;
    if (solid.face && !long(solid)) return [solid.face, ...(solid.inner ?? [])].flatMap((loop) => loop.flatMap(([x, y], i) => { const [a, b] = loop[(i + 1) % loop.length]; const n = Math.max(1, Math.ceil(Math.hypot(a - x, b - y) / 8)); return Array.from({ length: n }, (_, k) => plus(plus(at, scaled(U, x + ((a - x) * k) / n)), scaled(V, y + ((b - y) * k) / n))).flatMap((p) => [p, plus(p, scaled(w, 0.5)), plus(p, w)]); }));
    const n = Math.ceil(Math.hypot(...w) / 8);
    return Array.from({ length: n + 1 }, (_, k) => plus(plus(plus(at, scaled(u, 0.5)), scaled(v, 0.5)), scaled(w, k / n)));
  });
  const reach = (i: number) => (solids[i].made ? 30 : solids[i].face && !long(solids[i]) ? slack : Math.max(Math.hypot(...solids[i].u), Math.hypot(...solids[i].v)) * 0.75);
  const hits = (i: number, j: number) => !edge[i] || edge[i]!.some((p) => p.every((n, k) => n >= boxes[j].lo[k] - reach(i) && n <= boxes[j].hi[k] + reach(i)));
  const both = (i: number, j: number) => { // two shapes: the edge of one has to come near the edge of the other
    if (!edge[i] || !edge[j]) return (hits(i, j) && hits(j, i)) || cornersOf(solids[i]).some((p) => touches(p, solids[j])) || cornersOf(solids[j]).some((p) => touches(p, solids[i]));
    const room = 8 + reach(i) + reach(j);
    const close = (from: number, to: number) => edge[from]!.filter((p) => p.every((n, k) => n >= boxes[to].lo[k] - room && n <= boxes[to].hi[k] + room));
    const [mine, theirs] = [close(i, j), close(j, i)];
    return mine.some((p) => touches(p, solids[j])) || theirs.some((p) => touches(p, solids[i])) || mine.some((p) => theirs.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < room));
  };
  const group = solids.map((_, i) => i);
  const root = (i: number): number => { let at = i; while (group[at] !== at) at = group[at]; return at; };
  const firsts = new Map<string, number>(); // what makes up one piece is together already
  solids.forEach((solid, i) => { if (!solid.part) return; const one = firsts.get(solid.part); if (one === undefined) firsts.set(solid.part, i); else group[root(i)] = root(one); });
  for (let i = 0; i < solids.length; i += 1) for (let j = i + 1; j < solids.length; j += 1) if (root(i) !== root(j) && near(i, j) && (solids[i].seam || solids[j].seam || both(i, j))) group[root(i)] = root(j);
  const sizes = new Map<number, number>();
  solids.forEach((_, i) => sizes.set(root(i), (sizes.get(root(i)) ?? 0) + 1));
  const main = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0];
  // A second gate leaf stands on its own by design. A few pieces on their own do not.
  return [...new Set(solids.filter((solid, i) => solid.part && root(i) !== main && solid.material !== 'panel' && sizes.get(root(i))! < 5).map((solid) => solid.part!))];
}
