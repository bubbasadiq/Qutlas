// Lines drawn point by point: smooth curves, arcs through three points, even-sided shapes, and the bent bars they become.
import { lineOf, newForm, settled } from './craft.ts';
import type { FormItem } from './job.ts';
import type { View } from './solid.ts';
import type { Stuff } from './stuff.ts';
import type { NewItem } from './edit.ts';

export type P = [number, number];
const far = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// A smooth line through every point, with no overshoot at sharp ones.
export function smoothThrough(points: P[], closed = false, steps = 14): P[] {
  const list = points.filter((p, i) => i === 0 || far(p, points[i - 1]) > 0.5);
  const n = list.length;
  if (n < 3) return list;
  const at = (i: number): P => (closed ? list[((i % n) + n) % n] : i < 0 ? [2 * list[0][0] - list[1][0], 2 * list[0][1] - list[1][1]] : i >= n ? [2 * list[n - 1][0] - list[n - 2][0], 2 * list[n - 1][1] - list[n - 2][1]] : list[i]);
  const out: P[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i += 1) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    // Spread by the root of the distance, which keeps a curve from looping where points are uneven.
    const [t1, t2, t3] = [Math.sqrt(far(a, b)), Math.sqrt(far(b, c)), Math.sqrt(far(c, d))].map((t) => Math.max(t, 1e-3)).map((_, k, all) => all.slice(0, k + 1).reduce((sum, one) => sum + one, 0));
    const mix = (p: P, q: P, from: number, to: number, t: number): P => [((to - t) * p[0] + (t - from) * q[0]) / (to - from), ((to - t) * p[1] + (t - from) * q[1]) / (to - from)];
    for (let k = 0; k < steps; k += 1) {
      const t = t1 + ((t2 - t1) * k) / steps;
      const [x, y, z] = [mix(a, b, 0, t1, t), mix(b, c, t1, t2, t), mix(c, d, t2, t3, t)];
      out.push(mix(mix(x, y, 0, t2, t), mix(y, z, t1, t3, t), t1, t2, t));
    }
  }
  return closed ? out : [...out, list[n - 1]];
}

export type Arc = { x: number; y: number; r: number; from: number; sweep: number };
// The arc from a to b that goes through c. Null when they are in line.
export function arcThrough(a: P, b: P, c: P): Arc | null {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-6 * Math.max(1, far(a, b) ** 2)) return null;
  const [A, B, C] = [a, b, c].map(([x, y]) => x * x + y * y);
  const [x, y] = [(A * (b[1] - c[1]) + B * (c[1] - a[1]) + C * (a[1] - b[1])) / d, (A * (c[0] - b[0]) + B * (a[0] - c[0]) + C * (b[0] - a[0])) / d];
  const r = far([x, y], a);
  if (r > far(a, b) * 200) return null;
  const turn = (p: P) => Math.atan2(p[1] - y, p[0] - x);
  const round = (n: number) => ((n % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const from = turn(a);
  const whole = round(turn(b) - from);
  return { x, y, r, from, sweep: round(turn(c) - from) <= whole ? whole : whole - 2 * Math.PI };
}
export const arcPoints = ({ x, y, r, from, sweep }: Arc): P[] => { const n = Math.max(8, Math.ceil(Math.abs(sweep) / 0.08)); return Array.from({ length: n + 1 }, (_, i) => [x + r * Math.cos(from + (sweep * i) / n), y + r * Math.sin(from + (sweep * i) / n)]); };
// A corner every so often, just outside the arc, so that rounding each one by r gives back the true arc.
function corners({ x, y, r, from, sweep }: Arc): P[] {
  const n = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 3) - 1e-9));
  const out = r / Math.cos(Math.abs(sweep) / n / 2);
  const at = (a: number, R: number): P => [x + R * Math.cos(a), y + R * Math.sin(a)];
  return [at(from, r), ...Array.from({ length: n }, (_, i) => at(from + (sweep * (i + 0.5)) / n, out)), at(from + sweep, r)];
}
// A bar bent along a line, laid so that it starts where the line does.
export function bentBar(view: View, z: number, section: string, line: P[], r: number, m?: Stuff): NewItem {
  const item = settled(newForm('path', view, 0, 0, z, { section, line: line.map(([x, y]): P => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]), p: { r: Math.round(r * 10) / 10 }, ...(m ? { m } : {}) }) as FormItem);
  const from = lineOf(item)[0];
  return { ...item, x: Math.round((line[0][0] - from[0]) * 10) / 10, y: Math.round((line[0][1] - from[1]) * 10) / 10 };
}
// A bar rolled to an arc, or bent to follow a smooth line.
export const arcBar = (view: View, z: number, section: string, arc: Arc, m?: Stuff): NewItem => bentBar(view, z, section, corners(arc), arc.r, m);
export function curveBar(view: View, z: number, section: string, points: P[], closed = false): NewItem {
  const line = closed ? [...smoothThrough(points.slice(0, -1), true, 4), points[0]] : smoothThrough(points, false, 4);
  // Every corner rounded as far as it has room for, so one bend runs into the next.
  return bentBar(view, z, section, line, 3000);
}
// An even-sided shape with a corner under the hand.
export const evenSided = (middle: P, to: P, n: number): P[] => { const [r, from] = [far(middle, to), Math.atan2(to[1] - middle[1], to[0] - middle[0])]; return Array.from({ length: n }, (_, i): P => [middle[0] + r * Math.cos(from + (i * 2 * Math.PI) / n), middle[1] + r * Math.sin(from + (i * 2 * Math.PI) / n)]); };
