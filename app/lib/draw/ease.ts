// Rounds the edges of a flat piece, top and bottom, the way a router or a polishing wheel follows its outline.
import earcut from 'earcut';
import type { Mesh } from './kernel.ts';
import { areaOf, type Loop } from './shapes.ts';
import type { Push } from './solid.ts';
import { plus, scaled } from './vec.ts';

// The same outline, `by` further into the metal. Corners stay corners, as they do under a cutter. Metal is on the left all the way along.
const inset = (loop: Loop, by: number): Loop => loop.map(([x, y], i) => {
  const n = loop.length;
  const side = (from: [number, number], to: [number, number]) => { const [dx, dy] = [to[0] - from[0], to[1] - from[1]]; const long = Math.hypot(dx, dy); return [-dy / long, dx / long]; };
  const [a, b] = [side(loop[(i + n - 1) % n], [x, y]), side([x, y], loop[(i + 1) % n])];
  const reach = by / Math.max(0.05, 1 + a[0] * b[0] + a[1] * b[1]);
  return [x + (a[0] + b[0]) * reach, y + (a[1] + b[1]) * reach];
});
const facing = (loops: Loop[]): Loop[] => loops.map((loop, i) => (areaOf(loop) > 0 === (i === 0) ? loop : [...loop].reverse())); // openings run the other way round

// Whether there is room: no part of the outline folds over itself, and no two outlines meet.
export function canEase(loops: Loop[], r: number): boolean {
  const plain = facing(loops);
  const small = plain.map((loop) => inset(loop, r));
  const folds = plain.some((loop, i) => loop.some((p, k) => { const q = loop[(k + 1) % loop.length]; const [a, b] = [small[i][k], small[i][(k + 1) % loop.length]]; return (q[0] - p[0]) * (b[0] - a[0]) + (q[1] - p[1]) * (b[1] - a[1]) <= 0; }));
  const near = ([x, y]: [number, number], loop: Loop) => loop.some(([ax, ay], k) => { const [bx, by] = loop[(k + 1) % loop.length]; const [dx, dy] = [bx - ax, by - ay]; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - ax - t * dx, y - ay - t * dy) < 2 * r + 0.1; });
  return !folds && !plain.some((loop, i) => plain.some((other, k) => i < k && (loop.some((p) => near(p, other)) || other.some((p) => near(p, loop)))));
}

export function easedMesh({ at, U, V, W, deep, loops }: Push, round: number): Mesh {
  const r = Math.min(round, deep / 2);
  const steps = Math.min(24, Math.max(4, Math.ceil(Math.PI / 4 / Math.acos(1 - 0.02 / Math.max(r, 0.1))))); // never more than 0.02mm off a true curve
  const curve = Array.from({ length: steps + 1 }, (_, i) => { const a = (i * Math.PI) / 2 / steps; return { by: r * (1 - Math.sin(a)), up: r * (1 - Math.cos(a)) }; });
  const levels = [...curve, ...[...curve].reverse().map(({ by, up }) => ({ by, up: deep - up }))].filter(({ up }, i, all) => !i || up - all[i - 1].up > 1e-6);
  const plain = facing(loops);
  const each = plain.flat().length;
  const points = levels.flatMap(({ by, up }) => plain.flatMap((loop) => inset(loop, by)).flatMap(([x, y]) => plus(at, plus(plus(scaled(U, x), scaled(V, y)), scaled(W, up)))));
  const triangles: number[] = [];
  let start = 0;
  for (const loop of plain) {
    for (let level = 0; level + 1 < levels.length; level += 1) for (let i = 0; i < loop.length; i += 1) {
      const [a, b] = [level * each + start + i, level * each + start + ((i + 1) % loop.length)];
      triangles.push(a, b, b + each, a, b + each, a + each);
    }
    start += loop.length;
  }
  const rim = plain.flatMap((loop) => inset(loop, r));
  const openings = plain.slice(1).reduce<number[]>((list, _, i) => [...list, (list[i - 1] ?? 0) + plain[i].length], []);
  const cap = earcut(rim.flat(), openings);
  const top = (levels.length - 1) * each;
  for (let i = 0; i < cap.length; i += 3) {
    const [a, b, c] = [cap[i], cap[i + 1], cap[i + 2]];
    const [p, q, s] = [rim[a], rim[b], rim[c]];
    const left = (q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0]) > 0;
    triangles.push(...(left ? [a + top, b + top, c + top, a, c, b] : [a + top, c + top, b + top, a, b, c]));
  }
  return { points: Float64Array.from(points), triangles: Uint32Array.from(triangles) };
}
