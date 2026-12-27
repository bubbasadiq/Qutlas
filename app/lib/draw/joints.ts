// How bars drawn by hand meet. People draw to the middle of things. Steel stops at the face, so ends are cut back or run over to make real joints.
import type { BarItem, Part } from './job.ts';
import { profileOf, reachIn } from './section.ts';
import { ways, type View } from './solid.ts';

type Point = [number, number];
type Line = { id: string; a: Point; b: Point; size: number; z: number; fixed: boolean; round?: boolean };
export const endsOf = (item: BarItem): [Point, Point] => { const t = ((item.turn ?? 0) * Math.PI) / 180; const [dx, dy] = [(Math.cos(t) * item.length) / 2, (Math.sin(t) * item.length) / 2]; return [[item.x - dx, item.y - dy], [item.x + dx, item.y + dy]]; };
const r1 = (n: number) => Math.round(n * 10) / 10;
// A bar from one point to another. Square ones are kept exactly square.
export function fromEnds(a: Point, b: Point): Pick<BarItem, 'x' | 'y' | 'turn' | 'length'> {
  let turn = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  for (const straight of [-180, -90, 0, 90, 180]) if (Math.abs(turn - straight) < 0.15) turn = straight;
  turn = ((turn % 180) + 180) % 180;
  return { x: r1((a[0] + b[0]) / 2), y: r1((a[1] + b[1]) / 2), turn: Math.round(turn * 100) / 100, length: Math.max(1, r1(Math.hypot(b[0] - a[0], b[1] - a[1]))) };
}

const near = (p: Point, { a, b }: Line) => { const [dx, dy] = [b[0] - a[0], b[1] - a[1]]; const n = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / n)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };

// The bars the drawing made itself, as lines seen from this side.
export function partLines(parts: Part[], view: View): Line[] {
  const { across, up, into } = ways[view];
  return parts.flatMap((part) => {
    if (part.kind !== 'tube' || part.item || part.axis === into) return [];
    const middle = part.at.map((n, i) => n + (i === part.axis ? part.length : part.size) / 2);
    const [dx, dy] = part.axis === across ? [part.length / 2, 0] : [0, part.length / 2];
    return [{ id: part.id, a: [middle[across] - dx, middle[up] - dy] as Point, b: [middle[across] + dx, middle[up] + dy] as Point, size: part.size, z: middle[into], fixed: true }];
  });
}
// How tall it looks from the side it is drawn from.
export const sizeIn = ({ section, size, roll }: BarItem) => { const own = section ? profileOf(section) : null; return own ? reachIn(own, roll).across : size; };
export const barLine = (item: BarItem): Line => { const [a, b] = endsOf(item); return { id: item.id, a, b, size: sizeIn(item), z: item.z, fixed: false, round: Boolean(item.section && profileOf(item.section)?.round) }; };

const touches = (p: Point, own: Line, other: Line) => Math.abs(own.z - other.z) < (own.size + other.size) / 2 && near(p, other) <= other.size / 2 + 3;

// An end as it is cut: where its middle is, and how far it leans for each mm across the bar.
export type End = { at: Point; lean: number; on?: string }; // on: shaped to sit on this round bar, whose middle it is drawn to
export type Joint = { x: number; y: number; size: number; id: string };

// Where each end really stops, and every place two bars meet.
export function solveJoints(bars: BarItem[], fixed: (view: View) => Line[]) {
  const ends = new Map<string, [End, End][]>(); // the lengths each bar is really made of
  const joints: Joint[] = [];
  for (const item of bars) {
    const own = barLine(item);
    if (!item.join) continue;
    const others = [...bars.filter((other) => other.id !== item.id && other.view === item.view && other.join).map(barLine), ...fixed(item.view)];
    const [ux, uy] = [(own.b[0] - own.a[0]) / item.length, (own.b[1] - own.a[1]) / item.length];
    const cut = [own.a, own.b].map((end, which) => {
      const [dx, dy] = which ? [-ux, -uy] : [ux, uy]; // pointing in from this end
      let trim: number | null = null; // how far in the end moves
      let lean = 0;
      let on: string | undefined;
      let cover = 0; // how far out it runs to close a corner
      for (const other of others) {
        if (!touches(end, own, other)) continue;
        const long = Math.hypot(other.b[0] - other.a[0], other.b[1] - other.a[1]) || 1;
        const [vx, vy] = [(other.b[0] - other.a[0]) / long, (other.b[1] - other.a[1]) / long];
        const sin = dx * vy - dy * vx;
        if (Math.abs(sin) < 0.17) continue; // in line with each other
        const t = ((other.a[0] - end[0]) * vy - (other.a[1] - end[1]) * vx) / sin; // where the two middle lines cross
        const corner = !other.fixed && Math.min(Math.hypot(end[0] - other.a[0], end[1] - other.a[1]), Math.hypot(end[0] - other.b[0], end[1] - other.b[1])) <= (own.size + other.size) / 2 + 3;
        const face = other.size / 2 / Math.abs(sin);
        // At a corner the flatter bar runs through and the other stops under it.
        const through = corner && (Math.abs(ux) > Math.abs(vx) + 0.01 || (Math.abs(Math.abs(ux) - Math.abs(vx)) <= 0.01 && own.id < other.id));
        // A line across the end, leaning this much along the bar for each mm across it.
        const leaning = ([lx, ly]: Point) => { const across = -lx * uy + ly * ux; return Math.abs(across) < 0.05 ? 0 : (lx * ux + ly * uy) / across; };
        if (corner && (Math.abs(sin) < 0.97 || own.round || other.round)) { // not square: both are cut down the middle of the angle
          const [from, to] = Math.hypot(end[0] - other.a[0], end[1] - other.a[1]) < Math.hypot(end[0] - other.b[0], end[1] - other.b[1]) ? [other.a, other.b] : [other.b, other.a];
          const half: Point = [dx + (to[0] - from[0]) / long, dy + (to[1] - from[1]) / long];
          if (Math.hypot(...half) > 0.1 && (trim === null || t > trim)) { trim = t; lean = leaning(half); on = undefined; }
        } else if (through) cover = Math.max(cover, Math.min(face, other.size) - t);
        else if (trim === null || t + face > trim) { [trim, on] = other.round ? [t, other.id] : [t + face, undefined]; lean = on ? 0 : leaning([vx, vy]); }
        joints.push({ x: end[0] + dx * t, y: end[1] + dy * t, size: Math.max(own.size, other.size), id: `${item.id}${which ? 'b' : 'a'}` });
      }
      const by = trim ?? -cover;
      return { at: [end[0] + dx * by, end[1] + dy * by] as Point, lean: Math.abs(lean) < 0.01 ? 0 : lean, ...(on ? { on } : {}) };
    }) as [End, End];
    if ((cut[1].at[0] - cut[0].at[0]) * ux + (cut[1].at[1] - cut[0].at[1]) * uy <= 5) continue;
    // Two bars cannot be in the same place. Where they cross, the flatter one runs on and this one is cut either side of it.
    const along = (p: Point) => (p[0] - own.a[0]) * ux + (p[1] - own.a[1]) * uy;
    const gaps = others.flatMap((other) => {
      const long = Math.hypot(other.b[0] - other.a[0], other.b[1] - other.a[1]) || 1;
      const [vx, vy] = [(other.b[0] - other.a[0]) / long, (other.b[1] - other.a[1]) / long];
      const sin = ux * vy - uy * vx;
      if (Math.abs(sin) < 0.17 || Math.abs(own.z - other.z) >= (own.size + other.size) / 2 - 0.5) return [];
      const t = ((other.a[0] - own.a[0]) * vy - (other.a[1] - own.a[1]) * vx) / sin;
      const s = (own.a[0] + ux * t - other.a[0]) * vx + (own.a[1] + uy * t - other.a[1]) * vy;
      const [mine, theirs] = [own.size / 2 + 3, other.fixed ? -own.size / 2 : own.size / 2 + 3];
      if (t <= along(cut[0].at) + mine || t >= along(cut[1].at) - mine || s <= theirs || s >= long - theirs) return [];
      const runs = !other.fixed && (Math.abs(ux) > Math.abs(vx) + 0.01 || (Math.abs(Math.abs(ux) - Math.abs(vx)) <= 0.01 && own.id < other.id));
      if (runs) return [];
      const across = -vx * uy + vy * ux;
      const lean = Math.abs(across) < 0.05 ? 0 : (vx * ux + vy * uy) / across;
      return [other.round ? { t, face: 0, lean: 0, on: other.id } : { t, face: other.size / 2 / Math.abs(sin), lean: Math.abs(lean) < 0.01 ? 0 : lean }];
    }).sort((a, b) => a.t - b.t);
    const spot = (t: number): Point => [own.a[0] + ux * t, own.a[1] + uy * t];
    const lengths: [End, End][] = [];
    let start = cut[0];
    for (const gap of gaps) { lengths.push([start, { at: spot(gap.t - gap.face), lean: gap.lean, on: gap.on }]); start = { at: spot(gap.t + gap.face), lean: gap.lean, on: gap.on }; }
    lengths.push([start, cut[1]]);
    ends.set(item.id, lengths.filter(([a, b]) => along(b.at) - along(a.at) >= 20));
  }
  const places: Joint[] = [];
  for (const joint of joints) if (!places.some((place) => Math.hypot(place.x - joint.x, place.y - joint.y) < joint.size * 0.8)) places.push(joint);
  return { ends, places };
}

// Moving a bar takes with it the ends of whatever is joined to it, so a frame stays a frame.
export function carried(bars: BarItem[], moving: string[], dx: number, dy: number): Map<string, Pick<BarItem, 'x' | 'y' | 'turn' | 'length'>> {
  const out = new Map<string, Pick<BarItem, 'x' | 'y' | 'turn' | 'length'>>();
  const movers = bars.filter((bar) => moving.includes(bar.id) && bar.join).map(barLine);
  for (const bar of bars) {
    if (moving.includes(bar.id) || !bar.join) continue;
    const own = barLine(bar);
    let changed = false;
    const ends = [own.a, own.b].map((end): Point => { if (!movers.some((mover) => bars.find((one) => one.id === mover.id)!.view === bar.view && touches(end, own, mover))) return end; changed = true; return [end[0] + dx, end[1] + dy]; });
    if (!changed) continue;
    // An upright stays upright: sideways it only moves if both its ends do, and the same for a level one.
    const upright = Math.abs(own.a[0] - own.b[0]) < 0.5;
    const level = Math.abs(own.a[1] - own.b[1]) < 0.5;
    const both = ends[0] !== own.a && ends[1] !== own.b;
    if (!both && upright) ends.forEach((end, i) => { end[0] = [own.a, own.b][i][0]; });
    if (!both && level) ends.forEach((end, i) => { end[1] = [own.a, own.b][i][1]; });
    if (Math.hypot(ends[1][0] - ends[0][0], ends[1][1] - ends[0][1]) < 20) continue;
    out.set(bar.id, fromEnds(ends[0], ends[1]));
  }
  return out;
}
