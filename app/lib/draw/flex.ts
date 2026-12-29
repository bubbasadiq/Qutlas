// A flat sheet told to curve: rows of cuts leave thin strips between them, and every strip twists a little. Together they bend like cloth, in one direction only.
// How far each strip can twist decides how tight it goes, so the cuts are worked out from the curve that was asked for.
import type { Made, Params, Side } from './forms.ts';
import { volumeOf } from './forms.ts';
import type { Loop } from './shapes.ts';
import { isMetal, stuff, type Stuff } from './stuff.ts';

// d: across the inside of the curve. deg: how far round. a, b: plain sheet before and after it. long: along the curve's own line.
// web: the strip between two rows. slit: how long each cut is. gap: what is left between two cuts in a row. cut: how wide the cut itself is.
export type Cuts = { web: number; slit: number; gap: number; cut: number };
const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
export const flexible: Stuff[] = ['plywood', 'mdf', 'wood', 'acrylic', 'steel', 'stainless', 'aluminium', 'brass', 'copper'];
export const mostCuts = 1200;

// Thin ply and board are sold for this, though nobody makes a shelf of them.
export const sheetsFor = (m: Stuff) => [...(m === 'plywood' || m === 'mdf' ? [3] : []), ...stuff[m].sheet.filter((t) => t <= 25)];
export const sheetFor = (m: Stuff, t: number) => { const all = sheetsFor(m); return all.find((one) => one >= t - 0.01) ?? all[all.length - 1]; };

// Resistance to twisting, and the shear a strip may work at, N/mm2. These are careful handbook figures for the grades most often sold, and not yet measured by us.
// springs: how much further it can go and still hold the curve, for metals that take a set instead of cracking.
const twist: Partial<Record<Stuff, { G: number; tau: number; springs: number }>> = {
  plywood: { G: 600, tau: 6, springs: 1 }, mdf: { G: 800, tau: 5, springs: 1 }, wood: { G: 700, tau: 3, springs: 1 }, acrylic: { G: 1150, tau: 14, springs: 1 },
  steel: { G: 79000, tau: 120, springs: 4 }, stainless: { G: 77000, tau: 120, springs: 4 }, aluminium: { G: 26000, tau: 75, springs: 3 }, brass: { G: 37000, tau: 90, springs: 3 }, copper: { G: 44000, tau: 60, springs: 4 },
};
// A narrow bar twisted: how stiff it is, and where it is worked hardest. small and big are its two sides.
const bar = (small: number, big: number) => { const k = small / big; return { stiff: (1 / 3) * (1 - 0.63 * k * (1 - k ** 4 / 12)), hard: 1 / (3 + 1.8 * k) }; };

export type Layout = { arc: number; width: number; rows: number; web: number; pitch: number; n: number; step: number; gap: number; cut: number; count: number };
// Where every cut goes. The strips are evened out so the rows fill the curve exactly, and the cuts so they fill its length.
export function layoutOf({ d, deg, long, a, b, t, web, slit, gap, cut }: Params): Layout {
  const arc = ((d / 2 + t / 2) * deg * Math.PI) / 180;
  const rows = Math.max(2, Math.round((arc + web) / (web + cut)));
  const strip = Math.max(0.2, (arc - rows * cut) / (rows - 1));
  const bridge = Math.min(gap, long / 3);
  const n = Math.max(1, Math.round((long - bridge) / (slit + bridge)));
  return { arc, width: a + arc + b, rows, web: strip, pitch: strip + cut, n, step: (long - bridge) / n, gap: bridge, cut, count: Math.ceil(rows / 2) * (n + 1) + Math.floor(rows / 2) * n };
}

export type Flexing = { r: number; ok: boolean; why: 'twist' | 'closed' | ''; holds: number; sets: boolean; pull: number }; // r: the tightest inside curve these cuts reach. sets: it stays curved by itself. pull: newtons at the edge to hold it there
export function flexing(p: Params, m: Stuff): Flexing {
  const { G, tau, springs } = twist[m] ?? twist.plywood!;
  const { rows, web, pitch, n, step, gap, cut } = layoutOf(p);
  const [small, big] = [Math.min(web, p.t), Math.max(web, p.t)];
  const { stiff, hard } = bar(small, big);
  const free = Math.max(1, step / 2 - gap); // the length of strip that twists, from one bridge to the next row's
  const gives = (tau * hard * free) / (stiff * G * small); // radians in each strip, before it is worked too hard
  const shut = (2 * cut) / p.t; // and before the cut closes up on the inside
  const each = (p.deg * Math.PI) / 180 / (rows - 1);
  const most = Math.min(gives * springs, shut);
  const tight = Math.max(0, pitch / most - p.t / 2);
  const torque = n * 2 * stiff * G * big * small ** 3 * (Math.min(each, gives) / free);
  return { r: tight, ok: each <= most * 1.001, why: each <= most * 1.001 ? '' : gives * springs < shut ? 'twist' : 'closed', holds: most / each, sets: isMetal(m) && each > gives, pull: torque / Math.max(20, p.b || p.a || 20) };
}

// The cuts that let this sheet make this curve with room to spare, keeping it as strong as it can be. Null if none do.
export const cutWide = (m: Stuff, t: number) => (isMetal(m) || m === 'acrylic' || t <= 9 ? 0.4 : 3); // a laser, or a router in thick board
const kept = new Map<string, Cuts | null>();
export function cutsFor(p: Params, m: Stuff): Cuts | null {
  const key = `${m}|${p.d}|${p.deg}|${p.long}|${p.t}`;
  let got = kept.get(key);
  if (got === undefined) { if (kept.size > 400) kept.clear(); got = search(p, m); kept.set(key, got); }
  return got;
}
const roomy = 1.25; // how much further than asked it has to be able to go
const leastWeb = (m: Stuff, t: number) => Math.max(2, isMetal(m) ? t : t * 0.6);
const gapFor = (m: Stuff, t: number) => r1(isMetal(m) ? Math.max(3, t * 1.5) : Math.max(4, t));
// The softest cuts there are, drawn when no pattern makes the curve, so there is still something to look at and put right.
const softest = (p: Params, m: Stuff): Cuts => { const gap = gapFor(m, p.t); const arc = ((p.d + p.t) * p.deg * Math.PI) / 360; const slit = Math.max(12, Math.min(isMetal(m) ? 200 : 120, p.long - 2 * gap)); const across = mostCuts / 1.1 / Math.max(1, p.long / (slit + gap) + 0.5); return { web: Math.max(leastWeb(m, p.t), arc / across), slit, gap, cut: 3 > leastWeb(m, p.t) ? cutWide(m, p.t) : 3 }; };
function search(p: Params, m: Stuff): Cuts | null {
  const least = leastWeb(m, p.t);
  const gap = gapFor(m, p.t);
  const most = Math.min(isMetal(m) ? 200 : 120, p.long - 2 * gap);
  let best: (Cuts & { score: number }) | null = null;
  for (const cut of [...new Set([cutWide(m, p.t), 0.8, 1.5, 3])].filter((one) => one >= cutWide(m, p.t))) {
    for (let web = least; web <= Math.max(least, 12); web += 0.5) for (let slit = Math.max(12, 4 * gap); slit <= Math.max(most, 12); slit += 4) {
      const tried = { web: r1(web), slit, gap, cut };
      const full = { ...p, ...tried };
      if (layoutOf(full).count > mostCuts || flexing(full, m).holds < roomy) continue;
      const facet = p.deg / (layoutOf(full).rows - 1); // each strip stays flat, so too few of them make corners of the curve
      const score = web * 3 - slit * 0.35 - Math.max(0, facet - 4) * 12; // wide strips and short cuts leave more to carry a load
      if (!best || score > best.score) best = { ...tried, score };
    }
    if (best) break;
  }
  if (!best) return null;
  const { web, slit, cut } = best;
  return { web, slit, gap, cut };
}
// The nearest curve it can make, if it cannot make this one.
export function reachable(p: Params, m: Stuff): number | null {
  for (let d = p.d; d <= 6000; d = Math.ceil((d * 1.12 + 1) / 5) * 5) if (cutsFor({ ...p, d }, m)) return d;
  return null;
}
export const madeFrom = (m?: Stuff): Stuff => (m && flexible.includes(m) ? m : 'plywood');
// The sizes asked for, with the cuts that go with them.
export const withCuts = (p: Params, m?: Stuff): Params => { const own = madeFrom(m); return { ...p, ...(cutsFor(p, own) ?? softest(p, own)) }; };

// ---- its shape
type Grid = { us: number[]; vs: number[]; full: (i: number, j: number) => boolean };
function gridOf(p: Params, coarse = false): Grid {
  const { arc, width, rows, pitch, n, step, gap, cut } = layoutOf(p);
  const us = [0, ...(p.a > 0.01 ? [p.a] : [])];
  const open = new Map<number, number>(); // which column of cells is which row of cuts
  for (let i = 0; i < rows; i += 1) { const from = p.a + i * pitch; if (i || p.a <= 0.01) { if (from > us[us.length - 1] + 1e-6) us.push(from); } open.set(us.length - 1, i); us.push(from + cut); }
  const end = p.a + arc;
  us[us.length - 1] = end;
  if (p.b > 0.01) us.push(width);
  if (coarse) return { us, vs: [0, p.long], full: () => true };
  const vs = [...new Set([0, p.long, ...Array.from({ length: n + 1 }, (_, k) => [k * step, k * step + gap]).flat(), ...Array.from({ length: n }, (_, k) => [(k + 0.5) * step, (k + 0.5) * step + gap]).flat()].map((v) => Math.round(Math.min(p.long, v) * 1e4) / 1e4))].sort((x, y) => x - y);
  const inBridge = (row: number, v: number) => { const x = (((v - (row % 2 ? 0 : step / 2)) % step) + step) % step; return x < gap && !(row % 2 === 0 && (v < step / 2 || v > p.long - step / 2 + 1e-6)); };
  return { us, vs, full: (i, j) => { const row = open.get(i); return row === undefined || inBridge(row, (vs[j] + vs[j + 1]) / 2); } };
}
// A place in the flat sheet, once it is curved. s: 0 on the inside, 1 on the outside.
function bentAt(p: Params): (u: number, s: number) => [number, number] {
  const { arc } = layoutOf(p);
  const [inside, turn] = [p.d / 2, (p.deg * Math.PI) / 180];
  return (u, s) => {
    const r = inside + p.t * s;
    if (u <= p.a) return [u - p.a, inside - r];
    const w = Math.min(1, (u - p.a) / (arc || 1)) * turn;
    const past = Math.max(0, u - p.a - arc);
    return [r * Math.sin(w) + past * Math.cos(w), inside - r * Math.cos(w) + past * Math.sin(w)];
  };
}
function solidFrom({ us, vs, full }: Grid, at: (u: number, s: number) => [number, number]): Made {
  const points: number[] = [];
  const faces: number[][] = [];
  const ids = new Map<number, number>();
  const id = (i: number, j: number, s: 0 | 1) => { const key = (i * (vs.length + 1) + j) * 2 + s; let got = ids.get(key); if (got === undefined) { got = points.length / 3; const [x, y] = at(us[i], s); points.push(x, y, vs[j]); ids.set(key, got); } return got; };
  const has = (i: number, j: number) => i >= 0 && j >= 0 && i < us.length - 1 && j < vs.length - 1 && full(i, j);
  const quad = (a: number, b: number, c: number, d: number) => faces.push([a, b, c], [a, c, d]);
  for (let i = 0; i < us.length - 1; i += 1) for (let j = 0; j < vs.length - 1; j += 1) {
    if (!full(i, j)) continue;
    quad(id(i, j, 0), id(i + 1, j, 0), id(i + 1, j + 1, 0), id(i, j + 1, 0));
    quad(id(i, j, 1), id(i, j + 1, 1), id(i + 1, j + 1, 1), id(i + 1, j, 1));
    if (!has(i - 1, j)) quad(id(i, j, 0), id(i, j + 1, 0), id(i, j + 1, 1), id(i, j, 1));
    if (!has(i + 1, j)) quad(id(i + 1, j, 0), id(i + 1, j, 1), id(i + 1, j + 1, 1), id(i + 1, j + 1, 0));
    if (!has(i, j - 1)) quad(id(i, j, 0), id(i, j, 1), id(i + 1, j, 1), id(i + 1, j, 0));
    if (!has(i, j + 1)) quad(id(i, j + 1, 0), id(i + 1, j + 1, 0), id(i + 1, j + 1, 1), id(i, j + 1, 1));
  }
  const made = { points, faces };
  return volumeOf(made) < 0 ? { points, faces: faces.map((face) => [...face].reverse()) } : made;
}
// The outline and every opening, following the edges between what stays and what goes.
function loopsFrom({ us, vs, full }: Grid): Loop[] {
  const has = (i: number, j: number) => i >= 0 && j >= 0 && i < us.length - 1 && j < vs.length - 1 && full(i, j);
  const next = new Map<string, [number, number]>();
  const edge = (i: number, j: number, k: number, l: number) => next.set(`${i},${j}`, [k, l]);
  for (let i = 0; i < us.length - 1; i += 1) for (let j = 0; j < vs.length - 1; j += 1) {
    if (!full(i, j)) continue;
    if (!has(i, j - 1)) edge(i, j, i + 1, j);
    if (!has(i + 1, j)) edge(i + 1, j, i + 1, j + 1);
    if (!has(i, j + 1)) edge(i + 1, j + 1, i, j + 1);
    if (!has(i - 1, j)) edge(i, j + 1, i, j);
  }
  const out: Loop[] = [];
  while (next.size) {
    const [start] = next.keys();
    const ring: [number, number][] = [];
    for (let key = start; next.has(key);) { const [i, j] = key.split(',').map(Number); ring.push([us[i], vs[j]]); const [k, l] = next.get(key)!; next.delete(key); key = `${k},${l}`; }
    out.push(ring.filter((q, i) => { const [a, c] = [ring[(i - 1 + ring.length) % ring.length], ring[(i + 1) % ring.length]]; return Math.abs((q[0] - a[0]) * (c[1] - q[1]) - (q[1] - a[1]) * (c[0] - q[0])) > 1e-9; }));
  }
  return out.sort((x, y) => size(y) - size(x));
}
const size = (loop: Loop) => { const xs = loop.map(([x]) => x); const ys = loop.map(([, y]) => y); return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)); };

export type Flexed = { made: Made; width: number; height: number; loops?: Loop[]; slits?: [number, number, number, number][]; mm3: number; count: number; words: string };
export function flexed(p: Params): Flexed {
  const lay = layoutOf(p);
  const many = lay.count > mostCuts; // too many to draw, and to cut
  const grid = gridOf(p, many);
  const made = solidFrom(grid, bentAt(p));
  // A laser follows a thin cut once, down its middle. Anything wider is cut round.
  const thin = p.cut <= 1;
  const cuts: [number, number, number, number][] = [];
  if (thin && !many) for (let row = 0; row < lay.rows; row += 1) {
    const x = r2(p.a + row * lay.pitch + lay.cut / 2);
    const gaps = row % 2 ? Array.from({ length: lay.n + 1 }, (_, k) => k * lay.step) : Array.from({ length: lay.n }, (_, k) => (k + 0.5) * lay.step);
    let from = 0;
    for (const at of gaps) { if (at - from > 0.5) cuts.push([x, r2(from), x, r2(at)]); from = at + lay.gap; }
    if (p.long - from > 0.5) cuts.push([x, r2(from), x, r2(p.long)]);
  }
  return { made, width: lay.width, height: p.long, ...(thin ? { slits: cuts } : { loops: loopsFrom(grid) }), mm3: Math.abs(volumeOf(made)), count: lay.count, words: `cut to curve, ${r1(p.d / 2)}mm inside, ${r1(p.deg)} degrees, ${lay.rows} rows of cuts ${r1(lay.step - lay.gap)}mm long, ${r1(lay.web)}mm apart` };
}
export const flexAt = (p: Params, u: number, s: number): [number, number] => bentAt(p)(u, s);
// The two flat ends, along the middle of the sheet. A hole can go in these.
export function endsOf(p: Params): Side[] {
  const { arc } = layoutOf(p);
  const turn = (p.deg * Math.PI) / 180;
  return [...(p.a > 0 ? [{ from: flexAt(p, 0, 0.5), way: [1, 0] as [number, number], run: p.a, at: 0 }] : []), ...(p.b > 0 ? [{ from: flexAt(p, p.a + arc, 0.5), way: [Math.cos(turn), Math.sin(turn)] as [number, number], run: p.b, at: p.a + arc }] : [])];
}
// Whether one flat end runs into the other, once it has come most of the way round.
export function meets(p: Params): boolean {
  if (p.deg <= 180 || !p.a || !p.b) return false;
  const [x, y] = flexAt(p, p.a + layoutOf(p).arc, 0.5);
  const y0 = flexAt(p, p.a, 0.5)[1];
  const [c, s] = [Math.cos((p.deg * Math.PI) / 180), Math.sin((p.deg * Math.PI) / 180)];
  const k = (y0 - y) / s;
  return s < -1e-6 && k >= 0 && k <= p.b + p.t && x + c * k <= p.t && x + c * k >= -p.a - p.t;
}
