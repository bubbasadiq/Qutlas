import assert from 'node:assert/strict';
import test from 'node:test';
import { atCorners, bitAt, newBit, resized, sideAt, sideList, spotOnSide, troubles } from '../app/lib/draw/block.ts';
import { bodyOf } from '../app/lib/draw/body.ts';
import { aboutOf, fitOf, loadKernel, joined } from '../app/lib/draw/kernel.ts';
import { fromQuery, toQuery } from '../app/lib/draw/link.ts';
import { blocky, lumpOf, sturdier } from '../app/lib/draw/lump.ts';
import { snagsOf } from '../app/lib/draw/making.ts';
import { draw, findModel } from '../app/lib/draw/models.ts';
import { readRequest } from '../app/lib/draw/read.ts';
import { bodyFrom, facesOf, moves, pulled } from '../app/lib/draw/solve.ts';
import { sideRows, workedPages } from '../app/lib/draw/worked.ts';
import { fill } from '../app/lib/draw/tets.ts';

await loadKernel();
const own = findModel('own');
const block = (w, h, deep, cuts, more = {}) => ({ id: '+1', type: 'form', form: 'block', view: 'front', x: w / 2, y: h / 2, z: deep / 2, p: { w, h, deep, r: 0, round: 0, ...more }, w: 1, h: 1, t: 1, ...(cuts ? { cuts } : {}) });
const drawn = (...items) => draw(own, { deep: 0, tube: 40 }, 1, undefined, { items });
const near = (got, want, within, what) => assert.ok(Math.abs(got - want) <= Math.abs(want) * within, `${what}: ${got}, should be ${want}`);
const pushed = (item, held, on, f) => {
  const skin = joined(drawn(item));
  const filled = fill({ points: skin.points.map((n, i) => (i % 3 === 2 ? -n : n)), triangles: skin.triangles }, 1000);
  const body = bodyFrom(filled.points, filled.tets, () => 210000);
  const n = body.nodes.length / 3;
  const at = (i) => [0, 1, 2].map((k) => body.nodes[i * 3 + k]);
  const stuck = new Uint8Array(n * 3);
  for (let i = 0; i < n; i += 1) if (held(at(i))) stuck.fill(1, i * 3, i * 3 + 3);
  const faces = facesOf(body).filter(on);
  const area = faces.reduce((sum, one) => sum + one.area, 0);
  const force = new Float64Array(n * 3);
  for (const one of faces) for (const i of one.n.slice(3)) for (let k = 0; k < 3; k += 1) force[i * 3 + k] += (f[k] * one.area) / area / 3;
  const x = moves(body, force, stuck);
  return { x, stress: pulled(body, x), at, n };
};

test('a solid is filled with small blocks that meet face to face and leave no gaps', () => {
  for (const item of [block(100, 40, 60), block(100, 40, 60, [{ id: 'c1', on: 'top', kind: 'hole', shape: 'round', x: 0, y: 0, w: 20, h: 20, d: 0 }, { id: 'c2', on: 'front', kind: 'pocket', shape: 'square', x: 0, y: 0, w: 50, h: 20, d: 12, r: 4 }]), block(50, 120, 50, undefined, { round: 1 })]) {
    const skin = joined(drawn(item));
    const { points, tets } = fill(skin, 1000);
    const met = new Map();
    let volume = 0;
    for (let i = 0; i < tets.length; i += 4) {
      const p = [0, 1, 2, 3].map((j) => [0, 1, 2].map((k) => points[tets[i + j] * 3 + k]));
      const [u, v, w] = [1, 2, 3].map((j) => p[j].map((n, k) => n - p[0][k]));
      const v6 = u[0] * (v[1] * w[2] - v[2] * w[1]) - u[1] * (v[0] * w[2] - v[2] * w[0]) + u[2] * (v[0] * w[1] - v[1] * w[0]);
      assert.ok(v6 > 0);
      volume += v6 / 6;
      for (const out of [0, 1, 2, 3]) { const key = [0, 1, 2, 3].filter((j) => j !== out).map((j) => tets[i + j]).sort((a, b) => a - b).join(); met.set(key, (met.get(key) ?? 0) + 1); }
    }
    assert.ok([...met.values()].every((n) => n <= 2));
    const edges = new Map();
    for (const [key, n] of met) if (n === 1) { const [a, b, c] = key.split(','); for (const one of [`${a},${b}`, `${b},${c}`, `${a},${c}`]) edges.set(one, (edges.get(one) ?? 0) + 1); }
    assert.ok([...edges.values()].every((n) => n % 2 === 0), 'the outside closes up');
    near(volume, aboutOf({ drawing: drawn(item), ids: [] }).cm3 * 1000, 0.02, 'volume');
  }
});

test('solids bend, stretch and gather stress as the textbooks say', () => {
  const bent = pushed(block(200, 30, 20), (p) => p[0] < 0.01, (face) => face.out[0] > 0.99, [0, -1000, 0]);
  let dip = 0;
  for (let i = 1; i < bent.x.length; i += 3) dip = Math.max(dip, -bent.x[i]);
  near(dip, (1000 * 200 ** 3) / (3 * 210000 * 45000) + (1000 * 200) / ((5 / 6) * 600 * (210000 / 2.6)), 0.03, 'dip at the end');
  let pull = 0;
  for (let i = 0; i < bent.n; i += 1) if (Math.abs(bent.at(i)[0] - 100) < 4) pull = Math.max(pull, bent.stress[i * 6]);
  near(pull, (1000 * 102 * 15) / 45000, 0.05, 'stress half way');
  const hole = pushed(block(300, 100, 20, [{ id: 'c1', on: 'front', kind: 'hole', shape: 'round', x: 0, y: 0, w: 20, h: 20, d: 0 }]), (p) => p[0] < 0.01, (face) => face.out[0] > 0.99, [100000, 0, 0]);
  let top = 0;
  for (let i = 0; i < hole.n; i += 1) if (Math.abs(hole.at(i)[0] - 150) < 15) top = Math.max(top, hole.stress[i * 6]);
  near(top, 2.507 * (100000 / (80 * 20)), 0.08, 'beside a hole');
});

test('a load on a block is answered, whatever holds it', () => {
  const corners = atCorners(block(120, 40, 80, [{ id: 'c1', on: 'top', kind: 'hole', shape: 'round', x: 0, y: 0, w: 13, h: 13, d: 0 }]), 'c1');
  const plain = drawn(block(300, 40, 40));
  assert.equal(blocky(plain), true);
  const base = { kg: 100, ids: [], way: 'down', held: 'left', on: 'edge' };
  const one = lumpOf({ drawing: plain, load: base });
  near(one.use['+1'], (981 * 285) / (40 ** 3 / 6) / 138, 0.12, 'use');
  near(one.most, 100 / one.use['+1'], 0.1, 'takes');
  for (const held of ['floor', 'bolted', 'back', 'left', 'right', 'sides', 'holes']) { const got = lumpOf({ drawing: drawn(block(120, 40, 80, corners)), load: { ...base, held, on: undefined } }); assert.equal(got.why, undefined, held); assert.ok(got.most > 0 && Number.isFinite(got.sag), held); assert.ok(got.skin[0].use.every((n) => n >= 0 && Number.isFinite(n))); }
  assert.ok(lumpOf({ drawing: plain, load: { ...base, life: 'often' } }).most < one.most);
  assert.equal(lumpOf({ drawing: plain, load: { ...base, held: 'holes' } }).why, 'There are no holes to hold it by.');
  const post = lumpOf({ drawing: drawn(block(20, 400, 20)), load: { ...base, kg: 1000, held: 'bolted', on: undefined } });
  near(post.use['+1'], (2 * 9810 * 4 * 400 ** 2) / (Math.PI ** 2 * 210000 * (20 ** 4 / 12)), 0.12, 'a slim post bows');
  const grown = sturdier({ model: 'own', sizes: { deep: 0, tube: 40 }, edits: { items: [block(200, 20, 40)] }, load: { ...base, kg: 400 } });
  assert.ok(grown.done && grown.edits.items[0].p.h > 20);
});

test('everything worked into a block is where it says, on every side', () => {
  for (const on of sideList) for (const kind of ['hole', 'pocket', 'slot', 'boss']) {
    const plain = block(100, 80, 60);
    const bit = newBit(plain, on, kind);
    const item = { ...plain, cuts: [bit] };
    const drawing = drawn(item);
    near(aboutOf({ drawing, ids: [] }).cm3, bodyOf(item).mm3 / 1000, 0.01, `${kind} on the ${on}`);
    assert.equal(fitOf(drawing).apart.length, 0);
    assert.equal(bitAt(item, spotOnSide(item.p, on, bit.x, bit.y, kind === 'boss' ? -bit.d : bit.d || 10))?.id, bit.id);
    assert.deepEqual(snagsOf(drawing, { items: [item] }), [], `${kind} on the ${on} can be made as it is first put`);
    const back = fromQuery(new URLSearchParams(toQuery({ model: 'own', sizes: { deep: 0, tube: 40 }, units: 1, edits: { items: [item] } })));
    assert.deepEqual(back.edits.items[0].cuts, item.cuts);
  }
  assert.deepEqual(sideAt(block(100, 80, 60), [100, 50, 20], [1, 0, 0]), { on: 'right', at: [-10, 10] });
  const near_ = { ...block(100, 40, 60), cuts: [{ id: 'c1', on: 'top', kind: 'hole', shape: 'round', x: -40, y: 0, w: 8, h: 8, d: 0 }] };
  assert.equal(resized(near_, { w: 200 }).cuts[0].x, -90); // still 10mm from its edge
});

test('what a workshop cannot cut is said, with a way to put it right', () => {
  const bad = { ...block(100, 60, 60), cuts: [{ id: 'c1', on: 'top', kind: 'pocket', shape: 'square', x: 0, y: 0, w: 40, h: 30, d: 59, r: 0 }, { id: 'c2', on: 'front', kind: 'hole', shape: 'round', x: 48, y: 0, w: 5, h: 5, d: 0 }] };
  assert.deepEqual(troubles(bad, true).map((one) => one.key), ['corner:c1', 'floor:c1', 'edge:c2', 'long:c2']);
  let edits = { items: [bad] };
  for (let go = 0; go < 4; go += 1) for (const snag of snagsOf(draw(own, { deep: 0, tube: 40 }, 1, undefined, edits), edits)) if (snag.fix) edits = snag.fix.go(edits);
  assert.deepEqual(troubles(edits.items[0], true), []);
});

test('blocks can be asked for in words, and a bad link cannot bring in a bad one', () => {
  const said = (words) => readRequest(words).spec.edits.items[0];
  const one = said('aluminium block 120x80x30 with 4 holes of 9mm at the corners and a pocket 60 x 40, 12 deep');
  assert.deepEqual([one.p.w, one.p.deep, one.p.h, one.cuts.length], [120, 80, 30, 5]);
  assert.equal(said('shaft 40mm x 200mm').p.round, 1);
  assert.equal(readRequest('concrete block wall').kind, 'unknown');
  const bad = { model: 'own', sizes: { deep: 0, tube: 40 }, units: 1, edits: { items: [{ ...block(100, 40, 60), cuts: [{ id: 'c1', on: 'inside', kind: 'hole', shape: 'round', x: 0, y: 0, w: 1e9, h: 5, d: -4 }] }] } };
  assert.deepEqual(fromQuery(new URLSearchParams(toQuery(bad))).edits.items[0].cuts, []);
});

test('what presses a block to the floor holds it before its bolts do', () => {
  const corners = [[-50, -52], [50, -52], [-50, 52], [50, 52]].map(([x, y], i) => ({ id: `h${i}`, on: 'top', kind: 'hole', shape: 'round', x, y, w: 12, h: 12, d: 0 }));
  const drawing = drawn(block(130, 40, 135, [...corners, { id: 'p', on: 'front', kind: 'pocket', shape: 'square', x: 0, y: 0, w: 50, h: 20, d: 20, r: 4 }]));
  const down = lumpOf({ drawing, load: { ids: [], kg: 30000, way: 'down', held: 'bolted' } });
  assert.ok(down.bolts.pull < 200, `bolts pulled ${down.bolts.pull}`);
  assert.ok(down.worst.id !== 'wall');
  const aside = lumpOf({ drawing: drawn(block(130, 300, 135, corners)), load: { ids: [], kg: 1000, way: 'side', held: 'bolted' } });
  assert.ok(aside.bolts.pull > 5000, 'pushed over, they are pulled');
});

test('round bars, bushes and cubes are read the way people say them, and centimetres are seen for what they are', () => {
  const p = (words) => readRequest(words).spec.edits.items[0].p;
  assert.deepEqual([p('a solid steel cube 50mm')].map(({ w, h, deep }) => [w, h, deep]), [[50, 50, 50]]);
  for (const words of ['steel shaft 40mm diameter 300 long', 'steel bar 40mm round 300 long', 'round steel bar 40mm across 300 long']) assert.deepEqual([p(words).w, p(words).h, p(words).round], [40, 300, 1], words);
  assert.equal(Number(readRequest('aluminium bush 30mm across 40 long with 20mm hole').spec.edits.more.vars.bore), 20);
  const { sizes } = readRequest('table 120x60x75').spec;
  assert.deepEqual([sizes.length, sizes.width, sizes.height], [1200, 600, 750]);
});

test('every worked side gets a page that says where each thing goes', () => {
  const item = block(100, 40, 60, [{ id: 'a', on: 'top', kind: 'hole', shape: 'round', x: -30, y: 10, w: 10, h: 10, d: 0 }, { id: 'b', on: 'front', kind: 'pocket', shape: 'square', x: 0, y: 0, w: 40, h: 20, d: 12, r: 4 }]);
  const pages = workedPages([{ item, name: 'Block' }]);
  assert.equal(pages.length, 2);
  assert.match(sideRows(item, 'top')[0], /Hole 10mm, right through\. 20 from the left, 40 from the front\./);
  const words = pages[0].filter((one) => one.k === 'text').map((one) => one.s);
  for (const n of ['100', '60', '20', '40']) assert.ok(words.includes(n), n);
});

test('a roof over a pocket carries what a hand calculation says, and no hole is lost when the block grows', () => {
  let last = 0;
  for (const [deep, least, most] of [[60, 9000, 17000], [80, 13000, 22000], [135, 28000, 40000]]) {
    const y = deep / 2 - 15;
    const holes = [[-50, y], [50, y], [-50, -y], [50, -y]].map(([x, z], i) => ({ id: `h${i}`, on: 'top', kind: 'hole', shape: 'round', x, y: z, w: 12, h: 12, d: 0 }));
    const got = lumpOf({ drawing: drawn(block(130, 40, deep, [...holes, { id: 'p', on: 'front', kind: 'pocket', shape: 'square', x: 0, y: 0, w: 50, h: 20, d: 20, r: 4 }])), load: { ids: [], kg: 1000, way: 'down', held: 'bolted' } });
    assert.equal(got.bolts.n, 4);
    assert.ok(got.most > least && got.most < most && got.most > last, `${deep}: ${got.most}`);
    last = got.most;
  }
});

test('how many holes is never taken for how big', () => {
  const holes = (words) => readRequest(words).spec.edits.items[0].cuts.map((one) => one.w);
  assert.deepEqual(holes('aluminium block 100x60x25 with 4 holes'), [10, 10, 10, 10]);
  assert.deepEqual(holes('block 100x60x25 4 x 6mm holes'), [6, 6, 6, 6]);
  assert.deepEqual(holes('block 100x60x25 with 4 M8 holes'), [8, 8, 8, 8]);
  assert.deepEqual(holes('block 100x60x25 with an 8mm hole'), [8]);
  assert.deepEqual(holes('block 80mm with a hole'), [10]);
});
