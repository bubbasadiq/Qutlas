// The sums behind a load, set out so that an engineer can check them and sign: what was put on, what was assumed, how hard each piece and joint works, and by which rules.
import { ink, pictureArt, type Art } from './art.ts';
import { fixings } from './fixings.ts';
import { calledIn } from './holding.ts';
import type { Drawing } from './job.ts';
import type { Load, Result } from './load.ts';
import { PAGE, wrap } from './paper.ts';
import { felt } from './shake.ts';
import { rulesOf } from './shop.ts';
import { nameOfStuff, stuff, type Stuff } from './stuff.ts';

const { w: W, h: H, edge } = PAGE;
const text = (x: number, y: number, s: string, size = 3.4, more: Partial<Extract<Art, { k: 'text' }>> = {}): Art => ({ k: 'text', x, y, s, size, ...more });
const rule = (y: number, x0 = edge, x1 = W - edge): Art => ({ k: 'poly', open: true, pts: [[x0, y], [x1, y]], stroke: '#ccd4db', w: 0.2 });
const pc = (n: number) => `${n > 9.99 ? 'over 999' : Math.round(n * 100)}%`;
const kn = (n: number) => (n < 1000 ? `${Math.round(n)} N` : `${(n / 1000).toFixed(1)} kN`);

export type Told = { title: string; date: string; held: string; way: string; on: string; used: string; wall: string };
export function engineerPages(drawing: Drawing, load: Load, result: Result, told: Told): Art[][] {
  const pages: Art[][] = [];
  let page: Art[] = [];
  let y = 0;
  const bottom = H - edge - 8;
  const turnPage = (head: string) => { page = [text(edge, edge + 6, head, 6, { bold: true }), text(W - edge, edge + 6, told.title, 3.4, { anchor: 'end', fill: ink.quiet })]; pages.push(page); y = edge + 16; };
  const row = (cells: [number, string, ('end' | undefined)?][], bold = false) => { if (y + 6 > bottom) turnPage('Strength, continued'); page.push(rule(y - 4.2), ...cells.map(([x, words, anchor]) => text(edge + x, y, words, 3.4, { bold, anchor }))); y += 6; };

  turnPage('Strength');
  // ---- what was put on
  const kg = drawing.pieces.reduce((sum, piece) => sum + piece.kg * piece.quantity, 0);
  const shaken = load.life && !['often', 'knock'].includes(load.life) && result.rings ? felt(load.life, result.rings) : null;
  type Fact = [string, string];
  const facts = ([
    ['Load', `${load.kg} kg, ${kn(load.kg * 9.81)}, ${told.way}`], ['Resting on', told.on], ['Held by', told.held], ...(told.wall ? [['Bolted into', told.wall]] : []), ['Used', told.used],
    ['Own weight', `${kg.toFixed(1)} kg, included`],
    ...(result.why ? [['Result', result.why]] : [
      ['Takes', `${result.most >= 1e5 ? 'far more than this' : `about ${result.most < 20 ? result.most.toFixed(1) : Math.floor(result.most)} kg`}`], ['Moves', `${result.sag.toFixed(1)} mm${result.sagOk ? '' : ', more than its length allows'}`],
      ...(result.rings ? [['Rings at', `${result.rings.toFixed(0)} Hz, with the load on`]] : []),
      ...(shaken ? [['Shaking', `${shaken.range.toFixed(1)} g swing, ${shaken.n.toExponential(1)} times, peak ${shaken.peak.toFixed(1)} g`]] : []),
      ...(result.bolts ? [['On one bolt', `${kn(result.bolts.pull)} pull, ${kn(result.bolts.side)} across, ${result.bolts.n} in all`]] : []),
    ]),
  ]) as Fact[];
  const top = y;
  for (const [name, words] of facts) { const lines = wrap(words, 62); page.push(rule(y - 4.2, edge, edge + 150), text(edge, y, name, 3.4, { fill: ink.quiet }), ...lines.map((line, i) => text(edge + 32, y + i * 4.4, line, 3.4))); y += 6 + (lines.length - 1) * 4.4; }
  page.push(...pictureArt(drawing, { x: edge + 160, y: top - 4, w: W - edge * 2 - 160, h: 70 }, 0.15));
  y = Math.max(y, top + 72) + 4;

  // ---- how hard each piece works
  const names = Object.entries(result.use).filter(([id]) => !id.startsWith('joint:') && id !== 'wall').sort((a, b) => b[1] - a[1]);
  if (names.length) {
    row([[0, 'Piece'], [95, 'Material'], [165, 'May use, N/mm2'], [215, 'Stiffness, N/mm2'], [W - edge * 2, 'Works', 'end']], true);
    for (const [id, use] of names.slice(0, 60)) { const solid = drawing.solids.find((one) => one.part === id || one.piece === id); const m = (solid?.material === 'panel' ? 'steel' : solid?.material ?? 'steel') as Stuff; const r = rulesOf(m); row([[0, drawing.parts.length ? calledIn(drawing, id) : solid?.label ?? 'Piece'], [95, (r.grade.toLowerCase().startsWith(nameOfStuff(m)) ? r.grade : `${stuff[m].name}, ${r.grade}`).slice(0, 44)], [165, String(r.allow)], [215, String(r.E)], [W - edge * 2, pc(use), 'end']]); }
    if (names.length > 60) row([[0, `and ${names.length - 60} more that work less than ${pc(names[60][1])}`]]);
  }
  // ---- joints
  const joints = Object.entries(drawing.joints ?? {});
  if (joints.length || result.weld || result.bolts) {
    y += 5;
    row([[0, 'Joint'], [130, 'Made with'], [W - edge * 2, 'Works', 'end']], true);
    for (const [key, one] of joints) { const held = result.held?.find((each) => each.key === key); row([[0, `${calledIn(drawing, one.a)} to ${calledIn(drawing, one.b).toLowerCase()}`], [130, (drawing.joined?.find((each) => each.key === key)?.words ?? fixings[one.how].name).slice(0, 70)], [W - edge * 2, held ? pc(held.use) : 'not worked out', 'end']]); }
    if (result.weld) row([[0, joints.length ? 'All others, metal to metal' : 'Metal to metal'], [130, `Fillet weld, ${result.weld}mm leg, all round, or more`], [W - edge * 2, 'up to 100%', 'end']]);
    if (result.bolts) row([[0, 'To what it is bolted into'], [130, result.bolts.d ? `M${result.bolts.d} or bigger, ${result.bolts.n} of them` : `Not enough. It would take about ${result.bolts.need}`], [W - edge * 2, result.use.wall === undefined ? '' : pc(result.use.wall), 'end']]);
  }
  // ---- by which rules
  const notes = [
    result.solid ? 'A solid: ten-point four-sided elements, elastic, over the whole of the inside, with pieces that touch taken as one. Stress right at a hold, and in the bottom of a perfectly sharp corner, is read one element away. Bow of a slim upright is by Euler, halved. Resting on a wall it can push but not pull.' : 'Bars are beams in three directions with shear, twist and buckling. Plates and folded sheet are thin shells of three-sided pieces, with buckling. All are elastic. Resting on a floor or wall, it can push but not pull.',
    'Stress a piece may use is the yield, or for wood and board the usual working stress, after a margin of about 1.7. Grades are the ordinary ones, and are to be confirmed against the metal bought.',
    'Bolts and welds: EN 1993-1-8, grade 4.6, with a further 1.5 on the load. Blind rivets: ISO 15979 and 15977, halved. Screws and nails: EN 1995-1-1. Glue, timber joints, folded seams and small fittings: usual workshop figures, to be proved by test where it matters.',
    ...(load.life ? [`Loads that come again and again: EN 1993-1-9, with 63 at a weld, 90 at a bolt hole and 125 elsewhere, 36 in the throat of a weld, and 1.35 on the strength.${['car', 'truck', 'engine'].includes(load.life) ? ' Shaking: the random test of ISO 16750-3 for the place it is fitted, each way, with a gain of 10 where it rings.' : load.life === 'machine' ? ' Shaking: 7.1 mm/s at 20 to 60 turns a second, with a gain of up to 10.' : load.life === 'knock' ? ' Set down from 20mm, with stress up to near yield.' : ' One million times on and off.'}`] : []),
    ...(result.bolts && result.bolts.into !== 'through' ? ['Anchors: the least of common makers\' recommended loads, with no allowance for edges, close spacing or cracked concrete. Hollow block is a third of solid. Prove on site.'] : []),
    'Not covered: wind, heat, corrosion, fire, crowds, and rules for a particular trade such as lifting gear, pressure or medical devices.',
  ];
  y += 6;
  if (y + 60 > bottom) turnPage('Strength, continued');
  page.push(text(edge, y, 'How it was worked out', 4.4, { bold: true })); y += 6;
  for (const words of notes) { const lines = wrap(words, 150); if (y + lines.length * 4.4 > bottom) turnPage('Strength, continued'); lines.forEach((line, i) => page.push(text(edge, y + i * 4.4, line, 3.2))); y += lines.length * 4.4 + 1.8; }
  if (y + 26 > bottom) turnPage('Strength, continued');
  y += 14;
  ['Checked by', 'Registration number', 'Signature', 'Date'].forEach((name, i) => { const x = edge + i * 68; page.push(rule(y, x, x + 60), text(x, y + 5, name, 3.2, { fill: ink.quiet })); });
  pages.forEach((one, i) => one.push(text(edge, H - edge, `Worked out on qutlas.com, ${told.date}. For an engineer to check.`, 2.9, { fill: ink.quiet }), text(W - edge, H - edge, `${i + 1} of ${pages.length}`, 2.9, { anchor: 'end', fill: ink.quiet })));
  return pages;
}
