// Instant pricing for steel cut to size. Pure functions, no network: the same code runs in the browser and in tests.
import { steelRates, type SteelRates } from './steel-rates.ts';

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

export type CutLine = SheetLine | LengthLine;

export type LineQuote = {
  title: string;
  detail: string;
  weightKg: number;
  materialCost: number;
  processCost: number;
  price: number; // including margin and VAT
  minutes: number;
  stockNote: string;
};

export type OrderOptions = { primer: boolean; delivery: 'collect' | 'abuja' };

export type OrderQuote = {
  lines: LineQuote[];
  weightKg: number;
  goods: number; // lines plus primer, including VAT
  primer: number;
  delivery: number | null; // null: too heavy for the standard rates
  fee: number;
  total: number;
  vatIncluded: number;
  readyDate: Date;
  arrivalDate: Date;
  belowMinimum: boolean;
  errors: string[];
};

const findRate = <T extends { rate: number }>(table: (T & Record<string, number>)[], key: string, value: number) =>
  table.find((row) => value <= row[key])?.rate ?? table[table.length - 1].rate;

export function lineErrors(line: CutLine, rates: SteelRates = steelRates): string[] {
  const errors: string[] = [];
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

const ceilTo = (value: number, step: number) => Math.ceil(value / step) * step;

function sell(cost: number, rates: SteelRates) {
  return cost * (1 + rates.margin) * (1 + rates.vat);
}

export function quoteSheetLine(line: SheetLine, rates: SteelRates = steelRates): LineQuote {
  const gauge = sheetGauges.find((item) => item.thickness === line.thickness)!;
  const disc = line.shape === 'disc';
  const areaM2 = disc ? Math.PI * (line.width / 2000) ** 2 : (line.width * line.length) / 1e6;
  const boxM2 = disc ? (line.width / 1000) ** 2 : areaM2;
  const fullSheet = !disc && Math.min(line.width, line.length) === rates.stock.sheet.width && Math.max(line.width, line.length) === rates.stock.sheet.length;
  const chargedM2 = fullSheet ? areaM2 : boxM2 * (1 + rates.stock.nestAllowance);
  const weightKg = areaM2 * gauge.kgPerM2 * line.quantity;
  const materialCost = chargedM2 * gauge.kgPerM2 * rates.materialPerKg[gauge.rateKey] * line.quantity;

  const outline = fullSheet ? 0 : disc ? Math.PI * line.width : 2 * (line.width + line.length);
  const holeCut = line.holes * Math.PI * line.holeDiameter;
  const cutMetres = ((outline + holeCut) / 1000) * line.quantity;
  const pierces = ((fullSheet ? 0 : 1) + line.holes) * line.quantity;
  const bends = line.bends * line.quantity;
  const cutRate = findRate(rates.cutPerMetre, 'upTo', line.thickness);
  const bendRate = bends ? findRate(rates.bendPerBend, 'upTo', line.thickness) : 0;
  const processCost = cutMetres * cutRate + pierces * rates.piercePerHole + bends * bendRate + rates.setupPerLine;

  const m = rates.minutes;
  const minutes = cutMetres * m.perCutMetre + pierces * m.perPierce + bends * m.perBend + m.perLine;
  const sheetArea = (rates.stock.sheet.width * rates.stock.sheet.length) / 1e6;
  const sheets = Math.max(1, Math.ceil((chargedM2 * line.quantity) / sheetArea - 1e-9));

  const size = disc ? `${line.width}mm disc` : `${line.width} x ${line.length}mm`;
  const extras = [line.holes ? `${line.holes} hole${line.holes > 1 ? 's' : ''} of ${line.holeDiameter}mm` : '', line.bends ? `${line.bends} bend${line.bends > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ');
  return {
    title: `${gauge.label}, ${size}`,
    detail: `${line.quantity} piece${line.quantity > 1 ? 's' : ''}${extras ? `, ${extras} each` : ''}`,
    weightKg,
    materialCost,
    processCost,
    price: ceilTo(sell(materialCost + processCost, rates), 10),
    minutes,
    stockNote: fullSheet ? `${line.quantity} full sheet${line.quantity > 1 ? 's' : ''}, no cutting` : `Nested on ${sheets} sheet${sheets > 1 ? 's' : ''}`,
  };
}

export function quoteLengthLine(line: LengthLine, rates: SteelRates = steelRates): LineQuote {
  const section = sections.find((item) => item.id === line.sectionId)!;
  const { barLength, kerf, keepOffcutFrom } = rates.stock;
  const packed = packBars(Array(line.quantity).fill(line.length), barLength, kerf);
  const scrapMm = packed.offcuts.filter((offcut) => offcut < keepOffcutFrom).reduce((sum, offcut) => sum + offcut, 0);
  const usedMm = line.length * line.quantity + packed.cuts * kerf;
  const weightKg = ((line.length * line.quantity) / 1000) * section.kgPerM;
  const materialCost = ((usedMm + scrapMm) / 1000) * section.kgPerM * rates.materialPerKg[section.kind];

  const sawRate = findRate(rates.sawCut, 'upToKgPerM', section.kgPerM);
  const mitres = line.ends === 'mitre-both' ? 2 : line.ends === 'mitre-one' ? 1 : 0;
  const mitreCuts = mitres * line.quantity;
  const holes = line.holes * line.quantity;
  const processCost = packed.cuts * sawRate + mitreCuts * sawRate * (1 + rates.mitreExtra) + holes * rates.drillPerHole + rates.setupPerLine;

  const m = rates.minutes;
  const minutes = (packed.cuts + mitreCuts) * m.perSawCut + holes * m.perHole + m.perLine;
  const endNames = { square: 'square ends', 'mitre-one': 'one end mitred at 45°', 'mitre-both': 'both ends mitred at 45°' };
  const kept = packed.offcuts.filter((offcut) => offcut >= keepOffcutFrom).length;
  return {
    title: `${kindNames[section.kind] === 'Square and rectangular tube' ? 'Tube' : kindNames[section.kind]} ${section.label}`,
    detail: `${line.quantity} x ${line.length}mm, ${endNames[line.ends]}${line.holes ? `, ${line.holes} hole${line.holes > 1 ? 's' : ''} each` : ''}`,
    weightKg,
    materialCost,
    processCost,
    price: ceilTo(sell(materialCost + processCost, rates), 10),
    minutes,
    stockNote: `Cut from ${packed.bars} length${packed.bars > 1 ? 's' : ''} of ${barLength / 1000}m${scrapMm ? `, ${Math.round(scrapMm)}mm scrap charged` : ''}${kept ? `, offcuts over ${keepOffcutFrom}mm kept by us` : ''}`,
  };
}

export function quoteLine(line: CutLine, rates: SteelRates = steelRates) {
  return line.type === 'sheet' ? quoteSheetLine(line, rates) : quoteLengthLine(line, rates);
}

export function isWorkingDay(date: Date) {
  const day = date.getUTCDay();
  return day !== 0 && day !== 6;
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

export function paystackFee(amount: number, rates: SteelRates = steelRates) {
  const { percent, flat, flatWaivedUnder, cap } = rates.paystack;
  return Math.min(amount * percent + (amount >= flatWaivedUnder ? flat : 0), cap);
}

export function quoteOrder(lines: CutLine[], options: OrderOptions, now = new Date(), rates: SteelRates = steelRates): OrderQuote {
  const errors = lines.flatMap((line) => lineErrors(line, rates));
  const quotes = errors.length ? [] : lines.map((line) => quoteLine(line, rates));
  const weightKg = quotes.reduce((sum, line) => sum + line.weightKg, 0);
  const linesTotal = quotes.reduce((sum, line) => sum + line.price, 0);
  const primer = options.primer ? ceilTo(sell(weightKg * rates.primerPerKg, rates), 10) : 0;
  const goods = linesTotal + primer;

  let delivery: number | null = 0;
  if (options.delivery === 'abuja') delivery = rates.abujaDelivery.find((band) => weightKg <= band.upToKg)?.fee ?? null;

  const beforeFee = goods + (delivery ?? 0);
  // Gross up so the fee Paystack takes is covered by the customer's payment.
  const grossed = beforeFee ? (beforeFee + (beforeFee >= rates.paystack.flatWaivedUnder ? rates.paystack.flat : 0)) / (1 - rates.paystack.percent) : 0;
  const fee = beforeFee ? Math.min(grossed - beforeFee, rates.paystack.cap) : 0;
  const total = beforeFee ? ceilTo(beforeFee + fee, 100) : 0;

  const minutes = quotes.reduce((sum, line) => sum + line.minutes, 0);
  const workDays = Math.max(1, Math.ceil(minutes / rates.minutes.perDay)) + (options.primer ? 1 : 0);
  const start = lagosDay(now, rates.orderCutoffHour);
  const readyDate = addWorkingDays(start, workDays);
  const arrivalDate = options.delivery === 'abuja' ? addWorkingDays(readyDate, 1) : readyDate;

  return {
    lines: quotes,
    weightKg,
    goods,
    primer,
    delivery,
    fee: total - beforeFee,
    total,
    vatIncluded: Math.round((goods * rates.vat) / (1 + rates.vat)),
    readyDate,
    arrivalDate,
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
