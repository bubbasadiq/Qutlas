import { readRequest } from '../app/lib/draw/read.ts';
// Pipe and sections, bending, folding, edges, rules, commands and the files they end up in.
import assert from 'node:assert/strict';
import test from 'node:test';
import { bendable, bolt, capEnd, extend, follow, joinBars, newForm, nodesIn, offsetShape, setPath, spinShape, split, tabs, wrap } from '../app/lib/draw/craft.ts';
import { apart, fromDxf } from '../app/lib/draw/dxf.ts';
import { putDown, remove, setItem } from '../app/lib/draw/edit.ts';
import { cutListCsv, cuttingFile, drawingPages, pdf } from '../app/lib/draw/files.ts';
import { flatten, raise } from '../app/lib/draw/flat.ts';
import { along, blend, flatRoll, folded, formStart, round, spin, volumeOf } from '../app/lib/draw/forms.ts';
import { carved, crossOf, fitOf, joined, loadKernel, swingOf } from '../app/lib/draw/kernel.ts';
import { fromQuery, rounded, toQuery } from '../app/lib/draw/link.ts';
import { draw, findModel, leaning, startSizes, worldAt } from '../app/lib/draw/models.ts';
import { put } from '../app/lib/draw/more.ts';
import { fitted, loopsOf, nodesOf, offset, setBow, setCorner, smoothed } from '../app/lib/draw/outline.ts';
import { applyRules, tie } from '../app/lib/draw/rules.ts';
import { kinds, profileOf } from '../app/lib/draw/section.ts';
import { areaOf } from '../app/lib/draw/shapes.ts';
import { crossPages, makingPages, patternPages } from '../app/lib/draw/sheets.ts';
import { stepFile } from '../app/lib/draw/step.ts';
import { stuff } from '../app/lib/draw/stuff.ts';
import { sum } from '../app/lib/draw/sums.ts';
import { typed } from '../app/lib/draw/typed.ts';
import { sections } from '../app/lib/steel.ts';

await loadKernel();
const own = findModel('own');
const make = (edits, deep = 0) => draw(own, { ...startSizes(own), deep }, 1, undefined, edits);
const near = (a, b, by = 0.01) => assert.ok(Math.abs(a - b) <= Math.abs(b) * by + 1e-9, `${a} is not within ${by * 100}% of ${b}`);
const pipe = (id, [x1, y1], [x2, y2], more = {}) => ({ type: 'bar', id, view: 'front', z: 25, size: 48.3, section: 'pipe-48.3x2.5', join: true, x: (x1 + x2) / 2, y: (y1 + y2) / 2, length: Math.hypot(x2 - x1, y2 - y1), turn: (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI, ...more });
const plate = (id, more = {}) => ({ type: 'shape', id, view: 'front', shape: 'square', x: 200, y: 150, z: 2.5, w: 300, h: 200, t: 5, ...more });
const frame = { items: [pipe('+1', [0, 0], [0, 900]), pipe('+2', [1500, 0], [1500, 900]), pipe('+3', [0, 900], [1500, 900]), pipe('+4', [0, 450], [1500, 450])] };

test('every section is real, and the steel page has a price for each it lists', () => {
  for (const { sizes } of Object.values(kinds)) for (const id of sizes) { const one = profileOf(id); assert.ok(one && one.area > 0, id); }
  for (const { id, kgPerM } of sections) near(profileOf(id).area * 0.00785, kgPerM, 0.035);
  for (const bad of ['', 'pipe', 'pipe-10x9', 'tube-0x0x0', 'pipe-1e9x1', '__proto__', 'constructor-1']) assert.equal(profileOf(bad), null, bad);
});

test('pipe meets pipe cleanly, cut to sit on it, with nothing left over', () => {
  const drawing = make(frame);
  const rail = drawing.pieces.find((piece) => piece.ends);
  assert.match(rail.size, /both ends shaped to sit on 48\.3mm pipe/);
  assert.equal(rail.ends.length, 2);
  assert.equal(rail.line, undefined, 'shaped ends are not on the price list');
  assert.equal(drawing.pieces.filter((piece) => piece.line).length, 2);
  assert.deepEqual(fitOf(drawing), { clashes: [], apart: [], gone: [] });
  assert.ok(joined(drawing));
  assert.match(stepFile(drawing, 'Rail', new Date(0)), /MANIFOLD_SOLID_BREP\('Rail'/);
  assert.deepEqual(fitOf(make(frame, 600)).clashes, [], 'and front to back');
});

test('what is bent, rolled, folded, turned or tapered is a closed solid of the right size', () => {
  const { area, loops } = profileOf('pipe-48.3x2.5');
  const bent = along([[0, 0], [500, 0], [500, 400]], 100, loops);
  near(bent.length, 900 - 200 + (Math.PI / 2) * 100, 1e-6);
  near(volumeOf(bent.made), area * bent.length, 0.01);
  near(volumeOf(round(600, 360, loops).made), area * Math.PI * 600, 0.01);
  near(volumeOf(blend({ w: 100, h: 100, w2: 0, h2: 0, long: 200, t: 0, a: 0, b: 0 })), (Math.PI * 2500 * 200) / 3, 0.01);
  near(volumeOf(spin([[-50, 0], [50, 0], [50, 100], [-50, 100]], 360)), Math.PI * 2500 * 100, 0.01);
  near(folded([50, 100, 50], [90, 90], 2).flat, 192.8, 0.001);
  near(flatRoll(100, 360, 2), Math.PI * 101.6, 0.001);
  for (const form of Object.keys(formStart)) {
    const drawing = make(putDown({}, [newForm(form, 'front', 0, 0, 0)]).edits);
    assert.ok(drawing.solids.length && drawing.pieces.length === 1, form);
    for (const solid of drawing.solids) assert.ok(carved(solid), `${form} is not closed`);
  }
});

test('a flat pattern says where each fold goes, how far and which way', () => {
  const drawing = make(putDown({}, [newForm('fold', 'front', 0, 0, 0, { runs: [40, 80, 30], turns: [90, -45] })]).edits);
  const { flat, line, size } = drawing.pieces[0];
  assert.deepEqual(flat.angles.map(Math.round), [90, -45]);
  assert.equal(line, undefined, 'only square folds are on the price list');
  assert.match(size, /to 90 and 45 degrees/);
  assert.match(cuttingFile(drawing.pieces), /BEND/);
});

test('pieces can be wrapped, capped, bolted, split, joined, bent and run on', () => {
  const drawing = make(frame);
  for (const kind of ['sleeve', 'saddle', 'clamp']) assert.deepEqual(fitOf(make(wrap(frame, drawing, '+3', kind).edits)).clashes, [], kind);
  const based = capEnd(frame, drawing, '+2', 0, 'plate');
  assert.match(make(based.edits).pieces.find((piece) => piece.label === 'Rectangle').size, /4 holes of 11mm/);
  const two = { items: [plate('+1'), plate('+2', { z: 7.5 })] };
  const held = make(bolt(two, make(two), 'front', 200, 150, 10).edits);
  assert.match(held.pieces.map((piece) => piece.size).join(), /1 hole of 11mm.*M10 x 25mm with nut, bought in/);
  const bars = { items: [pipe('+1', [0, 0], [1000, 0], { join: false }), pipe('+2', [800, 300], [800, 700], { join: false })] };
  const cut = split(bars, make(bars), '+1', 300, 0);
  assert.deepEqual(cut.edits.items.map((item) => item.length), [300, 400, 700]);
  assert.equal(joinBars(cut.edits, make(cut.edits), cut.ids).edits.items.find((item) => item.id === '+1').length, 1000);
  assert.equal(extend(bars, make(bars), '+2', [800, 300]).edits.items[1].length, 700);
  assert.match(make(bendable(bars, make(bars), '+1', 45, 150).edits).pieces.map((piece) => piece.size).join(), /1 bend of 45 degrees, 150mm radius/);
});

test('an edge can be curved, rounded, cut, smoothed, tabbed and offset', () => {
  const square = nodesOf([[0, 0], [200, 0], [200, 100], [0, 100]], 200, 100);
  const area = (path) => areaOf(loopsOf(path, 200, 100)[0]);
  near(area(setCorner([square], null, 20)), 20000 - (4 - Math.PI) * 400, 0.001);
  near(area(setCorner([square], null, -10)), 20000 - 200, 1e-6);
  assert.ok(area(setBow([square], { loop: 0, at: 0 }, 0.3)) > 20000);
  assert.ok(area(smoothed([square], 200, 100)) < 20000);
  near(Math.abs(areaOf(offset([[0, 0], [200, 0], [200, 100], [0, 100]], 5))), 210 * 110, 1e-6);
  const edits = { items: [plate('+1')] };
  assert.equal(tabs(edits, '+1', { loop: 0, at: 0 }, 3, 10).items[0].h, 210);
  assert.equal(offsetShape(edits, '+1', 10).edits.items[1].w, 320);
  assert.ok(make(spinShape(edits, '+1').edits).solids[0].made);
  // A corner pulled out moves nothing else.
  const pulled = setPath(edits, '+1', nodesIn(edits.items[0]).map((nodes) => nodes.map((node, i) => (i === 2 ? [1.1, 1, 0, 0] : node)))).items[0];
  assert.deepEqual([pulled.w, pulled.x], [330, 215]);
  const circle = Array.from({ length: 400 }, (_, i) => [50 + 50 * Math.cos((i * Math.PI) / 200), 50 + 50 * Math.sin((i * Math.PI) / 200)]);
  const few = fitted(circle, 100, 100);
  assert.ok(few.length < 6);
  near(areaOf(loopsOf([few], 100, 100)[0]), Math.PI * 2500, 0.002);
});

test('pieces can be cut from each other, and hollowed out', () => {
  const solid = { items: [plate('+1', { w: 100, h: 100, t: 50, z: 25 }), plate('+2', { shape: 'circle', w: 60, h: 60, t: 60, z: 25 })] };
  const volume = (edits) => { const { points, triangles } = carved(make(edits).solids[0]); return volumeOf({ points: [...points], faces: Array.from({ length: triangles.length / 3 }, (_, i) => [...triangles.slice(i * 3, i * 3 + 3)]) }); };
  const hole = Math.PI * 900 * 50;
  near(volume(put(solid, 'ops', '+1', { op: 'cut', with: ['+2'] })), 500000 - hole, 0.005);
  near(volume(put(solid, 'ops', '+1', { op: 'keep', with: ['+2'] })), hole, 0.005);
  near(volume(put(solid, 'ops', '+1', { op: 'add', with: ['+2'] })), 500000 + Math.PI * 900 * 10, 0.005);
  assert.equal(make(put(solid, 'ops', '+1', { op: 'cut', with: ['+2'] })).pieces.length, 1, 'the cutter is not made');
  near(volume({ items: [plate('+1', { w: 100, h: 100, t: 50, z: 25, shell: 5 })] }), 500000 - 90 * 90 * 45, 0.001);
});

test('a hole and a plate can go on a sloping face', () => {
  const drawing = make({ items: [plate('+1', { tilt: [30, 0], t: 10 }), plate('+2', { on: '+1', cut: true, shape: 'circle', x: 50, y: 60, w: 20, h: 20, hole: 'countersunk' }), plate('+3', { on: '+1', shape: 'circle', x: 200, y: 100, w: 40, h: 40 })] });
  assert.match(drawing.pieces[0].size, /1 hole of 20mm, countersunk/);
  assert.equal(drawing.pieces.length, 2);
  assert.deepEqual(fitOf(drawing).clashes, []);
  assert.deepEqual(drawing.missed, []);
});

test('turning a piece in space puts every corner where it should be', () => {
  for (const view of ['front', 'side', 'top']) for (const [turn, tilt] of [[20, [30, 50]], [0, [0, 90]], [100, [-40, -90]], [0, [0, 0]]]) {
    const item = plate('+1', { view, turn, tilt });
    const a = 0.7;
    const about = [[1, 0, 0], [0, Math.cos(a), Math.sin(a)], [0, -Math.sin(a), Math.cos(a)]]; // about x
    const go = (p) => [0, 1, 2].map((i) => p[0] * about[0][i] + p[1] * about[1][i] + p[2] * about[2][i]);
    const next = { ...item, ...leaning(item, about) };
    for (const p of [[10, 0, 0], [0, 10, 0], [0, 0, 10]]) { const [o, was, now, o2] = [worldAt(item, 0, 0, 0), worldAt(item, ...p), worldAt(next, ...p), worldAt(next, 0, 0, 0)]; const want = go(was.map((n, i) => n - o[i])); now.forEach((n, i) => assert.ok(Math.abs(n - o2[i] - want[i]) < 0.01, `${view} ${turn} ${tilt}`)); }
  }
});

test('one size can follow another, and rules that chase each other are caught', () => {
  let edits = { items: [plate('+1'), plate('+2', { x: 600, w: 80, h: 80 })] };
  edits = put(put(put(edits, 'vars', 'gap', '20+5'), 'rules', '+2.w', '{+1.w}/4'), 'rules', '+2.x', '{+1.right}+gap+{+2.wide}/2');
  const { edits: done, broken } = applyRules(edits);
  assert.deepEqual([done.items[1].w, done.items[1].x, broken], [75, 412.5, []]);
  assert.deepEqual(applyRules(put(edits, 'rules', '+2.h', 'nonsense')).broken, ['+2.h']);
  assert.equal(applyRules(put(put(edits, 'rules', '+1.x', '{+2.x}+1'), 'rules', '+2.x', '{+1.x}+1')).circling, true);
  for (const kind of ['centre', 'middle', 'width', 'height', 'parallel', 'right', 'left', 'above', 'below']) { const [key, words] = tie(kind, edits.items[1], edits.items[0]); assert.deepEqual(applyRules(put({ items: edits.items }, 'rules', key, words)).broken, [], kind); }
});

test('linked copies follow the one that is changed, but stay where they are', () => {
  const before = { items: [plate('+1', { like: 'a' }), plate('+2', { like: 'a', x: 900 }), plate('+3', { x: 1500 })] };
  assert.deepEqual(follow(before, setItem(before, '+1', { w: 500 })).items.map((item) => [item.x, item.w]), [[200, 500], [900, 500], [1500, 300]]);
  assert.deepEqual(follow(before, setItem(before, '+1', { x: 0 })).items[1].x, 900);
});

test('names, notes, finishes and the rest survive a link, a file and working together', () => {
  let edits = { items: [plate('+1', { path: smoothed(nodesIn(plate('+1')), 300, 200), shape: 'own' }), pipe('+2', [0, 0], [500, 0]), putDown({}, [newForm('path', 'front', 0, 0, 0)]).edits.items[0]].map((item, i) => ({ ...item, id: `+${i + 1}` })) };
  for (const [map, key, value] of [['names', '+1', 'Kick plate'], ['notes', '+1', 'Grind flush, 2 off'], ['looks', 'all', { f: 'painted', c: '#b3261e', gloss: 0.9 }], ['groups', '+1', 'g1'], ['called', 'g1', 'Left leaf'], ['joints', 'w1', { a: '+1', b: '+2', how: 'fillet', size: 3 }], ['dims', 'd1', { view: 'front', a: [0, 0], b: [100, 0], off: 20 }], ['rules', '+1.x', '{+2.x}'], ['steps', 's1', { at: 1, ids: ['+1'] }], ['sheet', 'client', 'Someone, Ltd']]) edits = put(edits, map, key, value);
  const spec = { model: 'own', sizes: startSizes(own), units: 1, edits: rounded(edits) };
  const back = fromQuery(new URLSearchParams(toQuery(spec)));
  assert.deepEqual(back.edits.more, edits.more);
  assert.deepEqual(make(back.edits).pieces, make(spec.edits).pieces);
  assert.deepEqual(make(raise(flatten(back)).edits).pieces, make(spec.edits).pieces);
  const [first] = make(back.edits).pieces;
  assert.match(`${first.label} ${first.size}`, /Kick plate.*painted red, gloss, Grind flush/);
  assert.equal(first.line, undefined, 'a finish is priced by us');
  const left = remove(back.edits, ['+1']).more;
  assert.deepEqual([left.names, left.notes, left.joints, left.rules, left.steps, left.groups], [undefined, undefined, undefined, undefined, undefined, undefined], 'nothing is said about a piece that is gone');
});

test('nonsense in a link is dropped', () => {
  const bad = [{ type: 'form', id: '+1', view: 'front', form: 'path', x: 0, y: 0, z: 0, p: { r: 1e99 }, line: [[0, 0], [1, 1]] }, { type: 'form', id: '+2', view: 'front', form: '__proto__', x: 0, y: 0, z: 0, p: {} }, pipe('+3', [0, 0], [500, 0], { section: 'pipe-1x9' }), plate('+4', { shape: 'own', path: [[[0, 0, 9, 0], [1, 0, 0, 0], [1, 1, 0, 0]]] }), plate('+5', { tilt: ['a', 0] }), { type: 'form', id: '+6', view: 'front', form: 'roll', x: 0, y: 0, z: 0, p: { d: 100, deg: 360, long: 300 } }];
  const more = { looks: { '+1': { f: 'evil' } }, names: { __proto__: 'x', '+1': 5 }, dims: { a: { view: 'front', a: [0], b: [0, 0], off: 0 } }, steps: { a: { at: 1, ids: [] } }, junk: { a: 1 } };
  const back = fromQuery(new URLSearchParams(toQuery({ model: 'own', sizes: startSizes(own), units: 1, edits: { items: bad, more } })));
  assert.deepEqual(back.edits?.items ?? [], []);
  assert.equal(back.edits?.more, undefined);
});

test('sizes can be typed as sums and in other units', () => {
  for (const [words, unit, want] of [['sin(30)*100', 'mm', 50], ['sqrt(30*30+40*40)', 'mm', 50], ['max(10, 2in)', 'mm', 50.8], ['atan(1)', 'mm', 45], ['sin(30', 'mm', null], ['1200/2', 'mm', 600], ['3*(40+10)', 'mm', 150], ['4ft 2in', 'mm', 1270], ['1.2m', 'mm', 1200], ['3*40', 'cm', 1200], ['50+2in', 'cm', 550.8], ['40 x 3', 'mm', 120], ['-20', 'mm', -20], ['10+', 'mm', null], ['(3', 'mm', null], ['alert(1)', 'mm', null], ['1/0', 'mm', null], ['', 'mm', null]]) { const got = sum(words, unit); if (want === null) assert.equal(got, null, words); else assert.ok(Math.abs(got - want) < 1e-9, words); }
});

test('whole orders can be typed', () => {
  const does = (words) => typed(words)?.order;
  assert.deepEqual(does('pipe 48 long 1200'), { do: 'bar', section: 'pipe-48.3x2.5', long: 1200, upright: false });
  assert.deepEqual(does('tube 60x40 900 upright'), { do: 'bar', section: 'tube-60x40x2', long: 900, upright: true });
  assert.deepEqual(does('fillet 10'), { do: 'corner', by: 10 });
  assert.deepEqual(does('chamfer 5'), { do: 'corner', by: -5 });
  assert.deepEqual(does('copy 5 every 200'), { do: 'copy', count: 5, every: 200, way: 'across' });
  assert.deepEqual(does('bend 90 radius 120'), { do: 'bend', angle: 90, r: 120 });
  assert.deepEqual(does('move 100 left'), { do: 'move', x: -100, y: 0, z: 0 });
  assert.deepEqual(does('paint red'), { do: 'look', f: 'painted', c: '#b3261e' });
  assert.deepEqual(does('make it mahogany'), { do: 'made', m: 'mahogany' });
  for (const words of ['', 'pipe 48 long 99999', 'bend 400', 'copy 9999 every 1', '200mm taller', 'hello']) assert.equal(typed(words), null, words);
});

test('every material has a weight, a look and sizes it comes in', () => {
  for (const [id, one] of Object.entries(stuff)) assert.ok(one.name && one.kgPerM3 > 400 && one.sheet.length && one.tones.every((tone) => /^#[0-9a-f]{6}$/.test(tone)) && one.look.color, id);
  const { pieces } = make({ items: [pipe('+1', [0, 0], [1000, 0], { section: 'timber-50x100', m: 'mahogany', size: 50 })] });
  assert.match(pieces[0].size, /^Mahogany 50 x 100mm|^Mahogany 100 x 50mm/);
  near(pieces[0].kg, 0.05 * 0.1 * 530, 0.001);
});

test('a cutting file from another program comes back as the same shapes', () => {
  const start = make({ items: [plate('+1', { corner: 20 }), plate('+2', { shape: 'circle', w: 60, h: 60, cut: true }), plate('+3', { shape: 'heart', x: 700, w: 200 })] });
  const back = apart(fromDxf(cuttingFile(start.pieces)));
  assert.equal(back.length, 2);
  const again = make({ items: back.map((one, i) => plate(`+${i + 1}`, { shape: 'own', path: one.path, x: i * 600, w: one.w, h: one.h })) });
  again.pieces.forEach((piece, i) => near(piece.kg, start.pieces[i].kg, 0.002));
  assert.equal(fromDxf('not a drawing'), null);
  assert.equal(fromDxf(''), null);
  const lines = (list) => ['0', 'SECTION', '2', 'ENTITIES', ...list.flatMap(([a, b, c, d]) => ['0', 'LINE', '8', '0', '10', a, '20', b, '11', c, '21', d]), '0', 'ENDSEC', '0', 'EOF'].join('\n');
  assert.deepEqual(fromDxf(lines([[0, 0, 50, 0], [50, 30, 50, 0], [0, 30, 50, 30], [0, 0, 0, 30]])).path[0].length, 4, 'loose lines are joined whichever way they run');
  assert.equal(fromDxf(lines([[0, 0, 50, 0], [50, 0, 50, 30]])), null, 'an open line is not a shape');
});

test('the pages of a drawing: numbers that match the cut list, welds, steps, a cut through and full size patterns', () => {
  let edits = put(frame, 'joints', 'w1', { a: '+1', b: '+4', how: 'fillet', size: 3, run: 'round' });
  edits = put(put(edits, 'steps', 's1', { at: 1, ids: ['+1', '+2'] }), 'steps', 's2', { at: 2, ids: ['+3', '+4'], words: 'Weld it' });
  const drawing = make(edits);
  const cross = crossOf({ drawing, axis: 0, at: 750 });
  assert.equal(cross.length, 2);
  near(Math.abs(cross[0].loops.reduce((total, loop) => total + areaOf(loop), 0)), profileOf('pipe-48.3x2.5').area, 0.02);
  const making = makingPages(drawing, edits.more);
  assert.equal(making.length, 2);
  const pages = drawingPages(drawing, { title: 'Rail', about: '', date: 'today', block: { client: 'Someone', number: '7' }, more: [...crossPages([{ axis: 0, cross }]), ...making] });
  const words = pages.flat().filter((one) => one.k === 'text').map((one) => one.s).join('|');
  assert.match(words, /For Someone, No\. 7/);
  assert.match(words, /Fillet, 3mm.*all round/);
  assert.match(words, /Weld it/);
  assert.equal(pages[0].filter((one) => one.k === 'circle').length, drawing.pieces.length);
  assert.ok(pdf(pages).length > 5000);
  const pattern = patternPages(drawing.pieces);
  assert.match(JSON.stringify(pattern), /Pipe end, 48\.3 on 48\.3mm, 90 degrees/);
  assert.match(cutListCsv(drawing.pieces), /shaped to sit on/);
});

test('a door that swings says where it stops', () => {
  const drawing = make({ items: [pipe('+1', [0, 0], [0, 1000], { section: undefined, size: 40, z: 20 }), plate('+2', { x: 225, y: 500, z: 20, w: 400, h: 900 }), pipe('+3', [300, 0], [300, 1000], { section: undefined, size: 40, z: 320 })] });
  assert.equal(swingOf({ drawing, ids: ['+2'], at: [25, 0, 20], axis: 1, to: 90 }).free, 90);
  const { free, hits } = swingOf({ drawing, ids: ['+2'], at: [25, 0, 20], axis: 1, to: -90 });
  assert.ok(free > 20 && free < 60 && hits);
});

test('holes in folded sheet land in the flat pattern, and warn when too near a fold', () => {
  const fold = { type: 'form', id: '+f', form: 'fold', view: 'front', x: 0, y: 0, z: 0, w: 100, h: 60, t: 200, p: { long: 200, t: 2 }, runs: [100, 60], turns: [90] };
  const hole = (x, z, d = 10) => ({ type: 'shape', id: `+${x}h${z}`, view: 'top', shape: 'circle', x, y: z, z: -29, w: d, h: d, t: 10, cut: true });
  const own = findModel('own');
  const make = (...items) => draw(own, startSizes(own), 1, undefined, { items: [fold, ...items] });
  const plain = make().pieces[0];
  const one = make(hole(-20, 40));
  assert.equal(one.missed.length, 0);
  assert.equal(one.pieces[0].flat.holes.length, 1);
  assert.equal(one.pieces[0].flat.holes[0].d, 10);
  assert.ok(Math.abs(one.pieces[0].flat.holes[0].x - 30) < 0.2, `x ${one.pieces[0].flat.holes[0].x}`);
  assert.ok(one.pieces[0].kg < plain.kg);
  assert.equal(one.solids[0].bites.length, 1);
  assert.ok(!one.checks.some((words) => /pull out of shape/.test(words)));
  assert.ok(make(hole(40, 40)).checks.some((words) => /pull out of shape/.test(words)));
  const square = make({ ...hole(-20, 40, 20), shape: 'square' }).pieces[0].flat;
  assert.equal(square.loops.length, 2);
});

test('everyday requests are drawn as the thing that was asked for', () => {
  const name = (said) => { const got = readRequest(said); return got.kind === 'drawn' ? got.spec.name ?? got.spec.model : got.kind; };
  for (const [said, want] of [['security door 900 x 2100', 'Security door'], ['cabinet with 2 doors', 'cabinet'], ['wardrobe 3 doors', 'cabinet'], ['chair', 'Chair'], ['table for 6 chairs', 'table'], ['canopy for car park', 'Canopy'], ['roof rack for car', 'Roof rack'], ['engine mount', 'Mounting bracket'],
    ['wheelchair ramp', 'Wheelchair ramp'], ['bbq grill', 'Bbq grill'], ['window grill 1200 x 1200', 'guard'], ['stand for generator', 'table'], ['phone stand', 'Phone stand'], ['shelf bracket', 'bracket'], ['sign board', 'Sign'], ['square tube 50x50x3 6m', 'Tube'], ['2 inch pipe 3m', 'Round pipe'], ['asdfgh', 'unknown']]) assert.equal(name(said), want, said);
  assert.equal(readRequest('solar stand for 6 550w panels').spec.sizes.panels, 6);
  const fence = readRequest('fence 10m').spec;
  assert.equal(fence.units * Number(fence.edits.more.vars.width), 10000);
});
