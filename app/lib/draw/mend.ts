// Shapes made somewhere else arrive as loose triangles (STL). This makes them one closed skin again: corners joined, sides facing out, gaps closed.
import earcut from 'earcut';
import type { Mesh } from './kernel.ts';
import { cross, dot, minus, plus, scaled, size, type Vec } from './vec.ts';

export type Mended = Mesh & { gaps: number; turned: number }; // how many gaps were closed, and how many triangles faced the wrong way

// The corners of every triangle, one number after another. Both kinds of STL.
export function readStl(bytes: ArrayBuffer): Float64Array {
  const data = new DataView(bytes);
  const count = bytes.byteLength > 84 ? data.getUint32(80, true) : 0;
  if (count && bytes.byteLength >= 84 + count * 50) {
    const out = new Float64Array(count * 9);
    for (let i = 0; i < count; i += 1) for (let k = 0; k < 9; k += 1) out[i * 9 + k] = data.getFloat32(96 + i * 50 + k * 4, true);
    return out;
  }
  return Float64Array.from([...new TextDecoder().decode(bytes).matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].flatMap(([, ...xyz]) => xyz.map(Number)));
}

// Numbers kept under other numbers, in flat memory, for files with millions of triangles.
function table(room: number) {
  const size = 2 ** Math.ceil(Math.log2(Math.max(16, room * 2)));
  const keys = new Float64Array(size).fill(-1);
  const values = new Int32Array(size);
  const slot = (key: number) => { let at = (Math.imul(key % 4294967296, 2654435761) ^ Math.imul(Math.floor(key / 4294967296) + 1, 40503)) >>> 0; at = (at ^ (at >>> 15)) & (size - 1); while (keys[at] !== -1 && keys[at] !== key) at = (at + 1) & (size - 1); return at; };
  return { get: (key: number) => { const at = slot(key); return keys[at] === key ? values[at] : -1; }, set: (key: number, value: number) => { const at = slot(key); keys[at] = key; values[at] = value; } };
}

export function mend(soup: ArrayLike<number>): Mended | null {
  const corners = soup.length / 3;
  if (corners < 12 || corners % 3) return null;
  const [lo, hi] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let i = 0; i < soup.length; i += 1) { if (!Number.isFinite(soup[i])) return null; const k = i % 3; if (soup[i] < lo[k]) lo[k] = soup[i]; if (soup[i] > hi[k]) hi[k] = soup[i]; }
  const span = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const volumeOf = (points: ArrayLike<number>, triangles: ArrayLike<number>) => {
    let sum = 0;
    for (let i = 0; i < triangles.length; i += 3) {
      const [a, b, c] = [triangles[i] * 3, triangles[i + 1] * 3, triangles[i + 2] * 3];
      sum += (points[a] - lo[0]) * ((points[b + 1] - lo[1]) * (points[c + 2] - lo[2]) - (points[b + 2] - lo[2]) * (points[c + 1] - lo[1])) - (points[a + 1] - lo[1]) * ((points[b] - lo[0]) * (points[c + 2] - lo[2]) - (points[b + 2] - lo[2]) * (points[c] - lo[0])) + (points[a + 2] - lo[2]) * ((points[b] - lo[0]) * (points[c + 1] - lo[1]) - (points[b + 1] - lo[1]) * (points[c] - lo[0]));
    }
    return sum / 6;
  };
  const finish = (points: ArrayLike<number>, triangles: number[] | Uint32Array, gaps: number, turned: number): Mended | null => {
    const volume = volumeOf(points, triangles);
    if (Math.abs(volume) < span ** 3 * 1e-9) return null; // loose scraps, not a solid
    if (volume < 0) for (let i = 0; i < triangles.length; i += 3) [triangles[i + 1], triangles[i + 2]] = [triangles[i + 2], triangles[i + 1]];
    return { points: Float64Array.from(points), triangles: Uint32Array.from(triangles), gaps, turned };
  };

  // Corners in the same tiny box of space are one corner.
  const hair = Math.max(1e-6, span * 2e-6);
  const cell = (i: number, k: number) => Math.floor((soup[i * 3 + k] - lo[k]) / hair);
  const side = Math.floor(span / hair) + 3;
  const boxes = table(corners);
  const points: number[] = [];
  const at = new Uint32Array(corners);
  for (let i = 0; i < corners; i += 1) {
    const key = ((cell(i, 0) + 1) * side + cell(i, 1) + 1) * side + cell(i, 2) + 1;
    let found = boxes.get(key);
    if (found < 0) { found = points.length / 3; points.push(soup[i * 3], soup[i * 3 + 1], soup[i * 3 + 2]); boxes.set(key, found); }
    at[i] = found;
  }
  const many = points.length / 3;

  // Most files are sound: every edge is met by one going the other way, and there is nothing to mend.
  const whole = new Uint32Array(corners);
  let used = 0;
  for (let i = 0; i < corners; i += 3) if (at[i] !== at[i + 1] && at[i + 1] !== at[i + 2] && at[i + 2] !== at[i]) { whole.set([at[i], at[i + 1], at[i + 2]], used); used += 3; }
  const kept = whole.subarray(0, used);
  const after = (i: number) => (i % 3 === 2 ? i - 2 : i + 1);
  const edges = table(used);
  let sound = true;
  for (let i = 0; i < used && sound; i += 1) { const key = kept[i] * many + kept[after(i)]; if (edges.get(key) >= 0) sound = false; else edges.set(key, i); }
  for (let i = 0; i < used && sound; i += 1) if (edges.get(kept[after(i)] * many + kept[i]) < 0) sound = false;
  return sound ? finish(points, kept, 0, 0) : repair(points, kept, hair, finish);
}

function repair(points: number[], found: Uint32Array, hair: number, finish: (points: number[], triangles: number[], gaps: number, turned: number) => Mended | null): Mended | null {
  const many = points.length / 3;
  const pair = (a: number, b: number) => (a < b ? a * many + b : b * many + a);
  const spot = (i: number): Vec => [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]];
  const walks = (t: ArrayLike<number>, i: number): [number, number][] => [[t[i], t[i + 1]], [t[i + 1], t[i + 2]], [t[i + 2], t[i]]];

  // Two corners a hair apart can still fall in different boxes. Only those on an open edge matter.
  const times = new Map<number, number>();
  for (let i = 0; i < found.length; i += 3) for (const [a, b] of walks(found, i)) times.set(pair(a, b), (times.get(pair(a, b)) ?? 0) + 1);
  const rims = new Set<number>();
  for (const [key, n] of times) if (n === 1) { rims.add(Math.floor(key / many)); rims.add(key % many); }
  const near = new Map<string, number>();
  const same = new Map<number, number>();
  for (const i of rims) {
    const box = spot(i).map((n) => Math.floor(n / hair));
    let met = -1;
    for (let k = 0; k < 27 && met < 0; k += 1) { const one = near.get(`${box[0] + (k % 3) - 1},${box[1] + (Math.floor(k / 3) % 3) - 1},${box[2] + Math.floor(k / 9) - 1}`); if (one !== undefined && size(minus(spot(one), spot(i))) < hair) met = one; }
    if (met < 0) near.set(box.join(), i); else same.set(i, met);
  }
  // Leave out any triangle that has collapsed or is there twice.
  const triangles: number[] = [];
  const thirds = new Map<number, number[]>();
  for (let i = 0; i < found.length; i += 3) {
    const t = [0, 1, 2].map((k) => same.get(found[i + k]) ?? found[i + k]);
    const [a, b, c] = [...t].sort((x, y) => x - y);
    if (a === b || b === c) continue;
    const list = thirds.get(a * many + b);
    if (list?.includes(c)) continue;
    if (list) list.push(c); else thirds.set(a * many + b, [c]);
    triangles.push(...t);
  }

  // Neighbours should walk the edge they share in opposite directions. Turn over the ones that do not.
  const share = new Map<number, number[]>();
  for (let i = 0; i < triangles.length; i += 3) for (const [a, b] of walks(triangles, i)) { const list = share.get(pair(a, b)); if (list) list.push(i); else share.set(pair(a, b), [i]); }
  const flip = (i: number) => { [triangles[i + 1], triangles[i + 2]] = [triangles[i + 2], triangles[i + 1]]; };
  const seen = new Uint8Array(triangles.length);
  let turned = 0;
  for (let seed = 0; seed < triangles.length; seed += 3) {
    if (seen[seed]) continue;
    seen[seed] = 1;
    const lump = [seed];
    let flips = 0;
    for (let next = 0; next < lump.length; next += 1) for (const [a, b] of walks(triangles, lump[next])) {
      const both = share.get(pair(a, b))!;
      const to = both.length === 2 ? both[both[0] === lump[next] ? 1 : 0] : -1;
      if (to < 0 || seen[to]) continue;
      seen[to] = 1;
      if (walks(triangles, to).some(([p, q]) => p === a && q === b)) { flip(to); flips += 1; }
      lump.push(to);
    }
    // Whichever way fewer had to turn is the way it was meant.
    if (flips * 2 > lump.length) lump.forEach(flip);
    turned += Math.min(flips, lump.length - flips);
  }

  // Any edge walked one way only is the rim of a gap. Follow each rim round and close it.
  const walked = new Map<number, number>();
  for (let i = 0; i < triangles.length; i += 3) for (const [a, b] of walks(triangles, i)) walked.set(a * many + b, (walked.get(a * many + b) ?? 0) + 1);
  const open = new Map<number, number[]>();
  for (const [key, n] of walked) { const [a, b] = [Math.floor(key / many), key % many]; for (let i = walked.get(b * many + a) ?? 0; i < n; i += 1) { const list = open.get(b); if (list) list.push(a); else open.set(b, [a]); } }
  let gaps = 0;
  while (open.size) {
    const path = [open.keys().next().value!];
    while (path.length) {
      const last = path[path.length - 1];
      const ways = open.get(last);
      if (!ways) { if (path.length > 1) return null; break; } // a rim that leads nowhere
      const to = ways.pop()!;
      if (!ways.length) open.delete(last);
      const met = path.indexOf(to);
      if (met < 0) { path.push(to); continue; }
      triangles.push(...patch(path.slice(met), spot));
      gaps += 1;
      path.splice(met + 1);
    }
  }
  return finish(points, triangles, gaps, turned);
}

// Fills one gap, flat where it can be.
function patch(rim: number[], spot: (i: number) => Vec): number[] {
  const points = rim.map(spot);
  const out = points.reduce<Vec>((sum, p, k) => plus(sum, cross(minus(p, points[0]), minus(points[(k + 1) % rim.length], points[0]))), [0, 0, 0]);
  if (rim.length > 3 && size(out) > 1e-12) {
    const N = scaled(out, 1 / size(out));
    const U = cross(N, Math.abs(N[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
    const V = cross(N, U);
    const cut = earcut(points.flatMap((p) => [dot(p, U), dot(p, V)]));
    if (cut.length === (rim.length - 2) * 3) return Array.from({ length: cut.length / 3 }, (_, i) => cut.slice(i * 3, i * 3 + 3).sort((a, b) => a - b).map((k) => rim[k])).flat(); // in the order the rim runs, so it faces the same way
  }
  return Array.from({ length: rim.length - 2 }, (_, i) => [rim[0], rim[i + 1], rim[i + 2]]).flat();
}
