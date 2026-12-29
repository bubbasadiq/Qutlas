// What each material asks of a design: how small a hole can be, how close to an edge, how tight it bends, how strong it is.
// Ordinary workshop figures for the grades most often sold, rounded to the careful side. Strengths are what we let a design use, after a margin.
import { isMetal, isTimber, type Stuff } from './stuff.ts';

export type Rules = {
  hole: (t: number) => number; // the smallest hole
  edge: (t: number) => number; // metal left between a hole and an edge
  web: (t: number) => number; // and between two holes
  neck: (t: number) => number; // the thinnest strip that survives cutting
  inside: number; // how round an inside corner has to be
  sheet: [number, number]; // the usual full sheet
  bend: (t: number) => number; // the inside of a fold
  thread: boolean; // can be tapped
  E: number; // stiffness, N/mm2
  allow: number; // stress a design may use, N/mm2
  grade: string;
};
const metal = (grade: string, E: number, allow: number, more: Partial<Rules> = {}): Rules => ({ hole: (t) => Math.max(1, t), edge: (t) => Math.max(2, t), web: (t) => Math.max(2, t), neck: (t) => Math.max(2, t), inside: 0, sheet: [2440, 1220], bend: (t) => t, thread: true, E, allow, grade, ...more });
const board = (grade: string, E: number, allow: number): Rules => ({ hole: () => 3, edge: (t) => Math.max(8, t / 2), web: () => 8, neck: () => 12, inside: 0, sheet: [2440, 1220], bend: () => 0, thread: false, E, allow, grade });
const stone = (E: number, allow: number, sheet: [number, number]): Rules => ({ hole: () => 6, edge: () => 50, web: () => 40, neck: () => 50, inside: 10, sheet, bend: () => 0, thread: false, E, allow, grade: 'Slab' });
const timber: Partial<Record<Stuff, [number, number]>> = { hardwood: [10000, 10], mahogany: [9000, 9], iroko: [9500, 11], teak: [10000, 12], oak: [10000, 10], walnut: [10000, 10], ebony: [14000, 14], pine: [8000, 6], bamboo: [10000, 10] };

const known: Partial<Record<Stuff, Rules>> = {
  steel: metal('Mild steel, S235', 200000, 140),
  chequer: metal('Mild steel, S235', 200000, 140),
  stainless: metal('304', 193000, 125, { bend: (t) => 1.5 * t }),
  aluminium: metal('Weldable, 5000 or 6000 series', 69000, 60, { bend: (t) => 1.5 * t }), // a weld takes the hardness out, so it is judged as welded
  brass: metal('Half hard', 100000, 70),
  copper: metal('Half hard', 115000, 50),
  plywood: board('General purpose', 6000, 9), wood: board('Chipboard or laminated board', 2500, 5), mdf: board('Standard', 2700, 6),
  acrylic: { hole: (t) => Math.max(3, t), edge: (t) => Math.max(6, 1.5 * t), web: (t) => Math.max(5, t), neck: (t) => Math.max(5, t), inside: 0, sheet: [2440, 1220], bend: () => 0, thread: false, E: 3000, allow: 12, grade: 'Cast' },
  printed: { hole: (t) => Math.max(2, t / 10), edge: () => 2.5, web: () => 2.5, neck: () => 2, inside: 0, sheet: [300, 300], bend: () => 0, thread: true, E: 1800, allow: 9, grade: 'PETG, pulled across its layers' },
  glass: { hole: (t) => Math.max(6, t), edge: (t) => Math.max(20, 3 * t), web: (t) => Math.max(20, 3 * t), neck: () => 40, inside: 10, sheet: [2440, 1830], bend: () => 0, thread: false, E: 70000, allow: 15, grade: 'Toughened' },
  granite: stone(50000, 4, [2700, 1500]), marble: stone(50000, 3, [2700, 1500]), quartz: stone(40000, 10, [3000, 1400]),
};
export function rulesOf(id: Stuff): Rules {
  const own = known[id];
  if (own) return own;
  const [E, allow] = timber[id] ?? [9000, 8];
  return { ...board('Dry, straight grain', E, allow), sheet: [2400, 1220] }; // wide pieces are glued up from boards
}
export const foldsTo = (id: Stuff) => isMetal(id);
// How it is worked, in the words a workshop uses.
export const cutBy = (id: Stuff, t = 0) => (id === 'printed' ? '3D print' : isMetal(id) ? (t > 25 ? 'Mill' : t > 20 ? 'Plasma or flame cut' : 'Laser cut') : id === 'acrylic' ? 'Laser cut' : isTimber(id) || ['plywood', 'wood', 'mdf'].includes(id) ? 'Rout or saw' : 'Water jet or saw');

// Sizes for a hole by what goes in it. through: a bolt passes. tapped: the drill for a thread. Bearings are bored to fit.
export type Fit_ = { d: number; note?: string; kind?: 'tapped' };
const bolts: [number, number, number][] = [[3, 3.4, 2.5], [4, 4.5, 3.3], [5, 5.5, 4.2], [6, 6.6, 5], [8, 9, 6.8], [10, 11, 8.5], [12, 13.5, 10.2], [14, 15.5, 12], [16, 17.5, 14], [20, 22, 17.5], [24, 26, 21]]; // through holes are the medium fit of ISO 273
const bearings: [string, number][] = [['608', 22], ['6000', 26], ['6001', 28], ['6200', 30], ['6201', 32], ['6202', 35], ['6203', 40], ['6204', 47], ['6205', 52], ['6206', 62]];
// The H7 band of ISO 286, in thousandths of a millimetre.
export const h7 = (d: number) => [[3, 10], [6, 12], [10, 15], [18, 18], [30, 21], [50, 25], [80, 30], [120, 35], [180, 40], [250, 46]].find(([most]) => d <= most)?.[1] ?? 52;
const bored = (d: number) => `Bore to ${d} H7, +${(h7(d) / 1000).toFixed(3)} / 0`;
export const fits: { group: string; list: { name: string; fit: Fit_ }[] }[] = [
  { group: 'Bolt goes through', list: bolts.map(([m, d]) => ({ name: `M${m}`, fit: { d } })) },
  { group: 'Thread in the hole', list: bolts.slice(0, 9).map(([m]) => ({ name: `M${m} thread`, fit: { d: m, kind: 'tapped' as const, note: `Drill ${bolts.find((one) => one[0] === m)![2]}mm, tap M${m}` } })) },
  { group: 'Bearing sits in it', list: bearings.map(([name, d]) => ({ name: `${name}, ${d}mm`, fit: { d, note: bored(d) } })) },
  { group: 'Shaft or pin', list: [6, 8, 10, 12, 16, 20, 25, 30].map((d) => ({ name: `${d}mm, close`, fit: { d, note: bored(d) } })) },
];
export const fitNotes = /^(Bore to|Drill [\d.]+mm, tap)/;
