// Putting pieces where they belong: level with each other, touching, spaced, turned together, copied in rows and columns, or turned over.
import { asItem, itemOf, itemRect, joinRects, partRects, putDown, setItem, shift, type NewItem, type Rect } from './edit.ts';
import { grown, setLine, settled, swap } from './craft.ts';
import { bodyOf } from './body.ts';
import { flexAt, layoutOf, withCuts } from './flex.ts';
import type { Drawing, Edits, FormItem, Item } from './job.ts';
import { turned } from './shapes.ts';
import { cornersOf, type Solid, type View } from './solid.ts';
import { placesOf, spotNear } from './free.ts';
import type { Vec } from './vec.ts';

export type Done = { edits: Edits; ids: string[] };
type P = [number, number];
const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

// Where each of these is, seen from here.
export function rectsOf(edits: Edits, drawing: Drawing, ids: string[], view: View): { id: string; rect: Rect }[] {
  const rects = partRects(drawing, view);
  return ids.flatMap((id) => { const item = itemOf(edits, id); const rect = rects.get(id) ?? (item ? itemRect(item, view) : null); return rect ? [{ id, rect }] : []; });
}
// Pieces the drawing made as pieces of our own, so anything can be done to them.
export function owned(edits: Edits, drawing: Drawing, ids: string[]): Done {
  return ids.reduce<Done>((all, id) => {
    if (itemOf(all.edits, id)) return { ...all, ids: [...all.ids, id] };
    const part = drawing.parts.find((one) => one.id === id);
    const item = part && asItem(part);
    if (!item) return all;
    const made = swap(all.edits, id, item);
    return { edits: made.edits, ids: [...all.ids, ...made.ids] };
  }, { edits, ids: [] });
}

// The rest brought to the first one chosen, which stays still. near is the side towards you.
export type Place = 'over' | 'leftOf' | 'rightOf' | 'onTop' | 'under' | 'before' | 'behind' | 'nearFace' | 'midFace' | 'farFace';
export function bring(edits: Edits, drawing: Drawing, ids: string[], view: View, how: Place, gap = 0): Edits {
  const [still, ...rest] = rectsOf(edits, drawing, ids, view);
  if (!still || !rest.length) return edits;
  const a = still.rect;
  const front = view === 'front'; // from the front, near is the low number. From the side and above, the high one
  const [aNear, aFar] = front ? [a.near, a.far] : [a.far, a.near];
  let last = { ...a };
  return rest.reduce((next, { id, rect: b }) => {
    const [bNear, bFar] = front ? [b.near, b.far] : [b.far, b.near];
    const way = front ? 1 : -1;
    const [lNear, lFar] = front ? [last.near, last.far] : [last.far, last.near];
    const [dx, dy, dz] = {
      over: [a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2, 0],
      leftOf: [last.x - gap - b.x - b.w, 0, 0], rightOf: [last.x + last.w + gap - b.x, 0, 0],
      onTop: [0, last.y + last.h + gap - b.y, 0], under: [0, last.y - gap - b.y - b.h, 0],
      before: [0, 0, lNear - way * gap - bFar], behind: [0, 0, lFar + way * gap - bNear],
      nearFace: [0, 0, aNear - bNear], midFace: [0, 0, (a.near + a.far - b.near - b.far) / 2], farFace: [0, 0, aFar - bFar],
    }[how];
    last = { x: b.x + dx, y: b.y + dy, w: b.w, h: b.h, near: b.near + dz, far: b.far + dz };
    return Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < 0.05 ? next : shift(next, [id], view, dx, dy, dz);
  }, edits);
}
// To the front or the back of whatever it lies over, seen from here, or one step at a time. It ends up touching, not buried in anything.
export function layer(edits: Edits, drawing: Drawing, ids: string[], view: View, to: 'front' | 'back', step = false): Edits {
  const some = ids.filter((id) => { const item = itemOf(edits, id); return !(item?.type === 'shape' && item.cut); });
  const mine = rectsOf(edits, drawing, some, view);
  if (!mine.length) return edits;
  const up = (view === 'front') === (to === 'back'); // whether that way is the higher number
  const span = (rect: Rect) => (up ? [rect.near, rect.far] : [-rect.far, -rect.near]);
  const over = (a: Rect, b: Rect) => a.x < b.x + b.w - 0.5 && a.x + a.w > b.x + 0.5 && a.y < b.y + b.h - 0.5 && a.y + a.h > b.y + 0.5;
  const met = [...partRects(drawing, view)].filter(([id, rect]) => !ids.includes(id) && mine.some((one) => over(one.rect, rect))).map(([, rect]) => span(rect)).sort((a, b) => a[1] - b[1]);
  const [low, high] = [Math.min(...mine.map(({ rect }) => span(rect)[0])), Math.max(...mine.map(({ rect }) => span(rect)[1]))];
  const past = met.filter((one) => one[1] > low + 0.05);
  if (!past.length) return edits;
  let at = past[past.length - 1][1];
  if (step) { at = past[0][1]; for (const one of past) if (one[0] < at + high - low - 0.05 && one[1] > at) at = one[1]; }
  const by = at - low;
  return shift(edits, some, view, 0, 0, up ? by : -by);
}
// Down onto the floor, or the lowest thing chosen onto it and the rest with it.
export function toFloor(edits: Edits, drawing: Drawing, ids: string[]): Edits {
  const all = rectsOf(edits, drawing, ids, 'front');
  if (!all.length) return edits;
  const low = Math.min(...all.map(({ rect }) => rect.y));
  return Math.abs(low) < 0.05 ? edits : shift(edits, ids, 'front', 0, -low);
}
// The same clear gap between each and the next. The first stays where it is.
export function spaced(edits: Edits, drawing: Drawing, ids: string[], view: View, way: 'across' | 'up', gap: number): Edits {
  const [at, size] = way === 'across' ? (['x', 'w'] as const) : (['y', 'h'] as const);
  const all = rectsOf(edits, drawing, ids, view).sort((a, b) => a.rect[at] - b.rect[at]);
  if (all.length < 2) return edits;
  let to = all[0].rect[at];
  return all.reduce((next, { id, rect }) => { const by = to - rect[at]; to += rect[size] + gap; return Math.abs(by) < 0.05 ? next : shift(next, [id], view, at === 'x' ? by : 0, at === 'y' ? by : 0); }, edits);
}

const middleOf = (edits: Edits, drawing: Drawing, ids: string[], view: View): P => { const all = rectsOf(edits, drawing, ids, view); const box = joinRects(all.map(({ rect }) => rect)); return [box.x + box.w / 2, box.y + box.h / 2]; };
// All of them turned as one, about their middle or a spot.
export function turnAll(edits: Edits, drawing: Drawing, ids: string[], view: View, degrees: number, about?: P): Done {
  const mine = owned(edits, drawing, ids);
  const here = mine.ids.filter((id) => itemOf(mine.edits, id)!.view === view);
  if (!here.length || here.length < ids.length) return { edits, ids: [] };
  const [cx, cy] = about ?? middleOf(edits, drawing, ids, view);
  return { ids: mine.ids, edits: here.reduce((next, id) => { const item = itemOf(next, id)!; const [dx, dy] = turned([item.x - cx, item.y - cy], degrees); return setItem(next, id, { x: r1(cx + dx), y: r1(cy + dy), turn: r2(((item.turn ?? 0) + degrees) % 360) }); }, mine.edits) };
}
// Made bigger or smaller all over. Steel keeps its section and thickness, as it has to.
export function scaleAll(edits: Edits, drawing: Drawing, ids: string[], view: View, by: number): Done {
  const mine = owned(edits, drawing, ids);
  if (!mine.ids.length || !(by > 0)) return { edits, ids: [] };
  const [cx, cy] = middleOf(edits, drawing, ids, view);
  return { ids: mine.ids, edits: mine.ids.reduce((next, id) => {
    const item = itemOf(next, id)!;
    const place = item.view === view ? { x: r1(cx + (item.x - cx) * by), y: r1(cy + (item.y - cy) * by) } : {};
    if (item.type === 'bar') return setItem(next, id, { ...place, length: Math.max(5, r1(item.length * by)) });
    if (item.type === 'form') return setItem(next, id, { ...grown(item, item.w * by, item.h * by), ...place });
    return setItem(next, id, { ...place, w: Math.max(1, r1(item.w * by)), h: Math.max(1, r1(item.h * by)), ...(item.corner ? { corner: r1(item.corner * by) } : {}), ...(item.band ? { band: r1(item.band * by) } : {}) } as Partial<Item>);
  }, mine.edits) };
}

// One piece as it looks in a mirror standing at `line`. across: left for right. up: top for bottom.
function reflected(item: Item, view: View, way: 'across' | 'up', line: number): NewItem | null {
  const { id: _, ...rest } = item; void _;
  if (item.view !== view) return null;
  const key = way === 'across' ? 'x' : 'y';
  const at = { [key]: r1(2 * line - item[key]) };
  const turn = item.turn ?? 0;
  if (item.type === 'bar') return { ...rest, ...at, turn: r2(-turn) } as NewItem;
  if (item.type === 'shape') return { ...rest, ...at, turn: r2(way === 'across' ? -turn : 180 - turn), flip: !item.flip || undefined } as NewItem;
  if (item.form === 'file') return { ...rest, ...at, turn: r2(way === 'across' ? -turn : 180 - turn), p: { ...item.p, flip: item.p.flip ? 0 : 1 } } as NewItem;
  if (item.form === 'path') { const out = setLine({ items: [item] }, item.id, item.line!.map(([x, y]): P => (way === 'across' ? [-x, y] : [x, -y]))).items![0] as FormItem; return { ...rest, line: out.line, w: out.w, h: out.h, ...at, turn: r2(-turn) } as NewItem; }
  if (item.form === 'free') {
    const over = (p: Vec) => p.map((n, k) => (k === (way === 'across' ? 0 : 1) ? -n : n)) as Vec;
    const ribs = item.ribs!.map((rib) => ({ ...rib, at: over(rib.at), ...(rib.turn ? { turn: -rib.turn } : {}) }));
    const pulls = item.pulls?.map((pull) => ({ ...pull, ...spotNear(ribs, item.p, over(placesOf(item.ribs!, item.p, pull)[0].at)) }));
    return { ...rest, ...at, turn: r2(-turn), ribs, ...(pulls ? { pulls } : {}) } as NewItem;
  }
  // Curved one way round, it is the other way round in a mirror: the same sheet from its other end.
  if (item.form === 'flex') {
    const to = { ...item, p: { ...item.p, a: item.p.b, b: item.p.a }, turn: r2((way === 'across' ? -turn : 180 - turn) - item.p.deg) };
    const crown = (one: FormItem) => { const p = withCuts(one.p, one.m); const { middle } = bodyOf(one); const [x, y] = flexAt(p, p.a + layoutOf(p).arc / 2, 0.5); return turned([x - middle[0], y - middle[1]], one.turn ?? 0); };
    const next = settled(to);
    const [[ax, ay], [bx, by]] = [crown(item), crown(next)];
    const { id: gone, ...left } = next; void gone;
    return { ...left, x: r1((way === 'across' ? 2 * line - item.x - ax : item.x + ax) - bx), y: r1((way === 'across' ? item.y + ay : 2 * line - item.y - ay) - by) } as NewItem;
  }
  return { ...rest, ...at, turn: r2(way === 'across' ? -turn : 180 - turn) } as NewItem;
}
// Turned over where they are, or copied over a line.
export function flipOver(edits: Edits, drawing: Drawing, ids: string[], view: View, way: 'across' | 'up', line?: number, copy = false): Done {
  const mine = copy ? { edits, ids } : owned(edits, drawing, ids);
  const [cx, cy] = middleOf(edits, drawing, ids, view);
  const at = line ?? (way === 'across' ? cx : cy);
  const made: string[] = [];
  let next = mine.edits;
  for (const id of mine.ids) {
    const part = drawing.parts.find((one) => one.id === id);
    const plain = itemOf(next, id) ?? (part && asItem(part));
    const to = plain && reflected({ ...plain, id } as Item, view, way, at);
    if (!to) continue;
    const done = copy ? putDown(next, [to]) : swap(next, id, to);
    next = done.edits;
    made.push(...done.ids);
  }
  return { edits: next, ids: made };
}
// Copies in rows and columns.
export function grid(edits: Edits, drawing: Drawing, ids: string[], view: View, columns: number, rows: number, dx: number, dy: number): Done {
  const from = ids.flatMap((id) => { const part = drawing.parts.find((one) => one.id === id); return itemOf(edits, id) ?? (part && asItem(part)) ?? []; });
  let next = edits;
  const made: string[] = [];
  for (let row = 0; row < rows; row += 1) for (let column = 0; column < columns; column += 1) {
    if (!row && !column) continue;
    const done = putDown(next, from as NewItem[]);
    next = shift(done.edits, done.ids, view, dx * column, dy * row);
    made.push(...done.ids);
  }
  return { edits: next, ids: made };
}

// ---- choosing
type Box = { lo: number[]; hi: number[] };
const boxes = (solids: Solid[]) => { const all = new Map<string, Box[]>(); for (const solid of solids) if (solid.part) { const points = cornersOf(solid); all.set(solid.part, [...(all.get(solid.part) ?? []), { lo: [0, 1, 2].map((i) => Math.min(...points.map((p) => p[i]))), hi: [0, 1, 2].map((i) => Math.max(...points.map((p) => p[i]))) }]); } return all; };
// Everything these touch, and everything that touches, until nothing more does.
export function touchingAll(drawing: Drawing, ids: string[], once = false): string[] {
  const all = boxes(drawing.solids);
  const meet = (a: Box[], b: Box[]) => a.some((one) => b.some((two) => [0, 1, 2].every((i) => one.lo[i] <= two.hi[i] + 1.5 && one.hi[i] >= two.lo[i] - 1.5)));
  const found = new Set(ids);
  let edge = ids;
  while (edge.length) {
    const next = [...all.keys()].filter((id) => !found.has(id) && edge.some((from) => all.has(from) && meet(all.get(from)!, all.get(id)!)));
    next.forEach((id) => found.add(id));
    edge = once ? [] : next;
  }
  return [...found];
}
// Inside a line drawn round them. all: only what is wholly inside, else anything it touches.
export function lassoed(shapes: { id: string; loops: P[][] }[], ring: P[], whole: boolean): string[] {
  if (ring.length < 3) return [];
  const inside = ([x, y]: P) => ring.reduce((hit, [ax, ay], i) => { const [bx, by] = ring[(i + 1) % ring.length]; return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !hit : hit; }, false);
  const cross = (a: P, b: P, c: P, d: P) => { const side = (p: P, q: P, r: P) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b); };
  return [...new Set(shapes.filter(({ loops }) => {
    const points = loops.flat();
    if (whole) return points.length > 0 && points.every(inside);
    return points.some(inside) || loops.some((loop) => loop.some((p, i) => ring.some((q, k) => cross(p, loop[(i + 1) % loop.length], q, ring[(k + 1) % ring.length]))));
  }).map(({ id }) => id))];
}
