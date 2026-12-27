// Turns a rough line from a finger or mouse into what was meant: straight bars, a box, a circle, or a free shape.
import { areaOf, boxOf, lengthOf, type Loop } from './shapes.ts';

export type Sketch =
  | { kind: 'line'; points: Loop } // one or more straight runs, joined end to end
  | { kind: 'box'; x: number; y: number; w: number; h: number }
  | { kind: 'round'; x: number; y: number; w: number; h: number }
  | { kind: 'corners'; points: Loop } // closed, straight sides
  | { kind: 'curve'; points: Loop }
  | { kind: 'blob'; points: Loop }; // closed, free

const far = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function simpler(points: Loop, off: number): Loop {
  if (points.length < 3) return points;
  const keep = new Set([0, points.length - 1]);
  const work: [number, number][] = [[0, points.length - 1]];
  while (work.length) {
    const [a, b] = work.pop()!;
    const [p, q] = [points[a], points[b]];
    const long = far(p, q);
    let worst = off;
    let at = -1;
    for (let i = a + 1; i < b; i += 1) { const d = long < 1e-6 ? far(points[i], p) : Math.abs((q[0] - p[0]) * (p[1] - points[i][1]) - (p[0] - points[i][0]) * (q[1] - p[1])) / long; if (d > worst) { worst = d; at = i; } }
    if (at > 0) { keep.add(at); work.push([a, at], [at, b]); }
  }
  return points.filter((_, i) => keep.has(i));
}

// Straight up, straight across or at 45 degrees when it is close.
export function straighten(a: [number, number], b: [number, number], loose = 8): [number, number] {
  const angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  const long = far(a, b);
  for (const [step, room] of [[90, loose], [45, loose * 0.6]]) {
    const to = Math.round(angle / step) * step;
    if (Math.abs(angle - to) <= room) { const t = (to * Math.PI) / 180; const run = long * Math.cos(((angle - to) * Math.PI) / 180); return [a[0] + Math.round(Math.cos(t) * 1e6) / 1e6 * run, a[1] + Math.round(Math.sin(t) * 1e6) / 1e6 * run]; }
  }
  return b;
}

const turnAt = (a: [number, number], b: [number, number], c: [number, number]) => { const t = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]); return Math.abs((Math.atan2(Math.sin(t), Math.cos(t)) * 180) / Math.PI); };

// Drops corners that are hardly corners, or sit on top of each other.
function settle(points: Loop, size: number, closed: boolean): Loop {
  let out = points;
  // Hands round a corner off. A short run between two long ones is that corner, so it is put back where the long ones meet.
  for (let i = closed ? 0 : 1; out.length > (closed ? 4 : 3) && i < out.length - (closed ? 0 : 2); i += 1) {
    const at = (k: number) => out[(k + out.length) % out.length];
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const short = far(b, c);
    if (short > size * 0.14 || far(a, b) < short * 1.8 || far(c, d) < short * 1.8) continue;
    const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]];
    const sin = (ux * vy - uy * vx) / (Math.hypot(ux, uy) * Math.hypot(vx, vy));
    if (Math.abs(sin) < 0.5) continue;
    const t = ((c[0] - a[0]) * vy - (c[1] - a[1]) * vx) / (ux * vy - uy * vx);
    const meet: [number, number] = [a[0] + ux * t, a[1] + uy * t];
    if (far(meet, b) > short * 1.5 || far(meet, c) > short * 1.5) continue;
    const next = (i + 1) % out.length;
    out = out.map((p, k) => (k === i ? meet : p)).filter((_, k) => k !== next);
  }
  for (let again = true; again && out.length > (closed ? 3 : 2);) {
    again = false;
    for (let i = closed ? 0 : 1; i < out.length - (closed ? 0 : 1); i += 1) {
      const [a, b, c] = [out[(i - 1 + out.length) % out.length], out[i], out[(i + 1) % out.length]];
      if (turnAt(a, b, c) < 24 || far(a, b) < size * 0.06) { out = out.filter((_, k) => k !== i); again = true; break; }
    }
  }
  return out;
}
// How far the pen strays from the straight runs it was turned into: at worst, and on average.
function strayFrom(points: Loop, runs: Loop, closed: boolean): [number, number] {
  const sides = runs.slice(0, closed ? undefined : -1).map((a, i) => [a, runs[(i + 1) % runs.length]]);
  const off = points.map((p) => Math.min(...sides.map(([a, b]) => { const [dx, dy] = [b[0] - a[0], b[1] - a[1]]; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); })));
  return [Math.max(...off), off.reduce((sum, n) => sum + n, 0) / off.length];
}

// `dot` is the size of one screen dot in mm, so the same wobble is forgiven at any zoom.
export function recognise(raw: Loop, dot: number): Sketch | null {
  const points = raw.filter((p, i) => i === 0 || far(p, raw[i - 1]) > dot * 0.5);
  if (points.length < 2) return null;
  const box = boxOf([points]);
  const size = Math.hypot(box.w, box.h);
  if (size < 12 * dot) return null;
  const walked = lengthOf(points) - far(points[0], points[points.length - 1]);
  const gap = far(points[0], points[points.length - 1]);
  const closed = gap < Math.max(size * 0.24, 14 * dot) && walked > size * 1.9;

  if (!closed) {
    let runs = simpler(points, Math.max(size * 0.045, 7 * dot));
    // Tiny hooks at either end are just the pen landing and lifting.
    if (runs.length > 2 && far(runs[0], runs[1]) < size * 0.07) runs = runs.slice(1);
    if (runs.length > 2 && far(runs[runs.length - 1], runs[runs.length - 2]) < size * 0.07) runs = runs.slice(0, -1);
    runs = settle(runs, size, false);
    // A gentle curve leans away from straight runs all along. A wobbly hand only does it here and there.
    const tight = ([worst, usual]: [number, number]) => worst < size * 0.045 + 3 * dot && usual < size * 0.011 + 1.3 * dot;
    const turns = runs.slice(1, -1).map((p, i) => turnAt(runs[i], p, runs[i + 2]));
    if (runs.length === 2 || (runs.length <= 9 && turns.every((turn) => turn > 30) && tight(strayFrom(points, runs, false)))) {
      const out: Loop = [runs[0]];
      for (const p of runs.slice(1)) out.push(straighten(out[out.length - 1], p, 9));
      return { kind: 'line', points: out };
    }
    return { kind: 'curve', points: simpler(points, dot * 1.2) };
  }

  const loop = points.slice(0, -1);
  const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2];
  const reach = loop.map(([x, y]) => Math.hypot((x - cx) / (box.w / 2 || 1), (y - cy) / (box.h / 2 || 1)));
  const mean = reach.reduce((a, b) => a + b, 0) / reach.length;
  const wobble = Math.sqrt(reach.reduce((sum, r) => sum + (r - mean) ** 2, 0) / reach.length) / mean;
  const full = Math.abs(areaOf(loop)) / (box.w * box.h || 1);
  // Corners: turn the start of the loop to its furthest point first, so it never begins halfway along a side.
  const start = loop.reduce((best, p, i) => (far(p, [cx, cy]) > far(loop[best], [cx, cy]) ? i : best), 0);
  const round = [...loop.slice(start), ...loop.slice(0, start), loop[start]];
  const corners = settle(simpler(round, size * 0.045 + 3 * dot).slice(0, -1), size, true);
  const [stray] = strayFrom(loop, corners, true);
  if (corners.length === 4 && full > 0.8) {
    const square = corners.every((p, i) => { const q = corners[(i + 1) % 4]; const angle = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI; return Math.abs(angle - Math.round(angle / 90) * 90) < 22; });
    if (square) {
      // Each side goes through the middle of its own two corners, so a wobbly box comes out the size it was drawn.
      const xs = corners.map((p) => p[0]).sort((a, b) => a - b);
      const ys = corners.map((p) => p[1]).sort((a, b) => a - b);
      const [x0, x1, y0, y1] = [(xs[0] + xs[1]) / 2, (xs[2] + xs[3]) / 2, (ys[0] + ys[1]) / 2, (ys[2] + ys[3]) / 2];
      return { kind: 'box', x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
  }
  if (corners.length >= 5 && corners.length <= 12 && stray < size * 0.022 + 2 * dot && (corners.length < 7 || wobble > 0.1)) return { kind: 'corners', points: areaOf(corners) > 0 ? corners : corners.reverse() };
  if (wobble < 0.1 && full > 0.68 && full < 0.88) {
    const even = Math.abs(box.w - box.h) < Math.max(box.w, box.h) * 0.22;
    const across = (box.w + box.h) / 2;
    return { kind: 'round', x: even ? cx - across / 2 : box.x, y: even ? cy - across / 2 : box.y, w: even ? across : box.w, h: even ? across : box.h };
  }
  if (corners.length >= 3 && corners.length <= 12 && stray < size * 0.04 + 3 * dot) return { kind: 'corners', points: areaOf(corners) > 0 ? corners : corners.reverse() };
  const smooth = simpler(points, dot * 1.2).slice(0, -1);
  return { kind: 'blob', points: areaOf(smooth) > 0 ? smooth : smooth.reverse() };
}
