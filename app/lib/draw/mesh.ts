// A flat shape with openings, cut into triangles of an even size and a good shape, finer round small holes.
// Points are put in one at a time (Bowyer and Watson) and poor triangles are split until none are left (Ruppert).
export type P2 = [number, number];
export type Mesh = { points: P2[]; tris: [number, number, number][]; ring: number[] }; // ring: which line of the edge a point is on, or -1 inside

type T = { v: [number, number, number]; x: number; y: number; r2: number; in?: boolean };
const far = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const insideOf = (rings: P2[][], [x, y]: P2): boolean => { let odd = false; for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) { const [[a, b], [c, d]] = [ring[i], ring[j]]; if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) odd = !odd; } return odd; };

// A smooth edge drawn in hundreds of steps, in as few as keep its shape.
function thinned(ring: P2[], h: number, least: number): P2[] {
  const n = ring.length;
  const turn = ring.map((p, i) => { const [a, b] = [ring[(i + n - 1) % n], ring[(i + 1) % n]]; const t = Math.atan2(b[1] - p[1], b[0] - p[0]) - Math.atan2(p[1] - a[1], p[0] - a[0]); return Math.abs(Math.atan2(Math.sin(t), Math.cos(t))); });
  const sharpest = turn.reduce((best, one, i) => (one > turn[best] + 1e-9 ? i : best), 0);
  const kept: P2[] = [ring[sharpest]];
  let [long, bent] = [0, 0];
  for (let k = 1; k <= n; k += 1) {
    const [i, before] = [(sharpest + k) % n, (sharpest + k - 1) % n];
    const step = far(ring[before], ring[i]);
    const steps = Math.max(1, Math.ceil(step / h - 0.01));
    if (steps > 1) { if (long > least) kept.push(ring[before]); for (let j = 1; j < steps; j += 1) kept.push([ring[before][0] + ((ring[i][0] - ring[before][0]) * j) / steps, ring[before][1] + ((ring[i][1] - ring[before][1]) * j) / steps]); [long, bent] = [step / steps, 0]; } else long += step;
    if (k === n) break;
    bent += turn[i];
    if (turn[i] > 0.5 ? long > least * 0.4 : long + far(ring[i], ring[(i + 1) % n]) > h || (bent > 0.5 && long >= least)) { kept.push(ring[i]); [long, bent] = [0, 0]; }
  }
  if (kept.length > 3 && far(kept[0], kept[kept.length - 1]) < least * 0.4) kept.pop();
  return kept.length > 2 ? kept : ring;
}

export function meshOf(rings: P2[][], h: number, seeds: P2[] = [], most = 2500): Mesh {
  const least = h / 8;
  const edges = rings.map((ring) => thinned(ring, h, least));
  const all = edges.flat();
  const [lo, hi] = [0, 1].map((k) => (k ? Math.max : Math.min)).map((of) => [0, 1].map((k) => of(...all.map((p) => p[k])))) as [P2, P2];
  const [mx, my, big] = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, far(lo, hi) * 20];
  const points: P2[] = [[mx - big, my - big], [mx + big, my - big], [mx, my + big]];
  const ring = [-1, -1, -1];
  // Points on a perfect grid have more than one right answer, so each is moved by a hair.
  const hair = (i: number): P2 => [Math.sin(i * 12.9898) * h * 1e-6, Math.sin(i * 78.233) * h * 1e-6];
  const circle = (v: [number, number, number]): T => {
    const [[ax, ay], [bx, by], [cx, cy]] = v.map((i) => { const j = hair(i); return [points[i][0] + j[0], points[i][1] + j[1]]; });
    const [dx, dy, ex, ey] = [bx - ax, by - ay, cx - ax, cy - ay];
    const d = 2 * (dx * ey - dy * ex);
    const [p, q] = [dx * dx + dy * dy, ex * ex + ey * ey];
    const [x, y] = [(ey * p - dy * q) / d, (dx * q - ex * p) / d];
    return { v, x: ax + x, y: ay + y, r2: x * x + y * y };
  };
  let tris: T[] = [circle([0, 1, 2])];
  const put = (p: P2, on: number): number => {
    const n = points.length;
    points.push(p); ring.push(on);
    const j = hair(n);
    const rim = new Map<string, [number, number]>();
    const left: T[] = [];
    for (const one of tris) {
      if ((p[0] + j[0] - one.x) ** 2 + (p[1] + j[1] - one.y) ** 2 >= one.r2) { left.push(one); continue; }
      for (let k = 0; k < 3; k += 1) { const [a, b] = [one.v[k], one.v[(k + 1) % 3]]; if (!rim.delete(`${b},${a}`)) rim.set(`${a},${b}`, [a, b]); }
    }
    for (const [a, b] of rim.values()) left.push(circle([a, b, n]));
    tris = left;
    return n;
  };
  let lines: { a: number; b: number; ring: number }[] = [];
  edges.forEach((edge, r) => { const ids = edge.map((p) => put(p, r)); ids.forEach((a, i) => lines.push({ a, b: ids[(i + 1) % ids.length], ring: r })); });
  const split = (i: number) => { const { a, b, ring: r } = lines[i]; const n = put([(points[a][0] + points[b][0]) / 2, (points[a][1] + points[b][1]) / 2], r); lines.splice(i, 1, { a, b: n, ring: r }, { a: n, b, ring: r }); };
  const crowds = (p: P2, { a, b }: { a: number; b: number }) => (points[a][0] - p[0]) * (points[b][0] - p[0]) + (points[a][1] - p[1]) * (points[b][1] - p[1]) < -1e-9;
  const shortest = least / 6;
  for (const p of seeds) if (insideOf(edges, p) && points.every((q) => far(p, q) > least / 2) && !lines.some((line) => crowds(p, line) && far(points[line.a], points[line.b]) > 0 && offLine(p, points[line.a], points[line.b]) < least / 2)) put(p, -1);
  // Every line of the edge has to be a side of a triangle.
  const whole = () => { for (let go = 0; go < 60; go += 1) { const has = new Set(tris.flatMap(({ v }) => [0, 1, 2].flatMap((k) => [`${v[k]},${v[(k + 1) % 3]}`, `${v[(k + 1) % 3]},${v[k]}`]))); const lost = lines.findIndex(({ a, b }) => !has.has(`${a},${b}`) && far(points[a], points[b]) > shortest); if (lost < 0) return; split(lost); } };
  whole();
  const middle = ({ v }: T): P2 => [0, 1].map((k) => (points[v[0]][k] + points[v[1]][k] + points[v[2]][k]) / 3) as P2;
  const real = (one: T) => { if (one.in === undefined) one.in = one.v.every((n) => n > 2) && insideOf(edges, middle(one)); return one.in; };
  const tried = new Set<string>();
  while (points.length < most) {
    let worst: T | null = null;
    let score = 1;
    for (const one of tris) {
      if (!real(one) || tried.has(one.v.join())) continue;
      const short = Math.min(...[0, 1, 2].map((k) => far(points[one.v[k]], points[one.v[(k + 1) % 3]])));
      const r = Math.sqrt(one.r2);
      const bad = Math.max(r / (h * 0.68), short > least * 0.6 ? r / short / 1.35 : 0);
      if (bad > score) { score = bad; worst = one; }
    }
    if (!worst) break;
    tried.add(worst.v.join());
    const p: P2 = [worst.x, worst.y];
    const hit = lines.findIndex((line) => crowds(p, line) && far(points[line.a], points[line.b]) > shortest * 4);
    if (hit >= 0) { tried.delete(worst.v.join()); split(hit); whole(); } else if (insideOf(edges, p)) put(p, -1);
  }
  const good = tris.filter(real).map(({ v }): [number, number, number] => { const [a, b, c] = v.map((i) => points[i]); return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0 ? v : [v[0], v[2], v[1]]; }).filter((v) => { const [a, b, c] = v.map((i) => points[i]); return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 1e-4 * h * h * 1e-2; });
  const used = [...new Set(good.flat())].sort((a, b) => a - b);
  const now = new Map(used.map((n, i) => [n, i]));
  return { points: used.map((n) => points[n]), ring: used.map((n) => ring[n]), tris: good.map((v) => v.map((n) => now.get(n)!) as [number, number, number]) };
}
function offLine([x, y]: P2, [a, b]: P2, [c, d]: P2) { const [ux, uy] = [c - a, d - b]; const k = Math.max(0, Math.min(1, ((x - a) * ux + (y - b) * uy) / (ux * ux + uy * uy || 1))); return Math.hypot(a + ux * k - x, b + uy * k - y); }
