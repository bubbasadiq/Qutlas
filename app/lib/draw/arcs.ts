// Finds the true curves in an outline made of short straight steps, so files for machines carry real arcs instead of many small flats.
import type { Loop } from './shapes.ts';

export type Arc = { x: number; y: number; r: number; sweep: number }; // sweep: how far round, in radians. Anticlockwise is more than nothing
export type Stretch = { from: number; to: number; arc?: Arc }; // from one point of the loop to another, by number

const most = (16 * Math.PI) / 180; // a corner sharper than this is meant to be a corner
type Round = { x: number; y: number; r: number; turn: number };
function roundAt([ax, ay]: [number, number], [bx, by]: [number, number], [cx, cy]: [number, number]): Round | null {
  const [one, two] = [Math.hypot(bx - ax, by - ay), Math.hypot(cx - bx, cy - by)];
  if (Math.abs(one - two) > 0.01 * Math.max(one, two) + 0.0005) return null;
  const turn = Math.atan2((bx - ax) * (cy - by) - (by - ay) * (cx - bx), (bx - ax) * (cx - bx) + (by - ay) * (cy - by));
  if (Math.abs(turn) < 0.004 || Math.abs(turn) > most) return null;
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  const [a, b, c] = [ax * ax + ay * ay, bx * bx + by * by, cx * cx + cy * cy];
  const x = (a * (by - cy) + b * (cy - ay) + c * (ay - by)) / d;
  const y = (a * (cx - bx) + b * (ax - cx) + c * (bx - ax)) / d;
  return { x, y, r: Math.hypot(ax - x, ay - y), turn };
}

// The outline with no point said twice.
export const plainLoop = (loop: Loop): Loop => loop.filter(([x, y], i) => { const [a, b] = loop[(i + 1) % loop.length]; return Math.hypot(a - x, b - y) > 1e-5; });

export function stretches(loop: Loop): Stretch[] {
  const n = loop.length;
  const at = (i: number) => loop[((i % n) + n) % n];
  const bend = loop.map((_, i) => roundAt(at(i - 1), at(i), at(i + 1)));
  // Corner i carries on the curve of corner i - 1.
  const goes = bend.map((one, i) => { const before = bend[(i - 1 + n) % n]; return Boolean(one && before && one.turn > 0 === before.turn > 0 && Math.hypot(one.x - before.x, one.y - before.y) < 0.003 + 0.002 * one.r && Math.abs(one.r - before.r) < 0.003 + 0.002 * one.r); });
  const arcOf = (from: number, to: number): Arc => {
    const [p, m, q] = [at(from), at(from + Math.floor((to - from) / 2)), at(to)];
    const [ax, ay, bx, by, cx, cy] = [...p, ...m, ...(to - from === n ? at(from + Math.floor((to - from) / 4)) : q)];
    const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
    const [a, b, c] = [ax * ax + ay * ay, bx * bx + by * by, cx * cx + cy * cy];
    const x = (a * (by - cy) + b * (cy - ay) + c * (ay - by)) / d;
    const y = (a * (cx - bx) + b * (ax - cx) + c * (bx - ax)) / d;
    let sweep = 0;
    for (let i = from; i < to; i += 1) { const [px, py] = at(i); const [qx, qy] = at(i + 1); sweep += Math.atan2((px - x) * (qy - y) - (py - y) * (qx - x), (px - x) * (qx - x) + (py - y) * (qy - y)); }
    return { x, y, r: Math.hypot(ax - x, ay - y), sweep };
  };
  const onArc = (from: number, to: number, arc: Arc) => { for (let i = from; i <= to; i += 1) { const [x, y] = at(i); if (Math.abs(Math.hypot(x - arc.x, y - arc.y) - arc.r) > 0.004) return false; } return true; };
  if (n > 7 && goes.every(Boolean) && onArc(0, n, arcOf(0, n))) { const half = Math.floor(n / 2); return [{ from: 0, to: half, arc: arcOf(0, half) }, { from: half, to: n, arc: arcOf(half, n) }]; } // a full circle, in two halves
  // Start where no curve is running.
  let first = 0;
  while (first < n && goes[(first + 1) % n]) first += 1;
  first = Math.min(first, n - 1);
  while (bend[first % n] && goes[first % n] && first < 2 * n) first += 1;
  const out: Stretch[] = [];
  let i = first;
  const end = first + n;
  while (i < end) {
    let to = i + 1;
    if (bend[(i + 1) % n]) { to = i + 2; while (to < end && goes[to % n]) to += 1; to = Math.min(to, end); }
    if (to - i >= 4 && onArc(i, to, arcOf(i, to))) { out.push({ from: i, to, arc: arcOf(i, to) }); i = to; } else { out.push({ from: i, to: i + 1 }); i += 1; }
  }
  return out.map(({ from, to, arc }) => ({ from: from % n, to: to % n, arc }));
}
