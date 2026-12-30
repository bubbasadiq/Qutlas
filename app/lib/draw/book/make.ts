// A recipe as a drawing, and the same drawing again once one of its sizes is changed.
import { draw, findModel, startSizes, type Edits, type Item } from '../models.ts';
import { forget, type More } from '../more.ts';
import { valueOf } from '../rules.ts';
import { reachOf } from '../solid.ts';
import type { Made } from '../stuff.ts';
import { recipeOf } from './index.ts';
import { settled, thingsOf, type Recipe } from './recipe.ts';
import { bar, castor, castorHigh, frame, shifted, type P, type Sizes, type Thing } from './tools.ts';

const own = () => findModel('own')!;
// Each piece keeps its number when others come and go: it is made from what the piece is called, and which one of those it is.
function numbered(things: Thing[]): { items: Item[]; names: Record<string, string>; std: Record<string, string> } {
  const buys: Record<string, string> = {};
  const names: Record<string, string> = {};
  const starts = new Map<string, number>(); const taken = new Set<number>(); const used = new Map<string, number>();
  const items = things.map(({ as, std, ...item }): Item => {
    if (!starts.has(as)) { let n = 7; for (const letter of as) n = (n * 31 + letter.charCodeAt(0)) % 8999; while (taken.has(n)) n += 1; taken.add(n); starts.set(as, n); }
    const nth = (used.get(as) ?? 0) + 1; used.set(as, nth);
    const id = `+${(starts.get(as)! + 1) * 1000 + nth}`;
    if (as) names[id] = as;
    if (std) buys[id] = std;
    return { ...item, id } as Item;
  });
  return { items, names, std: buys };
}

// Wheels under something that stands on the floor: a low frame the size of its feet, with a wheel at each corner.
const rolls = new Set(['Furniture', 'Kitchen', 'Shop and office', 'Machines', 'Garden and farm', 'Home', 'Care', 'Heat and water', 'Electronics']);
export function onWheels(things: Thing[]): Thing[] | null {
  const drawing = draw(own(), startSizes(own()), 1, undefined, { items: numbered(things).items });
  const boxes = drawing.solids.map(reachOf); const floor = Math.min(...boxes.map((box) => box.lo[1])); const feet = boxes.filter((box) => box.lo[1] < floor + 3);
  const [x0, x1, z0, z1] = [Math.min(...feet.map((box) => box.lo[0])), Math.max(...feet.map((box) => box.hi[0])), Math.min(...feet.map((box) => box.lo[2])), Math.max(...feet.map((box) => box.hi[2]))];
  const [w, d] = [x1 - x0, z1 - z0];
  if (w < 200 || d < 200 || w > 3000 || d > 2500) return null;
  const up = castorHigh(75); const spots: P[] = [[x0 + 20, z0 + 20], [x1 - 20, z0 + 20], [x0 + 20, z1 - 20], [x1 - 20, z1 - 20]];
  const base = shifted(frame({ w, d, h: 40, levels: [20] }, ['', 'Wheel rail', 'Wheel rail end']).filter((one) => one.as), [x0, up, z0]);
  return [...shifted(things, [0, up + 40 - floor, 0]), ...base, ...[x0 + 20, x1 - 20].flatMap((x) => [z0 + 20, z1 - 20].map((z) => bar('Wheel corner', 'tube-40x40x2', [x, up, z], [x, up + 40, z]))), ...spots.map(([x, z]) => castor([x, 0, z]))];
}

const built = (recipe: Recipe, said: Sizes, extras: string[]): { things: Thing[]; without: string[] } => {
  const things = thingsOf(recipe, said, extras);
  if (!extras.includes('wheels') || recipe.can?.includes('wheels')) return { things, without: [] };
  const rolling = rolls.has(recipe.group) ? onWheels(things) : null;
  return rolling ? { things: rolling, without: [] } : { things, without: ['wheels'] };
};
export function design(recipe: Recipe, said: Sizes = {}, extras: string[] = [], made?: Made): { sizes: Sizes; edits: Edits; name: string; without: string[] } {
  const sizes = settled(recipe, said);
  const { things, without } = built(recipe, sizes, extras);
  const { items, names, std } = numbered(things);
  const more: More = { names, ...(Object.keys(std).length ? { std } : {}), vars: Object.fromEntries(Object.entries(sizes).map(([key, n]) => [key, String(Math.round(n * 100) / 100)])), from: { recipe: recipe.id, ...(extras.length ? { with: extras.join() } : {}) } };
  if (recipe.fits) { // each piece named on the left makes room for those on the right that reach it
    const boxes = new Map<string, { lo: number[]; hi: number[] }[]>();
    for (const solid of draw(own(), startSizes(own()), 1, undefined, { items }).solids) if (solid.part) boxes.set(solid.part, [...(boxes.get(solid.part) ?? []), reachOf(solid)]);
    const called = new Map<string, string[]>(); for (const [id, name] of Object.entries(names)) called.set(name, [...(called.get(name) ?? []), id]);
    const fits: Record<string, string[]> = {};
    for (const line of recipe.fits.split(';')) { const [left, right] = line.split('<').map((one) => one.trim());
      for (const id of called.get(left) ?? []) { const others = right.split(',').flatMap((one) => called.get(one.trim()) ?? []).filter((one) => one !== id && boxes.get(id)?.some((a) => boxes.get(one)?.some((b) => [0, 1, 2].every((k) => a.lo[k] < b.hi[k] - 0.1 && b.lo[k] < a.hi[k] - 0.1)))); if (others.length) fits[id] = [...(fits[id] ?? []), ...others]; } }
    if (Object.keys(fits).length) more.fits = fits;
  }
  const all = { ...recipe.made, ...made };
  return { sizes: startSizes(own()), edits: { items, more, ...(Object.keys(all).length ? { made: all } : {}) }, name: recipe.name, without };
}

export const recipeIn = (edits?: Edits) => recipeOf(edits?.more?.from?.recipe);
export const extrasIn = (edits?: Edits) => edits?.more?.from?.with?.split(',') ?? [];
const saidIn = (edits: Edits): Sizes => Object.fromEntries(Object.keys(edits.more?.vars ?? {}).map((key) => [key, valueOf(edits.more!.vars!, key) ?? NaN]));
// The same, give or take what is lost when a drawing is saved.
const same = (a: unknown, b: unknown, off = 0.05): boolean => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= off : a && b && typeof a === 'object' && typeof b === 'object' ? [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], key === 'loops' || off < 0.05 ? 0.002 : off)) : a === b);

// Draws it again when a size or an extra has changed. Whatever was changed, added or taken away by hand stays that way.
export function remade(before: Edits | undefined, after: Edits): Edits {
  const recipe = recipeIn(after);
  if (!recipe || !before || recipeIn(before) !== recipe) return after;
  const [was, now] = [settled(recipe, saidIn(before)), settled(recipe, saidIn(after))];
  if (same(was, now) && same(before.more?.from, after.more?.from)) return after;
  const [old, next] = [numbered(built(recipe, was, extrasIn(before)).things), numbered(built(recipe, now, extrasIn(after)).things)];
  const [first, have] = [new Map(old.items.map((item) => [item.id, item])), new Map((after.items ?? []).map((item) => [item.id, item]))];
  const items = next.items.flatMap((item): Item[] => {
    const [start, mine] = [first.get(item.id), have.get(item.id)];
    if (!start) return [mine ?? item];
    if (!mine) return []; // taken away
    const changed = Object.keys({ ...start, ...mine }).filter((key) => !same((start as Record<string, unknown>)[key], (mine as Record<string, unknown>)[key], key === 'loops' ? 0.002 : 0.05));
    return [changed.length ? (Object.fromEntries(Object.entries({ ...item, ...Object.fromEntries(changed.map((key) => [key, (mine as Record<string, unknown>)[key]])) }).filter(([, value]) => value !== undefined)) as Item) : item];
  });
  const ids = new Set(next.items.map((item) => item.id));
  const added = (after.items ?? []).filter((item) => !first.has(item.id) && !ids.has(item.id));
  const gone = old.items.filter((item) => !ids.has(item.id)).map((item) => item.id);
  const kept = forget({ ...after, items: [...items, ...added] }, gone);
  const names = { ...next.names, ...Object.fromEntries(Object.entries(kept.more?.names ?? {}).filter(([id, name]) => old.names[id] !== name)) };
  const vars = { ...kept.more?.vars, ...Object.fromEntries(Object.entries(now).map(([key, n]) => [key, /^[\d.]+$/.test(after.more?.vars?.[key] ?? '0') ? String(Math.round(n * 100) / 100) : after.more!.vars![key]])) };
  return { ...kept, more: { ...kept.more, names, vars, ...(Object.keys(next.std).length ? { std: Object.fromEntries(Object.entries(next.std).filter(([id]) => !old.std[id] || kept.more?.std?.[id])) } : {}) } };
}
