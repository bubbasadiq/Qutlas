// Instant pricing for steel cut to size. Pure functions, no network: the same code runs in the browser and in tests.
import { steelRates, type SteelRates } from './steel-rates.ts';

export const ratesUpdated = new Date(`${steelRates.updated}T00:00:00Z`);

export type SectionKind = 'angle' | 'flat' | 'tube' | 'pipe';
export type StockKind = 'sheet' | SectionKind;

export type Section = { id: string; kind: SectionKind; label: string; kgPerM: number };
export type SheetGauge = { thickness: number; label: string; kgPerM2: number; rateKey: 'sheet' | 'plate' };

const DENSITY = 7.85; // kg per dm³ of mild steel; mm² of section x DENSITY / 1000 = kg per metre

const round3 = (value: number) => Math.round(value * 1000) / 1000;

function angle(a: number, t: number): Section {
  return { id: `angle-${a}x${a}x${t}`, kind: 'angle', label: `${a} x ${a} x ${t}mm`, kgPerM: round3(((2 * a - t) * t * DENSITY) / 1000) };
}
function flat(w: number, t: number): Section {
  return { id: `flat-${w}x${t}`, kind: 'flat', label: `${w} x ${t}mm`, kgPerM: round3((w * t * DENSITY) / 1000) };
}
function tube(a: number, b: number, t: number, name?: string): Section {
  return { id: `tube-${a}x${b}x${t}`, kind: 'tube', label: `${a} x ${b} x ${t}mm${name ? ` (${name})` : ''}`, kgPerM: round3(((2 * (a + b) - 4 * t) * t * DENSITY) / 1000) };
}
function pipe(d: number, t: number, name: string): Section {
  return { id: `pipe-${d}x${t}`, kind: 'pipe', label: `${name}, ${d}mm outside x ${t}mm wall`, kgPerM: round3((Math.PI * (d - t) * t * DENSITY) / 1000) };
}

export const sheetGauges: SheetGauge[] = [1, 1.2, 1.5, 2, 3, 4, 5, 6, 8, 10, 12].map((thickness) => ({
  thickness,
  label: `${thickness}mm ${thickness <= 3 ? 'sheet' : 'plate'}`,
  kgPerM2: round3(thickness * DENSITY),
  rateKey: thickness <= 3 ? 'sheet' : 'plate',
}));

export const sections: Section[] = [
  angle(25, 3), angle(30, 3), angle(40, 4), angle(50, 5), angle(50, 6), angle(65, 6), angle(75, 6),
  flat(25, 3), flat(25, 5), flat(40, 5), flat(50, 5), flat(50, 6), flat(75, 8), flat(100, 10),
  tube(20, 20, 1.5), tube(25, 25, 1.5, '1 inch'), tube(40, 40, 2), tube(50, 50, 2, '2 inch'), tube(60, 60, 2), tube(75, 75, 3, '3 inch'), tube(100, 100, 3, '4 inch'),
  tube(40, 20, 1.5), tube(50, 25, 1.5, '2 x 1 inch'), tube(60, 40, 2), tube(80, 40, 2), tube(100, 50, 2, '4 x 2 inch'), tube(100, 50, 3, '4 x 2 inch'),
  pipe(21.3, 2, '1/2 inch'), pipe(26.9, 2, '3/4 inch'), pipe(33.7, 2, '1 inch'), pipe(42.4, 2, '1 1/4 inch'), pipe(48.3, 2.5, '1 1/2 inch'), pipe(60.3, 2.5, '2 inch'), pipe(76.1, 3, '2 1/2 inch'), pipe(88.9, 3, '3 inch'),
];

export const kindNames: Record<StockKind, string> = {
  sheet: 'Sheet and plate',
  angle: 'Angle',
  flat: 'Flat bar',
  tube: 'Square and rectangular tube',
  pipe: 'Round pipe',
};

export type SheetLine = {
  type: 'sheet';
  thickness: number;
  shape: 'rectangle' | 'disc';
  width: number; // mm; the diameter for a disc
  length: number; // mm; ignored for a disc
  holes: number; // holes or cut-outs per part
  holeDiameter: number; // mm
  bends: number; // bends per part
  quantity: number;
};

export type LengthLine = {
  type: 'length';
  sectionId: string;
  length: number; // mm per piece
  ends: 'square' | 'mitre-one' | 'mitre-both';
  holes: number; // drilled holes per piece
  quantity: number;
};

// Putting the parts of one drawing together: everything in it, all units counted.
export type JoiningLine = { type: 'joining'; weld: number; rivets: number; holes: number; wood: number; quantity: 1 }; // weld: mm. holes: drilled for bolts. wood: joints cut in wood

export type CutLine = SheetLine | LengthLine | JoiningLine;

export type LineQuote = {
  title: string;
  detail: string;
  weightKg: number; // weight of the finished parts
  materialCost: number; // this line's share of the steel bought
  processCost: number; // machine work charged by the machine owner, and our drilling
  price: number; // material and work, with contingency, margin and VAT
  unitPrice: number; // what the customer pays for one part, with its share of buying, bookings and the payment fee
  charged: number; // unitPrice x quantity, always exactly
  minutes: number;
};

export type OrderOptions = { primer: boolean; delivery: 'collect' | 'abuja'; shared?: boolean }; // shared: cut with other orders on the weekly cut day

export type MachineId = 'cutter' | 'saw' | 'brake';

export type OrderQuote = {
  lines: LineQuote[];
  buying: string[]; // what we buy from the market for this order
  machines: MachineId[];
  weightKg: number; // everything delivered, offcuts included
  steel: number; // the lines, including VAT
  setup: number; // market trip, handling and machine bookings, including VAT
  setupCost: number; // the same, at cost
  primer: number;
  joining: number; // welding, rivets, bolt holes and wood joints, including VAT
  goods: number; // steel + setup + primer + joining
  delivery: number | null; // null: too heavy for the standard rates
  fee: number;
  total: number;
  vatIncluded: number;
  workDays: number;
  readyDate: Date;
  arrivalDate: Date;
  canShare: boolean; // small enough for the shared cut day
  cutDay: Date | null; // the shared cut day this order is on
  dayShare: number; // the part of the trip and bookings this order pays
  belowMinimum: boolean;
  errors: string[];
};

const findRate = <T extends { rate: number }>(table: (T & Record<string, number>)[], key: string, value: number) =>
  table.find((row) => value <= row[key])?.rate ?? table[table.length - 1].rate;

export function lineErrors(line: CutLine, rates: SteelRates = steelRates): string[] {
  const errors: string[] = [];
  if (line.type === 'joining') {
    const counts = [line.weld, line.rivets, line.holes, line.wood];
    if (counts.some((n) => !Number.isInteger(n) || n < 0) || !counts.some((n) => n > 0) || line.quantity !== 1) errors.push('That joining does not add up.');
    if (line.weld > 1e6 || Math.max(line.rivets, line.holes, line.wood) > 5000) errors.push('That is a lot of joining. Send it to us for a price.');
    return errors;
  }
  if (!Number.isInteger(line.quantity) || line.quantity < 1) errors.push('Enter a quantity of 1 or more.');
  if (line.quantity > 500) errors.push('For more than 500 pieces, send the order on WhatsApp for a bulk price.');
  if (line.type === 'sheet') {
    const { width: W, length: L } = rates.stock.sheet;
    const gauge = sheetGauges.find((item) => item.thickness === line.thickness);
    if (!gauge) errors.push('Choose a thickness.');
    if (line.shape === 'disc') {
      if (!(line.width >= 20)) errors.push('Discs start at 20mm across.');
      if (line.width > W) errors.push(`Discs can be up to ${W}mm across.`);
    } else {
      if (!(line.width >= 20 && line.length >= 20)) errors.push('Parts start at 20 x 20mm.');
      const short = Math.min(line.width, line.length);
      const long = Math.max(line.width, line.length);
      if (short > W || long > L) errors.push(`The largest part is a full sheet, ${W} x ${L}mm.`);
    }
    if (line.holes < 0 || line.holes > 200 || !Number.isInteger(line.holes)) errors.push('Holes must be a whole number up to 200.');
    if (line.holes > 0 && !(line.holeDiameter >= Math.max(5, line.thickness))) errors.push(`Holes need to be at least ${Math.max(5, line.thickness)}mm across in this thickness.`);
    if (!Number.isInteger(line.bends) || line.bends < 0) errors.push('Bends must be a whole number.');
    if (line.bends > 0) {
      if (line.shape === 'disc') errors.push('Discs cannot be bent here.');
      if (line.thickness > rates.maxBendThickness) errors.push(`Bending goes up to ${rates.maxBendThickness}mm thick.`);
      if (Math.min(line.width, line.length) > rates.maxBendLength) errors.push(`Bent edges can be up to ${rates.maxBendLength}mm long.`);
      if (line.bends > 8 || !Number.isInteger(line.bends)) errors.push('Up to 8 bends per part.');
    }
  } else {
    const section = sections.find((item) => item.id === line.sectionId);
    if (!section) errors.push('Choose a size.');
    if (!(line.length >= 20)) errors.push('Pieces start at 20mm long.');
    if (line.length > rates.stock.barLength) errors.push(`Pieces can be up to ${rates.stock.barLength / 1000}m long.`);
    if (line.holes < 0 || line.holes > 50 || !Number.isInteger(line.holes)) errors.push('Holes must be a whole number up to 50.');
  }
  return errors;
}

// First fit decreasing: pack pieces onto stock lengths the way the saw operator would.
export function packBars(pieces: number[], barLength: number, kerf: number) {
  const remaining: number[] = [];
  let cuts = 0;
  for (const piece of [...pieces].sort((a, b) => b - a)) {
    const fullLength = piece >= barLength;
    let index = remaining.findIndex((space) => space >= piece);
    if (index === -1) {
      remaining.push(barLength);
      index = remaining.length - 1;
    }
    remaining[index] -= piece;
    if (!fullLength && remaining[index] > 0) {
      remaining[index] = Math.max(0, remaining[index] - kerf);
      cuts += 1;
    }
  }
  return { bars: remaining.length, offcuts: remaining, cuts };
}

type Piece = { a: number; b: number; count: number };

// How many a x b parts really fit in a w x h piece of sheet: straight rows, or rows one way and the rest turned.
export function partsThatFit(a: number, b: number, w: number, h: number) {
  const along = (space: number, size: number) => Math.max(0, Math.floor(space / size + 1e-9));
  const grid = (x: number, y: number, W: number, H: number) => along(W, x) * along(H, y);
  let best = 0;
  for (const [x, y] of [[a, b], [b, a]]) {
    for (let rows = 0; rows <= along(h, y); rows += 1) best = Math.max(best, rows * along(w, x) + grid(y, x, w, h - rows * y));
    for (let columns = 0; columns <= along(w, x); columns += 1) best = Math.max(best, columns * along(h, y) + grid(y, x, w - columns * x, h));
  }
  return best;
}

// Quarter sheets needed for one size of part, laid out the way the cutter would.
function unitsForOne({ a, b, count }: Piece, W: number, step: number, perSheet: number, spare: number) {
  const fits = Array.from({ length: perSheet }, (_, index) => partsThatFit(a, b, W + spare, step * (index + 1) + spare));
  const whole = fits[perSheet - 1];
  if (!whole) return Infinity;
  const left = count % whole;
  return Math.floor(count / whole) * perSheet + (left ? fits.findIndex((fit) => fit >= left) + 1 : 0);
}

// Quarter sheets needed for a mix of sizes: rows across the sheet, tallest first, later parts filling the ends of earlier rows.
function unitsForMix(pieces: Piece[], W: number, step: number, perSheet: number, spare: number, wideRows: boolean) {
  const L = step * perSheet + spare;
  const parts = pieces.flatMap(({ a, b, count }) => {
    const long = Math.max(a, b);
    const short = Math.min(a, b);
    const lieAcross = long <= W + spare && wideRows;
    return Array.from({ length: count }, () => (lieAcross ? { across: long, deep: short } : { across: short, deep: long }));
  }).sort((one, two) => two.deep - one.deep || two.across - one.across);
  const rows: { deep: number; free: number }[] = [];
  const sheets: { used: number }[] = [];
  for (const part of parts) {
    const row = rows.find((item) => item.deep >= part.deep && item.free >= part.across);
    if (row) {
      row.free -= part.across;
      continue;
    }
    let sheet = sheets.find((item) => item.used + part.deep <= L);
    if (!sheet) sheets.push((sheet = { used: 0 }));
    sheet.used += part.deep;
    rows.push({ deep: part.deep, free: W + spare - part.across });
  }
  return sheets.reduce((sum, sheet) => sum + Math.ceil((sheet.used - spare) / step - 1e-9), 0);
}

export function quarterSheets(pieces: Piece[], rates: SteelRates = steelRates) {
  const { sheet, sheetBuyStep, kerf, cutTolerance } = rates.stock;
  // Each part takes its size plus the cut beside it, less what it may finish under. The last part in a row needs no cut after it.
  const spare = kerf;
  const parts = pieces.map(({ a, b, count }) => ({ a: a + kerf - cutTolerance, b: b + kerf - cutTolerance, count }));
  const step = sheet.length / sheetBuyStep;
  const apart = parts.reduce((sum, part) => sum + unitsForOne(part, sheet.width, step, sheetBuyStep, spare), 0);
  if (pieces.length < 2) return apart;
  return Math.min(apart, ...[true, false].map((wideRows) => unitsForMix(parts, sheet.width, step, sheetBuyStep, spare, wideRows)));
}

const ceilTo = (value: number, step: number) => Math.ceil(value / step) * step;

const uplift = (rates: SteelRates) => (1 + rates.contingency) * (1 + rates.margin) * (1 + rates.vat);

type Work = { process: number; minutes: number; machines: MachineId[] };

function sheetWork(line: SheetLine, rates: SteelRates): Work & { fullSheet: boolean; needM2: number; rawM2: number } {
  const disc = line.shape === 'disc';
  const rawM2 = disc ? Math.PI * (line.width / 2000) ** 2 : (line.width * line.length) / 1e6;
  const boxM2 = disc ? (line.width / 1000) ** 2 : rawM2;
  const { width: W, length: L } = rates.stock.sheet;
  const fullSheet = !disc && Math.min(line.width, line.length) === W && Math.max(line.width, line.length) === L;
  const needM2 = (fullSheet ? rawM2 : boxM2 * (1 + rates.stock.nestAllowance)) * line.quantity;
  const outline = fullSheet ? 0 : disc ? Math.PI * line.width : 2 * (line.width + line.length);
  const cutMetres = ((outline + line.holes * Math.PI * line.holeDiameter) / 1000) * line.quantity;
  const pierces = ((fullSheet ? 0 : 1) + line.holes) * line.quantity;
  const bends = line.bends * line.quantity;
  const cutRate = findRate(rates.cutPerMetre, 'upTo', line.thickness);
  const bendRate = bends ? findRate(rates.bendPerBend, 'upTo', line.thickness) : 0;
  const m = rates.minutes;
  const machines: MachineId[] = [];
  if (cutMetres > 0) machines.push('cutter');
  if (bends > 0) machines.push('brake');
  return {
    process: cutMetres * cutRate + pierces * rates.piercePerHole + bends * bendRate,
    minutes: cutMetres * m.perCutMetre + pierces * m.perPierce + bends * m.perBend,
    machines,
    fullSheet,
    needM2,
    rawM2: rawM2 * line.quantity,
  };
}

function lengthWork(line: LengthLine, section: Section, rates: SteelRates): Work {
  const cuts = line.length < rates.stock.barLength ? line.quantity : 0;
  const mitres = (line.ends === 'mitre-both' ? 2 : line.ends === 'mitre-one' ? 1 : 0) * line.quantity;
  const holes = line.holes * line.quantity;
  const sawRate = findRate(rates.sawCut, 'upToKgPerM', section.kgPerM);
  const m = rates.minutes;
  return {
    process: cuts * sawRate + mitres * sawRate * (1 + rates.mitreExtra) + holes * rates.drillPerHole,
    minutes: (cuts + mitres) * m.perSawCut + holes * m.perHole,
    machines: cuts + mitres > 0 ? ['saw'] : [],
  };
}

const endNames = { square: 'square ends', 'mitre-one': 'one end mitred at 45°', 'mitre-both': 'both ends mitred at 45°' };

function describe(line: CutLine) {
  if (line.type === 'joining') return { title: 'Joining, as drawn', detail: [line.weld ? `${Math.max(0.1, Math.round(line.weld / 100) / 10)}m of weld` : '', line.rivets ? plural(line.rivets, 'rivet') : '', line.holes ? `${plural(line.holes, 'bolt hole')}` : '', line.wood ? plural(line.wood, 'wood joint') : ''].filter(Boolean).join(', ') };
  if (line.type === 'sheet') {
    const gauge = sheetGauges.find((item) => item.thickness === line.thickness)!;
    const size = line.shape === 'disc' ? `${line.width}mm disc` : `${line.width} x ${line.length}mm`;
    const extras = [line.holes ? `${line.holes} hole${line.holes > 1 ? 's' : ''} of ${line.holeDiameter}mm` : '', line.bends ? `${line.bends} bend${line.bends > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ');
    return { title: `${gauge.label}, ${size}`, detail: `${line.quantity} piece${line.quantity > 1 ? 's' : ''}${extras ? `, ${extras} each` : ''}` };
  }
  const section = sections.find((item) => item.id === line.sectionId)!;
  const kind = section.kind === 'tube' ? 'Tube' : kindNames[section.kind];
  return { title: `${kind} ${section.label}`, detail: `${line.quantity} x ${line.length}mm, ${endNames[line.ends]}${line.holes ? `, ${line.holes} hole${line.holes > 1 ? 's' : ''} each` : ''}` };
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

// What joining comes to before VAT.
export const joiningPrice = ({ weld, rivets, holes, wood }: Pick<JoiningLine, 'weld' | 'rivets' | 'holes' | 'wood'>, { joining: rate }: SteelRates = steelRates) => (weld / 1000) * rate.weldPerMetre + rivets * rate.perRivet + holes * rate.perBoltHole + wood * rate.perWoodJoint;
export const joiningCharge = (line: Pick<JoiningLine, 'weld' | 'rivets' | 'holes' | 'wood'>, rates: SteelRates = steelRates) => ceilTo(Math.round(joiningPrice(line, rates) * (1 + rates.vat) * 100) / 100, 5);

// Public holidays on the same date every year (month-day). Eid, Easter and one-off holidays are not included.
const fixedHolidays = new Set(['01-01', '05-01', '06-12', '10-01', '12-25', '12-26']);

export function isWorkingDay(date: Date) {
  const day = date.getUTCDay();
  return day !== 0 && day !== 6 && !fixedHolidays.has(date.toISOString().slice(5, 10));
}

// Dates are handled in Lagos time (UTC+1, no daylight saving) and returned as midnight UTC of that Lagos day.
export function addWorkingDays(start: Date, days: number) {
  const date = new Date(start);
  let added = 0;
  while (added < days) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (isWorkingDay(date)) added += 1;
  }
  return date;
}

export function lagosDay(now: Date, cutoffHour: number) {
  const lagos = new Date(now.getTime() + 60 * 60 * 1000);
  const day = new Date(Date.UTC(lagos.getUTCFullYear(), lagos.getUTCMonth(), lagos.getUTCDate()));
  const late = lagos.getUTCHours() >= cutoffHour;
  // The first working day the job can start: today if it is a working day before the cutoff.
  if (isWorkingDay(day) && !late) return day;
  return addWorkingDays(day, 1);
}

// The shared cut day on or after a date: the set weekday, or the next working day when that is a public holiday.
export function nextCutDay(from: Date, weekday: number) {
  const date = new Date(from);
  while (date.getUTCDay() !== weekday) date.setUTCDate(date.getUTCDate() + 1);
  return isWorkingDay(date) ? date : addWorkingDays(date, 1);
}

export function paystackFee(amount: number, rates: SteelRates = steelRates) {
  const { percent, flat, flatWaivedUnder, cap } = rates.paystack;
  return Math.min(amount * percent + (amount >= flatWaivedUnder ? flat : 0), cap);
}

export function quoteOrder(lines: CutLine[], options: OrderOptions, now = new Date(), rates: SteelRates = steelRates): OrderQuote {
  const errors = lines.flatMap((line) => lineErrors(line, rates));
  if (lines.length && lines.every((line) => line.type === 'joining')) errors.push('Joining goes with the steel it joins.');
  const valid = errors.length ? [] : lines;
  const up = uplift(rates);
  const machines = new Set<MachineId>();
  const buying: string[] = [];
  const material = valid.map(() => 0);
  const process = valid.map(() => 0);
  const minutes = valid.map(() => 0);
  const weights = valid.map(() => 0);
  let boughtKg = 0;

  // Sheet: group by thickness, buy in quarter sheets, share the cost by the area each line needs.
  const { width: W, length: L } = rates.stock.sheet;
  const quarterM2 = (W * L) / 1e6 / rates.stock.sheetBuyStep;
  for (const gauge of sheetGauges) {
    const members = valid.map((line, index) => ({ line, index })).filter((item): item is { line: SheetLine; index: number } => item.line.type === 'sheet' && item.line.thickness === gauge.thickness);
    if (!members.length) continue;
    let need = 0;
    const works = members.map(({ line, index }) => {
      const work = sheetWork(line, rates);
      need += work.needM2;
      process[index] = work.process;
      minutes[index] = work.minutes;
      weights[index] = work.rawM2 * gauge.kgPerM2;
      work.machines.forEach((machine) => machines.add(machine));
      return { index, work };
    });
    // Never less than the parts need once they are laid out on real sheets.
    const laidOut = quarterSheets(members.map(({ line }) => ({ a: line.width, b: line.shape === 'disc' ? line.width : line.length, count: line.quantity })), rates);
    const units = Math.max(laidOut, Math.ceil(need / quarterM2 - 1e-9));
    const kg = units * quarterM2 * gauge.kgPerM2;
    boughtKg += kg;
    const cost = kg * rates.materialPerKg[gauge.rateKey];
    works.forEach(({ index, work }) => { material[index] = (cost * work.needM2) / need; });
    const full = Math.floor(units / rates.stock.sheetBuyStep);
    const rest = units % rates.stock.sheetBuyStep;
    buying.push(`${gauge.label}: ${[full ? plural(full, 'full sheet') : '', rest ? plural(rest, 'quarter sheet') : ''].filter(Boolean).join(' and ')}`);
  }

  // Lengths: group by section, pack every piece onto whole 6m lengths, share the cost by length used.
  for (const section of sections) {
    const members = valid.map((line, index) => ({ line, index })).filter((item): item is { line: LengthLine; index: number } => item.line.type === 'length' && item.line.sectionId === section.id);
    if (!members.length) continue;
    const pieces = members.flatMap(({ line }) => Array(line.quantity).fill(line.length) as number[]);
    const packed = packBars(pieces, rates.stock.barLength, rates.stock.kerf);
    const kg = ((packed.bars * rates.stock.barLength) / 1000) * section.kgPerM;
    boughtKg += kg;
    const cost = kg * rates.materialPerKg[section.kind];
    const used = members.reduce((sum, { line }) => sum + line.length * line.quantity, 0);
    for (const { line, index } of members) {
      const work = lengthWork(line, section, rates);
      material[index] = (cost * line.length * line.quantity) / used;
      process[index] = work.process;
      minutes[index] = work.minutes;
      weights[index] = ((line.length * line.quantity) / 1000) * section.kgPerM;
      work.machines.forEach((machine) => machines.add(machine));
    }
    buying.push(`${kindNames[section.kind] === 'Square and rectangular tube' ? 'Tube' : kindNames[section.kind]} ${section.label}: ${plural(packed.bars, `length`)} of ${rates.stock.barLength / 1000}m`);
  }

  let joinMinutes = 0;
  valid.forEach((line, index) => { if (line.type !== 'joining') return; const m = rates.joiningMinutes; process[index] = joiningPrice(line, rates); joinMinutes += (line.weld / 1000) * m.perWeldMetre + line.rivets * m.perRivet + line.holes * m.perBoltHole + line.wood * m.perWoodJoint; });

  const quotes: LineQuote[] = valid.map((line, index) => ({
    ...describe(line),
    weightKg: weights[index],
    materialCost: material[index],
    processCost: process[index],
    price: line.type === 'joining' ? joiningCharge(line, rates) : ceilTo((material[index] + process[index]) * up, 10),
    unitPrice: 0,
    charged: 0,
    minutes: minutes[index],
  }));

  const machineList = (['cutter', 'saw', 'brake'] as MachineId[]).filter((machine) => machines.has(machine));
  const totalMinutes = minutes.reduce((sum, value) => sum + value, 0);
  const dayShare = Math.max(rates.sharedDay.share, totalMinutes / rates.sharedDay.fullMinutes);
  const canShare = machineList.length > 0 && dayShare < 1;
  const shared = Boolean(options.shared) && canShare;
  const trip = rates.sourcing.trip * (shared ? dayShare : 1);
  const bookings = machineList.reduce((sum, id) => {
    const { booking, transport } = rates.machines[id];
    return sum + (shared ? (booking + transport) * dayShare : booking * rates.bookingShare + transport);
  }, 0);
  const setupCost = valid.length ? trip + boughtKg * rates.sourcing.handlingPerKg + bookings : 0;
  const setup = valid.length ? ceilTo(setupCost * up, 10) : 0;
  const isSteel = (index: number) => valid[index].type !== 'joining';
  const steel = quotes.reduce((sum, line, index) => sum + (isSteel(index) ? line.price : 0), 0);
  const joining = quotes.reduce((sum, line, index) => sum + (isSteel(index) ? 0 : line.price), 0);
  const partsKg = weights.reduce((sum, kg) => sum + kg, 0);
  const primer = options.primer && valid.length ? ceilTo(partsKg * rates.primerPerKg * up, 10) : 0;
  const goods = steel + setup + primer + joining;

  let delivery: number | null = 0;
  if (options.delivery === 'abuja' && valid.length) delivery = rates.abujaDelivery.find((band) => boughtKg <= band.upToKg)?.fee ?? null;

  const beforeFee = goods + (delivery ?? 0);
  // Gross up so the fee Paystack takes is covered by the customer's payment.
  const grossed = beforeFee ? (beforeFee + (beforeFee >= rates.paystack.flatWaivedUnder ? rates.paystack.flat : 0)) / (1 - rates.paystack.percent) : 0;
  const fee = beforeFee ? Math.min(grossed - beforeFee, rates.paystack.cap) : 0;
  const rounded = beforeFee ? ceilTo(beforeFee + fee, 100) : 0;

  // Customers see one price per part, so buying, bookings and the fee are shared across the parts by value.
  // Each part is priced to the nearest ₦5 up, and the order is those prices multiplied out and added up. Nothing is rounded after that.
  const partsTotal = rounded - primer - joining - (delivery ?? 0);
  quotes.forEach((quote, index) => {
    if (!isSteel(index)) { quote.unitPrice = quote.price; quote.charged = quote.price; return; } // at its own rate, with no share of the rest
    const share = steel ? (partsTotal * quote.price) / steel : 0;
    quote.unitPrice = ceilTo(Math.round((share / valid[index].quantity) * 100) / 100, 5);
    quote.charged = quote.unitPrice * valid[index].quantity;
  });
  const total = quotes.reduce((sum, quote) => sum + quote.charged, 0) + primer + (delivery ?? 0);

  // Lead time: a day to buy the steel, a day for each machine shop, extra days for long jobs, and a buffer.
  const d = rates.days;
  const machineDays = Math.max(machineList.length * d.perMachine, Math.ceil(totalMinutes / rates.minutes.perDay));
  const joinDays = joinMinutes ? Math.ceil(joinMinutes / rates.minutes.perDay) : 0;
  const workDays = d.sourcing + machineDays + joinDays + d.buffer + (options.primer ? d.primer : 0);
  const start = lagosDay(now, rates.orderCutoffHour);
  const cutDay = shared ? nextCutDay(addWorkingDays(start, d.sourcing), rates.sharedDay.weekday) : null;
  // On a shared day the first machine runs that day, any others in the days after it.
  const readyDate = cutDay ? addWorkingDays(cutDay, machineList.length - 1 + joinDays + d.buffer + (options.primer ? d.primer : 0)) : addWorkingDays(start, workDays);
  const arrivalDate = options.delivery === 'abuja' ? addWorkingDays(readyDate, d.delivery) : readyDate;

  return {
    lines: quotes,
    buying,
    machines: machineList,
    weightKg: boughtKg,
    steel,
    setup,
    setupCost,
    primer,
    joining,
    goods,
    delivery,
    fee: total - beforeFee,
    total,
    vatIncluded: Math.round((goods * rates.vat) / (1 + rates.vat)),
    workDays,
    readyDate,
    arrivalDate,
    canShare,
    cutDay,
    dayShare: shared ? dayShare : 1,
    belowMinimum: quotes.length > 0 && total < rates.minimumOrder,
    errors,
  };
}

export function formatNaira(amount: number) {
  return `₦${Math.round(amount).toLocaleString('en-NG')}`;
}

export function formatDay(date: Date) {
  return date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
}
