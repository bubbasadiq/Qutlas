// Everything a workshop needs to make a design, in one folder: the drawing, what is done to each piece and in what order, a cutting file for each thickness, how each bar is bent, and the 3D file.
import { strToU8, zipSync } from 'fflate';
import { bodyOf } from './body.ts';
import { along, handlePath } from './forms.ts';
import { cuttingFile, flatPieces } from './files.ts';
import { coreOf, type Drawing, type FormItem, type Piece } from './job.ts';
import { treatment } from './program.ts';
import { profileOf } from './section.ts';
import { cutBy } from './shop.ts';
import { isMetal, isTimber, nameOfStuff, type Stuff } from './stuff.ts';

const cell = (value: string | number) => (/[",\n]/.test(String(value)) ? `"${String(value).replace(/"/g, '""')}"` : String(value));
const table = (rows: (string | number)[][]) => `${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
const one = (n: number) => Math.round(n * 10) / 10;
const capital = (words: string) => words[0].toUpperCase() + words.slice(1);

// What is done to a piece, first to last.
export function stepsFor(piece: Piece, item?: FormItem): string[] {
  if (piece.bought) return ['Buy in'];
  const m = piece.material as Stuff;
  const { flat } = piece;
  const out: string[] = [];
  if (flat) { if (isTimber(m) && Math.min(flat.width, flat.height) > 250) out.push('Glue up boards'); out.push(item?.form === 'flex' ? (flat.slits ? 'Laser cut' : 'Rout with a 3mm cutter') : cutBy(m, piece.thickness)); } else if (item?.form === 'spin') out.push(isMetal(m) ? 'Turn on a lathe' : 'Turn'); else if (item?.form === 'free' || item?.form === 'file') out.push(piece.thickness ? '3D print, or shape and weld' : 'Mill or 3D print'); else if (item?.form === 'blend') out.push(piece.thickness ? 'Develop, cut, roll and weld' : 'Mill'); else out.push('Saw to length');
  const core = item && coreOf(item);
  if (core) out.splice(0, out.length, '3D print with the skin and lattice in the 3MF file', ...(core.drain ? ['Empty it through the openings underneath'] : []));
  else if (m === 'printed') out.splice(0, out.length, '3D print');
  const tapped = flat?.holes.some((hole) => hole.kind === 'tapped');
  const sunk = flat?.holes.some((hole) => hole.kind === 'countersunk');
  if (tapped) out.push('Tap');
  if (sunk) out.push('Countersink');
  if (/\bBore to\b/.test(piece.size)) out.push('Bore to size');
  if (piece.ends?.length) out.push('Cope the ends');
  if (!flat && !core && m !== 'printed' && /hole|cut through it/.test(piece.size)) out.push('Drill and cut');
  if (flat?.bends.length) out.push(flat.bends.length === 1 ? 'Fold once' : flat.bends.length === 2 ? 'Fold twice' : `Fold ${flat.bends.length} times`);
  if (item?.form === 'path' || item?.form === 'handle') out.push('Bend to the bend list');
  if (item?.form === 'ring' || item?.form === 'spiral' || item?.form === 'roll') out.push('Roll');
  if (item?.form === 'flex') out.push(`Bend round a ${Math.round(item.p.d * 10) / 10}mm former`, ...(bodyOf(item).flex?.sets ? [] : ['Fix both ends while it is bent']));
  if (/weld|fillet|butt/i.test(piece.size)) out.push('Weld');
  const steps = treatment(piece.size)?.steps;
  if (steps) out.push(...steps, ...(/beater|hammer|blade|cutter/i.test(piece.label) ? ['Knock test one before the rest'] : [])); // too hard, and it shatters as it spins
  const finish = /, (painted[^,]*(?:, (?:gloss|matt|satin))?|galvanised|polished|brushed|anodised[^,]*|varnished|stained[^,]*|left to rust)/.exec(piece.size);
  if (finish) out.push(capital(finish[1])); else if (m === 'steel' || m === 'chequer') out.push('Clean and prime');
  return out;
}

const formOf = (drawing: Drawing, piece: Piece): FormItem | undefined => { const part = drawing.solids.find((solid) => solid.piece === piece.key)?.part; const item = drawing.parts.find((each) => each.id === part)?.item; return item?.type === 'form' ? item : undefined; };
export const jobRows = (drawing: Drawing) => drawing.pieces.map((piece, i) => ({ n: i + 1, piece, steps: stepsFor(piece, formOf(drawing, piece)) }));

// A bent bar as a bending machine wants it: push so far, turn so much, bend so far.
export type Bend = { push: number; turn: number; bend: number };
export function bendsOf(item: FormItem): { r: number; list: Bend[]; long: number } | null {
  if (item.form !== 'path' && item.form !== 'handle') return null;
  const line = item.form === 'handle' ? handlePath(item.p) : item.line;
  if (!line || line.length < 3) return null;
  const want = item.form === 'handle' ? item.p.d * 1.5 : item.p.r;
  const profile = profileOf(item.section ?? 'pipe-48.3x2.5')!;
  const { bends, length } = along(line, want, profile.loops.slice(0, 1).map((loop) => loop.filter((_, i) => i % 8 === 0)));
  const list: Bend[] = [];
  let [k, carry, side] = [0, 0, 0];
  for (let i = 1; i < line.length; i += 1) {
    const [p, q, s] = [line[i - 1], line[i], line[i + 1]];
    carry += Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (!s) { list.push({ push: one(carry), turn: 0, bend: 0 }); break; }
    const [a, b] = [Math.atan2(q[1] - p[1], q[0] - p[0]), Math.atan2(s[1] - q[1], s[0] - q[0])];
    const turn = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    if (Math.abs(turn) < 0.002) continue;
    const { r, angle } = bends[k];
    k += 1;
    const back = r * Math.tan(Math.abs(turn) / 2);
    const way = Math.sign(turn);
    list.push({ push: one(carry - back), turn: side && way !== side ? 180 : 0, bend: one(angle) });
    side = way;
    carry = -back;
  }
  return { r: one(Math.min(...bends.map((bend) => bend.r))), list, long: one(length) };
}

export type PackIn = { drawing: Drawing; name: string; date: Date; pdf: Uint8Array; step: string | null; checks: string[]; link: string; strength?: Uint8Array | null; print?: Uint8Array | null };
const tidy = (words: string) => words.replace(/[^\w .-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Part';
export function packOf({ drawing, name, date, pdf, step, checks, link, strength, print }: PackIn): Uint8Array {
  const files: Record<string, Uint8Array> = { 'Drawing.pdf': pdf };
  files['Job card.csv'] = strToU8(`\ufeff${table([['No.', 'Part', 'Material', 'Size', 'How many', 'Weight each, kg', 'What is done to it'], ...jobRows(drawing).map(({ n, piece, steps }) => [n, piece.label, capital(nameOfStuff(piece.material)), piece.size, piece.quantity, one(piece.kg * 10) / 10, steps.join(', then ')])])}`);
  // One cutting file for each material and thickness, the way sheets are loaded, and one for each part.
  const flats = flatPieces(drawing.pieces);
  const byStock = new Map<string, typeof flats>();
  for (const piece of flats) { const key = `${one(piece.thickness)}mm ${nameOfStuff(piece.material)}`; byStock.set(key, [...(byStock.get(key) ?? []), piece]); }
  for (const [stock, list] of byStock) files[`Cutting/All ${tidy(stock)}.dxf`] = strToU8(cuttingFile(list));
  const rows = new Map(drawing.pieces.map((piece, i) => [piece.key, i + 1]));
  for (const piece of flats) files[`Cutting/Parts/${rows.get(piece.key)} ${tidy(piece.label.split(', ')[0])}, ${one(piece.thickness)}mm ${tidy(nameOfStuff(piece.material))}, cut ${piece.quantity}.dxf`] = strToU8(cuttingFile([piece]));
  const bent = drawing.pieces.flatMap((piece) => { const item = formOf(drawing, piece); const found = item && bendsOf(item); return found ? [{ piece, found }] : []; });
  if (bent.length) files['Bend list.csv'] = strToU8(`\ufeff${table([['No.', 'Part', 'Bar', 'Cut, mm', 'Radius to the middle, mm', 'Step', 'Push, mm', 'Turn, degrees', 'Bend, degrees'], ...bent.flatMap(({ piece, found }) => found.list.map((bend, i) => [rows.get(piece.key)!, piece.label, piece.size.split(', ').slice(0, 2).join(', '), found.long, found.r, i + 1, bend.push, bend.turn, bend.bend]))])}`);
  if (strength) files['Strength, for an engineer.pdf'] = strength;
  if (print) files['3D/To print.3mf'] = print;
  if (step) files['3D/Whole.step'] = strToU8(step);
  const list = Object.keys(files);
  files['Read first.txt'] = strToU8([name, `Drawn on qutlas.com, ${date.toISOString().slice(0, 10)}`, '', ...(checks.length ? ['Check before cutting', ...checks.map((words) => `- ${words}`), ''] : []), 'In this folder', ...list.sort().map((file) => `- ${file}`), '', 'DXF layers: CUT is the cutter, BEND is a fold line, NOTE is words. All sizes in millimetres.', 'Flat sizes allow for bending with the inside as round as the sheet is thick. Test a bend first if yours is different.', '', 'Open the live drawing', link, ''].join('\r\n'));
  return zipSync(files, { level: 6, mtime: date });
}
