// A drawing, or a plain cut list, as the parts a workshop makes and what is measured on each.
import type { Check, Plan } from '../record.ts';
import { describe, lineErrors, without, type CutLine } from '../steel.ts';
import type { Piece } from './job.ts';
import { bodyOf } from './body.ts';
import { draw, findModel, type Drawing } from './models.ts';
import { jobRows } from './pack.ts';
import { treatment } from './program.ts';
import { cutBy } from './shop.ts';
import { fromQuery } from './link.ts';
import { isMetal, isTimber, type Stuff } from './stuff.ts';

const one = (n: number) => Math.round(n * 10) / 10;
// How far out a cut may be: what an ordinary workshop keeps to.
const giveOf = (m: Stuff, size: number) => (isMetal(m) ? (size > 1000 ? 2 : 1) : isTimber(m) ? 2 : 1.5);

function checksFor(piece: Piece, span?: [number, number, number], curve?: Check): Check[] {
  const m = piece.material as Stuff;
  const size = (key: Check['key'], want: number): Check => ({ key, want: one(want), give: giveOf(m, want) });
  const { flat, line } = piece;
  if (flat) {
    const hole = [...flat.holes].sort((a, b) => b.d - a.d)[0];
    const angle = flat.bends.length ? flat.angles?.find((n) => Math.abs(n) > 1 && Math.abs(n) < 165) ?? (flat.angles ? undefined : 90) : undefined;
    return [size('width', flat.width), size('height', flat.height), ...(hole ? [{ key: 'hole' as const, want: one(hole.d), give: 0.5 }] : []), ...(angle ? [{ key: 'angle' as const, want: one(Math.abs(angle)), give: 1 }] : []), ...(curve ? [curve] : [])];
  }
  if (line?.type === 'length') return [size('length', line.length)];
  return span ? [size('width', span[0]), size('height', span[1]), size('deep', span[2])] : [];
}
export function plansOf(drawing: Drawing): Plan[] {
  let layers = 0;
  return jobRows(drawing).flatMap(({ piece, steps }): Plan[] => {
    if (piece.bought || piece.material === 'panel') return [];
    const part = drawing.parts.find((each) => each.id === drawing.solids.find((solid) => solid.piece === piece.key)?.part);
    const span = part?.item?.type === 'form' ? ([part.item.w, part.item.h, part.item.t] as [number, number, number]) : undefined;
    const bent = part?.item?.type === 'form' && part.item.form === 'flex' ? part.item : undefined;
    const say = bent && bodyOf(bent).flex?.r;
    const curve: Check | undefined = bent && { key: 'curve', want: one(bent.p.d), give: 1, ...(say ? { say: one(say * 2) } : {}) };
    const run = !piece.flat && piece.line?.type !== 'length' && !span && part ? (part.kind === 'tube' ? part.length : part.run) : undefined;
    // Layers all come off the same cutter in one go, so one is measured for the rest.
    const layer = Boolean(piece.flat) && part?.item?.type === 'form' && part.item.form === 'free';
    if (layer) layers += 1;
    const checks = layer && layers > 1 ? [] : run ? [{ key: 'length' as const, want: one(run), give: giveOf(piece.material as Stuff, run) }] : checksFor(piece, span, curve);
    const hard = treatment(piece.size);
    if (hard) checks.push({ key: 'hard', want: hard.mid, give: Math.round((hard.high - hard.low) / 2), say: hard.mid, of: hard.steel.id });
    return [{ name: piece.label, material: piece.material as Stuff, size: piece.size, n: piece.quantity, ...(piece.thickness ? { t: piece.thickness } : {}), steps, checks }];
  });
}
export function plansOfLines(lines: CutLine[]): Plan[] {
  return lines.flatMap((line): Plan[] => {
    if (line.type === 'joining') return [];
    const said = lineErrors(line).length ? null : describe(line);
    const about = { name: said?.title ?? 'Part', material: 'steel' as Stuff, size: said?.detail ?? '', n: line.quantity };
    if (line.type === 'length') return [{ ...about, t: Number(line.sectionId.split('x').pop()) || undefined, steps: ['Cut to length', ...(line.holes ? ['Drill'] : [])], checks: [{ key: 'length', want: line.length, give: giveOf('steel', line.length) }] }];
    const round = line.shape === 'disc';
    return [{ ...about, t: line.thickness, steps: ['Cut', ...(line.bends ? [`Fold ${line.bends === 1 ? 'once' : `${line.bends} times`}`] : [])], checks: [
      ...(round ? [{ key: 'across' as const, want: line.width, give: giveOf('steel', line.width) }] : [{ key: 'width' as const, want: line.width, give: giveOf('steel', line.width) }, { key: 'height' as const, want: line.length, give: giveOf('steel', line.length) }]),
      ...(line.holes ? [{ key: 'hole' as const, want: line.holeDiameter, give: 0.5 }] : []), ...(line.bends ? [{ key: 'angle' as const, want: 90, give: 1 }] : [])] }];
  });
}

export const handPlan = (name: string, material: Stuff, width: number, height: number, t: number, n: number): Plan => ({ name, material, size: `${one(width)} x ${one(height)} x ${one(t)}mm`, n, t, steps: [cutBy(material, t)], checks: [{ key: 'width', want: one(width), give: giveOf(material, width) }, { key: 'height', want: one(height), give: giveOf(material, height) }] });

// The drawings named in an order or a request, wherever they were written.
export const designsIn = (text: string) => [...new Set([...text.matchAll(/https?:\/\/[^\s/]+\/draw\/?#(\S+)/g)].map((found) => found[1]))].filter((query) => /part=/.test(query));
export function drawingOf(query: string): { title: string; drawing: Drawing } | null {
  const spec = fromQuery(new URLSearchParams(query));
  const model = spec && findModel(spec.model);
  if (!spec || !model) return null;
  return { title: spec.name || model.name, drawing: draw(model, spec.sizes, spec.units, spec.holes, spec.edits) };
}
// Every part of an order once: those that were drawn as they were drawn, and the rest from the cut list.
export function plansIn(text: string, lines: CutLine[] | null): { plans: Plan[]; title: string; design: string } {
  const designs = designsIn(text).flatMap((query) => { const got = drawingOf(query); return got ? [{ query, ...got }] : []; });
  let left = lines ?? [];
  for (const { drawing } of designs) { const drawn = drawing.pieces.flatMap((piece) => (piece.line ? [piece.line as CutLine] : [])); left = without(left, drawn) ?? left; }
  return { plans: [...designs.flatMap(({ drawing }) => plansOf(drawing)), ...plansOfLines(left)], title: designs.map((one_) => one_.title).join(', ') || 'Steel cut to size', design: designs[0]?.query ?? '' };
}
