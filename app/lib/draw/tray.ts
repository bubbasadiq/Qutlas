// Sheet folded up on up to four sides, with corners that close: trays, lids, housings and panels.
// The front and back run past the bends to the outside corner. The sides stop just inside them, so each corner is one straight seam to weld or leave.
import { combine } from './combine.ts';
import type { Params } from './forms.ts';
import { areaOf, type Loop } from './shapes.ts';
import type { Vec } from './vec.ts';

// One flat side: where it lies on the flat sheet, and where its corner and two directions are once folded, along the middle of the sheet.
export type Face = { x: number; y: number; w: number; h: number; o: Vec; U: Vec; V: Vec };
type Push = { loops: Loop[]; at: Vec; U: Vec; V: Vec; W: Vec };
export type Tray = { solids: Push[]; faces: Face[]; loops: Loop[]; bends: [number, number, number, number][]; width: number; height: number; mm3: number; walls: Walls };
export type Walls = { front: number; back: number; left: number; right: number; lip: number };

export const GAP = 0.5; // between a side and the wall it meets
export const leastWall = (t: number) => 6 * t; // shorter than this and a bender cannot hold it
const stretch = (t: number) => (Math.PI / 2) * 1.4 * t; // how much flat sheet a square fold uses, with the inside of the fold as round as the sheet is thick
const X: Vec = [1, 0, 0]; const Y: Vec = [0, 1, 0]; const Z: Vec = [0, 0, 1];
const back_ = (v: Vec): Vec => [-v[0] || 0, -v[1] || 0, -v[2] || 0];

// Walls no shorter than can be folded, and a lip only where there is room for it.
export function wallsOf({ w, deep, front, back, left, right, lip, t }: Params): Walls {
  const wall = (n: number) => (n > 0 ? Math.max(n, 4 * t + 1) : 0);
  const all = { front: wall(front), back: wall(back), left: wall(left), right: wall(right) };
  const low = Math.min(...Object.values(all).filter((n) => n > 0), Infinity);
  const fits = lip > 0 && low > 4 * t + 2 && lip * 2 + 4 * t < Math.min(w, deep);
  return { ...all, lip: fits ? Math.max(lip, 2 * t + 1) : 0 };
}

export function trayOf(p: Params): Tray {
  const { w: W, deep: D, t } = p;
  const walls = wallsOf(p);
  const { front, back, left, right, lip } = walls;
  const c = stretch(t);
  const [x0, x1, z0, z1] = [left ? 2 * t : 0, right ? W - 2 * t : W, front ? 2 * t : 0, back ? D - 2 * t : D];
  const solids: Push[] = [];
  const arc = (cx: number, cy: number, r: number, from: number, to: number): Loop => Array.from({ length: 9 }, (_, i) => { const a = ((from + ((to - from) * i) / 8) * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  const top = (wall: number) => (lip ? wall - 2 * t : wall);
  // The base with the walls at two ends of it, seen end on.
  const section = (long: number, a: number, b: number): Loop => [
    ...(a ? [[0, top(a)] as [number, number], ...arc(2 * t, 2 * t, 2 * t, 180, 270)] : [[0, 0] as [number, number]]),
    ...(b ? [...arc(long - 2 * t, 2 * t, 2 * t, 270, 360), [long, top(b)] as [number, number], [long - t, top(b)] as [number, number], ...arc(long - 2 * t, 2 * t, t, 360, 270)] : [[long, 0] as [number, number], [long, t] as [number, number]]),
    ...(a ? [...arc(2 * t, 2 * t, t, 270, 180), [t, top(a)] as [number, number]] : [[0, t] as [number, number]]),
  ];
  // front to back is the same section laid along z. Its outline goes the other way round there, which the kernel does not mind.
  const alongZ = (loop: Loop, from: number, to: number) => { if (to > from) solids.push({ loops: [loop], at: [0, 0, from], U: X, V: Y, W: [0, 0, to - from] }); };
  const alongX = (loop: Loop, from: number, to: number) => { if (to > from) solids.push({ loops: [loop], at: [from, 0, 0], U: Z, V: Y, W: [to - from, 0, 0] }); };
  const slab = (a: number, b: number, low: number, high: number): Loop => [[a, low], [b, low], [b, high], [a, high]];
  alongX(section(D, front, back), x0, x1);
  if (left || right) alongZ(section(W, left, right), z0, z1);
  const reach = { x: 2 * t, z: t - GAP }; // how far the front runs past its bend, and how far the sides run past theirs
  for (const [wall, a] of [[front, 0], [back, D - t]] as const) if (wall) { const face = slab(a, a + t, 2 * t, top(wall)); if (left) alongX(face, 0, x0); if (right) alongX(face, x1, W); }
  for (const [wall, a] of [[left, 0], [right, W - t]] as const) if (wall) { const face = slab(a, a + t, 2 * t, top(wall)); if (front) alongZ(face, z0 - reach.z, z0); if (back) alongZ(face, z1, z1 + reach.z); }

  // ---- laid flat, seen from inside with the front at the bottom
  const flap = (wall: number) => (wall ? c + (top(wall) - 2 * t) + (lip ? c + lip - 2 * t : 0) : 0);
  const [L, F] = [flap(left), flap(front)];
  const [bw, bd] = [x1 - x0, z1 - z0];
  const rects: [number, number, number, number][] = [[L, F, bw, bd]];
  const bends: Tray['bends'] = [];
  const faces: Face[] = [{ x: L, y: F, w: bw, h: bd, o: [x0, t / 2, z0], U: X, V: Z }];
  const ez = [front ? reach.z : 0, back ? reach.z : 0];
  const ex = [left ? reach.x : 0, right ? reach.x : 0];
  const lz = [front && lip ? lip + GAP : z0, back && lip ? D - lip - GAP : z1];
  const lx = [x0 + (left ? GAP : 0), x1 - (right ? GAP : 0)];
  const curl = (wall: number, far: boolean, long: number): Loop => { // the lip and the bend under it, seen end on
    const flip = (loop: Loop): Loop => (far ? loop.map(([x, y]): [number, number] => [long - x, y]).reverse() : loop);
    return flip([[0, top(wall) - t / 2], [t, top(wall) - t / 2], ...arc(2 * t, wall - 2 * t, t, 180, 90), [lip, wall - t], [lip, wall], ...arc(2 * t, wall - 2 * t, 2 * t, 90, 180)]);
  };
  for (const side of ['left', 'right'] as const) {
    const wall = walls[side];
    if (!wall) continue;
    const far = side === 'right';
    const h = top(wall) - 2 * t;
    const edge = far ? L + bw : L; // where the base stops
    const put = (from: number, long: number, y: number, tall: number) => { const x = far ? edge + from : edge - from - long; rects.push([x, y, long, tall]); return x; };
    put(0, c, F, bd);
    bends.push(far ? [edge + c / 2, F, edge + c / 2, F + bd] : [edge - c / 2, F, edge - c / 2, F + bd]);
    const x = put(c, h, F - ez[0], bd + ez[0] + ez[1]);
    faces.push({ x, y: F - ez[0], w: h, h: bd + ez[0] + ez[1], o: [far ? W - t / 2 : t / 2, far ? 2 * t : 2 * t + h, z0 - ez[0]], U: far ? Y : back_(Y), V: Z });
    if (!lip || lz[1] - lz[0] < 5) continue;
    alongZ(curl(wall, far, W), lz[0], lz[1]);
    const y = F + lz[0] - z0;
    const tall = lz[1] - lz[0];
    put(c + h, c, y, tall);
    const at = far ? edge + 1.5 * c + h : edge - 1.5 * c - h;
    bends.push([at, y, at, y + tall]);
    const xl = put(2 * c + h, lip - 2 * t, y, tall);
    faces.push({ x: xl, y, w: lip - 2 * t, h: tall, o: [far ? W - 2 * t : lip, wall - t / 2, lz[0]], U: back_(X), V: Z });
  }
  for (const side of ['front', 'back'] as const) {
    const wall = walls[side];
    if (!wall) continue;
    const far = side === 'back';
    const h = top(wall) - 2 * t;
    const edge = far ? F + bd : F;
    const put = (from: number, long: number, x: number, wide: number) => { const y = far ? edge + from : edge - from - long; rects.push([x, y, wide, long]); return y; };
    put(0, c, L, bw);
    bends.push(far ? [L, edge + c / 2, L + bw, edge + c / 2] : [L, edge - c / 2, L + bw, edge - c / 2]);
    const y = put(c, h, L - ex[0], bw + ex[0] + ex[1]);
    faces.push({ x: L - ex[0], y, w: bw + ex[0] + ex[1], h, o: [x0 - ex[0], far ? 2 * t : 2 * t + h, far ? D - t / 2 : t / 2], U: X, V: far ? Y : back_(Y) });
    if (!lip || lx[1] - lx[0] < 5) continue;
    alongX(curl(wall, far, D), lx[0], lx[1]);
    const x = L + lx[0] - x0;
    const wide = lx[1] - lx[0];
    put(c + h, c, x, wide);
    const at = far ? edge + 1.5 * c + h : edge - 1.5 * c - h;
    bends.push([x, at, x + wide, at]);
    const yl = put(2 * c + h, lip - 2 * t, x, wide);
    faces.push({ x, y: yl, w: wide, h: lip - 2 * t, o: [lx[0], wall - t / 2, far ? D - 2 * t : lip], U: X, V: back_(Z) });
  }
  const r = (n: number) => Math.round(n * 1000) / 1000;
  const loops = combine('union', ...(rects.map(([x, y, w, h]) => [[[r(x), r(y)], [r(x + w), r(y)], [r(x + w), r(y + h)], [r(x), r(y + h)]]]) as [Loop[], ...Loop[][]])).flat().map((loop) => straight(loop.slice(0, -1) as Loop));
  const width = L + bw + flap(right);
  const height = F + bd + flap(back);
  return { solids, faces, loops, bends, width, height, mm3: loops.reduce((sum, loop) => sum + areaOf(loop), 0) * t, walls };
}
// Without points in the middle of a straight side.
const straight = (loop: Loop): Loop => loop.filter((q, i) => { const [p, s] = [loop[(i + loop.length - 1) % loop.length], loop[(i + 1) % loop.length]]; return Math.abs((q[0] - p[0]) * (s[1] - q[1]) - (q[1] - p[1]) * (s[0] - q[0])) > 1e-4; });

// A lid that drops over a tray, standing on its walls.
export const lidFor = ({ w, deep, t }: Params, lap: number): Params => { const room = 2 * (t + 0.8); return { w: w + room, deep: deep + room, front: lap, back: lap, left: lap, right: lap, lip: 0, t }; };
