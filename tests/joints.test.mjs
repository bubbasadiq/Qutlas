// Joining pieces: every joint, on every material it suits, leaves whole pieces that fit each other, and the cutting file agrees with the solid.
import assert from 'node:assert/strict';
import test from 'node:test';
import { remove } from '../app/lib/draw/edit.ts';
import { fixings, waysToJoin } from '../app/lib/draw/fixings.ts';
import { meetsOf, pairsIn } from '../app/lib/draw/joinery.ts';
import { carved, fitOf, loadKernel } from '../app/lib/draw/kernel.ts';
import { fromQuery, toQuery } from '../app/lib/draw/link.ts';
import { draw, findModel, startSizes } from '../app/lib/draw/models.ts';
import { put } from '../app/lib/draw/more.ts';
import { costCheck, orderText, parseOrder } from '../app/lib/steel-order.ts';
import { steelRates } from '../app/lib/steel-rates.ts';
import { joiningCharge, quoteOrder } from '../app/lib/steel-price.ts';

await loadKernel();
const own = findModel('own');
const make = (items, joints) => draw(own, startSizes(own), 1, undefined, { items, ...(joints ? { more: { joints } } : {}) });
const metals = ['steel', 'aluminium', 'copper'];
const flat = (id, view, x, y, z, w, h, t, m) => ({ type: 'shape', id, view, shape: 'square', x, y, z, w, h, t, m, ...(metals.includes(m) ? {} : { wood: true }) });
const bar = (id, x, y, z, length, section, more = {}) => ({ type: 'bar', id, view: 'front', x, y, z, length, size: 50, ...(section ? { section } : {}), ...more });
const sheets = {
  corner: (m, t) => [flat('+1', 'top', 200, 100, 10, 400, 200, t, m), flat('+2', 'side', 100, 160 + t / 2, t / 2, 200, 300, t, m)],
  shelf: (m, t) => [flat('+1', 'side', 150, 500, t / 2, 300, 1000, t, m), flat('+2', 'top', t + 300, 150, 400, 600, 300, t, m)],
  lap: (m, t) => [flat('+1', 'front', 200, 200, t / 2, 400, 200, t, m), flat('+2', 'front', 450, 200, 1.5 * t, 300, 200, t, m)],
  edges: (m, t) => [flat('+1', 'front', 200, 200, 50, 400, 200, t, m), flat('+2', 'front', 550, 200, 50, 300, 200, t, m)],
  crate: (m, t) => [flat('+1', 'front', 300, 150, 300, 600, 300, t, m), flat('+2', 'side', 300, 150, 300, 600, 300, t, m)],
};
const bars = {
  tee: (m) => [bar('+1', 300, 25, 25, 600, null, { m }), bar('+2', 300, 250, 25, 400, null, { turn: 90, m })],
  onplate: (m) => [bar('+1', 300, 100, 24.15, 600, 'pipe-48.3x2.5', { m }), flat('+2', 'front', 300, 100, 49.8, 300, 200, 3, m)],
  upright: (m) => [flat('+1', 'top', 100, 100, 5, 200, 200, 10, m), bar('+2', 100, 210, 100, 400, 'pipe-48.3x2.5', { turn: 90, m })],
  line: (m) => [bar('+1', 300, 100, 24.15, 600, 'pipe-48.3x2.5', { m }), bar('+2', 900, 100, 24.15, 600, 'pipe-48.3x2.5', { m })],
};
const timber = {
  tee: () => [bar('+1', 300, 35, 35, 600, 'timber-70x70', { m: 'oak' }), bar('+2', 300, 270, 35, 400, 'timber-70x45', { turn: 90, m: 'oak' })],
  crossing: () => [bar('+1', 300, 300, 35, 600, 'timber-70x70', { m: 'oak' }), bar('+2', 300, 300, 35, 600, 'timber-70x70', { turn: 90, m: 'oak' })],
  corner: () => [bar('+1', 300, 35, 35, 600, 'timber-70x70', { m: 'oak' }), bar('+2', 35, 300, 35, 600, 'timber-70x70', { turn: 90, m: 'oak' })],
  line: () => [bar('+1', 300, 300, 35, 600, 'timber-70x70', { m: 'oak' }), bar('+2', 900, 300, 35, 600, 'timber-70x70', { m: 'oak' })],
};
const all = [
  ...Object.entries(sheets).flatMap(([name, items]) => [['steel', 1], ['steel', 3], ['steel', 12], ['steel', 20], ['copper', 1], ['oak', 18], ['oak', 25], ['plywood', 18], ['acrylic', 5], ['glass', 8], ['granite', 20]].map(([m, t]) => [`${name} ${m} ${t}`, items(m, t)])),
  ...Object.entries(bars).flatMap(([name, items]) => ['steel', 'copper'].map((m) => [`bars ${name} ${m}`, items(m)])),
  ...Object.entries(timber).map(([name, items]) => [`timber ${name}`, items()]),
  ['sheet on timber', [flat('+1', 'front', 300, 100, 0.5, 300, 200, 1, 'steel'), bar('+2', 300, 100, 36, 600, 'timber-70x70', { m: 'oak' })]],
];
const weight = { steel: 7850, copper: 8940, oak: 720, plywood: 600, acrylic: 1180, glass: 2500, granite: 2700 };
const volume = ({ points: p, triangles: t }) => { let v = 0; for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3]; v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); } return Math.abs(v / 6); };

test('every joint, everywhere it can go', () => {
  const used = new Set();
  let count = 0;
  for (const [name, items] of all) {
    const plain = make(items);
    const before = fitOf(plain).clashes.length;
    const meets = meetsOf(plain, '+1', '+2');
    assert.ok(meets.length && meets[0].how !== 'apart', `${name} touches`);
    for (const { ways } of waysToJoin(meets[0].a.m, meets[0].b.m, meets)) for (const { id, why } of ways) {
      if (why) continue;
      used.add(id); count += 1;
      const drawing = make(items, { j: { a: '+1', b: '+2', how: id } });
      const fit = fitOf(drawing);
      assert.ok(fit.clashes.length <= before, `${name}, ${id}: the pieces run into each other`);
      assert.equal(fit.apart.length + fit.gone.length, 0, `${name}, ${id}: a piece falls in two`);
      assert.equal(drawing.joined.length, 1);
      assert.ok(!/undefined|NaN/.test(JSON.stringify([drawing.pieces.map((one) => one.size), drawing.joined])), `${name}, ${id}: ${drawing.joined[0].words}`);
      for (const solid of drawing.solids) {
        const piece = drawing.pieces.find((one) => one.key === solid.piece);
        if (!piece.flat || solid.less || solid.more || piece.flat.holes.some((hole) => hole.kind)) continue;
        const real = volume(carved(solid));
        assert.ok(Math.abs(real - (piece.kg * 1e9) / weight[piece.material]) < Math.max(30, real * 0.003), `${name}, ${id}: the cutting file and the solid differ`);
      }
    }
  }
  assert.ok(count > 800, `${count} tried`);
  assert.deepEqual(Object.keys(fixings).filter((id) => !used.has(id)), [], 'every joint has somewhere it can go');
});

test('a tenon, its mortise, and the length to cut', () => {
  const drawing = make(timber.tee(), { j: { a: '+1', b: '+2', how: 'tenon', size: 40 } });
  const [post, rail] = [drawing.pieces.find((one) => /mortise/.test(one.size)), drawing.pieces.find((one) => /tenon/.test(one.size))];
  assert.match(post.size, /mortise 40mm deep/);
  assert.match(rail.size, /cut 440mm long/);
  const at = (id) => volume(carved(drawing.solids.find((one) => one.part === id)));
  const gone = 600 * 70 * 70 - at('+1');
  assert.ok(gone > 1000 && Math.abs(gone - (at('+2') - 400 * 70 * 45)) < 1, 'what comes out of one is what is on the other');
});

test('bolts drill both pieces, in the cutting file, and are listed to buy', () => {
  const drawing = make(sheets.lap('steel', 3), { j: { a: '+1', b: '+2', how: 'bolt', size: 8, n: 4 } });
  const plates = drawing.pieces.filter((one) => one.flat);
  for (const plate of plates) { assert.equal(plate.flat.holes.length, 4 / (4 / 4)); assert.ok(plate.flat.holes.every((hole) => hole.d === 9)); assert.ok(plate.line, 'still priced'); }
  const bolts = drawing.pieces.find((one) => one.bought);
  assert.equal(bolts.quantity, 4);
  assert.match(bolts.size, /M8 x 20mm/);
  // The holes line up in space.
  const holes = drawing.solids.map(({ at, u, v, holes: list }) => list.map((hole) => [0, 1].map((i) => Math.round(at[i] + (u[i] / Math.hypot(...u)) * hole.x + (v[i] / Math.hypot(...v)) * hole.y))).map(String).sort());
  assert.deepEqual(holes[0], holes[1]);
});

test('only what suits the materials is offered', () => {
  const kinds = (a, b) => waysToJoin(a, b, []).flatMap(({ ways }) => ways.map((one) => one.id));
  const [steel, oak, mixed, odd] = [kinds('steel', 'steel'), kinds('oak', 'oak'), kinds('steel', 'oak'), kinds('steel', 'aluminium')];
  assert.ok(steel.includes('fillet') && steel.includes('pop') && steel.includes('grooved') && !steel.includes('nail') && !steel.includes('dovetail'));
  assert.ok(oak.includes('dovetail') && oak.includes('nail') && oak.includes('pva') && !oak.includes('fillet') && !oak.includes('pop'));
  assert.ok(mixed.includes('coachbolt') && !mixed.includes('fillet') && !mixed.includes('tenon'));
  assert.ok(odd.includes('pop') && !odd.includes('fillet') && !odd.includes('braze'), 'aluminium is not welded to steel');
  assert.ok(kinds('granite', 'granite').includes('resin') && !kinds('granite', 'granite').includes('bolt'));
});

test('three pieces join where they touch, gaps are told, and links keep joints', () => {
  const items = [bar('+1', 25, 300, 25, 600, null, { turn: 90 }), bar('+2', 575, 300, 25, 600, null, { turn: 90 }), bar('+3', 300, 300, 25, 500, null)];
  const drawing = make(items);
  assert.deepEqual(pairsIn(drawing, ['+1', '+2', '+3']).map(({ a, b }) => a + b), ['+1+3', '+2+3']);
  const far = make([items[0], { ...items[2], x: 312, length: 500 }]);
  const [meet] = meetsOf(far, '+1', '+3');
  assert.equal(meet.how, 'apart');
  assert.deepEqual(meet.shift.map(Math.round), [-12, 0, 0]);
  const spec = { model: 'own', sizes: startSizes(own), units: 1, edits: { items, more: { joints: { j1: { a: '+1', b: '+3', how: 'fillet', size: 4, run: 'round', by: 'MIG' } } } } };
  assert.deepEqual(fromQuery(new URLSearchParams(toQuery(spec))).edits.more.joints, spec.edits.more.joints);
  const old = { ...spec, edits: { items, more: { welds: { w1: { a: '+1', b: '+3', kind: 'fillet', size: 3, round: true } } } } };
  assert.deepEqual(fromQuery(new URLSearchParams(toQuery(old))).edits.more, { joints: { w1: { a: '+1', b: '+3', how: 'fillet', size: 3 } } }, 'old welds come back as joints');
  const bad = { ...spec, edits: { items, more: { joints: { x: { a: '+1', b: '+1', how: 'fillet' }, y: { a: '+1', b: '+3', how: 'toString' }, z: { a: '+1', b: '+3', how: 'pop', n: -4 } } } } };
  assert.equal(fromQuery(new URLSearchParams(toQuery(bad))).edits.more, undefined);
  assert.equal(remove(put(spec.edits, 'joints', 'j2', { a: '+2', b: '+3', how: 'epoxy' }), ['+3']).more, undefined);
});

test('joining is charged at the set rates, once, with only VAT on top', () => {
  assert.deepEqual(steelRates.joining, { weldPerMetre: 200, perRivet: 150, perBoltHole: 150, perWoodJoint: 150 });
  const plates = sheets.lap('steel', 3);
  const plain = make(plates);
  const bolted = make(plates, { j: { a: '+1', b: '+2', how: 'bolt', size: 8, n: 4 } });
  assert.deepEqual(bolted.charge, { weld: 0, rivets: 0, holes: 8, wood: 0, other: 0 });
  assert.deepEqual(bolted.pieces.filter((one) => one.line).map((one) => one.line), plain.pieces.map((one) => one.line), 'the holes are not charged again as cutting');
  const riveted = make(plates, { j: { a: '+1', b: '+2', how: 'pop', n: 6 } });
  assert.deepEqual(riveted.charge, { weld: 0, rivets: 6, holes: 0, wood: 0, other: 0 });
  const tube = make(bars.tee('steel'), { j: { a: '+1', b: '+2', how: 'fillet', size: 3, run: 'round' } });
  assert.equal(tube.charge.weld, 200, 'all round a 50mm tube');
  assert.equal(make(timber.tee(), { j: { a: '+1', b: '+2', how: 'tenon' } }).charge.wood, 1);
  for (const how of ['vee', 'epoxy']) assert.equal(make(sheets.edges('steel', 12), { j: { a: '+1', b: '+2', how } }).charge.other, 1, `${how} has no rate`);
  const three = draw(own, startSizes(own), 3, undefined, { items: plates, more: { joints: { j: { a: '+1', b: '+2', how: 'pop', n: 6 } } } });
  assert.equal(three.charge.rivets, 18);

  const steel = plain.pieces.map((one) => one.line);
  const options = { primer: false, delivery: 'collect', shared: true };
  const now = new Date('2026-12-28T09:00:00Z');
  const joining = { type: 'joining', weld: 5000, rivets: 10, holes: 8, wood: 0, quantity: 1 };
  const [without, with_] = [quoteOrder(steel, options, now), quoteOrder([...steel, joining], options, now)];
  assert.equal(joiningCharge(joining), 3980); // (1,000 + 1,500 + 1,200) and 7.5%, to the next 5
  assert.equal(with_.lines.at(-1).charged, 3980);
  assert.equal(with_.lines.reduce((sum, one) => sum + one.charged, 0), with_.total);
  assert.ok(with_.total - without.total >= 3980 && with_.total - without.total < 4300, `${with_.total - without.total}, with the card fee`);
  assert.ok(with_.readyDate > without.readyDate);
  assert.ok(quoteOrder([joining], options, now).errors.length);
  const customer = { name: 'Ada', email: 'a@b.co', phone: '08012345678', address: 'x', notes: '' };
  assert.deepEqual(parseOrder({ lines: [...steel, joining], options, customer }).lines, [...steel, joining]);
  assert.equal(parseOrder({ lines: [{ ...joining, weld: -5 }], options, customer }), null);
  assert.equal(parseOrder({ lines: [{ ...joining, quantity: 2 }], options, customer }), null);
  assert.match(orderText(with_, options, 'QS-1'), /Joining, as drawn: 5m of weld, 10 rivets, 8 bolt holes\. ₦3,980/);
  assert.match(costCheck(with_), /joining ₦3,700/);
});
