// Steel told what to do: which steel, how it is heated and cooled, and how hard that leaves it.
// The sum is Kang and Lee's, used as published with nothing changed. The measured figures are a steel supplier's own, and are only ever compared with it.
import type { Drawing, Part, Piece } from './job.ts';
import type { More } from './more.ts';
import { put } from './more.ts';

export type Does = 'wear' | 'strong' | 'shock' | 'spring';
export type Told = { does: Does; steel?: string; heat?: number }; // no steel: our team works it out
export const does: Record<Does, { name: string; ours: boolean }> = { wear: { name: 'Resist wear', ours: true }, strong: { name: 'Carry more', ours: true }, shock: { name: 'Take knocks', ours: false }, spring: { name: 'Spring back', ours: false } };

type Mix = { C: number; Mn: number; Si: number; Ni: number; Cr: number; Mo: number };
export type Steel = { id: string; name: string; mix: Mix; from: number; into: 'water' | 'oil'; through: number; skin: number; hard: (number | null)[] };
const mix = (C: number, Mn: number, Si = 0.225, Cr = 0, Mo = 0, Ni = 0): Mix => ({ C, Mn, Si, Ni, Cr, Mo });
export const heats = [400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1300].map((f) => (f - 32) / 1.8); // °C
// mix: the middle of what the grade allows, %. from: hardened from, °C. through and skin: the biggest round that was measured hard right through, or on the outside, mm.
// hard: Brinell after each of those heats. One figure for 1040 is printed out of order, so it is left out.
export const steels: Steel[] = [
  { id: '1055', name: 'EN9', mix: mix(0.55, 0.75), from: 829, into: 'water', through: 12.7, skin: 25.4, hard: [514, 495, 444, 415, 375, 352, 293, 277, 235, 217] },
  { id: '1040', name: 'EN8', mix: mix(0.405, 0.75), from: 843, into: 'water', through: 12.7, skin: 25.4, hard: [514, 495, 444, 401, 352, 293, null, 235, 201, 187] },
  { id: '4142', name: 'EN19', mix: mix(0.425, 0.875, 0.265, 0.95, 0.2), from: 857, into: 'oil', through: 13.5, skin: 13.5, hard: [578, 534, 495, 461, 429, 388, 341, 311, 277, 235] },
  { id: '4340', name: 'EN24', mix: mix(0.405, 0.7, 0.25, 0.8, 0.25, 1.825), from: 857, into: 'water', through: 13.5, skin: 13.5, hard: [555, 514, 477, 461, 415, 388, 363, 321, 293, null] },
  { id: '6150', name: 'EN47', mix: mix(0.505, 0.8, 0.25, 0.95), from: 843, into: 'oil', through: 14.3, skin: 14.3, hard: [601, 578, 534, 495, 444, 401, 375, 341, 293, 241] },
  { id: '4130', name: '4130', mix: mix(0.305, 0.5, 0.25, 0.95, 0.2), from: 857, into: 'water', through: 13.5, skin: 13.5, hard: [461, 444, 429, 415, 401, 331, 302, 269, 241, 202] },
];
// The one it gets wrong: cooled in oil at 25mm, this never hardened through, and the sum supposes it did.
export const missed: Steel = { id: '1137', name: '1137', mix: mix(0.355, 1.52), from: 857, into: 'oil', through: 0, skin: 0, hard: [352, 331, 285, 277, 262, 241, 229, 217, 197, 174] };
export const sources = {
  sum: { name: 'Metals, 2021, equation 3', href: 'https://www.mdpi.com/2075-4701/11/8/1159' },
  measured: { name: 'Earle M. Jorgensen, mechanical properties and hardenability', href: 'https://www.emjmetals.com/pdf_indexer/pdfs/Mechanical_Properties_and_Hardenability.pdf' },
};
export const plain = 120; // mild steel as it comes, about, in Brinell

// ASTM E140, Vickers to Brinell with a carbide ball.
const scale: [number, number][] = [[238, 226], [248, 237], [260, 247], [272, 258], [286, 271], [302, 286], [318, 301], [336, 319], [354, 336], [372, 353], [392, 371], [412, 390], [434, 409], [458, 432], [484, 455], [513, 481], [544, 512], [577, 543], [613, 577], [653, 615], [697, 654], [746, 688]];
const brinell = (hv: number) => {
  if (hv <= scale[0][0]) return hv * 0.95;
  const i = scale.findIndex(([v]) => v >= hv);
  if (i < 0) return scale[scale.length - 1][1];
  const [[a, b], [c, d]] = [scale[i - 1], scale[i]];
  return b + ((d - b) * (hv - a)) / (c - a);
};
// An hour at this heat. The sum's own numbers only make sense with the time in seconds.
export function hardness({ mix: m }: Steel, heat: number): number {
  const p = (heat + 273.15) * (Math.log10(3600) + 17.396 - 6.661 * m.C - 1.604 * m.Mn - 3.412 * m.Si - 0.248 * m.Ni - 1.112 * m.Cr - 4.355 * m.Mo);
  return brinell((1542.97 - 25.31 / m.C) * Math.exp(-1.23e-4 * p));
}
export const share = 0.15; // how far either side of the sum we say
export const rangeOf = (steel: Steel, heat: number): [number, number] => { const mid = hardness(steel, heat); return [Math.round((mid * (1 - share)) / 10) * 10, Math.round((mid * (1 + share)) / 10) * 10]; };
export const pullOf = (hb: number) => Math.round((hb * 3.4) / 10) * 10; // how hard it can be pulled before it breaks, MPa, about
// How the sum did against what was measured.
export function score(list: Steel[] = steels) {
  const off = list.flatMap((steel) => steel.hard.flatMap((got, i) => { if (got === null) return []; const said = hardness(steel, heats[i]); const [low, high] = rangeOf(steel, heats[i]); return [{ off: Math.abs(said - got) / got, inside: got >= low && got <= high }]; }));
  return { n: off.length, off: off.reduce((sum, one) => sum + one.off, 0) / off.length, worst: Math.max(...off.map((one) => one.off)), inside: off.filter((one) => one.inside).length };
}

export const steelOf = (id?: string) => steels.find((one) => one.id === id);
// Hot enough to take the brittleness out, and clear of 230 to 400°C, where many of these steels turn brittle again.
export const reach: Record<'wear' | 'strong', [number, number]> = { wear: [205, 225], strong: [430, 650] };
const start = { wear: 205, strong: 540 };
const order: Record<'wear' | 'strong', string[]> = { wear: ['1055', '6150', '4142', '4340', '1040', '4130'], strong: ['4142', '4340', '6150', '1055', '1040', '4130'] };

// How thick it is, as the round bar that cools as fast. A flat plate loses heat from two sides only.
export function thickOf(part: Part, piece?: Piece): number | null {
  if (part.kind === 'board') return part.t * 1.5;
  if (part.kind === 'slant' && part.section && /^(rod|flat|bar)-/.test(part.section)) { const sides = part.section.split('-')[1].split('x').map(Number); return sides.length > 1 ? Math.min(...sides) * 1.5 : sides[0]; }
  if (part.kind === 'form' && part.item?.type === 'form' && ['block', 'spin', 'free'].includes(part.item.form) && !piece?.thickness) { const [a, b] = [part.item.w, part.item.h, part.item.t].sort((x, y) => x - y); return b > a * 3 ? a * 1.5 : a; }
  return null; // tube and folded sheet are too thin to harden and stay straight
}
const ours = /\b(?:brakes?|steering|tow|lift(?:ing)?|hoists?|cranes?|slings?|shackles?|hooks?|jacks?|implants?|prosthetics?|surgical|wheelchairs?|crutch(?:es)?|harness|suspension|ladders?)\b/i;
export type Fit = { steels: Steel[]; why?: string };
// What this piece can be made of to do that. why: what stands in the way, or that our team takes it.
export function fitFor(drawing: Drawing, id: string, what: Does, more?: More, title = ''): Fit {
  const part = drawing.parts.find((one) => one.id === id);
  const solid = drawing.solids.find((one) => one.part === id);
  const piece = drawing.pieces.find((one) => one.key === solid?.piece);
  if (!part || !solid || solid.material !== 'steel' || piece?.bought) return { steels: [], why: 'Only steel pieces can be programmed.' };
  if (!does[what].ours || ours.test(`${title} ${part.label}`)) return { steels: [], why: 'team' };
  const look = more?.looks?.[id] ?? more?.looks?.all;
  if (look?.f === 'galvanised') return { steels: [], why: 'Galvanising is hot enough to soften it. Choose another finish.' };
  if (Object.values(more?.joints ?? {}).some((one) => (one.a === id || one.b === id) && ['fillet', 'butt', 'spot'].includes(one.how))) return { steels: [], why: 'Welding would soften it. Join it with bolts.' };
  if (piece?.flat?.bends.length) return { steels: [], why: 'team' };
  const thick = thickOf(part, piece);
  if (thick === null) return { steels: [], why: 'Tube and folded sheet are too thin to harden and stay straight.' };
  if (thick < 4.5) return { steels: [], why: 'Under 3mm it would not stay straight. Make it thicker.' };
  const list = order[what as 'wear' | 'strong'].map((one) => steelOf(one)!).filter((one) => thick <= (what === 'wear' ? one.skin : one.through) + 0.01);
  return list.length ? { steels: list } : { steels: [], why: 'team' };
}
export const usual = (what: 'wear' | 'strong', steel: Steel): Told => ({ does: what, steel: steel.id, heat: start[what] });
export const canProgram = (drawing: Drawing, more?: More) => drawing.parts.filter((part) => { const { steels: list, why } = fitFor(drawing, part.id, 'wear', more); return list.length > 0 || why === 'team'; }).map((part) => part.id);

// Told what to do from words: "a mill beater that resists wear".
export const saidDoes = (text: string): Does | null => (/\b(?:resists?|resisting|resistant to|against) (?:to )?wear\b|\bwear[- ]?(?:resist\w*|proof|plates?|parts?)\b|\bhard(?:ened|[- ]wearing)\b/i.test(text) ? 'wear' : /\b(?:high[- ]strength|high[- ]tensile|extra strong|carr(?:y|ies) more)\b/i.test(text) ? 'strong' : null);
export function tellAll<E extends { more?: More }>(edits: E, drawing: Drawing, ids: string[], what: Does, title = ''): E {
  return ids.reduce((next, id) => { const { steels: list, why } = fitFor(drawing, id, what, next.more, title); return list.length ? put(next, 'told', id, usual(what as 'wear' | 'strong', list[0])) : why === 'team' ? put(next, 'told', id, { does: what }) : next; }, edits);
}

export const isTold = (one: Told) => Boolean(one && does[one.does] && (one.steel === undefined ? one.heat === undefined : does[one.does].ours && steelOf(one.steel) && typeof one.heat === 'number' && one.heat >= reach[one.does as 'wear'][0] && one.heat <= reach[one.does as 'wear'][1]));
// What the cut list says of it, and what the workshop does.
export function sayTold(one?: Told): string {
  if (!one) return '';
  const steel = steelOf(one.steel);
  if (!steel) return `must ${does[one.does].name.toLowerCase()}, our team to say how`;
  const [low, high] = rangeOf(steel, one.heat!);
  return `in ${steel.id} steel, hardened and tempered at ${one.heat}°C to between ${low} and ${high} HB`;
}
const told = /in (\d{4}) steel, hardened and tempered at (\d+)°C to between (\d+) and (\d+) HB/;
export function treatment(size: string): { steel: Steel; steps: string[]; low: number; high: number; mid: number } | null {
  const [, id, heat, low, high] = told.exec(size) ?? [];
  const steel = steelOf(id);
  return steel ? { steel, steps: [`Harden in ${steel.into} from ${steel.from}°C`, `Temper for an hour at ${heat}°C`, 'Measure how hard it is'], low: Number(low), high: Number(high), mid: Math.round(hardness(steel, Number(heat))) } : null;
}
