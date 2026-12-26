// What a drawing can be made of, what each material is good for, and what cannot be done to it.
// Weights are ordinary published densities, rounded. Only mild steel is priced on the page. Everything else is priced by the team.
import { sheetGauges } from '../steel.ts';
import type { Material } from './job.ts';

export type Group = 'steel' | 'wood'; // what a piece starts as: metal frame and plate, or board
export type Stuff = Exclude<Material, 'panel'>;
export type Made = { steel?: Stuff; wood?: Stuff; thick?: number }; // thick: how thick the boards are, once they are not what the drawing started with
export type Facts = {
  name: string;
  kgPerM3: number;
  use: string;
  can: string[];
  cannot: string[];
  bars: boolean; // comes as a length to cut
  bends: boolean;
  sheet: number[]; // thicknesses it comes in, mm
  tones: [string, string, string]; // light, middle and dark side when drawn
  look: { color: string; metalness: number; roughness: number };
};

const gauges = sheetGauges.map((gauge) => gauge.thickness);
export const stuff: Record<Stuff, Facts> = {
  steel: { name: 'Steel', kgPerM3: 7850, use: 'Strong and easy to weld. Rusts if left bare.', can: ['Cut', 'Bend', 'Weld', 'Paint'], cannot: [], bars: true, bends: true, sheet: gauges, tones: ['#eef2f5', '#c3ccd5', '#93a0ad'], look: { color: '#aab4be', metalness: 0.55, roughness: 0.42 } },
  stainless: { name: 'Stainless steel', kgPerM3: 7930, use: 'Resists rust. For kitchens, water and the coast.', can: ['Cut', 'Bend', 'Weld', 'Polish'], cannot: [], bars: true, bends: true, sheet: gauges, tones: ['#fbfcfd', '#d9dfe3', '#a9b3ba'], look: { color: '#d3d9dd', metalness: 0.9, roughness: 0.22 } },
  aluminium: { name: 'Aluminium', kgPerM3: 2700, use: 'A third of the weight of steel, and bends more under load.', can: ['Cut', 'Bend', 'Weld'], cannot: ['Weld to steel'], bars: true, bends: true, sheet: gauges, tones: ['#f7f7f5', '#dcdcd8', '#b5b5b0'], look: { color: '#dadad6', metalness: 0.7, roughness: 0.5 } },
  hardwood: { name: 'Hardwood', kgPerM3: 700, use: 'Solid timber. Strong, warm to touch, moves with the weather.', can: ['Cut', 'Screw', 'Glue', 'Varnish'], cannot: ['Bend', 'Weld'], bars: true, bends: false, sheet: [18, 25, 32, 38, 50], tones: ['#c98f5c', '#a86f3f', '#80502b'], look: { color: '#a2683a', metalness: 0, roughness: 0.62 } },
  plywood: { name: 'Plywood', kgPerM3: 600, use: 'Stiff and light, for shelves and tops. Seal it if it gets wet.', can: ['Cut', 'Screw', 'Glue', 'Paint'], cannot: ['Bend', 'Weld'], bars: false, bends: false, sheet: [6, 9, 12, 15, 18, 25], tones: ['#f3e2bd', '#e0c48e', '#c19b62'], look: { color: '#dfc08a', metalness: 0, roughness: 0.7 } },
  wood: { name: 'Board', kgPerM3: 700, use: 'Smooth and flat, for indoors. Water ruins it.', can: ['Cut', 'Screw', 'Edge', 'Paint'], cannot: ['Bend', 'Weld', 'Get wet'], bars: false, bends: false, sheet: [6, 12, 18, 25], tones: ['#f0dcbc', '#dcbd90', '#bf9a68'], look: { color: '#d9b27c', metalness: 0, roughness: 0.7 } },
  granite: { name: 'Granite', kgPerM3: 2700, use: 'Hard, and takes heat. Heavy, and cracks without support close underneath.', can: ['Cut', 'Polish'], cannot: ['Bend', 'Weld', 'Screw'], bars: false, bends: false, sheet: [20, 30], tones: ['#6a6d78', '#4c4f5a', '#33353e'], look: { color: '#4a4d57', metalness: 0.1, roughness: 0.28 } },
};
export const isStuff = (id: unknown): id is Stuff => typeof id === 'string' && Object.keys(stuff).includes(id);
export const isMetal = (id: Material) => id === 'steel' || id === 'stainless' || id === 'aluminium';
export const nameOfStuff = (id: Material) => (id === 'panel' ? 'Solar panel' : id === 'steel' ? 'mild steel' : stuff[id].name.toLowerCase());

// What each part of a design can sensibly be made of.
const metals: Stuff[] = ['steel', 'stainless', 'aluminium'];
const boards: Stuff[] = ['wood', 'plywood', 'hardwood'];
export function choices(model: string, group: Group): Stuff[] {
  if (group === 'wood') return ['table', 'own', 'rack', 'gate', 'guard', 'railing', 'frame', 'plate'].includes(model) ? [...boards, 'granite'] : boards;
  if (model === 'plate') return [...metals, ...boards, 'granite'];
  if (['bracket', 'box', 'channel', 'solar'].includes(model)) return metals;
  if (model === 'tank') return ['steel', 'stainless']; // holds tonnes overhead
  return [...metals, 'hardwood'];
}
// The nearest thickness it comes in that is no thinner.
export const thickOf = (id: Stuff, t: number) => stuff[id].sheet.find((one) => one >= t - 0.01) ?? stuff[id].sheet[stuff[id].sheet.length - 1];

// Things worth knowing once materials are mixed or swapped.
export function mixing(used: Material[]): string[] {
  const has = (id: Material) => used.includes(id);
  return [
    ...(has('aluminium') && (has('steel') || has('stainless')) ? ['Aluminium cannot be welded to steel. Those joints need bolts.'] : []),
    ...(has('hardwood') && used.some(isMetal) ? ['Timber meets metal with bolts or screws, not welds.'] : []),
    ...(has('granite') ? ['Granite needs support close underneath. We check it before cutting.'] : []),
  ];
}
