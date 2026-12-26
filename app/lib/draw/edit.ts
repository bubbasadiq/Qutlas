// Changing a drawing by hand. Every function takes the changes so far and gives back new ones, so undo is just going back.
import { cornersOf, nameOf, tubes, ways, type BarItem, type Drawing, type Edits, type Item, type Move, type Part, type ShapeItem, type Vec, type View } from './models.ts';
import { lines, turned, type ShapeName } from './shapes.ts';

export type Rect = { x: number; y: number; w: number; h: number; near: number; far: number }; // across, up, and how deep it goes, all in mm
type NewItem = Omit<BarItem, 'id'> | Omit<ShapeItem, 'id'>;
const r1 = (n: number) => Math.round(n * 10) / 10;

export function rectOf(points: Vec[], view: View): Rect {
  const { across, up, into } = ways[view];
  const range = (i: number) => { const all = points.map((p) => p[i]); return [Math.min(...all), Math.max(...all)]; };
  const [x0, x1] = range(across);
  const [y0, y1] = range(up);
  const [near, far] = range(into);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, near, far };
}
export const wholeRect = (drawing: Drawing, view: View) => rectOf(drawing.solids.flatMap(cornersOf), view);
// Where every piece is in this view.
export function partRects(drawing: Drawing, view: View) {
  const points = new Map<string, Vec[]>();
  for (const solid of drawing.solids) if (solid.part) points.set(solid.part, [...(points.get(solid.part) ?? []), ...cornersOf(solid)]);
  const rects = new Map([...points].map(([id, list]) => [id, rectOf(list, view)]));
  return rects;
}
// The box round a cut-out, which has no piece of its own.
export function itemRect(item: Item, view: View): Rect {
  const { across, up, into } = ways[item.view];
  const w = item.type === 'bar' ? item.length : item.w;
  const h = item.type === 'bar' ? item.size : item.h;
  const deep = item.type === 'bar' ? item.size : item.t;
  const points = [[-w, -h], [w, -h], [w, h], [-w, h]].flatMap(([x, y]) => [-deep / 2, deep / 2].map((z) => { const [a, b] = turned([x / 2, y / 2], item.turn ?? 0); const p: Vec = [0, 0, 0]; p[across] = item.x + a; p[up] = item.y + b; p[into] = item.z + z; return p; }));
  return rectOf(points, view);
}

const items = (edits: Edits) => edits.items ?? [];
export const itemOf = (edits: Edits, id: string) => items(edits).find((item) => item.id === id);
export const newId = (edits: Edits) => `+${items(edits).reduce((most, item) => Math.max(most, Number(item.id.slice(1)) || 0), 0) + 1}`;
const add = (edits: Edits, ...more: NewItem[]): { edits: Edits; ids: string[] } => {
  let next = edits;
  const ids: string[] = [];
  for (const item of more) { const id = newId(next); ids.push(id); next = { ...next, items: [...items(next), { ...item, id } as Item] }; }
  return { edits: next, ids };
};
export const setItem = (edits: Edits, id: string, change: Partial<Item>): Edits => ({ ...edits, items: items(edits).map((item) => (item.id === id ? ({ ...item, ...change } as Item) : item)) });
export const setMove = (edits: Edits, id: string, change: Move): Edits => ({ ...edits, moved: { ...edits.moved, [id]: { ...edits.moved?.[id], ...change } } });

export function shift(edits: Edits, ids: string[], view: View, dx: number, dy: number, dz = 0): Edits {
  const { across, up, into } = ways[view];
  const d: Vec = [0, 0, 0];
  d[across] = dx; d[up] = dy; d[into] = dz;
  return ids.reduce((next, id) => {
    const item = itemOf(next, id);
    if (item) { const own = ways[item.view]; return setItem(next, id, { x: r1(item.x + d[own.across]), y: r1(item.y + d[own.up]), z: r1(item.z + d[own.into]) }); }
    const old = next.moved?.[id]?.d ?? [0, 0, 0];
    return setMove(next, id, { d: old.map((n, i) => r1(n + d[i])) as Vec });
  }, edits);
}

export const remove = (edits: Edits, ids: string[]): Edits => ({
  gone: [...(edits.gone ?? []), ...ids.filter((id) => !itemOf(edits, id))],
  moved: Object.fromEntries(Object.entries(edits.moved ?? {}).filter(([id]) => !ids.includes(id))),
  items: items(edits).filter((item) => !ids.includes(item.id)),
});

// A piece the drawing made, as something added by hand, so it can be copied.
export function asItem(part: Part): NewItem | null {
  if (part.item) return part.item;
  if (part.kind === 'tube') {
    const view: View = part.axis === 2 ? 'top' : 'front';
    const { across, up, into } = ways[view];
    const middle = part.at.map((n, i) => n + (i === part.axis ? part.length : part.size) / 2);
    return { type: 'bar', view, x: r1(middle[across]), y: r1(middle[up]), z: r1(middle[into]), turn: part.axis === across ? 0 : 90, length: part.length, size: part.size } as NewItem;
  }
  if (part.kind === 'slant') {
    const run = part.to.map((n, i) => n - part.from[i]);
    const view = (Object.keys(ways) as View[]).find((name) => Math.abs(run[ways[name].into]) < 0.5);
    if (!view) return null;
    const { across, up, into } = ways[view];
    const middle = part.from.map((n, i) => n + run[i] / 2);
    return { type: 'bar', view, x: r1(middle[across]), y: r1(middle[up]), z: r1(middle[into]), turn: r1((Math.atan2(run[up], run[across]) * 180) / Math.PI), length: Math.round(Math.hypot(...run)), size: part.size } as NewItem;
  }
  const flat = (v: Vec) => v.filter((n) => Math.abs(n) > 0.01).length === 1;
  if (!flat(part.u) || !flat(part.v)) return null;
  const into = [0, 1, 2].find((i) => Math.abs(part.u[i]) < 0.01 && Math.abs(part.v[i]) < 0.01)!;
  const view = (Object.keys(ways) as View[]).find((name) => ways[name].into === into)!;
  const { across, up } = ways[view];
  const normal = [part.u[1] * part.v[2] - part.u[2] * part.v[1], part.u[2] * part.v[0] - part.u[0] * part.v[2], part.u[0] * part.v[1] - part.u[1] * part.v[0]][into];
  const middle = part.at.map((n, i) => n + (part.u[i] + part.v[i]) / 2 + (i === into ? (Math.sign(normal) * part.t) / 2 : 0));
  return { type: 'shape', shape: part.cut.disc ? 'circle' : 'square', view, x: r1(middle[across]), y: r1(middle[up]), z: r1(middle[into]), w: Math.abs(part.u[across] + part.v[across]), h: Math.abs(part.u[up] + part.v[up]), t: part.t, corner: part.cut.corner, wood: part.material === 'wood' } as NewItem;
}

// Copies of the chosen pieces, `count` of them, each a step further on.
export function repeat(edits: Edits, drawing: Drawing, ids: string[], view: View, count: number, dx: number, dy: number) {
  const made: string[] = [];
  let next = edits;
  for (let n = 1; n <= count; n += 1) for (const id of ids) {
    const part = drawing.parts.find((item) => item.id === id);
    const from = itemOf(edits, id) ?? (part && asItem(part));
    if (!from) continue;
    const result = add(next, from);
    next = shift(result.edits, result.ids, view, dx * n, dy * n);
    made.push(...result.ids);
  }
  return { edits: next, ids: made };
}

// A copy on the other side of the middle.
export function mirror(edits: Edits, drawing: Drawing, ids: string[], view: View) {
  const whole = wholeRect(drawing, view);
  const line = whole.x + whole.w / 2;
  const { across } = ways[view];
  const made: string[] = [];
  let next = edits;
  for (const id of ids) {
    const part = drawing.parts.find((item) => item.id === id);
    const from = itemOf(edits, id) ?? (part && asItem(part));
    if (!from) continue;
    const own = ways[from.view];
    const key = own.across === across ? 'x' : own.up === across ? 'y' : 'z';
    const turn = key === 'z' ? from.turn : -(from.turn ?? 0);
    const flipped = from.type === 'shape' && key !== 'z' ? { flip: !(from as ShapeItem).flip, ...(key === 'y' ? { turn: 180 - (from.turn ?? 0) } : {}) } : {};
    const result = add(next, { ...from, turn, [key]: r1(2 * line - from[key]), ...flipped } as NewItem);
    next = result.edits;
    made.push(...result.ids);
  }
  return { edits: next, ids: made };
}

// Equal gaps between the chosen pieces, keeping the first and last where they are.
export function even(edits: Edits, drawing: Drawing, ids: string[], view: View): Edits {
  const rects = partRects(drawing, view);
  const chosen = ids.map((id) => ({ id, rect: rects.get(id) ?? itemRect(itemOf(edits, id)!, view) }));
  const wide = Math.max(...chosen.map(({ rect }) => rect.x + rect.w / 2)) - Math.min(...chosen.map(({ rect }) => rect.x + rect.w / 2));
  const tall = Math.max(...chosen.map(({ rect }) => rect.y + rect.h / 2)) - Math.min(...chosen.map(({ rect }) => rect.y + rect.h / 2));
  const [at, size] = wide >= tall ? (['x', 'w'] as const) : (['y', 'h'] as const);
  const sorted = chosen.sort((a, b) => a.rect[at] - b.rect[at]);
  const last = sorted[sorted.length - 1].rect;
  const gap = (last[at] + last[size] - sorted[0].rect[at] - sorted.reduce((sum, { rect }) => sum + rect[size], 0)) / (sorted.length - 1);
  let to = sorted[0].rect[at];
  return sorted.reduce((next, { id, rect }) => { const by = to - rect[at]; to += rect[size] + gap; return Math.abs(by) < 0.05 ? next : shift(next, [id], view, at === 'x' ? by : 0, at === 'y' ? by : 0); }, edits);
}

const reach = 20; // mm: a shape on the face of the bars still counts as beside them
// How far it is to the next thing on each side. Only things level with it count.
export function gapsOf(rect: Rect, others: Rect[]) {
  const level = others.filter((other) => other.near < rect.far + reach && other.far > rect.near - reach);
  const beside = level.filter((other) => other.y < rect.y + rect.h - 0.5 && other.y + other.h > rect.y + 0.5);
  const above = level.filter((other) => other.x < rect.x + rect.w - 0.5 && other.x + other.w > rect.x + 0.5);
  const least = (list: number[]) => { const all = list.filter((n) => n > -0.5); return all.length ? Math.max(0, Math.min(...all)) : null; };
  return {
    left: least(beside.map((other) => rect.x - other.x - other.w)), right: least(beside.map((other) => other.x - rect.x - rect.w)),
    down: least(above.map((other) => rect.y - other.y - other.h)), up: least(above.map((other) => other.y - rect.y - rect.h)),
  };
}

export type NewThing = { type: 'bar'; upright: boolean } | { type: 'shape'; shape: ShapeName; cut?: boolean; wood?: boolean; text?: string; loops?: ShapeItem['loops']; ratio?: number };

// Puts something new in the middle, or where it was dropped, at a size that suits what is there.
export function addThing(edits: Edits, drawing: Drawing, view: View, thing: NewThing, spot?: { x: number; y: number }) {
  const whole = wholeRect(drawing, view);
  const { into } = ways[view];
  const x = Math.round(spot?.x ?? whole.x + whole.w / 2);
  const y = Math.round(spot?.y ?? whole.y + whole.h / 2);
  const boards = drawing.parts.filter((part) => part.kind === 'board' && Math.abs(part.u[into]) < 0.01 && Math.abs(part.v[into]) < 0.01);
  const rects = partRects(drawing, view);
  const under = [...rects].filter(([, rect]) => x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h);
  // Looking from the front the nearest is the lowest number, from the side and above it is the highest.
  const nearest = (list: [string, Rect][]) => list.sort((a, b) => (view === 'front' ? a[1].near - b[1].near : b[1].far - a[1].far))[0]?.[1];
  const face = nearest(under.filter(([id]) => boards.some((part) => part.id === id))) ?? nearest([...rects].filter(([id]) => boards.some((part) => part.id === id)));
  const front = nearest([...rects].filter(([, rect]) => rect.w > whole.w * 0.02 || rect.h > whole.h * 0.02)) ?? whole;
  const z = r1(thing.type === 'shape' && thing.cut && face ? (face.near + face.far) / 2 : (front.near + front.far) / 2);
  if (thing.type === 'bar') {
    const tube = Math.min(40, ...drawing.parts.flatMap((part) => (part.kind === 'tube' ? [part.size] : [])));
    // As long as the space it is dropped into.
    const gaps = gapsOf({ x: x - 0.5, y: y - 0.5, w: 1, h: 1, near: z - 1, far: z + 1 }, [...rects.values()]);
    const [a, b] = thing.upright ? [gaps.down, gaps.up] : [gaps.left, gaps.right];
    const free = a !== null && b !== null;
    const length = free ? Math.max(40, Math.round(a + b + 1)) : Math.round((thing.upright ? whole.h : whole.w) * 0.5);
    const move = free ? (b - a) / 2 : 0;
    return add(edits, { type: 'bar', view, x: thing.upright ? x : r1(x + move), y: thing.upright ? r1(y + move) : y, z, turn: thing.upright ? 90 : 0, length: Math.min(6000, length), size: tube } as NewItem);
  }
  const ratio = thing.ratio ?? { spear: 2.2, leaf: 2.4, wave: 0.3, scroll: 1.4, curl: 1.4, arch: 1.4 }[thing.shape as string] ?? 1;
  const small = Math.min(whole.w, whole.h * 1.2);
  const w = Math.max(20, Math.round((small * (thing.text ? 0.5 : thing.cut ? 0.18 : 0.24)) / 5) * 5);
  const outline = !thing.cut && !thing.wood && thing.shape !== 'own';
  const h = Math.max(20, Math.round(w * ratio));
  const t = thing.wood ? 18 : 5;
  // Laid on the face of whatever it crosses, where it can be welded, rather than running through it.
  const crossed = thing.cut ? [] : [...rects.values()].filter((rect) => rect.x < x + w / 2 && rect.x + rect.w > x - w / 2 && rect.y < y + h / 2 && rect.y + rect.h > y - h / 2);
  const rest = !crossed.length ? z : r1(view === 'front' ? Math.min(...crossed.map((rect) => rect.near)) - t / 2 : Math.max(...crossed.map((rect) => rect.far)) + t / 2);
  return add(edits, { type: 'shape', shape: thing.shape, view, x, y, z: rest, w, h, t, ...(lines.includes(thing.shape) || outline ? { band: 12 } : {}), ...(thing.cut ? { cut: true } : {}), ...(thing.wood ? { wood: true, band: undefined } : {}), ...(thing.text ? { text: thing.text } : {}), ...(thing.loops ? { loops: thing.loops } : {}) } as NewItem);
}

// Keeps things added by hand in the same place in proportion when the whole is made bigger or smaller.
export function stretch(edits: Edits, before: Drawing, after: Drawing): Edits {
  const by = [0, 1, 2].map((i) => (before.span[i] > 0 ? after.span[i] / before.span[i] : 1));
  if (!items(edits).length || by.every((n) => Math.abs(n - 1) < 1e-6)) return edits;
  return { ...edits, items: items(edits).map((item) => {
    const { across, up, into } = ways[item.view];
    // A bar that ran right across still does.
    const along = item.type === 'bar' && (item.turn ?? 0) % 180 === 0 ? by[across] : item.type === 'bar' && Math.abs((item.turn ?? 0) % 180) === 90 ? by[up] : 1;
    return { ...item, x: r1(item.x * by[across]), y: r1(item.y * by[up]), z: Math.abs(by[into] - 1) < 0.2 ? item.z : r1(item.z * by[into]), ...(item.type === 'bar' ? { length: Math.max(20, Math.min(6000, Math.round(item.length * along))) } : {}) } as Item;
  }) };
}

export const hasEdits = (edits?: Edits) => Boolean(edits && ((edits.gone?.length ?? 0) || Object.keys(edits.moved ?? {}).length || (edits.items?.length ?? 0)));
// Moving or removing what the drawing worked out makes its strength estimate wrong. Adding to it does not.
export const changedFrame = (edits?: Edits) => Boolean(edits && ((edits.gone?.length ?? 0) || Object.keys(edits.moved ?? {}).length || edits.items?.some((item) => item.type === 'shape' && item.cut)));
export const tubeSizes = Object.keys(tubes).map(Number);
export { nameOf };
