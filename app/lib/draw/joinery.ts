// Where two pieces meet, and what a joint does to them: tenons and slots cut, holes drilled, welds laid, and what there is to buy.
import { clearance, fixings, processes, runs, tapping, whyNot, type FixingId } from './fixings.ts';
import type { Drawing, Part } from './job.ts';
import type { Fix } from './more.ts';
import { profileOf } from './section.ts';
import { inLoop, type Loop } from './shapes.ts';
import { cornersOf, type Hole, type Solid } from './solid.ts';
import { isTimber, stuff, type Stuff } from './stuff.ts';
import { cross, dot, minus, plus, scaled, size as longOf, type Vec } from './vec.ts';

type Axis = 0 | 1 | 2;
type Box = { lo: Vec; hi: Vec };
// One piece at a joint. skin: how much is gone through on the near side. deep: how far it goes back from the joint.
export type Side = { id: string; label: string; m: Stuff; kind: 'sheet' | 'bar' | 'tube' | 'pipe' | 'form'; hollow: boolean; skin: number; deep: number; end: boolean; box: Box; solid: Solid; part: Part };
export type Meet = {
  a: Side; b: Side;
  how: 'face' | 'end' | 'ends' | 'cross' | 'corner' | 'loose' | 'apart'; // end: the end or edge of one on the face of the other. ends: two edges in line. cross: one through the other. loose: they touch, at an odd angle
  over: Side; under: Side; // which one a screw goes in through, and which it ends in
  face: Side; edge: Side; // for an end on a face: which is which
  frame: [Vec, Vec, Vec]; n: Axis; along: Axis; short_: Axis; at: number; spot: Box; // spot: where they touch, seen along frame. at: how far along n
  long: number; short: number;
  gap: number; shift: Vec; // apart: how far, and which way the second goes to touch the first
  corner?: boolean; atEdge?: boolean;
};

const axes = [0, 1, 2] as const;
const unit = (v: Vec) => scaled(v, 1 / (longOf(v) || 1));
const inFrame = (frame: [Vec, Vec, Vec], p: Vec): Vec => frame.map((f) => dot(f, p)) as Vec;
const outOf = (frame: [Vec, Vec, Vec], p: Vec): Vec => plus(plus(scaled(frame[0], p[0]), scaled(frame[1], p[1])), scaled(frame[2], p[2]));
const boxOf = (solid: Solid, frame: [Vec, Vec, Vec]): Box => { const all = cornersOf(solid).map((p) => inFrame(frame, p)); return { lo: axes.map((i) => Math.min(...all.map((p) => p[i]))) as Vec, hi: axes.map((i) => Math.max(...all.map((p) => p[i]))) as Vec }; };
const square = (solid: Solid, frame: [Vec, Vec, Vec]) => [solid.u, solid.v, solid.w].every((edge) => { const d = inFrame(frame, unit(edge)); return Math.max(...d.map(Math.abs)) > 0.99995; });
const world: [Vec, Vec, Vec] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const baseOf = (id: string) => id.replace(/\/(back|side|shelf)$/, '');

function sideOf(part: Part, solid: Solid, frame: [Vec, Vec, Vec], n: Axis): Side {
  const box = boxOf(solid, frame);
  const m = (solid.material === 'panel' ? 'steel' : solid.material) as Stuff;
  const deep = box.hi[n] - box.lo[n];
  if (part.kind === 'board') { const t = longOf(solid.w); const end = Math.abs(dot(unit(solid.w), frame[n])) < 0.5; return { id: part.id, label: part.label, m, kind: 'sheet', hollow: false, skin: t, deep, end, box, solid, part }; }
  if (part.kind === 'form') return { id: part.id, label: part.label, m, kind: 'form', hollow: false, skin: part.t, deep, end: false, box, solid, part };
  const run = part.kind === 'tube' ? ([0, 1, 2].map((i) => (i === part.axis ? 1 : 0)) as Vec) : unit(minus(part.to, part.from));
  const profile = part.kind === 'slant' && part.section ? profileOf(part.section) : null;
  const hollow = Boolean(solid.hollow) || (Boolean(profile) && !isTimber(m) && profile!.loops.length > 1);
  const wall = solid.hollow ?? (profile && !isTimber(m) ? profile.t : 0);
  const end = Math.abs(dot(run, frame[n])) > 0.7;
  return { id: part.id, label: part.label, m, kind: profile?.round ? 'pipe' : hollow ? 'tube' : 'bar', hollow, skin: hollow || (profile && !isTimber(m) && wall > 0 && profile.loops.length === 1 && ['angle', 'channel'].includes(profile.kind)) ? wall : Math.min(...axes.filter((i) => Math.abs(dot(run, frame[i])) < 0.7).map((i) => box.hi[i] - box.lo[i])), deep, end, box, solid, part };
}

function meetOf(a: { part: Part; solid: Solid }, b: { part: Part; solid: Solid }): Meet | null {
  const own = (one: Solid) => { const [u, v] = [unit(one.u), unit(one.v)]; return [u, v, cross(u, v)] as [Vec, Vec, Vec]; };
  const frame = [world, own(a.solid), own(b.solid)].find((each) => [a, b].every((one) => !one.solid.made || one.part.kind === 'slant') && square(a.solid, each) && square(b.solid, each));
  if (!frame) return oddly(a, b);
  const [A, B] = [boxOf(a.solid, frame), boxOf(b.solid, frame)];
  const lo = axes.map((i) => Math.max(A.lo[i], B.lo[i])) as Vec;
  const hi = axes.map((i) => Math.min(A.hi[i], B.hi[i])) as Vec;
  const shared = axes.map((i) => hi[i] - lo[i]);
  const slack = axes.map((i) => Math.min(1.5, 0.4 * Math.min(A.hi[i] - A.lo[i], B.hi[i] - B.lo[i]))); // thin sheet meeting edge to edge is still an edge
  const gaps = shared.map((n) => (n < 0 ? -n : 0));
  const far = Math.hypot(...gaps.map((n) => (n > 1.5 ? n : 0)));
  const n = axes.reduce<Axis>((best, i) => (shared[i] < shared[best] ? i : best), 0);
  const through = shared.every((one, i) => one > slack[i]);
  const line = !through && !far && axes.filter((i) => shared[i] <= slack[i]).length > 1;
  const [first, second] = [sideOf(a.part, a.solid, frame, n), sideOf(b.part, b.solid, frame, n)];
  const rest = axes.filter((i) => i !== n);
  // Where one goes through the other, k is the way both are cut half through.
  const k = through ? axes.reduce<Axis>((best, i) => { const spare = (j: Axis) => A.hi[j] - A.lo[j] + B.hi[j] - B.lo[j] - 2 * shared[j]; return spare(i) < spare(best) - 0.01 ? i : best; }, 0) : n;
  const [along, short_] = shared[rest[0]] >= shared[rest[1]] ? rest : [rest[1], rest[0]];
  const how = far ? 'apart' : through ? 'cross' : line ? 'corner' : first.end && second.end ? 'ends' : first.end || second.end ? 'end' : 'face';
  const [face, edge] = how === 'end' ? (first.end ? [second, first] : [first, second]) : first.deep >= second.deep ? [first, second] : [second, first];
  const over = how === 'end' ? face : first.skin <= second.skin ? first : second;
  const mid = (box: Box, i: number) => (box.lo[i] + box.hi[i]) / 2;
  const others = axes.filter((i) => i !== k);
  const pokes = (box: Box, i: number) => [box.lo[i] < lo[i] - 1.5, box.hi[i] > hi[i] + 1.5]; // on which sides it carries on past the crossing
  return {
    a: first, b: second, how, over, under: over === first ? second : first, face, edge, frame, n: through ? k : n, along, short_, at: (lo[n] + hi[n]) / 2, spot: { lo, hi }, long: Math.max(0, shared[along]), short: Math.max(0, shared[short_]), gap: far,
    shift: far ? outOf(frame, axes.map((i) => (shared[i] < -0.001 ? -shared[i] * Math.sign(mid(A, i) - mid(B, i)) : 0)) as Vec) : through ? [0, 0, 0] : outOf(frame, axes.map((i) => (i === n ? Math.min(first.deep, second.deep) * Math.sign(mid(A, i) - mid(B, i)) : 0)) as Vec),
    corner: through && others.every((i) => [A, B].reduce((sum, box) => sum + pokes(box, i).filter(Boolean).length, 0) === 1),
    atEdge: how === 'end' && rest.some((i) => Math.abs(edge.box.lo[i] - face.box.lo[i]) < 1.5 || Math.abs(edge.box.hi[i] - face.box.hi[i]) < 1.5) && [short_].some((i) => Math.abs(edge.box.lo[i] - face.box.lo[i]) < 1.5 || Math.abs(edge.box.hi[i] - face.box.hi[i]) < 1.5),
  };
}
// Pieces at an odd angle, or bent. We can tell that they touch, and name the joint, but not cut it.
function oddly(a: { part: Part; solid: Solid }, b: { part: Part; solid: Solid }): Meet {
  // Points along every side too, since a long pipe has corners only at its ends.
  const along = ({ points: at, faces }: NonNullable<Solid['made']>) => { const p = (i: number): Vec => [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]]; const out: Vec[] = []; for (const face of faces) for (let i = 0; i < face.length && out.length < 6000; i += 1) { const [from, to] = [p(face[i]), p(face[(i + 1) % face.length])]; const by = minus(to, from); const n = Math.floor(longOf(by) / 15); for (let k = 1; k <= n; k += 1) out.push(plus(from, scaled(by, k / (n + 1)))); } return out; };
  const points = (solid: Solid) => { const all = cornersOf(solid); return solid.made ? [...all, ...along(solid.made)] : [...all, ...Array.from({ length: 41 }, (_, i) => plus(plus(plus(solid.at, scaled(solid.u, 0.5)), scaled(solid.v, 0.5)), scaled(solid.w, i / 40)))]; };
  const frameOf = (solid: Solid): [Vec, Vec, Vec] => (solid.made ? world : (() => { const [u, v] = [unit(solid.u), unit(solid.v)]; return [u, v, cross(u, v)]; })());
  let best = { gap: Infinity, at: [0, 0, 0] as Vec, shift: [0, 0, 0] as Vec };
  for (const [one, two, sign] of [[a.solid, b.solid, -1], [b.solid, a.solid, 1]] as [Solid, Solid, number][]) {
    if (two.made && !one.made) continue;
    const frame = frameOf(two);
    const box = boxOf(two, frame);
    for (const p of points(one)) {
      const q = inFrame(frame, p);
      const to = q.map((n, i) => Math.min(box.hi[i], Math.max(box.lo[i], n))) as Vec;
      const by = minus(to, q);
      const gap = longOf(by);
      if (gap < best.gap) best = { gap, at: q, shift: outOf(frame, scaled(by, sign)) };
    }
  }
  const [first, second] = [sideOf(a.part, a.solid, world, 0), sideOf(b.part, b.solid, world, 0)];
  const apart = best.gap > 3;
  return { a: first, b: second, how: apart ? 'apart' : 'loose', over: first.skin <= second.skin ? first : second, under: first.skin <= second.skin ? second : first, face: first, edge: second, frame: world, n: 0, along: 1, short_: 2, at: 0, spot: { lo: best.at, hi: best.at }, long: 50, short: 20, gap: apart ? best.gap : 0, shift: apart ? best.shift : [0, 0, 0] };
}

// Everywhere two pieces meet. When they do not, the nearest they come, with the gap.
export function meetsOf(drawing: Drawing, a: string, b: string): Meet[] {
  const solids = drawing.bare ?? drawing.solids;
  const of = (id: string) => { const part = drawing.parts.find((one) => one.id === id); return part ? solids.filter((solid) => solid.part === id && solid.material !== 'panel').map((solid) => ({ part, solid })) : []; };
  const seen = new Set<string>();
  const all = of(a).slice(0, 12).flatMap((one) => of(b).slice(0, 12).flatMap((two) => meetOf(one, two) ?? []));
  const touching = all.filter((meet) => meet.how !== 'apart' && (meet.how !== 'corner' || !all.some((other) => ['face', 'end', 'ends', 'cross'].includes(other.how)))).filter((meet) => { const key = JSON.stringify([meet.n, meet.spot].flat(3).map((n) => (typeof n === 'number' ? Math.round(n) : n))); if (seen.has(key)) return false; seen.add(key); return true; });
  return touching.length ? touching.slice(0, 6) : all.sort((x, y) => x.gap - y.gap).slice(0, 1);
}
// Which of the chosen pieces touch, two by two. Where two of them only come near each other through a third, they are left out.
export function pairsIn(drawing: Drawing, ids: string[]): { a: string; b: string; meets: Meet[] }[] {
  const all = ids.flatMap((a, i) => ids.slice(i + 1).map((b) => ({ a, b, meets: meetsOf(drawing, a, b) }))).filter((one) => one.meets.length);
  const touching = all.filter((one) => one.meets[0].how !== 'apart');
  return touching.length ? touching : all.sort((x, y) => x.meets[0].gap - y.meets[0].gap).slice(0, 1);
}

// What the joints do to one piece.
export type Work = { add: Loop[]; cut: Loop[]; holes: Hole[]; less: Solid[]; more: Solid[]; words: string[]; grown: number; own: boolean }; // add, cut and holes lie on the face of a board, from its corner. grown: how much longer a bar is cut. own: it no longer costs what a plain one does
export type Joined = { key: string; how: FixingId; a: string; b: string; words: string; trouble: string; drawn: boolean };
// What is paid for by the rate: mm of weld, rivets, holes for bolts and joints cut in wood. other: joints the team prices.
export type Charge = { weld: number; rivets: number; holes: number; wood: number; other: number };
export type Plan = { work: Map<string, Work>; fixed: Solid[]; joined: Joined[]; charge: Charge; buy: { label: string; size: string; n: number; kg: number; extra?: 'in' | 'out' }[] };
const bolted: FixingId[] = ['bolt', 'csk', 'coachbolt'];
const prepared: FixingId[] = ['vee', 'doublevee', 'bevel', 'ugroove']; // edges are ground first, so more than a plain weld
const rated = (how: FixingId) => bolted.includes(how) || fixings[how].kind === 'Rivet';

const n1 = (n: number) => Math.round(n * 10) / 10;
const metalLook = { f: 'painted', c: '#6f7480', gloss: 0.4 } as const;
const woodLook = { f: 'painted', c: '#d6b27a', gloss: 0.1 } as const;
const circle = (r: number, steps = 16): Loop => Array.from({ length: steps }, (_, i) => [r + r * Math.cos((i * 2 * Math.PI) / steps), r + r * Math.sin((i * 2 * Math.PI) / steps)]);
const near = (list: number[], n: number) => list.find((one) => one >= n) ?? list[list.length - 1];
const boltLengths = [10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80, 90, 100, 110, 120, 140, 160, 180, 200, 220, 240, 260, 300];
const screwLengths = [12, 16, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 120, 140, 160, 180, 200];

// How many a joint starts with: one about every 150mm, 40mm for tabs, fingers and tails about twice as wide as they are thick.
export function manyFor(how: FixingId, meet: Meet): number {
  const { makes } = fixings[how];
  if (makes === 'fingers' || makes === 'tails') return Math.max(3, Math.min(41, Math.round(meet.long / Math.max(12, meet.short * 1.2)) | 1));
  if (makes === 'tabs') return Math.max(1, Math.min(20, Math.round(meet.long / 150)));
  if (meet.long < 45) return 1;
  return Math.max(2, Math.min(40, Math.round(meet.long / 150) + 1));
}
export const sizeFor = (how: FixingId, meet: Meet) => fixings[how].start?.(meet);

export function planJoints(drawing: Drawing, list: Record<string, Fix>): Plan {
  const work = new Map<string, Work>();
  const workOn = (id: string) => { let one = work.get(id); if (!one) { one = { add: [], cut: [], holes: [], less: [], more: [], words: [], grown: 0, own: false }; work.set(id, one); } return one; };
  const fixed: Solid[] = [];
  const joined: Joined[] = [];
  const buy = new Map<string, Plan['buy'][number]>();
  const charge: Charge = { weld: 0, rivets: 0, holes: 0, wood: 0, other: 0 };
  const parts = new Map(drawing.parts.map((part) => [part.id, part]));
  // A front bar drawn again at the back is joined the same way there.
  const twins = Object.entries(list).flatMap(([key, fix]): [string, Fix][] => { const back = { ...fix, a: `${fix.a}/back`, b: `${fix.b}/back` }; return parts.has(back.a) && parts.has(back.b) ? [[key, fix], [`${key}/back`, back]] : [[key, fix]]; });
  for (const [key, fix] of twins) {
    const how = fix.how;
    const fixing = fixings[how];
    if (!parts.has(fix.a) || !parts.has(fix.b)) continue;
    const meets = meetsOf(drawing, fix.a, fix.b);
    const say = (words: string, trouble = '', drawn = false) => joined.push({ key, how, a: fix.a, b: fix.b, words, trouble, drawn });
    const plain = [fixing.name, fix.size !== undefined && fixing.size ? `${fixing.size.toLowerCase() === 'm' ? `M${fix.size}` : fixing.size === 'Number' ? `size ${fix.size}` : `${fix.size}mm`}` : '', fix.by ?? ''].filter(Boolean).join(', ');
    if (!meets.length || meets[0].how === 'apart') { say(plain, `they are ${n1(meets[0]?.gap ?? 0)}mm apart`); continue; }
    const good = meets.filter((meet) => !whyNot(how, meet));
    if (!good.length) { const why = whyNot(how, meets[0]); say(plain, why === 'cross' ? 'They need to overlap for this' : why.replace(/\.$/, '')); continue; }
    const before = fixed.length;
    const done = good.map((found) => oneJoint(found, fix, { key, workOn, fixed, buyIn: (label, size, n, kg) => { const at = `${label}|${size}`; const had = buy.get(at); if (had) had.n += n; else buy.set(at, { label, size, n, kg, ...(fixing.kind === 'Rivet' ? { extra: 'in' as const } : bolted.includes(how) ? { extra: 'out' as const } : {}) }); } }));
    for (let i = before; i < fixed.length; i += 1) fixed[i] = { ...fixed[i], joint: key };
    const n = done.reduce((sum, one) => sum + one.n, 0);
    const run = done.reduce((sum, one) => sum + one.run, 0);
    if (fixing.kind === 'Weld' && fixing.makes === 'bead' && run && !prepared.includes(how) && !fix.flush && good.every((meet) => meet.how !== 'loose')) charge.weld += Math.round(run);
    else if (rated(how) && n && good.every((meet) => meet.how !== 'loose')) { if (fixing.kind === 'Rivet') charge.rivets += n; else charge.holes += 2 * n; } else if (fixing.kind === 'Cut joint' && how !== 'buttwood') charge.wood += good.length;
    else charge.other += 1;
    say([plain, n ? `${n} in all` : '', run ? `${Math.round(run)}mm in all` : '', fix.run ? runs[fix.run].toLowerCase() : '', fix.flush ? 'ground flush' : ''].filter(Boolean).join(', '), [...new Set(done.map((one) => one.trouble).filter(Boolean))].join('. '), done.some((one) => one.drawn));
  }
  return { work, fixed, joined, charge, buy: [...buy.values()] };
}

type Bench = { key: string; workOn: (id: string) => Work; fixed: Solid[]; buyIn: (label: string, size: string, n: number, kg: number) => void };
type Laid = { n: number; run: number; trouble: string; drawn: boolean; lines: [Vec, Vec][]; points: Vec[] }; // lines and points: where the weld and the bolts are, in the drawing
function oneJoint(found: Meet, fix: Fix, { workOn, fixed, buyIn }: Bench): Laid {
  const fixing = fixings[fix.how];
  const { makes } = fixing;
  const meet = fix.flip && found.how === 'face' ? { ...found, over: found.under, under: found.over } : found;
  const { frame, n, along, short_, spot, at } = meet;
  const out: Laid = { n: 0, run: 0, trouble: '', drawn: false, lines: [], points: [] };
  const size = fix.size ?? sizeFor(fix.how, meet) ?? 5;
  const many = Math.max(1, Math.min(60, fix.n ?? (fixing.many ? manyFor(fix.how, meet) : 1)));
  const loose = meet.how === 'loose';
  const say = (side: Side, words: string, own = false) => { const one = workOn(side.id); one.words.push(words); if (own) one.own = true; };
  if (loose) { if (fixing.many) out.n = many; if (fixing.buys) buyIn(fixing.buys, sizeWords(fixing, size), fixing.many ? many : 1, 0.01); return out; }

  // A block, or a flat outline pushed along one way, standing in the drawing.
  const block = (lo: Vec, hi: Vec, look: Solid['look'] = undefined, material: Solid['material'] = 'steel'): Solid => ({ label: fixing.name, material, at: outOf(frame, lo), u: scaled(frame[0], hi[0] - lo[0]), v: scaled(frame[1], hi[1] - lo[1]), w: scaled(frame[2], hi[2] - lo[2]), look });
  const prism = (i: Axis, j: Axis, k: Axis, loop: Loop, from: number, to: number, look: Solid['look'] = undefined, material: Solid['material'] = 'steel'): Solid => {
    const [x0, y0] = [Math.min(...loop.map((p) => p[0])), Math.min(...loop.map((p) => p[1]))];
    const [x1, y1] = [Math.max(...loop.map((p) => p[0])), Math.max(...loop.map((p) => p[1]))];
    const start: Vec = [0, 0, 0]; start[i] = x0; start[j] = y0; start[k] = from;
    const face = loop.map(([x, y]): [number, number] => [x - x0, y - y0]);
    const turn = face.reduce((sum, [x, y], q) => { const [a, b] = face[(q + 1) % face.length]; return sum + x * b - a * y; }, 0);
    return { label: fixing.name, material, at: outOf(frame, start), u: scaled(frame[i], x1 - x0), v: scaled(frame[j], y1 - y0), w: scaled(frame[k], to - from), face: turn < 0 ? face.reverse() : face, look };
  };
  const pin = (p: Vec, axis: Axis, r: number, from: number, to: number, look: Solid['look'] = metalLook): Solid => { const [i, j] = axes.filter((one) => one !== axis); return prism(i, j, axis, circle(r).map(([x, y]) => [p[i] - r + x, p[j] - r + y]), Math.min(from, to), Math.max(from, to), look); };
  const vec = (values: Partial<Record<Axis, number>>, base: Vec): Vec => axes.map((i) => values[i] ?? base[i]) as Vec;

  // Taking an outline out of a piece, or adding it on. In a board, straight through, it goes in the cutting file.
  const shape = (side: Side, what: 'add' | 'cut', i: Axis, j: Axis, k: Axis, loop: Loop, from: number, to: number) => {
    const one = workOn(side.id);
    const flat = side.part.kind === 'board' && Math.abs(dot(unit(side.solid.w), frame[k])) > 0.99 && from <= side.box.lo[k] + 0.05 && to >= side.box.hi[k] - 0.05;
    if (flat) { one[what].push(loop.map(([x, y]) => faceOf(side, outOf(frame, vec({ [i]: x, [j]: y, [k]: from } as Record<Axis, number>, spot.lo))))); return true; }
    one[what === 'add' ? 'more' : 'less'].push(prism(i, j, k, loop, from, to, undefined, side.solid.material));
    one.own = true;
    return false;
  };
  const rect = (x0: number, x1: number, y0: number, y1: number): Loop => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  // The same for a square block, whichever way through it the board lies.
  const chop = (side: Side, what: 'add' | 'cut', lo: Vec, hi: Vec) => { const k = side.part.kind === 'board' ? axes.find((i) => Math.abs(dot(unit(side.solid.w), frame[i])) > 0.99) ?? n : n; const [i, j] = axes.filter((one) => one !== k); return shape(side, what, i, j, k, rect(lo[i], hi[i], lo[j], hi[j]), lo[k], hi[k]); };
  // A tongue on the end of a piece. On a board the blank is cut to take it, and the cheeks come off.
  const tongue = (side: Side, lo: Vec, hi: Vec) => {
    const through = side.part.kind === 'board' ? axes.find((i) => Math.abs(dot(unit(side.solid.w), frame[i])) > 0.99) : undefined;
    if (through === undefined) { chop(side, 'add', lo, hi); return; }
    chop(side, 'add', vec({ [through]: side.box.lo[through] } as Record<Axis, number>, lo), vec({ [through]: side.box.hi[through] } as Record<Axis, number>, hi));
    if (lo[through] > side.box.lo[through] + 0.05) chop(side, 'cut', vec({ [through]: side.box.lo[through] - 1 } as Record<Axis, number>, lo), vec({ [through]: lo[through] } as Record<Axis, number>, hi));
    if (hi[through] < side.box.hi[through] - 0.05) chop(side, 'cut', vec({ [through]: hi[through] } as Record<Axis, number>, lo), vec({ [through]: side.box.hi[through] + 1 } as Record<Axis, number>, hi));
  };

  const { edge, face } = meet;
  const wayOf = (side: Side) => (Math.abs(side.box.hi[n] - at) > Math.abs(side.box.lo[n] - at) ? 1 : -1); // which way the piece goes from the joint
  const into = wayOf(face); // from the end into the face it sits on
  const span = (from: number, by: number): [number, number] => (by > 0 ? [from, from + by] : [from + by, from]);
  const [L0, L1, S0, S1] = [spot.lo[along], spot.hi[along], spot.lo[short_], spot.hi[short_]];
  const boxAt = (d: [number, number], l: [number, number], s: [number, number]): [Vec, Vec] => { const [lo, hi]: [Vec, Vec] = [[0, 0, 0], [0, 0, 0]]; [lo[n], hi[n]] = d; [lo[along], hi[along]] = l; [lo[short_], hi[short_]] = s; return [lo, hi]; };
  const grow = (by: number) => { if (edge.part.kind !== 'board') workOn(edge.id).grown += by; };

  if (makes === 'bead') {
    const r = Math.max(1, (fixing.sizes ? size : Math.min(meet.a.skin, meet.b.skin)) * 0.62);
    const lines: [Vec, Vec][] = [];
    const run = fix.run ?? fixing.run?.[0] ?? 'round';
    const round = [edge, meet.a, meet.b].find((one) => one.kind === 'pipe' && one.end);
    const rounded = [meet.a, meet.b].find((one) => one.kind === 'pipe' && !one.end);
    const edgePoint = (l: number, s: number): Vec => vec({ [n]: at, [along]: l, [short_]: s } as Record<Axis, number>, spot.lo);
    if (meet.how === 'corner') { const p = vec({}, spot.lo); const q = vec({}, spot.hi); const way = axes.reduce<Axis>((best, i) => (spot.hi[i] - spot.lo[i] > spot.hi[best] - spot.lo[best] ? i : best), 0); lines.push([axes.map((i) => (i === way ? p[i] : (p[i] + q[i]) / 2)) as Vec, axes.map((i) => (i === way ? q[i] : (p[i] + q[i]) / 2)) as Vec]); } else if (meet.how === 'cross') {
      const [p, q] = axes.filter((i) => i !== n);
      const saddle = sitting(meet);
      if (saddle) lines.push(...saddle.slice(0, run === 'one' ? saddle.length / 2 : undefined)); else if (meet.corner && [meet.a, meet.b].every((one) => one.kind === 'pipe')) { // a round corner is welded round an oval
        const [cp, cq] = [outer(meet, p), outer(meet, q)];
        const point = (i: number): Vec => { const turn = (i * Math.PI) / 12; const mid = (spot.lo[n] + spot.hi[n]) / 2; const to = (c: { in: number; out: number }) => (c.in + c.out) / 2 + ((c.out - c.in) / 2) * Math.cos(turn); return vec({ [n]: mid + ((spot.hi[n] - spot.lo[n]) / 2) * Math.sin(turn), [p]: to(cp), [q]: to(cq) } as Record<Axis, number>, spot.lo); };
        for (let i = 0; i < 24; i += 1) if (run !== 'stitch' || i % 3 === 0) lines.push([point(i), point(i + 1)]);
      } else if (meet.corner) { const c = (i: Axis) => outer(meet, i); for (const side of [spot.lo[n], spot.hi[n]]) lines.push([vec({ [n]: side, [p]: c(p).out, [q]: c(q).out } as Record<Axis, number>, spot.lo), vec({ [n]: side, [p]: c(p).in, [q]: c(q).in } as Record<Axis, number>, spot.lo)]); } else for (const side of [spot.lo[n], spot.hi[n]]) for (const w of [spot.lo[q], spot.hi[q]]) lines.push([vec({ [n]: side, [p]: spot.lo[p], [q]: w } as Record<Axis, number>, spot.lo), vec({ [n]: side, [p]: spot.hi[p], [q]: w } as Record<Axis, number>, spot.lo)]);
      if (run === 'one') lines.splice(Math.ceil(lines.length / 2));
    } else if (round && round.kind === 'pipe') {
      const [cl, cs, R] = [(round.box.lo[along] + round.box.hi[along]) / 2, (round.box.lo[short_] + round.box.hi[short_]) / 2, (round.box.hi[along] - round.box.lo[along]) / 2];
      const turns = run === 'one' ? 12 : 24;
      for (let i = 0; i < turns; i += 1) if (run !== 'stitch' || i % 3 === 0) { const [p, q] = [i, i + 1].map((k) => (k * Math.PI) / 12); lines.push([edgePoint(cl + R * Math.cos(p), cs + R * Math.sin(p)), edgePoint(cl + R * Math.cos(q), cs + R * Math.sin(q))]); }
    } else {
      const half = rounded ? Math.min((S1 - S0) / 2, rounded.deep * 0.28) : (S1 - S0) / 2;
      const [sa, sb] = [(S0 + S1) / 2 - half, (S0 + S1) / 2 + half];
      const sides: [Vec, Vec][] = [[edgePoint(L0, sa), edgePoint(L1, sa)], [edgePoint(L0, sb), edgePoint(L1, sb)]];
      if (run === 'one') lines.push(sides[fix.flip ? 1 : 0]);
      else if (run === 'stitch') for (const [p, q] of sides) { const long = longOf(minus(q, p)); for (let s = 0; s + 10 < long; s += 75) lines.push([plus(p, scaled(unit(minus(q, p)), s)), plus(p, scaled(unit(minus(q, p)), Math.min(long, s + 25)))]); } else lines.push(...sides);
      if (run === 'round' && !rounded) lines.push([edgePoint(L0, sa), edgePoint(L0, sb)], [edgePoint(L1, sa), edgePoint(L1, sb)]);
    }
    for (const [p, q] of lines.slice(0, 200)) { const w = minus(q, p); const long = longOf(w); if (long < 0.5) continue; out.run += long; out.lines.push([outOf(frame, p), outOf(frame, q)]); if (fix.flush) continue; const k = axes.reduce<Axis>((best, i) => (Math.abs(w[i]) > Math.abs(w[best]) ? i : best), 0); const U = unit(cross(w, Math.abs(unit(w)[(k + 1) % 3]) < 0.9 ? world[(k + 1) % 3] : world[(k + 2) % 3])); const V = unit(cross(w, U)); fixed.push({ label: fixing.name, material: 'steel', at: outOf(frame, minus(minus(p, scaled(U, r)), scaled(V, r))), u: outOf(frame, scaled(U, 2 * r)), v: outOf(frame, scaled(V, 2 * r)), w: outOf(frame, w), face: circle(r, 8), look: fixing.kind === 'Solder' ? { f: 'painted', c: '#d6b46a', gloss: 0.7 } : metalLook }); }
    out.drawn = !fix.flush;
    if (fixing.kind === 'Weld' && ['vee', 'doublevee', 'bevel', 'ugroove'].includes(fix.how)) for (const side of fix.how === 'bevel' ? [edge] : meet.how === 'end' ? [edge] : [meet.a, meet.b]) say(side, { vee: 'edge ground to 30 degrees', doublevee: 'edge ground to 30 degrees from both sides', bevel: 'edge ground to 45 degrees', ugroove: 'edge machined to a U' }[fix.how as 'vee'] ?? '', true);
    return out;
  }

  if (makes === 'none' || makes === 'seam') {
    if (fixing.many) out.n = many;
    if (fixing.buys) buyIn(fixing.buys, sizeWords(fixing, size), fixing.many ? many : 1, 0.05);
    if (makes === 'seam') {
      const add = fix.how === 'grooved' ? [size, size * 2] : [0, 0];
      say(edge, fix.how === 'grooved' ? `leave ${n1(add[0])}mm on the edge for the seam` : 'leave metal on the edge for the seam', true);
      say(face, fix.how === 'grooved' ? `leave ${n1(add[1])}mm on the edge for the seam` : 'leave metal on the edge for the seam', true);
      const t = meet.a.skin + meet.b.skin;
      const mid = (S0 + S1) / 2;
      const tall = fix.how === 'standing' ? size : 2 * t;
      const wide = fix.how === 'standing' ? 2 * t : size;
      const [flatAxis, upAxis] = meet.how === 'ends' ? [n, short_] : [short_, n];
      const c = meet.how === 'ends' ? at : mid;
      const base = meet.how === 'ends' ? S1 : at;
      const [lo, hi]: [Vec, Vec] = [[0, 0, 0], [0, 0, 0]];
      [lo[along], hi[along]] = [L0, L1]; [lo[flatAxis], hi[flatAxis]] = [c - wide / 2, c + wide / 2]; [lo[upAxis], hi[upAxis]] = [base, base + tall];
      if (meet.how !== 'corner') { fixed.push(block(lo, hi, undefined, meet.a.m)); out.drawn = true; }
      out.trouble = 'The flat pattern does not include the metal for the seam. We add it to suit the folder';
    } else if (fixing.kind === 'Glue' && meet.long && meet.short) { const cm2 = Math.round((meet.long * meet.short) / 100); if (cm2 < 4) out.trouble = 'Very little to glue. Add screws or a joint'; }
    return out;
  }

  // Joints cut in the pieces themselves.
  if (makes === 'tenon') {
    // The tongue lies along the grain of what it goes into, so the slot never cuts that piece in two.
    if (face.part.kind !== 'board') { const lies = axes.reduce<Axis>((best, i) => (face.box.hi[i] - face.box.lo[i] > face.box.hi[best] - face.box.lo[best] ? i : best), 0); if (lies === short_) { const turned = { ...meet, along: short_, short_: along, long: meet.short, short: meet.long }; if (!(fix as { turned?: 1 }).turned) return oneJoint(turned, { ...fix, turned: 1 } as Fix, { key: '', workOn, fixed, buyIn }); } }
    const right = fix.how !== 'tenon' && fix.how !== 'pinned';
    const depth = right ? face.deep : Math.min(size, face.deep - 3);
    const open = fix.how === 'bridle';
    const wide = S1 - S0; const tall = L1 - L0;
    const t = Math.round(wide / 3);
    const shoulder = open ? 0 : Math.min(12, tall / 6);
    const [lo, hi] = boxAt(span(at, into * depth), [L0 + shoulder, L1 - shoulder], [(S0 + S1 - t) / 2, (S0 + S1 + t) / 2]);
    tongue(edge, lo, hi);
    chop(face, 'cut', lo, hi);
    const words = `${n1(depth)}mm long, ${t}mm thick, ${n1(tall - 2 * shoulder)}mm wide`;
    say(edge, `${fixing.name.toLowerCase().replace('mortise and ', '')} ${words}`, true);
    say(face, `${open ? 'open slot' : 'mortise'} ${n1(depth)}mm deep, ${t} x ${n1(tall - 2 * shoulder)}mm`, true);
    grow(depth);
    if (fix.how === 'pinned') { const r = Math.max(3, Math.round(wide / 6)); const p = vec({ [n]: at + (into * depth) / 2, [along]: (L0 + L1) / 2 } as Record<Axis, number>, spot.lo); const hole = pin(p, short_, r, face.box.lo[short_], face.box.hi[short_], woodLook); workOn(face.id).less.push(hole); workOn(edge.id).less.push(hole); fixed.push(hole); buyIn(fixing.buys!, `${r * 2}mm`, 1, 0.01); }
    if (fix.how === 'wedged') buyIn(fixing.buys!, `for a ${t}mm tenon`, 2, 0.01);
    if (face.kind === 'sheet' && Math.min(L0 - face.box.lo[along], face.box.hi[along] - L1) < 0 && !open) out.trouble = 'The tenon is wider than the other piece';
    out.drawn = true; return out;
  }
  if (makes === 'housing') {
    const depth = Math.min(size, face.deep - 3);
    const [lo, hi] = boxAt(span(at, into * depth), [L0, L1], [S0, S1]);
    chop(edge, 'add', lo, hi); chop(face, 'cut', lo, hi);
    say(edge, `${n1(depth)}mm longer to sit in the ${fixing.name.toLowerCase()}`, true); say(face, `${fixing.name.toLowerCase()} ${n1(S1 - S0)}mm wide, ${n1(depth)}mm deep`, true);
    grow(depth); out.drawn = true; return out;
  }
  if (makes === 'slide') {
    const depth = Math.min(size, face.deep - 3);
    const slope = Math.min(depth / 6 + 1, (S1 - S0) / 4);
    const far = at + into * depth;
    const loop: Loop = [[at, S0 + slope], [at, S1 - slope], [far, S1], [far, S0]];
    shape(edge, 'add', n, short_, along, loop, L0, L1); shape(face, 'cut', n, short_, along, loop, L0, L1);
    say(edge, `sliding dovetail ${n1(depth)}mm long`, true); say(face, `dovetail slot ${n1(depth)}mm deep`, true);
    grow(depth); out.drawn = true; return out;
  }
  if (makes === 'tongue') {
    const t = Math.round((S1 - S0) / 3);
    const [e, f] = fix.flip ? [face, edge] : [edge, face];
    const way = wayOf(f);
    const [lo, hi] = boxAt(span(at, way * size), [L0, L1], [(S0 + S1 - t) / 2, (S0 + S1 + t) / 2]);
    tongue(e, lo, hi); chop(f, 'cut', lo, hi);
    say(e, `tongue ${t}mm thick, ${n1(size)}mm wide`, true); say(f, `groove ${t}mm wide, ${n1(size)}mm deep`, true);
    if (e.part.kind !== 'board') workOn(e.id).grown += size;
    out.drawn = true; return out;
  }
  if (makes === 'scarf') {
    const run = Math.min((S1 - S0) * 6, face.deep / 2);
    const way = wayOf(face);
    const loop: Loop = [[at, S0], [at + way * run, S0], [at, S1]];
    shape(edge, 'add', n, short_, along, loop, L0, L1); shape(face, 'cut', n, short_, along, loop, L0, L1);
    say(edge, `scarf ${n1(run)}mm long on one end`, true); say(face, `scarf ${n1(run)}mm long on one end`, true);
    grow(run); out.drawn = true; return out;
  }
  if (makes === 'tabs') {
    const depth = face.deep;
    const each = (L1 - L0) / many;
    const wide = Math.min(Math.max(3 * edge.skin, 20), each * 0.5);
    const room = fix.how === 'twist' ? Math.max(6, edge.skin * 6) : 0;
    const give = 0.1;
    for (let i = 0; i < many; i += 1) {
      const c = L0 + each * (i + 0.5);
      const [lo, hi] = boxAt(span(at, into * (depth + room)), [c - wide / 2, c + wide / 2], [S0, S1]);
      chop(edge, 'add', lo, hi);
      const [clo, chi] = boxAt(span(at, into * depth), [c - wide / 2 - give, c + wide / 2 + give], [S0 - give, S1 + give]);
      chop(face, 'cut', clo, chi);
    }
    out.n = many; out.drawn = true;
    if (wide < 3 * edge.skin - 0.1) out.trouble = 'The tabs are narrow for this thickness. Use fewer';
    return out;
  }
  if (makes === 'fingers' || makes === 'tails') {
    const depth = fix.how === 'halfblind' ? Math.round(face.deep * 0.7) : face.deep;
    const each = (L1 - L0) / many;
    const slope = makes === 'tails' ? Math.min(depth / 6, each / 4) : 0;
    const far = at + into * depth;
    for (let i = makes === 'tails' ? 1 : 0; i < many; i += 2) {
      const [a, b] = [L0 + each * i, L0 + each * (i + 1)];
      const loop: Loop = [[at, a + slope / 2], [at, b - slope / 2], [far, b + slope / 2], [far, a - slope / 2]];
      if (!slope) { const [lo, hi] = boxAt(span(at, into * depth), [a, b], [S0, S1]); chop(edge, 'add', lo, hi); chop(face, 'cut', lo, hi); } else { shape(edge, 'add', n, along, short_, loop, S0, S1); shape(face, 'cut', n, along, short_, loop, S0, S1); }
      out.n += 1;
    }
    const words = `${out.n} ${makes === 'tails' ? 'dovetails' : 'fingers'} ${n1(each)}mm wide`;
    say(edge, words, makes === 'tails'); say(face, `cut for ${words}`, makes === 'tails');
    grow(depth); out.drawn = true; return out;
  }
  if (makes === 'halving' || makes === 'mitre') {
    const [p, q] = axes.filter((i) => i !== n);
    if (makes === 'halving') {
      const mid = (spot.lo[n] + spot.hi[n]) / 2;
      const [top, low] = fix.flip ? [meet.b, meet.a] : [meet.a, meet.b];
      chop(top, 'cut', vec({}, spot.lo), vec({ [n]: mid } as Record<Axis, number>, spot.hi)); chop(low, 'cut', vec({ [n]: mid } as Record<Axis, number>, spot.lo), vec({}, spot.hi));
      for (const side of [top, low]) say(side, `half cut away for a lap, ${n1(spot.hi[p] - spot.lo[p])} x ${n1(spot.hi[q] - spot.lo[q])}mm, ${n1(mid - spot.lo[n])}mm deep`, side.part.kind !== 'board');
    } else {
      const [cp, cq] = [outer(meet, p), outer(meet, q)];
      // Each keeps the half it carries on from.
      const goes = (side: Side, i: Axis) => (cp.in > cp.out && i === p) || (cq.in > cq.out && i === q) ? side.box.hi[i] > spot.hi[i] + 1.5 : side.box.lo[i] < spot.lo[i] - 1.5;
      for (const side of [meet.a, meet.b]) { const alongP = goes(side, p); const lost: Loop = alongP ? [[cp.out, cq.out], [cp.in, cq.in], [cp.out, cq.in]] : [[cp.out, cq.out], [cp.in, cq.in], [cp.in, cq.out]]; shape(side, 'cut', p, q, n, lost, spot.lo[n], spot.hi[n]); if (side.part.kind !== 'board') say(side, 'one end mitred', true); }
      if (fix.how === 'splined') {
        const t = Math.max(3, Math.round((spot.hi[n] - spot.lo[n]) / 5));
        const mid = (spot.lo[n] + spot.hi[n]) / 2;
        const reach = 0.6;
        const strip: Loop = [[cp.out, cq.out], [cp.out + (cp.in - cp.out) * reach, cq.out], [cp.out, cq.out + (cq.in - cq.out) * reach]];
        const spline = prism(p, q, n, strip, mid - t / 2, mid + t / 2, woodLook, 'wood');
        for (const side of [meet.a, meet.b]) { workOn(side.id).less.push(spline); say(side, `${t}mm slot for a spline`, true); }
        fixed.push(spline); buyIn('Spline', `${t}mm thick`, 1, 0.01);
      }
    }
    out.drawn = true; return out;
  }

  // Everything else goes in at points along the joint.
  const d = makes === 'slip' ? 40 : fixing.size === 'M' || makes === 'dots' || fixing.size === 'Across' ? size : 4;
  const spots = pointsIn(meet, many, d, fix.edge);
  const { over, under } = meet;
  const kept = spots.filter((p) => [over, under].every((side) => (side.end ? true : onSolid(side, outOf(frame, p)))));
  if (kept.length < spots.length) out.trouble = `${spots.length - kept.length} would miss the metal, so ${kept.length ? `only ${kept.length} ${kept.length === 1 ? 'is' : 'are'} drawn` : 'none are drawn'}`.replace('the metal', 'one of the pieces');
  out.n = kept.length; out.drawn = kept.length > 0; out.points = kept.map((p) => outOf(frame, p));
  if (!kept.length) return out;
  const from = wayOf(over); // from the joint out to the head
  const outside = at + from * over.deep;

  if (makes === 'dots') {
    const holes = fix.how === 'plug' || fix.how === 'slot';
    const flush = fix.how === 'clinch' || fix.how === 'spot' ? 0.3 : fix.flush ? 0 : 1;
    for (const p of kept) { const start = over.hollow ? at + from * over.skin : outside; if (fix.how === 'slot') { const [lo, hi] = [vec({}, p), vec({}, p)]; [lo[along], hi[along]] = [p[along] - size * 1.5, p[along] + size * 1.5]; [lo[short_], hi[short_]] = [p[short_] - size / 2, p[short_] + size / 2]; [lo[n], hi[n]] = span(at, from * over.deep); chop(over, 'cut', vec({ [n]: lo[n] - 1 } as Record<Axis, number>, lo), vec({ [n]: hi[n] + 1 } as Record<Axis, number>, hi)); fixed.push(block(lo, hi, metalLook)); } else { if (holes) drill(over, p, size, at - from, outside + from); fixed.push(pin(p, n, size / 2, holes ? at : start - from * 0.1, start + from * flush, metalLook)); } }
    return out;
  }
  if (makes === 'dowel') {
    const deep = (side: Side) => Math.min(size * 2.5, side.deep * (side.end ? 0.45 : 0.67));
    const [x, y] = [deep(meet.a), deep(meet.b)].map((one) => Math.round(one));
    const [wa, wb] = [wayOf(meet.a), wayOf(meet.b)];
    for (const p of kept) { const one = pin(p, n, size / 2, at + wa * x, at + wb * y, woodLook); fixed.push(one); workOn(meet.a.id).less.push(pin(p, n, size / 2, at, at + wa * x)); workOn(meet.b.id).less.push(pin(p, n, size / 2, at, at + wb * y)); }
    say(meet.a, `${kept.length} dowel ${kept.length === 1 ? 'hole' : 'holes'} of ${size}mm, ${x}mm deep`, true); say(meet.b, `${kept.length} dowel ${kept.length === 1 ? 'hole' : 'holes'} of ${size}mm, ${y}mm deep`, true);
    buyIn('Dowel', `${size} x ${near(screwLengths, x + y - 4)}mm`, kept.length, 0.005);
    return out;
  }
  if (makes === 'slip') {
    const biscuit = fix.how === 'biscuit';
    const [long, broad, t] = biscuit ? { 0: [47, 15, 4], 10: [53, 19, 4], 20: [56, 23, 4] }[size as 0] ?? [56, 23, 4] : [Math.min(14 + size * 2, meet.long * 0.8), size * 6, size];
    const depth = (side: Side) => Math.min(broad / 2, side.deep - 3);
    const [wa, wb] = [wayOf(meet.a), wayOf(meet.b)];
    for (const p of kept) {
      const [ra, rb] = [at + wa * depth(meet.a), at + wb * depth(meet.b)];
      const loop: Loop = biscuit ? [[at, p[along] - long / 2], [ra, p[along] - long / 5], [ra, p[along] + long / 5], [at, p[along] + long / 2], [rb, p[along] + long / 5], [rb, p[along] - long / 5]] : [[ra, p[along] - long / 2], [ra, p[along] + long / 2], [rb, p[along] + long / 2], [rb, p[along] - long / 2]];
      const one = prism(n, along, short_, loop, p[short_] - t / 2, p[short_] + t / 2, woodLook, 'wood');
      fixed.push(one); workOn(meet.a.id).less.push(one); workOn(meet.b.id).less.push(one);
    }
    for (const side of [meet.a, meet.b]) say(side, `${kept.length} ${kept.length === 1 ? 'slot' : 'slots'} for ${biscuit ? `size ${size} biscuits` : `${size}mm loose tenons`}, ${n1(depth(side))}mm deep`, true);
    buyIn(fixing.buys!, biscuit ? `size ${size}` : `${size} x ${n1(broad)} x ${n1(long)}mm`, kept.length, 0.005);
    return out;
  }

  // Bolts, rivets, screws and nails. What they pass through is drilled.
  const bored = (side: Side, hole: number, kind?: Hole['kind']) => {
    const wall = side.hollow && makes !== 'through' ? side.skin : side.hollow && fixing.kind === 'Rivet' ? side.skin : side.deep;
    for (const p of kept) drill(side, p, hole, at - wayOf(side) * 1, at + wayOf(side) * (wall + 1), kind);
    if (side.part.kind !== 'board') say(side, `${kept.length} ${kept.length === 1 ? 'hole' : 'holes'} of ${n1(hole)}mm${kind ? `, ${kind}` : ''} drilled for the joint`, !rated(fix.how));
  };
  const metric = fixing.size === 'M';
  const rivet = fixing.kind === 'Rivet';
  const thin = rivet || fix.how === 'tek';
  const head = over.hollow && thin ? at + from * over.skin : outside; // through one wall of a tube, not both
  const flat = ['csk', 'popflat', 'lost', 'pin', 'woodscrew', 'confirmat'].includes(fix.how);
  const nailLong = fixing.size === 'Length';
  const body = nailLong ? Math.max(1.4, size * 0.045) : size;
  let tail: number;
  let label = '';
  if (makes === 'through') {
    const clear = metric ? clearance[size] ?? size * 1.1 : n1(size + 0.1);
    const stud = fix.how === 'stud';
    for (const side of [over, under]) if (!(stud && side === under)) bored(side, clear, flat && side === over ? 'countersunk' : undefined);
    const through = (over.hollow && thin ? over.skin : over.deep) + (stud ? 0 : under.hollow && thin ? under.skin : under.deep);
    tail = head - from * through;
    label = rivet ? `${size}mm, to hold ${n1(through)}mm` : `M${size} x ${near(boltLengths, through + size * 1.3)}mm`;
    for (const p of kept) { fixed.push(pin(p, n, body / 2, head, tail)); if (!flat) fixed.push(pin(p, n, size * (rivet ? 1 : 0.9), head, head + from * size * (rivet ? 0.35 : 0.6))); if (!(rivet && under.hollow) && !stud) fixed.push(pin(p, n, size * (rivet ? 0.75 : 0.9), tail, tail - from * size * (rivet ? 0.4 : 0.8))); }
    if (!rivet && (over.hollow || under.hollow)) out.trouble = 'The bolt squeezes the tube. Put a sleeve inside, or do not over tighten';
  } else if (makes === 'tapped') {
    const nut = fix.how === 'rivnut' || fix.how === 'insert';
    bored(over, clearance[size] ?? size * 1.1);
    const hole = nut ? { 4: 6, 5: 7, 6: 9, 8: 11, 10: 13 }[size] ?? size * 1.4 : tapping[size] ?? size * 0.85;
    const depth = Math.min(under.hollow ? under.skin : under.deep, fix.how === 'insert' ? size * 2.5 : Infinity);
    if (fix.how === 'insert' && !under.hollow) { for (const p of kept) workOn(under.id).less.push(pin(p, n, hole / 2, at, at - from * depth)); say(under, `${kept.length} ${kept.length === 1 ? 'hole' : 'holes'} of ${hole}mm, ${n1(depth)}mm deep, for inserts`, true); } else bored(under, hole, nut ? undefined : 'tapped');
    tail = at - from * depth;
    label = `M${size} x ${near(boltLengths, over.deep + Math.min(depth, size * 2))}mm`;
    for (const p of kept) fixed.push(pin(p, n, body / 2, head, tail), pin(p, n, size * 0.85, head, head + from * size * 0.6));
    if (fix.how === 'rivnut') out.trouble = 'Rivet nut holes differ by make. Check yours before drilling';
  } else {
    const have = under.hollow ? under.skin + 10 : under.deep;
    const reach = nailLong ? size : near(screwLengths, over.deep + Math.max(8, Math.min(have * 0.8, Math.max(over.deep * 1.5, size * 5))));
    const most = over.deep + (thin ? Infinity : have);
    const long = nailLong ? size : screwLengths.filter((one) => one < most).reduce((best, one) => (one <= reach ? one : best), screwLengths[0]);
    tail = head - from * Math.min(long, thin ? (over.hollow ? over.skin : over.deep) + (under.hollow ? under.skin : under.deep) + size * 1.5 : long);
    if (!thin && long >= most) out.trouble = `${n1(long)}mm comes out the other side`;
    else if (!thin && long < over.deep + 5) out.trouble = `${n1(long)}mm barely reaches the second piece`;
    if (!nailLong && !thin) { const pilot = isTimber(over.m) || !stuff[over.m].bends ? n1(size) : n1(size + 0.5); bored(over, pilot, flat && over.deep > 3 ? 'countersunk' : undefined); if (fix.how !== 'barrel') say(under, `${kept.length} ${kept.length === 1 ? 'pilot hole' : 'pilot holes'} of ${n1(size * 0.65)}mm`); }
    label = nailLong ? `${size}mm` : `${n1(size)} x ${long}mm`;
    if (fix.how === 'barrel') label = `M${size} x ${long}mm`;
    for (const p of kept) { fixed.push(pin(p, n, body / 2, head, tail)); fixed.push(pin(p, n, body * (fix.how === 'clout' ? 1.6 : 1), head - from * (flat ? 0.2 : 0), head + from * (flat ? 0.2 : Math.max(0.8, body * 0.4)))); }
  }
  buyIn(fixing.buys ?? fixing.name, label, kept.length, (Math.PI * (body / 2) ** 2 * Math.max(10, Math.abs(head - tail)) * 7850 * 1.4) / 1e9);
  return out;

  function drill(side: Side, p: Vec, hole: number, a: number, b: number, kind?: Hole['kind']) {
    const one = workOn(side.id);
    if (side.part.kind === 'board' && !side.end) { const [x, y] = faceOf(side, outOf(frame, p)); one.holes.push({ x: n1(x), y: n1(y), d: hole, ...(kind ? { kind } : {}), ...(rated(fix.how) ? { joint: true as const } : {}) }); return; }
    one.less.push(pin(p, n, hole / 2, a, b)); if (!rated(fix.how)) one.own = true;
  }
}

const sizeWords = (fixing: { size?: string; sizes?: number[] }, size: number) => (!fixing.sizes ? 'to suit' : fixing.size === 'M' ? `M${size}` : fixing.size === 'Number' ? `size ${size}` : `${size}mm`);
// The outside and inside corner of two pieces that end in each other.
function outer(meet: Meet, i: Axis): { out: number; in: number } {
  const { lo, hi } = meet.spot;
  const up = [meet.a, meet.b].some((side) => side.box.hi[i] > hi[i] + 1.5);
  return up ? { out: lo[i], in: hi[i] } : { out: hi[i], in: lo[i] };
}
// A bar that ends inside a round one: the line where it sits on it, all the way round.
function sitting(meet: Meet): [Vec, Vec][] | null {
  for (const [on, up] of [[meet.a, meet.b], [meet.b, meet.a]]) {
    if (on.kind !== 'pipe' || up.part.kind === 'board' || up.part.kind === 'form') continue;
    const long = (side: Side) => axes.reduce<Axis>((best, i) => (side.box.hi[i] - side.box.lo[i] > side.box.hi[best] - side.box.lo[best] ? i : best), 0);
    const [run, rise] = [long(on), long(up)];
    if (run === rise) continue;
    const third = axes.find((i) => i !== run && i !== rise)!;
    const mid = (side: Side, i: Axis) => (side.box.lo[i] + side.box.hi[i]) / 2;
    const [low, high] = [up.box.lo[rise] < on.box.lo[rise] - 1, up.box.hi[rise] > on.box.hi[rise] + 1];
    if (low === high) continue; // straight through, or not past it at all
    const [R, r, w] = [(on.box.hi[rise] - on.box.lo[rise]) / 2, (up.box.hi[run] - up.box.lo[run]) / 2, (up.box.hi[third] - up.box.lo[third]) / 2];
    const point = (i: number): Vec => {
      const turn = (i * Math.PI) / 12;
      const [c, s_] = [Math.cos(turn), Math.sin(turn)];
      const out = up.kind === 'pipe' ? 1 : 1 / Math.max(Math.abs(c), Math.abs(s_)); // round, or square
      const [along, across] = [r * c * out, w * s_ * out];
      const p: Vec = [0, 0, 0];
      p[run] = mid(up, run) + along; p[third] = mid(up, third) + across;
      p[rise] = mid(on, rise) + (high ? 1 : -1) * Math.sqrt(Math.max(0, R * R - (p[third] - mid(on, third)) ** 2));
      return p;
    };
    return Array.from({ length: 24 }, (_, i) => [point(i), point(i + 1)]);
  }
  return null;
}
// Where a point lies on the face of a board, from its corner.
const faceOf = (side: Side, p: Vec): [number, number] => { const by = minus(p, side.solid.at); return [dot(by, unit(side.solid.u)), dot(by, unit(side.solid.v))]; };
// Whether a point is on the piece itself and not in a hole or past a curved edge.
function onSolid(side: Side, p: Vec): boolean {
  if (side.part.kind !== 'board') return true;
  const at = faceOf(side, p);
  const { face, inner = [], holes = [] } = side.solid;
  return (!face || inLoop(at, face)) && !inner.some((loop) => inLoop(at, loop)) && !holes.some((hole) => Math.hypot(hole.x - at[0], hole.y - at[1]) < hole.d / 2);
}
// Evenly along the joint, in two rows where it is wide.
function pointsIn(meet: Meet, many: number, d: number, edge?: number): Vec[] {
  const { along, short_, n, at, spot } = meet;
  const [long, short] = [spot.hi[along] - spot.lo[along], spot.hi[short_] - spot.lo[short_]];
  const rows = many >= 4 && short > Math.max(60, d * 8) ? 2 : 1;
  const each = Math.ceil(many / rows);
  const inset = (room: number) => Math.min(edge ?? Math.max(d * 2, 15), room / 4);
  const put = (count: number, room: number, i: number) => (count === 1 ? 0.5 : (inset(room) + ((room - 2 * inset(room)) * i) / (count - 1)) / room);
  return Array.from({ length: many }, (_, i) => { const row = Math.floor(i / each); const inRow = row === rows - 1 ? many - each * (rows - 1) : each; const p: Vec = [0, 0, 0]; p[n] = at; p[along] = spot.lo[along] + long * put(inRow, long, i % each); p[short_] = spot.lo[short_] + short * put(rows, short, row); return p; });
}

// Each place a joint is made, with where its welds and bolts are, for working out what they carry.
export type Lay = { meet: Meet; size: number; lines: [Vec, Vec][]; points: Vec[] };
export function layOf(drawing: Drawing, fix: Fix): Lay[] {
  const idle: Work = { add: [], cut: [], holes: [], less: [], more: [], words: [], grown: 0, own: false };
  return meetsOf(drawing, fix.a, fix.b).filter((meet) => meet.how !== 'apart' && !whyNot(fix.how, meet)).map((meet) => { const { lines, points } = oneJoint(meet, fix, { key: '', workOn: () => ({ ...idle, add: [], cut: [], holes: [], less: [], more: [], words: [] }), fixed: [], buyIn: () => {} }); return { meet, size: fix.size ?? sizeFor(fix.how, meet) ?? Math.min(meet.a.skin, meet.b.skin), lines, points }; });
}
// How far a point is from where two pieces meet, and the middle of that place.
export const offMeet = ({ frame, spot }: Meet, p: Vec): number => { const q = inFrame(frame, p); return longOf(q.map((n, i) => Math.max(spot.lo[i] - n, 0, n - spot.hi[i])) as Vec); };
export const midOf = ({ frame, spot }: Meet): Vec => outOf(frame, scaled(plus(spot.lo, spot.hi), 0.5));

export const processesFor = (meet: Meet) => processes(meet.a.m, meet.b.m);
export const partBase = baseOf;
