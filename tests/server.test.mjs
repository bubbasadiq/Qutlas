import { existsSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { handle } from '../server/src/app.ts';
import { Ledger } from '../server/src/ledger.ts';
import { fileOf, sendOn, takeIn } from '../server/src/parcel.ts';
import { quoteOrder } from '../app/lib/steel-price.ts';

const lines = [{ type: 'sheet', thickness: 3, shape: 'rectangle', width: 500, length: 1000, holes: 4, holeDiameter: 12, bends: 0, quantity: 10 }];
const options = { primer: false, delivery: 'abuja' };
const customer = { name: 'Ada Obi', email: 'ada@example.com', phone: '08012345678', address: '12 Aminu Kano Crescent, Wuse 2', notes: '' };
const total = quoteOrder(lines, options, new Date()).total;

const database = () => {
  const db = new DatabaseSync(':memory:');
  return { all: (query, ...values) => db.prepare(query).all(...values.map((one) => (one instanceof ArrayBuffer ? new Uint8Array(one) : one))).map((row) => ({ ...row })), atomic: (work) => { db.exec('BEGIN'); try { const done = work(); db.exec('COMMIT'); return done; } catch (error) { db.exec('ROLLBACK'); throw error; } } };
};

// The server with its stores, and the outside world: Resend and Paystack as they answer.
function world(settings = {}) {
  const it = { now: Date.parse('2026-12-28T10:00:00Z'), mails: [], started: [], paid: {}, mail: () => Response.json({ id: 'email' }), wakes: [] };
  globalThis.fetch = async (url, init = {}) => {
    const text = init.body ? await new Response(init.body).text() : '';
    const body = text ? JSON.parse(text) : null;
    if (String(url).startsWith('https://api.resend.com')) { const answer = it.mail(body, init.headers['Idempotency-Key']); if (answer.ok) it.mails.push(body); return answer; }
    if (String(url).endsWith('/transaction/initialize')) { it.started.push(body); return it.start?.(body) ?? Response.json({ status: true, data: { access_code: `ac_${it.started.length}`, reference: body.reference } }); }
    const reference = String(url).split('/verify/')[1];
    return Response.json({ status: true, data: it.paid[reference] ?? { status: 'abandoned', currency: 'NGN', amount: 0, metadata: {} } });
  };
  const env = { PAYSTACK_SECRET_KEY: 'sk_test_secret', RESEND_API_KEY: 're_test', FROM_EMAIL: 'Qutlas <orders@qutlas.com>', OPS_EMAIL: 'ops@qutlas.com', ALLOWED_ORIGINS: 'https://qutlas.com', WHATSAPP_NUMBER: '2348144455025', ONLINE_PRICES: 'on', ...settings };
  it.book = new Ledger({ ...database(), wake: (at) => { it.wakes.push(at); } }, env, () => it.now);
  const parcels = new Map();
  const remote = new Proxy({}, { get: (_, name) => async (...args) => structuredClone(await it.book[name](...structuredClone(args))) });
  env.BOOK = { idFromName: () => 0, get: () => remote };
  env.PARCEL = { newUniqueId: () => `p${parcels.size}`, idFromString: (id) => id, get: (id) => { if (!parcels.has(id)) parcels.set(id, { ...database(), id }); const shelf = parcels.get(id); return { fetch: (request) => takeIn(shelf, env, request), send: (mail) => sendOn(shelf, env, mail), file: async (n) => fileOf(shelf, n) }; } };
  it.env = env;
  it.ask = (path, body, headers = {}) => handle(new Request(`https://api.qutlas.com${path}`, body === undefined ? { headers } : { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://qutlas.com', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }), env);
  it.order = async (who = customer) => (await it.ask('/api/steel/orders', { lines, options, customer: who, total: 1 })).json();
  it.pay = (reference, amount = Math.round(total * 100), more = {}) => { it.paid[reference] = { status: 'success', currency: 'NGN', amount, customer: { email: 'ada@example.com' }, metadata: { order: reference, expected_kobo: Math.round(total * 100), ...more } }; };
  it.hook = (reference, secret = env.PAYSTACK_SECRET_KEY) => { const body = JSON.stringify({ event: 'charge.success', data: { reference } }); return it.ask('/api/paystack/webhook', body, { 'x-paystack-signature': createHmac('sha512', secret).update(body).digest('hex') }); };
  it.settle = async (turns = 30) => { for (let i = 0; i < turns; i += 1) { await it.book.work(); it.now += 1000; } };
  return it;
}

test('an order is in the book before payment, at the server price, and waits on no email', async () => {
  const it = world();
  it.mail = () => new Response('down', { status: 500 });
  const result = await it.order();
  assert.equal(result.paying, true);
  assert.equal(result.accessCode, 'ac_1');
  assert.match(result.reference, /^QS-\d{6}-[0-9A-Z]{6}$/);
  assert.equal(it.started[0].amount, String(Math.round(total * 100)));
  assert.ok(result.summary.includes(result.reference) && !result.summary.includes('{'));
  const kept = it.book.one(result.reference);
  assert.equal(kept.state, 'waiting');
  assert.equal(kept.address, customer.address);
  assert.match(kept.cost, /Steel to buy/);
});

test('a broken or unpriceable order is refused and leaves nothing behind', async () => {
  const it = world();
  const send = async (body) => (await it.ask('/api/steel/orders', body)).status;
  assert.equal(await send({ lines: [{ type: 'sheet', thickness: 'x' }], options, customer }), 400);
  assert.equal(await send({ lines, options, customer: { ...customer, email: 'nope' } }), 400);
  assert.equal(await send('{{'), 400);
  assert.equal(await send({ lines: [{ ...lines[0], width: 5000, length: 5000 }], options, customer }), 422);
  assert.equal(it.book.list('all', '').length + it.started.length, 0);
});

test('1,000 orders at once: all recorded, all can pay, no number twice', async () => {
  const it = world({ MAIL_A_DAY: '100' });
  const all = await Promise.all(Array.from({ length: 1000 }, (_, i) => it.order({ ...customer, email: `c${i}@example.com` })));
  assert.equal(new Set(all.map((one) => one.reference)).size, 1000);
  assert.ok(all.every((one) => one.accessCode));
  await it.settle();
  assert.equal(it.mails.length, 0); // nothing is spent on an order nobody has paid for
});

test('pressing twice is one order', async () => {
  const it = world();
  const [a, b] = [await it.order(), await it.order()];
  assert.equal(a.reference, b.reference);
  assert.equal(it.started.length, 1);
});

test('Paystack being busy for a moment does not lose the order', async () => {
  const it = world();
  let turn = 0;
  it.start = () => ((turn += 1) < 3 ? new Response('{}', { status: 429 }) : null);
  assert.equal((await it.order()).accessCode, 'ac_3');
});

test('a full payment sends PAID with the whole cut list, then a receipt, once', async () => {
  const it = world();
  const { reference } = await it.order();
  it.pay(reference);
  for (let i = 0; i < 3; i += 1) assert.equal((await it.hook(reference)).status, 200);
  assert.equal((await (await it.ask(`/api/steel/orders/${reference}/payment`)).json()).paid, true);
  await it.settle();
  assert.deepEqual(it.mails.map((mail) => mail.to[0]), ['ops@qutlas.com', 'ada@example.com']);
  assert.match(it.mails[0].subject, new RegExp(`^PAID: steel order ${reference}, ₦`));
  assert.match(it.mails[0].text, /Cost check/);
  assert.match(it.mails[1].text, /on its way/);
  assert.match(it.mails[1].text, /\+2348144455025/);
  assert.equal(it.book.one(reference).state, 'paid');
});

test('a short payment is flagged and the customer is not told it is paid', async () => {
  const it = world();
  const { reference } = await it.order();
  it.pay(reference, 100000);
  await it.hook(reference);
  await it.settle();
  assert.equal(it.mails.length, 1);
  assert.match(it.mails[0].subject, /^CHECK PAYMENT/);
  assert.equal(it.book.one(reference).state, 'check');
  assert.equal((await (await it.ask(`/api/steel/orders/${reference}/payment`)).json()).paid, false);
});

test('a payment that claims a smaller price than the book is flagged', async () => {
  const it = world();
  const { reference } = await it.order();
  it.pay(reference, 5000, { expected_kobo: 5000 });
  await it.hook(reference);
  assert.equal(it.book.one(reference).state, 'check');
});

test('a forged message is refused', async () => {
  const it = world();
  const { reference } = await it.order();
  it.pay(reference);
  assert.equal((await it.hook(reference, 'wrong')).status, 401);
  assert.equal(it.book.one(reference).state, 'waiting');
});

test('a payment is found even if Paystack\'s message never comes', async () => {
  const it = world();
  const { reference } = await it.order();
  it.pay(reference);
  it.now += 11 * 60000;
  await it.settle(3);
  assert.equal(it.book.one(reference).state, 'paid');
});

test('an order placed before the book existed is still recorded when it is paid', async () => {
  const it = world();
  it.pay('QS-261215-ABCD', 5000000, { expected_kobo: 5000000, name: 'Ada Obi', delivery: 'collect', summary: 'Steel order QS-261215-ABCD' });
  await it.hook('QS-261215-ABCD');
  await it.settle();
  assert.match(it.mails[0].subject, /^PAID: steel order QS-261215-ABCD, ₦50,000/);
  assert.match(it.mails[1].text, /ready to collect/);
});

test('without a Paystack key the order is emailed and the customer gets a receipt', async () => {
  const it = world({ PAYSTACK_SECRET_KEY: '' });
  assert.equal((await it.order()).paying, false);
  await it.settle();
  assert.deepEqual(it.mails.map((mail) => mail.to[0]), ['ops@qutlas.com', 'ada@example.com']);
});

test('on the free email plan, payment emails always go first and the rest wait for tomorrow', async () => {
  const it = world({ MAIL_A_DAY: '100' });
  let used = 0;
  it.mail = () => ((used += 1) > 100 ? Response.json({ name: 'daily_quota_exceeded' }, { status: 429 }) : Response.json({ id: 'x' }, { headers: { 'x-resend-daily-quota': String(used) } }));
  for (let i = 0; i < 90; i += 1) it.book.addRequest({ reference: `QT-261228-A${String(i).padStart(3, '0')}`, kind: 'project', subject: `Request ${i}`, replyTo: `c${i}@example.com`, name: 'C', text: 'x', files: [], parcel: '' });
  await it.settle(60);
  assert.equal(it.mails.length, 80);
  assert.ok(it.mails.every((mail) => mail.to[0] === 'ops@qutlas.com'));
  const { reference } = await it.order();
  it.pay(reference);
  await it.hook(reference);
  await it.settle(5);
  assert.match(it.mails[80].subject, /^PAID/);
  assert.equal(it.mails.length, 81);
  it.now = Date.parse('2026-12-29T00:02:00Z');
  used = 0;
  await it.settle(60);
  assert.equal(it.mails.length, 161);
  assert.ok(it.mails.some((mail) => mail.to[0] === 'ada@example.com'));
});

test('no more than five emails a second, and a dropped line never loses one', async () => {
  const it = world();
  const times = [];
  let turn = 0;
  const keys = [];
  it.mail = (_, key) => { times.push(it.now); keys.push(key); return (turn += 1) % 4 === 0 ? new Response('', { status: 502 }) : Response.json({ id: 'x' }); };
  for (let i = 0; i < 40; i += 1) it.book.addRequest({ reference: `QT-261228-B${String(i).padStart(3, '0')}`, kind: 'lab', subject: 'x', replyTo: '', name: '', text: 'x', files: [], parcel: '' });
  for (let i = 0; i < 400; i += 1) { await it.book.work(); it.now += 250; }
  assert.equal(it.mails.length, 40);
  assert.ok(times.every((at) => times.filter((other) => other >= at && other < at + 1000).length <= 5));
  assert.equal(new Set(keys).size, 40);
});

test('an address that cannot exist is set aside and shown, and holds nothing up', async () => {
  const it = world();
  it.mail = (mail) => (mail.to[0].startsWith('bad') ? Response.json({ name: 'validation_error' }, { status: 422 }) : Response.json({ id: 'x' }));
  const { reference } = await it.order({ ...customer, email: 'bad@x.y' });
  it.pay(reference);
  await it.hook(reference);
  await it.settle();
  assert.equal(it.mails.length, 1);
  assert.equal(it.book.state().dead[0].to, 'bad@x.y');
});

const form = (it, files, extra = {}) => {
  const body = new FormData();
  for (const [key, value] of Object.entries({ kind: 'project', reference: 'QT-261215-WXYZ', subject: 'Project request QT-261215-WXYZ: gate', replyTo: 'ada@example.com', fields: JSON.stringify({ Name: 'Ada Obi', Description: 'A steel gate' }), ...extra })) body.set(key, value);
  for (const file of files) body.append('file', file, file.name);
  return handle(new Request('https://api.qutlas.com/api/forms', { method: 'POST', headers: { Origin: 'https://qutlas.com' }, body }), it.env);
};

test('forms arrive with their files attached and the customer gets a receipt', async () => {
  const it = world();
  const big = new Uint8Array(2500000).map((_, i) => i % 251);
  const files = () => [new File(['%PDF-1.4 gate'], 'gate "1".pdf'), new File([big], 'site.heic')];
  const response = await form(it, files());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://qutlas.com');
  await form(it, files()); // sent again after a dropped line
  await it.settle();
  assert.equal(it.mails.length, 2);
  it.mails.sort((a) => (a.attachments ? -1 : 1));
  assert.equal(it.mails[0].reply_to, 'ada@example.com');
  assert.deepEqual(it.mails[0].attachments.map((file) => file.filename), ['gate "1".pdf', 'site.heic']);
  assert.equal(Buffer.from(it.mails[0].attachments[0].content, 'base64').toString(), '%PDF-1.4 gate');
  assert.ok(Buffer.from(it.mails[0].attachments[1].content, 'base64').equals(Buffer.from(big)));
  assert.match(it.mails[1].text, /within one working day/);
});

test('the customer is told their request arrived, and what it was', async () => {
  const it = world();
  const fields = { Request: 'Own design to make', Drawing: 'Workbench', Name: 'Ada Obi', Notes: 'secret note', 'Open the drawing': 'https://qutlas.com/draw/#m=own&w=1200' };
  assert.equal((await form(it, [new File(['%PDF'], 'bench.pdf')], { fields: JSON.stringify(fields) })).status, 200);
  await it.settle();
  const mail = it.mails.find((one) => one.to[0] === 'ada@example.com');
  assert.equal(mail.subject, 'We have your request QT-261215-WXYZ');
  for (const words of ['Hello Ada Obi,', 'has reached us and we are working on it', 'Request: Workbench', 'Files: 1', 'Open your drawing:\nhttps://qutlas.com/draw/#m=own&w=1200']) assert.ok(mail.text.includes(words), words);
  assert.ok(!mail.text.includes('secret note') && !mail.html.includes('secret note'));
  for (const words of ['mail/header-1.jpg', 'mail/footer-1.jpg', 'We have your request.', 'href="https://qutlas.com/draw/#m=own&amp;w=1200"']) assert.ok(mail.html.includes(words), words);
  for (const name of mail.html.match(/mail\/[\w-]+\.jpg/g)) assert.ok(existsSync(new URL(`../server/mail/${name}`, import.meta.url)), name);
  const ours = it.mails.find((one) => one.to[0] === 'ops@qutlas.com');
  assert.ok(ours.html.includes('secret note') && ours.html.includes('header-1.jpg'));
});
test('what a customer types cannot change how an email is built', async () => {
  const it = world();
  await form(it, [], { fields: JSON.stringify({ Name: 'Ada', Notes: '<img src=x onerror=alert(1)></td>' }) });
  await it.settle();
  for (const mail of it.mails) assert.ok(!mail.html.includes('<img src=x') && !mail.html.includes('undefined'));
});
test('the confirmation cannot be used to send somebody else a message', async () => {
  const it = world();
  const bad = { Request: 'Win now at www.evil.example', Name: 'Click https://evil.example', 'Open the drawing': 'https://evil.example/draw/' };
  await form(it, [], { fields: JSON.stringify(bad) });
  await it.settle();
  assert.doesNotMatch(it.mails.find((one) => one.to[0] === 'ada@example.com').html, /evil|Click|Win/);
  assert.equal(it.book.one('QT-261215-WXYZ').name, bad.Name, 'the team still sees what was typed');
});
test('our test address gets its answer, and a page we do not know is not taken in', async () => {
  const ours = 'https://qutlas.bubbasadiq.workers.dev';
  const it = world({ ALLOWED_ORIGINS: readFileSync(new URL('../server/wrangler.toml', import.meta.url), 'utf8').match(/ALLOWED_ORIGINS = "(.+)"/)[1] });
  const from = (Origin, reference) => { const body = new FormData(); for (const [key, value] of Object.entries({ kind: 'project', reference, subject: 'x', replyTo: 'ada@example.com', fields: '{"Name":"Ada"}' })) body.set(key, value); return handle(new Request('https://api.qutlas.com/api/forms', { method: 'POST', headers: { Origin }, body }), it.env); };
  const good = await from(ours, 'QD-261230-AAAAAA');
  assert.equal(good.status, 200);
  assert.equal(good.headers.get('Access-Control-Allow-Origin'), ours);
  assert.equal((await from('https://evil.example', 'QD-261230-BBBBBB')).status, 403);
  assert.equal(it.book.one('QD-261230-BBBBBB'), null);
});

test('what never became an order is deleted after two years, and paid orders stay', async () => {
  const it = world();
  const [a, b] = [await it.order(), await it.order({ ...customer, email: 'b@example.com' })];
  await form(it, []);
  it.pay(a.reference);
  await it.hook(a.reference);
  await it.settle();
  it.now += 731 * 86400000;
  await it.settle(3);
  assert.deepEqual(it.book.list('all', '').map((one) => one.ref), [a.reference]);
  assert.equal(it.book.one(b.reference), null);
});

test('forms refuse unsafe files and quietly drop bots', async () => {
  const it = world();
  assert.equal((await form(it, [new File(['x'], 'run.exe')])).status, 400);
  assert.equal((await form(it, [], { website: 'spam' })).status, 200);
  assert.equal(it.book.list('all', '').length, 0);
});

test('other websites cannot call the server from a browser', async () => {
  const it = world();
  const response = await handle(new Request('https://api.qutlas.com/api/forms', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }), it.env);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
});

test('one connection sending too many orders is slowed down', async () => {
  const it = world({ ORDER_LIMIT: { limit: async () => ({ success: false }) } });
  assert.equal((await it.ask('/api/steel/orders', { lines, options, customer })).status, 429);
});

test('the orders page opens only with the code from the orders inbox', async () => {
  const it = world();
  const { reference } = await it.order({ ...customer, name: '<img src=x onerror=alert(1)>' });
  await form(it, [new File(['%PDF'], 'gate.pdf')]);
  const own = { Origin: 'https://api.qutlas.com', 'Content-Type': 'application/x-www-form-urlencoded' };
  for (const path of ['/orders', `/orders/${reference}`, '/orders/list.csv', '/orders/QT-261215-WXYZ/file/0']) assert.ok(!(await (await it.ask(path)).text()).includes('Ada') && !(await (await it.ask(path)).text()).includes('onerror'));
  assert.equal((await it.ask('/orders/code', 'x', { ...own, Origin: 'https://evil.example' })).status, 403);
  assert.equal((await it.ask('/orders/code', 'x', own)).status, 303);
  assert.equal((await it.ask('/orders/code', 'x', own)).status, 400); // one a minute
  await it.settle();
  const mail = it.mails.find((one) => one.subject.includes('opens the Qutlas orders'));
  assert.equal(mail.to[0], 'ops@qutlas.com');
  const code = mail.subject.slice(0, 6);
  assert.equal((await it.ask('/orders/in', `code=${code === '000000' ? '111111' : '000000'}`, own)).status, 400);
  const opened = await it.ask('/orders/in', `code=${code}`, own);
  const Cookie = opened.headers.get('Set-Cookie').split(';')[0];
  assert.equal((await it.ask('/orders/in', `code=${code}`, own)).status, 400); // works once
  const list = await (await it.ask('/orders?show=all', undefined, { Cookie })).text();
  assert.ok(list.includes(reference) && list.includes('Project request') && !list.includes('<img'));
  assert.ok((await (await it.ask(`/orders/${reference}`, undefined, { Cookie })).text()).includes('Cost check'));
  assert.equal(await (await it.ask('/orders/QT-261215-WXYZ/file/0', undefined, { Cookie })).text(), '%PDF');
  assert.ok((await (await it.ask('/orders/list.csv', undefined, { Cookie })).text()).includes(reference));
  await it.ask(`/orders/${reference}/done`, 'x', { ...own, Cookie });
  assert.equal(it.book.one(reference).done, 1);
  assert.ok(!(await (await it.ask('/orders?show=all', undefined, { Cookie: 'o='.padEnd(50, 'a') })).text()).includes(reference));
});

test('while every design is priced by the team, the server gives no price, and keeps its guide to itself', async () => {
  const it = world({ ONLINE_PRICES: '' });
  const refused = await it.ask('/api/steel/orders', { lines, options, customer });
  assert.equal(refused.status, 409);
  assert.doesNotMatch(await refused.text(), /₦|\d{4}/);
  const form = new FormData();
  for (const [key, value] of Object.entries({ kind: 'project', reference: 'QC-261228-ABC123', subject: 'Steel cut to size', replyTo: 'ada@example.com', fields: JSON.stringify({ Name: 'Ada', 'Cut list': '1. 3mm sheet' }), lines: JSON.stringify(lines) })) form.set(key, value);
  const sent = await handle(new Request('https://api.qutlas.com/api/forms', { method: 'POST', headers: { Origin: 'https://qutlas.com' }, body: form }), it.env);
  assert.deepEqual(await sent.json(), { ok: true, reference: 'QC-261228-ABC123' });
  const kept = it.book.one('QC-261228-ABC123');
  assert.deepEqual(JSON.parse(kept.lines), lines);
  assert.match(kept.cost, /Guide price: ₦/);
  await it.settle(5);
  assert.equal(it.mails.length, 2);
  for (const mail of it.mails) assert.doesNotMatch(mail.text, /₦|Guide/, 'no email carries it');
});
test('a request with a broken cut list still arrives', async () => {
  const it = world();
  for (const [i, bad] of ['nonsense', '[{"type":"sheet"}]', '{}', JSON.stringify([{ ...lines[0], width: 9e9 }])].entries()) {
    const form = new FormData();
    for (const [key, value] of Object.entries({ kind: 'project', reference: `QC-261228-AAAA${i}`, subject: 'x', fields: '{"Name":"Ada"}', lines: bad })) form.set(key, value);
    assert.equal((await handle(new Request('https://api.qutlas.com/api/forms', { method: 'POST', body: form }), it.env)).status, 200);
    assert.equal(it.book.one(`QC-261228-AAAA${i}`).cost, '');
  }
});
