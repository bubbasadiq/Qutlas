// A solid block or round bar of metal, wood or stone, with holes, pockets and raised parts worked into any of its sides.
// Each keeps its place from the middle of the side it is on, in millimetres, and the block carries them wherever it goes.
import type { FormItem } from './job.ts';
import type { Params } from './forms.ts';
import { outlineOf } from './job.ts';
import { areaOf, turned, type Loop } from './shapes.ts';
import type { Vec } from './vec.ts';

export const sideList = ['top', 'front', 'right', 'left', 'back', 'bottom'] as const;
export type Side6 = (typeof sideList)[number];
export type Fit6 = 'tapped' | 'countersunk' | 'bored';
export type Bit = { id: string; on: Side6; kind: 'hole' | 'pocket' | 'boss'; shape: 'round' | 'square' | 'slot'; x: number; y: number; w: number; h: number; d: number; r?: number; turn?: number; fit?: Fit6 }; // d: how deep, or how far out. 0 is right through. r: round corners
export const sideNames: Record<Side6, string> = { top: 'Top', front: 'Front', right: 'Right side', left: 'Left side', back: 'Back', bottom: 'Underneath' };
export const bitNames: Record<Bit['kind'], string> = { hole: 'Hole', pocket: 'Pocket', boss: 'Raised part' };
export const nameOfBit = (bit: Bit) => (bit.kind === 'pocket' && bit.shape === 'slot' ? 'Slot' : bitNames[bit.kind]);

type Push6 = { loops: Loop[]; at: Vec; U: Vec; V: Vec; W: Vec };
const r1 = (n: number) => Math.round(n * 10) / 10;
const mm = (n: number) => String(r1(n));
const across: Record<Side6, [0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2, 1 | -1]> = { front: [0, 1, 2, 1], back: [0, 1, 2, -1], left: [2, 1, 0, 1], right: [2, 1, 0, -1], bottom: [0, 2, 1, 1], top: [0, 2, 1, -1] }; // its two directions, the way in, and whether in is up the scale
export const boxOfBlock = (p: Params): Vec => [p.w, p.h, p.round ? p.w : p.deep];
// How wide and tall a side is, and how far it is through to the other.
export const sideSize = (p: Params, on: Side6) => { const box = boxOfBlock(p); const [a, b, c] = across[on]; return { w: box[a], h: box[b], deep: box[c] }; };
const unit = (k: number, n: number): Vec => [k === 0 ? n : 0, k === 1 ? n : 0, k === 2 ? n : 0];
// A place on a side, `into` the block by so much, in the block's own space from its lowest corner.
export function spotOnSide(p: Params, on: Side6, x: number, y: number, into = 0): Vec {
  const box = boxOfBlock(p);
  const [a, b, c, way] = across[on];
  const out: Vec = [0, 0, 0];
  out[a] = box[a] / 2 + x;
  out[b] = box[b] / 2 + y;
  out[c] = way > 0 ? into : box[c] - into;
  return out;
}
export const waysOfSide = (on: Side6): { U: Vec; V: Vec; out: Vec } => { const [a, b, c, way] = across[on]; return { U: unit(a, 1), V: unit(b, 1), out: unit(c, -way) }; };

const ring = (d: number): Loop => { const n = Math.min(96, Math.max(32, Math.ceil(d) + 24)); return Array.from({ length: n }, (_, i) => [(d / 2) * Math.cos((i * 2 * Math.PI) / n), (d / 2) * Math.sin((i * 2 * Math.PI) / n)]); };
// Its outline, about its own middle.
export function outlineOfBit({ shape, w, h, r = 0, turn = 0 }: Pick<Bit, 'shape' | 'w' | 'h' | 'r' | 'turn'>): Loop {
  if (shape === 'round') return ring(w);
  const round = Math.min(shape === 'slot' ? Math.min(w, h) / 2 - 0.001 : r, w / 2 - 0.001, h / 2 - 0.001);
  return outlineOf(w, h, { corner: Math.max(0, round) }).map(([x, y]) => turned([x - w / 2, y - h / 2], turn));
}
const wideOf = (bit: Bit) => (bit.shape === 'round' ? bit.w : Math.max(bit.w, bit.h));

export function blockParts(p: Params, bits: Bit[] = []): { base: Push6; more: Push6[]; less: Push6[]; mm3: number; words: string } {
  const base: Push6 = p.round
    ? { loops: [ring(p.w).map(([x, y]): [number, number] => [x + p.w / 2, y + p.w / 2])], at: [0, 0, 0], U: [1, 0, 0], V: [0, 0, 1], W: [0, p.h, 0] }
    : { loops: [outlineOf(p.w, p.deep, { corner: Math.min(p.r, p.w / 2 - 0.01, p.deep / 2 - 0.01) || 0 })], at: [0, 0, 0], U: [1, 0, 0], V: [0, 0, 1], W: [0, p.h, 0] };
  const highest = (on: Side6) => Math.max(0, ...bits.filter((one) => one.kind === 'boss' && one.on === on).map((one) => one.d));
  const pushed = (bit: Bit, loop: Loop, from: number, to: number): Push6 => { const { U, V, out } = waysOfSide(bit.on); const at = spotOnSide(p, bit.on, bit.x, bit.y, from); return { loops: [loop], at, U, V, W: out.map((n) => n * -(to - from)) as Vec }; };
  const less: Push6[] = [];
  const more: Push6[] = [];
  let mm3 = Math.abs(areaOf(base.loops[0])) * p.h;
  for (const bit of bits) {
    const { deep } = sideSize(p, bit.on);
    const loop = outlineOfBit(bit);
    const area = Math.abs(areaOf(loop));
    if (bit.kind === 'boss') { more.push(pushed(bit, loop, -bit.d, Math.min(1, deep / 4))); mm3 += area * bit.d; continue; }
    const over = highest(bit.on) + 1;
    const far = bit.d && bit.d < deep ? bit.d : deep + highest(({ top: 'bottom', bottom: 'top', left: 'right', right: 'left', front: 'back', back: 'front' } as const)[bit.on]) + 1;
    less.push(pushed(bit, loop, -over, far));
    mm3 -= area * Math.min(far, deep);
    if (bit.fit === 'bored') { less.push(pushed(bit, ring(boredOf(bit.w).w), -over, boredOf(bit.w).d)); mm3 -= (Math.PI / 4) * (boredOf(bit.w).w ** 2 - bit.w ** 2) * boredOf(bit.w).d; }
    if (bit.fit === 'countersunk') { const steps = 8; for (let i = 0; i < steps; i += 1) less.push(pushed(bit, ring(bit.w * (2 - i / steps)), i ? 0 : -over, ((i + 1) / steps) * (bit.w / 2))); }
  }
  return { base, more, less, mm3: Math.max(1, mm3), words: saysBlock(p, bits) };
}
// Room for the head of a cap screw: about 1.7 times the hole, and as deep as the screw is thick.
export const boredOf = (d: number) => ({ w: Math.round(d * 1.7), d: Math.round(d * 1.05) });

const fromEdge = (p: Params, bit: Bit) => { const { w, h } = sideSize(p, bit.on); return [r1(w / 2 + bit.x), r1(h / 2 + bit.y)]; };
const edgesOf: Record<Side6, [string, string]> = { front: ['the left', 'the bottom'], back: ['the left as seen from the front', 'the bottom'], left: ['the front', 'the bottom'], right: ['the front', 'the bottom'], top: ['the left', 'the front'], bottom: ['the left', 'the front'] };
export const edgeWords = edgesOf;
export function saysBit(p: Params, bit: Bit): string {
  const what = bit.kind === 'hole' ? `${mm(bit.w)}mm ${bit.fit ? `${bit.fit} ` : ''}hole` : `${bit.shape === 'round' ? `${mm(bit.w)}mm round` : `${mm(bit.w)} x ${mm(bit.h)}mm`} ${nameOfBit(bit).toLowerCase()}`;
  const [a, b] = fromEdge(p, bit);
  return `${what} ${bit.kind === 'boss' ? `${mm(bit.d)}mm high` : bit.d ? `${mm(bit.d)}mm deep` : 'right through'} ${bit.on === 'bottom' ? 'underneath' : `on the ${sideNames[bit.on].toLowerCase()}`}, ${mm(a)}mm from ${edgesOf[bit.on][0]} and ${mm(b)}mm from ${edgesOf[bit.on][1]}`;
}
const saysBlock = (p: Params, bits: Bit[]) => [p.round ? `${mm(p.w)}mm round bar, ${mm(p.h)}mm long` : `${mm(p.w)} x ${mm(p.deep)} x ${mm(p.h)}mm block`, ...(p.r ? [`edges rounded ${mm(p.r)}mm`] : []), ...bits.map((bit) => saysBit(p, bit))].join('; ');

// ---- changing it
const sizes = [3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 40, 50, 60, 80, 100];
const nearest = (n: number) => sizes.reduce((best, one) => (Math.abs(one - n) < Math.abs(best - n) ? one : best));
export const bitsOf = (item: FormItem): Bit[] => item.cuts ?? [];
const freshId = (bits: Bit[]) => { let n = bits.length + 1; while (bits.some((one) => one.id === `c${n}`)) n += 1; return `c${n}`; };
// Close to a middle line it goes on it. Anywhere else it goes on a whole millimetre.
export const settledAt = (p: Params, on: Side6, x: number, y: number): [number, number] => { const { w, h } = sideSize(p, on); return [[x, w], [y, h]].map(([n, wide]) => (Math.abs(n) < wide * 0.04 ? 0 : Math.round(n + wide / 2) - wide / 2)) as [number, number]; };
export function newBit(item: FormItem, on: Side6, kind: 'hole' | 'pocket' | 'slot' | 'boss', at: [number, number] = [0, 0]): Bit {
  const { w, h, deep } = sideSize(item.p, on);
  const small = Math.min(w, h);
  const [x, y] = settledAt(item.p, on, ...at);
  const base = { id: freshId(bitsOf(item)), on, x, y };
  if (kind === 'hole') { const d = nearest(small / 5); return { ...base, kind, shape: 'round', w: d, h: d, d: 0 }; }
  if (kind === 'slot') { const wide = nearest(small / 6); const long = Math.max(wide * 2.5, Math.round(Math.max(w, h) / 3)); return { ...base, kind: 'pocket', shape: 'slot', w: w >= h ? long : wide, h: w >= h ? wide : long, d: Math.max(1, Math.round(deep / 3)) }; }
  if (kind === 'pocket') { const d = Math.max(1, Math.round(deep / 3)); return { ...base, kind, shape: 'square', w: Math.round(w * 0.5), h: Math.round(h * 0.5), d, r: cutterFor(d) }; }
  const d = Math.round(small * 0.4);
  return { ...base, kind: 'boss', shape: 'round', w: d, h: d, d: Math.max(2, Math.round(deep / 4)) };
}
// A cutter is round, and too thin a one snaps, so the deeper the pocket the rounder its corners.
export const cutterFor = (deep: number) => Math.max(3, Math.ceil(deep / 5));
export const withBit = (item: FormItem, bit: Bit): Bit[] => (bitsOf(item).some((one) => one.id === bit.id) ? bitsOf(item).map((one) => (one.id === bit.id ? bit : one)) : [...bitsOf(item), bit]);
// The same thing at the other three corners of its side.
export const fitsCorners = (item: FormItem, bit: Bit) => { const { w, h } = sideSize(item.p, bit.on); return bit.w < w * 0.4 && bit.h < h * 0.4; };
export function atCorners(item: FormItem, id: string): Bit[] {
  const bit = bitsOf(item).find((one) => one.id === id);
  if (!bit) return bitsOf(item);
  const { w, h } = sideSize(item.p, bit.on);
  // One nearer the middle is sent out to the corner first.
  const out = (at: number, wide: number, side: number) => (Math.abs(at) < side * 0.2 ? Math.round(side / 2 - Math.max(wide * 1.25, side * 0.12)) : Math.abs(at));
  const [x, y] = [out(bit.x, bit.w, w), out(bit.y, bit.h, h)];
  let list = bitsOf(item).map((one) => (one.id === id ? { ...bit, x: -x, y: -y } : one));
  for (const [sx, sy] of [[1, -1], [1, 1], [-1, 1]]) if ((sx > 0 ? x : -x) !== -x || (sy > 0 ? y : -y) !== -y) list = [...list, { ...bit, id: freshId(list), x: sx * x, y: sy * y }];
  return list;
}
// Made bigger or smaller, what is near an edge stays that far from it, and what is in the middle stays there.
export function resized(item: FormItem, to: Params): { p: Params; cuts?: Bit[] } {
  const p = { ...item.p, ...to };
  if (p.round) p.deep = p.w;
  const cuts = bitsOf(item).map((bit) => {
    const [was, now] = [sideSize(item.p, bit.on), sideSize(p, bit.on)];
    const keep = (n: number, a: number, b: number) => (Math.abs(n) < a * 0.05 ? n : r1(n + (Math.sign(n) * (b - a)) / 2));
    return { ...bit, x: keep(bit.x, was.w, now.w), y: keep(bit.y, was.h, now.h) };
  });
  return { p, ...(cuts.length ? { cuts } : {}) };
}
// Which side of it was touched, and where on that side, from a place on its skin in its own space.
export function sideAt(item: FormItem, [x, y, z]: Vec, out: Vec): { on: Side6; at: [number, number] } | null {
  const box = boxOfBlock(item.p);
  const axis = [0, 1, 2].reduce((best, k) => (Math.abs(out[k]) > Math.abs(out[best]) ? k : best), 0);
  const on = sideList.find((one) => across[one][2] === axis && across[one][3] === (out[axis] > 0 ? -1 : 1));
  if (!on) return null;
  const [a, b] = across[on];
  const p = [x, y, z];
  return { on, at: [p[a] - box[a] / 2, p[b] - box[b] / 2] };
}
// Which hole, pocket or raised part a place on the skin belongs to: its wall, its floor, or the opening it makes.
export function bitAt(item: FormItem, spot: Vec): Bit | null {
  const box = boxOfBlock(item.p);
  let best: { bit: Bit; far: number } | null = null;
  for (const bit of bitsOf(item)) {
    const [a, b, c, way] = across[bit.on];
    const into = way > 0 ? spot[c] : box[c] - spot[c];
    const deep = bit.d || box[c];
    if (bit.kind === 'boss' ? into > 0.2 : into < 0.05 || into > deep + 0.3) continue;
    const [x, y] = turned([spot[a] - box[a] / 2 - bit.x, spot[b] - box[b] / 2 - bit.y], -(bit.turn ?? 0));
    const wide = bit.fit === 'bored' && into <= boredOf(bit.w).d + 0.3 ? boredOf(bit.w).w : bit.fit === 'countersunk' ? bit.w * 2 : bit.w;
    const far = bit.shape === 'round' ? Math.hypot(x, y) - wide / 2 : Math.max(Math.abs(x) - bit.w / 2, Math.abs(y) - bit.h / 2);
    if (far < 0.6 && (!best || wideOf(bit) < wideOf(best.bit))) best = { bit, far };
  }
  return best?.bit ?? null;
}

// ---- whether a workshop can make it
export type Trouble = { key: string; words: string; fix?: { words: string; bit: Partial<Bit> } };
export function troubles(item: FormItem, metal: boolean): Trouble[] {
  const { p } = item;
  const out: Trouble[] = [];
  const bits = bitsOf(item);
  for (const bit of bits) {
    const { w, h, deep } = sideSize(p, bit.on);
    const name = nameOfBit(bit);
    const where = bit.on === 'bottom' ? 'underneath' : `on the ${sideNames[bit.on].toLowerCase()}`;
    const goes = bit.d && bit.d < deep ? bit.d : deep;
    const add = (key: string, words: string, fix?: Trouble['fix']) => out.push({ key: `${key}:${bit.id}`, words, ...(fix ? { fix } : {}) });
    const [bw, bh] = Math.abs(Math.sin(((bit.turn ?? 0) * Math.PI) / 180)) > 0.7 ? [bit.h, bit.w] : [bit.w, bit.h];
    const sides = [w / 2 - Math.abs(bit.x) - bw / 2, h / 2 - Math.abs(bit.y) - bh / 2];
    if (Math.abs(bit.x) - bw / 2 >= w / 2 || Math.abs(bit.y) - bh / 2 >= h / 2) { add('miss', `${name} ${where} misses the block.`, { words: 'Bring it back', bit: { x: 0, y: 0 } }); continue; }
    if (bit.kind === 'boss') continue;
    const thin = Math.max(2, Math.min(bw, bh) * 0.2);
    if (bit.kind === 'hole' && sides.some((n) => n < thin && n > -bw)) add('edge', `${name} ${where} is ${mm(Math.max(0, Math.min(...sides)))}mm from the edge. Leave ${mm(thin)}mm.`, { words: 'Move it in', bit: { x: Math.sign(bit.x) * Math.min(Math.abs(bit.x), Math.max(0, w / 2 - bw / 2 - thin)), y: Math.sign(bit.y) * Math.min(Math.abs(bit.y), Math.max(0, h / 2 - bh / 2 - thin)) } });
    if (bit.kind === 'hole' && goes > bit.w * 10) { const to = sizes.find((n) => goes <= n * 10); add('long', `${name} ${where} is ${mm(goes / bit.w)} times as deep as it is wide. A drill wanders past 10.`, to && to < Math.min(w, h) * 0.8 ? { words: `Make it ${to}mm`, bit: { w: to, h: to } } : undefined); }
    if (bit.kind === 'pocket' && bit.shape === 'square') { const need = Math.min(cutterFor(goes), bw / 2, bh / 2); if ((bit.r ?? 0) < need - 0.01) add('corner', `${name} ${where}: a cutter is round, so the inside corners need ${mm(need)}mm.`, { words: 'Round them', bit: { r: need } }); }
    if (bit.kind === 'pocket' && bit.shape !== 'square' && goes > Math.min(bit.w, bit.shape === 'round' ? bit.w : bit.h) * 5) add('reach', `${name} ${where} is too deep for how narrow it is. No cutter reaches that far.`, { words: 'Make it shallower', bit: { d: Math.floor(Math.min(bit.w, bit.shape === 'round' ? bit.w : bit.h) * 5) } });
    const floor = metal ? 2 : 5;
    if (bit.d && bit.d < deep && deep - bit.d < floor) add('floor', `${name} ${where} leaves only ${mm(deep - bit.d)}mm at the bottom.`, { words: `Leave ${floor}mm`, bit: { d: r1(deep - floor) } });
    for (const other of bits) {
      if (other.id <= bit.id || other.on !== bit.on || other.kind === 'boss') continue;
      const gap = bit.shape === 'round' && other.shape === 'round' ? Math.hypot(bit.x - other.x, bit.y - other.y) - (bit.w + other.w) / 2 : Math.max(Math.abs(bit.x - other.x) - (bw + other.w) / 2, Math.abs(bit.y - other.y) - (bh + other.h) / 2);
      if (gap > 0.01 && gap < (metal ? 1.5 : 4)) add(`wall${other.id}`, `Only ${mm(gap)}mm is left between two cuts ${where}.`);
    }
  }
  return out;
}
