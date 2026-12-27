// Opens a cutting file (DXF) from another program as an outline that can be worked on. Lines and arcs that meet are joined into closed shapes, and arcs stay arcs.
import { refit, type Node } from './outline.ts';
import { inLoop, type Loop } from './shapes.ts';

type P = [number, number];
type Run = { a: P; b: P; bow: number }; // bow: 0 straight, 1 a half circle anticlockwise
export type Opened = { path: Node[][]; w: number; h: number; open: number }; // open: runs that did not close into a shape
const units: Record<number, number> = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 };
const rad = Math.PI / 180;

export function fromDxf(text: string): Opened | null {
  const lines = text.split(/\r\n|\r|\n/);
  const pairs: [number, string][] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) { const code = Number(lines[i]); if (!Number.isFinite(code)) return null; pairs.push([code, lines[i + 1].trim()]); }
  let scale = 1;
  const at = pairs.findIndex(([code, value]) => code === 9 && value === '$INSUNITS');
  if (at >= 0) scale = units[Number(pairs[at + 1]?.[1])] ?? 1;
  const start = pairs.findIndex(([code, value], i) => code === 2 && value === 'ENTITIES' && pairs[i - 1]?.[1] === 'SECTION');
  if (start < 0) return null;
  type Thing = { kind: string; codes: [number, string][] };
  const things: Thing[] = [];
  for (const [code, value] of pairs.slice(start + 1)) { if (code === 0) { if (value === 'ENDSEC') break; things.push({ kind: value, codes: [] }); } else things[things.length - 1]?.codes.push([code, value]); }
  const runs: Run[] = [];
  const loops: Run[][] = [];
  const get = (thing: Thing, code: number, other = 0) => { const found = thing.codes.find(([one]) => one === code); return found ? Number(found[1]) : other; };
  const chain = (points: { p: P; bulge: number }[], closed: boolean) => { const list = points.map(({ p, bulge }, i): Run => ({ a: p, b: points[(i + 1) % points.length].p, bow: bulge })); if (closed) loops.push(list); else runs.push(...list.slice(0, -1)); };
  const side = (thing: Thing) => (get(thing, 230, 1) < 0 ? -1 : 1); // some programs turn arcs over
  for (let i = 0; i < things.length; i += 1) {
    const thing = things[i];
    if (get(thing, 67) === 1) continue; // on a paper sheet, not in the drawing
    const p = (x: number, y: number): P => [get(thing, x) * scale, get(thing, y) * scale];
    if (/^(BEND|NOTE)$/i.test(thing.codes.find(([code]) => code === 8)?.[1] ?? '')) continue;
    if (thing.kind === 'LINE') runs.push({ a: p(10, 20), b: p(11, 21), bow: 0 });
    else if (thing.kind === 'CIRCLE') { const [[x, y], r] = [p(10, 20), get(thing, 40) * scale]; const cx = x * side(thing); chain([[cx + r, y], [cx, y + r], [cx - r, y], [cx, y - r]].map((one) => ({ p: one as P, bulge: Math.tan(Math.PI / 8) })), true); }
    else if (thing.kind === 'ARC') {
      const [[x, y], r, from, to] = [p(10, 20), get(thing, 40) * scale, get(thing, 50) * rad, get(thing, 51) * rad];
      const sweep = (((to - from) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) || 2 * Math.PI;
      const n = Math.ceil(sweep / (Math.PI / 2) - 1e-6);
      const flip = side(thing);
      const spot = (k: number): P => [(x + r * Math.cos(from + (sweep * k) / n)) * flip, y + r * Math.sin(from + (sweep * k) / n)];
      for (let k = 0; k < n; k += 1) runs.push({ a: spot(k), b: spot(k + 1), bow: Math.tan(sweep / n / 4) * flip });
    } else if (thing.kind === 'LWPOLYLINE') {
      const points: { p: P; bulge: number }[] = [];
      for (const [code, value] of thing.codes) { const n = Number(value); if (code === 10) points.push({ p: [n * scale, 0], bulge: 0 }); else if (code === 20 && points.length) points[points.length - 1].p[1] = n * scale; else if (code === 42 && points.length) points[points.length - 1].bulge = n; }
      if (points.length > 1) chain(points, Boolean(get(thing, 70) & 1));
    } else if (thing.kind === 'POLYLINE') {
      const points: { p: P; bulge: number }[] = [];
      for (i += 1; i < things.length && things[i].kind === 'VERTEX'; i += 1) points.push({ p: [get(things[i], 10) * scale, get(things[i], 20) * scale], bulge: get(things[i], 42) });
      if (points.length > 1) chain(points, Boolean(get(thing, 70) & 1));
    } else if (thing.kind === 'ELLIPSE') {
      const [[x, y], [mx, my], k, from, to] = [p(10, 20), p(11, 21), get(thing, 40), get(thing, 41), get(thing, 42, 2 * Math.PI)];
      const whole = to - from > 2 * Math.PI - 0.001;
      const n = Math.max(8, Math.ceil(((to - from) / (2 * Math.PI)) * 72));
      const points = Array.from({ length: whole ? n : n + 1 }, (_, j) => { const a = from + ((to - from) * j) / n; return { p: [x + mx * Math.cos(a) - my * k * Math.sin(a), y + my * Math.cos(a) + mx * k * Math.sin(a)] as P, bulge: 0 }; });
      chain(points, whole);
    } else if (thing.kind === 'SPLINE') {
      const degree = get(thing, 71, 3);
      const knots = thing.codes.filter(([code]) => code === 40).map(([, value]) => Number(value));
      const xs = thing.codes.filter(([code]) => code === 10).map(([, value]) => Number(value) * scale);
      const ys = thing.codes.filter(([code]) => code === 20).map(([, value]) => Number(value) * scale);
      const weights = thing.codes.filter(([code]) => code === 41).map(([, value]) => Number(value));
      if (xs.length <= degree || knots.length < xs.length + degree + 1) continue;
      const [u0, u1] = [knots[degree], knots[xs.length]];
      const n = Math.max(12, xs.length * 8);
      const points = Array.from({ length: n + 1 }, (_, j) => ({ p: splineAt(u0 + ((u1 - u0) * j) / n, degree, knots, xs, ys, weights), bulge: 0 }));
      const [a, b] = [points[0].p, points[n].p];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05) chain(points.slice(0, -1), true); else chain(points, false);
    }
  }
  return gather(loops, runs);
}
function splineAt(u: number, degree: number, knots: number[], xs: number[], ys: number[], weights: number[]): P {
  let k = degree;
  while (k < xs.length - 1 && u >= knots[k + 1]) k += 1;
  const d = Array.from({ length: degree + 1 }, (_, j) => { const i = j + k - degree; const w = weights[i] ?? 1; return [xs[i] * w, ys[i] * w, w]; });
  for (let r = 1; r <= degree; r += 1) for (let j = degree; j >= r; j -= 1) { const i = j + k - degree; const a = (u - knots[i]) / (knots[i + degree - r + 1] - knots[i] || 1); d[j] = d[j].map((n, c) => (1 - a) * d[j - 1][c] + a * n); }
  return [d[degree][0] / d[degree][2], d[degree][1] / d[degree][2]];
}

// Loose runs joined end to end, then everything as one outline in its own box.
export function gather(loops: Run[][], loose: Run[]): Opened | null {
  const left = loose.filter(({ a, b }) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-4);
  let open = 0;
  const near = (p: P, q: P) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.2;
  while (left.length) {
    const line = [left.pop()!];
    for (let grew = true; grew;) {
      grew = false;
      const end = line[line.length - 1].b;
      if (line.length > 1 && near(end, line[0].a)) break;
      const i = left.findIndex((run) => near(run.a, end) || near(run.b, end));
      if (i >= 0) { const [run] = left.splice(i, 1); line.push(near(run.a, end) ? run : { a: run.b, b: run.a, bow: -run.bow }); grew = true; }
    }
    if (line.length > 1 && near(line[line.length - 1].b, line[0].a)) loops.push(line); else open += line.length;
  }
  if (!loops.length) return null;
  // Inside out: an opening goes the other way round, but the outline works either way, so only repeats are dropped.
  const seen = new Set<string>();
  const kept = loops.filter((loop) => { const key = loop.map(({ a }) => a.map((n) => n.toFixed(2)).join()).sort().join(';'); return !seen.has(key) && seen.add(key); }).slice(0, 190);
  const nodes = kept.map((loop) => loop.map(({ a, bow }): Node => [a[0], a[1], bow, 0]));
  const { path, w, h } = refit(nodes, 1, 1);
  return { path, w, h, open };
}
// Several separate outlines in one file, each with its own openings.
export function apart({ path, w, h }: Opened): (Opened & { x: number; y: number })[] { // x, y: where its lower left was
  const loops = path.map((nodes): Loop => nodes.map(([x, y]) => [x * w, y * h]));
  const depth = loops.map((loop, i) => loops.filter((other, j) => i !== j && inLoop(loop[0], other)).length);
  return path.flatMap((nodes, i) => { if (depth[i] % 2) return []; const own = [nodes, ...path.filter((_, j) => depth[j] === depth[i] + 1 && inLoop(loops[j][0], loops[i]))].map((one) => one.map(([x, y, bow, corner]): Node => [x * w, y * h, bow, corner])); const made = refit(own, 1, 1); return [{ ...made, x: made.dx, y: made.dy, open: 0 }]; });
}
