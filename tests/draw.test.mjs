import assert from 'node:assert/strict';
import test from 'node:test';
import { cuttingFile, cutListCsv, drawingPages, pdf } from '../app/lib/draw/files.ts';
import { draw, findModel, models, startSizes } from '../app/lib/draw/models.ts';
import { readRequest } from '../app/lib/draw/read.ts';
import { align, lift, putDown, addSketch, doubled, resize, addThing, asItem, even, gapsOf, itemRect, mirror, partRects, remove, repeat, setItem, setMove, shift, stretch } from '../app/lib/draw/edit.ts';
import { mergeNotes, printOf } from '../app/lib/draw/review.ts';
import { fromFile, toFile } from '../app/lib/draw/shelf.ts';
import { recognise } from '../app/lib/draw/sketch.ts';
import { widestOpening } from '../app/lib/draw/openings.ts';
import { shapeList, shapeOutline } from '../app/lib/draw/shapes.ts';
import { combine } from '../app/lib/draw/combine.ts';
import { approved, designOf, fits, fromQuery, toQuery } from '../app/lib/draw/link.ts';
import { barPlans, sheetPlans } from '../app/lib/draw/nest.ts';
import { stepFile } from '../app/lib/draw/step.ts';
import { plainLoop, stretches } from '../app/lib/draw/arcs.ts';
import { bringFile, carved, checkFile, fitOf, joined, loadKernel } from '../app/lib/draw/kernel.ts';
import { mend } from '../app/lib/draw/mend.ts';
import { holds, strongEnough } from '../app/lib/draw/strength.ts';
import { choices } from '../app/lib/draw/stuff.ts';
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
  for (const text of ['a helicopter', 'wooden bracket', 'hello', '']) assert.equal(readRequest(text).kind, 'unknown', text);
  assert.match(read('galvanised box 300x200x100').notes[0], /not galvanised/);
  assert.equal(read('stainless box 300x200x100').spec.edits.made.steel, 'stainless');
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

test('the 3D file holds one solid for each part', async () => {
  await loadKernel();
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

const sheet = findModel('own');
const onSheet = (edits, deep = 0, tube = 40) => draw(sheet, { deep, tube }, 1, undefined, edits);
const sketched = (...strokes) => strokes.reduce((edits, points) => addSketch(edits, 'front', { kind: 'line', points }, 'bar', 40, 20).edits, {});
const wobbly = (points, seed = 7) => { let n = seed; const off = () => { n = (n * 16807) % 2147483647; return (n / 2147483647 - 0.5) * 14; }; return points.slice(1).flatMap((b, i) => { const a = points[i]; return Array.from({ length: 24 }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / 24 + off(), a[1] + ((b[1] - a[1]) * k) / 24 + off()]); }).concat([points[points.length - 1]]); };

test('rough strokes become what was meant', () => {
  const ring = Array.from({ length: 41 }, (_, i) => [500 + 400 * Math.cos((i * Math.PI) / 20), 500 + 400 * Math.sin((i * Math.PI) / 20)]);
  for (let seed = 1; seed < 40; seed += 1) {
    const kind = (points) => recognise(wobbly(points, seed), 2.5);
    assert.deepEqual([kind([[0, 0], [1000, 20]]).kind, kind([[0, 0], [1000, 20]]).points.length], ['line', 2]);
    assert.equal(kind([[0, 0], [1200, 20], [1190, 800], [0, 790], [10, 20]]).kind, 'box');
    assert.equal(kind(ring).kind, 'round');
    assert.equal(kind([[0, 0], [800, 0], [400, 700], [10, 10]]).points.length, 3);
    assert.equal(kind([[0, 800], [0, 0], [900, 10], [910, 820]]).points?.length, 4);
  }
  assert.equal(recognise([[0, 0], [3, 2]], 2.5), null);
});

test('drawn bars are cut to meet properly', () => {
  // A table front: legs drawn to the middle of the top rail, a low rail drawn to the middle of the legs.
  const edits = sketched([[0, 0], [0, 750], [1200, 750], [1200, 0]], [[0, 150], [1200, 150]]);
  const drawing = onSheet(edits);
  assert.deepEqual(drawing.pieces.map((piece) => [piece.line.length, piece.quantity]), [[730, 2], [1240, 1], [1160, 1]]);
  assert.deepEqual(drawing.span, [1240, 770, 40]);
  assert.deepEqual(drawing.loose, []);
  // No steel is in two places at once.
  const boxes = drawing.solids.map((solid) => [0, 1].map((i) => [solid.at[i], solid.at[i] + solid.u[i] + solid.v[i] + solid.w[i]]));
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => assert.ok([0, 1].some((k) => a[k][1] <= b[k][0] + 0.01 || b[k][1] <= a[k][0] + 0.01))));
});

test('pulling a flat drawing deep makes it a frame', () => {
  const edits = sketched([[0, 0], [0, 750], [1200, 750], [1200, 0]], [[0, 150], [1200, 150]]);
  const drawing = onSheet(setItem(edits, '+2', { shelf: 'wood' }), 600);
  assert.equal(drawing.span[2], 600);
  const many = (label) => drawing.parts.filter((part) => part.label === label).length;
  assert.deepEqual([many('Upright'), many('Rail'), many('Side rail'), many('Shelf')], [4, 4, 4, 1]);
  assert.deepEqual([drawing.loose, doubled(drawing)], [[], []]);
});

test('a joined frame stays joined when one bar moves', () => {
  const edits = sketched([[0, 0], [0, 750], [1200, 750], [1200, 0]], [[0, 150], [1200, 150]]);
  const wider = onSheet(shift(edits, ['+3'], 'front', 200, 0));
  assert.deepEqual([wider.span[0], wider.loose], [1440, []]);
  const taller = onSheet(shift(edits, ['+2'], 'front', 0, 100));
  assert.deepEqual([taller.span[1], taller.loose], [870, []]);
  const all = edits.items.map((item) => item.id);
  assert.deepEqual(onSheet(resize(edits, onSheet(edits), all, 'front', { w: 1800, h: 900 })).span, [1800, 900, 40]);
});

test('sloping bars are mitred, with the right lengths', () => {
  const { edits } = addSketch({}, 'front', { kind: 'corners', points: [[0, 0], [1000, 0], [500, 866.025]] }, 'bar', 40, 20);
  const drawing = onSheet(edits);
  // Equal sides of 1000 on the middle line. The outside of a 40mm tube at a 60 degree corner is 2 x 20 x tan 60 longer.
  for (const piece of drawing.pieces) { assert.ok(Math.abs(piece.line.length - 1069) <= 1, piece.size); assert.match(piece.size, /cut 60 degrees/); }
  assert.ok(!/NaN/.test(stepFile(drawing, 'x', new Date(0))));
});

test('a drawing by hand survives a link, name and all', () => {
  const spec = { model: 'own', sizes: { deep: 600, tube: 40 }, units: 2, name: 'Market stall', edits: sketched([[0, 0], [0, 750], [1200, 750], [1200, 0]]) };
  const back = fromQuery(new URLSearchParams(toQuery(spec)));
  assert.equal(back.name, 'Market stall');
  assert.deepEqual(onSheet(back.edits, 600).pieces, onSheet(spec.edits, 600).pieces);
  assert.equal(onSheet(readRequest('make it 1.5m wide', spec).spec.edits).span[0], 1500);
  assert.deepEqual(onSheet({}).span, [0, 0, 0]);
});

test('sizes said in odd ways are read right', () => {
  has('square plate 150mm 10mm thick', 'plate', { length: 150, width: 150, thickness: 10 });
  has('bracket 100mm', 'bracket', { wall: 100 });
  has('sliding gate 5m', 'gate', { width: 5000, leaves: 1 });
  has('window guard 1200 by 1200', 'guard', { width: 1200, height: 1200 });
});

test('bars that cross are cut, never put through each other', () => {
  // A grid: three across, three up, all drawn end to end.
  const edits = sketched(...[0, 400, 800].map((y) => [[0, y], [900, y]]), ...[0, 450, 900].map((x) => [[x, 0], [x, 800]]));
  const drawing = onSheet(edits);
  const boxes = drawing.solids.map((solid) => [0, 1].map((i) => { const all = [solid.at[i], solid.at[i] + solid.u[i] + solid.v[i] + solid.w[i]]; return [Math.min(...all), Math.max(...all)]; }));
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => assert.ok([0, 1].some((k) => a[k][1] <= b[k][0] + 0.01 || b[k][1] <= a[k][0] + 0.01), `${a} ${b}`)));
  assert.deepEqual(drawing.loose, []);
  const steel = drawing.pieces.reduce((sum, piece) => sum + piece.line.length * piece.quantity, 0);
  assert.equal(steel, 3 * 940 + 6 * 360);
  // Across a window guard, the new rail fits between the bars that are there.
  const rail = addSketch({}, 'front', { kind: 'line', points: [[12, 600], [1188, 600]] }, 'bar', 25, 12.5);
  const pieces = edited(rail.edits).pieces.filter((piece) => piece.label === 'Rail');
  assert.equal(pieces.reduce((sum, piece) => sum + piece.quantity, 0), 9);
  assert.deepEqual(edited(rail.edits).loose, []);
});

test('reads the ways people really say sizes', () => {
  const sizes = (words, now) => { const got = readRequest(words, now); assert.equal(got.kind, 'drawn', words); return got.spec; };
  assert.equal(sizes('table 1,200mm').sizes.length, 1200);
  assert.equal(sizes('table two metres long').sizes.length, 2000);
  assert.equal(sizes('gate two and a half metres wide').sizes.width, 2500);
  assert.equal(sizes('table half a metre high').sizes.height, 500);
  assert.equal(sizes('table to hold two hundred kilos').load, 200);
  assert.equal(sizes('gate 3500').sizes.width, 3500);
  assert.equal(sizes('window guard 4 by 4').sizes.width, 1219);
  assert.equal(sizes('1/2 inch plate 300x200').sizes.thickness, 12);
  assert.equal(sizes('guard 1200 by 1200').model, 'guard');
  assert.equal(sizes('guard rail 3m').model, 'railing');
  assert.equal(sizes('bed side table').name, 'Bedside table');
  assert.equal(sizes('pedestrian gate 1m').sizes.leaves, 1);
  assert.equal(sizes('dining table for 6').sizes.length, 1800);
  assert.ok(readRequest('500000 tables').limited.includes('How many'));
  assert.ok(readRequest('red gate').notes.some((note) => note.includes('red')));
});

test('holes placed by hand survive the link, on everything that can have them', () => {
  for (const [id, holes] of [['plate', [{ x: 60, y: 60, d: 14 }]], ['bracket', [{ x: 25, y: 60, d: 10 }, { x: 25, y: 250, d: 10 }]], ['box', [{ x: 250, y: 200, d: 10 }]], ['channel', [{ x: 300, y: 100, d: 10 }]]]) {
    const model = findModel(id);
    const spec = { model: id, sizes: startSizes(model), units: 1, holes };
    assert.deepEqual(fromQuery(new URLSearchParams(toQuery(spec))).holes, holes, id);
    assert.deepEqual(fromQuery(new URLSearchParams(toQuery({ ...spec, holes: [] }))).holes, [], `${id} with none`);
    assert.equal(fromQuery(new URLSearchParams(toQuery({ ...spec, holes: [{ x: 90000, y: 5, d: 10 }] }))).holes, undefined, `${id} off the plate`);
  }
});

test('a bar drawn too long stays in the link instead of vanishing', () => {
  const edits = { items: [{ id: '+1', type: 'bar', view: 'front', x: 4000, y: 100, z: 20, length: 9000, size: 40, join: true }] };
  assert.equal(fromQuery(new URLSearchParams(toQuery({ model: 'own', sizes: startSizes(findModel('own')), units: 1, edits }))).edits.items.length, 1);
});

test('every drawing the page allows comes back whole', () => {
  const bar = (n) => ({ id: `+${n}`, type: 'bar', view: 'front', x: n * 7.125, y: 1234.567, z: 20.5, length: 1234.5, size: 40, join: true, turn: 45 });
  const edits = (n) => ({ items: Array.from({ length: n }, (_, i) => bar(i + 1)) });
  assert.ok(fits(edits(400)));
  assert.ok(!fits(edits(401)));
  assert.equal(fromQuery(new URLSearchParams(toQuery({ model: 'own', sizes: startSizes(findModel('own')), units: 1, edits: edits(400) }))).edits.items.length, 400);
});

test('awkward overlaps of shapes never stop the drawing', () => {
  let seed = 7;
  const pick = (list) => { seed = (seed * 16807) % 2147483647; return list[Math.floor((seed / 2147483647) * list.length)]; };
  for (let i = 0; i < 2500; i += 1) {
    const one = () => {
      const [a, x, y] = [(pick([0, 30, 45, 60, 90, 15]) * Math.PI) / 180, pick([0, 50, 100, 54.8038475772933]), pick([0, 50, -5.19615242270663])];
      return shapeOutline({ shape: pick(shapeList), w: pick([60, 100, 120]), h: pick([60, 100]), band: pick([0, 3, 6]) }).map((poly) => poly.map((loop) => loop.map(([p, q]) => [p * Math.cos(a) - q * Math.sin(a) + x, p * Math.sin(a) + q * Math.cos(a) + y])));
    };
    assert.ok(combine('union', one(), one(), one(), one()).length);
  }
});

const note = (id, text, more = {}) => ({ id, who: 'Ada', at: 1766700000, text, ...more });
test('comments, locks and sign-off travel in the link', () => {
  const base = { model: 'gate', sizes: startSizes(findModel('gate')), units: 1, id: 'abcd1234', notes: [note('n001', 'Make this 50mm lower. Ẹ kú iṣẹ́', { view: 'front', x: 300, y: 900, re: [{ who: 'Bola', at: 1766700100, text: 'Done' }] })], locked: ['Bar~1'], edits: { items: [], gone: ['Bar~2'] } };
  const spec = { ...base, ok: { who: 'Ada', at: 1766700200, key: printOf(designOf(base)) } };
  const back = fromQuery(new URLSearchParams(toQuery(spec)));
  assert.deepEqual(back.notes, spec.notes);
  assert.deepEqual(back.locked, spec.locked);
  assert.ok(approved(back));
  assert.ok(!approved({ ...back, sizes: { ...back.sizes, width: 2500 } }), 'a change ends the approval');
  assert.ok(approved({ ...back, notes: [], name: 'Front gate' }), 'a comment or a name does not');
  assert.equal(toQuery(back), toQuery(spec));
});
test('damaged or hostile links give a plain drawing, never an error', () => {
  for (const z of ['x', '!!!!', 'eJw', 'A'.repeat(5000)]) assert.equal(fromQuery(new URLSearchParams({ part: 'gate', z })).model, 'gate');
  const bad = { model: 'gate', sizes: startSizes(findModel('gate')), units: 1, notes: [{ id: '<b>', who: 'x', at: 1766700000, text: 'x' }, { id: 'good1', who: 'x', at: 'x', text: 'x' }, null, note('good2', 'y'.repeat(9000), { x: 1e9, y: 0, view: 'front' })] };
  const got = fromQuery(new URLSearchParams(toQuery(bad))).notes;
  assert.equal(got.length, 1);
  assert.equal(got[0].text.length, 500);
  assert.equal(got[0].view, undefined);
});
test('links from before still open', () => {
  const by = Buffer.from(JSON.stringify({ gone: ['Bar~1'], moved: {}, items: [] })).toString('base64url');
  assert.deepEqual(fromQuery(new URLSearchParams({ part: 'gate', by })).edits.gone, ['Bar~1']);
});
test('two copies of the comments come together without losing any', () => {
  const both = mergeNotes([note('a001', 'one', { re: [{ who: 'B', at: 1766700005, text: 'r1' }] }), note('b001', 'two')], [note('a001', 'one', { done: true, re: [{ who: 'C', at: 1766700004, text: 'r2' }] }), note('c001', 'three')]);
  assert.equal(both.length, 3);
  assert.equal(both.find((one) => one.id === 'a001').re.length, 2);
  assert.ok(both.find((one) => one.id === 'a001').done);
});
test('pieces line up, and lift out into another drawing', () => {
  const at = (id, x, y, w) => ({ id, type: 'shape', shape: 'square', view: 'front', x, y, z: 0, w, h: 40, t: 5 });
  const own = findModel('own');
  const edits = { items: [at('+1', 100, 100, 60), at('+2', 400, 300, 100)] };
  const show = (some) => draw(own, startSizes(own), 1, undefined, some);
  const left = align(edits, show(edits), ['+1', '+2'], 'front', 'left');
  assert.deepEqual(left.items.map((item) => item.x - item.w / 2), [70, 70]);
  const top = align(edits, show(edits), ['+1', '+2'], 'front', 'top');
  assert.deepEqual(top.items.map((item) => item.y), [300, 300]);
  const things = lift({}, draw(findModel('gate'), startSizes(findModel('gate')), 1), ['Bar~1']);
  const put = putDown(edits, things);
  assert.equal(put.edits.items.length, 3);
  assert.equal(new Set(put.edits.items.map((item) => item.id)).size, 3);
});
test('a drawing file opens again, and other files are turned away', () => {
  const link = toQuery({ model: 'gate', sizes: startSizes(findModel('gate')), units: 2 });
  assert.equal(fromFile(toFile(link, [{ at: 1, name: 'First', link }])).link, link);
  for (const text of ['', '{}', 'null', '[]', '<svg/>', '{"app":"Qutlas drawing"}']) assert.equal(fromFile(text), null);
});

test('materials swap through the whole drawing, and only plain steel is priced', () => {
  const model = findModel('table');
  const sizes = startSizes(model);
  const made = (some) => draw(model, sizes, 1, undefined, some);
  const plain = made({});
  const kg = (drawing) => drawing.pieces.reduce((sum, piece) => sum + piece.kg * piece.quantity, 0);
  const light = made({ made: { steel: 'aluminium' } });
  const frame = (drawing) => drawing.pieces.filter((piece) => piece.material !== 'wood').reduce((sum, piece) => sum + piece.kg * piece.quantity, 0);
  assert.ok(Math.abs(frame(light) / frame(plain) - 2700 / 7850) < 1e-9);
  assert.ok(light.pieces.every((piece) => !piece.line));
  assert.ok(light.pieces.some((piece) => /^Aluminium tube 40 x 40 x 2mm/.test(piece.size)));
  const stone = made({ made: { wood: 'granite', thick: 30 } });
  assert.ok(stone.pieces.some((piece) => piece.material === 'granite' && piece.thickness === 30));
  assert.equal(stone.span[1], plain.span[1], 'the height asked for is still the height');
  assert.ok(kg(stone) > kg(plain) * 2);
  assert.ok(made({ made: { steel: 'hardwood' } }).solids.every((solid) => !solid.hollow));
  // One metre of 40 x 40 x 2 tube, by hand: (40 x 40 - 36 x 36) x 1000 x 7850 / 1e9.
  const bar = draw(findModel('own'), startSizes(findModel('own')), 1, undefined, { items: [{ id: '+1', type: 'bar', view: 'front', x: 500, y: 20, z: 20, length: 1000, size: 40 }] });
  assert.ok(Math.abs(bar.pieces[0].kg - 2.3864) < 0.001);
});
test('only metal is folded, and a timber frame keeps its metal plates', () => {
  const bracket = findModel('bracket');
  assert.equal(draw(bracket, startSizes(bracket), 1, undefined, { made: { steel: 'granite' } }).pieces[0].material, 'steel');
  assert.equal(draw(bracket, startSizes(bracket), 1, undefined, { made: { steel: 'stainless' } }).pieces[0].material, 'stainless');
  const railing = findModel('railing');
  const used = draw(railing, startSizes(railing), 1, undefined, { made: { steel: 'hardwood' } }).pieces;
  assert.ok(used.some((piece) => piece.material === 'hardwood') && used.some((piece) => piece.material === 'steel' && piece.flat));
});
test('every design draws in every material offered for it', () => {
  for (const model of models) for (const group of ['steel', 'wood']) for (const id of choices(model.id, group)) {
    const drawing = draw(model, startSizes(model), 1, undefined, { made: { [group]: id } });
    for (const piece of drawing.pieces) assert.ok(piece.kg > 0 && Number.isFinite(piece.kg), `${model.id} ${id} ${piece.label}`);
    if (drawing.solids.length) assert.ok(!/NaN|undefined/.test(cutListCsv(drawing.pieces) + cuttingFile(drawing.pieces)));
    sheetPlans(drawing.pieces);
  }
});
test('a pattern keeps its distance from edges and holes', () => {
  const plate = findModel('plate');
  const sizes = { ...startSizes(plate), length: 400, width: 300, thickness: 5 };
  for (const shape of ['circle', 'hexagon', 'diamond', 'square']) {
    const fill = { shape, size: 20, gap: 10, edge: 15 };
    const [piece] = draw(plate, sizes, 1, undefined, { moved: { 'Plate~1': { fill } } }).pieces;
    const loops = shape === 'circle' ? piece.flat.holes.map((hole) => [[hole.x - hole.d / 2, hole.y], [hole.x + hole.d / 2, hole.y], [hole.x, hole.y - hole.d / 2], [hole.x, hole.y + hole.d / 2]]) : piece.flat.loops.slice(1);
    assert.ok(loops.length > 50, `${shape} ${loops.length}`);
    const made = shape === 'circle' ? piece.flat.holes.filter((hole) => hole.d === 20) : loops;
    if (shape === 'circle') for (const a of made) for (const b of made) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 29.9);
    for (const [x, y] of (shape === 'circle' ? made.map((hole) => [hole.x, hole.y]) : loops.flat())) assert.ok(x >= 14.9 && x <= 285.1 && y >= 14.9 && y <= 385.1, `${shape} ${x},${y}`);
    assert.ok(piece.open > 0.1 && piece.open < 0.6);
    assert.ok(piece.kg < 0.4 * 0.3 * 0.005 * 7850);
  }
  const none = draw(plate, sizes, 1, undefined, { moved: { 'Plate~1': { fill: { shape: 'circle', size: 5, gap: 3, edge: 5 } } } });
  assert.ok(none.checks.some((check) => check.includes('no room')));
});
test('materials and patterns travel in the link, and nonsense does not', () => {
  const spec = (edits) => ({ model: 'table', sizes: startSizes(findModel('table')), units: 1, edits });
  const back = (edits) => fromQuery(new URLSearchParams(toQuery(spec(edits)))).edits;
  assert.deepEqual(back({ made: { steel: 'stainless', wood: 'granite', thick: 30 } }).made, { steel: 'stainless', wood: 'granite', thick: 30 });
  assert.equal(back({ made: { steel: 'cheese' } })?.made, undefined);
  assert.equal(back({ moved: { 'Top~1': { m: 'constructor' } } }).moved['Top~1'], undefined);
  assert.deepEqual(back({ moved: { 'Top~1': { m: 'plywood', fill: { shape: 'hexagon', size: 30, gap: 12, edge: 20 } } } }).moved['Top~1'].fill.size, 30);
});
test('materials can be asked for in words', () => {
  const made = (words, now) => { const got = readRequest(words, now); assert.equal(got.kind, 'drawn', words); return got.spec.edits?.made; };
  assert.deepEqual(made('stainless steel gate 3m'), { steel: 'stainless' });
  assert.deepEqual(made('table with a granite top'), { wood: 'granite' });
  assert.deepEqual(made('wooden table 1.2m'), { steel: 'hardwood', wood: 'hardwood' });
  assert.deepEqual(made('hardwood railing 3m'), { steel: 'hardwood' });
  assert.deepEqual(made('plywood cabinet'), { wood: 'plywood' });
  assert.equal(made('table with a wooden top'), undefined);
  assert.deepEqual(made('make it aluminium', readRequest('gate 3m').spec), { steel: 'aluminium' });
});

const sides = ({ points, triangles }) => Array.from({ length: triangles.length / 3 }, (_, i) => [0, 1, 2].map((k) => { const at = triangles[i * 3 + k] * 3; return points.slice(at, at + 3); }));
const volume = (mesh) => sides(mesh).reduce((sum, [p, q, r]) => sum + (p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6, 0);
const closed = ({ triangles }) => { const edges = new Map(); triangles.forEach((a, i) => { const key = `${a},${triangles[i % 3 === 2 ? i - 2 : i + 1]}`; edges.set(key, (edges.get(key) ?? 0) + 1); }); return [...edges].every(([key, n]) => edges.get(key.split(',').reverse().join()) === n); };

test('every ready design joins into one closed solid, and no two of its pieces take up the same space', async () => {
  assert.equal(await loadKernel(), true);
  for (const model of models.filter((one) => one.id !== 'own')) {
    const drawing = draw(model, startSizes(model), 1);
    const one = joined(drawing);
    assert.ok(one && closed(one) && volume(one) > 0, model.id);
    assert.deepEqual(fitOf(drawing), { clashes: [], apart: [], gone: [] }, model.id);
  }
});

test('the kernel finds pieces that run into each other, and leaves ones that only touch', async () => {
  await loadKernel();
  const own = findModel('own');
  const box = { kind: 'box', x: 0, y: 0, w: 800, h: 600 };
  const frame = addSketch({}, 'front', box, 'bar', 40, 20).edits;
  assert.deepEqual(fitOf(draw(own, startSizes(own), 1, undefined, frame)).clashes, []);
  const through = addSketch(frame, 'front', box, 'plate', 40, 20).edits;
  assert.equal(fitOf(draw(own, startSizes(own), 1, undefined, through)).clashes.length, 4);
});

test('a shape cuts right through a bar, in the list, the weight, the link and the 3D file', async () => {
  await loadKernel();
  const gate = findModel('gate');
  const sizes = startSizes(gate);
  const plain = draw(gate, sizes, 1);
  const { edits } = addThing({}, plain, 'front', { type: 'shape', shape: 'circle', cut: true });
  const cut = draw(gate, sizes, 1, undefined, edits);
  const [piece] = cut.pieces.filter((one) => one.bar);
  assert.match(piece.size, /25mm hole through it, \d+mm from one end/);
  assert.equal(piece.line, undefined); // the page has no price for it, so the team does
  assert.deepEqual(cut.missed, []);
  const [solid] = cut.solids.filter((one) => one.bites);
  const before = volume(carved({ ...solid, bites: undefined }));
  const after = carved(solid);
  assert.ok(closed(after));
  assert.ok(Math.abs(before - volume(after) - 2 * 2 * Math.PI * 12.5 ** 2) < 20); // both walls of 2mm
  assert.equal(barPlans(cut.pieces).flatMap((plan) => plan.bars.flatMap((bar) => bar.cuts)).length, barPlans(plain.pieces).flatMap((plan) => plan.bars.flatMap((bar) => bar.cuts)).length);
  assert.doesNotMatch(stepFile(cut, 'x', new Date(0)), /NaN|undefined/);
  const back = fromQuery(new URLSearchParams(toQuery({ model: 'gate', sizes, units: 1, edits })));
  assert.deepEqual(draw(gate, back.sizes, 1, undefined, back.edits).pieces, cut.pieces);
  const across = { items: [{ ...edits.items[0], shape: 'square', w: 90, h: 30 }] };
  assert.equal(fitOf(draw(gate, sizes, 1, undefined, across)).apart.length, 1);
  const all = draw(gate, sizes, 1, undefined, { items: [{ ...edits.items[0], shape: 'square', w: 90, h: 9000 }] });
  assert.ok(fitOf(all).gone.length && !fitOf(all).apart.some((one) => fitOf(all).gone.includes(one)));
  assert.doesNotMatch(stepFile(all, 'x', new Date(0)), /NaN|undefined/);
  assert.ok(closed(joined(all)));
  assert.equal(draw(gate, sizes, 1, undefined, { items: [{ ...edits.items[0], x: 240, y: 200 }] }).missed.length, 1);
});

test('a cabinet is as wide as asked', () => { for (const width of [600, 900, 1400]) assert.equal(draw(findModel('cabinet'), { ...startSizes(findModel('cabinet')), width }, 1).span[0], width); });

test('curves are found and go out as true arcs, corners stay corners', () => {
  const circle = shapeOutline({ shape: 'circle', w: 100, h: 100 }).flat()[0];
  const round = stretches(plainLoop(circle));
  assert.equal(round.length, 2);
  for (const { arc } of round) assert.ok(Math.abs(arc.r - 50) < 1e-6 && Math.abs(Math.abs(arc.sweep) - Math.PI) < 1e-6);
  assert.equal(stretches(plainLoop(shapeOutline({ shape: 'square', w: 200, h: 100, corner: 20 }).flat()[0])).length, 8);
  for (const shape of ['square', 'diamond', 'triangle', 'hexagon', 'star', 'cross']) assert.ok(stretches(plainLoop(shapeOutline({ shape, w: 80, h: 80 }).flat()[0])).every(({ arc }) => !arc), shape);
  const gate = findModel('gate');
  const sizes = startSizes(gate);
  const step = stepFile(draw(gate, sizes, 1, undefined, addThing({}, draw(gate, sizes, 1), 'front', { type: 'shape', shape: 'circle', cut: true }).edits), 'x', new Date(0));
  assert.equal((step.match(/CYLINDRICAL_SURFACE/g) ?? []).length, 4); // two walls, two halves each
});

test('holes stay in a plate that is made smaller by hand', () => {
  const plate = findModel('plate');
  const start = startSizes(plate);
  for (const w of [120, 260, 700]) for (const { flat } of draw(plate, start, 1, undefined, setMove({}, 'Plate~1', { w, h: 150 })).pieces) for (const hole of flat.holes) assert.ok(hole.x > hole.d / 2 && hole.y > hole.d / 2 && hole.x < flat.width - hole.d / 2 && hole.y < flat.height - hole.d / 2, `${w}`);
});

const near = (got, want, by, words) => assert.ok(Math.abs(got / want - 1) < by, `${words}: ${got} against ${want}`);
const box = ([w, h, d]) => { const p = [[0, 0, 0], [w, 0, 0], [w, h, 0], [0, h, 0], [0, 0, d], [w, 0, d], [w, h, d], [0, h, d]]; return [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]].map((t) => t.map((i) => p[i])); };

test('a broken 3D file is closed up, whatever is wrong with it', () => {
  const whole = box([60, 40, 20]);
  const cases = { whole, 'a side missing': whole.slice(2), 'one triangle missing': whole.slice(1), 'inside out': whole.map(([a, b, c]) => [a, c, b]), 'some turned over': whole.map(([a, b, c], i) => (i % 4 ? [a, b, c] : [a, c, b])), doubled: [...whole, ...whole] };
  for (const [name, list] of Object.entries(cases)) { const made = mend(list.flat(2)); assert.ok(made && closed(made), name); near(volume(made), 48000, 1e-6, name); }
  assert.equal(mend(whole.slice(2).flat(2)).gaps, 1);
  assert.equal(mend([]), null);
  assert.equal(mend(whole.slice(0, 1).flat(2)), null);
  assert.equal(mend(Array.from({ length: 90 }, () => NaN)), null);
});

test('an STL is read, measured and closed', async () => {
  await loadKernel();
  const list = box([60, 40, 20]).slice(1);
  const file = new DataView(new ArrayBuffer(84 + list.length * 50));
  file.setUint32(80, list.length, true);
  list.forEach((triangle, i) => triangle.flat().forEach((n, k) => file.setFloat32(96 + i * 50 + k * 4, n, true)));
  const words = new TextEncoder().encode(`solid x\n${list.map((t) => `facet normal 0 0 0\nouter loop\n${t.map((p) => `vertex ${p.join(' ')}`).join('\n')}\nendloop\nendfacet`).join('\n')}\nendsolid`);
  for (const bytes of [file.buffer, words.buffer]) { const found = checkFile(bytes); assert.deepEqual(found.span.map(Math.round), [60, 40, 20]); near(found.cm3, 48, 1e-5, 'volume'); assert.equal(found.gaps, 1); }
  assert.equal(checkFile(new TextEncoder().encode('not a shape at all, only some words').buffer), null);
});

test('edges round the way a router cuts them, and only where there is room', async () => {
  await loadKernel();
  const plate = findModel('plate');
  const sizes = { ...startSizes(plate), length: 300, width: 200, thickness: 10, holes: 0 };
  const made = (move) => draw(plate, sizes, 1, undefined, setMove({}, 'Plate~1', move));
  const drawing = made({ ease: 3 });
  // Added up in thin layers, each one smaller by the curve.
  let sum = 0;
  for (let i = 0; i < 3000; i += 1) { const by = 3 - Math.sqrt(9 - (3 - (i + 0.5) / 1000) ** 2); sum += ((300 - 2 * by) * (200 - 2 * by)) / 1000; }
  const solid = carved(drawing.solids[0]);
  assert.ok(closed(solid));
  near(volume(solid), 2 * sum + 300 * 200 * 4, 3e-4, 'volume');
  const [piece] = drawing.pieces;
  assert.match(piece.size, /edges rounded 3mm/);
  assert.equal(piece.line, undefined);
  near(piece.kg, (volume(solid) * 7850) / 1e9, 2e-3, 'weight');
  assert.match(made({ ease: 5 }).pieces[0].size, /edges fully rounded/);
  assert.match(made({ ease: 5, w: 22, h: 9 }).checks.join(), /too narrow/);
  const back = fromQuery(new URLSearchParams(toQuery({ model: 'plate', sizes, units: 1, edits: setMove({}, 'Plate~1', { ease: 3 }) })));
  assert.equal(back.edits.moved['Plate~1'].ease, 3);
});

test('thousands of holes stay quick, and a tube shorter than it is wide is still open along its run', async () => {
  await loadKernel();
  const n = 50;
  const holes = Array.from({ length: n * n }, (_, i) => ({ x: 5 + 10 * (i % n), y: 5 + 10 * Math.floor(i / n), d: 6 }));
  const start = performance.now();
  const made = carved({ label: 'x', material: 'steel', at: [0, 0, 0], u: [500, 0, 0], v: [0, 500, 0], w: [0, 0, 5], holes });
  assert.ok(performance.now() - start < 20000);
  near(volume(made), 500 * 500 * 5 - n * n * Math.PI * 9 * 5, 2e-3, 'volume');
  near(volume(carved({ label: 'x', material: 'steel', hollow: 2, at: [0, 0, 0], u: [50, 0, 0], v: [0, 20, 0], w: [0, 0, 50] })), (50 ** 2 - 46 ** 2) * 20, 1e-6, 'short tube');
});

test('a bracket or a stand asked to hold a weight is drawn holding it', () => {
  for (const words of ['bracket for 20kg', 'Bracket 150mm for 50kg', 'bracket for 100kg', 'bracket 300mm for 80kg', 'stand for 100kg', 'steel stand 600x400x500 for 100kg', 'platform to hold 200kg']) {
    const { kind, spec } = readRequest(words);
    assert.equal(kind, 'drawn', words);
    assert.ok(holds(findModel(spec.model), spec.sizes).kg >= spec.load, words);
  }
  assert.equal(readRequest('bracket 50mm wide for 80kg').spec.sizes.width, 50, 'a width that was asked for is kept');
});

test('a 3D file becomes a piece that can be worked on like any other', async () => {
  assert.ok(await loadKernel());
  const { broughtOf, heldFor, hold, nameOfSkin } = await import('../app/lib/draw/brought.ts');
  const { grown } = await import('../app/lib/draw/craft.ts');
  // An L, 60 wide, 20 deep and 40 tall on its z, with a 20 thick foot: 32 cm3, well away from nothing.
  const l = [[0, 0], [60, 0], [60, 20], [20, 20], [20, 40], [0, 40]];
  const at = ([x, z], y) => [x + 500, y + 300, z + 100];
  const sides = [];
  l.forEach((p, i) => { const q = l[(i + 1) % 6]; sides.push([at(p, 0), at(q, 0), at(q, 20)], [at(p, 0), at(q, 20), at(p, 20)]); });
  for (const y of [0, 20]) for (const [a, b, c] of [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5]]) sides.push(y ? [at(l[a], y), at(l[c], y), at(l[b], y)] : [at(l[a], y), at(l[b], y), at(l[c], y)]);
  const words = `solid l\n${sides.map((side) => `facet normal 0 0 0\nouter loop\n${side.map((p) => `vertex ${p.join(' ')}`).join('\n')}\nendloop\nendfacet`).join('\n')}\nendsolid`;
  const came = bringFile(new TextEncoder().encode(words).buffer);
  assert.deepEqual(came.part.span.map(Math.round), [60, 40, 20]); // it stands up, its height is the height
  near(came.part.mm3, 32000, 1e-5, 'volume');
  const file = nameOfSkin(came.part);
  const item = { type: 'form', form: 'file', file, view: 'front', x: 30, y: 20, z: 10, w: 60, h: 40, t: 20, p: { w: 60, h: 40, deep: 20, flip: 0 } };
  const made = putDown({}, [item, { type: 'shape', shape: 'circle', view: 'front', cut: true, x: 10, y: 30, z: 10, w: 8, h: 8, t: 5 }]);
  const own = findModel('own');
  const drawn = (edits) => draw(own, startSizes(own), 1, undefined, edits);
  // Without its shape it is a box of the same size that says so.
  const bare = drawn(made.edits);
  assert.ok(bare.checks.some((one) => one.includes('Ask for the Qutlas file')));
  hold({ [file]: came.part });
  const now = drawn(made.edits);
  assert.ok(!now.checks.some((one) => one.includes('Ask for the Qutlas file')));
  const cm3 = (drawing) => { const { points: p, triangles: t } = joined(drawing); let sum = 0; for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => [...p.slice(t[i + k] * 3, t[i + k] * 3 + 3)]); sum += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; } return Math.abs(sum) / 1000; };
  near(cm3(now), 32 - Math.PI * 16 * 20 / 1000, 0.002, 'a hole through it');
  // Stretched, turned over, and opened again from its link.
  const [piece] = made.edits.items;
  near(cm3(drawn({ items: [grown(piece, 120, 40)] })), 64, 1e-4, 'twice as wide');
  near(cm3(drawn({ items: [{ ...piece, p: { ...piece.p, flip: 1 } }] })), 32, 1e-4, 'in a mirror');
  const back = fromQuery(new URLSearchParams(toQuery({ model: 'own', sizes: startSizes(own), units: 1, edits: made.edits })));
  assert.equal(back.edits.items[0].file, file);
  for (const wrong of [{ file: '../x' }, { file: undefined }, { p: { w: 60, h: 40, deep: 0, flip: 0 } }]) assert.equal(fromQuery(new URLSearchParams(toQuery({ model: 'own', sizes: startSizes(own), units: 1, edits: { items: [{ ...piece, ...wrong }] } }))).edits?.items?.length ?? 0, 0);
  // A saved file carries the shape.
  const saved = fromFile(toFile('part=own', [], heldFor(made.edits)));
  assert.equal(saved.parts[file].faces.length, broughtOf(file).faces.length);
  near(saved.parts[file].mm3, 32000, 1e-4, 'kept volume');
  // Two alike are one line, two of it.
  const two = drawn(putDown({}, [item, { ...item, x: 200 }]).edits);
  assert.equal(two.pieces.length, 1);
  assert.equal(two.pieces[0].quantity, 2);
});
