// What a recipe is, and how one becomes a drawing whose sizes stay open.
import type { Stuff } from '../stuff.ts';
import { sold, type Sizes, type Thing } from './tools.ts';

export type Size = { start: number; min: number; max: number; count?: true; names?: string[] }; // names: one of a list, by its place in it
export type Group = 'Furniture' | 'Kitchen' | 'Home' | 'Garden and farm' | 'Buildings' | 'Gears and drives' | 'Turbines and fans' | 'Machines' | 'Wheels and transport' | 'Shop and office' | 'Sport and play' | 'Care' | 'Heat and water' | 'Brackets and fixings' | 'Electronics' | 'Nuts and bolts' | 'Bearings and seals' | 'Pipe and fittings' | 'Hardware' | 'Lengths and sheet' | 'Hand tools' | 'Farm and food machines' | 'Basic shapes';
// Sizes a thing is sold or made in: M12, 6205, 2 inch. Choosing one sets the sizes named in keys.
export type Series = { label: string; keys: string[]; rows: [string, ...number[]][] };
export const series = (label: string, keys: string, rows: [string, ...number[]][]): Series => ({ label, keys: keys.split(' '), rows });
export const rowOf = (one: Recipe, said: Sizes) => one.series?.rows.find((row) => one.series!.keys.every((key, i) => Math.abs(said[key] - (row[i + 1] as number)) < 0.02));
export const fromRow = (list: Series, row: [string, ...number[]]): Sizes => Object.fromEntries(list.keys.map((key, i) => [key, row[i + 1] as number]));
export type Things = Thing | Things[];
export type Recipe = { id: string; name: string; group: Group; sizes: Record<string, Size>; made?: { steel?: Stuff; wood?: Stuff }; series?: Series; can?: string[]; start?: true; fits?: string; build: (v: Sizes, has: (extra: string) => boolean) => Things[] }; // can: what may be asked for with it. fits: which pieces are cut to suit which, as 'Hub<Shaft, Bolt; Post<Bolt'. start: a first shape, which our team finishes with the customer
// Sizes are written "width 900 300-3000, teeth #24 8-120". A # is a count.
export function sizesIn(words: string): Record<string, Size> {
  return Object.fromEntries(words.split(',').map((one) => { const [key, start, range] = one.trim().split(/\s+/); const [min, max] = range.split('-').map(Number); return [key, { start: Number(start.replace('#', '')), min, max, ...(start.startsWith('#') ? { count: true as const } : {}) }]; }));
}
export const recipe = (group: Group, id: string, name: string, sizes: string, build: Recipe['build'], more: Partial<Recipe> = {}): Recipe => ({ id, name, group, sizes: more.sizes ? { ...sizesIn(sizes), ...more.sizes } : sizesIn(sizes), build, ...Object.fromEntries(Object.entries(more).filter(([key]) => key !== 'sizes')) });
// What was asked for, brought to what can be made: within limits, whole numbers of things, and sheet as thick as it is sold.
export function settled(one: Recipe, said: Sizes): Sizes {
  return Object.fromEntries(Object.entries(one.sizes).map(([key, { start, min, max, count }]) => {
    const n = Math.min(max, Math.max(min, Number.isFinite(said[key]) ? said[key] : start));
    return [key, count ? Math.round(n) : key === 'thickness' && n <= 12.4 ? sold(n, one.made?.steel ?? 'steel') : n];
  }));
}
export const thingsOf = (one: Recipe, said: Sizes = {}, extras: string[] = []): Thing[] => (one.build(settled(one, said), (extra) => extras.includes(extra)) as unknown[]).flat(9) as Thing[];
