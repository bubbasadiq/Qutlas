// Steelwork: what goes between bars, across their corners and on their ends, and cutting them back to each other.
import { capEnd, steelEnds, swap, sectionOf, newForm, settled, ownShape } from './craft.ts';
import { asItem, itemOf, partRects, putDown, remove, type NewItem } from './edit.ts';
import { combine } from './combine.ts';
import { endsOf, fromEnds, sizeIn } from './joints.ts';
import { outlineIn, type BarItem, type Drawing, type Edits, type ShapeItem } from './job.ts';
import { nodesOf } from './outline.ts';
import { profileOf } from './section.ts';
import { areaOf, boxOf, turned, type Loop } from './shapes.ts';
import { cornersOf, ways, type View } from './solid.ts';
import { arcBar, arcThrough, bentBar } from './curves.ts';

export type P = [number, number];
type Done = { edits: Edits; ids: string[] };
const none = (edits: Edits): Done => ({ edits, ids: [] });
const r1 = (n: number) => Math.round(n * 10) / 10;
const far = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const along = (a: P, b: P, by: number): P => { const long = far(a, b) || 1; return [a[0] + ((b[0] - a[0]) * by) / long, a[1] + ((b[1] - a[1]) * by) / long]; };

export function barOf(edits: Edits, drawing: Drawing, id: string): BarItem | null {
  const part = drawing.parts.find((one) => one.id === id);
  const one = itemOf(edits, id) ?? (part && asItem(part));
  return one?.type === 'bar' && !one.tilt?.some(Boolean) ? ({ ...one, id } as BarItem) : null;
}
const both = (edits: Edits, drawing: Drawing, ids: string[]): [BarItem, BarItem] | null => { const [a, b] = ids.map((id) => barOf(edits, drawing, id)); return ids.length === 2 && a && b && a.view === b.view ? [a, b] : null; };
// Where two lines cross, and how far along each: 0 at its start, 1 at its end.
function crossing([a, b]: [P, P], [c, d]: [P, P]): { p: P; s: number; t: number } | null {
  const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]];
  const by = ux * vy - uy * vx;
  if (Math.abs(by) < 1e-4 * Math.hypot(ux, uy) * Math.hypot(vx, vy)) return null;
  const s = ((c[0] - a[0]) * vy - (c[1] - a[1]) * vx) / by;
  return { p: [a[0] + ux * s, a[1] + uy * s], s, t: ((c[0] - a[0]) * uy - (c[1] - a[1]) * ux) / by };
}
const barLike = (from: BarItem, a: P, b: P, section?: string): NewItem => { const { id: _, x: _x, y: _y, turn: _t, length: _l, shelf: _s, like: _k, ...rest } = from; void _; void _x; void _y; void _t; void _l; void _s; void _k; const profile = section ? profileOf(section) : null; return { ...rest, ...(profile ? { section, size: profile.h } : {}), join: true, ...fromEnds(a, b) } as NewItem; };
const plateOf = (view: View, z: number, t: number, points: P[], m?: BarItem['m']): NewItem => { const box = boxOf([points]); return { type: 'shape', shape: 'own', view, x: r1(box.x + box.w / 2), y: r1(box.y + box.h / 2), z, w: r1(box.w), h: r1(box.h), t, ...(m ? { m } : {}), path: [nodesOf((areaOf(points) < 0 ? [...points].reverse() : points).map(([x, y]): P => [x - box.x, y - box.y]), box.w, box.h)] } as NewItem; };

// The arms of a corner: which ways each bar leaves the place they meet.
function arms([a, b]: [BarItem, BarItem]) {
  const [A, B] = [endsOf(a), endsOf(b)];
  const at = crossing(A, B);
  if (!at) return null;
  const reach = (a.size + b.size) / 2 + 5;
  if ([[A, at.s], [B, at.t]].some(([line, k]) => { const long = far(...(line as [P, P])); return (k as number) * long < -reach || ((k as number) - 1) * long > reach; })) return null;
  const ways_ = (line: [P, P]) => line.filter((end) => far(end, at.p) > reach);
  return { p: at.p, a: ways_(A), b: ways_(B) };
}
// Triangular plates in the corners where two bars meet, with the tip taken off for the weld.
export function gusset(edits: Edits, drawing: Drawing, ids: string[], size: number, t: number): Done {
  const pair = both(edits, drawing, ids);
  const found = pair && arms(pair);
  if (!pair || !found) return none(edits);
  const [a, b] = pair;
  const plates = found.a.flatMap((u) => found.b.flatMap((v): NewItem[] => {
    const [du, dv] = [along([0, 0], [u[0] - found.p[0], u[1] - found.p[1]], 1), along([0, 0], [v[0] - found.p[0], v[1] - found.p[1]], 1)];
    const sin = Math.abs(du[0] * dv[1] - du[1] * dv[0]);
    if (sin < 0.2) return [];
    // Out to where the two inside faces meet.
    const [su, sv] = [sizeIn(b) / 2 / sin, sizeIn(a) / 2 / sin];
    const c: P = [found.p[0] + du[0] * su + dv[0] * sv, found.p[1] + du[1] * su + dv[1] * sv];
    const [nu, nv] = [Math.min(size, far(found.p, u) - su), Math.min(size, far(found.p, v) - sv)];
    if (Math.min(nu, nv) < 15) return [];
    const nip = Math.min(12, Math.min(nu, nv) * 0.15);
    const at = (x: number, y: number): P => [c[0] + du[0] * x + dv[0] * y, c[1] + du[1] * x + dv[1] * y];
    return [plateOf(a.view, a.z, t, [at(nip, 0), at(nu, 0), at(nu, nip), at(nip, nv), at(0, nv), at(0, nip)], a.m)];
  }));
  return plates.length ? putDown(edits, plates) : none(edits);
}
// A slanting bar across a corner, or from one end to the other of two that do not meet.
export function brace(edits: Edits, drawing: Drawing, ids: string[], size: number): Done {
  const pair = both(edits, drawing, ids);
  if (!pair) return none(edits);
  const [a] = pair;
  const found = arms(pair);
  if (found) { const [u, v] = [found.a, found.b].map((list) => list.slice().sort((p, q) => far(q, found.p) - far(p, found.p))[0]); if (!u || !v) return none(edits); return putDown(edits, [barLike(a, along(found.p, u, Math.min(size, far(found.p, u))), along(found.p, v, Math.min(size, far(found.p, v))))]); }
  return lattice(edits, drawing, ids, 1, true);
}
// Two bars running side by side, both the same way round, over the stretch they share.
function sided(edits: Edits, drawing: Drawing, ids: string[]) {
  const pair = both(edits, drawing, ids);
  if (!pair) return null;
  const [a, b] = pair;
  const [A, B0] = [endsOf(a), endsOf(b)];
  const [dx, dy] = [(A[1][0] - A[0][0]) / a.length, (A[1][1] - A[0][1]) / a.length];
  const run = (p: P) => (p[0] - A[0][0]) * dx + (p[1] - A[0][1]) * dy;
  const B = run(B0[0]) < run(B0[1]) ? B0 : ([B0[1], B0[0]] as [P, P]);
  const lean = Math.abs((dx * (B[1][1] - B[0][1]) - dy * (B[1][0] - B[0][0])) / b.length);
  if (lean > 0.75) return null;
  const [from, to] = [Math.max(0, run(B[0])), Math.min(a.length, run(B[1]))];
  if (to - from < 40) return null;
  const onA = (n: number): P => [A[0][0] + dx * n, A[0][1] + dy * n];
  const onB = (n: number): P => { const [s, e] = [run(B[0]), run(B[1])]; const k = (n - s) / (e - s || 1); return [B[0][0] + (B[1][0] - B[0][0]) * k, B[0][1] + (B[1][1] - B[0][1]) * k]; };
  return { a, b, from, to, onA, onB };
}
type Two = NonNullable<ReturnType<typeof sided>>;
// The clear stretch between them: from the inside face of whatever already stands at each end.
function clearRun(edits: Edits, drawing: Drawing, ids: string[], two: Two) {
  const ends = drawing.parts.flatMap((part) => { const bar = ids.includes(part.id) ? null : barOf(edits, drawing, part.id); if (!bar || bar.view !== two.a.view || Math.abs(bar.z - two.a.z) > bar.size) return []; const found = crossing([two.onA(0), two.onA(two.a.length)], endsOf(bar)); return found && found.t > -0.05 && found.t < 1.05 ? [{ at: found.s * two.a.length, half: sizeIn(bar) / 2 }] : []; });
  const start = ends.filter((one) => Math.abs(one.at - two.from) < one.half * 2 + 2).map((one) => one.at + one.half);
  const stop = ends.filter((one) => Math.abs(one.at - two.to) < one.half * 2 + 2).map((one) => one.at - one.half);
  return { lo: start.length ? Math.max(...start) : two.from, hi: stop.length ? Math.min(...stop) : two.to, walls: [start.length > 0, stop.length > 0] };
}
// Bars set between two others with no gap bigger than asked, the way a gate or railing is filled.
export function infill(edits: Edits, drawing: Drawing, ids: string[], gap: number, section?: string): Done {
  const two = sided(edits, drawing, ids);
  if (!two) return none(edits);
  const wide = section ? profileOf(section)!.h : two.a.size;
  const { lo, hi } = clearRun(edits, drawing, ids, two);
  const n = Math.max(1, Math.ceil((hi - lo - gap) / (gap + wide)));
  if (n > 200) return none(edits);
  const clear = (hi - lo - n * wide) / (n + 1);
  return putDown(edits, Array.from({ length: n }, (_, i) => { const at = lo + clear * (i + 1) + wide * (i + 0.5); return barLike(two.a, two.onA(at), two.onB(at), section); }));
}
// The web of a truss: zigzag, or uprights with slopes between. Where two meet on a bar their feet stand side by side, so each can be welded all round.
export function lattice(edits: Edits, drawing: Drawing, ids: string[], bays: number, uprights = false): Done {
  const two = sided(edits, drawing, ids);
  if (!two || bays < 1 || bays > 60) return none(edits);
  const { lo, hi, walls } = clearRun(edits, drawing, ids, two);
  const step = (hi - lo) / bays;
  const wide = two.a.size;
  const deep = far(two.onA((lo + hi) / 2), two.onB((lo + hi) / 2));
  const lean = Math.atan2(deep, uprights ? step : step / 2);
  // How far from where a slope meets the middle of a bar to the edge of its foot on the face, on the side it leans away from.
  const heel = wide / 2 / Math.sin(lean) - Math.min(sizeIn(two.a), sizeIn(two.b)) / 2 / Math.tan(lean) + 1;
  // Clear of what stands at that end, and far enough in from the end of the bar for the whole foot to stand on it.
  const need = (Math.max(two.a.size, two.b.size) + wide) / 2 + 5;
  const edge = [Math.max(walls[0] ? heel : 0, need - (lo - two.from)), Math.max(walls[1] ? heel : 0, need - (two.to - hi))];
  const web: NewItem[] = [];
  if (uprights) {
    const off = heel + wide / 2;
    if (step < off * 2 + wide) return none(edits);
    for (let i = 0; i < bays; i += 1) {
      const [x, y] = [lo + step * i, lo + step * (i + 1)];
      if (i) web.push(barLike(two.a, two.onA(x), two.onB(x)));
      web.push(barLike(two.a, two.onA(x + (i ? off : edge[0])), two.onB(y - (i < bays - 1 ? off : edge[1]))));
    }
  } else {
    if (step / 2 < heel * 2 + wide / 2) return none(edits);
    for (let i = 0; i < bays; i += 1) {
      const [x, m, y] = [lo + step * i, lo + step * (i + 0.5), lo + step * (i + 1)];
      web.push(barLike(two.a, two.onA(x + (i ? heel : edge[0])), two.onB(m - heel)), barLike(two.a, two.onB(m + heel), two.onA(y - (i < bays - 1 ? heel : edge[1]))));
    }
  }
  return putDown(edits, web);
}
// The end of something bent, set against the side of whatever bar stands there, which is run on to cover it.
function seat(edits: Edits, drawing: Drawing, own: BarItem, end: P, gone: string[]): { edits: Edits; back: number } {
  let next = edits;
  let back = 0;
  for (const part of drawing.parts) {
    const other = gone.includes(part.id) ? null : barOf(next, drawing, part.id);
    if (!other || other.view !== own.view || Math.abs(other.z - own.z) > (other.size + own.size) / 2 - 1) continue;
    const line = endsOf(other);
    const at = crossing([end, [end[0] - (line[1][1] - line[0][1]), end[1] + line[1][0] - line[0][0]]], line);
    if (!at || far(at.p, end) > (sizeIn(other) + own.size) / 2 + 3 || at.t * other.length < -own.size || (at.t - 1) * other.length > own.size) continue;
    back = Math.max(back, sizeIn(other) / 2);
    const [low, high] = [at.t * other.length - own.size / 2, at.t * other.length + own.size / 2];
    const [from, to] = [Math.min(0, low), Math.max(other.length, high)];
    if (from < -0.05 || to > other.length + 0.05) { const on = (n: number): P => [line[0][0] + ((line[1][0] - line[0][0]) * n) / other.length, line[0][1] + ((line[1][1] - line[0][1]) * n) / other.length]; next = swap(next, part.id, barLike(other, on(from), on(to))).edits; }
  }
  return { edits: next, back };
}
// Two bars that meet made one, bent round the corner between them.
export function roundCorner(edits: Edits, drawing: Drawing, ids: string[], r: number): Done {
  const pair = both(edits, drawing, ids);
  const at = pair && crossing(endsOf(pair[0]), endsOf(pair[1]));
  if (!pair || !at) return none(edits);
  const [a, b] = pair;
  const away = (bar: BarItem) => endsOf(bar).slice().sort((p, q) => far(q, at.p) - far(p, at.p))[0];
  const line: P[] = [away(a), at.p, away(b)];
  if (Math.min(far(line[0], at.p), far(line[2], at.p)) < 20) return none(edits);
  const [one, two] = [seat(edits, drawing, a, line[0], ids), seat(edits, drawing, b, line[2], ids)];
  const next = seat(one.edits, drawing, b, line[2], ids).edits;
  return putDown(remove(next, ids), [bentBar(a.view, a.z, sectionOf(a), [along(line[0], at.p, one.back), at.p, along(line[2], at.p, two.back)], r, a.m)]);
}
// A straight bar with its middle raised, bent to one even curve. Its ends stay where they are.
export function arched(edits: Edits, drawing: Drawing, id: string, rise: number): Done {
  const bar = barOf(edits, drawing, id);
  if (!bar || Math.abs(rise) < 1 || Math.abs(rise) > bar.length / 2) return none(edits);
  const [p, q] = endsOf(bar);
  const [one, two] = [seat(edits, drawing, bar, p, [id]), seat(edits, drawing, bar, q, [id])];
  const next = seat(one.edits, drawing, bar, q, [id]).edits;
  const slope = Math.sin(2 * Math.atan((2 * Math.abs(rise)) / bar.length)); // its ends lean, so they need a little more room
  const [a, b] = [along(p, q, one.back && one.back + (bar.size / 2) * slope), along(q, p, two.back && two.back + (bar.size / 2) * slope)];
  const top: P = [(a[0] + b[0]) / 2 - ((q[1] - p[1]) / bar.length) * rise, (a[1] + b[1]) / 2 + ((q[0] - p[0]) / bar.length) * rise];
  const arc = arcThrough(a, b, top);
  return arc ? putDown(remove(next, [id]), [arcBar(bar.view, bar.z, sectionOf(bar), arc, bar.m)]) : none(edits);
}

// The stretch of a bar under the hand taken out, back to whatever crosses it on each side.
export function trimAt(edits: Edits, drawing: Drawing, id: string, spot: P): Done {
  const bar = barOf(edits, drawing, id);
  if (!bar) return none(edits);
  const line = endsOf(bar);
  const k = ((spot[0] - line[0][0]) * (line[1][0] - line[0][0]) + (spot[1] - line[0][1]) * (line[1][1] - line[0][1])) / bar.length ** 2;
  const cuts = drawing.parts.flatMap((part) => { const other = part.id === id ? null : barOf(edits, drawing, part.id); if (!other || other.view !== bar.view || Math.abs(other.z - bar.z) > (other.size + bar.size) / 2) return []; const at = crossing(line, endsOf(other)); const edge = (sizeIn(other) / 2 + 2) / bar.length; return at && at.t > -0.02 && at.t < 1.02 && at.s > edge && at.s < 1 - edge ? [at.s] : []; }).sort((a, b) => a - b);
  const [low, high] = [cuts.filter((s) => s < k).pop(), cuts.find((s) => s > k)];
  const at = (s: number): P => [line[0][0] + (line[1][0] - line[0][0]) * s, line[0][1] + (line[1][1] - line[0][1]) * s];
  const keep = [...(low === undefined ? [] : [[line[0], at(low)]]), ...(high === undefined ? [] : [[at(high), line[1]]])].filter(([a, b]) => far(a, b) > 5);
  if (!keep.length) return { edits: remove(edits, [id]), ids: [] };
  const one = swap(edits, id, barLike(bar, keep[0][0], keep[0][1]));
  if (!keep[1]) return one;
  const two = putDown(one.edits, [barLike(bar, keep[1][0], keep[1][1])]);
  return { edits: two.edits, ids: [...one.ids, ...two.ids] };
}
// A straight cut from one point to another, through every bar and flat piece it goes right across.
export function knife(edits: Edits, drawing: Drawing, view: View, a: P, b: P, only?: string[]): Done {
  let next = edits;
  const made: string[] = [];
  const long = far(a, b);
  if (long < 1) return none(edits);
  const [nx, ny] = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
  const { into } = ways[view];
  for (const part of drawing.parts) {
    const id = part.id;
    if (only?.length && !only.includes(id)) continue;
    const bar = barOf(next, drawing, id);
    if (bar && bar.view === view) {
      const [p, q] = endsOf(bar);
      const at = crossing([p, q], [a, b]);
      if (!at || at.s <= 0.01 || at.s >= 0.99 || at.t < 0 || at.t > 1) continue;
      const { id: _, ...rest } = bar; void _;
      const one = swap(next, id, { ...rest, ...fromEnds(p, at.p) } as NewItem);
      const two = putDown(one.edits, [{ ...rest, ...fromEnds(at.p, q) } as NewItem]);
      next = two.edits;
      made.push(...one.ids, ...two.ids);
      continue;
    }
    if (part.kind !== 'board' || Math.abs(part.u[into]) > 0.01 || Math.abs(part.v[into]) > 0.01) continue;
    const own = ownShape(next, drawing, id);
    const item = own.ids[0] ? (itemOf(own.edits, own.ids[0]) as ShapeItem) : undefined;
    if (!item || item.type !== 'shape' || item.view !== view || item.tilt?.some(Boolean) || item.on || item.fill) continue;
    const place = ([x, y]: P): P => { const [dx, dy] = turned([x - item.w / 2, y - item.h / 2], item.turn ?? 0); return [item.x + dx, item.y + dy]; };
    const shape = outlineIn(item).map((polygon) => polygon.map((loop) => (loop as Loop).map(place)));
    const points = shape.flat(2);
    const off = points.map(([x, y]) => (x - a[0]) * nx + (y - a[1]) * ny);
    if (Math.min(...off) > -1 || Math.max(...off) < 1) continue;
    // The cut has to reach right across it.
    const run = points.flatMap((p, i) => { const q = points[(i + 1) % points.length]; const [s, e] = [off[i], off[(i + 1) % points.length]]; if (s > 0 === e > 0) return []; const k_ = s / (s - e); const x = p[0] + (q[0] - p[0]) * k_ - a[0]; const y = p[1] + (q[1] - p[1]) * k_ - a[1]; return [(x * (b[0] - a[0]) + y * (b[1] - a[1])) / long]; });
    if (!run.length || Math.min(...run) < -2 || Math.max(...run) > long + 2) continue;
    const big = 2e4;
    const [ux, uy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    const half = (side: number): P[] => [[a[0] - ux * big, a[1] - uy * big], [b[0] + ux * big, b[1] + uy * big], [b[0] + ux * big + nx * side * big, b[1] + uy * big + ny * side * big], [a[0] - ux * big + nx * side * big, a[1] - uy * big + ny * side * big]];
    const pieces = [1, -1].flatMap((side) => combine('intersection', shape as never, [[half(side)]] as never)).map((polygon) => polygon.map((loop) => (loop as P[]).slice(0, -1))).filter(([edge]) => { const box = boxOf([edge]); return Math.min(box.w, box.h) >= 1 && Math.abs(areaOf(edge)) >= 4; }); // nothing thinner than the cut itself
    if (pieces.length < 2) continue;
    const { id: _, turn: _t, loops: _l, path: _p, corner: _c, band: _b, flip: _f, text: _x, like: _k, ...rest } = item; void _; void _t; void _l; void _p; void _c; void _b; void _f; void _x; void _k;
    const items = pieces.map((loops): NewItem => { const box = boxOf(loops); return { ...rest, shape: 'own', x: r1(box.x + box.w / 2), y: r1(box.y + box.h / 2), w: r1(box.w), h: r1(box.h), path: loops.map((loop) => nodesOf(loop.map(([x, y]): P => [x - box.x, y - box.y]), box.w, box.h)) } as NewItem; });
    const one = swap(own.edits, item.id, items[0]);
    const two = putDown(one.edits, items.slice(1));
    next = two.edits;
    made.push(...one.ids, ...two.ids);
  }
  return { edits: next, ids: made };
}

// Something on every open end of the chosen bars, or only the ends that stand on the floor.
export function onEnds(edits: Edits, drawing: Drawing, ids: string[], kind: 'cap' | 'plate' | 'flange', floor: boolean): Done {
  let next = edits;
  const made: string[] = [];
  const boxes = drawing.solids.map((solid) => { const all = cornersOf(solid); return { part: solid.part, lo: [0, 1, 2].map((i) => Math.min(...all.map((p) => p[i]))), hi: [0, 1, 2].map((i) => Math.max(...all.map((p) => p[i]))) }; });
  const low = Math.min(...boxes.map((box) => box.lo[1]));
  for (const id of ids) {
    const bar = barOf(edits, drawing, id);
    if (!bar) continue;
    const { across, up } = ways[bar.view];
    const real = steelEnds(drawing, bar);
    const line = real.map((spot): P => [spot[across], spot[up]]);
    for (const end of [0, 1] as const) {
      const [p, q] = [line[end], line[1 - end]];
      const out = along(p, q, -3);
      const spot = [...real[end]]; spot[across] = out[0]; spot[up] = out[1];
      const covered = boxes.some((box) => box.part !== id && [0, 1, 2].every((i) => spot[i] > box.lo[i] - 0.5 && spot[i] < box.hi[i] + 0.5));
      if (floor ? up !== 1 || p[1] > q[1] || p[1] > low + 5 : covered) continue;
      const done = capEnd(next, drawing, id, end, kind);
      next = done.edits;
      made.push(...done.ids);
    }
  }
  return { edits: next, ids: made };
}
// Twelve bars round a box, butted so that every end closes on a face.
export function boxFrame(edits: Edits, at: { x: number; y: number; z: number }, W: number, H: number, D: number, section: string): Done {
  const s = profileOf(section)!.h;
  const { x, y, z } = at;
  const base = { type: 'bar', size: s, section } as const;
  const rows = [z + s / 2, z + D - s / 2].flatMap((depth): NewItem[] => [
    { ...base, view: 'front', x: x + W / 2, y: y + s / 2, z: depth, turn: 0, length: W }, { ...base, view: 'front', x: x + W / 2, y: y + H - s / 2, z: depth, turn: 0, length: W },
    { ...base, view: 'front', x: x + s / 2, y: y + H / 2, z: depth, turn: 90, length: H - 2 * s }, { ...base, view: 'front', x: x + W - s / 2, y: y + H / 2, z: depth, turn: 90, length: H - 2 * s },
  ]);
  const deep = [x + s / 2, x + W - s / 2].flatMap((X) => [y + s / 2, y + H - s / 2].map((Y): NewItem => ({ ...base, view: 'side', x: z + D / 2, y: Y, z: X, turn: 0, length: D - 2 * s })));
  return putDown(edits, [...rows, ...deep]);
}
// A side of a flat sheet turned up all along an edge: a flange, a hem folded flat, or a step.
export function edgeFold(edits: Edits, drawing: Drawing, id: string, kind: 'flange' | 'hem' | 'step', deep: number, both_ = false): Done {
  const own = ownShape(edits, drawing, id);
  const item = own.ids[0] ? itemOf(own.edits, own.ids[0]) : undefined;
  if (!item) return none(edits);
  const more = (t: number): { runs: number[]; turns: number[] } => (kind === 'hem' ? { runs: [Math.max(8, t * 5)], turns: [180] } : kind === 'flange' ? { runs: [deep], turns: [90] } : { runs: [deep, Math.max(t * 8, 25)], turns: [90, -90] });
  const grow = (runs: number[], turns: number[], t: number) => { const add = more(t); return { runs: [...(both_ ? [...add.runs].reverse() : []), ...runs, ...add.runs], turns: [...(both_ ? [...add.turns].reverse() : []), ...turns, ...add.turns] }; };
  if (item.type === 'form' && item.form === 'fold') return { edits: { ...own.edits, items: own.edits.items!.map((one) => (one.id === item.id ? settled({ ...item, ...grow(item.runs!, item.turns!, item.p.t) }) : one)) }, ids: [item.id] };
  if (item.type !== 'shape' || item.cut) return none(edits);
  const t = Math.min(item.t, 12);
  return swap(own.edits, item.id, { ...newForm('fold', item.view, item.x, item.y, item.z, { ...grow([item.h], [], t), p: { long: item.w, t }, ...(item.m ? { m: item.m } : {}) }), turn: item.turn, tilt: [0, 90] } as NewItem);
}
// Where every hole in a flat piece is, for putting a bolt in each.
export const holesIn = (edits: Edits, drawing: Drawing, ids: string[], view: View): { x: number; y: number; d: number }[] => { const rects = partRects(drawing, view); return (edits.items ?? []).flatMap((item) => (item.type === 'shape' && item.cut && item.shape === 'circle' && item.view === view && !item.on && (ids.includes(item.id) || ids.some((id) => { const r = rects.get(id); return r && item.x > r.x && item.x < r.x + r.w && item.y > r.y && item.y < r.y + r.h; })) ? [{ x: item.x, y: item.y, d: item.w }] : [])); };
// Holes evenly round the edge of a flat piece, or in its corners.
export function edgeHoles(edits: Edits, drawing: Drawing, id: string, d: number, inset: number, every?: number): Done {
  const own = ownShape(edits, drawing, id);
  const item = own.ids[0] ? itemOf(own.edits, own.ids[0]) : undefined;
  if (item?.type !== 'shape' || item.cut || item.tilt?.some(Boolean) || item.w < inset * 2 + d || item.h < inset * 2 + d) return none(edits);
  const [w, h] = [item.w - 2 * inset, item.h - 2 * inset];
  const side = (long: number) => (every ? Math.max(1, Math.ceil(long / every)) : 1);
  const [nx, ny] = [side(w), side(h)];
  const spots: P[] = [...Array.from({ length: nx + 1 }, (_, i): P[] => [[(w * i) / nx, 0], [(w * i) / nx, h]]).flat(), ...Array.from({ length: Math.max(0, ny - 1) }, (_, i): P[] => [[0, (h * (i + 1)) / ny], [w, (h * (i + 1)) / ny]]).flat()];
  if (spots.length > 300) return none(edits);
  const made = putDown(own.edits, spots.map(([x, y]): NewItem => { const [dx, dy] = turned([x - w / 2, y - h / 2], item.turn ?? 0); return { type: 'shape', shape: 'circle', view: item.view, cut: true, x: r1(item.x + dx), y: r1(item.y + dy), z: item.z, w: d, h: d, t: 5 }; }));
  return { edits: made.edits, ids: [item.id] };
}
// Lightening: the same outline a little smaller, cut out of the middle, leaving a rim.
export function windowIn(edits: Edits, drawing: Drawing, id: string, rim: number, r = 0): Done {
  const own = ownShape(edits, drawing, id);
  const item = own.ids[0] ? itemOf(own.edits, own.ids[0]) : undefined;
  if (item?.type !== 'shape' || item.cut || Math.min(item.w, item.h) < rim * 2 + 10) return none(edits);
  const k = [(item.w - 2 * rim) / item.w, (item.h - 2 * rim) / item.h];
  const { id: _, like: _k, ...rest } = item; void _; void _k;
  const hole: NewItem = { ...rest, cut: true, w: r1(item.w * k[0]), h: r1(item.h * k[1]), corner: item.shape === 'square' ? Math.max(0, r || (item.corner ?? 0) - rim) : item.corner, fill: undefined, ease: undefined, shell: undefined } as NewItem;
  const made = putDown(own.edits, [hole]);
  return { edits: made.edits, ids: [item.id] };
}
