import assert from 'node:assert/strict';
import test from 'node:test';
import { cuttingFile, cutListCsv, drawingPages, pdf } from '../app/lib/draw/files.ts';
import { draw, findModel, models, startSizes } from '../app/lib/draw/models.ts';
import { readRequest } from '../app/lib/draw/read.ts';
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
  assert.match(read('table to hold 200kg').notes[0], /Not yet checked for 200kg/);
  assert.match(read('stainless box 300x200x100').notes[0], /not stainless/);
});

test('every part at every limit can be cut, with holes inside it', () => {
  for (const model of models) for (let i = 0; i < 400; i += 1) {
    const sizes = Object.fromEntries(model.params.map((param, index) => { const step = (i * 7 + index * 13 + ((i * (index + 3)) % 11)) % 5; return [param.key, param.choices ? param.choices[(i + index) % param.choices.length] : param.min + ((param.max - param.min) * step) / 4]; }));
    for (const piece of draw(model, sizes, 1 + (i % 3)).pieces) {
      if (piece.line) assert.deepEqual(lineErrors(piece.line), [], `${model.id} ${piece.label} ${JSON.stringify(sizes)}`);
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
  assert.equal(file.match(/\/Type \/Page /g).length, 3);
});
