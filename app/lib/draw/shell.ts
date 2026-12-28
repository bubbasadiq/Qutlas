// Thin plate and sheet as small triangles that stretch and bend.
// Stretching: Felippa's three-corner triangle with a turning freedom at each corner. Bending: the discrete Kirchhoff triangle of Batoz.
import { cross, dot, minus, scaled, size, type Vec } from './vec.ts';

type M = Float64Array; // rows laid end to end
const times = (a: M | number[], b: M | number[], n: number, m: number, p: number): M => { const out = new Float64Array(n * p); for (let i = 0; i < n; i += 1) for (let k = 0; k < m; k += 1) { const x = a[i * m + k]; if (x) for (let j = 0; j < p; j += 1) out[i * p + j] += x * b[k * p + j]; } return out; };
const over = (a: M | number[], n: number, m: number): M => { const out = new Float64Array(n * m); for (let i = 0; i < n; i += 1) for (let j = 0; j < m; j += 1) out[j * n + i] = a[i * m + j]; return out; };
const square = (B: M, D: M | number[], n: number, m: number): M => times(over(B, n, m), times(D, B, n, n, m), m, n, m); // B' D B

// What a triangle needs to say how it is strained: along x, along y and across, from the movements of its corners.
export type Made = { K: M; strain: M; curve: (a: number, b: number) => M; D: number[]; area: number; R: [Vec, Vec, Vec] };

// along: which way its own x runs, so that triangles next to each other can be compared.
export function triangle(p: [Vec, Vec, Vec], { E, nu, t }: { E: number; nu: number; t: number }, along?: Vec): Made {
  const X = along ?? scaled(minus(p[1], p[0]), 1 / size(minus(p[1], p[0])));
  const n = cross(minus(p[1], p[0]), minus(p[2], p[0]));
  const Z = scaled(n, 1 / size(n));
  const Y = cross(Z, X);
  const [x, y] = [p.map((one) => dot(minus(one, p[0]), X)), p.map((one) => dot(minus(one, p[0]), Y))];
  const d = E / (1 - nu * nu);
  const D = [d, d * nu, 0, d * nu, d, 0, 0, 0, (d * (1 - nu)) / 2];
  const [stretch, strain, area] = membrane(x, y, D, nu, t);
  const curve = bender(x, y, area);
  // Bending, at the middle of each side, which is exact for what it is.
  const bend = new Float64Array(81);
  const Db = D.map((one) => (one * t ** 3) / 12);
  for (const [a, b] of [[0.5, 0], [0.5, 0.5], [0, 0.5]]) { const k = square(curve(a, b), Db, 3, 9); for (let i = 0; i < 81; i += 1) bend[i] += (k[i] * area) / 3; }
  // The two together, in the triangle's own directions: each corner moves along x, y and z and turns about each.
  const local = new Float64Array(324);
  const flat = [0, 1, 5]; const out = [2, 3, 4];
  for (let a = 0; a < 3; a += 1) for (let b = 0; b < 3; b += 1) for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) {
    local[(a * 6 + flat[i]) * 18 + b * 6 + flat[j]] += stretch[(a * 3 + i) * 9 + b * 3 + j];
    local[(a * 6 + out[i]) * 18 + b * 6 + out[j]] += bend[(a * 3 + i) * 9 + b * 3 + j];
  }
  const R: [Vec, Vec, Vec] = [X, Y, Z];
  const K = new Float64Array(324);
  for (let a = 0; a < 6; a += 1) for (let b = 0; b < 6; b += 1) for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) { let sum = 0; for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) sum += R[i][r] * local[(a * 3 + i) * 18 + b * 3 + j] * R[j][c]; K[(a * 3 + r) * 18 + b * 3 + c] = sum; }
  return { K, strain, curve, D, area, R };
}

function membrane(x: number[], y: number[], D: number[], nu: number, t: number): [M, M, number] {
  const [x12, x23, x31] = [x[0] - x[1], x[1] - x[2], x[2] - x[0]]; const [x21, x32, x13] = [-x12, -x23, -x31];
  const [y12, y23, y31] = [y[0] - y[1], y[1] - y[2], y[2] - y[0]]; const [y21, y32, y13] = [-y12, -y23, -y31];
  const A = (y21 * x13 - x21 * y13) / 2;
  const a6 = 1.5 / 6;
  // Its plain part: right for any even stretch.
  const L = [[y23, 0, x32], [0, x32, y23], [y23 * (y13 - y21) * a6, x32 * (x31 - x12) * a6, (x31 * y13 - x12 * y21) * 2 * a6],
    [y31, 0, x13], [0, x13, y31], [y31 * (y21 - y32) * a6, x13 * (x12 - x23) * a6, (x12 * y21 - x23 * y32) * 2 * a6],
    [y12, 0, x21], [0, x21, y12], [y12 * (y32 - y13) * a6, x21 * (x23 - x31) * a6, (x23 * y32 - x31 * y13) * 2 * a6]].flat().map((one) => (one * t) / 2);
  const strain = over(L.map((one) => one / (t * A)), 9, 3);
  const K = square(strain, D, 3, 9).map((one) => one * t * A);
  // Its bending part: what keeps it from being too stiff when a thin strip bends on edge.
  const [l21, l32, l13] = [x21 ** 2 + y21 ** 2, x32 ** 2 + y32 ** 2, x13 ** 2 + y13 ** 2];
  const T = [[x32, y32, 4 * A, x13, y13, 0, x21, y21, 0], [x32, y32, 0, x13, y13, 4 * A, x21, y21, 0], [x32, y32, 0, x13, y13, 0, x21, y21, 4 * A]].flat().map((one) => one / (4 * A));
  const Te = [y23 * y13 * l21, y31 * y21 * l32, y12 * y32 * l13, x23 * x13 * l21, x31 * x21 * l32, x12 * x32 * l13, (y23 * x31 + x32 * y13) * l21, (y31 * x12 + x13 * y21) * l32, (y12 * x23 + x21 * y32) * l13].map((one) => one / (4 * A * A));
  const nat = square(Float64Array.from(Te), D, 3, 3);
  const b = [1, 2, 1, 0, 1, -1, -1, -1, -2];
  const Q = [[[0, 1, 2], [3, 4, 5], [6, 7, 8]], [[8, 6, 7], [2, 0, 1], [5, 3, 4]], [[4, 5, 3], [7, 8, 6], [1, 2, 0]]].map((rows) => rows.flatMap((row, i) => row.map((k) => ((2 * A) / 3) * (b[k] / [l21, l32, l13][i]))));
  const higher = new Float64Array(9);
  for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) { const k = square(Float64Array.from(Q[i].map((one, n) => (one + Q[j][n]) / 2)), nat, 3, 3); for (let n = 0; n < 9; n += 1) higher[n] += k[n] * t * A; }
  const share = (3 / 4) * Math.max(0.01, (1 - 4 * nu * nu) / 2);
  const extra = square(Float64Array.from(T), higher, 3, 9);
  for (let i = 0; i < 81; i += 1) K[i] += extra[i] * share;
  return [K, strain, A];
}

function bender(x: number[], y: number[], A: number): (a: number, b: number) => M {
  const [x23, x31, x12] = [x[1] - x[2], x[2] - x[0], x[0] - x[1]]; const [y23, y31, y12] = [y[1] - y[2], y[2] - y[0], y[0] - y[1]];
  const side = (dx: number, dy: number) => { const l = dx * dx + dy * dy; return { P: (-6 * dx) / l, t: (-6 * dy) / l, q: (3 * dx * dy) / l, r: (3 * dy * dy) / l }; };
  const [s4, s5, s6] = [side(x23, y23), side(x31, y31), side(x12, y12)];
  return (xi, eta) => {
    const Hxx = [s6.P * (1 - 2 * xi) + (s5.P - s6.P) * eta, s6.q * (1 - 2 * xi) - (s5.q + s6.q) * eta, -4 + 6 * (xi + eta) + s6.r * (1 - 2 * xi) - eta * (s5.r + s6.r), -s6.P * (1 - 2 * xi) + eta * (s4.P + s6.P), s6.q * (1 - 2 * xi) - eta * (s6.q - s4.q), -2 + 6 * xi + s6.r * (1 - 2 * xi) + eta * (s4.r - s6.r), -eta * (s5.P + s4.P), eta * (s4.q - s5.q), -eta * (s5.r - s4.r)];
    const Hyx = [s6.t * (1 - 2 * xi) + eta * (s5.t - s6.t), 1 + s6.r * (1 - 2 * xi) - eta * (s5.r + s6.r), -s6.q * (1 - 2 * xi) + eta * (s5.q + s6.q), -s6.t * (1 - 2 * xi) + eta * (s4.t + s6.t), -1 + s6.r * (1 - 2 * xi) + eta * (s4.r - s6.r), -s6.q * (1 - 2 * xi) - eta * (s4.q - s6.q), -eta * (s4.t + s5.t), eta * (s4.r - s5.r), -eta * (s4.q - s5.q)];
    const Hxy = [-s5.P * (1 - 2 * eta) - xi * (s6.P - s5.P), s5.q * (1 - 2 * eta) - xi * (s5.q + s6.q), -4 + 6 * (xi + eta) + s5.r * (1 - 2 * eta) - xi * (s5.r + s6.r), xi * (s4.P + s6.P), xi * (s4.q - s6.q), -xi * (s6.r - s4.r), s5.P * (1 - 2 * eta) - xi * (s4.P + s5.P), s5.q * (1 - 2 * eta) + xi * (s4.q - s5.q), -2 + 6 * eta + s5.r * (1 - 2 * eta) + xi * (s4.r - s5.r)];
    const Hyy = [-s5.t * (1 - 2 * eta) - xi * (s6.t - s5.t), 1 + s5.r * (1 - 2 * eta) - xi * (s5.r + s6.r), -s5.q * (1 - 2 * eta) + xi * (s5.q + s6.q), xi * (s4.t + s6.t), xi * (s4.r - s6.r), -xi * (s4.q - s6.q), s5.t * (1 - 2 * eta) - xi * (s4.t + s5.t), -1 + s5.r * (1 - 2 * eta) + xi * (s4.r - s5.r), -s5.q * (1 - 2 * eta) - xi * (s4.q - s5.q)];
    const B = new Float64Array(27);
    for (let i = 0; i < 9; i += 1) { B[i] = (y31 * Hxx[i] + y12 * Hxy[i]) / (2 * A); B[9 + i] = (-x31 * Hyx[i] - x12 * Hyy[i]) / (2 * A); B[18 + i] = (-x31 * Hxx[i] - x12 * Hxy[i] + y31 * Hyx[i] + y12 * Hyy[i]) / (2 * A); }
    return B;
  };
}

// What pulls and bends a triangle, from how its corners moved, and that as one number to hold against what the metal can take.
export type Six = [number, number, number, number, number, number]; // stretching along x, y and across, then bending the same, all as stress at the face
export function stressOf(made: Made, t: number, u: (corner: number, way: number) => number): Six {
  const moved = [0, 1, 2].map((c) => [0, 3].flatMap((k) => { const v: Vec = [u(c, k), u(c, k + 1), u(c, k + 2)]; return made.R.map((axis) => dot(axis, v)); }));
  const e = times(made.strain, Float64Array.from(moved.flatMap((one) => [one[0], one[1], one[5]])), 3, 9, 1);
  const k = times(made.curve(1 / 3, 1 / 3), Float64Array.from(moved.flatMap((one) => [one[2], one[3], one[4]])), 3, 9, 1);
  const [s, b] = [times(made.D, e, 3, 3, 1), times(made.D, k, 3, 3, 1).map((one) => (one * t) / 2)];
  return [s[0], s[1], s[2], b[0], b[1], b[2]];
}
export const mises = ([a, b, c, d, e, f]: Six): number => Math.max(...[1, -1].map((k) => { const [x, y, z] = [a + k * d, b + k * e, c + k * f]; return Math.sqrt(x * x - x * y + y * y + 3 * z * z); }));

// One corner carried by others, as if welded to them: it moves and turns with the place they share. Stiff, but not so stiff that the sum loses its way.
export function carried(from: Vec, on: Vec[], share: number[], stiff: number): M {
  const spot = on.reduce<Vec>((sum, p, i) => [0, 1, 2].map((k) => sum[k] + p[k] * share[i]) as Vec, [0, 0, 0]);
  const [rx, ry, rz] = minus(from, spot);
  const n = 6 * (on.length + 1);
  const G = new Float64Array(6 * n);
  for (let k = 0; k < 6; k += 1) G[k * n + k] = 1;
  share.forEach((w, i) => { const at = 6 * (i + 1); for (let k = 0; k < 6; k += 1) G[k * n + at + k] = -w; const lever = [0, rz, -ry, -rz, 0, rx, ry, -rx, 0]; for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) G[r * n + at + 3 + c] = -w * lever[r * 3 + c]; });
  const K = new Float64Array(n * n);
  for (let k = 0; k < 6; k += 1) { const one = stiff * (k < 3 ? 1 : 100); for (let i = 0; i < n; i += 1) { const x = G[k * n + i] * one; if (x) for (let j = 0; j < n; j += 1) K[i * n + j] += x * G[k * n + j]; } }
  return K;
}
