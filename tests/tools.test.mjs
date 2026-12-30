import assert from 'node:assert/strict';
import test from 'node:test';
import { bring, flipOver, grid, lassoed, layer, rectsOf, scaleAll, spaced, toFloor, touchingAll, turnAll } from '../app/lib/draw/arrange.ts';
import { bodyOf } from '../app/lib/draw/body.ts';
import { arcBar, arcPoints, arcThrough, curveBar, evenSided, smoothThrough } from '../app/lib/draw/curves.ts';
import { lineOf, newForm } from '../app/lib/draw/craft.ts';
import { itemOf, partRects, repeat } from '../app/lib/draw/edit.ts';
import { arched, boxFrame, brace, edgeFold, edgeHoles, gusset, infill, knife, lattice, onEnds, roundCorner, trimAt, windowIn } from '../app/lib/draw/frames.ts';
import { carved, fitOf, loadKernel } from '../app/lib/draw/kernel.ts';
import { fromQuery, toQuery } from '../app/lib/draw/link.ts';
import { draw, findModel, models, startSizes } from '../app/lib/draw/models.ts';
import { stepFile } from '../app/lib/draw/step.ts';

const own = findModel('own');
const make = (edits) => draw(own, startSizes(own), 1, undefined, edits);
const bar = (id, x, y, turn, length, more = {}) => ({ type: 'bar', id, view: 'front', x, y, z: 25, turn, length, size: 50, join: true, ...more });
const flat = (id, x, y, w, h, more = {}) => ({ type: 'shape', id, shape: 'square', view: 'front', x, y, z: 25, w, h, t: 5, ...more });
const near = (a, b, off = 0.6, words = '') => assert.ok(Math.abs(a - b) <= off, `${words} ${a} is not ${b}`);
const frame = { items: [bar('+1', 0, 500, 90, 1000), bar('+2', 1000, 500, 90, 1000), bar('+3', 500, 0, 0, 1000), bar('+4', 500, 1000, 0, 1000)] };
await loadKernel();
// Nothing overlaps, nothing falls apart, it survives a link, and it can be written as a 3D file.
const sound = (edits, words) => {
  const drawing = make(edits);
  const fit = fitOf(drawing);
  assert.deepEqual(fit.clashes.map((one) => `${one.labels} ${one.cm3}`), [], `${words}: pieces overlap`);
  assert.equal(fit.apart.length + fit.gone.length, 0, `${words}: a piece came apart`);
  const back = fromQuery(new URLSearchParams(toQuery({ model: 'own', sizes: startSizes(own), units: 1, edits })));
  assert.equal(make(back.edits).pieces.map((one) => one.size).join(), drawing.pieces.map((one) => one.size).join(), `${words}: changed by a link`);
  assert.ok(!/NaN|undefined/.test(stepFile(drawing, 'x', new Date(0))), words);
  for (const solid of drawing.solids) assert.ok(carved(solid) !== undefined);
  return drawing;
};

test('the rest are brought to the first', () => {
  const edits = { items: [flat('+1', 0, 0, 100, 100), flat('+2', 500, 300, 60, 40, { z: 80 }), flat('+3', 900, -200, 20, 20)] };
  const at = (how, gap) => { const next = bring(edits, make(edits), ['+1', '+2', '+3'], 'front', how, gap); return rectsOf(next, make(next), ['+1', '+2', '+3'], 'front').map(({ rect }) => rect); };
  { const [a, b, c] = at('rightOf', 10); near(b.x, a.x + a.w + 10); near(c.x, b.x + b.w + 10); }
  { const [a, b, c] = at('onTop'); near(b.y, a.y + a.h); near(c.y, b.y + b.h); }
  { const [a, b] = at('over'); near(b.x + b.w / 2, a.x + a.w / 2); near(b.y + b.h / 2, a.y + a.h / 2); }
  { const [a, b] = at('before'); near(b.far, a.near); }
  { const [a, b, c] = at('behind'); near(b.near, a.far); near(c.near, b.far); }
  { const [a, b, c] = at('nearFace'); near(b.near, a.near); near(c.near, a.near); }
  for (const view of ['side', 'top']) { const next = bring(edits, make(edits), ['+1', '+2'], view, 'behind'); const [a, b] = rectsOf(next, make(next), ['+1', '+2'], view); near(b.rect.far, a.rect.near, 0.6, view); }
});
test('floor, spacing, turning, scaling, rows and turning over', () => {
  const edits = { items: [flat('+1', 0, 300, 100, 100), flat('+2', 500, 320, 60, 40), flat('+3', 900, 400, 20, 20)] };
  const ids = ['+1', '+2', '+3'];
  { const next = toFloor(edits, make(edits), ids); near(Math.min(...rectsOf(next, make(next), ids, 'front').map(({ rect }) => rect.y)), 0); near(itemOf(next, '+3').y - itemOf(next, '+1').y, 100); }
  { const next = spaced(edits, make(edits), ids, 'front', 'across', 25); const [a, b, c] = rectsOf(next, make(next), ids, 'front').map(({ rect }) => rect); near(b.x - a.x - a.w, 25); near(c.x - b.x - b.w, 25); }
  { const made = turnAll(edits, make(edits), ids, 'front', 90, [0, 0]); near(itemOf(made.edits, '+2').x, -320); near(itemOf(made.edits, '+2').y, 500); assert.equal(itemOf(made.edits, '+2').turn, 90); }
  { const made = scaleAll(edits, make(edits), ids, 'front', 2); near(itemOf(made.edits, '+1').w, 200); near(itemOf(made.edits, '+3').x - itemOf(made.edits, '+1').x, 1800); assert.equal(itemOf(made.edits, '+1').t, 5); }
  { const made = grid(edits, make(edits), ['+1'], 'front', 4, 3, 150, 120); assert.equal(made.ids.length, 11); const last = itemOf(made.edits, made.ids[10]); near(last.x, 450); near(last.y, 540); }
  for (const way of ['across', 'up']) {
    const odd = { items: [{ ...flat('+1', 100, 100, 200, 120), shape: 'own', turn: 20, path: [[[0, 0, 0, 0], [1, 0, 0, 0], [0.3, 1, 0, 0]]] }, bar('+2', 300, 200, 30, 400), { ...newForm('path', 'front', 500, 300, 25, { section: 'pipe-48.3x2.5' }), id: '+3', turn: 15 }] };
    const once = flipOver(odd, make(odd), ids, 'front', way);
    const twice = flipOver(once.edits, make(once.edits), once.ids, 'front', way);
    for (const id of ids) { const [a, b, m] = [odd, twice.edits, once.edits].map((one) => partRects(make(one), 'front').get(id)); for (const key of ['x', 'y', 'w', 'h']) near(a[key], b[key], 1.5, `${way} ${id} ${key}`); near(a.w, m.w, 1.5); near(a.h, m.h, 1.5); }
    // It is the mirror of what it was, not only as big.
    const axis = way === 'across' ? 'x' : 'y'; const size = way === 'across' ? 'w' : 'h';
    const middle = (one) => { const all = ids.map((id) => partRects(make(one), 'front').get(id)); return (Math.min(...all.map((r) => r[axis])) + Math.max(...all.map((r) => r[axis] + r[size]))) / 2; };
    for (const id of ids) { const [a, m] = [odd, once.edits].map((one) => partRects(make(one), 'front').get(id)); near(2 * middle(odd) - a[axis] - a[size], m[axis], 1.5, `${way} ${id} mirrored`); }
  }
});
test('choosing with a loop, and by touch', () => {
  const shapes = [{ id: 'in', loops: [[[10, 10], [20, 10], [20, 20], [10, 20]]] }, { id: 'over', loops: [[[90, 40], [150, 40], [150, 60], [90, 60]]] }, { id: 'out', loops: [[[200, 0], [210, 0], [210, 10]]] }, { id: 'through', loops: [[[-50, 70], [150, 70], [150, 72], [-50, 72]]] }];
  const ring = [[0, 0], [100, 0], [100, 100], [0, 100]];
  assert.deepEqual(lassoed(shapes, ring, true), ['in']);
  assert.deepEqual(lassoed(shapes, ring, false), ['in', 'over', 'through']);
  const edits = { items: [...frame.items, bar('+9', 3000, 0, 0, 200)] };
  assert.deepEqual(touchingAll(make(edits), ['+1']).sort(), ['+1', '+2', '+3', '+4']);
});
test('arcs and curves go where they were drawn', () => {
  const arc = arcThrough([0, 0], [1000, 0], [500, 300]);
  near(arc.r, 1000 ** 2 / 8 / 300 + 150, 0.01);
  assert.ok(arcPoints(arc).every(([, y]) => y > -0.01));
  assert.equal(arcThrough([0, 0], [10, 0], [5, 0]), null);
  for (const [a, b, c] of [[[0, 0], [1000, 0], [500, 300]], [[100, 50], [900, 400], [500, -400]], [[0, 0], [300, 0], [150, 900]]]) {
    const made = { ...arcBar('front', 25, 'pipe-48.3x2.5', arcThrough(a, b, c)), id: '+1' };
    const line = lineOf(made);
    near(line[0][0], a[0], 0.3); near(line[0][1], a[1], 0.3); near(line.at(-1)[0], b[0], 0.3); near(line.at(-1)[1], b[1], 0.3);
    const one = arcThrough(a, b, c);
    near(bodyOf(made).length, Math.abs(one.sweep) * one.r, 2, 'arc length');
    sound({ items: [made] }, 'arc');
  }
  const points = [[0, 0], [300, 200], [600, -100], [900, 300], [1400, 0]];
  const smooth = smoothThrough(points);
  for (const [x, y] of points) assert.ok(smooth.some((p) => Math.hypot(p[0] - x, p[1] - y) < 0.01));
  const made = { ...curveBar('front', 25, 'rod-12', points), id: '+1' };
  const line = lineOf(made); near(line[0][0], 0, 0.3); near(line.at(-1)[0], 1400, 0.3);
  assert.ok(make({ items: [made] }).pieces.length === 1);
  assert.equal(evenSided([0, 0], [100, 0], 7).length, 7);
});
test('what goes between and across bars', () => {
  { const made = gusset(frame, make(frame), ['+1', '+3'], 150, 6); assert.equal(made.ids.length, 1); sound(made.edits, 'gusset'); }
  { const tee = { items: [bar('+1', 500, 500, 90, 1000), bar('+2', 750, 500, 0, 500)] }; const made = gusset(tee, make(tee), ['+1', '+2'], 120, 6); assert.equal(made.ids.length, 2); sound(made.edits, 'gussets on a tee'); }
  { const lean = { items: [bar('+1', 0, 500, 90, 1000), { ...bar('+2', 400, 300, 45, 1131) }] }; const x = brace(lean, make(lean), ['+1', '+2'], 300); assert.equal(x.ids.length, 1); }
  { const made = brace(frame, make(frame), ['+1', '+4'], 250); assert.equal(made.ids.length, 1); near(itemOf(made.edits, made.ids[0]).length, 250 * Math.SQRT2, 1); sound(made.edits, 'brace'); }
  { const made = infill(frame, make(frame), ['+3', '+4'], 100, 'tube-20x20x1.5'); const drawing = sound(made.edits, 'infill'); const at = made.ids.map((id) => partRects(drawing, 'front').get(id)).sort((a, b) => a.x - b.x); near(at[0].x - 25, at[1].x - at[0].x - at[0].w, 0.6); assert.ok(at[1].x - at[0].x - 20 <= 100); near(975 - at.at(-1).x - 20, at[1].x - at[0].x - 20, 0.6); }
  for (const uprights of [false, true]) { const two = { items: [bar('+1', 1500, 0, 0, 3000), bar('+2', 1500, 400, 0, 3000)] }; const made = lattice(two, make(two), ['+1', '+2'], 6, uprights); assert.equal(made.ids.length, uprights ? 11 : 12); sound(made.edits, uprights ? 'truss' : 'zigzag'); }
  for (const uprights of [false, true]) for (const n of [1, 2, 3]) { const made = lattice(frame, make(frame), ['+3', '+4'], n, uprights); assert.ok(made.ids.length); sound(made.edits, `web of ${n} in a frame`); }
  { const made = brace(frame, make(frame), ['+3', '+4'], 0); assert.equal(made.ids.length, 1); sound(made.edits, 'corner to corner'); }
});
test('bent and arched bars start and stop where the straight ones did', () => {
  const pair = { items: [bar('+1', 0, 500, 90, 1000), bar('+4', 500, 1000, 0, 1000)] };
  const made = roundCorner(pair, make(pair), ['+1', '+4'], 200);
  const line = lineOf(itemOf(made.edits, made.ids[0]));
  near(line[0][0], 0, 0.3); near(line[0][1], 0, 0.3); near(line.at(-1)[0], 1000, 0.3); near(line.at(-1)[1], 1000, 0.3);
  const lone = { items: [bar('+4', 500, 1000, 0, 1000)] };
  const up = arched(lone, make(lone), '+4', 150);
  const rect = partRects(make(up.edits), 'front').get(up.ids[0]);
  near(rect.y + rect.h, 1000 + 150 + 25, 1.5);
  // In a frame they sit against what is already there.
  const off = { items: [bar('+1', 25, 500, 90, 1000), bar('+2', 975, 500, 90, 1000), bar('+3', 500, 25, 0, 1000), bar('+4', 500, 975, 0, 1000)] };
  for (const from of [frame, off]) {
    sound(roundCorner(from, make(from), ['+1', '+4'], 200).edits, 'a bent corner in a frame');
    for (const rise of [150, -100, 20]) sound(arched(from, make(from), '+4', rise).edits, `an arch of ${rise} in a frame`);
    sound(onEnds(from, make(from), ['+1', '+4'], 'cap', false).edits, 'caps');
    sound(onEnds(from, make(from), ['+1', '+2'], 'plate', true).edits, 'feet');
  }
});
test('trimming takes out the stretch under the hand', () => {
  const cross = { items: [bar('+1', 500, 500, 0, 1000), bar('+2', 300, 500, 90, 1000), bar('+3', 700, 500, 90, 1000)] };
  const middle = trimAt(cross, make(cross), '+1', [500, 500]);
  assert.deepEqual(middle.ids.map((id) => itemOf(middle.edits, id).length), [300, 300]);
  sound({ items: middle.edits.items }, 'trimmed');
  assert.equal(trimAt(frame, make(frame), '+4', [500, 1000]).edits.items.length, 3); // no stubs left past the corners
  const end = trimAt(cross, make(cross), '+1', [900, 500]);
  assert.deepEqual(end.ids.map((id) => itemOf(end.edits, id).length), [700]);
  assert.equal(trimAt({ items: [bar('+1', 0, 0, 0, 500)] }, make({ items: [bar('+1', 0, 0, 0, 500)] }), '+1', [0, 0]).edits.items.length, 0);
});
test('a cut goes through what it goes right across, and nothing is lost', () => {
  const area = (edits) => make(edits).pieces.reduce((sum, piece) => sum + piece.kg * piece.quantity, 0);
  const plate = { items: [flat('+1', 0, 0, 400, 300, { turn: 15, corner: 20 })] };
  const made = knife(plate, make(plate), 'front', [-400, -100], [400, 160]);
  assert.equal(made.ids.length, 2);
  near(area(made.edits), area(plate), area(plate) * 0.004, 'weight');
  sound(made.edits, 'cut plate');
  assert.equal(knife(plate, make(plate), 'front', [0, 0], [400, 0]).ids.length, 0);
  { const three = { items: [flat('+1', 500, 500, 400, 300), flat('+2', 1100, 500, 300, 200)] }; assert.equal(knife(three, make(three), 'front', [-1e5, 520], [1e5, 520], ['+1', '+2']).ids.length, 4); }
  const bars = knife(frame, make(frame), 'front', [-200, 500], [1200, 500]);
  assert.equal(bars.ids.length, 4);
  const ring = { items: [flat('+1', 0, 0, 400, 400, { shape: 'circle', band: 40 })] };
  assert.equal(knife(ring, make(ring), 'front', [-500, 0], [500, 0]).ids.length, 2);
});
test('ends, boxes, folds, holes and windows', () => {
  const legs = { items: [bar('+1', 0, 500, 90, 1000), bar('+2', 1000, 500, 90, 1000), bar('+3', 500, 1000, 0, 1000)] };
  assert.equal(onEnds(legs, make(legs), ['+1', '+2', '+3'], 'plate', true).ids.length, 2);
  { const made = onEnds(legs, make(legs), ['+1', '+2', '+3'], 'cap', false); assert.equal(made.ids.length, 4); sound(made.edits, 'caps'); } // the feet, and the two ends of the rail that runs over them
  { const made = onEnds(frame, make(frame), ['+1', '+2', '+3', '+4'], 'cap', false); sound(made.edits, 'caps on a frame'); }
  const box = boxFrame({}, { x: 0, y: 0, z: 0 }, 800, 600, 400, 'tube-40x40x2');
  const drawing = sound(box.edits, 'box');
  assert.equal(box.ids.length, 12);
  assert.deepEqual(drawing.span.map(Math.round), [800, 600, 400]);
  const plate = { items: [flat('+1', 0, 0, 400, 300)] };
  for (const kind of ['flange', 'hem', 'step']) for (const both of [false, true]) { const made = edgeFold(plate, make(plate), '+1', kind, 40, both); assert.equal(itemOf(made.edits, '+1').turns.length, (kind === 'step' ? 2 : 1) * (both ? 2 : 1)); sound(made.edits, kind); }
  const holes = edgeHoles(plate, make(plate), '+1', 10, 20, 100);
  assert.equal(holes.edits.items.length - 1, 14);
  sound(holes.edits, 'holes');
  sound(windowIn(plate, make(plate), '+1', 40).edits, 'window');
  const spring = { items: [{ ...newForm('spiral', 'front', 0, 0, 0, { section: 'rod-12', p: { d: 200, rise: 60, turns: 4 } }), id: '+1' }] };
  const wound = sound(spring, 'spiral');
  assert.match(wound.pieces[0].size, /4 turns/);
  near(bodyOf(spring.items[0]).length, 4 * Math.hypot(Math.PI * 200, 60), 0.1);
});
test('what we check goes to the workshop, not to the customer', async () => {
  const { checksFor, factsOf } = await import('../app/lib/draw/standards.ts');
  const { models } = await import('../app/lib/draw/models.ts');
  for (const model of models) {
    const drawing = draw(model, startSizes(model), 1);
    const told = factsOf(drawing).join(' ');
    assert.ok(!/engineer|ask us|check|strength|cannot|must|fire|sag|tip/i.test(told), `${model.id}: ${told}`);
    const sent = checksFor(drawing, { used: ['steel'], own: model.id === 'own', changed: false });
    if (drawing.engineer) assert.ok(sent.includes(drawing.engineer));
    for (const check of drawing.checks) assert.ok(told.includes(check.replace(/ Check yours\.$/, '')) || sent.includes(check), check);
  }
});

test('a piece goes to the front or the back of what it lies over, or one step, and ends up touching', () => {
  const edits = { items: [flat('+1', 0, 0, 100, 100, { z: 0 }), flat('+2', 20, 0, 100, 100, { z: 30 }), flat('+3', 40, 0, 100, 100, { z: 60 }), flat('+4', 900, 0, 50, 50, { z: -200 })] };
  const z = (next, id) => itemOf(next, id).z;
  const drawing = make(edits);
  assert.equal(z(layer(edits, drawing, ['+3'], 'front', 'front'), '+3'), -5); // what it does not lie over is left out of it
  assert.equal(z(layer(edits, drawing, ['+1'], 'front', 'back'), '+1'), 65);
  assert.equal(z(layer(edits, drawing, ['+3'], 'front', 'front', true), '+3'), 25);
  assert.equal(z(layer(edits, drawing, ['+1'], 'front', 'back', true), '+1'), 35);
  assert.equal(layer(edits, drawing, ['+1'], 'front', 'front'), edits);
  const above = { items: [flat('+1', 0, 100, 100, 100, { view: 'top', z: 0 }), flat('+2', 0, 100, 100, 100, { view: 'top', z: 40 })] };
  assert.equal(z(layer(above, make(above), ['+1'], 'top', 'front'), '+1'), 45); // from above, higher is nearer
});
test('a copy keeps the name of what it was copied from', () => {
  const model = models.find((one) => draw(one, startSizes(one), 1).parts.length);
  const drawing = draw(model, startSizes(model), 1);
  const { id, label } = drawing.parts[0];
  const made = repeat({}, drawing, [id], 'front', 1, 40, 0);
  assert.equal(made.edits.more.names[made.ids[0]], label);
});
