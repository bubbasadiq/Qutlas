// Steel cut to size: what we stock, what a cut list can ask for, and how it is written out. Nothing about money is in here.
// What steel costs is in steel-price.ts, which only the order server uses.

// What the market sells and the machines take.
export const stock = {
  sheet: { width: 1220, length: 2440 }, // mm, standard 8 x 4 ft sheet
  sheetBuyStep: 4, // sheet is bought in quarters (1220 x 610mm)
  barLength: 6000, // mm, lengths are bought whole
  kerf: 3, // mm lost in each saw cut
  nestAllowance: 0.15, // spacing between parts on the sheet
  cutTolerance: 1.5, // mm a part may finish under size, so half a sheet can still be cut from a sheet
};
export const maxBendThickness = 6; // mm
export const maxBendLength = 2500; // mm, longest edge the press brake can bend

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

export function lineErrors(line: CutLine): string[] {
  const errors: string[] = [];
  if (line.type === 'joining') {
    const counts = [line.weld, line.rivets, line.holes, line.wood];
    if (counts.some((n) => !Number.isInteger(n) || n < 0) || !counts.some((n) => n > 0) || line.quantity !== 1) errors.push('That joining does not add up.');
    if (line.weld > 1e6 || Math.max(line.rivets, line.holes, line.wood) > 5000) errors.push('That is a lot of joining. Tell us about it in the note.');
    return errors;
  }
  if (!Number.isInteger(line.quantity) || line.quantity < 1) errors.push('Enter a quantity of 1 or more.');
  if (line.quantity > 500) errors.push('For more than 500 pieces, send it on WhatsApp.');
  if (line.type === 'sheet') {
    const { width: W, length: L } = stock.sheet;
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
      if (line.thickness > maxBendThickness) errors.push(`Bending goes up to ${maxBendThickness}mm thick.`);
      if (Math.min(line.width, line.length) > maxBendLength) errors.push(`Bent edges can be up to ${maxBendLength}mm long.`);
      if (line.bends > 8 || !Number.isInteger(line.bends)) errors.push('Up to 8 bends per part.');
    }
  } else {
    const section = sections.find((item) => item.id === line.sectionId);
    if (!section) errors.push('Choose a size.');
    if (!(line.length >= 20)) errors.push('Pieces start at 20mm long.');
    if (line.length > stock.barLength) errors.push(`Pieces can be up to ${stock.barLength / 1000}m long.`);
    if (line.holes < 0 || line.holes > 50 || !Number.isInteger(line.holes)) errors.push('Holes must be a whole number up to 50.');
  }
  return errors;
}

const endNames = { square: 'square ends', 'mitre-one': 'one end mitred at 45°', 'mitre-both': 'both ends mitred at 45°' };

export function describe(line: CutLine) {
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

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

// What the finished parts weigh, about.
export function weightOf(line: CutLine): number {
  if (line.type === 'joining') return 0;
  if (line.type === 'length') return ((line.length * line.quantity) / 1000) * (sections.find((item) => item.id === line.sectionId)?.kgPerM ?? 0);
  const mm2 = (line.shape === 'disc' ? (Math.PI * line.width ** 2) / 4 : line.width * line.length) - line.holes * ((Math.PI * line.holeDiameter ** 2) / 4);
  return ((mm2 * line.quantity) / 1e6) * line.thickness * DENSITY;
}

// Takes these lines out of a cut list, once each. Null if any of them is no longer there.
export function without(lines: CutLine[], drawn: CutLine[]): CutLine[] | null {
  const left = [...lines];
  for (const line of drawn) { const at = left.findIndex((item) => JSON.stringify(item) === JSON.stringify(line)); if (at < 0) return null; left.splice(at, 1); }
  return left;
}

// A cut list as the team reads it.
export const listed = (lines: CutLine[]) => lines.map((line, i) => { const { title, detail } = describe(line); return `${i + 1}. ${title}: ${detail}`; }).join('\n');
