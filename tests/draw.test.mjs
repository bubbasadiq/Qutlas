import assert from 'node:assert/strict';
import test from 'node:test';
import { cuttingFile, cutListCsv, drawingPages, pdf } from '../app/lib/draw/files.ts';
import { draw, findModel, models, startSizes } from '../app/lib/draw/models.ts';
import { readRequest } from '../app/lib/draw/read.ts';
import { addThing, asItem, even, gapsOf, itemRect, mirror, partRects, remove, repeat, setItem, setMove, shift, stretch } from '../app/lib/draw/edit.ts';
import { widestOpening } from '../app/lib/draw/openings.ts';
import { shapeList } from '../app/lib/draw/shapes.ts';
import { fromQuery, toQuery } from '../app/lib/draw/link.ts';
import { barPlans, sheetPlans } from '../app/lib/draw/nest.ts';
import { stepFile } from '../app/lib/draw/step.ts';
import { holds, strongEnough } from '../app/lib/draw/strength.ts';
import { trace } from '../app/lib/draw/trace.ts';
import { lineErrors } from '../app/lib/steel.ts';

const read = (text, now = null) => { const reading = readRequest(text, now); assert.equal(reading.kind, 'drawn', text); return reading; };
const has = (text, model, sizes, units = 1) => { const { spec } = read(text); assert.equal(spec.model, model, text); assert.equal(spec.units, units, text); for (const [key, value] of Object.entries(sizes)) assert.equal(spec.sizes[key], value, `${text}: ${key}`); };

test('plain words become the right part and sizes', () => {
  has('Table 1.2m by 600mm, 750 high', 'table', { length: 1200, width: 600, height: 750 });
  has('a table 4ft x 2ft', 'table', { length: 1219, width: 610 });
  has('5 brackets 150 x 200 x 50, 5mm thick, 4 holes', 'bracket', { wall: 150, arm: 200, width: 50, thickness: 5, holes: 4 }, 5);
  has('L bracket 200mm x 150mm, 6mm, 4 holes for M12 bolts', 'bracket', { wall: 200, arm: 150, thickness: 6, hole: 14 });
  has('burglary proof for a window 1.5m wide and 1.2m high, bars 100mm apart', 'guard', { width: 1500, height: 1200, gap: 100 });
  has('ten base plates 250 x 250, 12mm thick, 4 x 18mm holes', 'plate', { length: 250, width: 250, thickness: 12, holes: 4, hole: 18 }, 10);
  has('double gate 4m x 2.2m', 'gate', { width: 4000, height: 2200, leaves: 2 });
  has('bookshelf 900 wide, 1.8m tall, 300 deep, 5 shelves', 'cabinet', { width: 900, height: 1800, depth: 300, shelves: 5 });
  has('metal shelves for a shop 1.5m wide, 2m high, 5 levels', 'rack', { width: 1500, height: 2000, shelves: 5 });
});

test('a change edits the drawing on screen', () => {
  let { spec } = read('table 1200 x 600');
  ({ spec } = read('200mm taller', spec));
  assert.equal(spec.sizes.height, 950);
  ({ spec } = read('make 4 of them', spec));
  assert.equal(spec.units, 4);
  assert.equal(spec.sizes.length, 1200);
  assert.deepEqual(read('make it 9m long', spec).limited, ['Length']);
  assert.equal(readRequest('nice', spec).kind, 'unclear');
});

test('what we cannot draw goes to a person, and what was left out is said', () => {
  for (const text of ['a goat feeder', 'granite top table', 'wooden table 1.2m', 'steel cabinet', '']) assert.equal(readRequest(text).kind, 'unknown', text);
  assert.match(read('stainless box 300x200x100').notes[0], /not stainless/);
});

test('every part at every limit can be cut, with holes inside it', () => {
  for (const model of models) for (let i = 0; i < 400; i += 1) {
    const sizes = Object.fromEntries(model.params.map((param, index) => { const step = (i * 7 + index * 13 + ((i * (index + 3)) % 11)) % 5; return [param.key, param.choices ? param.choices[(i + index) % param.choices.length] : param.min + ((param.max - param.min) * step) / 4]; }));
    for (const piece of draw(model, sizes, 1 + (i % 3)).pieces) {
      if (piece.line) assert.deepEqual(lineErrors({ ...piece.line, quantity: 1 }), [], `${model.id} ${piece.label} ${JSON.stringify(sizes)}`);
      if (piece.flat) {
        assert.ok(Math.min(piece.flat.width, piece.flat.height) <= 1220 && Math.max(piece.flat.width, piece.flat.height) <= 2440, `${model.id} ${piece.size}`);
        for (const hole of piece.flat.holes) assert.ok(Math.min(hole.x, hole.y, piece.flat.width - hole.x, piece.flat.height - hole.y) > hole.d / 2, `${model.id} ${piece.size}`);
      }
    }
  }
});

test('bars are never further apart than asked', () => {
  for (const gap of [60, 85, 100, 110]) {
    const { solids } = draw(findModel('guard'), { width: 1370, height: 1000, gap, tube: 25 }, 1);
    const edges = solids.filter((solid) => ['Bar', 'Side with fixing holes'].includes(solid.label)).map((solid) => [solid.at[0], solid.at[0] + solid.u[0]]).sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < edges.length; i += 1) assert.ok(edges[i][0] - edges[i - 1][1] <= gap + 0.2);
  }
});

test('a railing always goes to an engineer', () => assert.ok(draw(findModel('railing'), startSizes(findModel('railing')), 1).engineer));

test('a bent bracket is cut to its flat length', () => {
  // 150 + 200 outside, 5mm steel: legs less the bend, plus the bend allowance.
  const [piece] = draw(findModel('bracket'), { ...startSizes(findModel('bracket')), wall: 150, arm: 200, thickness: 5 }, 1).pieces;
  assert.ok(Math.abs(piece.flat.height - (140 + 190 + (Math.PI / 2) * 7)) < 0.01);
});

test('the files are complete', () => {
  const drawing = draw(findModel('bracket'), startSizes(findModel('bracket')), 3);
  const dxf = cuttingFile(drawing.pieces);
  assert.equal(dxf.match(/\r\nCIRCLE\r\n/g).length, 4);
  assert.match(dxf, /\r\nEOF\r\n$/);
  assert.match(cutListCsv(drawing.pieces), /Bracket,Mild steel,.*,3$/);
  const file = new TextDecoder().decode(pdf(drawingPages(drawing, { title: 'Bracket', about: '', date: '' })));
  assert.match(file, /^%PDF-1\.4/);
  assert.equal(file.match(/\/Type \/Page /g).length, 4);
});

test('local ways of asking are understood', () => {
  has('a 6 by 6 bed', 'bed', { width: 1829, length: 1829 });
  has('stand for a 2000 litre tank 4m high', 'tank', { litres: 2000, height: 4000 });
  has('frame for 6 solar panels 15 degrees', 'solar', { panels: 6, tilt: 15 });
  has('disc 300mm diameter 10mm thick 6 holes', 'plate', { shape: 1, length: 300, thickness: 10, holes: 6 });
  has('tabel 1.2m x 600', 'table', { length: 1200, width: 600 });
  has('bracket 100 x 100 x 100 wide 6mm', 'bracket', { wall: 100, arm: 100, width: 100, thickness: 6 });
});

test('strength matches a sum done by hand', () => {
  // 50 x 6mm arm, 200mm long, load at the tip: bending gives 120 x 300 / 200 = 180N, a sag of 2mm gives 3 x 200000 x 900 / 200^3 x 2 = 135N, so 13kg.
  const bracket = findModel('bracket');
  assert.equal(holds(bracket, { ...startSizes(bracket), width: 50, thickness: 6, arm: 200 }).kg, 13);
  // Longer is never stronger, thicker tube is never weaker.
  const table = findModel('table');
  const at = (more) => holds(table, { ...startSizes(table), top: 0, ...more }).kg;
  assert.ok(at({ length: 2400 }) < at({ length: 1200 }));
  assert.ok(at({ tube: 60 }) > at({ tube: 40 }));
  assert.ok(holds(table, strongEnough('table', startSizes(table), 200)).kg >= 200);
  assert.ok(read('table to hold 200kg').spec.load === 200);
});

test('a link brings back the same drawing', () => {
  const { spec } = read('5 plates 300 x 200, 8mm, to hold 100kg');
  const placed = { ...spec, holes: [{ x: 40, y: 60, d: 14 }, { x: 150, y: 240, d: 14 }] };
  assert.deepEqual(fromQuery(new URLSearchParams(toQuery(placed))), placed);
  assert.equal(fromQuery(new URLSearchParams('part=nothing')), null);
});

test('the cutting plan uses every piece once and never overlaps', () => {
  for (const model of models) {
    const { pieces } = draw(model, startSizes(model), 7);
    const bars = barPlans(pieces).flatMap((plan) => plan.bars);
    assert.equal(bars.reduce((sum, bar) => sum + bar.cuts.length, 0), pieces.filter((piece) => piece.line?.type === 'length').reduce((sum, piece) => sum + piece.quantity, 0));
    for (const bar of bars) assert.ok(bar.cuts.reduce((sum, cut) => sum + cut, 0) <= 6000);
    const sheets = sheetPlans(pieces).flatMap((plan) => plan.sheets);
    assert.equal(sheets.flat().length, pieces.filter((piece) => piece.flat).reduce((sum, piece) => sum + piece.quantity, 0));
    for (const parts of sheets) parts.forEach((a, i) => {
      assert.ok(a.x + a.w <= 2440.01 && a.y + a.h <= 1220.01, model.id);
      for (const b of parts.slice(i + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, model.id);
    });
  }
});

test('the 3D file holds one solid for each part', () => {
  const drawing = draw(findModel('table'), startSizes(findModel('table')), 1);
  const text = stepFile(drawing, "Bubba's table", new Date(0));
  assert.equal(text.match(/MANIFOLD_SOLID_BREP/g).length, drawing.solids.length);
  assert.ok(!/NaN|undefined/.test(text));
});

test('a ring in a picture becomes one part with a hole in it', () => {
  const size = 200;
  const pixels = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) { const r = Math.hypot(x - 100, y - 100); const tone = Math.max(0, Math.min(255, 255 * Math.max(r - 80, 40 - r) + 127)); pixels.set([tone, tone, tone, 255], (y * size + x) * 4); }
  const found = trace(pixels, size, size);
  assert.equal(found.loops.length, 2);
  assert.equal(found.parts, 1);
  assert.ok(Math.abs(found.width - 160) < 1.5);
});

const guard = findModel('guard');
const plain = startSizes(guard);
const edited = (edits, sizes = plain, model = guard) => draw(model, sizes, 1, undefined, edits);

test('a moved bar goes where it was put, and the cut list follows', () => {
  const before = edited({});
  const at = (drawing, id) => partRects(drawing, 'front').get(id);
  const moved = edited(shift({}, ['Bar~3'], 'front', 40, 0));
  assert.equal(Math.round(at(moved, 'Bar~3').x - at(before, 'Bar~3').x), 40);
  const shorter = edited(setMove({}, 'Bar~3', { run: 500 }));
  assert.ok(shorter.pieces.some((piece) => piece.line?.length === 500 && piece.quantity === 1));
  const fewer = edited(remove({}, ['Bar~3', 'Bar~4']));
  const bars = (drawing) => drawing.pieces.find((piece) => piece.label === 'Bar').quantity;
  assert.equal(bars(before) - bars(fewer), 2);
});

test('spacing evenly leaves equal gaps', () => {
  const ids = ['Bar~1', 'Bar~2', 'Bar~3', 'Bar~4'];
  const pushed = shift(shift({}, ['Bar~2'], 'front', 33, 0), ['Bar~3'], 'front', -21, 0);
  const rects = partRects(edited(even(pushed, edited(pushed), ids, 'front')), 'front');
  const gaps = ids.slice(1).map((id, i) => rects.get(id).x - rects.get(ids[i]).x - rects.get(ids[i]).w);
  assert.ok(Math.max(...gaps) - Math.min(...gaps) < 0.3);
});

test('every shape can be added, copied, mirrored, priced and cut', () => {
  for (const shape of shapeList) {
    const one = addThing({}, edited({}), 'front', { type: 'shape', shape }, { x: 350, y: 600 });
    const two = mirror(one.edits, edited(one.edits), one.ids, 'front');
    const all = repeat(two.edits, edited(two.edits), one.ids, 'front', 2, 0, 200);
    const drawing = edited(all.edits);
    for (const piece of drawing.pieces) if (piece.line) assert.deepEqual(lineErrors(piece.line), [], `${shape} ${piece.size}`);
    const [a, b] = [one.ids[0], two.ids[0]].map((id) => itemRect(all.edits.items.find((item) => item.id === id), 'front'));
    assert.ok(Math.abs(a.x + a.w / 2 + b.x + b.w / 2 - 1200) < 0.5, shape);
    assert.ok(!/NaN/.test(cuttingFile(drawing.pieces)) && !/NaN/.test(stepFile(drawing, 'x', new Date(0))), shape);
  }
});

test('a cut-out leaves a hole in the plate, through letters too', () => {
  const plate = findModel('plate');
  const sizes = { ...startSizes(plate), length: 400, width: 300, holes: 0 };
  const start = edited({}, sizes, plate);
  const round = addThing({}, start, 'top', { type: 'shape', shape: 'circle', cut: true });
  assert.equal(edited(round.edits, sizes, plate).pieces[0].flat.holes.length, 1);
  const star = addThing({}, start, 'top', { type: 'shape', shape: 'star', cut: true });
  assert.equal(edited(star.edits, sizes, plate).pieces[0].flat.loops.length, 2);
  // An O would lose its middle, so it is bridged and the plate stays in one piece.
  const ring = (r) => Array.from({ length: 24 }, (_, i) => [0.5 + r * Math.cos((i * Math.PI) / 12), 0.5 + r * Math.sin((i * Math.PI) / 12)]);
  const letter = addThing({}, start, 'top', { type: 'shape', shape: 'own', text: 'O', cut: true, ratio: 1, loops: [ring(0.5), ring(0.3)] });
  assert.equal(edited(letter.edits, sizes, plate).solids.length, 1);
});

test('the widest opening is found after bars are moved', () => {
  assert.ok(Math.abs(widestOpening(edited({})).d - 110) <= 6);
  const { d } = widestOpening(edited(remove({}, ['Bar~4'])));
  assert.ok(Math.abs(d - 240) <= 8, String(d));
});

test('something added in mid air is pointed out', () => {
  const small = addThing({}, edited({}), 'front', { type: 'shape', shape: 'star' }, { x: 210, y: 600 });
  assert.deepEqual(edited(setItem(small.edits, small.ids[0], { w: 40, h: 40 })).loose, small.ids);
  assert.deepEqual(edited(small.edits).loose, []);
});

test('hand changes survive a link and a new size', () => {
  const made = addThing(shift({}, ['Bar~2'], 'front', 10, 0), edited({}), 'front', { type: 'shape', shape: 'own', text: 'A', ratio: 1, loops: [[[0, 0], [1, 0], [0.5, 1]]] });
  const spec = { model: 'guard', sizes: plain, units: 1, edits: made.edits };
  const back = fromQuery(new URLSearchParams(toQuery(spec)));
  assert.deepEqual(edited(back.edits).pieces.map((piece) => piece.size), edited(made.edits).pieces.map((piece) => piece.size));
  const wide = { ...plain, width: 2400 };
  const grown = stretch(made.edits, edited({}), edited({}, wide));
  assert.ok(Math.abs(grown.items[0].x - 1200) < 1);
  assert.equal(fromQuery(new URLSearchParams('part=guard&by=not-real')).edits, undefined);
});

test('shapes can be asked for in words', () => {
  const { spec } = read('window guard 1.2m x 1.2m with 3 diamonds');
  assert.equal(spec.edits.items.length, 3);
  assert.equal(read('add a star at the top', spec).spec.edits.items.length, 4);
  assert.equal(read('table 1.5m x 700 with rounded corners 60mm').spec.sizes.corner, 60);
  assert.equal(read('mitred corners', spec).spec.sizes.joint, 1);
});

test('gaps and copies are measured from the real edges', () => {
  const gaps = gapsOf({ x: 100, y: 100, w: 50, h: 50, near: 0, far: 10 }, [{ x: 0, y: 0, w: 60, h: 400, near: 0, far: 10 }, { x: 200, y: 0, w: 20, h: 400, near: 50, far: 60 }]);
  assert.deepEqual([gaps.left, gaps.right], [40, null]);
  for (const model of models) for (const part of draw(model, startSizes(model), 1).parts) { const item = asItem(part); if (item && part.kind === 'tube') assert.equal(item.length, part.length); }
});
