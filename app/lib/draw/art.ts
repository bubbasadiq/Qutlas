// Turns a drawing into lines, shapes and words. The screen and the PDF draw the same list, so they always match.
import { cornersOf, type Drawing, type Flat, type Hole, type Solid, type Vec } from './models.ts';

export type Point = [number, number];
export type Art =
  | { k: 'poly'; pts: Point[]; fill?: string; stroke?: string; w?: number; open?: boolean; dash?: boolean }
  | { k: 'circle'; x: number; y: number; r: number; fill?: string; stroke?: string; w?: number }
  | { k: 'text'; x: number; y: number; s: string; size: number; anchor?: 'start' | 'middle' | 'end'; turn?: boolean; bold?: boolean; fill?: string };
export type View = 'front' | 'side' | 'top';
export type Box = { x: number; y: number; w: number; h: number };

export const ink = { line: '#14152e', dim: '#2a2a72', quiet: '#4f5667' };
const tones = { steel: ['#eef2f5', '#c3ccd5', '#93a0ad'], wood: ['#f0dcbc', '#dcbd90', '#bf9a68'] } as const;

type Block = { solid: Solid; min: Vec; max: Vec };
const blockOf = (solid: Solid): Block => {
  const corners = cornersOf(solid);
  return { solid, min: [0, 1, 2].map((i) => Math.min(...corners.map((c) => c[i]))) as Vec, max: [0, 1, 2].map((i) => Math.max(...corners.map((c) => c[i]))) as Vec };
};
const boundsOf = (blocks: Block[]) => ({ min: [0, 1, 2].map((i) => Math.min(...blocks.map((b) => b.min[i]))) as Vec, max: [0, 1, 2].map((i) => Math.max(...blocks.map((b) => b.max[i]))) as Vec });

// Where a hole's centre is in space, on the near or far face of its part.
const holeAt = ({ at, u, v, w }: Solid, hole: Hole, far: boolean): Vec => {
  const lu = Math.hypot(...u);
  const lv = Math.hypot(...v);
  return [0, 1, 2].map((i) => at[i] + (u[i] / lu) * hole.x + (v[i] / lv) * hole.y + (far ? w[i] : 0)) as Vec;
};
const facing = (w: Vec) => w.findIndex((n) => Math.abs(n) > 0.001);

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

// The largest scale any set of views can share, in drawing units per millimetre.
export function viewSize(drawing: Drawing, view: View): Point {
  const [x, y, z] = drawing.span;
  return view === 'front' ? [x, y] : view === 'side' ? [z, y] : [x, z];
}

// One flat view, to scale, with its overall sizes and, from the front, the height of each level.
export function viewArt(drawing: Drawing, view: View, box: Box, size: number, fixed?: number): Art[] {
  const blocks = drawing.solids.map(blockOf);
  const { min, max } = boundsOf(blocks);
  const [realW, realH] = viewSize(drawing, view);
  const levels = view === 'front' ? levelsOf(blocks, min[1], realH) : [];
  const left = size * 2.2;
  const top = size * 2.4;
  const right = levels.length ? size * 3.4 : size * 0.5;
  const scale = fixed ?? Math.min((box.w - left - right) / realW, (box.h - top - size * 0.5) / realH);
  // On a sheet the views share a scale and line up. On screen each one is centred.
  const x0 = box.x + left + (fixed ? 0 : (box.w - left - right - realW * scale) / 2);
  const y0 = box.y + top + (fixed ? 0 : (box.h - top - size * 0.5 - realH * scale) / 2);
  const h = view === 'side' ? 2 : 0;
  const v = view === 'top' ? 2 : 1;
  const depth = view === 'front' ? 2 : view === 'side' ? 0 : 1;
  const X = (p: Vec) => x0 + (p[h] - min[h]) * scale;
  // From above, the front of the part is at the bottom of the drawing.
  const Y = (p: Vec) => y0 + (max[v] - p[v]) * scale;
  const flip = view === 'top';
  const nearLow = view === 'front';
  const sorted = [...blocks].sort((a, b) => (nearLow ? b.min[depth] - a.min[depth] : a.max[depth] - b.max[depth]));
  const art: Art[] = [];
  const thin = size * 0.06;
  for (const { solid, min: lo, max: hi } of sorted) {
    const tone = tones[solid.material];
    const place = (p: Vec): Point => [X(p), flip ? y0 + (max[2] - p[2]) * scale : Y(p)];
    const [ax, ay] = place(lo);
    const [bx, by] = place(hi);
    art.push({ k: 'poly', pts: [[ax, ay], [bx, ay], [bx, by], [ax, by]], fill: tone[0], stroke: ink.line, w: thin });
    if (solid.holes && facing(solid.w) === depth) for (const hole of solid.holes) {
      const [x, y] = place(holeAt(solid, hole, false));
      art.push({ k: 'circle', x, y, r: (hole.d / 2) * scale, fill: '#ffffff', stroke: ink.line, w: thin });
    }
  }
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
function levelsOf(blocks: Block[], floor: number, height: number) {
  const tops = blocks.filter(({ solid }) => /shelf$|rail$|bottom/i.test(solid.label)).map((block) => block.max[1] - floor);
  const kept: number[] = [];
  for (const level of [...new Set(tops.map((n) => Math.round(n * 10) / 10))].sort((a, b) => a - b)) if (level < height * 0.94 && level > height * 0.02 && (!kept.length || level - kept[kept.length - 1] > height * 0.06)) kept.push(level);
  return kept;
}

// The part seen from the front right and above. Parts are painted back to front.
export function pictureArt(drawing: Drawing, box: Box, line = 0.25): Art[] {
  const blocks = drawing.solids.map(blockOf);
  const C = Math.cos(Math.PI / 6);
  const flat = ([x, y, z]: Vec): Point => [(x + z) * C, (x - z) * 0.5 - y];
  const all = blocks.flatMap(({ solid }) => cornersOf(solid).map(flat));
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  const scale = Math.min(box.w / w, box.h / h);
  const ox = box.x + (box.w - w * scale) / 2 - Math.min(...xs) * scale;
  const oy = box.y + (box.h - h * scale) / 2 - Math.min(...ys) * scale;
  const P = (p: Vec): Point => { const [x, y] = flat(p); return [ox + x * scale, oy + y * scale]; };
  const art: Art[] = [];
  for (const { solid, min: a, max: b } of inOrder(blocks)) {
    const [light, mid, dark] = tones[solid.material];
    const faces: [Vec[], string, number][] = [
      [[[a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], b[1], a[2]], [a[0], b[1], a[2]]], mid, 2],
      [[[b[0], a[1], a[2]], [b[0], a[1], b[2]], [b[0], b[1], b[2]], [b[0], b[1], a[2]]], dark, 0],
      [[[a[0], b[1], a[2]], [b[0], b[1], a[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]], light, 1],
    ];
    for (const [corners, fill, axis] of faces) {
      art.push({ k: 'poly', pts: corners.map(P), fill, stroke: ink.line, w: line });
      if (solid.holes && facing(solid.w) === axis) for (const hole of solid.holes) {
        const near = axis === 2 ? solid.w[2] < 0 : solid.w[axis] > 0;
        const centre = holeAt(solid, hole, near);
        const [p, q] = [0, 1, 2].filter((i) => i !== axis);
        const ring = Array.from({ length: 24 }, (_, i) => { const at = [...centre] as Vec; at[p] += (hole.d / 2) * Math.cos((i * Math.PI) / 12); at[q] += (hole.d / 2) * Math.sin((i * Math.PI) / 12); return P(at); });
        art.push({ k: 'poly', pts: ring, fill: '#4f5667', stroke: ink.line, w: line });
      }
    }
  }
  return art;
}

function inOrder(blocks: Block[]) {
  const e = 0.01;
  const covers = (a: Block, b: Block) => a.min[0] + a.min[2] < b.max[0] + b.max[2] - e && b.min[0] + b.min[2] < a.max[0] + a.max[2] - e
    && a.min[1] - a.max[0] < b.max[1] - b.min[0] - e && b.min[1] - b.max[0] < a.max[1] - a.min[0] - e
    && a.min[1] + a.min[2] < b.max[1] + b.max[2] - e && b.min[1] + b.min[2] < a.max[1] + a.max[2] - e;
  const behind = (a: Block, b: Block) => a.max[0] <= b.min[0] + e || a.max[1] <= b.min[1] + e || a.min[2] >= b.max[2] - e;
  const after = blocks.map(() => [] as number[]);
  const waits = blocks.map(() => 0);
  for (let i = 0; i < blocks.length; i += 1) for (let j = i + 1; j < blocks.length; j += 1) {
    if (!covers(blocks[i], blocks[j])) continue;
    if (behind(blocks[i], blocks[j])) { after[i].push(j); waits[j] += 1; } else if (behind(blocks[j], blocks[i])) { after[j].push(i); waits[i] += 1; }
  }
  const left = new Set(blocks.keys());
  const out: Block[] = [];
  while (left.size) {
    const next = [...left].find((i) => waits[i] <= 0) ?? [...left][0];
    left.delete(next);
    out.push(blocks[next]);
    for (const j of after[next]) waits[j] -= 1;
  }
  return out;
}

// A flat part the way it is cut, with where to bend it.
export function flatArt(flat: Flat, box: Box, size: number): Art[] {
  const left = size * 2.2;
  const top = size * 2.4;
  const scale = Math.min((box.w - left - size) / flat.width, (box.h - top - size) / flat.height);
  const x0 = box.x + left + (box.w - left - size - flat.width * scale) / 2;
  const y0 = box.y + top + (box.h - top - size - flat.height * scale) / 2;
  const P = (x: number, y: number): Point => [x0 + x * scale, y0 + (flat.height - y) * scale];
  return [
    { k: 'poly', pts: flat.outline.map(([x, y]) => P(x, y)), fill: '#f1f4f6', stroke: ink.line, w: size * 0.09 },
    ...flat.bends.map(([x1, y1, x2, y2]): Art => ({ k: 'poly', open: true, dash: true, pts: [P(x1, y1), P(x2, y2)], stroke: ink.dim, w: size * 0.09 })),
    ...flat.holes.map((hole): Art => { const [x, y] = P(hole.x, hole.y); return { k: 'circle', x, y, r: (hole.d / 2) * scale, fill: '#ffffff', stroke: ink.line, w: size * 0.09 }; }),
    ...across(x0, x0 + flat.width * scale, y0 - size * 0.9, say(flat.width), size),
    ...upright(x0 - size * 0.9, y0, y0 + flat.height * scale, say(flat.height), size),
  ];
}
