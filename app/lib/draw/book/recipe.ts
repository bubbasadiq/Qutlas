// What a recipe is, and how one becomes a drawing whose sizes stay open.
import type { Stuff } from '../stuff.ts';
import { sold, type Sizes, type Thing } from './tools.ts';

export type Size = { start: number; min: number; max: number; count?: true };
export type Group = 'Furniture' | 'Kitchen' | 'Home' | 'Garden and farm' | 'Buildings' | 'Gears and drives' | 'Turbines and fans' | 'Machines' | 'Wheels and transport' | 'Shop and office' | 'Sport and play' | 'Care' | 'Heat and water' | 'Brackets and fixings' | 'Electronics';
export type Things = Thing | Things[];
export type Recipe = { id: string; name: string; group: Group; sizes: Record<string, Size>; made?: { steel?: Stuff; wood?: Stuff }; can?: string[]; start?: true; build: (v: Sizes, has: (extra: string) => boolean) => Things[] }; // can: what may be asked for with it. start: a first shape, which our team finishes with the customer
// Sizes are written "width 900 300-3000, teeth #24 8-120". A # is a count.
export function sizesIn(words: string): Record<string, Size> {
  return Object.fromEntries(words.split(',').map((one) => { const [key, start, range] = one.trim().split(/\s+/); const [min, max] = range.split('-').map(Number); return [key, { start: Number(start.replace('#', '')), min, max, ...(start.startsWith('#') ? { count: true as const } : {}) }]; }));
}
export const recipe = (group: Group, id: string, name: string, sizes: string, build: Recipe['build'], more: Partial<Recipe> = {}): Recipe => ({ id, name, group, sizes: sizesIn(sizes), build, ...more });
// What was asked for, brought to what can be made: within limits, whole numbers of things, and sheet as thick as it is sold.
export function settled(one: Recipe, said: Sizes): Sizes {
  return Object.fromEntries(Object.entries(one.sizes).map(([key, { start, min, max, count }]) => {
    const n = Math.min(max, Math.max(min, Number.isFinite(said[key]) ? said[key] : start));
    return [key, count ? Math.round(n) : key === 'thickness' && n <= 12.4 ? sold(n, one.made?.steel ?? 'steel') : n];
  }));
}
export const thingsOf = (one: Recipe, said: Sizes = {}, extras: string[] = []): Thing[] => (one.build(settled(one, said), (extra) => extras.includes(extra)) as unknown[]).flat(9) as Thing[];
