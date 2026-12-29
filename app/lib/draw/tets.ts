// Fills a solid with small four-sided blocks, so that what goes on inside it can be worked out.
// A lattice is laid over it with its lines on the flat sides, finer round holes and rounded edges. Points near the skin are pulled onto it, and what still crosses it is cut there.
import type { Vec } from './vec.ts';

export type Skin = { points: ArrayLike<number>; triangles: ArrayLike<number> };
export type Tets = { points: Float64Array; tets: Int32Array; size: number }; // size: how big the blocks are away from anything small

type Range = { lo: number; hi: number; size: number };

export function fill(skin: Skin, most = 2600): Tets | null {
  const { points: P, triangles: T } = skin;
  const count = T.length / 3;
  if (!count) return null;
  const at = (i: number, k: number) => P[T[i] * 3 + k];
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < T.length; i += 1) for (let k = 0; k < 3; k += 1) { const n = at(i, k); if (n < lo[k]) lo[k] = n; if (n > hi[k]) hi[k] = n; }
  // ---- which way each triangle looks, and how much is inside
  const N = new Float64Array(count * 3);
  const area = new Float64Array(count);
  let volume = 0;
  for (let t = 0; t < count; t += 1) {
    const [a, b, c] = [0, 1, 2].map((j) => [0, 1, 2].map((k) => at(t * 3 + j, k)));
    const [u, v] = [b, c].map((p) => p.map((n, k) => n - a[k]));
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const long = Math.hypot(...n) || 1e-30;
    area[t] = long / 2;
    for (let k = 0; k < 3; k += 1) N[t * 3 + k] = n[k] / long;
    volume += (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]) / 6;
  }
  const way = Math.sign(volume);
  volume = Math.abs(volume);
  if (volume < 1) return null;

  // ---- flat sides, and the rounded parts between them
  const sides = new Map<string, number[]>();
  for (let t = 0; t < count; t += 1) for (let j = 0; j < 3; j += 1) { const [a, b] = [T[t * 3 + j], T[t * 3 + ((j + 1) % 3)]]; const key = a < b ? `${a},${b}` : `${b},${a}`; const found = sides.get(key); if (found) found.push(t); else sides.set(key, [t]); }
  const next: number[][] = Array.from({ length: count }, () => []);
  for (const list of sides.values()) if (list.length === 2) { next[list[0]].push(list[1]); next[list[1]].push(list[0]); }
  const cos = (a: number, b: number) => N[a * 3] * N[b * 3] + N[a * 3 + 1] * N[b * 3 + 1] + N[a * 3 + 2] * N[b * 3 + 2];
  const gather = (joins: (a: number, b: number) => boolean) => { const home = new Int32Array(count).fill(-1); const list: number[][] = []; for (let t = 0; t < count; t += 1) { if (home[t] >= 0) continue; const mine = [t]; home[t] = list.length; for (let i = 0; i < mine.length; i += 1) for (const n of next[mine[i]]) if (home[n] < 0 && joins(mine[i], n)) { home[n] = list.length; mine.push(n); } list.push(mine); } return { home, list }; };
  const flat = gather((a, b) => cos(a, b) > 0.999999);
  const wide = flat.list.map((mine) => mine.reduce((sum, t) => sum + area[t], 0));
  // One step of a curve meets the next at a small angle, and is about as wide.
  const bent = flat.list.map((mine, i) => mine.some((t) => next[t].some((n) => { const j = flat.home[n]; return j !== i && cos(t, n) > 0.85 && wide[i] < wide[j] * 5; })));
  const curves = gather((a, b) => bent[flat.home[a]] && bent[flat.home[b]] && cos(a, b) > 0.85).list.filter((mine) => bent[flat.home[mine[0]]]).map((mine) => { const box = [0, 1, 2].map((k) => { let [a, b] = [Infinity, -Infinity]; for (const t of mine) for (let j = 0; j < 3; j += 1) { const n = at(t * 3 + j, k); a = Math.min(a, n); b = Math.max(b, n); } return [a, b]; }); const across = box.map(([a, b]) => b - a).sort((a, b) => a - b); return { box, r: across[1] / 2 }; });
  const levels = [0, 1, 2].map((k) => {
    const found = new Map<number, [number, number]>();
    flat.list.forEach((mine, i) => { const n = N[mine[0] * 3 + k]; if (bent[i] || Math.abs(n) < 0.99999) return; const key = Math.round(at(mine[0] * 3, k) * 1000) / 1000; const one = found.get(key) ?? [0, 0]; one[n * way > 0 ? 1 : 0] += wide[i]; found.set(key, one); });
    for (const end of [lo[k], hi[k]]) { const key = Math.round(end * 1000) / 1000; if (!found.has(key)) found.set(key, end === lo[k] ? [1e-9, 0] : [0, 1e-9]); }
    return [...found].map(([x, [down, up]]) => ({ x, out: up > down ? 1 : -1, wide: up + down })).sort((a, b) => a.x - b.x);
  });

  // ---- which triangles are near a place
  const bins = 28;
  const cell = [0, 1, 2].map((k) => (hi[k] - lo[k]) / bins + 1e-9);
  const binOf = (n: number, k: number) => Math.min(bins - 1, Math.max(0, Math.floor((n - lo[k]) / cell[k])));
  const near = new Map<number, number[]>();
  const down = Array.from({ length: bins * bins }, (): number[] => []); // along x
  for (let t = 0; t < count; t += 1) {
    const r = [0, 1, 2].map((k) => { const all = [at(t * 3, k), at(t * 3 + 1, k), at(t * 3 + 2, k)]; return [binOf(Math.min(...all) - 1e-6, k), binOf(Math.max(...all) + 1e-6, k)]; });
    for (let y = r[1][0]; y <= r[1][1]; y += 1) for (let z = r[2][0]; z <= r[2][1]; z += 1) { down[y * bins + z].push(t); for (let x = r[0][0]; x <= r[0][1]; x += 1) { const key = (x * bins + y) * bins + z; const list = near.get(key); if (list) list.push(t); else near.set(key, [t]); } }
  }
  // Every place a line along x goes through the skin.
  const through = (y: number, z: number): number[] => {
    if (y < lo[1] || y > hi[1] || z < lo[2] || z > hi[2]) return [];
    const out: number[] = [];
    for (const t of down[binOf(y, 1) * bins + binOf(z, 2)]) {
      const [ay, az, by, bz, cy, cz] = [at(t * 3, 1) - y, at(t * 3, 2) - z, at(t * 3 + 1, 1) - y, at(t * 3 + 1, 2) - z, at(t * 3 + 2, 1) - y, at(t * 3 + 2, 2) - z];
      const [w0, w1, w2] = [by * cz - bz * cy, cy * az - cz * ay, ay * bz - az * by];
      if (!((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0))) continue;
      const sum = w0 + w1 + w2;
      if (Math.abs(sum) < 1e-14) continue;
      out.push((at(t * 3, 0) * w0 + at(t * 3 + 1, 0) * w1 + at(t * 3 + 2, 0) * w2) / sum);
    }
    return out.sort((a, b) => a - b);
  };
  const isIn = (p: number[]) => through(p[1] + 1.31e-6, p[2] + 0.77e-6).filter((x) => x > p[0]).length % 2 === 1;
  const crossing = (a: number[], b: number[]): number | null => { // how far along from a to b the skin is
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const r = [0, 1, 2].map((k) => [binOf(Math.min(a[k], b[k]) - 1e-6, k), binOf(Math.max(a[k], b[k]) + 1e-6, k)]);
    let best: number | null = null;
    for (let x = r[0][0]; x <= r[0][1]; x += 1) for (let y = r[1][0]; y <= r[1][1]; y += 1) for (let z = r[2][0]; z <= r[2][1]; z += 1) for (const t of near.get((x * bins + y) * bins + z) ?? []) {
      const n = [N[t * 3], N[t * 3 + 1], N[t * 3 + 2]];
      const over = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
      if (Math.abs(over) < 1e-12) continue;
      const s = ((at(t * 3, 0) - a[0]) * n[0] + (at(t * 3, 1) - a[1]) * n[1] + (at(t * 3, 2) - a[2]) * n[2]) / over;
      if (s < -1e-9 || s > 1 + 1e-9 || (best !== null && s >= best)) continue;
      const p = [a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s];
      let inside = true;
      for (let j = 0; j < 3 && inside; j += 1) { const [e, f] = [t * 3 + j, t * 3 + ((j + 1) % 3)]; const u = [0, 1, 2].map((k) => at(f, k) - at(e, k)); const v = [0, 1, 2].map((k) => p[k] - at(e, k)); if ((u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] < -1e-7 * Math.hypot(...u)) inside = false; }
      if (inside) best = Math.min(1, Math.max(0, s));
    }
    return best;
  };

  // ---- the lines of the lattice, as fine as there is room for
  let h = Math.cbrt(volume / most) * 1.05;
  let grid: number[][] = [];
  let locks: boolean[][] = [];
  const eps = h * 1e-4;
  for (let go = 0; go < 14; go += 1) {
    grid = [];
    locks = [];
    for (let k = 0; k < 3; k += 1) {
      // Never much wider than half of a hole, or the hole closes up. Only with more small holes than there is room for is that let go.
      const small: Range[] = curves.map(({ box, r }) => ({ lo: box[k][0], hi: box[k][1], size: go < 10 ? Math.min(Math.max(h * 0.3, r * 0.5), r * 0.6) : Math.max(h * 0.3, r * 0.5) })).filter((one) => one.size < h);
      const sizeAt = (x: number) => small.reduce((least, one) => Math.min(least, one.size + 0.45 * Math.max(0, one.lo - x, x - one.hi)), h);
      const kept: typeof levels[number] = [];
      for (const one of [...levels[k]].sort((a, b) => (b.x === levels[k][0].x || b.x === levels[k][levels[k].length - 1].x ? 1 : 0) - (a.x === levels[k][0].x || a.x === levels[k][levels[k].length - 1].x ? 1 : 0) || b.wide - a.wide)) if (kept.every((other) => Math.abs(other.x - one.x) > h * 0.12)) kept.push(one);
      kept.sort((a, b) => a.x - b.x);
      const line = [kept[0].x - kept[0].out * eps];
      const lock = [kept[0].wide > 1e-6];
      for (let i = 1; i < kept.length; i += 1) {
        const [from, to] = [line[line.length - 1], kept[i].x - kept[i].out * eps];
        const bits = 60;
        const sum = [0];
        for (let b = 0; b < bits; b += 1) sum.push(sum[b] + (to - from) / bits / sizeAt(from + ((b + 0.5) * (to - from)) / bits));
        const parts = Math.max(1, Math.ceil(sum[bits] - 0.15));
        for (let n = 1; n < parts; n += 1) { const want = (sum[bits] * n) / parts; const b = sum.findIndex((one) => one >= want) - 1; line.push(from + ((b + (want - sum[b]) / (sum[b + 1] - sum[b])) * (to - from)) / bits); lock.push(false); }
        line.push(to);
        lock.push(kept[i].wide > 1e-6); // the end of something round is not a flat side
      }
      grid.push(line);
      locks.push(lock);
    }
    const all = (grid[0].length - 1) * (grid[1].length - 1) * (grid[2].length - 1);
    const share = volume / ((hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2]));
    if (all * Math.min(1, share * 1.15) <= most * 1.25 && all < 60000) break;
    h *= 1.12;
  }

  // ---- which points are in it
  const [nx, ny, nz] = grid.map((one) => one.length);
  const id = (i: number, j: number, k: number) => (i * ny + j) * nz + k;
  const total = nx * ny * nz;
  const pos = new Float64Array(total * 3);
  const state = new Int8Array(total); // 1 in, -1 out, 0 on the skin
  for (let j = 0; j < ny; j += 1) for (let k = 0; k < nz; k += 1) {
    const cuts = through(grid[1][j] + h * 1.31e-6, grid[2][k] + h * 0.77e-6);
    let c = 0;
    for (let i = 0; i < nx; i += 1) { while (c < cuts.length && cuts[c] < grid[0][i]) c += 1; const n = id(i, j, k); pos[n * 3] = grid[0][i]; pos[n * 3 + 1] = grid[1][j]; pos[n * 3 + 2] = grid[2][k]; state[n] = c % 2 ? 1 : -1; }
  }
  const spotOf = (n: number) => [pos[n * 3], pos[n * 3 + 1], pos[n * 3 + 2]];
  // ---- where the lines between them go through the skin
  const ways = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const cut = new Map<number, number>(); // for a line from a to b, a before b: how far along
  const keyOf = (a: number, b: number) => (a < b ? a * total + b : b * total + a);
  const pull = new Map<number, { f: number; p: number[] }>();
  for (let i = 0; i < nx; i += 1) for (let j = 0; j < ny; j += 1) for (let k = 0; k < nz; k += 1) {
    const a = id(i, j, k);
    for (const [x, y, z] of ways) {
      if (i + x >= nx || j + y >= ny || k + z >= nz) continue;
      const b = id(i + x, j + y, k + z);
      if (state[a] === state[b]) continue;
      const [p, q] = [spotOf(a), spotOf(b)];
      const s = crossing(p, q) ?? 0.5;
      cut.set(keyOf(a, b), s);
      const long = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      const where = p.map((n, d) => n + (q[d] - n) * s);
      for (const [n, f, at_] of [[a, s, [i, j, k]], [b, 1 - s, [i + x, j + y, k + z]]] as [number, number, number[]][]) {
        if (f > 0.28 || f * long < eps * 4) continue;
        if ([x, y, z].some((step, d) => step && locks[d][at_[d]])) continue; // it stays on its flat side
        const best = pull.get(n);
        if (!best || f < best.f) pull.set(n, { f, p: where });
      }
    }
  }
  for (const [n, { p }] of pull) { state[n] = 0; for (let k = 0; k < 3; k += 1) pos[n * 3 + k] = p[k]; }

  // ---- six to a cell, cut where they cross the skin
  const spots: number[] = [];
  const made = new Map<number, number>();
  const old = new Int32Array(total).fill(-1);
  const plain = (n: number) => { if (old[n] < 0) { old[n] = spots.length / 3; spots.push(pos[n * 3], pos[n * 3 + 1], pos[n * 3 + 2]); } return old[n]; };
  const between = (a: number, b: number) => { const key = keyOf(a, b); const found = made.get(key); if (found !== undefined) return found; const s = cut.get(key) ?? 0.5; const [p, q] = a < b ? [a, b] : [b, a]; const n = spots.length / 3; for (let k = 0; k < 3; k += 1) spots.push(pos[p * 3 + k] + (pos[q * 3 + k] - pos[p * 3 + k]) * s); made.set(key, n); return n; };
  const tets: number[] = [];
  const six = (a: number, b: number, c: number, d: number) => { const g = (n: number, k: number) => spots[n * 3 + k] - spots[a * 3 + k]; return (g(b, 0) * (g(c, 1) * g(d, 2) - g(c, 2) * g(d, 1)) - g(b, 1) * (g(c, 0) * g(d, 2) - g(c, 2) * g(d, 0)) + g(b, 2) * (g(c, 0) * g(d, 1) - g(c, 1) * g(d, 0))); };
  let room = 0;
  const put = (a: number, b: number, c: number, d: number) => { const v = six(a, b, c, d); if (Math.abs(v) < room * 0.012 * 6) return; if (v > 0) tets.push(a, b, c, d); else tets.push(a, c, b, d); };
  const wedge = (a: [number, number, number], b: [number, number, number]) => { put(a[0], a[1], a[2], b[2]); put(a[0], a[1], b[2], b[1]); put(a[0], b[1], b[2], b[0]); }; // a: in, lowest number first. b: the cut on the line from each
  const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  for (let i = 0; i + 1 < nx; i += 1) for (let j = 0; j + 1 < ny; j += 1) for (let k = 0; k + 1 < nz; k += 1) {
    const c = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => id(i + (n & 1), j + ((n >> 1) & 1), k + ((n >> 2) & 1)));
    if (c.every((n) => state[n] < 0)) continue;
    room = (grid[0][i + 1] - grid[0][i]) * (grid[1][j + 1] - grid[1][j]) * (grid[2][k + 1] - grid[2][k]);
    for (const [x, y] of orders) {
      const t = [c[0], c[1 << x], c[(1 << x) | (1 << y)], c[7]];
      const ins = t.filter((n) => state[n] > 0).sort((a, b) => a - b);
      const outs = t.filter((n) => state[n] < 0);
      const ons = t.filter((n) => state[n] === 0);
      if (!outs.length) { if (ins.length || isIn([0, 1, 2].map((d) => t.reduce((sum, n) => sum + pos[n * 3 + d], 0) / 4))) put(plain(t[0]), plain(t[1]), plain(t[2]), plain(t[3])); continue; }
      if (!ins.length) continue;
      if (ins.length === 1) { const v = [ins[0], ...ons].map(plain); for (const out of outs) v.push(between(ins[0], out)); put(v[0], v[1], v[2], v[3]); }
      else if (ins.length === 2 && outs.length === 1) { const [a, b] = ins; const [p, q, d] = [between(a, outs[0]), between(b, outs[0]), plain(ons[0])]; put(plain(a), plain(b), q, d); put(plain(a), q, p, d); } // the line across goes from the lower number, as its neighbour's does
      else if (ins.length === 2) { const [a, b] = ins; const [ac, ad, bc, bd] = [between(a, outs[0]), between(a, outs[1]), between(b, outs[0]), between(b, outs[1])]; const [A, B] = [plain(a), plain(b)]; put(A, B, bc, bd); put(A, bc, bd, ad); put(A, bc, ad, ac); }
      else wedge(ins.map(plain) as [number, number, number], ins.map((n) => between(n, outs[0])) as [number, number, number]);
    }
  }
  if (!tets.length) return null;
  // Crumbs left hanging by a corner or an edge would only rattle about. Kept is what holds together, side to side.
  const sides_ = new Map<string, number>();
  const root = Int32Array.from({ length: tets.length / 4 }, (_, i) => i);
  const top = (i: number) => { while (root[i] !== i) { root[i] = root[root[i]]; i = root[i]; } return i; };
  for (let e = 0; e < tets.length; e += 4) for (const out of [0, 1, 2, 3]) { const key = [0, 1, 2, 3].filter((i) => i !== out).map((i) => tets[e + i]).sort((a, b) => a - b).join(); const other = sides_.get(key); if (other === undefined) sides_.set(key, e / 4); else root[top(e / 4)] = top(other); }
  const weigh = new Map<number, number>();
  for (let e = 0; e < root.length; e += 1) weigh.set(top(e), (weigh.get(top(e)) ?? 0) + Math.abs(six(tets[e * 4], tets[e * 4 + 1], tets[e * 4 + 2], tets[e * 4 + 3])) / 6);
  const least = volume * 0.01;
  const kept = tets.filter((_, i) => weigh.get(top(Math.floor(i / 4)))! > least);
  tets.length = 0;
  for (const n of kept) tets.push(n);
  // Only the points in use, numbered along the longest way so that neighbours stay close.
  const used = [...new Set(tets)];
  const span = [0, 1, 2].map((k) => hi[k] - lo[k]);
  const by = [0, 1, 2].sort((a, b) => span[b] - span[a]);
  used.sort((a, b) => spots[a * 3 + by[0]] - spots[b * 3 + by[0]] || spots[a * 3 + by[1]] - spots[b * 3 + by[1]] || spots[a * 3 + by[2]] - spots[b * 3 + by[2]]);
  const now = new Map(used.map((n, i) => [n, i]));
  return { points: Float64Array.from(used.flatMap((n) => [spots[n * 3], spots[n * 3 + 1], spots[n * 3 + 2]])), tets: Int32Array.from(tets, (n) => now.get(n)!), size: h };
}

export const middleOf = (points: ArrayLike<number>, list: number[]): Vec => [0, 1, 2].map((k) => list.reduce((sum, n) => sum + points[n * 3 + k], 0) / list.length) as Vec;
