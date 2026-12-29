// A solid skin with a lattice inside it, for pieces that are 3D printed: most of the strength for a good deal less of the weight.
// The lattice is a sum, not a drawing: at any place it says how far that place is from the nearest strand of it.
import { isMetal, type Stuff } from './stuff.ts';
import type { Mesh } from './kernel.ts';

// wall: the solid skin. cell: how far before the pattern repeats. web: how thick its strands are. drain: how wide the holes underneath are, 0 for none.
export type CoreKind = 'gyroid' | 'struts';
export type Core = { kind: CoreKind; wall: number; cell: number; web: number; drain: number };
export const coreNames: Record<CoreKind, string> = { gyroid: 'Gyroid', struts: 'Struts' };
export const printable: Stuff[] = ['printed', 'aluminium', 'stainless', 'steel'];
export const mostCells = 400;

// The finest a printer makes well: two passes of an ordinary nozzle, or a laser in metal powder.
export const finest = (m: Stuff) => (isMetal(m) ? { wall: 0.8, web: 0.4, cell: 4, drain: 3 } : { wall: 1.2, web: 0.8, cell: 6, drain: 4 });
const r1 = (n: number) => Math.round(n * 10) / 10;
export function coreFor(size: [number, number, number], m: Stuff, kind: CoreKind = 'gyroid'): Core {
  const least = finest(m);
  const slim = Math.min(...size);
  const wall = Math.max(least.wall, Math.min(4, r1(slim * 0.05)));
  const inner = size.reduce((all, n) => all * Math.max(1, n - 2 * wall), 1);
  const cell = Math.max(least.cell, Math.ceil(Math.min((slim - 2 * wall) / 2.5, 40)), Math.ceil(Math.cbrt(inner / (mostCells * 0.6))));
  return { kind, wall, cell, web: Math.max(least.web, r1(cell * (kind === 'gyroid' ? 0.09 : 0.16))), drain: least.drain };
}

// Straight lines between places on a grid cut across the curves of a gyroid, which leaves its walls about this much too thick. Asked for that much thinner, they come out right.
const trim = 0.86;
// How many cells there are inside, about.
export const cellsIn = (core: Core, mm3: number, mm2: number) => (mm3 * insideShare(mm3, mm2, core.wall)) / core.cell ** 3;

// How deep into a gap in the lattice a place is, in mm. Less than nothing inside a strand. A gyroid has two sets of gaps that never meet, one on each side of it.
export const gapsOf = ({ kind }: Core): (1 | -1)[] => (kind === 'gyroid' ? [1, -1] : [1]);
export function gapAt({ kind, cell, web }: Core, side: 1 | -1, built = false): (x: number, y: number, z: number) => number {
  const k = (2 * Math.PI) / cell;
  if (kind === 'gyroid') return (x, y, z) => (side * (Math.sin(k * x) * Math.cos(k * y) + Math.sin(k * y) * Math.cos(k * z) + Math.sin(k * z) * Math.cos(k * x))) / (1.5 * k) - (web / 2) * (built ? trim : 1);
  const fold = (n: number) => { const a = n / cell; return Math.abs(a - Math.round(a)) * cell; }; // from the middle of a cell, out to half of one
  return (x, y, z) => {
    const [a, b, c] = [fold(x), fold(y), fold(z)];
    const on = (a + b + c) / 3;
    const [p, q, r] = [cell / 2 - a, cell / 2 - b, cell / 2 - c];
    return Math.sqrt(Math.min((a - on) ** 2 + (b - on) ** 2 + (c - on) ** 2, p * p + q * q, q * q + r * r, p * p + r * r)) - web / 2; // the four long slopes, and the edges
  };
}
// How much of the inside is solid, from 0 to 1.
const counted = new Map<string, number>();
export function fullness(core: Core): number {
  const key = `${core.kind}|${core.web / core.cell}`;
  let got = counted.get(key);
  if (got === undefined) {
    const n = 26;
    const gaps = gapsOf(core).map((side) => gapAt(core, side));
    let open = 0;
    for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) for (let l = 0; l < n; l += 1) { const [x, y, z] = [i, j, l].map((m) => ((m + 0.5) / n) * core.cell); if (gaps.some((gap) => gap(x, y, z) > 0)) open += 1; }
    counted.set(key, got = 1 - open / n ** 3);
  }
  return got;
}
// How stiff and how strong the inside is beside solid, by how full it is. The usual sums for these patterns, on the careful side, and not yet measured by us.
export function softened(core: Core): { E: number; allow: number } {
  const d = fullness(core);
  return core.kind === 'gyroid' ? { E: Math.min(1, 0.5 * d ** 1.5 + 0.5 * d ** 4), allow: Math.min(1, 0.4 * d ** 1.5 + 0.6 * d ** 4) } : { E: Math.min(1, 0.3 * d ** 2 + 0.7 * d ** 5), allow: Math.min(1, 0.25 * d ** 1.5 + 0.75 * d ** 5) };
}
// How much of a piece is left inside its skin. Right for a ball and for a cube, and close for what lies between.
export const insideShare = (mm3: number, mm2: number, wall: number) => Math.max(0, 1 - (mm2 * wall) / (3 * mm3)) ** 3;
export const coreShare = (core: Core, mm3: number, mm2: number) => 1 - insideShare(mm3, mm2, core.wall) * (1 - fullness(core)); // of the solid weight
export const coreWords = (core: Core) => `${core.kind === 'gyroid' ? 'gyroid' : 'strut'} lattice inside, ${core.wall}mm skin, ${core.cell}mm cells, strands ${core.web}mm${core.drain ? `, ${core.drain}mm openings underneath to empty it` : ''}`;

// ---- how far every place in a solid is from its skin, up to `reach`, kept on a grid
export type Depths = { at: (x: number, y: number, z: number) => number; lo: [number, number, number]; hi: [number, number, number] }; // less than nothing outside
export function depthsIn({ points: P, triangles: T }: Mesh, reach: number, step: number): Depths {
  const lo: [number, number, number] = [Infinity, Infinity, Infinity];
  const hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 1) { const k = i % 3; if (P[i] < lo[k]) lo[k] = P[i]; if (P[i] > hi[k]) hi[k] = P[i]; }
  const n = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / step) + 2);
  const far = new Float32Array(n[0] * n[1] * n[2]).fill(reach);
  const spot = (i: number, k: number) => lo[k] + (i - 0.5) * step;
  for (let t = 0; t < T.length; t += 3) {
    const [a, b, c] = [T[t] * 3, T[t + 1] * 3, T[t + 2] * 3];
    const [ax, ay, az] = [P[a], P[a + 1], P[a + 2]];
    const [ux, uy, uz, vx, vy, vz] = [P[b] - ax, P[b + 1] - ay, P[b + 2] - az, P[c] - ax, P[c + 1] - ay, P[c + 2] - az];
    const [uu, uv, vv] = [ux * ux + uy * uy + uz * uz, ux * vx + uy * vy + uz * vz, vx * vx + vy * vy + vz * vz];
    const area = uu * vv - uv * uv;
    if (area < 1e-14) continue;
    const ww = uu + vv - 2 * uv;
    const [i0, i1, j0, j1, l0, l1] = [0, 1, 2].flatMap((k) => { const all = [P[a + k], P[b + k], P[c + k]]; return [Math.max(0, Math.ceil((Math.min(...all) - reach - lo[k]) / step + 0.5)), Math.min(n[k] - 1, Math.floor((Math.max(...all) + reach - lo[k]) / step + 0.5))]; });
    for (let i = i0; i <= i1; i += 1) { const x = spot(i, 0) - ax; for (let j = j0; j <= j1; j += 1) { const y = spot(j, 1) - ay; for (let l = l0; l <= l1; l += 1) {
      const z = spot(l, 2) - az;
      const at = (i * n[1] + j) * n[2] + l;
      const [pu, pv, pp] = [x * ux + y * uy + z * uz, x * vx + y * vy + z * vz, x * x + y * y + z * z];
      const [s, q] = [(pu * vv - pv * uv) / area, (pv * uu - pu * uv) / area];
      const best = far[at] * far[at];
      let d: number;
      if (s >= 0 && q >= 0 && s + q <= 1) d = pp - s * pu - q * pv; // over the face
      else { // or nearest one of its edges
        const e = Math.max(0, Math.min(1, pu / uu));
        const f = Math.max(0, Math.min(1, pv / vv));
        const g = Math.max(0, Math.min(1, (pv - pu + uu - uv) / ww));
        const [gx, gy, gz] = [x - ux - g * (vx - ux), y - uy - g * (vy - uy), z - uz - g * (vz - uz)];
        d = Math.min(pp - 2 * e * pu + e * e * uu, pp - 2 * f * pv + f * f * vv, gx * gx + gy * gy + gz * gz);
      }
      if (d < best) far[at] = Math.sqrt(Math.max(0, d));
    } } }
  }
  // Which side of the skin each place is on: count how often a line along z has crossed it.
  const hits: number[][] = Array.from({ length: n[0] * n[1] }, () => []);
  const [ox, oy] = [step * 0.00137, step * 0.00211]; // off every corner and edge
  for (let t = 0; t < T.length; t += 3) {
    const [a, b, c] = [T[t] * 3, T[t + 1] * 3, T[t + 2] * 3];
    const area = (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[b + 1] - P[a + 1]) * (P[c] - P[a]);
    if (Math.abs(area) < 1e-12) continue;
    const [i0, i1, j0, j1] = [0, 1].flatMap((k) => { const all = [P[a + k], P[b + k], P[c + k]]; return [Math.max(0, Math.floor((Math.min(...all) - lo[k]) / step)), Math.min(n[k] - 1, Math.ceil((Math.max(...all) - lo[k]) / step + 1))]; });
    for (let i = i0; i <= i1; i += 1) for (let j = j0; j <= j1; j += 1) {
      const [x, y] = [spot(i, 0) + ox, spot(j, 1) + oy];
      const s = ((x - P[a]) * (P[c + 1] - P[a + 1]) - (y - P[a + 1]) * (P[c] - P[a])) / area;
      const q = ((P[b] - P[a]) * (y - P[a + 1]) - (P[b + 1] - P[a + 1]) * (x - P[a])) / area;
      if (s >= 0 && q >= 0 && s + q <= 1) hits[i * n[1] + j].push(P[a + 2] + s * (P[b + 2] - P[a + 2]) + q * (P[c + 2] - P[a + 2]));
    }
  }
  hits.forEach((list, column) => { list.sort((a, b) => a - b); let m = 0; for (let l = 0; l < n[2]; l += 1) { const z = spot(l, 2); while (m < list.length && list[m] < z) m += 1; if (m % 2 === 0) far[column * n[2] + l] *= -1; } });
  const at = (x: number, y: number, z: number) => {
    const [p, q, r] = [(x - lo[0]) / step + 0.5, (y - lo[1]) / step + 0.5, (z - lo[2]) / step + 0.5];
    const [i, j, l] = [Math.floor(p), Math.floor(q), Math.floor(r)];
    if (i < 0 || j < 0 || l < 0 || i >= n[0] - 1 || j >= n[1] - 1 || l >= n[2] - 1) return -reach;
    const [f, g, h] = [p - i, q - j, r - l];
    const o = (i * n[1] + j) * n[2] + l;
    const [dy, dx] = [n[2], n[1] * n[2]];
    const mix = (s: number) => (far[s] * (1 - h) + far[s + 1] * h) * (1 - g) + (far[s + dy] * (1 - h) + far[s + dy + 1] * h) * g;
    return mix(o) * (1 - f) + mix(o + dx) * f;
  };
  return { at, lo, hi };
}
