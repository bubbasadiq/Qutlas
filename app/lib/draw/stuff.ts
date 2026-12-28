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
  ...Object.fromEntries(([
    // Weights from The Wood Database, dried. Real boards vary.
    ['mahogany', 'Mahogany', 530, 'African mahogany. Works easily and polishes well, for furniture and doors.', ['#a8583c', '#8a4029', '#642b1a'], '#8a4329'],
    ['iroko', 'Iroko', 660, 'Tough, and stands up to weather. For outdoor work and worktops.', ['#c9974f', '#a97a36', '#7f5922'], '#a97838'],
    ['teak', 'Teak', 655, 'Oily, so water runs off it. For outdoors and wet rooms.', ['#c08a4c', '#9f6d35', '#785022'], '#a06e36'],
    ['oak', 'Oak', 720, 'Hard, with a strong open grain. For furniture and floors.', ['#dcb683', '#c39a62', '#9b7543'], '#c49a63'],
    ['walnut', 'Walnut', 610, 'Dark and smooth. For furniture people look at.', ['#7d5a40', '#5e4029', '#432c1b'], '#5f412b'],
    ['ebony', 'Ebony', 955, 'Almost black, very heavy and hard. For small, fine work.', ['#4a3c36', '#33282a', '#1f1819'], '#2c2323'],
    ['pine', 'Pine', 510, 'Light, cheap and easy to work. Marks easily.', ['#f0d6a2', '#dcbb7f', '#b8955a'], '#dfbd82'],
    ['bamboo', 'Bamboo', 700, 'Laminated strips. Hard for its weight.', ['#ecd291', '#d6b46a', '#b19148'], '#d8b76e'],
  ] as [Stuff, string, number, string, [string, string, string], string][]).map(([id, name, kgPerM3, use, tones, color]) => [id, { name, kgPerM3, use, can: ['Cut', 'Screw', 'Glue', 'Varnish'], cannot: ['Bend', 'Weld'], bars: true, bends: false, sheet: [18, 25, 32, 38, 50], tones, look: { color, metalness: 0, roughness: 0.62 } }])) as Record<'mahogany' | 'iroko' | 'teak' | 'oak' | 'walnut' | 'ebony' | 'pine' | 'bamboo', Facts>,
  mdf: { name: 'MDF', kgPerM3: 750, use: 'Dead flat and even, best painted. Water ruins it.', can: ['Cut', 'Screw', 'Glue', 'Paint'], cannot: ['Bend', 'Weld', 'Get wet'], bars: false, bends: false, sheet: [6, 9, 12, 18, 25], tones: ['#d9bf97', '#c4a679', '#a18558'], look: { color: '#c3a578', metalness: 0, roughness: 0.85 } },
  chequer: { name: 'Chequer plate', kgPerM3: 7850, use: 'Steel with a raised grip. For steps, ramps and floors.', can: ['Cut', 'Bend', 'Weld', 'Paint'], cannot: [], bars: false, bends: true, sheet: [3, 4.5, 6], tones: ['#dfe4e8', '#b3bcc5', '#848f9a'], look: { color: '#9aa4ae', metalness: 0.6, roughness: 0.45 } },
  printed: { name: 'Printed plastic', kgPerM3: 1270, use: 'Any shape, light inside. Softens in a hot car.', can: ['Print', 'Drill', 'Glue', 'Paint'], cannot: ['Weld', 'Get hot'], bars: false, bends: false, sheet: [2, 3, 4, 5, 6, 8, 10], tones: ['#f4f5f7', '#d6dae1', '#a4abb8'], look: { color: '#c9ced8', metalness: 0, roughness: 0.75 } },
  brass: { name: 'Brass', kgPerM3: 8500, use: 'Warm yellow. For handles, trims and signs.', can: ['Cut', 'Bend', 'Solder', 'Polish'], cannot: ['Weld to steel'], bars: true, bends: true, sheet: [1, 1.5, 2, 3], tones: ['#f0d890', '#d1ac52', '#a07f2f'], look: { color: '#d6af55', metalness: 0.72, roughness: 0.34 } },
  copper: { name: 'Copper', kgPerM3: 8940, use: 'Soft and warm red. Turns brown, then green outdoors.', can: ['Cut', 'Bend', 'Solder', 'Polish'], cannot: ['Weld to steel'], bars: true, bends: true, sheet: [1, 1.5, 2, 3], tones: ['#f0b594', '#cd7f5a', '#99563a'], look: { color: '#d07c55', metalness: 0.72, roughness: 0.36 } },
  acrylic: { name: 'Clear acrylic', kgPerM3: 1180, use: 'Clear and light. Scratches, but does not shatter like glass.', can: ['Cut', 'Drill', 'Glue'], cannot: ['Weld', 'Get hot'], bars: false, bends: false, sheet: [3, 5, 6, 8, 10], tones: ['#eef7fa', '#d5e9f0', '#b2d0da'], look: { color: '#dff1f6', metalness: 0, roughness: 0.08 } },
  glass: { name: 'Glass', kgPerM3: 2500, use: 'Clear and hard. Ask for toughened glass where people can fall on it.', can: ['Cut', 'Polish'], cannot: ['Bend', 'Weld', 'Drill once toughened'], bars: false, bends: false, sheet: [4, 6, 8, 10, 12], tones: ['#e9f5f2', '#cfe6df', '#a9cbc1'], look: { color: '#d9efe8', metalness: 0, roughness: 0.03 } },
  marble: { name: 'Marble', kgPerM3: 2700, use: 'Pale with soft veins. Stains and scratches more than granite.', can: ['Cut', 'Polish'], cannot: ['Bend', 'Weld', 'Screw'], bars: false, bends: false, sheet: [20, 30], tones: ['#fafaf8', '#e6e6e3', '#c2c3c2'], look: { color: '#eeeeea', metalness: 0, roughness: 0.2 } },
  quartz: { name: 'Quartz', kgPerM3: 2400, use: 'Made stone. Even, and hard to stain. Keep hot pans off it.', can: ['Cut', 'Polish'], cannot: ['Bend', 'Weld', 'Screw'], bars: false, bends: false, sheet: [20, 30], tones: ['#f2efe9', '#d9d4ca', '#b3ada1'], look: { color: '#dcd7cd', metalness: 0, roughness: 0.24 } },
  granite: { name: 'Granite', kgPerM3: 2700, use: 'Hard, and takes heat. Heavy, and cracks without support close underneath.', can: ['Cut', 'Polish'], cannot: ['Bend', 'Weld', 'Screw'], bars: false, bends: false, sheet: [20, 30], tones: ['#6a6d78', '#4c4f5a', '#33353e'], look: { color: '#4a4d57', metalness: 0.1, roughness: 0.28 } },
};
export const woods: Stuff[] = ['hardwood', 'mahogany', 'iroko', 'teak', 'oak', 'walnut', 'ebony', 'pine', 'bamboo'];
export const boardsOf: Stuff[] = ['wood', 'plywood', 'mdf'];
export const stones: Stuff[] = ['granite', 'marble', 'quartz'];
export const clears: Stuff[] = ['acrylic', 'glass'];
export const isStuff = (id: unknown): id is Stuff => typeof id === 'string' && Object.keys(stuff).includes(id);
export const isMetal = (id: Material) => ['steel', 'stainless', 'aluminium', 'chequer', 'brass', 'copper'].includes(id);
export const isTimber = (id: Material) => woods.includes(id as Stuff);
export const nameOfStuff = (id: Material) => (id === 'panel' ? 'Solar panel' : id === 'steel' ? 'mild steel' : stuff[id].name.toLowerCase());

// What each part of a design can sensibly be made of.
const metals: Stuff[] = ['steel', 'stainless', 'aluminium'];
const boards: Stuff[] = ['wood', 'plywood', 'mdf', ...woods];
const tops: Stuff[] = [...boards, ...stones, ...clears];
export function choices(model: string, group: Group): Stuff[] {
  if (group === 'wood') return ['table', 'own', 'rack', 'gate', 'guard', 'railing', 'frame', 'plate'].includes(model) ? tops : boards;
  if (model === 'plate') return [...metals, 'chequer', 'brass', 'copper', ...tops];
  if (['bracket', 'box', 'channel', 'solar'].includes(model)) return metals;
  if (model === 'tank') return ['steel', 'stainless']; // holds tonnes overhead
  return [...metals, 'brass', 'copper', ...woods];
}
// The nearest thickness it comes in that is no thinner.
export const thickOf = (id: Stuff, t: number) => stuff[id].sheet.find((one) => one >= t - 0.01) ?? stuff[id].sheet[stuff[id].sheet.length - 1];

// Things worth knowing once materials are mixed or swapped.
export function mixing(used: Material[]): string[] {
  const has = (id: Material) => used.includes(id);
  return [
    ...(has('aluminium') && (has('steel') || has('stainless')) ? ['Aluminium cannot be welded to steel. Those joints need bolts.'] : []),
    ...(used.some(isTimber) && used.some(isMetal) ? ['Timber meets metal with bolts or screws, not welds.'] : []),
    ...stones.filter(has).map((id) => `${stuff[id].name} needs support close underneath. We check it before cutting.`),
    ...(has('glass') ? ['Glass is only drawn here. Ask us which kind is safe where it goes.'] : []),
  ];
}
