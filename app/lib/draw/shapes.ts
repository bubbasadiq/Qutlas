// Shapes that can be added to a drawing or cut out of it. Every one is drawn to the width and height asked for, in mm, from its bottom left corner.
import type { MultiPolygon } from 'polygon-clipping';
import { combine } from './combine.ts';

export type Loop = [number, number][];
export const shapeList = ['circle', 'square', 'diamond', 'triangle', 'hexagon', 'star', 'heart', 'cross', 'arch', 'moon', 'leaf', 'flower', 'scroll', 'curl', 'wave', 'spear', 'slot'] as const;
export type ShapeName = (typeof shapeList)[number] | 'own';
export const lines: ShapeName[] = ['scroll', 'curl', 'wave']; // drawn as a strip, so they always have a width

export const areaOf = (loop: Loop) => loop.reduce((sum, [x, y], i) => { const [a, b] = loop[(i + 1) % loop.length]; return sum + x * b - a * y; }, 0) / 2;
export const inLoop = ([x, y]: [number, number], loop: Loop) => loop.reduce((hit, [ax, ay], i) => { const [bx, by] = loop[(i + 1) % loop.length]; return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !hit : hit; }, false);
// The shadow of some points, as an outline.
export function hullOf(points: Loop): Loop {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Loop) => { const out: Loop = []; for (const p of list) { while (out.length > 1 && (out[out.length - 1][0] - out[out.length - 2][0]) * (p[1] - out[out.length - 2][1]) - (out[out.length - 1][1] - out[out.length - 2][1]) * (p[0] - out[out.length - 2][0]) <= 1e-9) out.pop(); out.push(p); } return out.slice(0, -1); };
  return [...half(sorted), ...half(sorted.reverse())];
}
export const lengthOf = (loop: Loop) => loop.reduce((sum, [x, y], i) => { const [a, b] = loop[(i + 1) % loop.length]; return sum + Math.hypot(a - x, b - y); }, 0);
export const boxOf = (loops: Loop[]) => { const all = loops.flat(); const xs = all.map((p) => p[0]); const ys = all.map((p) => p[1]); return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; };
export const turned = ([x, y]: [number, number], degrees: number): [number, number] => { if (!degrees) return [x, y]; const a = (degrees * Math.PI) / 180; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; };

const around = (n: number, at: (angle: number, i: number) => [number, number]): Loop => Array.from({ length: n }, (_, i) => at((i * 2 * Math.PI) / n, i));
const polar = (n: number, radius: (i: number) => number, start = Math.PI / 2): Loop => around(n, (angle, i) => [Math.cos(angle + start) * radius(i), Math.sin(angle + start) * radius(i)]);

// Closed shapes, any size: they are stretched to fit afterwards.
const closed: Record<string, () => Loop> = {
  circle: () => polar(72, () => 1, 0),
  square: () => [[0, 0], [1, 0], [1, 1], [0, 1]],
  diamond: () => [[0, -1], [1, 0], [0, 1], [-1, 0]],
  triangle: () => [[0, 0], [1, 0], [0.5, 1]],
  hexagon: () => polar(6, () => 1, 0),
  star: () => polar(10, (i) => (i % 2 ? 0.42 : 1)),
  heart: () => around(72, (a) => [16 * Math.sin(-a) ** 3, 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)]),
  cross: () => [[1, 0], [2, 0], [2, 1], [3, 1], [3, 2], [2, 2], [2, 3], [1, 3], [1, 2], [0, 2], [0, 1], [1, 1]],
  arch: () => [[0, 0], [2, 0], ...Array.from({ length: 25 }, (_, i): [number, number] => [1 + Math.cos((i * Math.PI) / 24), 1 + Math.sin((i * Math.PI) / 24)])],
  leaf: () => [...Array.from({ length: 20 }, (_, i): [number, number] => [0.36 * Math.sin((i * Math.PI) / 20) ** 0.9, i / 10 - 1]), ...Array.from({ length: 20 }, (_, i): [number, number] => [-0.36 * Math.sin((i * Math.PI) / 20) ** 0.9, 1 - i / 10])],
  flower: () => around(96, (a) => { const r = 0.72 + 0.28 * Math.cos(6 * a); return [Math.cos(a) * r, Math.sin(a) * r]; }),
  spear: () => [[-0.12, 0], [0.12, 0], [0.12, 0.35], [0.3, 0.5], [0, 1.3], [-0.3, 0.5], [-0.12, 0.35]],
};

// The middle line of a scroll or wave.
function middle(shape: ShapeName): Loop {
  if (shape === 'wave') return Array.from({ length: 73 }, (_, i) => [i / 12, Math.sin((i * Math.PI) / 18)]);
  // A line whose bend tightens towards its ends, the curve blacksmiths draw. Bending one way gives a C, both ways an S.
  const points: Loop = [];
  const n = 220;
  let x = 0;
  let y = 0;
  let angle = shape === 'scroll' ? 0 : Math.PI / 2;
  const steps = (way: 1 | -1) => {
    const out: Loop = [];
    [x, y] = [0, 0];
    angle = shape === 'scroll' ? 0 : Math.PI / 2;
    for (let i = 0; i < n / 2; i += 1) {
      const s = i / (n / 2);
      const bend = shape === 'scroll' ? 9.5 * s * way : (0.9 + 11 * s ** 3) * way * 1.05;
      angle += (bend * 2) / n * (shape === 'scroll' ? way : 1);
      x += (Math.cos(angle) * way * 2) / n;
      y += (Math.sin(angle) * way * 2) / n;
      out.push([x, y]);
    }
    return out;
  };
  points.push(...steps(-1).reverse(), [0, 0], ...steps(1));
  return points;
}

const fitTo = (loop: Loop, w: number, h: number, edge = 0): Loop => { const box = boxOf([loop]); return loop.map(([x, y]) => [edge + ((x - box.x) / box.w) * (w - 2 * edge), edge + ((y - box.y) / box.h) * (h - 2 * edge)]); };

// A strip of steel along a line of any shape.
export function stripOf(line: Loop, wide: number): Loop[] {
  const parts = line.slice(1).map((b, i): MultiPolygon => {
    const a = line[i];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, ny] = [(-(b[1] - a[1]) / long) * (wide / 2), ((b[0] - a[0]) / long) * (wide / 2)];
    const cap: Loop = Array.from({ length: 12 }, (_, k) => [b[0] + (wide / 2) * Math.cos((k * Math.PI) / 6), b[1] + (wide / 2) * Math.sin((k * Math.PI) / 6)]);
    const side: MultiPolygon = [[[[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]]]];
    return i < line.length - 2 ? combine('union', side, [[cap]]) : side;
  });
  return parts.length ? combine('union', parts[0], ...parts.slice(1)).flat().map((loop) => loop.slice(0, -1) as Loop) : [];
}

export type Outline = { shape: ShapeName; w: number; h: number; band?: number; corner?: number; flip?: boolean; loops?: Loop[] };

export function shapeOutline(outline: Outline): MultiPolygon {
  const plain = plainOutline(outline);
  return outline.flip ? plain.map((polygon) => polygon.map((loop) => loop.map(([x, y]): [number, number] => [outline.w - x, y]).reverse())) : plain;
}

// The same shape with thin bridges to its middles, so an O cut through a plate does not lose its centre.
export function stencil(shape: MultiPolygon): MultiPolygon {
  const bridges = shape.flatMap(([outer, ...middles]) => middles.map((middle): MultiPolygon => {
    const all = boxOf([outer]);
    const box = boxOf([middle]);
    const half = Math.max(2, Math.min(12, all.h * 0.03));
    const x = box.x + box.w / 2;
    return [[[[x - half, all.y - 1], [x + half, all.y - 1], [x + half, all.y + all.h + 1], [x - half, all.y + all.h + 1]]]];
  }));
  return bridges.length ? combine('difference', shape, ...bridges) : shape;
}

function plainOutline({ shape, w, h, band = 0, corner = 0, loops }: Outline): MultiPolygon {
  if (shape === 'own') return loops ? combine('xor', [], ...loops.map((loop): MultiPolygon => [[loop.map(([x, y]): [number, number] => [x * w, y * h])]])) : [];
  if (lines.includes(shape)) {
    const wide = Math.min(band || 12, w / 4, h / 4);
    const line = fitTo(middle(shape), w, h, wide / 2);
    const side = (way: number): Loop => line.map(([x, y], i) => { const [ax, ay] = line[Math.max(0, i - 1)]; const [bx, by] = line[Math.min(line.length - 1, i + 1)]; const n = Math.hypot(bx - ax, by - ay) || 1; return [x - (way * (by - ay) * wide) / 2 / n, y + (way * (bx - ax) * wide) / 2 / n]; });
    return combine('union', [[...side(-1), ...side(1).reverse()]]);
  }
  if (shape === 'slot') return [[rounded(w, h, Math.min(w, h) / 2 - 0.001)]];
  if (shape === 'moon') {
    const disc = fitTo(closed.circle(), w, h);
    const bite = disc.map(([x, y]): [number, number] => [x * 0.86 + w * 0.36, y * 0.86 + h * 0.07]);
    const whole = combine('difference', [disc], [bite]);
    const box = boxOf(whole.flat());
    return whole.map((polygon) => polygon.map((loop) => loop.map(([x, y]): [number, number] => [((x - box.x) / box.w) * w, ((y - box.y) / box.h) * h])));
  }
  let outer = fitTo(closed[shape](), w, h);
  const r = Math.min(corner, w / 2, h / 2);
  if (shape === 'square' && r) outer = rounded(w, h, r);
  if (!band || band * 2 >= Math.min(w, h) - 2) return [[outer]];
  // Only the outline: the same shape again, smaller, around its middle.
  if (shape === 'square') return [[outer, (r > band ? rounded(w - 2 * band, h - 2 * band, r - band) : ([[0, 0], [w - 2 * band, 0], [w - 2 * band, h - 2 * band], [0, h - 2 * band]] as Loop)).map(([x, y]): [number, number] => [x + band, y + band])]];
  const solid = Math.abs(areaOf(outer));
  const cx = outer.reduce((sum, [x, y], i) => { const [a, b] = outer[(i + 1) % outer.length]; return sum + (x + a) * (x * b - a * y); }, 0) / (6 * areaOf(outer));
  const cy = outer.reduce((sum, [x, y], i) => { const [a, b] = outer[(i + 1) % outer.length]; return sum + (y + b) * (x * b - a * y); }, 0) / (6 * areaOf(outer));
  const shrink = Math.max(0.1, 1 - (band * lengthOf(outer)) / (2 * solid));
  return combine('difference', [outer], [outer.map(([x, y]): [number, number] => [cx + (x - cx) * shrink, cy + (y - cy) * shrink])]);
}

function rounded(w: number, h: number, r: number): Loop {
  const arc = (cx: number, cy: number, from: number): Loop => Array.from({ length: 9 }, (_, i) => [cx + r * Math.cos(from + (i * Math.PI) / 16), cy + r * Math.sin(from + (i * Math.PI) / 16)]);
  return [...arc(w - r, r, -Math.PI / 2), ...arc(w - r, h - r, 0), ...arc(r, h - r, Math.PI / 2), ...arc(r, r, Math.PI)];
}
