import assert from 'node:assert/strict';
import test from 'node:test';
import { bodyOf } from '../app/lib/draw/body.ts';
import { grown, inLayers, newFree, setRibs, settled } from '../app/lib/draw/craft.ts';
import { flipOver } from '../app/lib/draw/arrange.ts';
import { freeShape, freeStarts, withRib } from '../app/lib/draw/free.ts';
import { aboutOf, fitOf, loadKernel } from '../app/lib/draw/kernel.ts';
import { fromQuery, toQuery } from '../app/lib/draw/link.ts';
import { lumpOf, blocky } from '../app/lib/draw/lump.ts';
import { snagsOf } from '../app/lib/draw/making.ts';
import { draw, findModel } from '../app/lib/draw/models.ts';
import { readRequest } from '../app/lib/draw/read.ts';
import { worldAt } from '../app/lib/draw/job.ts';

await loadKernel();
const own = findModel('own');
const drawn = (...items) => draw(own, { deep: 0, tube: 40 }, 1, undefined, { items });
const start = (name, sizes) => ({ ...newFree(name, 0, 0, sizes), id: '+1' });
const near = (got, want, within, what) => assert.ok(Math.abs(got - want) <= Math.abs(want) * within, `${what}: ${got}, should be ${want}`);
const rib = (id, at, w, h, k = 0, more = {}) => ({ id, at, w, h, k, ...more });
const shape = (ribs, p = {}) => ({ ...start('plain'), ...settled({ ...start('plain'), ribs, p: { ...start('plain').p, ...p } }) });

test('a freeform piece has the volume it should, solid, hollow and rounded', () => {
  const cm3 = (item) => aboutOf({ drawing: drawn(item), ids: [] }).cm3;
  near(cm3(shape([rib('a', [0, 0, 0], 50, 50), rib('b', [0, 200, 0], 50, 50)])), (Math.PI * 25 ** 2 * 200) / 1000, 0.004, 'round bar');
  near(cm3(shape([rib('a', [0, 0, 0], 50, 30, 1), rib('b', [0, 200, 0], 50, 30, 1)])), 300, 0.0001, 'square bar');
  near(cm3(shape([rib('a', [0, 0, 0], 50, 50), rib('b', [0, 200, 0], 50, 50)], { t: 5, base: 1 })), (Math.PI * (25 ** 2 * 200 - 20 ** 2 * 195)) / 1000, 0.006, 'cup');
  near(cm3(shape([rib('a', [0, 0, 0], 50, 50, 0, { r: 25 }), rib('b', [0, 100, 0], 50, 50, 0, { r: 25 })])), (Math.PI * 25 ** 2 * 50 + (4 / 3) * Math.PI * 25 ** 3) / 1000, 0.015, 'capsule');
  // Bent, it is as long as its line.
  const { made } = freeShape([rib('a', [0, 0, 0], 20, 20), rib('b', [29.29, 70.71, 0], 20, 20), rib('c', [100, 100, 0], 20, 20)], { t: 0 });
  assert.ok(made.faces.length > 100);
  near(cm3(shape([rib('a', [0, 0, 0], 20, 20), rib('b', [29.29, 70.71, 0], 20, 20), rib('c', [100, 100, 0], 20, 20)])), (Math.PI * 100 * Math.PI * 50) / 1000, 0.02, 'elbow');
});

test('its layers add up to it, whichever way they are stacked', () => {
  for (const name of Object.keys(freeStarts)) for (const way of [0, 1, 2]) for (const layer of [6, 18]) {
    if (name === 'duct') continue;
    const whole = settled({ ...start(name), p: { ...start(name).p, layer: 0 } });
    const cut = settled({ ...whole, p: { ...whole.p, layer, way, rod: 6 } });
    const drawing = drawn(cut);
    const { stack, mm3 } = bodyOf(cut);
    const gap = (stack.rods.length * Math.PI * 9 * 2) / 1000; // the rods fill their holes, but for a millimetre at each end
    near(aboutOf({ drawing, ids: [] }).cm3, mm3 / 1000 - gap, 0.01, `${name} ${way} ${layer}`);
    if (layer === 6) near(mm3, bodyOf(whole).mm3, 0.13, `${name} ${way} against the smooth one`);
    assert.equal(drawing.pieces.filter((piece) => piece.flat).reduce((sum, piece) => sum + piece.quantity, 0), stack.layers.length);
    assert.equal(drawing.pieces.filter((piece) => !piece.flat).reduce((sum, piece) => sum + piece.quantity, 0), stack.rods.length);
    for (const piece of drawing.pieces.filter((one) => one.flat)) assert.ok(piece.flat.loops.length && piece.thickness === layer);
  }
});

test('changing a section leaves the others where they are', () => {
  const item = { ...start('handle'), tilt: [20, 30], turn: 15 };
  const spot = (one, at) => { const { middle } = bodyOf(one); return worldAt(one, at[0] - middle[0], at[1] - middle[1], at[2] - middle[2]); };
  const before = spot(item, item.ribs[0].at);
  const ribs = item.ribs.map((one, i) => (i === 2 ? { ...one, at: [60, one.at[1], -90], w: 50 } : one));
  const [next] = setRibs({ items: [item] }, '+1', ribs).items;
  spot(next, next.ribs[0].at).forEach((n, i) => assert.ok(Math.abs(n - before[i]) < 0.05));
  const more = withRib(item.ribs, 's2');
  assert.equal(more.ribs.length, 6);
  near(bodyOf(settled({ ...item, ribs: more.ribs })).mm3, bodyOf(item).mm3, 0.02, 'one more section hardly changes it');
  const wide = grown(item, item.w * 2, item.h);
  near(wide.w, item.w * 2, 0.02, 'pulled wider');
  near(wide.h, item.h, 0.02, 'and no taller');
});

test('it comes back from a link, mirrors, and a bad link is refused', () => {
  const item = start('leg');
  const spec = { model: 'own', sizes: { deep: 0, tube: 40 }, units: 1, edits: { items: [item] } };
  const back = fromQuery(new URLSearchParams(toQuery(spec).toString())).edits.items[0];
  assert.deepEqual(back.ribs, item.ribs);
  for (const bad of [{ ribs: [] }, { ribs: [item.ribs[0]] }, { ribs: item.ribs.map((one) => ({ ...one, w: 1e9 })) }, { p: { ...item.p, way: 7 } }, { ribs: undefined }]) assert.equal(fromQuery(new URLSearchParams(toQuery({ ...spec, edits: { items: [{ ...item, ...bad }] } }).toString()))?.edits?.items?.length ?? 0, 0);
  const over = flipOver({ items: [item] }, drawn(item), ['+1'], 'front', 'across').edits.items[0];
  near(bodyOf(over).mm3, bodyOf(item).mm3, 0.001, 'mirrored');
  assert.equal(over.ribs[1].at[0], -item.ribs[1].at[0]);
});

test('what cannot be made is said, and each offer puts it right', () => {
  const fixed = (item, key) => {
    const edits = { items: [item] };
    const snag = snagsOf(drawn(item), edits).find((one) => one.key.startsWith(key));
    assert.ok(snag, key);
    const after = snag.fix.go(edits);
    assert.ok(!snagsOf(drawn(...after.items), after).some((one) => one.key.startsWith(key)), `${key} put right`);
  };
  fixed(shape([rib('a', [0, 0, 0], 90, 90), rib('b', [10, 40, 0], 90, 90), rib('c', [80, 50, 0], 90, 90)]), 'over');
  fixed(shape([rib('a', [0, 0, 0], 50, 50), rib('b', [0, 200, 0], 5, 5)], { t: 4 }), 'fill');
  fixed(settled({ ...start('planter'), p: { ...start('planter').p, layer: 17 } }), 'gauge');
  fixed(settled({ ...start('planter'), p: { ...start('planter').p, t: 6 } }), 'ring');
  for (const name of Object.keys(freeStarts)) { const item = start(name); assert.deepEqual(snagsOf(drawn(item), { items: [item] }).map((one) => one.words), [], name); assert.deepEqual(fitOf(drawn(item)).apart ?? [], [], name); }
});

test('layers carry a load as the smooth shape does', () => {
  const smooth = settled({ ...start('stool'), p: { ...start('stool').p, layer: 0 } });
  const load = { ids: [], kg: 100, way: 'down', held: 'floor' };
  const [a, b] = [smooth, start('stool')].map((item) => { const drawing = drawn(item); assert.ok(blocky(drawing)); return lumpOf({ drawing, load }); });
  near(b.most, a.most, 0.02, 'stool');
  assert.equal(inLayers({ items: [smooth] }, '+1', 18).items[0].p.layer, 18);
});

test('they can be asked for in words, and what was read before still is', () => {
  const item = (words) => readRequest(words).spec.edits?.items?.[0];
  assert.deepEqual([item('curved planter 300mm wide 400mm tall in 12mm plywood layers')].map(({ p, m }) => [p.layer, m]), [[12, 'plywood']]);
  assert.equal(readRequest('4 oak table legs 700mm tall 70mm across').spec.units, 4);
  assert.equal(item('4 oak table legs 700mm tall 70mm across').h, 700);
  assert.deepEqual(item('duct 300x200 to 200 round 500 long').ribs.map(({ w, k }) => [w, k])[2], [200, 0]);
  for (const [words, model] of [['gate with a handle', 'gate'], ['round table with 4 legs', 'table'], ['planter 600x300x300', 'box'], ['cabinet with knobs', 'cabinet'], ['stool', 'table']]) assert.equal(readRequest(words).spec.model, model, words);
});

// ---- places on the skin, pulled in or out by hand
const { volumeOf } = await import('../app/lib/draw/forms.ts');
const { copiesOf, through } = await import('../app/lib/draw/pull.ts');
const { placesOf, spotNear } = await import('../app/lib/draw/free.ts');
const shut = ({ faces }) => { const met = new Map(); for (const face of faces) face.forEach((a, i) => { const key = `${a},${face[(i + 1) % face.length]}`; met.set(key, (met.get(key) ?? 0) + 1); }); return [...met].every(([key, n]) => n === 1 && met.get(key.split(',').reverse().join()) === 1); };
const full = (p) => ({ t: 0, base: 0, sharp: 0, layer: 0, way: 1, rod: 0, ...p });

test('a pull keeps the skin closed, and goes as deep as it was asked to', () => {
  const { ribs } = freeStarts.stool.make();
  const pull = { id: 'p1', on: 'end', at: [0, 0], d: -20, r: 150 };
  const shape = freeShape(ribs, full(), [pull]);
  assert.ok(shut(shape.made));
  assert.deepEqual(shape.steep, []);
  const [spot] = placesOf(ribs, full(), pull);
  const top = shape.made.points.filter((_, i, all) => i % 3 === 1 && Math.hypot(all[i - 1] - spot.at[0], all[i + 1] - spot.at[2]) < 1);
  assert.ok(Math.abs(Math.max(...top) - (spot.at[1] - 20)) < 0.5, String(top));
  assert.ok(Math.abs(volumeOf(shape.made)) < Math.abs(volumeOf(shape.plain)));
});
test('a hollow piece keeps its wall where it is pulled', () => {
  const { ribs, p } = freeStarts.planter.make();
  const own = full({ ...p, layer: 0 });
  const pull = { id: 'p1', on: 'side', at: [0.5, 90], d: 30, r: 90 };
  const { made, hollow } = freeShape(ribs, own, [pull]);
  assert.ok(hollow && shut(made));
  const [{ at, out }] = placesOf(ribs, own, pull);
  const wall = through(made, { at: at.map((n, k) => n + out[k] * 30), out })[0];
  assert.ok(Math.abs(wall - p.t) < 2.5, `${wall}`);
});
test('repeated on the other side, on four sides or all the way round, and never twice in one place', () => {
  const one = { id: 'a', on: 'side', at: [0.5, 30], d: 1, r: 5 };
  assert.equal(copiesOf(one).length, 1);
  assert.equal(copiesOf({ ...one, m: 1 }).length, 2);
  assert.equal(copiesOf({ ...one, m: 3 }).length, 4);
  assert.equal(copiesOf({ ...one, at: [0.5, 0], m: 2 }).length, 1);
  assert.equal(copiesOf({ ...one, n: 7 }).length, 7);
  assert.equal(copiesOf({ ...one, on: 'end', at: [0, 0], n: 7 }).length, 1);
});
test('a touched spot is found again', () => {
  const { ribs } = freeStarts.leg.make();
  for (const at of [[0.2, 40], [0.61, -100], [0.9, 170]]) {
    const [{ at: spot }] = placesOf(ribs, full(), { id: 'a', on: 'side', at, d: 1, r: 5 });
    const [{ at: back }] = placesOf(ribs, full(), { id: 'a', ...spotNear(ribs, full(), spot), d: 1, r: 5 });
    assert.ok(Math.hypot(...spot.map((n, k) => n - back[k])) < 1);
  }
});
test('said in words, sent in a link, mirrored, and put right when it goes too deep', () => {
  const said = readRequest('curved stool with a dished seat');
  const item = said.spec.edits.items[0];
  assert.equal(item.pulls.length, 1);
  assert.deepEqual(fromQuery(new URLSearchParams(toQuery(said.spec))).edits.items[0].pulls, item.pulls);
  assert.equal(readRequest('door handle 200mm with finger grips').spec.edits.items[0].pulls.length, 4);
  assert.equal(readRequest('knob with 12 flutes').spec.edits.items[0].pulls[0].n, 12);
  for (const words of ['door handle 200mm with finger grips', 'knob with 12 flutes', 'fluted knob 50mm across', 'curved stool with a dished seat']) { const { spec } = readRequest(words); const drawing = draw(findModel('own'), spec.sizes, 1, undefined, spec.edits); assert.deepEqual(snagsOf(drawing, spec.edits).map((one) => one.words), [], words); }
  const handle = readRequest('steel handle 200mm').spec;
  const deep = { items: [{ ...handle.edits.items[0], pulls: [{ id: 'p1', on: 'side', at: [0.5, 90], d: -40, r: 30 }] }] };
  const snags = snagsOf(draw(findModel('own'), handle.sizes, 1, undefined, deep), deep);
  const [snag] = snags.filter((one) => one.key.startsWith('deep'));
  assert.ok(snag?.fix, JSON.stringify(snags.map((one) => one.words)));
  const after = snag.fix.go(deep);
  assert.ok(after.items[0].pulls[0].d > -40);
  assert.equal(snagsOf(draw(findModel('own'), handle.sizes, 1, undefined, after), after).some((one) => one.key.startsWith('deep')), false);
});
