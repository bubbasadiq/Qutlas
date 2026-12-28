// Moving something by hand in 3D: how far it goes for a move of the hand, and what it catches on along the way.
import type { Vec } from './vec.ts';

type P = [number, number];
export type Box = { lo: Vec; hi: Vec };

// Each way it may go, as it looks on screen in pixels for one millimetre, and how far the hand has gone. What comes back is how far to go along each, in millimetres.
// A way that points at your eye has next to no length on screen, so following the hand exactly would throw the piece across the room. Below `least` it goes slower instead.
export function along(ways: P[], by: P, least: number): number[] {
  if (ways.length === 1) { const [[x, y]] = ways; return [(x * by[0] + y * by[1]) / Math.max(x * x + y * y, least * least, 1e-12)]; }
  const [a, b] = ways;
  const [aa, ab, bb] = [a[0] * a[0] + a[1] * a[1], a[0] * b[0] + a[1] * b[1], b[0] * b[0] + b[1] * b[1]];
  const more = Math.max(0, least * least - thinnest(aa, ab, bb));
  const [p, q] = [a[0] * by[0] + a[1] * by[1], b[0] * by[0] + b[1] * by[1]];
  const over = (aa + more) * (bb + more) - ab * ab || 1e-12;
  return [((bb + more) * p - ab * q) / over, ((aa + more) * q - ab * p) / over];
}
const thinnest = (aa: number, ab: number, bb: number) => (aa + bb) / 2 - Math.hypot((aa - bb) / 2, ab);
export const clear = (ways: P[], least: number) => { const dots = (a: P, b: P) => a[0] * b[0] + a[1] * b[1]; return (ways.length === 1 ? dots(ways[0], ways[0]) : thinnest(dots(ways[0], ways[0]), dots(ways[0], ways[1]), dots(ways[1], ways[1]))) >= least * least; };

// A round step that is about two pixels, so it always feels smooth and always lands on a round number.
export const stepFor = (perMm: number) => [1, 5, 10, 25, 50].find((n) => n * perMm >= 2) ?? 100;

// Lined up with another piece along one direction: edge to edge, or middle to middle. Otherwise a round step.
export function caught(box: Box, axis: 0 | 1 | 2, by: number, others: Box[], reach: number, step: number): { by: number; to?: number; on?: Box } {
  const [lo, hi] = [box.lo[axis] + by, box.hi[axis] + by];
  let best: { off: number; to: number; on: Box; far: number } | null = null;
  const apart = (one: Box) => [0, 1, 2].reduce((sum, k) => sum + (k === axis ? 0 : Math.max(0, one.lo[k] - box.hi[k], box.lo[k] - one.hi[k])), 0);
  for (const one of others) {
    const far = apart(one);
    const tries: [number, number][] = [[lo, one.lo[axis]], [lo, one.hi[axis]], [hi, one.lo[axis]], [hi, one.hi[axis]], [(lo + hi) / 2, (one.lo[axis] + one.hi[axis]) / 2]];
    for (const [mine, to] of tries) { const off = to - mine; if (Math.abs(off) <= reach && (!best || Math.abs(off) < Math.abs(best.off) - 0.01 || (Math.abs(off) < Math.abs(best.off) + 0.01 && far < best.far))) best = { off, to, on: one, far }; }
  }
  return best ? { by: by + best.off, to: best.to, on: best.on } : { by: Math.round(by / step) * step };
}

// How far apart the lines of a grid are: 10, 100 or 1000, and halves of them, never closer on screen or on the floor than `least`.
export const gridStep = (least: number) => [1, 2, 10, 20, 100, 200, 1000, 2000].find((n) => n >= least) ?? 10000;
