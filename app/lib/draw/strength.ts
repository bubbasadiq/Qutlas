// A first estimate of what each thing holds, from ordinary beam and column sums. It is there to stop weak designs early.
// It does not cover welds, wall fixings, knocks or movement, so anything that people depend on still goes to an engineer.
import { findModel, settle, tubeWall, type Model, type Sizes } from './models.ts';

const g = 9.81;
const E = 200000; // N/mm2, steel
const allowed = 120; // N/mm2, about half the yield of the mildest tube sold
const boardE = 3000; // N/mm2, MDF and chipboard, the weakest boards in common use
const boardAllowed = 5; // N/mm2, loaded for years

const inertia = (a: number) => { const inner = a - 2 * tubeWall(a); return (a ** 4 - inner ** 4) / 12; };
const area = (a: number) => a ** 2 - (a - 2 * tubeWall(a)) ** 2;

// Load in newtons spread evenly along a beam resting on its two ends, limited by bending and by a sag of 1/250.
const beam = (I: number, half: number, stiff: number, limit: number, span: number, sag = 250) => Math.min((8 * limit * (I / half)) / span, (384 * stiff * I) / (5 * sag * span ** 2));
const tubeBeam = (a: number, span: number) => beam(inertia(a), a / 2, E, allowed, span);
const boardBeam = (t: number, deep: number, span: number) => beam((deep * t ** 3) / 12, t / 2, boardE, boardAllowed, span, 200) / 1.5; // board keeps sagging, so a third is held back
const boardTop = (long: number, wide: number, gap: number) => (gap < wide ? (long / gap) * boardBeam(18, wide, gap) : boardBeam(18, long, wide));
const sheetTop = (t: number, long: number, wide: number, gap: number) => { const one = (deep: number, span: number) => beam((deep * t ** 3) / 12, t / 2, E, allowed, span, 150); return gap < wide ? (long / gap) * one(wide, gap) : one(long, wide); };
const post = (a: number, height: number, sway: number) => Math.min(area(a) * 60, (Math.PI ** 2 * E * inertia(a)) / (3 * (sway * height) ** 2));

export type Holds = { kg: number; where: string };

// What it holds, spread evenly, or null where we do not estimate.
export function holds(model: Model, s: Sizes): Holds | null {
  const kg = (newtons: number) => { const value = newtons / g; return value >= 1000 ? Math.floor(value / 100) * 100 : value >= 100 ? Math.floor(value / 10) * 10 : value >= 20 ? Math.floor(value / 5) * 5 : Math.floor(value); };
  if (model.id === 'table') {
    const rails = 2 * tubeBeam(s.tube, s.length);
    // A top resting on rails spans the shorter way: across the table, or from one cross rail to the next.
    const gap = s.length / (s.rails + 1);
    const top = s.top === 0 ? Infinity : s.top === 2 ? sheetTop(3, s.length, s.width, gap) : boardTop(s.length, s.width, gap);
    return { kg: kg(Math.min(rails, top, 4 * post(s.tube, s.height, 2))), where: '' };
  }
  if (model.id === 'rack') {
    const step = s.shelves > 1 ? s.height / (s.shelves - 1) : s.height;
    const gap = s.width / (s.rails + 1);
    const deck = s.deck === 1 ? boardTop(s.width, s.depth, gap) : sheetTop(2, s.width, s.depth, gap);
    return { kg: kg(Math.min(2 * tubeBeam(s.tube, s.width), deck, (4 * post(s.tube, step, 1.5)) / s.shelves)), where: ' on each shelf' };
  }
  if (model.id === 'cabinet' && s.shelves > 0) return { kg: kg(boardBeam(s.thickness, s.depth - 6, s.width - 2 * s.thickness)), where: ' on each shelf' };
  if (model.id === 'bracket') { // all of it at the tip, the hardest place
    const Z = (s.width * s.thickness ** 2) / 6;
    const I = (s.width * s.thickness ** 3) / 12;
    return { kg: kg(Math.min((allowed * Z) / s.arm, (3 * E * I) / (s.arm ** 2 * 100))), where: ' at the end of the arm' };
  }
  if (model.id === 'bed') {
    const span = s.length > 1500 ? s.length / 2 : s.length;
    const sides = s.width > 1000 ? 4 : 2; // the middle rail takes two shares
    const slats = Math.floor(s.length / 160) * beam((90 * 18 ** 3) / 12, 9, 7000, 8, s.width > 1000 ? s.width / 2 : s.width, 150) * (s.width > 1000 ? 2 : 1); // softwood slats
    return { kg: kg(Math.min(slats, sides * 2 * tubeBeam(s.tube, span) * 0.8, 6 * post(s.tube, s.height, 2))), where: '' };
  }
  return null;
}

// The lightest version, of the same size, that holds the weight. Gives the strongest one if none does.
// wider: the width was never asked for, so a bracket can be made as wide as it needs to be.
const widths = [50, 60, 75, 80, 100, 125, 150, 200, 250, 300, 400, 500, 600];
export function strongEnough(id: string, sizes: Sizes, load: number, wider = false): Sizes {
  const model = findModel(id)!;
  const key = ['tube', 'thickness'].find((name) => model.params.some((param) => param.key === name));
  const choices = model.params.find((param) => param.key === key)?.choices;
  if (!key || !choices || !holds(model, sizes)) return sizes;
  let best = sizes;
  const rails = 'rails' in sizes ? [0, 1, 2, 3, 4, 5, 6].filter((count) => count >= sizes.rails) : [0];
  for (const choice of choices.filter((value) => value >= sizes[key])) for (const count of rails) {
    const tried = settle(model, { ...sizes, [key]: choice, ...('rails' in sizes ? { rails: count } : {}) });
    if (holds(model, tried)!.kg > holds(model, best)!.kg) best = tried;
    if (holds(model, tried)!.kg >= load) return tried;
  }
  if (wider && id === 'bracket') {
    const able = widths.filter((width) => width > sizes.width).flatMap((width) => choices.map((thickness) => settle(model, { ...sizes, width, thickness }))).filter((tried) => holds(model, tried)!.kg >= load);
    if (able.length) return able.reduce((a, b) => (b.width * b.thickness < a.width * a.thickness ? b : a));
  }
  return best;
}
