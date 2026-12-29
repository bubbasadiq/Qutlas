// Whether what is drawn can be made, how strong it is, and what the workshop is handed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { strFromU8, unzipSync } from 'fflate';
import { newForm } from '../app/lib/draw/craft.ts';
import { itemOf, partRects, putDown, shift } from '../app/lib/draw/edit.ts';
import { cuttingFile } from '../app/lib/draw/files.ts';
import { aboutOf, fitOf, loadKernel, skinsOf } from '../app/lib/draw/kernel.ts';
import { kitEdits, kits } from '../app/lib/draw/kits.ts';
import { fromQuery, toQuery } from '../app/lib/draw/link.ts';
import { boltHolding, fitted, jointUse } from '../app/lib/draw/holding.ts';
import { blocky } from '../app/lib/draw/lump.ts';
import { loadOf } from '../app/lib/draw/load.ts';
import { snagsOf } from '../app/lib/draw/making.ts';
import { draw, findModel, models, startSizes } from '../app/lib/draw/models.ts';
import { bendsOf, packOf } from '../app/lib/draw/pack.ts';
import { readRequest } from '../app/lib/draw/read.ts';
import { applyRules, givingWay } from '../app/lib/draw/rules.ts';
import { fits, rulesOf } from '../app/lib/draw/shop.ts';
import { felt, landing, lasting } from '../app/lib/draw/shake.ts';
import { to3mf, toGlb, toObj } from '../app/lib/draw/solids3d.ts';
import { stiffen } from '../app/lib/draw/stiffen.ts';
import { stuff } from '../app/lib/draw/stuff.ts';
import { lidFor, trayOf } from '../app/lib/draw/tray.ts';

await loadKernel();
const own = findModel('own');
const drawn = (edits) => draw(own, startSizes(own), 1, undefined, edits);
const of = (...items) => putDown({}, items).edits;
const plate = (o = {}) => ({ type: 'shape', shape: 'square', view: 'front', x: 300, y: 300, z: 2.5, w: 200, h: 200, t: 5, ...o });
const hole = (o = {}) => ({ type: 'shape', shape: 'circle', view: 'front', cut: true, x: 300, y: 300, z: 2.5, w: 10, h: 10, t: 5, ...o });
const bar = (o = {}) => ({ type: 'bar', view: 'front', x: 300, y: 300, z: 20, length: 500, size: 40, ...o });
const tray = (p = {}, o = {}) => ({ ...newForm('tray', 'front', 150, 30, 100, { p: { w: 300, deep: 200, front: 60, back: 60, left: 60, right: 60, lip: 0, t: 1.5, ...p } }), ...o });
const near = (a, b, by, words) => assert.ok(Math.abs(a / b - 1) < by, `${words ?? ''} ${a} should be about ${b}`);

test('a tray weighs what its flat sheet weighs, whatever sides it has', () => {
  for (const p of [{}, { lip: 15 }, { front: 0 }, { front: 0, back: 0 }, { back: 0, left: 0, right: 0 }, { lip: 12, front: 40, left: 80 }, { t: 3 }]) {
    const drawing = drawn(of(tray(p)));
    const [piece] = drawing.pieces;
    near(aboutOf({ drawing, ids: [] }).cm3, (piece.kg / 7850) * 1e6, 0.006, JSON.stringify(p));
    assert.equal(piece.flat.bends.length, trayOf({ w: 300, deep: 200, front: 60, back: 60, left: 60, right: 60, lip: 0, t: 1.5, ...p }).bends.length);
    assert.deepEqual(fitOf(drawing).apart, []);
  }
  assert.deepEqual(drawn(of(tray())).span, [300, 60, 200]);
});

test('a hole in a tray lands on its own side of the flat sheet', () => {
  const at = (...cuts) => drawn(of(tray(), ...cuts)).pieces[0].flat;
  const plain = at();
  const [near_] = at(hole({ x: 250, y: 30, z: 0 })).holes;
  const [far] = at(hole({ x: 250, y: 30, z: 0, thru: 'far' })).holes;
  assert.equal(near_.x, far.x);
  assert.ok(near_.y < 60 && far.y > plain.height - 60, 'front at the bottom of the sheet, back at the top');
  near(near_.y, plain.height - far.y, 0.001);
  assert.equal(at(hole({ x: 250, y: 30, z: 0, thru: 'all' })).holes.length, 2);
  const base = at(hole({ view: 'top', x: 250, y: 60, z: 1 })).holes[0];
  near(base.x, near_.x, 0.001, 'the base and the front line up');
  // Turned over in the view from above it is a mirror image, and so is its flat sheet.
  const over = drawn(of(tray({ front: 90 }, { view: 'top', y: 100, z: 45 }))).pieces[0].flat;
  assert.ok(over.loops[0].every(([x, y]) => x > -0.01 && y > -0.01 && y < over.height + 0.01));
});

test('a lid goes over its tray without touching the sides', () => {
  const p = { w: 300, deep: 200, front: 60, back: 60, left: 60, right: 60, lip: 0, t: 1.5 };
  const drawing = drawn(of(tray(p), tray(lidFor(p, 15), { turn: 180, y: 60 + 1.5 + 0.1 - 7.5 })));
  assert.deepEqual(fitOf(drawing).clashes, []);
});

test('every ready design and every model can be made as it starts', () => {
  for (const model of models) assert.deepEqual(snagsOf(draw(model, startSizes(model), 1)).map((one) => one.words), [], model.id);
  for (const kit of kits) {
    const { sizes, edits } = kitEdits(kit);
    const drawing = draw(own, sizes, 1, undefined, edits);
    assert.deepEqual(snagsOf(drawing, edits).map((one) => one.words), [], kit.id);
    const fit = fitOf(drawing);
    assert.deepEqual([fit.clashes, fit.apart, fit.gone], [[], [], []], kit.id);
    const back = fromQuery(new URLSearchParams(toQuery({ model: 'own', sizes, units: 1, edits })));
    assert.deepEqual(back.edits.items, JSON.parse(JSON.stringify(edits.items)), kit.id);
    assert.deepEqual(back.edits.more, edits.more, kit.id);
  }
});

test('changing a named size works the rest of a ready design out again', () => {
  const { edits, sizes } = kitEdits(kits.find((one) => one.id === 'exhaust'), { pipe: 76, bolts_apart: 120 });
  assert.equal(edits.items[1].w, 76.5);
  assert.equal(edits.items[0].h, 76 + 28);
  assert.equal(edits.items[3].x - edits.items[2].x, 120);
  // Moved by hand, a piece stays where it was put. Typed over, a named size takes the new value.
  const moved = applyRules(givingWay(edits, shift(edits, ['+3'], 'front', -5, 0)), sizes).edits;
  assert.equal(itemOf(moved, '+3').x, edits.items[2].x - 5);
  const typed = { ...edits, items: edits.items.map((item) => (item.id === '+1' ? { ...item, t: 12 } : item)) };
  assert.equal(givingWay(edits, typed).more.vars.thickness, '12');
});

test('ready designs can be asked for in words', () => {
  const said = (words) => { const got = readRequest(words); assert.equal(got.kind, 'drawn', words); return got.spec; };
  assert.deepEqual([said('exhaust flange for a 63mm pipe with bolts apart 110mm').edits.more.vars].map((v) => [v.pipe, v.bolts_apart])[0], ['63', '110']);
  const trolley = said('hospital trolley 800 x 500 x 950');
  assert.deepEqual([trolley.name, trolley.edits.more.vars.depth, trolley.edits.made.steel], ['Trolley', '500', 'stainless']);
  assert.equal(said('adapter plate 250mm across 12mm thick').edits.more.vars.thickness, '12');
  assert.equal(said('table 1200 x 600').model, 'table');
  assert.equal(said('box 300 x 200 x 100').model, 'box');
});

const wrong = {
  'too small': of(plate(), hole({ w: 3, h: 3 })), 'near the edge': of(plate(), hole({ x: 393 })), 'in a corner': of(plate(), hole({ x: 394.5, y: 394.5 })), 'on a slope': of(plate({ turn: 30 }), hole({ x: 300 + 94 * Math.cos(Math.PI / 6), y: 347 })),
  'too close together': of(plate(), hole(), hole({ x: 311 })), 'across each other': of(plate(), hole({ w: 40, h: 40 }), hole({ x: 322 })), 'not sold': of(plate({ t: 7 })), 'bigger than a sheet': of(plate({ w: 3000, h: 500 })), 'thin ring': of(plate({ band: 3 })),
  'thin for a thread': of(plate({ t: 2, z: 1 }), hole({ w: 8, h: 8, hole: 'tapped', z: 1 })), 'thin for a sunk screw': of(plate({ t: 2, z: 1 }), hole({ w: 8, h: 8, hole: 'countersunk', z: 1 })), 'sharp corner in stone': of(plate({ m: 'granite', t: 20, z: 10, w: 1200, h: 600 }), hole({ shape: 'square', w: 400, h: 300, z: 10 })),
  'fine pattern': of(plate({ fill: { shape: 'circle', size: 3, gap: 1, edge: 10 } })), 'long bar': of(bar({ length: 7000 })), 'long timber': of(bar({ length: 5500, section: 'timber-50x100', size: 100 })), 'apart from the rest': of(bar(), bar({ y: 400 })), 'cut in nothing': of(plate(), hole({ x: 600 })),
  'tight bend': of(newForm('path', 'front', 300, 300, 20, { p: { r: 50 } })), 'small ring': of(newForm('ring', 'front', 300, 300, 20, { p: { d: 200, deg: 360 } })), 'tight roll': of(newForm('roll', 'front', 300, 300, 20, { p: { d: 20, deg: 360, long: 100, t: 3 } })), 'crowded spiral': of(newForm('spiral', 'front', 300, 300, 20, { p: { d: 300, rise: 20, turns: 3 } })),
  'short side': of(newForm('fold', 'front', 300, 300, 20, { runs: [8, 100, 50], turns: [90, 90] })), 'sharp fold': of(newForm('fold', 'front', 300, 300, 20, { runs: [80, 100, 50], turns: [150, 90] })), 'short tray side': of(tray({ front: 6 })), 'small lip': of(tray({ lip: 6, t: 2 })), 'hole by a fold': of(tray({ t: 2 }), hole({ x: 150, y: 11, z: 0 })), 'hole in the corner of a tray': of(tray({ t: 2 }), hole({ x: 294, y: 11, z: 0 })),
};
for (const [name, edits] of Object.entries(wrong)) test(`caught, and put right in one press: ${name}`, () => {
  let next = edits;
  let snags = snagsOf(drawn(next), next);
  assert.ok(snags.length, 'caught');
  assert.ok(snags.every((one) => one.fix && one.fix.words.length < 40 && !/undefined|NaN/.test(one.words)), snags.map((one) => one.words).join());
  for (let go = 0; go < 4 && snags.length; go += 1) { for (const one of snags) next = one.fix?.go(next) ?? next; snags = snagsOf(drawn(next), next); }
  assert.deepEqual(snags.map((one) => one.words), []);
  assert.ok(drawn(next).pieces.length, 'something is still there');
});

test('what is good is left alone', () => {
  for (const edits of [of(plate(), hole()), of(plate({ shape: 'star' })), of(plate({ corner: 20 }), hole({ x: 220, y: 220 })), of(newForm('fold', 'front', 300, 300, 20, { runs: [10, 100, 10], turns: [180, 180] })), of(plate(), hole({ w: 60, h: 60 }), hole({ w: 20, h: 20 })), of(plate({ m: 'oak', t: 25 }), hole({ w: 6, h: 6 }))]) assert.deepEqual(snagsOf(drawn(edits), edits).map((one) => one.words), []);
});

test('every material says what it allows', () => {
  for (const id of Object.keys(stuff)) { const rules = rulesOf(id); for (const t of stuff[id].sheet) for (const n of [rules.hole(t), rules.edge(t), rules.web(t), rules.neck(t)]) assert.ok(n > 0 && n < 100, `${id} ${t}`); assert.ok(rules.E > 1000 && rules.allow > 1 && rules.sheet[0] >= rules.sheet[1], id); }
  const said = fits.flatMap((group) => group.list).filter((one) => one.fit.note);
  assert.equal(said.find((one) => one.name === '6204, 47mm').fit.note, 'Bore to 47 H7, +0.025 / 0');
  assert.equal(said.find((one) => one.name === 'M8 thread').fit.note, 'Drill 6.8mm, tap M8');
});

// ---- strength, against sums anyone can check in a textbook
const E = 200000;
const box = (a, t) => ({ I: (a ** 4 - (a - 2 * t) ** 4) / 12, A: a ** 2 - (a - 2 * t) ** 2 });
test('a bar held at one end bends as the textbook says', () => {
  const { I, A } = box(40, 2);
  const w = (20 * 9.81 + A * 1000 * 7850e-9 * 9.81) / 1000;
  const got = loadOf(drawn(of(bar({ length: 1000 }))), { kg: 20, ids: [], way: 'down', held: 'left' });
  near(got.sag, (w * 1000 ** 4) / (8 * E * I), 0.01);
  near(got.worst.use * 140, ((w * 1000 ** 2) / 2) * 20 / I, 0.01);
});
test('a frame of two posts and a beam works as the textbook says', () => {
  const [h, L] = [1000, 2000];
  const { I, A } = box(50, 2);
  const edits = of(bar({ x: 0, y: h / 2, turn: 90, length: h, size: 50, join: true }), bar({ x: L, y: h / 2, turn: 90, length: h, size: 50, join: true }), bar({ x: L / 2, y: h, length: L, size: 50, join: true }));
  const got = loadOf(drawn(edits), { kg: 300, ids: ['+3'], way: 'down', held: 'floor' });
  const w = (300 * 9.81 + A * L * 7850e-9 * 9.81) / L;
  const corner = (w * L * L) / (4 * (2 * (h / L) + 3));
  near(got.use['+3'] * 140, (((w * L * L) / 8 - corner) * 25) / I + corner / h / A, 0.01);
  assert.equal(got.tips, false);
});
test('what cannot stand is said, and what is weak is made strong enough', () => {
  assert.match(loadOf(drawn(of(newForm('roll', 'front', 300, 300, 20))), { kg: 10, ids: [], way: 'down', held: 'floor' }).why, /There are none here/);
  assert.match(loadOf(draw(findModel('railing'), startSizes(findModel('railing')), 1), { kg: 75, ids: [], way: 'front', held: 'floor' }).why, /falls over/);
  for (const [id, kg, way, held] of [['table', 400, 'down', 'floor'], ['rack', 2000, 'down', 'floor'], ['frame', 200, 'down', 'left'], ['railing', 300, 'front', 'bolted']]) {
    const model = findModel(id);
    const made = stiffen(model, startSizes(model), {}, { kg, ids: [], way, held, wall: 'through' });
    assert.ok(made.done && made.result.most >= kg, `${id} ${made.result.most}`);
  }
});

// ---- plates and folded sheet, against textbook sums and a solid model of the same part worked out by a separate program
const bracket = (o = {}) => { const model = findModel('bracket'); return draw(model, { ...startSizes(model), holes: 0, ...o }, 1); };
test('a bracket bends as the textbook says', () => {
  const got = loadOf(bracket(), { kg: 20, ids: [], way: 'down', held: 'back', on: 'edge' });
  const [F, L, I] = [20 * 9.81, 200 - 7.5, (50 * 5 ** 3) / 12];
  near(got.sag, (F * L ** 3) / (3 * E * I), 0.05);
  near(got.worst.use * 140, (F * L * 2.5) / I, 0.05);
});
test('a plate with a hole in it, stuck out from a wall, matches a solid model', () => {
  const got = loadOf(drawn(of(plate({ view: 'top', x: 150, y: 100, z: 3, w: 300, h: 200, t: 6 }), hole({ view: 'top', x: 100, y: 100, z: 3, w: 60, h: 60, t: 6 }))), { kg: 40, ids: [], way: 'down', held: 'left', on: 'edge' });
  near(got.sag, 5.33, 0.04); // solid model
  near(got.worst.use * 140, 131, 0.08); // at the edge of the hole
});
test('a folded channel matches a solid model', () => {
  const got = loadOf(drawn(of(newForm('fold', 'front', 300, 300, 200, { runs: [40, 80, 40], turns: [90, 90], p: { long: 300, t: 4 } }))), { kg: 300, ids: ['+1'], way: 'down', held: 'back' });
  near(got.sag, 1.081, 0.09);
});
test('a sheet stood on its edge buckles when Euler says', () => {
  const got = loadOf(drawn(of(plate({ x: 300, y: 500, z: 1.5, w: 400, h: 1000, t: 3 }))), { kg: 20, ids: [], way: 'down', held: 'bolted', on: 'edge' });
  near(got.most, (Math.PI ** 2 * E * 400 * 27) / 12 / 4 / 1000 ** 2 / 2 / 9.81, 0.07);
  assert.ok(got.buckles);
});
test('every ready design made of sheet can be loaded, and coloured from place to place', () => {
  for (const kit of kits) {
    const { sizes, edits } = kitEdits(kit);
    if (blocky(draw(own, sizes, 1, undefined, edits))) continue; // worked out as a solid, in solid.test.mjs
    const got = loadOf(draw(own, sizes, 1, undefined, edits), { kg: 5, ids: [], way: 'down', held: kit.id === 'pegs' ? 'holes' : 'floor' });
    assert.equal(got.why, undefined, kit.id);
    assert.ok(got.most > 5 || ['stand', 'phone'].includes(kit.id), `${kit.id} ${got.most}`);
    for (const one of got.skin ?? []) assert.ok(one.at.length === one.use.length * 3 && one.use.every((n) => n >= 0 && n < 50), kit.id);
  }
});
test('a plate is made thick enough, whether folded, flat or ready made', () => {
  const model = findModel('bracket');
  const one = stiffen(model, startSizes(model), {}, { kg: 40, ids: [], way: 'down', held: 'back', on: 'edge' });
  assert.ok(one.sizes.thickness > startSizes(model).thickness && one.changed.includes('thickness'));
  const shelf = of(plate({ view: 'top', x: 150, y: 100, z: 1.5, w: 300, h: 200, t: 3 }));
  const two = stiffen(own, startSizes(own), shelf, { kg: 40, ids: [], way: 'down', held: 'left', on: 'edge' });
  assert.ok(two.done && two.result.most >= 40 && two.edits.items[0].t < 12, JSON.stringify(two.edits.items[0].t));
  const three = stiffen(own, startSizes(own), of(newForm('fold', 'front', 300, 300, 200, { runs: [40, 80, 40], turns: [90, 90], p: { long: 300, t: 1.5 } })), { kg: 200, ids: ['+1'], way: 'down', held: 'back' });
  assert.ok(three.done && three.edits.items[0].p.t > 1.5);
});

// ---- what holds it together
const post = { type: 'bar', view: 'front', x: 0, y: 500, z: 0, length: 1000, size: 40, turn: 90 };
const arm = { type: 'bar', view: 'front', x: 270, y: 700, z: 0, length: 500, size: 40, turn: 0 };
const withJoints = (items, joints) => { const { more, ...rest } = of(...items); return { ...rest, more: { ...more, joints } }; };
const armOut = { kg: 20, ids: ['+2'], way: 'down', held: 'bolted' };
const lapped = () => drawn(of(plate({ x: 100, y: 300, z: 3, w: 200, h: 100, t: 6 }), plate({ x: 200, y: 300, z: 9, w: 200, h: 100, t: 6 })));
const pushed = (F, M, p = [150, 300, 6]) => ({ a: '+1', b: '+2', list: [{ p, load: [...F, ...M], own: [0, 0, 0, 0, 0, 0] }] });
test('a weld round a tube works as hard as the textbook says', () => {
  const got = loadOf(drawn(withJoints([post, arm], { j1: { a: '+1', b: '+2', how: 'fillet', size: 2, run: 'round' } })), armOut);
  // 40 by 40 line of weld, its own second moment of length, and the turn at the face of the post.
  const [M, I] = [20 * 9.81 * 250, 2 * 40 * 20 ** 2 + (2 * 40 ** 3) / 12];
  const hand = (M * 20) / I / (0.7 * 2 * 135);
  assert.equal(got.held[0].key, 'j1');
  assert.ok(got.held[0].use > hand && got.held[0].use < hand * 1.2, `${got.held[0].use} against ${hand}`);
});
test('what passes through a joint balances what hangs on it', () => {
  const got = loadOf(drawn(of(post, arm)), armOut);
  const [one] = got.pulls;
  const down = one.list.reduce((sum, { load }) => sum + load[1], 0);
  near(Math.abs(down), 20 * 9.81, 0.001);
  assert.equal(got.weld, 3);
});
test('bolts share a push, a twist and a prise as the textbook says', () => {
  const d = lapped();
  const [shear, pull] = [(0.6 * 400 * 58) / 1.25 / 1.5, (0.9 * 400 * 58) / 1.25 / 1.5];
  const use = (n, F, M) => jointUse(d, { a: '+1', b: '+2', how: 'bolt', size: 10, n }, pushed(F, M));
  near(use(1, [10000, 0, 0], [0, 0, 0]), 10000 / shear, 0.001);
  near(use(4, [10000, 0, 0], [0, 0, 0]), 2500 / shear, 0.001);
  near(use(4, [0, 0, 0], [0, 0, 2e5]), 2e5 / (4 * Math.hypot(30, 30)) / shear, 0.001);
  near(use(4, [0, 0, 0], [0, 2e5, 0]), (2e5 * 80) / (2 * 20 ** 2 + 2 * 80 ** 2) / pull, 0.001); // turning on the far edge
  near(use(2, [0, 0, -5000], [0, 0, 0]), 2500 / pull, 0.001);
  assert.equal(use(2, [0, 0, 5000], [0, 0, 0]), 0, 'pressed together, bolts do nothing');
  assert.ok(use(1, [0, 0, 0], [0, 0, 2e5]) > 5, 'one bolt cannot stop it turning');
  near(jointUse(d, { a: '+2', b: '+1', how: 'bolt', size: 10, n: 2 }, pushed([0, 0, -5000], [0, 0, 0])), 2500 / pull, 0.001); // whichever way round the joint was made
});
test('the smallest thing that holds is found, and it does hold', () => {
  const d = lapped();
  for (const [how, F] of [['bolt', 25000], ['pop', 6000], ['lap', 60000], ['tapped', 9000]]) {
    const pulls = [pushed([F, 0, 0], [0, 0, 1e5])];
    const fix = { a: '+1', b: '+2', how };
    const made = fitted(d, fix, pulls);
    assert.ok(made && jointUse(d, made, pulls[0]) <= 1, how);
  }
  assert.equal(fitted(d, { a: '+1', b: '+2', how: 'glassclamp' }, [pushed([10, 0, 0], [0, 0, 0])]), null, 'left to its maker');
});
test('a weak joint is found and made stronger, and nothing else is touched', () => {
  const edits = withJoints([post, arm], { j1: { a: '+1', b: '+2', how: 'fillet', size: 2, run: 'one' } });
  const load = { ...armOut, kg: 34 };
  const before = loadOf(drawn(edits), load);
  assert.equal(before.worst.id, 'joint:j1');
  assert.ok(before.most < 34);
  const after = stiffen(own, startSizes(own), edits, load);
  assert.ok(after.done && after.result.most >= 34, JSON.stringify(after.changed));
  assert.deepEqual(after.changed, ['joint:fillet']);
  assert.deepEqual(after.edits.items, edits.items);
});
test('two rails that meet at a post are held by the post, not by each other', () => {
  const model = findModel('tank');
  const got = loadOf(draw(model, startSizes(model), 1), { kg: 1000, ids: [], way: 'down', held: 'bolted' });
  assert.ok(!got.pulls.some(({ a, b }) => /^Ring rail/.test(a) && /^Ring rail/.test(b)));
  assert.ok(got.weld <= 4, `${got.weld}`);
});
test('a bracket says what bolts it needs', () => {
  const model = findModel('bracket');
  const got = loadOf(draw(model, startSizes(model), 1), { kg: 20, ids: [], way: 'down', held: 'back', on: 'edge' });
  // Two bolts up the leg, turning on its bottom edge, 6mm or so above the corner.
  const [F, up, low] = [20 * 9.81, 128, 53];
  near(got.bolts.pull, (F * 197 * up) / (up ** 2 + low ** 2), 0.12);
  assert.ok(got.bolts.d >= 5);
  assert.equal(boltHolding((0.9 * 400 * 58) / 1.25 / 1.5 - 1, 0), 10);
  assert.equal(boltHolding(1e6, 0), null);
});

test('glue, solder, seams and timber joints carry what they should', () => {
  const metal = lapped(); // 100 by 100 where they meet
  const slide = (how, F) => jointUse(metal, { a: '+1', b: '+2', how }, pushed([F, 0, 0], [0, 0, 0]));
  near(slide('epoxy', 10000), (1.5 * 10000) / 1e4 / 2.5, 0.001);
  near(slide('tape', 10), (1.5 * 10) / 1e4 / 0.0017, 0.001); // 3M's figure for a weight that stays on
  assert.ok(slide('mma', 1e4) < slide('epoxy', 1e4));
  near(jointUse(metal, { a: '+1', b: '+2', how: 'epoxy' }, pushed([0, 0, -2000], [0, 0, 0])), 0.2, 0.001);
  assert.equal(jointUse(metal, { a: '+1', b: '+2', how: 'epoxy' }, pushed([0, 0, 2000], [0, 0, 0])), 0, 'pressed together it does nothing');
  const rail = drawn(of({ ...post, m: 'oak', section: undefined }, { ...arm, m: 'oak' }));
  const [a, b] = rail.parts.map(({ id }) => id);
  const strong = (how) => { const pulls = loadOf(rail, armOut).pulls?.[0]; return pulls ? jointUse(rail, { a, b, how }, pulls) : null; };
  const [butt, tenon, wedged] = ['buttwood', 'tenon', 'wedged'].map(strong);
  if (butt !== null) assert.ok(wedged < tenon && tenon < butt, [butt, tenon, wedged].join());
});
test('a part rings at the speed the textbook gives', () => {
  const tube = loadOf(drawn(of({ type: 'bar', view: 'front', x: 500, y: 500, z: 0, length: 1000, size: 40, turn: 0 })), { kg: 0.001, ids: [], way: 'down', held: 'left', life: 'car' });
  const [A, I] = [40 ** 2 - 36 ** 2, (40 ** 4 - 36 ** 4) / 12];
  near(tube.rings, (3.516 / (2 * Math.PI)) * Math.sqrt((200e9 * I * 1e-12) / (7850 * A * 1e-6)), 0.02);
  const strip = loadOf(drawn(of(plate({ view: 'top', x: 150, y: 50, z: 2.5, w: 300, h: 100, t: 5 }))), { kg: 2, ids: [], way: 'down', held: 'left', on: 'edge', life: 'car' });
  near(strip.rings, Math.sqrt(((3 * 200e9 * (0.1 * 0.005 ** 3)) / 12 / 0.3 ** 3) / (2 + 0.2357 * 0.3 * 0.1 * 0.005 * 7850)) / (2 * Math.PI), 0.03);
});
test('cracking follows the Eurocode curve, and vehicles the ISO shaking tests', () => {
  for (const [n, want] of [[2e6, 71], [5e6, 0.737 * 71], [1e8, 0.549 * 0.737 * 71], [2.5e5, 142]]) near(lasting(71, n) * 1.35, want, 0.002);
  assert.ok(felt('truck', 50).range > felt('car', 50).range && felt('car', 50).range > felt('machine', 50).range);
  near(landing(1e6), 2, 0.001); // put on all at once, a load does twice what it does at rest
  const model = findModel('bracket');
  const d = draw(model, { ...startSizes(model), thickness: 8 }, 1);
  const most = (life) => loadOf(d, { kg: 3, ids: [], way: 'down', held: 'back', on: 'edge', wall: 'through', life }).most;
  const [still, often, car, truck] = [undefined, 'often', 'car', 'truck'].map(most);
  assert.ok(still >= often && often > car && car > truck, [still, often, car, truck].join());
  assert.match(loadOf(draw(findModel('table'), startSizes(findModel('table')), 1), { kg: 10, ids: [], way: 'down', held: 'floor', life: 'truck' }).why, /walk/);
});
test('what it is bolted into matters as much as the bolt', () => {
  assert.equal(boltHolding(4100, 0, Infinity, 'concrete'), 10);
  assert.equal(boltHolding(4100, 0, Infinity, 'block'), null);
  const model = findModel('railing');
  const at = (wall) => loadOf(draw(model, startSizes(model), 1), { kg: 100, ids: [], way: 'front', held: 'bolted', wall });
  assert.equal(at('block').worst.id, 'wall');
  assert.ok(at('concrete').most > at('block').most && at('concrete').worst.id !== 'wall');
  assert.ok(at('block').bolts.need > at('block').bolts.n);
});

// ---- what is handed over
test('the workshop gets a drawing, a cutting file for each part, a bend list and a job card', () => {
  const kit = kitEdits(kits.find((one) => one.id === 'drip'));
  const flange = kitEdits(kits.find((one) => one.id === 'exhaust'));
  const files = (drawing) => unzipSync(packOf({ drawing, name: 'A thing', date: new Date('2026-12-27'), pdf: new Uint8Array([1]), step: 'x', checks: ['Look at this'], link: 'https://qutlas.com/draw/' }));
  const stand = files(draw(own, kit.sizes, 1, undefined, kit.edits));
  assert.match(strFromU8(stand['Bend list.csv']), /Hook,"Stainless steel, Round bar 8mm",[\d.]+,20,1,70,0,90/);
  assert.match(strFromU8(stand['Job card.csv']), /Buy in/);
  const plate_ = files(draw(own, flange.sizes, 1, undefined, flange.edits));
  assert.ok(plate_['Cutting/All 8mm mild steel.dxf'] && plate_['Cutting/Parts/1 Flange, 8mm mild steel, cut 1.dxf'] && plate_['3D/Whole.step'] && plate_['Drawing.pdf']);
  assert.match(strFromU8(plate_['Read first.txt']), /Look at this/);
});
test('a bend list adds up to the length that is cut', () => {
  const item = of(newForm('path', 'front', 0, 0, 0, { p: { r: 125 }, line: [[0, 0], [500, 0], [500, 600], [1100, 600]] })).items[0];
  const { list, long, r } = bendsOf(item);
  near(list.reduce((sum, one) => sum + one.push + (one.bend * Math.PI * r) / 180, 0), long, 0.001);
  assert.deepEqual(list.map((one) => [one.turn, one.bend]), [[0, 90], [180, 90], [0, 0]]);
});
test('3D files keep every piece, closed', () => {
  const { sizes, edits } = kitEdits(kits.find((one) => one.id === 'enclosure'));
  const skins = skinsOf(draw(own, sizes, 1, undefined, edits));
  assert.equal(skins.length, 2);
  for (const { triangles } of skins) { const seen = new Map(); for (let i = 0; i < triangles.length; i += 3) for (let k = 0; k < 3; k += 1) { const [a, b] = [triangles[i + k], triangles[i + ((k + 1) % 3)]]; seen.set(`${a},${b}`, (seen.get(`${a},${b}`) ?? 0) + 1); } assert.ok([...seen].every(([key, n]) => n === 1 && seen.get(key.split(',').reverse().join()) === 1)); }
  const glb = toGlb(skins);
  assert.equal(new DataView(glb.buffer).getUint32(8, true), glb.length);
  assert.equal(strFromU8(unzipSync(to3mf(skins, 'x'))['3D/3dmodel.model']).match(/<object /g).length, 2);
  assert.equal(toObj(skins).match(/^o /gm).length, 2);
  assert.match(cuttingFile(draw(own, sizes, 1, undefined, edits).pieces), /BEND/);
  assert.ok(partRects(draw(own, sizes, 1, undefined, edits), 'front').get('+2').w > 220);
});
test('a hole in the back of a box is not drawn in the front', async () => {
  const { viewArt } = await import('../app/lib/draw/art.ts');
  // Lines still showing once everything after them is painted.
  const inside = ([x, y], pts) => pts.reduce((hit, [ax, ay], i) => { const [bx, by] = pts[(i + 1) % pts.length]; return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !hit : hit; }, false);
  const count = (...cuts) => { const art = viewArt(drawn(of(tray(), ...cuts)), 'front', { x: 0, y: 0, w: 200, h: 100 }, 3).filter((one) => one.k === 'poly'); return art.filter((one, i) => one.open && !art.slice(i + 1).some((other) => other.fill && !other.open && inside([(one.pts[0][0] + one.pts[1][0]) / 2, (one.pts[0][1] + one.pts[1][1]) / 2], other.pts))).length; };
  const at = { x: 150, y: 30, z: 0, w: 20, h: 20 };
  assert.ok(count(hole(at)) > count() + 20, 'seen in the front');
  assert.ok(count(hole({ ...at, thru: 'far' })) < count() + 5, 'not when it is in the back');
});
test('cutting across leaves no slivers', async () => {
  const { knife } = await import('../app/lib/draw/frames.ts');
  const edits = of(plate());
  assert.equal(knife(edits, drawn(edits), 'front', [100, 200.4], [500, 200.4]).ids.length, 0, 'half a millimetre off the edge is no cut');
  assert.equal(knife(edits, drawn(edits), 'front', [100, 300], [500, 300]).ids.length, 2);
});
test('plates drawn by hand can be made of anything flat', () => {
  const made = (m, ...items) => drawn({ ...of(...items), made: { steel: m } }).pieces[0].material;
  assert.equal(made('oak', plate()), 'oak');
  assert.equal(made('acrylic', plate()), 'acrylic');
  assert.equal(made('oak', tray()), 'steel', 'only metal folds');
});
