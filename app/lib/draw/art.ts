// Turns a drawing into lines, shapes and words. The screen and the PDF draw the same list, so they always match.
import { cornersOf, type Drawing, type Flat, type Solid, type Vec } from './models.ts';

export type Point = [number, number];
export type Art =
  | { k: 'poly'; pts: Point[]; fill?: string; stroke?: string; w?: number; open?: boolean; dash?: boolean }
  | { k: 'circle'; x: number; y: number; r: number; fill?: string; stroke?: string; w?: number }
  | { k: 'text'; x: number; y: number; s: string; size: number; anchor?: 'start' | 'middle' | 'end'; turn?: boolean; bold?: boolean; fill?: string };
export type View = 'front' | 'side' | 'top';
export type Box = { x: number; y: number; w: number; h: number };

export const ink = { line: '#14152e', dim: '#2a2a72', quiet: '#4f5667' };
const tones = { steel: ['#eef2f5', '#c3ccd5', '#93a0ad'], wood: ['#f0dcbc', '#dcbd90', '#bf9a68'], panel: ['#3b3f8f', '#2a2a72', '#1d1d57'] } as const;

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec): Vec => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
const mix = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// One flat side of a part. `real` marks the edges to draw: cuts made only to sort the sides out are never drawn.
type Side = { pts: Vec[]; real: boolean[]; normal: Vec; off: number; fill: string; hole?: boolean };
type Camera = { eye: Vec; right: Vec; up: Vec };
const cameras: Record<View | 'picture', Camera> = {
  front: { eye: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0] },
  side: { eye: [1, 0, 0], right: [0, 0, 1], up: [0, 1, 0] },
  top: { eye: [0, 1, 0], right: [1, 0, 0], up: [0, 0, 1] },
  picture: { eye: unit([1, 1, -1]), right: [Math.cos(Math.PI / 6), 0, Math.cos(Math.PI / 6)], up: [-0.5, 1, 0.5] },
};

// The sides of a part that can be seen from the camera.
function sidesOf(solid: Solid, { eye }: Camera, flatView: boolean): Side[] {
  const { at, u, v, w } = solid;
  const U = unit(u);
  const V = unit(v);
  const face: Point[] = solid.face ?? [[0, 0], [Math.hypot(...u), 0], [Math.hypot(...u), Math.hypot(...v)], [0, Math.hypot(...v)]];
  const place = ([x, y]: Point, far: boolean): Vec => [0, 1, 2].map((i) => at[i] + U[i] * x + V[i] * y + (far ? w[i] : 0)) as Vec;
  const near = face.map((point) => place(point, false));
  const far = face.map((point) => place(point, true));
  const middle = [0, 1, 2].map((i) => [...near, ...far].reduce((sum, p) => sum + p[i], 0) / (2 * near.length)) as Vec;
  const round = face.length > 8;
  const out: Side[] = [];
  const add = (pts: Vec[], real: boolean[], rings: Vec[][] = []) => {
    let normal = unit(cross([pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]], [pts[2][0] - pts[1][0], pts[2][1] - pts[1][1], pts[2][2] - pts[1][2]]));
    if (dot(normal, [pts[0][0] - middle[0], pts[0][1] - middle[1], pts[0][2] - middle[2]]) < 0) normal = [-normal[0], -normal[1], -normal[2]];
    if (dot(normal, eye) < 0.001) return;
    const [light, mid, dark] = tones[solid.material];
    const fill = flatView ? (solid.material === 'panel' ? mid : light) : normal[1] > 0.6 ? light : normal[0] > -normal[2] ? dark : mid;
    out.push({ pts, real, normal, off: dot(normal, pts[0]), fill });
    for (const ring of rings) out.push({ pts: ring, real: ring.map(() => true), normal, off: dot(normal, pts[0]), fill: flatView ? '#ffffff' : '#4f5667', hole: true });
  };
  const rings = (isFar: boolean) => (solid.holes ?? []).map((hole) => Array.from({ length: 24 }, (_, i) => place([hole.x + (hole.d / 2) * Math.cos((i * Math.PI) / 12), hole.y + (hole.d / 2) * Math.sin((i * Math.PI) / 12)], isFar)));
  const caps = face.map((_, i) => !solid.seam || i % 2 === 1);
  add(near, caps, rings(false));
  add(far, caps, rings(true));
  face.forEach((_, i) => {
    const j = (i + 1) % face.length;
    if (solid.seam && i % 2 === 0) return; // between two slices of the same bend
    const long = !round && !solid.seam;
    add([near[i], near[j], far[j], far[i]], [true, long, true, long]);
  });
  return out;
}

// Puts the sides in painting order, cutting any that pass through each other (a binary space partition).
function inOrder(sides: Side[]): Side[] {
  const done: Side[] = [];
  // Work through a list instead of calling itself, so long railings cannot run out of stack.
  const work: (Side[] | Side)[] = [sides];
  while (work.length) {
    const next = work.pop()!;
    if (!Array.isArray(next)) { done.push(next); continue; }
    if (!next.length) continue;
    const root = pickRoot(next);
    const front: Side[] = [];
    const back: Side[] = [];
    const level: Side[] = [];
    for (const side of next) {
      const [f, b, l] = split(side, root);
      if (l) level.push(l);
      if (f) front.push(f);
      if (b) back.push(b);
    }
    // Every side here looks at the camera, so what is behind is painted first.
    work.push(front, ...level.reverse(), back);
  }
  return done;
}

const reach = 0.05; // mm
function split(side: Side, root: Side): [Side | null, Side | null, Side | null] {
  if (side === root) return [null, null, side];
  const d = side.pts.map((p) => dot(root.normal, p) - root.off);
  const ahead = d.some((n) => n > reach);
  const behind = d.some((n) => n < -reach);
  if (!ahead && !behind) return [null, null, side];
  if (!behind) return [side, null, null];
  if (!ahead) return [null, side, null];
  const parts = [1, -1].map((way) => {
    const pts: Vec[] = [];
    const real: boolean[] = [];
    side.pts.forEach((p, i) => {
      const j = (i + 1) % side.pts.length;
      const a = d[i] * way;
      const b = d[j] * way;
      if (a >= 0) { pts.push(p); real.push(b >= 0 ? side.real[i] : side.real[i]); }
      if ((a > 0 && b < 0) || (a < 0 && b > 0)) { pts.push(mix(p, side.pts[j], a / (a - b))); real.push(a > 0 ? false : side.real[i]); }
    });
    return pts.length > 2 ? { ...side, pts, real } : null;
  });
  return [parts[0], parts[1], null];
}

function pickRoot(sides: Side[]) {
  if (sides.length < 4) return sides[0];
  let best = sides[0];
  let least = Infinity;
  for (let n = 0; n < 6; n += 1) {
    const side = sides[Math.floor(((n + 0.5) * sides.length) / 6)];
    let front = 0;
    let back = 0;
    let cut = 0;
    for (const other of sides) {
      let lo = Infinity;
      let hi = -Infinity;
      for (const p of other.pts) { const d = dot(side.normal, p) - side.off; lo = Math.min(lo, d); hi = Math.max(hi, d); }
      if (hi > reach && lo < -reach) cut += 1; else if (hi > reach) front += 1; else if (lo < -reach) back += 1;
    }
    const cost = cut * 8 + Math.abs(front - back);
    if (cost < least) { least = cost; best = side; }
  }
  return best;
}

function paint(drawing: Drawing, view: View | 'picture', place: (p: Vec) => Point, line: number): Art[] {
  const camera = cameras[view];
  const art: Art[] = [];
  for (const side of inOrder(drawing.solids.flatMap((solid) => sidesOf(solid, camera, view !== 'picture')))) {
    const pts = side.pts.map(place);
    if (side.real.every(Boolean)) { art.push({ k: 'poly', pts, fill: side.fill, stroke: ink.line, w: line }); continue; }
    art.push({ k: 'poly', pts, fill: side.fill, stroke: side.fill, w: line * 0.6 });
    side.real.forEach((real, i) => { if (real) art.push({ k: 'poly', open: true, pts: [pts[i], pts[(i + 1) % pts.length]], stroke: ink.line, w: line }); });
  }
  return art;
}

const flatten = ({ right, up }: Camera) => (p: Vec): Point => [dot(right, p), -dot(up, p)];
const boundsOf = (drawing: Drawing) => { const all = drawing.solids.flatMap(cornersOf); return { min: [0, 1, 2].map((i) => Math.min(...all.map((c) => c[i]))) as Vec, max: [0, 1, 2].map((i) => Math.max(...all.map((c) => c[i]))) as Vec }; };

export const say = (value: number) => String(Math.round(value));

function across(x1: number, x2: number, y: number, label: string, size: number): Art[] {
  const tick = size * 0.45;
  return [
    { k: 'poly', open: true, pts: [[x1, y], [x2, y]], stroke: ink.dim, w: size * 0.07 },
    ...[x1, x2].map((x): Art => ({ k: 'poly', open: true, pts: [[x - tick, y + tick], [x + tick, y - tick]], stroke: ink.dim, w: size * 0.12 })),
    { k: 'text', x: (x1 + x2) / 2, y: y - size * 0.5, s: label, size, anchor: 'middle', fill: ink.dim },
  ];
}
function upright(x: number, y1: number, y2: number, label: string, size: number): Art[] {
  const tick = size * 0.45;
  return [
    { k: 'poly', open: true, pts: [[x, y1], [x, y2]], stroke: ink.dim, w: size * 0.07 },
    ...[y1, y2].map((y): Art => ({ k: 'poly', open: true, pts: [[x - tick, y + tick], [x + tick, y - tick]], stroke: ink.dim, w: size * 0.12 })),
    { k: 'text', x: x - size * 0.5, y: (y1 + y2) / 2, s: label, size, anchor: 'middle', turn: true, fill: ink.dim },
  ];
}

export function viewSize(drawing: Drawing, view: View): Point {
  const [x, y, z] = drawing.span;
  return view === 'front' ? [x, y] : view === 'side' ? [z, y] : [x, z];
}

// One flat view, to scale, with its overall sizes and, from the front, the height of each level.
export function viewArt(drawing: Drawing, view: View, box: Box, size: number, fixed?: number): Art[] {
  const { min, max } = boundsOf(drawing);
  const [realW, realH] = viewSize(drawing, view);
  const levels = view === 'front' ? levelsOf(drawing, min[1], realH) : [];
  const left = size * 2.2;
  const top = size * 2.4;
  const right = levels.length ? size * 3.4 : size * 0.5;
  const scale = fixed ?? Math.min((box.w - left - right) / realW, (box.h - top - size * 0.5) / realH);
  // On a sheet the views share a scale and line up. On screen each one is centred.
  const x0 = box.x + left + (fixed ? 0 : (box.w - left - right - realW * scale) / 2);
  const y0 = box.y + top + (fixed ? 0 : (box.h - top - size * 0.5 - realH * scale) / 2);
  const flat = flatten(cameras[view]);
  const [ox] = flat(min);
  const [, oy] = flat(max);
  const art = paint(drawing, view, (p) => { const [x, y] = flat(p); return [x0 + (x - ox) * scale, y0 + (y - oy) * scale]; }, size * 0.06);
  art.push(...across(x0, x0 + realW * scale, y0 - size * 0.9, say(realW), size));
  art.push(...upright(x0 - size * 0.9, y0, y0 + realH * scale, say(realH), size));
  for (const level of levels) {
    const y = y0 + (realH - level) * scale;
    const x = x0 + realW * scale;
    art.push({ k: 'poly', open: true, pts: [[x + size * 0.3, y], [x + size * 1.1, y]], stroke: ink.dim, w: size * 0.07 });
    art.push({ k: 'text', x: x + size * 1.3, y: y + size * 0.3, s: say(level), size: size * 0.85, fill: ink.dim });
  }
  return art;
}

// Heights from the floor to the top of each rail or shelf, leaving out any too close together to read.
function levelsOf(drawing: Drawing, floor: number, height: number) {
  const tops = drawing.solids.filter((solid) => /shelf$|rail$|bottom/i.test(solid.label)).map((solid) => Math.max(...cornersOf(solid).map((c) => c[1])) - floor);
  const kept: number[] = [];
  for (const level of [...new Set(tops.map((n) => Math.round(n * 10) / 10))].sort((a, b) => a - b)) if (level < height * 0.94 && level > height * 0.02 && (!kept.length || level - kept[kept.length - 1] > height * 0.06)) kept.push(level);
  return kept;
}

// The part seen from the front right and above.
export function pictureArt(drawing: Drawing, box: Box, line = 0.25): Art[] {
  const flat = flatten(cameras.picture);
  const all = drawing.solids.flatMap((solid) => cornersOf(solid).map(flat));
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  const scale = Math.min(box.w / w, box.h / h);
  const ox = box.x + (box.w - w * scale) / 2 - Math.min(...xs) * scale;
  const oy = box.y + (box.h - h * scale) / 2 - Math.min(...ys) * scale;
  return paint(drawing, 'picture', (p) => { const [x, y] = flat(p); return [ox + x * scale, oy + y * scale]; }, line);
}

// Where a flat part lands in its box, so the hole editor can turn a tap back into millimetres.
export function flatPlace(flat: Flat, box: Box, size: number) {
  const left = size * 2.2;
  const top = size * 2.4;
  const scale = Math.min((box.w - left - size) / flat.width, (box.h - top - size) / flat.height);
  return { scale, x0: box.x + left + (box.w - left - size - flat.width * scale) / 2, y0: box.y + top + (box.h - top - size - flat.height * scale) / 2 };
}

// A flat part the way it is cut, with where to bend it.
export function flatArt(flat: Flat, box: Box, size: number): Art[] {
  const { scale, x0, y0 } = flatPlace(flat, box, size);
  const P = (x: number, y: number): Point => [x0 + x * scale, y0 + (flat.height - y) * scale];
  return [
    { k: 'poly', pts: flat.outline.map(([x, y]) => P(x, y)), fill: '#f1f4f6', stroke: ink.line, w: size * 0.09 },
    ...flat.bends.map(([x1, y1, x2, y2]): Art => ({ k: 'poly', open: true, dash: true, pts: [P(x1, y1), P(x2, y2)], stroke: ink.dim, w: size * 0.09 })),
    ...flat.holes.map((hole): Art => { const [x, y] = P(hole.x, hole.y); return { k: 'circle', x, y, r: (hole.d / 2) * scale, fill: '#ffffff', stroke: ink.line, w: size * 0.09 }; }),
    ...across(x0, x0 + flat.width * scale, y0 - size * 0.9, say(flat.width), size),
    ...upright(x0 - size * 0.9, y0, y0 + flat.height * scale, say(flat.height), size),
  ];
}
