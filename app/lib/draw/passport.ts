// What is known about each material and who says so. Published figures are the source's own; what Qutlas works with is in stuff.ts and shop.ts.
// Nothing private goes here: what our own jobs teach us stays on the server.
import { families } from '../record.ts';
import { rulesOf } from './shop.ts';
import { stuff, type Stuff } from './stuff.ts';

export type Source = { name: string; href?: string };
export type Said = { say: string; low: number; high: number; from: Source; note?: string }; // low and high: the figure as numbers, to check ours against
export type Passport = { weight?: Said; stiff?: Said; strong?: Said };

const src = {
  ec3: { name: 'EN 1993-1-1', href: 'https://cdn.eurocodeapplied.com/design/en1993/steel-design-properties' },
  swiss: { name: 'Swiss Steel, 1.4301', href: 'https://www.swisssteel-group.com/content-media/documents/Data-Sheets/Stainless-Steel/Datenblatt_4301_UK.pdf' },
  thyssen: { name: 'thyssenkrupp, 304L', href: 'https://ucpcdn.thyssenkrupp.com/_binary/UCPthyssenkruppBAMXUK/c28305bf-bca8-4284-b29a-5e7430c3efd4/stainless-steel-1.4307-304l.pdf' },
  kipp: { name: 'Kipp, 1.4301', href: 'https://www.kippusa.com/us/en/Catalog-Service/Material-overview/stainless-steel/pid.1098.1145.1244.8092.8192/index.html' },
  righton: { name: 'Righton Blackburns, 5083', href: 'https://www.rightonblackburns.co.uk/datasheets/view/5083-h32-sheet-plate' },
  azo: { name: 'EN 485-2, by AZoM', href: 'https://www.azom.com/article.aspx?ArticleID=2804' },
  brass: { name: 'Aurubis, C26000', href: 'https://www.aurubis.com/en/dam/jcr:0ab1c76f-1d24-429a-a36f-547fdafc104f/PNA%20226_CuZn30_C26000-En.pdf' },
  copper: { name: 'Aurubis, C11000', href: 'https://aurubis.com/dam/jcr:ec116d17-1541-419a-a897-ad31b4fa6c93/c11000-cu-etp-us.pdf' },
  copperHard: { name: 'MakeItFrom, C11000 half hard', href: 'https://makeitfrom.com/material-properties/Half-Hard-H02-C11000-Copper' },
  toolbox: { name: 'Engineering ToolBox', href: 'https://www.engineeringtoolbox.com/timber-mechanical-properties-d_1789.html' },
  khaya: { name: 'AdvantageLumber', href: 'https://AdvantageLumber.com/species/african-mahogany/' },
  khayaKg: { name: 'Woodworking Network', href: 'https://www.woodworkingnetwork.com/wood/wood-explorer/african-mahogany' },
  cirad: { name: 'Cirad Tropix', href: 'https://ecochoice.co.uk/wp-content/uploads/2024/01/IROKO-2023.pdf' },
  iroko: { name: 'Buildings journal, 2021', href: 'https://mdpi.com/2075-5309/11/3/116' },
  oak: { name: 'AdvantageLumber', href: 'https://AdvantageLumber.com/species/white-oak/' },
  ebony: { name: 'AdvantageLumber', href: 'https://www.advantagelumber.com/species/gaboon-ebony/' },
  bamboo: { name: 'Sharma and others, 2015', href: 'https://www.repository.cam.ac.uk/bitstream/1810/247518/1/Sharma%20et%20al%202015%20Elsevier.pdf' },
  petgKg: { name: 'BCN3D, PETG', href: 'https://www.bcn3d.com/wp-content/uploads/2019/09/TDS_BCN3D_Filaments_PETG.pdf' },
  petg: { name: 'Polymaker, PETG', href: 'https://polymaker.com/wp-content/uploads/lana-downloads/PolyLite_PETG_TDS_EN_V5.4.pdf' },
  acrylic: { name: 'Angst+Pfister, cast', href: 'https://www.apsoparts.com/media/downloads/asset//std.lang.all/0_/en/PMMA-GS_00_006-00_EN.pdf' },
  glass: { name: 'Pilkington', href: 'https://www.pilkington.com/-/media/pilkington/site-content/usa/window-manufacturers/technical-bulletins/ats-129---properties-of-soda-lime-silica-float-glass.pdf' },
  c615: { name: 'ASTM C615', href: 'https://www.scribd.com/document/523994484/C-615-03-QZYXNQ' },
  c503: { name: 'ASTM C503', href: 'https://www.scribd.com/document/708676986/Astm-c503-Marble' },
  quartz: { name: 'Caesarstone', href: 'https://caesarstone.com/media/339567/caesarstone-technical-data-sheet-20mm-en-v0821.pdf' },
} satisfies Record<string, Source>;

const n = (value: number) => value.toLocaleString('en-GB');
const one = (value: number, from: Source, note?: string): Said => ({ say: n(value), low: value, high: value, from, note });
const span = (low: number, high: number, from: Source, note?: string): Said => ({ say: `${n(low)} to ${n(high)}`, low, high, from, note });
const least = (value: number, from: Source, note?: string): Said => ({ say: `${n(value)} or more`, low: value, high: Infinity, from, note });
const stretches = 'starts to stretch';
const breaks = 'breaks';

const mild: Passport = { weight: one(7850, src.ec3), stiff: one(210000, src.ec3), strong: one(235, src.ec3, stretches) };
const known: Partial<Record<Stuff, Passport>> = {
  steel: mild, chequer: mild,
  stainless: { weight: one(7900, src.swiss), stiff: one(193000, src.thyssen), strong: least(190, src.kipp, stretches) },
  aluminium: { weight: one(2650, src.righton), stiff: one(72000, src.righton), strong: least(125, src.azo, `${stretches}, soft`) },
  brass: { weight: one(8530, src.brass), stiff: one(110000, src.brass), strong: span(270, 350, src.brass, `${breaks}, soft`) },
  copper: { weight: one(8900, src.copper), stiff: one(117000, src.copper), strong: one(260, src.copperHard, stretches) },
  plywood: { weight: span(400, 600, src.toolbox), stiff: span(7000, 8600, src.toolbox), strong: span(34, 43, src.toolbox, breaks) },
  mdf: { weight: span(700, 900, src.toolbox), stiff: one(3600, src.toolbox), strong: one(36, src.toolbox, breaks) },
  wood: { weight: span(600, 800, src.toolbox), stiff: span(2800, 4100, src.toolbox), strong: span(15, 24, src.toolbox, breaks) },
  mahogany: { weight: span(513, 545, src.khayaKg), stiff: one(10070, src.khaya), strong: one(88, src.khaya, breaks) },
  iroko: { weight: one(640, src.cirad), stiff: one(9950, src.iroko), strong: one(105, src.iroko, breaks) },
  oak: { weight: one(755, src.oak), stiff: one(12150, src.oak), strong: one(102, src.oak, breaks) },
  walnut: { weight: one(550, src.toolbox), stiff: one(11600, src.toolbox), strong: one(101, src.toolbox, breaks) },
  ebony: { weight: one(955, src.ebony), stiff: one(16890, src.ebony), strong: one(158, src.ebony, breaks) },
  pine: { weight: span(350, 590, src.toolbox), stiff: span(8500, 13700, src.toolbox), strong: span(59, 100, src.toolbox, breaks) },
  bamboo: { weight: one(686, src.bamboo), stiff: span(11000, 13000, src.bamboo), strong: span(77, 83, src.bamboo, breaks) },
  printed: { weight: one(1270, src.petgKg), stiff: one(1900, src.petg, 'across its layers'), strong: one(43, src.petg, `${breaks}, across its layers`) },
  acrylic: { weight: one(1190, src.acrylic), stiff: one(3300, src.acrylic), strong: least(80, src.acrylic, breaks) },
  glass: { weight: one(2500, src.glass), stiff: one(72000, src.glass) },
  granite: { weight: least(2560, src.c615), strong: least(8.27, src.c615, breaks) },
  marble: { strong: least(6.9, src.c503, breaks) },
  quartz: { weight: least(2100, src.quartz), strong: least(35, src.quartz, breaks) },
};

export const passportIds = Object.keys(stuff) as Stuff[];
export const passportOf = (id: Stuff): Passport => known[id] ?? {};
export const passportLink = (id: Stuff) => `/materials/passports/${id}`;

export type Row = { name: string; unit: string; said?: Said; ours: string };
export function figuresOf(id: Stuff): Row[] {
  const { weight, stiff, strong } = passportOf(id);
  const { E, allow } = rulesOf(id);
  return [
    { name: 'Weight', unit: 'kg per m³', said: weight, ours: n(stuff[id].kgPerM3) },
    { name: 'Stiffness', unit: 'N/mm²', said: stiff, ours: n(E) },
    { name: 'Strength', unit: 'N/mm²', said: strong, ours: n(allow) },
  ];
}
// What cutting, drilling and folding ask for at one thickness, in mm.
export function shapingOf(id: Stuff, t: number): [string, string][] {
  const { hole, edge, neck, bend, inside } = rulesOf(id);
  const mm = (value: number) => `${n(Math.round(value * 10) / 10)}mm`;
  return [['Smallest hole', mm(hole(t))], ['Hole to edge', mm(edge(t))], ['Thinnest strip', mm(neck(t))], ...(stuff[id].bends ? [['Inside of a bend', `${mm(bend(t))} round`] as [string, string]] : []), ...(inside ? [['Inside corner', `${mm(inside)} round`] as [string, string]] : [])];
}
export const numberOf = (id: Stuff) => families[id];
