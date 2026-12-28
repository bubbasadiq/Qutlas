// What each joint has to carry, and whether its weld, bolts, rivets, screws or nails are up to it.
// Bolts and welds follow Eurocode 3 part 1-8, blind rivets the least strengths of ISO 15979 and 15977, screws and nails Eurocode 5.
// A load drawn here is an everyday one, so each is divided by 1.5 again to leave the usual margin.
import { fixings, whyNot, type FixingId } from './fixings.ts';
import type { Drawing } from './job.ts';
import { layOf, manyFor, meetsOf, midOf, offMeet, type Lay } from './joinery.ts';
import type { Fix } from './more.ts';
import { rulesOf } from './shop.ts';
import { tiring } from './shake.ts';
import { isMetal, isTimber, boardsOf, stuff, type Stuff } from './stuff.ts';
import { cross, dot, minus, plus, scaled, size, type Vec } from './vec.ts';

// What a piece is called, with its number where others are called the same, as in the list of pieces.
export const calledIn = (drawing: Drawing, id: string): string => { const one = drawing.parts.find((part) => part.id === id); if (!one) return 'Something gone'; const same = drawing.parts.filter((part) => part.label === one.label); return same.length > 1 ? `${one.label} ${same.indexOf(one) + 1}` : one.label; };

type Six = [number, number, number, number, number, number]; // a force and a turn
export type Round = { U: Vec; V: Vec; w: number; h: number }; // the outline of the slimmer bar, for pieces that meet at an odd angle
export type Pulls = { a: string; b: string; list: { p: Vec; load: Six; own: Six }[]; round?: Round; ways?: { p: Vec; load: Six; own: Six }[][]; swing?: { range: number; n: number }; drop?: number };
// What a does to b, at each place they are joined, from the load and from their own weight. ways and swing: the same while it swings by 1g each way, how many g, and how often. drop: how much harder it lands than it weighs.
type Whole = { F: Vec; M: Vec };

const margin = 1.5;
const isWood = (m: Stuff) => isTimber(m) || boardsOf.includes(m);
// Everything at a joint as one force and one turn about its middle.
const about = (list: Pulls['list'], c: Vec, k: number, way: number): Whole => list.reduce<Whole>(({ F, M }, { p, load, own }) => { const f = load.map((n, i) => (n * k + own[i]) * way); const one = f.slice(0, 3) as Vec; return { F: plus(F, one), M: plus(plus(M, f.slice(3) as Vec), cross(minus(p, c), one)) }; }, { F: [0, 0, 0], M: [0, 0, 0] });

// ---- welds
// What a square millimetre of weld throat may carry. The simple method: whichever way it is pulled.
const throat = (m: Stuff) => ({ steel: 135, chequer: 135, stainless: 120, aluminium: 45, copper: 35 } as Partial<Record<Stuff, number>>)[m] ?? 0;
const inverse = (m: number[]): number[] | null => { const [a, b, c, d, e, f, g, h, i] = m; const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g); return Math.abs(det) < 1e-12 ? null : [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d].map((n) => n / det); };
// A group of welds shares a force evenly, and a turn by how far each bit is from the middle. deep: how thick the throat is. wall: the metal beside it.
function weldUse(lines: [Vec, Vec][], { F, M }: Whole, c: Vec, deep: number, wall: number, m: Stuff, hold: number): number {
  const bits: { p: Vec; w: number; t: Vec }[] = [];
  for (const [p, q] of lines) {
    const run = minus(q, p);
    const long = size(run);
    const t = scaled(run, 1 / long);
    const any: Vec = Math.abs(t[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
    const u = scaled(cross(t, any), 1 / size(cross(t, any)));
    const v = cross(t, u);
    const n = Math.max(1, Math.min(8, Math.ceil(long / 25)));
    // Thick as well as long, so that one straight weld can take a little bending about itself.
    for (let i = 0; i < n; i += 1) for (const side of [scaled(u, deep / 3.46), scaled(u, -deep / 3.46), scaled(v, deep / 3.46), scaled(v, -deep / 3.46)]) bits.push({ p: plus(plus(p, scaled(run, (i + 0.5) / n)), side), w: long / n / 4, t });
  }
  const L = bits.reduce((sum, one) => sum + one.w, 0);
  if (!L) return Infinity;
  const mid = scaled(bits.reduce<Vec>((sum, one) => plus(sum, scaled(one.p, one.w)), [0, 0, 0]), 1 / L);
  const J = new Array<number>(9).fill(0);
  for (const { p, w } of bits) { const r = minus(p, mid); const rr = dot(r, r); for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) J[i * 3 + j] += w * ((i === j ? rr : 0) - r[i] * r[j]); }
  const by = inverse(J);
  if (!by) return Infinity;
  const turn = plus(M, cross(minus(c, mid), F));
  const spin = [0, 1, 2].map((i) => by[i * 3] * turn[0] + by[i * 3 + 1] * turn[1] + by[i * 3 + 2] * turn[2]) as Vec;
  const { allow } = rulesOf(m);
  return Math.max(...bits.map(({ p, t }) => { const f = plus(scaled(F, 1 / L), cross(spin, minus(p, mid))); const along = dot(f, t); return Math.max(size(f) / (deep * hold), Math.sqrt(Math.max(0, dot(f, f) - along * along) + 3 * along * along) / (wall * allow)); }));
}
// How thick a weld is where it would tear.
const deepOf = (how: FixingId, leg: number, skin: number) => (['fillet', 'stitch', 'lap', 'corner'].includes(how) ? 0.7 * leg : ['butt', 'flare', 'braze', 'silver', 'soft'].includes(how) ? 0.7 * skin : skin);
const solders: Partial<Record<FixingId, number>> = { braze: 40, silver: 40, soft: 2 }; // soft solder slowly gives under a steady pull, so it is trusted with very little
const beads: FixingId[] = ['fillet', 'stitch', 'lap', 'corner', 'butt', 'vee', 'doublevee', 'bevel', 'ugroove', 'flare', 'seam', 'braze', 'silver', 'soft'];

// ---- glue, joints cut in wood, folded seams and small fittings: what a square millimetre of the place they meet may carry, slid and pulled
const glues: Partial<Record<FixingId, [number, number]>> = { pva: [1, 0.2], pu: [1, 0.2], contact: [0.1, 0.03], hide: [0.3, 0.05], epoxy: [2.5, 1], mma: [3, 1], tape: [0.0017, 0.0017], silicone: [0.007, 0.014], uv: [1, 0.5], solvent: [2, 1.5], resin: [1, 0.5] }; // tape and silicone for a weight that stays on
// The share of the wood's own strength that is left at the joint: pulled or bent, and slid. Usual workshop shares, on the careful side, for joints that fit and are glued.
const cuts: Partial<Record<FixingId, [number, number]>> = { buttwood: [0.04, 0.3], tenon: [0.35, 0.5], throughtenon: [0.4, 0.55], wedged: [0.45, 0.55], pinned: [0.4, 0.5], bridle: [0.4, 0.5], halving: [0.25, 0.5], mitre: [0.08, 0.3], splined: [0.2, 0.4], housing: [0.06, 0.6], rebate: [0.08, 0.4], slidingtail: [0.2, 0.6], dovetail: [0.35, 0.5], halfblind: [0.3, 0.45], finger: [0.3, 0.5], tongue: [0.05, 0.4], scarf: [0.7, 0.8], dowel: [0.15, 0.35], biscuit: [0.12, 0.3], domino: [0.25, 0.4] };
const folds: Partial<Record<FixingId, [number, number]>> = { grooved: [0.1, 0.05], standing: [0.05, 0.05], pittsburgh: [0.08, 0.05], snaplock: [0.04, 0.03], scleat: [0.02, 0.05], drivecleat: [0.06, 0.05], hem: [0.03, 0.03] }; // of the sheet's own strength, before it unfolds
const fittings: Partial<Record<FixingId, [number, number]>> = { bracket: [400, 250], mending: [500, 400], cam: [400, 250], pocket: [250, 150], insert: [600, 450], barrel: [700, 1200] }; // N each
function faceLimit(fix: Fix, { meet, size: d }: Lay): [number, number] | null {
  const how = fix.how;
  const [a, b] = [meet.a, meet.b];
  const area_ = Math.max(1, meet.long * Math.max(1, meet.short));
  const glue = glues[how];
  if (glue) { const wood = isWood(a.m) || isWood(b.m); const end = wood && meet.how !== 'face' ? 0.3 : 1; return wood && how !== 'tape' && how !== 'silicone' ? [Math.min(1, glue[0]) * end, Math.min(0.2, glue[1]) * end] : glue; } // the wood itself tears first
  const weak = rulesOf(a.m).allow < rulesOf(b.m).allow ? a.m : b.m;
  const cut = cuts[how];
  if (cut) return [cut[1] * rulesOf(weak).allow * 0.15, cut[0] * rulesOf(weak).allow]; // wood slides along its grain at about a seventh of what it bends at
  const skin = Math.min(a.skin, b.skin);
  const fold = folds[how];
  if (fold) { const per = rulesOf(weak).allow * skin / Math.max(1, meet.short); return [fold[1] * per, fold[0] * per]; }
  const n = fix.n ?? manyFor(how, meet);
  const small = fittings[how];
  if (small) return [(small[0] * n) / area_, (small[1] * n) / area_];
  if (how === 'tabs' || how === 'twist') { const share = Math.min(0.5, (n * Math.min(40, meet.long / n / 2)) / meet.long); return [share * 0.6 * rulesOf(weak).allow, (how === 'twist' ? 0.15 : 0.02) * share * rulesOf(weak).allow]; }
  if (how === 'gusset') return [(n * 2 * d * 0.7 * 3 * 135 * 0.5) / area_, (n * 2 * d * 0.7 * 3 * 135 * 0.5) / area_];
  if (how === 'sweat') return [5, 5];
  return null;
}
// A face shares a push evenly, and a turn by how far each part of it is from the middle.
function faceUse({ meet }: Lay, whole: Whole, [slide, pull]: [number, number]): number {
  const N = meet.frame[meet.n];
  const side = Math.sign(dot(minus(midOfSide(meet.b), midOfSide(meet.a)), N)) || 1;
  const [u, v] = ([0, 1, 2] as const).filter((i) => i !== meet.n);
  const [w, h] = [u, v].map((i) => Math.max(1, meet.spot.hi[i] - meet.spot.lo[i]));
  const A = w * h;
  const [x, y] = [dot(whole.M, meet.frame[u]), dot(whole.M, meet.frame[v])];
  const [F, spin] = [dot(whole.F, N) * side, dot(whole.M, N)];
  const flat = size(minus(whole.F, scaled(N, dot(whole.F, N))));
  const opens = Math.max(0, -F / A + (6 * Math.abs(x)) / (w * h * h) + (6 * Math.abs(y)) / (h * w * w));
  return Math.hypot(((1.5 * flat) / A + (4.5 * Math.abs(spin)) / (A * Math.min(w, h))) / slide, opens / pull);
}

// ---- bolts, rivets, screws and nails
type Holds = { shear: number; pull: number; mix: 'bolt' | 'round'; grip: number }; // what one may carry, N. grip: the turn one alone resists by being tight, Nmm
const area: Record<number, number> = { 4: 8.78, 5: 14.2, 6: 20.1, 8: 36.6, 10: 58, 12: 84.3, 16: 157, 20: 245 }; // the stress area of the thread, ISO 898
const rivets: [number, number, number][] = [[3.2, 1100, 1200], [4, 1700, 2200], [4.8, 2900, 3100], [6.4, 4900, 5200]]; // steel, least shear and pull. The biggest is scaled up from the one before, to the careful side
const softer = 0.41; // aluminium rivets, ISO 15977, light class
function holdsOf(fix: Fix, { meet, size: d }: Lay): Holds | null {
  const { over, under } = meet;
  const how = fix.how;
  const [a, b] = fix.flip && meet.how === 'face' ? [under, over] : [over, under];
  const skin = Math.min(a.skin, b.skin);
  if (isMetal(a.m) && isMetal(b.m)) {
    // The metal round the hole gives way by being crushed, or by the head pulling through.
    const crush = 2 * d * Math.min(a.skin * rulesOf(a.m).allow, b.skin * rulesOf(b.m).allow);
    const tear = 3.4 * d * Math.min(a.skin * rulesOf(a.m).allow, b.skin * rulesOf(b.m).allow);
    const As = area[d];
    if (['bolt', 'csk', 'tapped', 'rivnut', 'weldnut', 'stud'].includes(how) && As) { // taken as grade 4.6, the ordinary bolt, so any bolt that is fitted will do
      const share = how === 'csk' ? 0.63 / 0.9 : how === 'rivnut' ? 0.5 : how === 'tapped' ? Math.min(1, b.skin / (0.8 * d)) : 1;
      const [pull, shear] = [((0.9 * 400 * As) / 1.25 / margin) * share, (0.6 * 400 * As) / 1.25 / margin];
      return { shear: Math.min(shear, crush), pull: Math.min(pull, tear), mix: 'bolt', grip: 0.2 * 0.5 * 240 * As * 0.75 * d };
    }
    if (how === 'tek') { const near = [[4.2, 2100], [4.8, 2600], [5.5, 3600], [6.3, 4700]].reduce((best, one) => (Math.abs(one[0] - d) < Math.abs(best[0] - d) ? one : best)); return { shear: Math.min(crush, near[1] / 2), pull: Math.min(near[1] / 2, 0.65 * d * b.skin * rulesOf(b.m).allow * 0.9), mix: 'round', grip: 0 }; } // the thread pulls out of thin metal first
    if (how === 'clinch') { const one = 0.45 * d * skin * rulesOf(b.m).allow; return { shear: one, pull: one / 2, mix: 'round', grip: 0 }; }
    if (how === 'lockbolt') { const s = Math.PI * (d / 2) ** 2; return { shear: Math.min(crush, (0.6 * 500 * s) / 1.25 / margin), pull: Math.min(tear, (0.6 * 500 * s) / 1.25 / margin), mix: 'bolt', grip: 0 }; }
    if (fixings[how].kind === 'Rivet') {
      const near = rivets.reduce((best, one) => (Math.abs(one[0] - d) < Math.abs(best[0] - d) ? one : best));
      const by = (d / near[0]) ** 2 * ([a.m, b.m].some((m) => m === 'aluminium' || m === 'copper' || m === 'brass') ? softer : 1) / 2;
      return { shear: Math.min(crush, near[1] * by), pull: Math.min(tear, near[2] * by * (how === 'popflat' ? 0.7 : 1)), mix: 'round', grip: 0 };
    }
    if (fixings[how].makes === 'dots' && fixings[how].kind === 'Weld') { // a round spot of weld
      const wide = how === 'slot' ? 3 : 1;
      const one = Math.min(Math.PI * (d / 2) ** 2 * throat(b.m) * 0.7, Math.PI * d * skin * rulesOf(b.m).allow * 0.6) * wide;
      return { shear: one, pull: one * (how === 'spot' ? 0.3 : 0.7), mix: 'round', grip: (one * d) / 6 };
    }
    return null;
  }
  const wood = [a, b].filter((one) => isWood(one.m));
  if (!wood.length || ![a, b].every((one) => isWood(one.m) || isMetal(one.m))) return null;
  const heavy = Math.min(...wood.map((one) => stuff[one.m].kgPerM3)) * 0.85;
  const nail = ['nail', 'lost', 'pin', 'clout', 'staple'].includes(how);
  if (!nail && !['woodscrew', 'coachscrew', 'confirmat', 'coachbolt', 'tek', 'drive', 'bolt', 'csk'].includes(how)) return null;
  const through = ['coachbolt', 'bolt', 'csk', 'drive'].includes(how);
  const across = how === 'staple' ? 1.4 : how === 'clout' ? 2.65 : nail ? 0.9 + 0.036 * d : d; // a nail is known by its length
  const deep = nail ? Math.max(0, d - a.deep) : through ? Infinity : Math.min(b.deep * 0.8, a.deep * 1.5, 8 * d);
  if (deep < 4 * across) return { shear: 0.001, pull: 0.001, mix: 'round', grip: 0 };
  // Bending of the pin and crushing of the wood together (Johansen), for a pin long enough to bend.
  const root = nail || through ? across : across * 0.75;
  const yields = 0.3 * (nail ? 600 : 400) * root ** 2.6;
  const bears = 0.082 * heavy * (across <= 6 ? across ** -0.3 : 1 - 0.01 * across);
  const design = (0.8 / 1.3) / margin;
  const end = meet.how === 'end' && isTimber(b.m) ? 0.5 : 1; // the end of the grain holds half as well
  const pull = through ? 3 * 0.0085 * heavy * 6 * across ** 2 : nail ? 20e-6 * heavy ** 2 * across * deep : 0.52 * across ** -0.5 * deep ** -0.1 * heavy ** 0.8 * across * deep;
  return { shear: 1.15 * Math.sqrt(2 * yields * bears * across) * design * end * Math.min(1, deep / (8 * across)), pull: Math.min(pull, isWood(a.m) && !through ? 9.4e-3 * heavy * (2 * across) ** 2 * 1.2 : Infinity) * design * end, mix: 'round', grip: 0 };
}
// Bolts share a pull across them evenly and a turn by distance. Prising the pieces apart, they pull against the far edge of where the two touch.
// side: which way along N the second piece lies. edges: each way across the joint, and how far it reaches.
export function shared(points: Vec[], { F, M }: Whole, c: Vec, N: Vec, side: number, edges: { i: Vec; lo: number; hi: number }[]): { pulls: number[]; sides: number[]; spin: number } {
  const n = points.length;
  const mid = scaled(points.reduce<Vec>((sum, p) => plus(sum, p), [0, 0, 0]), 1 / n);
  const turn = plus(M, cross(minus(c, mid), F));
  const apart = Math.max(0, -dot(F, N) * side); // the first pulling the second towards itself
  const pressed = Math.max(0, dot(F, N) * side);
  const spin = dot(turn, N);
  const flat = minus(F, scaled(N, dot(F, N)));
  const round = points.reduce((sum, p) => { const r = minus(p, mid); return sum + dot(r, r) - dot(r, N) ** 2; }, 0);
  const alone = round < 1;
  const pulls = points.map(() => apart / n);
  for (const { i, lo, hi } of edges) {
    const other = cross(N, i);
    const lean = dot(turn, other);
    // About `other` it opens along i, and turns on whichever edge is pressed.
    const edge = Math.sign(dot(cross(other, i), N)) * Math.sign(lean) * side > 0 ? hi : lo;
    const d = points.map((p) => Math.abs(dot(p, i) - edge));
    const left = Math.max(0, Math.abs(lean) - pressed * Math.abs(dot(mid, i) - edge)); // what presses the two together holds it down before the bolts have to
    const all = d.reduce((sum, x) => sum + x * x, 0);
    d.forEach((x, k) => { pulls[k] += left ? (all > 1 ? (left * x) / all : Infinity) : 0; });
  }
  return { pulls, sides: points.map((p) => size(plus(scaled(flat, 1 / n), alone ? [0, 0, 0] : scaled(cross(N, minus(p, mid)), spin / round)))), spin: alone ? Math.abs(spin) : 0 }; // spin: what one bolt alone has to stop by being tight
}
function boltUse(points: Vec[], whole: Whole, c: Vec, { meet }: Lay, holds: Holds): number {
  const N = meet.frame[meet.n];
  const { pulls, sides, spin } = shared(points, whole, c, N, Math.sign(dot(minus(midOfSide(meet.b), midOfSide(meet.a)), N)) || 1, ([0, 1, 2] as const).filter((i) => i !== meet.n).map((i) => ({ i: meet.frame[i], lo: meet.spot.lo[i], hi: meet.spot.hi[i] })));
  return Math.max(spin / Math.max(holds.grip / margin, 1), ...points.map((_, k) => { const [s, t] = [sides[k] / holds.shear, pulls[k] / holds.pull]; return holds.mix === 'bolt' ? Math.max(s + t / 1.4, t) : Math.hypot(s, t); }));
}
const midOfSide = ({ box, solid }: Lay['meet']['a']): Vec => (box ? plus(solid.at, scaled(plus(plus(solid.u, solid.v), solid.w), 0.5)) : solid.at);

// Which way of joining we can work out. The rest are left to the workshop.
export function jointUse(drawing: Drawing, fix: Fix, pulls: Pulls | undefined, k = 1): number | null {
  if (!pulls) return null;
  const still = checker(drawing, fix, pulls);
  if (!still) return null;
  const { swing, ways, drop } = pulls;
  return Math.min(99, Math.max(still(k), drop ? still(k * drop) / 1.5 : 0, swing && ways ? shakenUse(drawing, fix, pulls)!(k) * swing.range * tiring(fix.how, swing.n) : 0));
}
// The same for 1g of shaking. Harm from shaking each way adds up.
function shakenUse(drawing: Drawing, fix: Fix, pulls: Pulls): ((k: number) => number) | null {
  const moves = (pulls.ways ?? []).flatMap((list) => { const use = checker(drawing, fix, { ...pulls, list }); return use ? [use] : []; });
  return moves.length ? (k) => moves.reduce((sum, use) => sum + use(k) ** 5, 0) ** 0.2 : null;
}
function checker(drawing: Drawing, fix: Fix, pulls: Pulls): ((k: number) => number) | null {
  const lays = layOf(drawing, fix);
  if (!lays.length) return null;
  const way = pulls.a === fix.a ? 1 : -1;
  // Each force goes with the place it is nearest to.
  const shares = lays.map((): Pulls['list'] => []);
  for (const one of pulls.list) { const off = lays.map(({ meet }) => offMeet(meet, one.p)); shares[off.indexOf(Math.min(...off))].push(one); }
  const tests = lays.map((lay, i): ((k: number) => number) | null => {
    const { meet, points } = lay;
    const list = shares[i];
    if (!list.length) return () => 0;
    const c = meet.how === 'loose' ? list.reduce<Vec>((sum, { p }) => plus(sum, scaled(p, 1 / list.length)), [0, 0, 0]) : midOf(meet);
    if (beads.includes(fix.how)) {
      const [a, b] = [meet.a, meet.b];
      const m = throat(a.m) && throat(a.m) <= (throat(b.m) || Infinity) ? a.m : b.m;
      if (!throat(m) && !solders[fix.how]) return null;
      const skin = Math.max(0.5, Math.min(a.skin, b.skin));
      let { lines } = lay;
      if (!lines.length) { // at an odd angle: round the end of the slimmer one
        if (!pulls.round) return null;
        const { U, V, w, h } = pulls.round;
        const at = (x: number, y: number) => plus(c, plus(scaled(U, x * w), scaled(V, y * h)));
        const [p, q, r, s] = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
        lines = [[p, q], [r, s], [q, r], [s, p]];
        if (fix.run === 'one') lines = lines.slice(0, 1); else if (fix.run === 'sides') lines = lines.slice(0, 2);
      }
      const deep = Math.max(0.5, deepOf(fix.how, lay.size, skin) * (fix.flush && ['fillet', 'corner', 'lap', 'stitch'].includes(fix.how) ? 0.5 : 1)); // grinding a fillet flush takes half of it away
      const wall = skin;
      return (n) => weldUse(lines, about(list, c, n, way), c, deep, wall, m, solders[fix.how] ?? throat(m));
    }
    const face = meet.how === 'loose' || meet.how === 'corner' ? null : faceLimit(fix, lay);
    if (face) return (n) => faceUse(lay, about(list, c, n, way), face);
    const holds = holdsOf(fix, lay);
    if (!holds || !points.length) return null;
    return (n) => boltUse(points, about(list, c, n, way), c, lay, holds);
  });
  if (tests.some((one) => !one)) return null;
  return (k) => Math.min(99, Math.max(...tests.map((one) => one!(k))));
}

const pairOf = (pulls: Pulls[] | undefined, a: string, b: string) => pulls?.find((one) => (one.a === a && one.b === b) || (one.a === b && one.b === a));
export const strainOf = (drawing: Drawing, fix: Fix, pulls: Pulls[] | undefined) => jointUse(drawing, fix, pairOf(pulls, fix.a, fix.b));
// The smallest size that holds, then more of them, then a weld all round.
export function fitted(drawing: Drawing, fix: Fix, pulls: Pulls[] | undefined, most = 1): Fix | null {
  const now = strainOf(drawing, fix, pulls);
  if (now === null) return null;
  const { sizes, many, run } = fixings[fix.how];
  const [meet] = layOf(drawing, fix).map((lay) => lay.meet);
  if (!meet) return null;
  const roomy = (d: number) => fixings[fix.how].kind === 'Weld' ? d <= Math.max(3, Math.min(meet.a.skin, meet.b.skin) * 1.5) : meet.how === 'loose' || (d * 3 <= meet.short && !whyNot(fix.how, meet));
  const list = (sizes ?? []).filter((d) => roomy(d) && (!beads.includes(fix.how) || d >= 3 || Math.min(meet.a.skin, meet.b.skin) < 1.6)); // a weld under 3mm is only for thin sheet
  const start = fix.n ?? (many ? manyFor(fix.how, meet) : 1);
  const room = Math.max(1, Math.floor(meet.long / 20));
  // One bolt that is not enough is mostly one that lets it turn, so a second comes before a bigger one.
  const counts = [...new Set([...(start === 1 ? [2, 3] : []), start, start + 1, start + 2, start + 4, start * 2, start * 3])].filter((n) => n === start || (n <= 24 && n <= room));
  for (const more of many ? counts : [0]) for (const go of [fix.run, ...(run?.includes('round') && fix.run !== 'round' ? ['round' as const] : [])]) for (const d of list.length ? list : [undefined]) {
    if (many && d && more > 1 && more !== start && meet.how !== 'loose' && (more - 1) * d * 2.5 > meet.long) continue;
    const next: Fix = { ...fix, ...(d === undefined ? {} : { size: d }), ...(many ? { n: more } : {}), ...(go ? { run: go } : {}) };
    const use = strainOf(drawing, next, pulls);
    if (use !== null && use <= most) return next;
  }
  return null;
}

// ---- what the bolts go into
export type Wall = 'concrete' | 'brick' | 'block' | 'timber' | 'through';
// What one anchor may be pulled and slid with, kN. Concrete, brick and solid block are the least of two makers' figures for expansion anchors.
// Hollow sandcrete block is far softer, and is taken as a third of solid block. Timber is a coach screw 50mm into a stud.
const anchors: Record<Exclude<Wall, 'through'>, Record<number, [number, number]>> = {
  concrete: { 6: [1.5, 2.2], 8: [2.4, 4], 10: [4.2, 5.8], 12: [5.6, 9.2], 16: [8, 14] },
  brick: { 6: [1.4, 2.4], 8: [1.9, 4], 10: [2.3, 4.8], 12: [2.8, 6.1] },
  block: { 6: [0.3, 0.4], 8: [0.4, 0.43], 10: [0.6, 0.47], 12: [0.75, 0.53] },
  timber: { 6: [1.9, 0.8], 8: [2.2, 1.3], 10: [2.4, 1.9], 12: [2.7, 2.6] },
};
// How hard a bolt of one size works there. Forces in newtons.
export function boltIn(wall: Wall, d: number, pull: number, side: number): number {
  const As = area[d];
  const [t, s] = [pull / ((0.9 * 400 * As) / 1.25 / margin), side / ((0.6 * 400 * As) / 1.25 / margin)];
  const steel = Math.max(t, s + t / 1.4);
  if (wall === 'through') return steel;
  const one = anchors[wall][d];
  return one ? Math.max(steel, pull / 1000 / one[0] + side / 1000 / one[1]) : Infinity;
}
export const sizesFor = (hole: number) => Object.keys(area).map(Number).filter((d) => d >= 5 && d < hole);
// The smallest that holds, for a hole it has to go through.
export const boltHolding = (pull: number, side: number, hole = Infinity, wall: Wall = 'through'): number | null => sizesFor(hole).find((d) => boltIn(wall, d, pull, side) <= 1) ?? null;

// Every joint that was chosen, and the size of weld that would do for the rest.
// feel: how it is shaken with k times the load on.
export function checkJoints(drawing: Drawing, joints: Record<string, Fix>, pulls: Pulls[], feel?: (k: number) => { range: number; n: number }): { list: { key: string; use: (k: number) => number }[]; weld?: number } {
  const taken = new Set<Pulls>();
  const back = (id: string) => `${id}/back`; // a front bar drawn again at the back is joined the same way there
  const both = Object.entries(joints).flatMap(([key, fix]): [string, Fix][] => [[key, fix], ...(drawing.parts.some(({ id }) => id === back(fix.a)) && drawing.parts.some(({ id }) => id === back(fix.b)) ? [[back(key), { ...fix, a: back(fix.a), b: back(fix.b) }] as [string, Fix]] : [])]);
  const list = both.flatMap(([key, fix]) => { const one = pairOf(pulls, fix.a, fix.b); if (!one) return []; taken.add(one); const still = checker(drawing, fix, one);
    if (!still) return [];
    const swings = feel && shakenUse(drawing, fix, one);
    if (!feel || !swings) return [{ key, use: still }];
    return [{ key, use: (k: number) => { const { range, n } = feel(k); return Math.min(99, Math.max(still(k), range * tiring(fix.how, n) * swings(k))); } }];
  });
  let weld = 0;
  for (const one of pulls) {
    if (taken.has(one)) continue;
    const [meet] = meetsOf(drawing, one.a, one.b);
    if (!meet || meet.how === 'apart' || !fixings.fillet.suits(meet.a.m, meet.b.m)) continue;
    const base: Fix = { a: one.a, b: one.b, how: meet.how === 'ends' ? 'butt' : 'fillet', run: 'round' };
    if (base.how === 'butt') continue; // welded right through, so as strong as the wall
    weld = Math.max(weld, fitted(drawing, base, [one])?.size ?? Math.ceil(Math.min(meet.a.skin, meet.b.skin) * 1.5));
  }
  return { list, ...(weld ? { weld: Math.max(3, weld) } : {}) }; // nobody lays less than 3mm
}
