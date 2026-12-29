// Pulling a place on a freeform piece in or out, by hand. It fades away smoothly round the edge, so a seat can be dished and a handle can fit the fingers.
import type { Made } from './forms.ts';
import { cross, dot, minus, plus, scaled, size, type Vec } from './vec.ts';

// on: which part of the skin. at: on the side, how far along (0 to 1) and how far round (degrees). On an end, across and up as a share of half its size.
// So a pull stays where it belongs when the piece is stretched or its sections change.
// d: out, or in when it is under 0. r: how far it reaches. f: 0 fades all the way, 1 has a flat floor and a quick edge. m: 1 the same on the other side, 2 front to back, 3 both. n: how many times round it
export type Pull = { id: string; on: 'side' | 'start' | 'end'; at: [number, number]; d: number; r: number; f?: number; m?: 1 | 2 | 3; n?: number };
export type Place = { at: Vec; out: Vec }; // a spot on the untouched skin, and the way it looks

export const mostPulls = 24;
const quick = 0.85; // a firm edge still has some slope
const fade = (share: number, f = 0) => { const flat = f * quick; if (share >= 1) return 0; if (share <= flat) return 1; const x = (share - flat) / (1 - flat); return (1 - x * x) ** 2; };
const unit = (one: Vec): Vec => scaled(one, 1 / (size(one) || 1));

// The same pull wherever it is repeated.
export function copiesOf({ on, at: [a, b], m, n = 1 }: Pull): [number, number][] {
  const turned = Array.from({ length: Math.max(1, Math.round(n)) }, (_, i): [number, number] => {
    const by = (i * 360) / Math.max(1, Math.round(n));
    if (on === 'side') return [a, b + by];
    const [c, s] = [Math.cos((by * Math.PI) / 180), Math.sin((by * Math.PI) / 180)];
    return [a * c - b * s, a * s + b * c];
  });
  const over = (spot: [number, number], way: 1 | 2): [number, number] => (on === 'side' ? [spot[0], way === 1 ? 180 - spot[1] : -spot[1]] : way === 1 ? [-spot[0], spot[1]] : [spot[0], -spot[1]]);
  const ways: number = m ?? 0;
  const all = turned.flatMap((spot) => { const list = ways & 1 ? [spot, over(spot, 1)] : [spot]; return ways & 2 ? [...list, ...list.map((one) => over(one, 2))] : list; });
  const near = (p: [number, number], q: [number, number]) => (on === 'side' ? Math.abs(p[0] - q[0]) < 1e-6 && Math.abs((((p[1] - q[1]) % 360) + 540) % 360 - 180) < 0.5 : Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.01);
  return all.filter((one, i) => !all.slice(0, i).some((other) => near(one, other)));
}

// Splits what is near a pull until it is fine enough to bend. Every shared edge is split for both sides, so the skin stays closed.
function finer(points: number[], faces: number[][], inner: boolean[], near: { at: Vec; r: number; f: number }[], most = 60000) {
  const fine = near.map((one) => ({ ...one, want: 1.3 * Math.max(0.6, (one.r * (1 - one.f * quick)) / 5, one.r / 24) }));
  const at = (i: number): Vec => [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]];
  for (let go = 0; go < 9 && faces.length < most; go += 1) {
    const cut = new Map<number, number>();
    const long = (i: number, j: number) => {
      const [ax, ay, az, bx, by, bz] = [points[i * 3], points[i * 3 + 1], points[i * 3 + 2], points[j * 3], points[j * 3 + 1], points[j * 3 + 2]];
      const far = Math.sqrt((ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2);
      for (const { at: [x, y, z], r, want } of fine) if (far > want && Math.sqrt(((ax + bx) / 2 - x) ** 2 + ((ay + by) / 2 - y) ** 2 + ((az + bz) / 2 - z) ** 2) < r + far / 2) return true;
      return false;
    };
    const key = (i: number, j: number) => (i < j ? i * 2097152 + j : j * 2097152 + i);
    const middle = (i: number, j: number) => {
      const name = key(i, j);
      const got = cut.get(name);
      if (got !== undefined) return got;
      if (!long(i, j)) { cut.set(name, -1); return -1; }
      const [a, b] = [at(i), at(j)];
      const n = points.length / 3;
      points.push(...a.map((x, k) => (x + b[k]) / 2));
      inner.push(inner[i] && inner[j]);
      cut.set(name, n);
      return n;
    };
    const next: number[][] = [];
    for (const face of faces) {
      const mids = [middle(face[0], face[1]), middle(face[1], face[2]), middle(face[2], face[0])];
      const cuts = mids.filter((one) => one >= 0).length;
      if (!cuts) { next.push(face); continue; }
      if (cuts === 3) { const [a, b, c] = face; const [x, y, z] = mids; next.push([a, x, z], [x, b, y], [z, y, c], [x, y, z]); continue; }
      const from = cuts === 1 ? mids.findIndex((one) => one >= 0) : (mids.findIndex((one) => one < 0) + 1) % 3; // turned round so the first edge is one that is cut
      const [a, b, c] = [0, 1, 2].map((k) => face[(from + k) % 3]);
      const [x, y] = [mids[from], mids[(from + 1) % 3]];
      if (cuts === 1) { next.push([a, x, c], [x, b, c]); continue; }
      next.push([x, b, y]);
      if (size(minus(at(a), at(y))) < size(minus(at(x), at(c)))) next.push([a, x, y], [a, y, c]); else next.push([a, x, c], [x, y, c]);
    }
    const done = next.length === faces.length;
    faces = next;
    if (done) break;
  }
  return faces;
}

const turnsOf = (points: number[], faces: number[][]) => faces.map(([a, b, c]) => { const p = (i: number): Vec => [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]]; return cross(minus(p(b), p(a)), minus(p(c), p(a))); });

// The skin with every pull in it. from: the first corner of the hollow inside, which goes the same way as the outside so the wall keeps its thickness.
// bad: the pulls that go so steeply the skin runs through itself.
export function pulledSkin(made: Made, from: number, wall: number, pulls: { pull: Pull; places: Place[] }[]): { made: Made; bad: string[] } {
  const live = pulls.filter(({ pull }) => Math.abs(pull.d) > 0.01);
  if (!live.length) return { made, bad: [] };
  const points = [...made.points];
  const inner = Array.from({ length: points.length / 3 }, (_, i) => i >= from);
  const triangles = made.faces.flatMap((face) => face.slice(2).map((_, i) => [face[0], face[i + 1], face[i + 2]]));
  const faces = finer(points, triangles, inner, live.flatMap(({ pull, places }) => places.map(({ at }) => ({ at, r: pull.r, f: pull.f ?? 0 }))));
  const flat = turnsOf(points, faces);
  const out: Vec[] = inner.map(() => [0, 0, 0]);
  faces.forEach((face, i) => { for (const k of face) out[k] = plus(out[k], flat[i]); });
  const moved = [...points];
  const mover = new Map<number, string>();
  for (let i = 0; i < inner.length; i += 1) {
    const p: Vec = [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]];
    const looks = scaled(unit(out[i]), inner[i] ? -1 : 1);
    let far = 0;
    for (const { pull, places } of live) {
      let best: Vec | null = null;
      let most = 0;
      for (const place of places) {
        const share = size(minus(p, inner[i] ? minus(place.at, scaled(place.out, wall)) : place.at)) / pull.r;
        if (share >= 1) continue;
        const turn = Math.min(1, Math.max(0, (dot(looks, place.out) + 0.3) / 0.9)); // what looks the other way stays put
        const much = fade(share, pull.f) * turn * turn * (3 - 2 * turn);
        if (much > most) { most = much; best = place.out; }
      }
      if (!best) continue;
      for (let k = 0; k < 3; k += 1) moved[i * 3 + k] += best[k] * most * pull.d;
      if (most * Math.abs(pull.d) > far) { far = most * Math.abs(pull.d); mover.set(i, pull.id); }
    }
  }
  const wrong = new Map<string, number>(); // how much of the skin has turned over
  turnsOf(moved, faces).forEach((now, i) => { const who = mover.get(faces[i][0]) ?? mover.get(faces[i][1]) ?? mover.get(faces[i][2]); if (who && dot(now, flat[i]) < -0.05 * size(now) * size(flat[i])) wrong.set(who, (wrong.get(who) ?? 0) + size(flat[i])); });
  const bad = live.filter(({ pull }) => (wrong.get(pull.id) ?? 0) > 0.02 * pull.r ** 2).map(({ pull }) => pull.id);
  return { made: { points: moved.map((n) => Math.round(n * 1e4) / 1e4), faces }, bad };
}

// How far it is from the skin at a spot straight in, to each place it comes out or in again.
export function through({ points, faces }: Made, { at, out }: Place): number[] {
  const way = scaled(out, -1);
  const lift = 1.5; // from just off the skin, since a spot on a curve is never quite on its flat sides
  const from = plus(at, scaled(out, lift));
  const p = (i: number): Vec => [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]];
  const hits: number[] = [];
  for (const face of faces) for (let k = 1; k + 1 < face.length; k += 1) {
    const [a, b, c] = [p(face[0]), p(face[k]), p(face[k + 1])];
    const [e, g] = [minus(b, a), minus(c, a)];
    const h = cross(way, g);
    const det = dot(e, h);
    if (Math.abs(det) < 1e-12) continue;
    const s = minus(from, a);
    const u = dot(s, h) / det;
    const q = cross(s, e);
    const v = dot(way, q) / det;
    if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue;
    const t = dot(g, q) / det;
    if (t > 0) hits.push(t);
  }
  const all = hits.sort((a, b) => a - b).filter((t, i, list) => !i || t - list[i - 1] > 0.02);
  return all.slice(1).map((t) => t - all[0]);
}
