// The edge of a flat piece as something you can work on: corners you can move, and runs between them that can be straight or curved.
// A node is where a corner is (as a share of the width and height), how far the run after it bows out, and how its corner is finished.
import { plainLoop, stretches } from './arcs.ts';
import { areaOf, boxOf, type Loop } from './shapes.ts';

export type Node = [x: number, y: number, bow: number, corner: number]; // bow: 0 straight, 1 a half circle. corner: over 0 rounded by that radius, under 0 cut off by that much
type Point = [number, number];
const r5 = (n: number) => Math.round(n * 1e5) / 1e5;
const fine = 0.02; // mm from the true curve

// The points along a bowed run, without its two ends.
function bowed(a: Point, b: Point, bow: number): Point[] {
  if (Math.abs(bow) < 1e-4) return [];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const long = Math.hypot(dx, dy);
  if (long < 0.01) return [];
  const sweep = 4 * Math.atan(bow);
  const r = Math.abs(long / 2 / Math.sin(sweep / 2));
  const off = (long / 2) / Math.tan(sweep / 2);
  const [cx, cy] = [(a[0] + b[0]) / 2 - (dy / long) * off, (a[1] + b[1]) / 2 + (dx / long) * off];
  const steps = Math.min(120, Math.max(6, Math.ceil(Math.abs(sweep) / 0.25), Math.ceil(Math.abs(sweep) / (2 * Math.acos(1 - Math.min(0.5, fine / r))))));
  const from = Math.atan2(a[1] - cy, a[0] - cx);
  return Array.from({ length: steps - 1 }, (_, i) => [cx + r * Math.cos(from + (sweep * (i + 1)) / steps), cy + r * Math.sin(from + (sweep * (i + 1)) / steps)]);
}
// A line of points with some of its length taken off the start.
function trimmed(line: Point[], back: number): Point[] {
  let left = back;
  for (let i = 0; i + 1 < line.length && left > 0; i += 1) { const [a, b] = [line[i], line[i + 1]]; const long = Math.hypot(b[0] - a[0], b[1] - a[1]); if (long > left) return [[a[0] + ((b[0] - a[0]) * left) / long, a[1] + ((b[1] - a[1]) * left) / long], ...line.slice(i + 1)]; left -= long; }
  return line;
}
// The most a corner can be rounded or cut: half the shorter run beside it.
export function roomAt(nodes: Node[], i: number, w: number, h: number): number {
  const n = nodes.length;
  const [p, q, r] = [nodes[(i + n - 1) % n], nodes[i], nodes[(i + 1) % n]].map(([x, y]): Point => [x * w, y * h]);
  const [la, lb] = [Math.hypot(p[0] - q[0], p[1] - q[1]), Math.hypot(r[0] - q[0], r[1] - q[1])];
  const turn = Math.abs(Math.atan2((q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]), (q[0] - p[0]) * (r[0] - q[0]) + (q[1] - p[1]) * (r[1] - q[1])));
  return turn < 0.02 ? 0 : (Math.min(la, lb) / 2) / Math.tan(turn / 2);
}
export function loopsOf(path: Node[][], w: number, h: number): Loop[] {
  return path.map((nodes) => {
    const n = nodes.length;
    const at = (i: number): Point => { const [x, y] = nodes[((i % n) + n) % n]; return [x * w, y * h]; };
    const curved = (i: number) => Math.abs(nodes[((i % n) + n) % n][2]) > 1e-4;
    // How far back along both its sides each corner starts.
    const corners = nodes.map((node, i) => {
      if (!node[3]) return null;
      const [p, q, r] = [at(i - 1), at(i), at(i + 1)];
      const [la, lb] = [Math.hypot(p[0] - q[0], p[1] - q[1]), Math.hypot(r[0] - q[0], r[1] - q[1])];
      if (curved(i) || curved(i - 1)) return { back: Math.min(Math.abs(node[3]), Math.min(la, lb) * 0.45), bow: 0, soft: node[3] > 0 };
      const [ua, ub]: Point[] = [[(p[0] - q[0]) / la, (p[1] - q[1]) / la], [(r[0] - q[0]) / lb, (r[1] - q[1]) / lb]];
      const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2; // half the angle inside the corner
      if (!(half < 1.56 && half > 0.02)) return null;
      const back = Math.min(node[3] > 0 ? node[3] / Math.tan(half) : -node[3], Math.min(la, lb) * 0.4999);
      return { back, bow: node[3] < 0 ? 0 : -Math.sign(ua[0] * ub[1] - ua[1] * ub[0]) * Math.tan((Math.PI / 2 - half) / 2), soft: false };
    });
    // Each side, less what its two corners take off it.
    const sides = nodes.map((node, i) => { const [first, last] = [corners[i]?.back ?? 0, corners[(i + 1) % n]?.back ?? 0]; const from = trimmed([at(i), ...bowed(at(i), at(i + 1), node[2]), at(i + 1)], first); return last ? trimmed([...from].reverse(), last).reverse() : from; });
    return nodes.flatMap((_, i): Loop => {
      const corner = corners[i];
      const before = sides[(i + n - 1) % n];
      const [A, B, q] = [before[before.length - 1], sides[i][0], at(i)];
      // A round corner between two straight sides is a true arc. Beside a curve it is a smooth join.
      const c = 0.6;
      const join: Loop = !corner ? [] : corner.bow ? bowed(A, B, corner.bow) : corner.soft ? Array.from({ length: 11 }, (__, k): Point => { const t = (k + 1) / 12; const u = 1 - t; return [0, 1].map((j) => u ** 3 * A[j] + 3 * u * u * t * (A[j] + (q[j] - A[j]) * c) + 3 * u * t * t * (B[j] + (q[j] - B[j]) * c) + t ** 3 * B[j]) as Point; }) : [];
      return [...join, ...(corners[(i + 1) % n] ? sides[i] : sides[i].slice(0, -1))];
    });
  });
}
// An ordinary outline as nodes. Round stretches become one bowed run.
export function nodesOf(loop: Loop, w: number, h: number): Node[] {
  const ring = plainLoop(loop);
  const share = ([x, y]: Point): Point => [r5(x / w), r5(y / h)];
  const runs = stretches(ring);
  const out = runs.flatMap(({ from, arc }): Node[] => {
    const [x, y] = share(ring[from]);
    if (!arc) return [[x, y, 0, 0]];
    if (Math.abs(arc.sweep) < Math.PI * 0.75) return [[x, y, r5(Math.tan(arc.sweep / 4)), 0]];
    // A whole circle, or most of one, needs more than one run.
    const parts = Math.ceil(Math.abs(arc.sweep) / (Math.PI / 2) - 0.01);
    const start = Math.atan2(ring[from][1] - arc.y, ring[from][0] - arc.x);
    return Array.from({ length: parts }, (_, k): Node => { const a = start + (arc.sweep * k) / parts; return [...share([arc.x + arc.r * Math.cos(a), arc.y + arc.r * Math.sin(a)]), r5(Math.tan(arc.sweep / parts / 4)), 0]; });
  });
  return out.length > 2 ? out : ring.map((p): Node => [...share(p), 0, 0]);
}

// Fewer points for a rough line, never further from it than `off` mm.
export function simpler(loop: Loop, off: number): Loop {
  if (loop.length < 5) return loop;
  const keep = new Set<number>();
  const work = (a: number, b: number) => {
    let [far, at] = [off, -1];
    const [p, q] = [loop[a], loop[b % loop.length]];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-9;
    for (let i = a + 1; i < b; i += 1) { const d = Math.abs((q[0] - p[0]) * (p[1] - loop[i][1]) - (p[0] - loop[i][0]) * (q[1] - p[1])) / long; if (d > far) [far, at] = [d, i]; }
    if (at > 0) { keep.add(at); work(a, at); work(at, b); }
  };
  const mid = loop.reduce((best, p, i) => (Math.hypot(p[0] - loop[0][0], p[1] - loop[0][1]) > Math.hypot(loop[best][0] - loop[0][0], loop[best][1] - loop[0][1]) ? i : best), 0);
  keep.add(0); keep.add(mid); work(0, mid); work(mid, loop.length);
  const out = [...keep].sort((a, b) => a - b).map((i) => loop[i]);
  return out.length > 2 ? out : loop;
}

export type Spot = { loop: number; at: number };
const change = (path: Node[][], { loop, at }: Spot, to: (nodes: Node[], i: number) => Node[]) => path.map((nodes, k) => (k === loop ? to(nodes, at) : nodes));
export const moveNode = (path: Node[][], spot: Spot, x: number, y: number) => change(path, spot, (nodes, i) => nodes.map((node, k) => (k === i ? [r5(x), r5(y), node[2], node[3]] : node)));
export const setBow = (path: Node[][], spot: Spot, bow: number) => change(path, spot, (nodes, i) => nodes.map((node, k) => (k === i ? [node[0], node[1], r5(Math.max(-1, Math.min(1, bow))), node[3]] : node)));
export const setCorner = (path: Node[][], spot: Spot | null, corner: number) => path.map((nodes, k) => nodes.map((node, i): Node => (!spot || (spot.loop === k && spot.at === i) ? [node[0], node[1], node[2], Math.round(corner * 100) / 100] : node)));
export const dropNode = (path: Node[][], spot: Spot) => (path[spot.loop].length > 3 ? change(path, spot, (nodes, i) => nodes.filter((_, k) => k !== i)) : path.length > 1 ? path.filter((_, k) => k !== spot.loop) : path);
export const addNode = (path: Node[][], spot: Spot, x: number, y: number) => change(path, spot, (nodes, i) => { const [a, b, bow, corner] = nodes[i]; const half = Math.tan(Math.atan(bow) / 2); return [...nodes.slice(0, i), [a, b, r5(half), corner], [r5(x), r5(y), r5(half), 0], ...nodes.slice(i + 1)] as Node[]; });
// Every corner rounded as far as it will go, so one run flows into the next.
export function smoothed(path: Node[][], w: number, h: number): Node[][] {
  return path.map((nodes) => {
    const plain = nodes.length > 12 && nodes.every((node) => !node[2]) ? simpler(nodes.map(([x, y]) => [x * w, y * h]), Math.max(w, h) * 0.008).map(([x, y]): Node => [r5(x / w), r5(y / h), 0, 0]) : nodes;
    return plain.map((node, i): Node => [node[0], node[1], node[2], node[2] ? node[3] : Math.max(node[3], Math.floor(roomAt(plain, i, w, h) * 9.99) / 10)]);
  });
}
export const straightened = (path: Node[][]) => path.map((nodes) => nodes.map(([x, y]): Node => [x, y, 0, 0]));

// The outline again after a corner has gone past its old box: its new size, and how far its lower left has moved.
export function refit(path: Node[][], w: number, h: number): { path: Node[][]; w: number; h: number; dx: number; dy: number } {
  const box = boxOf(loopsOf(path, w, h));
  const [nw, nh] = [Math.max(5, Math.round(box.w * 100) / 100), Math.max(5, Math.round(box.h * 100) / 100)];
  return { w: nw, h: nh, dx: box.x, dy: box.y, path: path.map((nodes) => nodes.map(([x, y, bow, corner]): Node => [r5((x * w - box.x) / nw), r5((y * h - box.y) / nh), bow, corner])) };
}

// An outline moved in or out by the same amount all round.
export function offset(loop: Loop, by: number): Loop {
  const ring = plainLoop(areaOf(loop) < 0 ? [...loop].reverse() : loop);
  const n = ring.length;
  const out = ring.map((q, i): Point => {
    const [p, r] = [ring[(i + n - 1) % n], ring[(i + 1) % n]];
    const [a, b] = [[q[0] - p[0], q[1] - p[1]], [r[0] - q[0], r[1] - q[1]]].map(([x, y]) => { const d = Math.hypot(x, y) || 1; return [y / d, -x / d]; });
    const k = 1 + a[0] * b[0] + a[1] * b[1];
    const s = Math.min(4, 1 / Math.max(k, 0.12));
    return [q[0] + (a[0] + b[0]) * by * s, q[1] + (a[1] + b[1]) * by * s];
  });
  return areaOf(out) > 1 ? out : [];
}

// A closed run of many points as the fewest straight and curved edges that stay within `off` mm of it.
export function fitted(loop: Loop, w: number, h: number, off = 0.03): Node[] {
  const n = loop.length;
  const p = (i: number) => loop[((i % n) + n) % n];
  // Start at the sharpest corner, so no edge has to run through one.
  let first = 0;
  let most = -1;
  for (let i = 0; i < n; i += 1) { const [a, b, c] = [p(i - 1), p(i), p(i + 1)]; const turn = Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]))); if (turn > most) [most, first] = [turn, i]; }
  // How far an edge from i to j bows out, or null if neither a line nor one arc fits.
  const fit = (i: number, j: number): number | null => {
    const [a, b] = [p(i), p(j)];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const long = Math.hypot(dx, dy);
    if (long < 1e-6) return null;
    const side = ([x, y]: Point) => ((x - a[0]) * dy - (y - a[1]) * dx) / long; // out to the right, which is how a bow counts
    let straight = true;
    let top = 0;
    for (let k = i + 1; k < j; k += 1) { const d = side(p(k)); if (Math.abs(d) > off) straight = false; if (Math.abs(d) > Math.abs(top)) top = d; }
    if (straight) return 0;
    const bow = top / (long / 2);
    if (Math.abs(bow) > 0.8) return null; // no more than most of a half circle in one edge
    const r = (long * long) / 8 / Math.abs(top) + Math.abs(top) / 2;
    const out = (r - Math.abs(top)) * -Math.sign(top); // the middle is on the other side from the bow
    const [cx, cy] = [(a[0] + b[0]) / 2 + (dy / long) * out, (a[1] + b[1]) / 2 - (dx / long) * out];
    for (let k = i + 1; k < j; k += 1) if (Math.abs(Math.hypot(p(k)[0] - cx, p(k)[1] - cy) - r) > off || side(p(k)) * top < -off) return null;
    return Math.max(-1, Math.min(1, bow));
  };
  const out: Node[] = [];
  for (let i = first; i < first + n;) {
    const end = first + n;
    let [good, step, bow] = [i + 1, 1, 0];
    while (good < end) { const next = Math.min(end - (i === first ? 1 : 0), good + step); if (next <= good) break; const found = fit(i, next); if (found === null) { if (step === 1) break; step = Math.max(1, Math.floor(step / 4)); } else { good = next; bow = found; step *= 2; } }
    out.push([r5(p(i)[0] / w), r5(p(i)[1] / h), r5(bow), 0]);
    i = good;
  }
  return out.length > 1 ? out : loop.map(([x, y]): Node => [r5(x / w), r5(y / h), 0, 0]);
}
