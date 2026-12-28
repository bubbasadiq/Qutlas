// How a solid stretches: each small block bends as its corners and the middles of its edges move, and all of them have to agree.
// Blocks with only corners are far too stiff in bending, so the middles matter. N, mm and N/mm2 throughout.
export type Six = [number, number, number, number, number, number]; // pull along x, y, z, then shear xy, yz, zx

export type Body3 = {
  nodes: Float64Array; // corners first, then the middles of edges
  corners: number;
  ten: Int32Array; // ten to a block: four corners, then the middles 01 12 02 03 13 23
  grads: Float64Array; // how each corner's share changes from place to place: 12 to a block
  vol: Float64Array;
  E: Float64Array; // for each block
  start: Int32Array; col: Int32Array; val: Float64Array; diag: Int32Array; // 3 x 3 cells, row by row
};
export const poisson = 0.3;
export const pairs = [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]] as const;
const A = 0.5854101966249685;
const B = 0.1381966011250105;
const four = [[A, B, B, B], [B, A, B, B], [B, B, A, B], [B, B, B, A]];

// How each of the ten shares changes, at a place given by its nearness to each corner.
function slopes(g: Float64Array, o: number, L: number[], out: Float64Array) {
  for (let i = 0; i < 4; i += 1) for (let k = 0; k < 3; k += 1) out[i * 3 + k] = (4 * L[i] - 1) * g[o + i * 3 + k];
  pairs.forEach(([i, j], n) => { for (let k = 0; k < 3; k += 1) out[(4 + n) * 3 + k] = 4 * (L[i] * g[o + j * 3 + k] + L[j] * g[o + i * 3 + k]); });
}

export function bodyFrom(points: Float64Array, tets: Int32Array, stiff: (block: number) => number): Body3 {
  const corners = points.length / 3;
  const count = tets.length / 4;
  const mids = new Map<number, number>();
  const ten = new Int32Array(count * 10);
  const list: number[] = Array.from(points);
  for (let e = 0; e < count; e += 1) {
    for (let i = 0; i < 4; i += 1) ten[e * 10 + i] = tets[e * 4 + i];
    pairs.forEach(([i, j], n) => { const [a, b] = [tets[e * 4 + i], tets[e * 4 + j]]; const key = a < b ? a * corners + b : b * corners + a; let m = mids.get(key); if (m === undefined) { m = list.length / 3; mids.set(key, m); for (let k = 0; k < 3; k += 1) list.push((points[a * 3 + k] + points[b * 3 + k]) / 2); } ten[e * 10 + 4 + n] = m; });
  }
  // Numbered again from one end to the other, so the sums run through memory in order.
  const total = list.length / 3;
  const span = [0, 1, 2].map((k) => { let [a, b] = [Infinity, -Infinity]; for (let i = k; i < list.length; i += 3) { a = Math.min(a, list[i]); b = Math.max(b, list[i]); } return b - a; });
  const long = span.indexOf(Math.max(...span));
  const order = Array.from({ length: total }, (_, i) => i).sort((a, b) => list[a * 3 + long] - list[b * 3 + long]);
  const now = new Int32Array(total);
  order.forEach((n, i) => { now[n] = i; });
  const nodes = new Float64Array(total * 3);
  for (let i = 0; i < total; i += 1) for (let k = 0; k < 3; k += 1) nodes[now[i] * 3 + k] = list[i * 3 + k];
  for (let i = 0; i < ten.length; i += 1) ten[i] = now[ten[i]];

  const grads = new Float64Array(count * 12);
  const vol = new Float64Array(count);
  const E = new Float64Array(count);
  for (let e = 0; e < count; e += 1) {
    const [a, b, c, d] = [0, 1, 2, 3].map((i) => ten[e * 10 + i] * 3);
    const m = [b, c, d].map((q) => [0, 1, 2].map((k) => nodes[q + k] - nodes[a + k]));
    const x = (p: number[], q: number[]) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    const [r, s, t] = [x(m[1], m[2]), x(m[2], m[0]), x(m[0], m[1])];
    const det = m[0][0] * r[0] + m[0][1] * r[1] + m[0][2] * r[2];
    vol[e] = det / 6;
    E[e] = stiff(e);
    for (let k = 0; k < 3; k += 1) { grads[e * 12 + 3 + k] = r[k] / det; grads[e * 12 + 6 + k] = s[k] / det; grads[e * 12 + 9 + k] = t[k] / det; grads[e * 12 + k] = -(r[k] + s[k] + t[k]) / det; }
  }

  // ---- which points answer to which
  const first = new Int32Array(total + 1);
  for (const n of ten) first[n + 1] += 1;
  for (let i = 0; i < total; i += 1) first[i + 1] += first[i];
  const has = new Int32Array(ten.length);
  const fill = first.slice();
  for (let i = 0; i < ten.length; i += 1) { has[fill[ten[i]]] = Math.floor(i / 10); fill[ten[i]] += 1; }
  const start = new Int32Array(total + 1);
  const cols: number[] = [];
  const seen = new Int32Array(total).fill(-1);
  const diag = new Int32Array(total);
  for (let n = 0; n < total; n += 1) {
    const mine: number[] = [];
    for (let i = first[n]; i < first[n + 1]; i += 1) for (let j = 0; j < 10; j += 1) { const m = ten[has[i] * 10 + j]; if (seen[m] !== n) { seen[m] = n; mine.push(m); } }
    mine.sort((a, b) => a - b);
    diag[n] = cols.length + mine.indexOf(n);
    for (const m of mine) cols.push(m);
    start[n + 1] = cols.length;
  }
  const col = Int32Array.from(cols);
  const val = new Float64Array(col.length * 9);
  const where = new Int32Array(total);
  const g = [0, 1, 2, 3].map(() => new Float64Array(30));
  const cells = new Float64Array(900);
  for (let e = 0; e < count; e += 1) {
    const lam = (E[e] * poisson) / ((1 + poisson) * (1 - 2 * poisson));
    const mu = E[e] / (2 * (1 + poisson));
    four.forEach((L, q) => slopes(grads, e * 12, L, g[q]));
    cells.fill(0);
    const w = vol[e] / 4;
    for (let q = 0; q < 4; q += 1) { const G = g[q]; for (let i = 0; i < 10; i += 1) for (let j = i; j < 10; j += 1) {
      const [ix, iy, iz, jx, jy, jz] = [G[i * 3], G[i * 3 + 1], G[i * 3 + 2], G[j * 3], G[j * 3 + 1], G[j * 3 + 2]];
      const dot = mu * (ix * jx + iy * jy + iz * jz);
      const o = (i * 10 + j) * 9;
      cells[o] += w * (lam * ix * jx + mu * jx * ix + dot); cells[o + 1] += w * (lam * ix * jy + mu * iy * jx); cells[o + 2] += w * (lam * ix * jz + mu * iz * jx);
      cells[o + 3] += w * (lam * iy * jx + mu * ix * jy); cells[o + 4] += w * (lam * iy * jy + mu * iy * jy + dot); cells[o + 5] += w * (lam * iy * jz + mu * iz * jy);
      cells[o + 6] += w * (lam * iz * jx + mu * ix * jz); cells[o + 7] += w * (lam * iz * jy + mu * iy * jz); cells[o + 8] += w * (lam * iz * jz + mu * iz * jz + dot);
    } }
    for (let i = 0; i < 10; i += 1) {
      const n = ten[e * 10 + i];
      for (let at = start[n]; at < start[n + 1]; at += 1) where[col[at]] = at;
      for (let j = 0; j < 10; j += 1) { const to = where[ten[e * 10 + j]] * 9; if (j >= i) { const o = (i * 10 + j) * 9; for (let k = 0; k < 9; k += 1) val[to + k] += cells[o + k]; } else { const o = (j * 10 + i) * 9; for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) val[to + r * 3 + c] += cells[o + c * 3 + r]; } }
    }
  }
  return { nodes, corners, ten, grads, vol, E, start, col, val, diag };
}

// The slow part is a long bend, which passes from neighbour to neighbour one step at a time. So the solid is also seen as a couple of hundred stiff lumps that slide and turn as one,
// which is small enough to solve outright, and what that says is added at every step.
function lumps({ nodes, start, col, val }: Body3, held: Uint8Array): (r: Float64Array, z: Float64Array) => void {
  const n = nodes.length / 3;
  const [lo, hi] = [[0, 1, 2].map(() => Infinity), [0, 1, 2].map(() => -Infinity)];
  for (let i = 0; i < n * 3; i += 1) { const k = i % 3; if (nodes[i] < lo[k]) lo[k] = nodes[i]; if (nodes[i] > hi[k]) hi[k] = nodes[i]; }
  const span = [0, 1, 2].map((k) => hi[k] - lo[k] + 1e-9);
  let side = Math.cbrt((span[0] * span[1] * span[2]) / 160);
  let parts = [1, 1, 1];
  const homes = new Int32Array(n);
  let count = 0;
  for (let go = 0; go < 12; go += 1) { // until there are enough with something in them, and not too many to solve
    parts = span.map((one) => Math.max(1, Math.round(one / side)));
    const found = new Map<number, number>();
    for (let i = 0; i < n; i += 1) { const key = [0, 1, 2].reduce((sum, k) => sum * parts[k] + Math.min(parts[k] - 1, Math.floor(((nodes[i * 3 + k] - lo[k]) / span[k]) * parts[k])), 0); let home = found.get(key); if (home === undefined) { home = found.size; found.set(key, home); } homes[i] = home; }
    count = found.size;
    if ((count >= 90 && count <= 180) || go === 11) break;
    side *= count > 180 ? 1.13 : 0.84;
  }
  const middle = new Float64Array(count * 3);
  const many = new Float64Array(count);
  for (let i = 0; i < n; i += 1) { many[homes[i]] += 1; for (let k = 0; k < 3; k += 1) middle[homes[i] * 3 + k] += nodes[i * 3 + k]; }
  for (let c = 0; c < count; c += 1) for (let k = 0; k < 3; k += 1) middle[c * 3 + k] /= many[c];
  const scale = 1 / side;
  // What each point does when its lump slides or turns: three rows of six.
  const does = new Float64Array(n * 18);
  for (let i = 0; i < n; i += 1) {
    const [x, y, z] = [0, 1, 2].map((k) => (nodes[i * 3 + k] - middle[homes[i] * 3 + k]) * scale);
    does.set([1, 0, 0, 0, z, -y, 0, 1, 0, -z, 0, x, 0, 0, 1, y, -x, 0], i * 18);
    for (let k = 0; k < 3; k += 1) if (held[i * 3 + k]) does.fill(0, i * 18 + k * 6, i * 18 + k * 6 + 6);
  }
  const m = count * 6;
  const K = new Float64Array(m * m);
  const half = new Float64Array(18);
  for (let i = 0; i < n; i += 1) for (let at = start[i]; at < start[i + 1]; at += 1) {
    const j = col[at];
    const [o, p, q] = [at * 9, i * 18, j * 18];
    for (let r = 0; r < 3; r += 1) for (let c = 0; c < 6; c += 1) half[r * 6 + c] = val[o + r * 3] * does[q + c] + val[o + r * 3 + 1] * does[q + 6 + c] + val[o + r * 3 + 2] * does[q + 12 + c];
    const [a, b] = [homes[i] * 6, homes[j] * 6];
    if (b > a) continue;
    for (let r = 0; r < 6; r += 1) for (let c = 0; c < 6; c += 1) K[(a + r) * m + b + c] += does[p + r] * half[c] + does[p + 6 + r] * half[6 + c] + does[p + 12 + r] * half[12 + c];
  }
  const free = new Uint8Array(m);
  let top = 0;
  for (let i = 0; i < m; i += 1) top = Math.max(top, K[i * m + i]);
  for (let i = 0; i < m; i += 1) {
    for (let j = 0; j <= i; j += 1) { let sum = K[i * m + j]; for (let k = 0; k < j; k += 1) sum -= K[i * m + k] * K[j * m + k]; if (i === j) { if (sum > top * 1e-11) { K[i * m + i] = Math.sqrt(sum); free[i] = 1; } else K[i * m + i] = 1; } else K[i * m + j] = free[j] ? sum / K[j * m + j] : 0; }
    if (!free[i]) for (let j = 0; j < i; j += 1) K[i * m + j] = 0;
  }
  const y = new Float64Array(m);
  return (r, z) => {
    y.fill(0);
    for (let i = 0; i < n; i += 1) { const o = homes[i] * 6; for (let c = 0; c < 6; c += 1) y[o + c] += does[i * 18 + c] * r[i * 3] + does[i * 18 + 6 + c] * r[i * 3 + 1] + does[i * 18 + 12 + c] * r[i * 3 + 2]; }
    for (let i = 0; i < m; i += 1) { if (!free[i]) { y[i] = 0; continue; } let sum = y[i]; for (let k = 0; k < i; k += 1) sum -= K[i * m + k] * y[k]; y[i] = sum / K[i * m + i]; }
    for (let i = m - 1; i >= 0; i -= 1) { if (!free[i]) continue; y[i] /= K[i * m + i]; for (let k = 0; k < i; k += 1) y[k] -= K[i * m + k] * y[i]; }
    for (let i = 0; i < n; i += 1) { const o = homes[i] * 6; for (let k = 0; k < 3; k += 1) { const d = i * 18 + k * 6; z[i * 3 + k] += does[d] * y[o] + does[d + 1] * y[o + 1] + does[d + 2] * y[o + 2] + does[d + 3] * y[o + 3] + does[d + 4] * y[o + 4] + does[d + 5] * y[o + 5]; } }
  };
}

// Finds how far each point moves. held: 1 for every direction of every point that may not move. Starts from a guess where there is one.
// Each step is made better by a sweep forward and a sweep back through the points, which passes news from end to end.
// What is held stays the same from one push to the next, so getting ready is done once.
export type Solve = (force: Float64Array, guess?: Float64Array, close?: number) => Float64Array | null;
export const moves = (body: Body3, force: Float64Array, held: Uint8Array) => solver(body, held)(force);
export function solver(body: Body3, held: Uint8Array): Solve {
  const { start, col, val, diag } = body;
  const n = diag.length;
  const inv = new Float64Array(n * 9);
  for (let i = 0; i < n; i += 1) {
    const o = diag[i] * 9;
    const m = Array.from(val.subarray(o, o + 9));
    for (let k = 0; k < 3; k += 1) if (held[i * 3 + k]) { for (let j = 0; j < 3; j += 1) { m[k * 3 + j] = 0; m[j * 3 + k] = 0; } m[k * 4] = 1; }
    const [a, b, c, d, e, f, g, h, l] = m;
    const [p, q, r] = [e * l - f * h, f * g - d * l, d * h - e * g];
    const det = a * p + b * q + c * r;
    if (!(Math.abs(det) > 0)) return () => null;
    inv.set([p, c * h - b * l, b * f - c * e, q, a * l - c * g, c * d - a * f, r, b * g - a * h, a * e - b * d].map((one) => one / det), i * 9);
    for (let k = 0; k < 3; k += 1) if (held[i * 3 + k]) for (let j = 0; j < 3; j += 1) { inv[i * 9 + k * 3 + j] = 0; inv[i * 9 + j * 3 + k] = 0; }
  }
  // Written out in full, since these two run hundreds of times over every point.
  const times = (v: Float64Array, out: Float64Array) => {
    for (let i = 0; i < n; i += 1) {
      let a = 0; let b = 0; let c = 0;
      const end = start[i + 1];
      for (let at = start[i], o = at * 9; at < end; at += 1, o += 9) { const j = col[at] * 3; const p = v[j]; const q = v[j + 1]; const r = v[j + 2]; a += val[o] * p + val[o + 1] * q + val[o + 2] * r; b += val[o + 3] * p + val[o + 4] * q + val[o + 5] * r; c += val[o + 6] * p + val[o + 7] * q + val[o + 8] * r; }
      const k = i * 3;
      out[k] = held[k] ? 0 : a; out[k + 1] = held[k + 1] ? 0 : b; out[k + 2] = held[k + 2] ? 0 : c;
    }
  };
  const better = (r: Float64Array, z: Float64Array) => {
    for (let i = 0; i < n; i += 1) {
      const k = i * 3;
      let a = r[k]; let b = r[k + 1]; let c = r[k + 2];
      const end = diag[i];
      for (let at = start[i], o = at * 9; at < end; at += 1, o += 9) { const j = col[at] * 3; const p = z[j]; const q = z[j + 1]; const s = z[j + 2]; a -= val[o] * p + val[o + 1] * q + val[o + 2] * s; b -= val[o + 3] * p + val[o + 4] * q + val[o + 5] * s; c -= val[o + 6] * p + val[o + 7] * q + val[o + 8] * s; }
      const o = i * 9;
      z[k] = inv[o] * a + inv[o + 1] * b + inv[o + 2] * c; z[k + 1] = inv[o + 3] * a + inv[o + 4] * b + inv[o + 5] * c; z[k + 2] = inv[o + 6] * a + inv[o + 7] * b + inv[o + 8] * c;
    }
    for (let i = n - 1; i >= 0; i -= 1) {
      let a = 0; let b = 0; let c = 0;
      const end = start[i + 1];
      for (let at = diag[i] + 1, o = at * 9; at < end; at += 1, o += 9) { const j = col[at] * 3; const p = z[j]; const q = z[j + 1]; const s = z[j + 2]; a += val[o] * p + val[o + 1] * q + val[o + 2] * s; b += val[o + 3] * p + val[o + 4] * q + val[o + 5] * s; c += val[o + 6] * p + val[o + 7] * q + val[o + 8] * s; }
      const o = i * 9;
      const k = i * 3;
      z[k] -= inv[o] * a + inv[o + 1] * b + inv[o + 2] * c; z[k + 1] -= inv[o + 3] * a + inv[o + 4] * b + inv[o + 5] * c; z[k + 2] -= inv[o + 6] * a + inv[o + 7] * b + inv[o + 8] * c;
    }
  };
  const [r, z, p, Ap] = [0, 1, 2, 3].map(() => new Float64Array(n * 3));
  const whole_ = lumps(body, held);
  return (force, guess, close = 1e-5) => {
    const x = guess ? guess.slice() : new Float64Array(n * 3);
    for (let i = 0; i < n * 3; i += 1) if (held[i]) x[i] = 0;
    times(x, Ap);
    let whole = 0;
    for (let i = 0; i < n * 3; i += 1) { const f = held[i] ? 0 : force[i]; r[i] = f - Ap[i]; whole += f * f; }
    if (!whole) return x;
    better(r, z);
    whole_(r, z);
    p.set(z);
    let rz = 0;
    for (let i = 0; i < n * 3; i += 1) rz += r[i] * z[i];
    for (let go = 0; go < 900; go += 1) {
      times(p, Ap);
      let pAp = 0;
      for (let i = 0; i < n * 3; i += 1) pAp += p[i] * Ap[i];
      if (!(pAp > 0)) return go ? x : null;
      const by = rz / pAp;
      let left = 0;
      for (let i = 0; i < n * 3; i += 1) { x[i] += by * p[i]; r[i] -= by * Ap[i]; left += r[i] * r[i]; }
      if (left < close * close * whole) return x;
      better(r, z);
      whole_(r, z);
      let next = 0;
      for (let i = 0; i < n * 3; i += 1) next += r[i] * z[i];
      const on = next / rz;
      rz = next;
      for (let i = 0; i < n * 3; i += 1) p[i] = z[i] + on * p[i];
    }
    return null; // it can move freely, so it never settles
  };
}

// The pull at every corner of every block, and shared out between the blocks that meet there.
export function pulled({ nodes, ten, grads, vol, E }: Body3, x: Float64Array): Float64Array {
  const total = nodes.length / 3;
  const out = new Float64Array(total * 6);
  const share = new Float64Array(total);
  const G = new Float64Array(30);
  for (let e = 0; e < vol.length; e += 1) {
    const lam = (E[e] * poisson) / ((1 + poisson) * (1 - 2 * poisson));
    const mu = E[e] / (2 * (1 + poisson));
    for (let q = 0; q < 10; q += 1) {
      const L = [0, 0, 0, 0];
      if (q < 4) L[q] = 1; else { const [i, j] = pairs[q - 4]; L[i] = 0.5; L[j] = 0.5; }
      slopes(grads, e * 12, L, G);
      const d = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      for (let i = 0; i < 10; i += 1) { const n = ten[e * 10 + i] * 3; for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) d[r * 3 + c] += x[n + r] * G[i * 3 + c]; }
      const all = lam * (d[0] + d[4] + d[8]);
      const o = ten[e * 10 + q] * 6;
      const w = vol[e];
      out[o] += w * (all + 2 * mu * d[0]); out[o + 1] += w * (all + 2 * mu * d[4]); out[o + 2] += w * (all + 2 * mu * d[8]);
      out[o + 3] += w * mu * (d[1] + d[3]); out[o + 4] += w * mu * (d[5] + d[7]); out[o + 5] += w * mu * (d[2] + d[6]);
      share[ten[e * 10 + q]] += w;
    }
  }
  for (let n = 0; n < total; n += 1) for (let k = 0; k < 6; k += 1) out[n * 6 + k] /= share[n] || 1;
  return out;
}
export const hard = (s: ArrayLike<number>, o = 0) => Math.sqrt(0.5 * ((s[o] - s[o + 1]) ** 2 + (s[o + 1] - s[o + 2]) ** 2 + (s[o + 2] - s[o]) ** 2) + 3 * (s[o + 3] ** 2 + s[o + 4] ** 2 + s[o + 5] ** 2));

// The faces on the outside: three corners and three middles each, which way they look, and how big they are.
export type Face3 = { n: number[]; out: number[]; area: number; middle: number[] };
export function facesOf({ nodes, ten }: Body3): Face3[] {
  const seen = new Map<string, { n: number[]; far: number } | null>();
  const each = [[0, 1, 2, 4, 5, 6, 3], [0, 1, 3, 4, 8, 7, 2], [0, 2, 3, 6, 9, 7, 1], [1, 2, 3, 5, 9, 8, 0]];
  for (let e = 0; e < ten.length; e += 10) for (const one of each) { const n = one.slice(0, 6).map((i) => ten[e + i]); const key = n.slice(0, 3).sort((a, b) => a - b).join(); seen.set(key, seen.has(key) ? null : { n, far: ten[e + one[6]] }); }
  return [...seen.values()].flatMap((one) => {
    if (!one) return [];
    const p = (n: number) => [nodes[n * 3], nodes[n * 3 + 1], nodes[n * 3 + 2]];
    const [a, b, c, d] = [...one.n.slice(0, 3), one.far].map(p);
    const [u, v] = [b, c].map((q) => q.map((n, k) => n - a[k]));
    let out = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const long = Math.hypot(...out) || 1e-30;
    const way = d.reduce((sum, n, k) => sum + (n - a[k]) * out[k], 0) > 0 ? -1 : 1;
    out = out.map((n) => (n * way) / long);
    return [{ n: one.n, out, area: long / 2, middle: [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3) }];
  });
}
