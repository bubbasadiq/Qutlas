import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { handle } from '../server/src/app.ts';
import { answer } from '../server/src/env.ts';
import { Ledger } from '../server/src/ledger.ts';
import { Parts } from '../server/src/parts.ts';
import { designsIn, plansIn, plansOfLines } from '../app/lib/draw/parts.ts';
import { toQuery } from '../app/lib/draw/link.ts';
import { draw, findModel } from '../app/lib/draw/models.ts';
import { readRequest } from '../app/lib/draw/read.ts';
import { adviceError, families, learnedFrom, pressTo, sheetNumber } from '../app/lib/record.ts';
import { stuff } from '../app/lib/draw/stuff.ts';

const database = () => {
  const db = new DatabaseSync(':memory:');
  return { db, all: (query, ...values) => db.prepare(query).all(...values).map((row) => ({ ...row })), atomic: (work) => { db.exec('BEGIN'); try { const done = work(); db.exec('COMMIT'); return done; } catch (error) { db.exec('ROLLBACK'); throw error; } } };
};
function world() {
  const it = { now: Date.parse('2026-12-28T10:00:00Z') };
  const env = { OPS_EMAIL: 'ops@qutlas.com', ALLOWED_ORIGINS: 'https://qutlas.com', SITE_URL: 'https://qutlas.com' };
  it.book = new Ledger({ ...database(), wake: () => {} }, env, () => it.now);
  it.parts = new Parts(database(), () => it.now);
  env.BOOK = { idFromName: () => 0, get: () => new Proxy({}, { get: (_, name) => async (...args) => structuredClone(await it.book[name](...structuredClone(args))) }) };
  env.RECORD = { idFromName: () => 0, get: () => ({ call: (name, args) => answer(() => it.parts[name](...structuredClone(args))) }) };
  it.cookie = '';
  it.ask = async (path, body, { cookie = it.cookie, origin = 'https://qutlas.com' } = {}) => { const said = await handle(new Request(`https://api.qutlas.com${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { Origin: origin, ...(cookie ? { Cookie: `r=${cookie}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), env); return { status: said.status, headers: said.headers, ...(await said.json()) }; };
  it.signIn = async () => { it.now += 61000; await it.ask('/api/record/code', {}); const mail = it.book.store.all("SELECT body FROM mail WHERE key LIKE 'code-%' ORDER BY due DESC LIMIT 1")[0]; const code = JSON.parse(mail.body).subject.slice(0, 6); const said = await it.ask('/api/record/in', { code }); it.cookie = /r=([0-9a-f]{48})/.exec(said.headers.get('Set-Cookie'))[1]; };
  it.mails = () => it.book.store.all('SELECT key, body FROM mail').map((one) => ({ key: one.key, ...JSON.parse(one.body) }));
  return it;
}
const lines = [{ type: 'sheet', thickness: 3, shape: 'rectangle', width: 200, length: 300, holes: 2, holeDiameter: 12, bends: 1, quantity: 4 }, { type: 'length', sectionId: 'tube-40x40x2', length: 800, ends: 'square', holes: 0, quantity: 2 }];
const customer = { name: 'Ada Obi', email: 'ada@example.com', phone: '08012345678', address: 'Collect', notes: '' };
const paidOrder = (it, notes = '') => { const { reference } = it.book.addOrder({ customer: { ...customer, notes }, delivery: 'collect', total: 1000, summary: 'Steel order {reference}\n1. A plate', cost: '', paying: true, print: Math.random().toString(), lines: JSON.stringify(lines) }); it.book.settle(reference, { paid: true, amountKobo: 100000, expectedKobo: 100000, metadata: {}, email: '' }); return reference; };

test('every material has a number of its own', () => {
  assert.deepEqual(Object.keys(families).sort(), Object.keys(stuff).sort());
  assert.equal(new Set(Object.values(families)).size, Object.keys(families).length);
  assert.equal(sheetNumber('plywood', 14, 3), 'PLY-01.1-B014-S03');
});

test('an order goes from paid to checked, and everyone sees only what is theirs', async () => {
  const it = world();
  const ref = paidOrder(it);
  assert.equal((await it.ask('/api/record')).status, 401);
  assert.equal((await it.ask('/api/record', undefined, { origin: 'https://evil.example' })).status, 403);
  await it.signIn();
  assert.equal((await it.ask('/api/record', undefined, { origin: 'https://evil.example' })).status, 403);
  let desk = await it.ask('/api/record?who=Bubba');
  assert.deepEqual(desk.orders.map((one) => one.ref), [ref]);

  const order = await it.ask(`/api/record/orders/${ref}`);
  assert.deepEqual(order.lines, lines);
  const { plans, title } = plansIn(order.text, order.lines);
  assert.equal(plans.length, 2);
  const { job } = await it.ask('/api/record/jobs', { ref, title, design: '', plans, by: 'Bubba' });
  assert.equal(job.name, 'Ada Obi');
  assert.equal((await it.ask('/api/record/jobs', { ref, title, plans, by: 'Bubba' })).status, 409);
  desk = await it.ask('/api/record');
  assert.equal(desk.orders.length, 0);

  // The workshop, with nothing but its link.
  const shop = (path = '', body) => it.ask(`/api/job/${job.key}${path}`, body, { cookie: '' });
  let sheet = await shop();
  assert.equal(sheet.parts.length, 2);
  assert.ok(!/Ada|ada@|0801/.test(JSON.stringify(sheet)), 'no customer details');
  assert.equal(sheet.parts[0].press.set, 91.5);
  const [plate, tube] = sheet.parts;
  const good = { width: 200.4, height: 300, hole: 12.1, angle: 89.5 };
  assert.match((await shop(`/parts/${plate.code}`, { by: 'Musa', sheets: [], set: 91.5, got: good })).error, /sheet/);
  const { ids } = await shop('/sheets', { material: 'steel', t: 3, size: '2440 x 1220', supplier: 'Dei-Dei', mark: 'H123', got: 2.9, n: 2, by: 'Musa' });
  assert.deepEqual(ids, ['STL-01.1-B001-S01', 'STL-01.1-B001-S02']);
  assert.match((await shop(`/parts/${plate.code}`, { by: 'Musa', sheets: [ids[0]], set: 91.5, got: { width: 200 } })).error, /every measurement/);
  assert.deepEqual((await shop(`/parts/${plate.code}`, { by: 'Musa', sheets: [ids[0]], set: 91.5, got: { ...good, width: 204 } })).out, ['width']);

  // Sent back, made again, and both kept.
  assert.equal((await it.ask(`/api/record/parts/${plate.code}`, { passed: false, by: 'Bubba', note: 'Too wide' })).ok, true);
  assert.equal((await shop()).parts[0].note, 'Too wide');
  assert.deepEqual((await shop(`/parts/${plate.code}`, { by: 'Musa', sheets: [ids[0]], set: 92, got: good })).out, []);
  assert.match((await it.ask(`/api/record/parts/${plate.code}`, { passed: true, by: ' musa ' })).error, /someone else/);
  assert.match((await it.ask(`/api/record/parts/${plate.code}`, { passed: true, by: 'Bubba' })).error, /Pass STL-01.1-B001-S01 first/);
  assert.match((await it.ask(`/api/record/sheets/${ids[0]}`, { state: 'passed', by: 'Musa' })).error, /someone else/);
  assert.equal((await it.ask(`/api/record/sheets/${ids[0]}`, { state: 'passed', by: 'Bubba' })).ok, true);
  assert.equal((await it.ask(`/api/record/sheets/${ids[1]}`, { state: 'failed', by: 'Bubba' })).ok, true);
  assert.match((await shop(`/parts/${tube.code}`, { by: 'Musa', sheets: [ids[1]], got: { length: 800 } })).error, /cannot be used/);
  assert.equal((await it.ask(`/api/record/parts/${plate.code}`, { passed: true, by: 'Bubba' })).ok, true);
  assert.match((await it.ask(`/api/record/jobs/${ref}/close`, { by: 'Bubba' })).error, /not passed/);

  // The customer can follow it, and sees no measurement, sheet or name.
  const seen = await it.ask(`/api/part/${job.view}`, undefined, { cookie: '' });
  assert.deepEqual(seen.parts.map((one) => one.state), ['passed', 'waiting']);
  assert.ok(!/Musa|Bubba|STL-|200\.4/.test(JSON.stringify(seen)));
  const alone = await it.ask(`/api/part/${plate.code}`, undefined, { cookie: '' });
  assert.equal(alone.parts.length, 1);
  assert.equal((await it.ask('/api/part/ZZZZZZZZ', undefined, { cookie: '' })).status, 404);

  await shop(`/parts/${tube.code}`, { by: 'Musa', sheets: [ids[0]], got: { length: 800 } });
  await it.ask(`/api/record/parts/${tube.code}`, { passed: true, by: 'Bubba' });
  assert.equal((await it.ask(`/api/record/jobs/${ref}/close`, { by: 'Bubba' })).job.state, 'closed');
  assert.equal((await shop()).status, 410);
  const told = it.mails().filter((one) => one.to === 'ada@example.com' && one.key.endsWith(ref) && /^(begun|made)/.test(one.key));
  assert.deepEqual(told.map((one) => one.key.split('-')[0]).sort(), ['begun', 'made']);
  assert.ok(told.every((one) => one.text.includes(`https://qutlas.com/part/#${job.view}`)));

  desk = await it.ask('/api/record');
  assert.equal(desk.totals.whole, 1);
  assert.equal(desk.totals.again, 1);
  assert.equal(desk.learned.bends['steel|3'].n, 2, 'the one sent back taught something too');
  assert.ok(desk.log.some((one) => one.what === 'Opened the job') && desk.log.some((one) => one.who === 'Customer'));
  const { rows } = await it.ask('/api/record/everything');
  assert.equal(rows.length, 3);
  // A new link stops the old one.
  const other = paidOrder(it); const two = (await it.ask('/api/record/jobs', { ref: other, title, plans, by: 'Bubba' })).job;
  const { key } = await it.ask(`/api/record/jobs/${other}/link`, { by: 'Bubba' });
  assert.equal((await it.ask(`/api/job/${two.key}`, undefined, { cookie: '' })).status, 404);
  assert.equal((await it.ask(`/api/job/${key}`, undefined, { cookie: '' })).status, 200);
});

test('nothing is made from an order that is not paid, and rubbish is turned away', async () => {
  const it = world();
  await it.signIn();
  const { reference } = it.book.addOrder({ customer, delivery: 'collect', total: 1000, summary: '{reference}', cost: '', paying: true, print: 'x', lines: '[]' });
  const plans = plansOfLines(lines);
  assert.equal((await it.ask('/api/record/jobs', { ref: reference, title: '', plans, by: 'Bubba' })).status, 409);
  for (const wrong of [[], [{ ...plans[0], material: 'gold' }], [{ ...plans[0], checks: [{ key: 'width', want: '1', give: 1 }] }], [{ ...plans[0], n: -1 }], ['x'], [null]]) assert.equal((await it.ask('/api/record/jobs', { ref: 'QJ-261228-ABCDEF', title: '', plans: wrong, by: 'Bubba' })).status, 400);
  assert.equal((await it.ask('/api/record/jobs', { ref: 'QJ-261228-ABCDEF', title: '', plans, by: '' })).status, 400);
  assert.equal((await it.ask('/api/record/sheets', { material: 'steel', t: 3, got: 0, n: 1, by: 'B' })).status, 400);
  assert.equal((await it.ask('/api/record/sheets/STL-01.1-B001-S01', { state: 'passed', by: 'B' })).status, 404);
});

test('the order book made before the record still opens', () => {
  const store = database();
  store.db.exec("CREATE TABLE orders (ref TEXT PRIMARY KEY, at INTEGER, state TEXT, name TEXT, phone TEXT, email TEXT, address TEXT, notes TEXT, delivery TEXT, total INTEGER, paid INTEGER, summary TEXT, cost TEXT, print TEXT, access TEXT, asked INTEGER, due INTEGER, done INTEGER)");
  store.db.exec("INSERT INTO orders VALUES ('QS-261201-AAAAAA', 1, 'paid', 'Old', '', '', '', '', '', 5, 5, 'words', '', '', '', 0, NULL, 0)");
  const book = new Ledger({ ...store, wake: () => {} }, {}, () => Date.parse('2026-12-28T10:00:00Z'));
  assert.equal(book.one('QS-261201-AAAAAA').lines, '');
  assert.equal(book.toMake().length, 1);
  new Ledger({ ...store, wake: () => {} }, {});
});

test('the press is told better the more it bends', () => {
  const bend = (set, angle) => ({ material: 'stainless', t: 2, checks: [{ key: 'angle', want: 90, give: 1 }], set, got: { angle } });
  assert.deepEqual(pressTo('stainless', 2, 90), { set: 93, from: 0 });
  assert.equal(pressTo('plywood', 18, 90), null);
  // This press really comes back 5 degrees.
  const all = Array.from({ length: 20 }, () => bend(95, 90));
  assert.equal(pressTo('stainless', 2, 90, learnedFrom(all)).set, 94.5);
  assert.equal(pressTo('stainless', 2, 45, learnedFrom(all)).set, 47.5);
  assert.equal(pressTo('stainless', 3, 90, learnedFrom(all)).set, 93, 'one thickness says nothing about another');
  const errors = adviceError(all);
  assert.ok(errors[0] === 2 && errors.at(-1) <= 0.5, errors.join());
  assert.equal(pressTo('stainless', 2, 90, learnedFrom([bend(9, 90)])).set, 93, 'a slip of the finger is left out');
});

test('drawings become parts, whatever they are', () => {
  for (const words of ['Bracket 150mm for 50kg', 'Table 1200x600x750', 'steel tray 300x200x50 2mm', 'aluminium block 100x50x20 with 4 holes', 'curved stool with a dished seat', 'gate 3m wide', 'door handle 200mm', 'cabinet 800x400x900']) {
    const { spec } = readRequest(words);
    const link = `https://qutlas.com/draw/#${toQuery(spec)}`;
    const { plans, title, design } = plansIn(`Open the drawing:\n${link}`, null);
    assert.ok(plans.length && title && design, words);
    for (const plan of plans) { assert.ok(plan.name && plan.size && plan.n > 0 && !/undefined|NaN/.test(JSON.stringify(plan)), `${words}: ${JSON.stringify(plan)}`); for (const check of plan.checks) assert.ok(check.want > 0, `${words}: ${JSON.stringify(plan)}`); }
    assert.ok(plans.some((plan) => plan.checks.length), words);
    const drawing = draw(findModel(spec.model), spec.sizes, spec.units, spec.holes, spec.edits);
    const own = drawing.pieces.flatMap((piece) => (piece.line ? [piece.line] : []));
    // What was drawn is not made twice because it is in the cut list as well.
    if (own.length) assert.equal(plansIn(link, [...own, lines[1]]).plans.length, plans.length + 1, words);
  }
  assert.equal(designsIn('Drawing: https://qutlas.com/draw/#part=gate&w=1 https://qutlas.com/draw/#part=box').length, 2);
});
