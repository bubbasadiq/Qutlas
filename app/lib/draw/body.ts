// What a formed piece is: bent bar, rolled or folded sheet, a taper, a turned part or something bought in. Its solids, about its own middle, and what to say on the cut list.
import { broughtOf, sized } from './brought.ts';
import { blockParts, type Bit as Cut6 } from './block.ts';
import { along, bits, blend, coneFlat, flatRoll, folded, formNames, handlePath, rolled, round, spin, skinOf, wound, volumeOf, type FormName, type Made, type Params, type Side } from './forms.ts';
import { endsOf, flexed, flexing, madeFrom, withCuts, type Flexing } from './flex.ts';
import { freeShape, stacked, type Rib, type Stack } from './free.ts';
import { trayOf, type Face } from './tray.ts';
import type { Pull } from './pull.ts';
import { profileOf, spun, type Profile } from './section.ts';
import { areaOf, boxOf, type Loop } from './shapes.ts';
import type { Stuff } from './stuff.ts';
import type { Vec } from './vec.ts';

export type FormShape = { form: FormName; file?: string; m?: Stuff; section?: string; roll?: number; p: Params; line?: [number, number][]; runs?: number[]; turns?: number[]; loops?: Loop[]; cuts?: Cut6[]; ribs?: Rib[]; pulls?: Pull[]; t: number };
// Either a skin, or an outline pushed along: U and V are the way its two directions run, W the push.
type Bit = { made: Made } | { loops: Loop[]; at: Vec; U: Vec; V: Vec; W: Vec };
export type FlatOf = { width: number; height: number; loops?: Loop[]; bends: [number, number, number, number][]; angles?: number[]; slits?: [number, number, number, number][]; sides?: Side[]; faces?: Face[] }; // sides: along a sheet folded one way. faces: every flat part of one folded more than one way
export type Body = { bits: Bit[]; middle: Vec; span: Vec; mm3: number; mm2?: number; words: string; checks: string[]; flat?: FlatOf; thick?: number; length?: number; profile?: Profile; name: string; whole?: boolean; more?: Bit[]; less?: Bit[]; stack?: Stack; rod?: number; flex?: Flexing }; // stack: the layers it is cut in. // more, less: what is raised from a block and cut into it. // whole: its solids are one piece of metal

const mm = (n: number) => String(Math.round(n * 10) / 10);
const list = (all: number[]) => { const said = [...new Set(all.map((n) => String(Math.round(n))))]; return said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said[said.length - 1]}` : said[0]; };
const X: Vec = [1, 0, 0]; const Y: Vec = [0, 1, 0]; const Z: Vec = [0, 0, 1];
const pointsOf = (bit: Bit): Vec[] => ('made' in bit ? Array.from({ length: bit.made.points.length / 3 }, (_, i) => bit.made.points.slice(i * 3, i * 3 + 3) as Vec) : bit.loops[0].flatMap(([a, b]) => [0, 1].map((k) => bit.at.map((n, i) => n + bit.U[i] * a + bit.V[i] * b + bit.W[i] * k) as Vec)));
const across = (loops: Loop[]) => Math.abs(areaOf(loops[0])) - loops.slice(1).reduce((sum, loop) => sum + Math.abs(areaOf(loop)), 0);
// Fewer steps round a bent pipe than round a straight one, to keep the drawing quick.
const coarse = (profile: Profile, roll = 0): Loop[] => spun(profile, roll).map((loop) => (profile.round ? loop.filter((_, i) => i % 2 === 0) : loop));

// A hem is pressed flat with a tool of its own, so it can be short.
export const hems = (turn = 0) => Math.abs(turn) > 165;
export const isFold = (turn = 0) => Math.abs(turn) > 0;

const known = new Map<string, Body>();
export function bodyOf(item: FormShape): Body {
  const { form, section, roll, p, line, runs, turns, loops, cuts, ribs, pulls, t } = item;
  const whole = form === 'file' ? broughtOf(item.file) : undefined;
  const name = JSON.stringify([item.file, Boolean(whole), form, section, roll, p, line, runs, turns, loops, cuts, ribs, pulls, form === 'spin' || form === 'free' || form === 'flex' ? 0 : t, form === 'flex' ? item.m : 0]);
  const found = known.get(name);
  if (found) return found;
  const made = form === 'file' ? broughtIn(item) : build(item);
  const all = form === 'file' ? [0, 1].map((k) => [p.w, p.h, p.deep].map((n) => (k - 0.5) * n) as Vec) : made.bits.flatMap(pointsOf);
  const lo = [0, 1, 2].map((i) => Math.min(...all.map((one) => one[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...all.map((one) => one[i])));
  const body: Body = { ...made, middle: lo.map((n, i) => (n + hi[i]) / 2) as Vec, span: lo.map((n, i) => Math.round((hi[i] - n) * 10) / 10) as Vec, name: formNames[form] };
  if (known.size > 300) known.clear();
  known.set(name, body);
  return body;
}

// A part from a file, at the size it is now. Where its shape is not here, the box it fills.
function broughtIn({ file, p }: FormShape): Omit<Body, 'middle' | 'span' | 'name'> {
  const one = broughtOf(file);
  const size: Vec = [p.w, p.h, p.deep];
  const words = `${size.map(mm).join(' x ')}mm, as in your file`;
  if (!one) return { bits: [{ loops: [[[-p.w / 2, -p.h / 2], [p.w / 2, -p.h / 2], [p.w / 2, p.h / 2], [-p.w / 2, p.h / 2]]], at: [0, 0, -p.deep / 2], U: X, V: Y, W: [0, 0, p.deep] }], mm3: p.w * p.h * p.deep, words, checks: ['its shape is on the device that opened it. Ask for the Qutlas file to see it here.'] };
  const by = size.map((n, i) => (n / one.span[i]) * (i === 0 && p.flip ? -1 : 1)) as Vec;
  const grow = Math.abs(by[0] * by[1] * by[2]);
  return { bits: [{ made: { ...sized(one, by), id: `${file} ${by.map((n) => n.toFixed(5)).join()}`, light: sized(one.light, by) } }], mm3: one.mm3 * grow, mm2: one.mm2 * grow ** (2 / 3), words, checks: [] };
}

function build({ form, m, section, roll, p, line, runs, turns, loops, cuts, ribs, pulls }: FormShape): Omit<Body, 'middle' | 'span' | 'name'> {
  if (form === 'block') { const { base, more, less, mm3, words } = blockParts(p, cuts); return { mm2: p.round ? Math.PI * p.w * (p.h + p.w / 2) : 2 * (p.w * p.h + p.h * p.deep + p.w * p.deep), bits: [base], more, less, mm3, words, checks: [] }; }
  if (form === 'free') {
    const { made, hollow } = freeShape(ribs!, p, pulls);
    const about = `${ribs!.length} sections${pulls?.length ? ', shaped by hand' : ''}${hollow ? `, hollow, ${mm(p.t)}mm wall${p.base ? ' and floor' : ', open at both ends'}` : ', solid'}`;
    if (!p.layer) return { bits: [{ made }], mm2: skinOf(made), mm3: Math.abs(volumeOf(made)), ...(hollow ? { thick: p.t } : {}), words: `freeform, ${about}`, checks: [] };
    const stack = stacked(made, p.layer, p.way as 0 | 1 | 2, p.rod);
    const [U, V, W] = [stack.across[0], stack.across[1], stack.way].map((k) => [X, Y, Z][k]);
    return { bits: stack.layers.map(({ at, loops: cut }): Bit => ({ loops: cut, at: W.map((n) => n * at) as Vec, U, V, W: W.map((n) => n * p.layer) as Vec })), mm3: stack.layers.reduce((sum, one) => sum + across(one.loops) * p.layer, 0), words: `freeform, in layers of ${mm(p.layer)}mm`, checks: [], stack, rod: p.rod };
  }
  const profile = profileOf(section ?? 'pipe-48.3x2.5')!;
  if (form === 'path' || form === 'ring' || form === 'spiral' || form === 'handle') {
    const own = form === 'handle' ? profileOf(`rod-${p.d}`)! : profile;
    const shape = coarse(own, roll);
    if (form === 'ring') {
      const whole = p.deg >= 359.9;
      const { made, length } = round(p.d, p.deg, shape);
      return { bits: [{ made }], mm3: volumeOf(made), profile: own, length, words: `rolled to ${mm(p.d)}mm across the middle${whole ? ', ends joined' : `, ${mm(p.deg)} degrees of a circle`}`, checks: p.d / 2 < own.h * 5 ? ['Rolled tighter than 5 times its own depth. It may wrinkle. Ask us first.'] : [] };
    }
    if (form === 'spiral') {
      const { made, length } = wound(p, shape);
      return { bits: [{ made }], mm3: volumeOf(made), profile: own, length, words: `wound to ${mm(p.d)}mm across the middle, ${mm(p.turns)} turns, rising ${mm(p.rise)}mm each`, checks: [...(p.d / 2 < own.h * 5 ? ['Wound tighter than 5 times its own depth. It may wrinkle. Ask us first.'] : []), ...(p.rise < own.w ? ['Its turns run into each other. Let it rise more each time round.'] : [])] };
    }
    const { made, length, bends } = along(form === 'handle' ? handlePath(p) : line?.length ? line : [[0, 0], [400, 0], [400, 300]], form === 'handle' ? p.d * 1.5 : p.r, shape);
    const tight = bends.filter((bend) => bend.r < own.h * 2.5 - 0.5).length;
    return { bits: [{ made }], mm3: volumeOf(made), profile: own, length, words: bends.length ? `${bends.length} ${bends.length === 1 ? 'bend' : 'bends'} of ${list(bends.map((bend) => bend.angle))} degrees, ${mm(Math.min(...bends.map((bend) => bend.r)))}mm radius` : '', checks: tight && form === 'path' ? ['A bend here is tighter than 2.5 times the bar. It may kink. Ask us first.'] : [] };
  }
  if (form === 'roll') {
    const shape = rolled(p.d, p.deg, p.t);
    const width = flatRoll(p.d, p.deg, p.t);
    return { bits: [{ loops: shape, at: [0, 0, 0], U: Z, V: Y, W: [p.long, 0, 0] }], mm3: across(shape) * p.long, thick: p.t, flat: { width, height: p.long, bends: [] }, words: `rolled to ${mm(p.d)}mm inside${p.deg >= 359.9 ? ', one seam' : `, ${mm(p.deg)} degrees`}`, checks: p.d < p.t * 10 ? ['Rolled very tight for its thickness. Ask us first.'] : [] };
  }
  if (form === 'flex') {
    const full = withCuts(p, m);
    const { made, width, height, loops: cut, slits, mm3, words } = flexed(full);
    return { bits: [{ made }], mm3, thick: p.t, words, checks: [], flex: flexing(full, madeFrom(m)), flat: { width, height, loops: cut, slits, bends: [], sides: endsOf(full) } };
  }
  if (form === 'fold') {
    const [lengths, ways] = [runs?.length ? runs : [50, 100, 50], turns ?? [90, 90]];
    const { loop, flat, folds, sides } = folded(lengths, ways, p.t);
    const small = lengths.some((run, i) => run < p.t * (isFold(ways[i]) || isFold(ways[i - 1]) ? 6 : 0) && !hems(ways[i]) && !hems(ways[i - 1]));
    return { bits: [{ loops: [loop], at: [0, 0, 0], U: X, V: Y, W: [0, 0, p.long] }], mm3: Math.abs(areaOf(loop)) * p.long, thick: p.t, words: '', checks: small ? ['A side next to a fold is under 6 times the thickness, too short for most benders to hold.'] : [],
      flat: { width: flat, height: p.long, bends: folds.map(({ at }) => [at, 0, at, p.long]), angles: folds.map(({ angle }) => angle), sides } };
  }
  if (form === 'tray') {
    const { solids, faces, loops: cut, bends, width, height, mm3, walls } = trayOf(p);
    const up = [walls.front, walls.back, walls.left, walls.right].filter((n) => n > 0);
    return { bits: solids, whole: true, mm3, thick: p.t, words: `${up.length} ${up.length === 1 ? 'side' : 'sides'} up${up.length ? ` ${list(up)}mm` : ''}${walls.lip ? `, ${mm(walls.lip)}mm lip turned in` : ''}`, checks: [], flat: { width, height, loops: cut, bends, angles: bends.map(() => 90), faces } };
  }
  if (form === 'blend') {
    const made = blend(p);
    // Stood up, so its length runs from the floor.
    const stood = { points: made.points.flatMap((_, i, all) => (i % 3 ? [] : [all[i], all[i + 2], -all[i + 1]])), faces: made.faces, rings: made.rings };
    const cone = coneFlat(p);
    const box = cone && boxOf([cone]);
    const end = (w: number, h: number, square: number) => (square ? `${mm(w)} x ${mm(h)}mm` : Math.abs(w - h) < 0.1 ? `${mm(w)}mm round` : `${mm(w)} x ${mm(h)}mm oval`);
    return { bits: [{ made: stood }], mm3: Math.abs(volumeOf(made)), thick: p.t || undefined, words: `${end(p.w, p.h, p.a)} to ${end(p.w2, p.h2, p.b)}, ${mm(p.long)}mm long`, checks: [], ...(cone && box ? { flat: { width: box.w, height: box.h, loops: [cone.map(([x, y]): [number, number] => [x - box.x, y - box.y])], bends: [] } } : {}) };
  }
  if (form === 'spin') {
    const shape = (loops?.[0] ?? [[0, 0], [1, 0], [0.7, 1], [0.3, 1]] as Loop).map(([x, y]): [number, number] => [x * p.w, y * p.h]);
    const bore = Math.min(p.bore ?? 0, p.w - 2);
    const made = spin(shape, p.deg, bore);
    return { bits: [{ made }], mm3: Math.abs(volumeOf(made)), words: `turned, ${mm(p.w)}mm across, ${mm(p.h)}mm tall${bore ? `, ${mm(bore)}mm bore` : ''}`, checks: [] };
  }
  // The next length sold that goes through what it holds and fills the nut.
  const lengths = [16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 90, 100, 110, 120, 130, 140, 150, 160, 180, 200, 220, 240, 260, 280, 300];
  const sold = lengths.find((n) => n >= p.long + p.d * 1.1) ?? Math.ceil((p.long + p.d * 1.1) / 20) * 20;
  const words = { bolt: `M${mm(p.d)} x ${sold}mm with nut`, hinge: `${mm(p.h)}mm butt hinge`, castor: `${mm(p.d)}mm wheel with plate`, foot: `${mm(p.d)}mm foot`, lock: `${mm(p.w)}mm padlock` }[form as 'bolt'];
  const all = bits(form, p).map((bit): Bit => ({ loops: bit.loops, at: [0, 0, bit.from], U: X, V: Y, W: [0, 0, bit.to - bit.from] }));
  return { bits: all, mm3: all.reduce((sum, bit) => sum + ('made' in bit ? 0 : across(bit.loops) * bit.W[2]), 0), words, checks: [] };
}
