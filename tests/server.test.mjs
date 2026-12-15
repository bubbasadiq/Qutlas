import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { handle } from '../server/src/app.ts';
import { quoteOrder } from '../app/lib/steel.ts';

const env = { PAYSTACK_SECRET_KEY: 'sk_test_secret', RESEND_API_KEY: 're_test', FROM_EMAIL: 'Qutlas <orders@qutlas.com>', OPS_EMAIL: 'ops@qutlas.com', ALLOWED_ORIGINS: 'https://qutlas.com', WHATSAPP_NUMBER: '2348144455025' };
const lines = [{ type: 'sheet', thickness: 3, shape: 'rectangle', width: 500, length: 1000, holes: 4, holeDiameter: 12, bends: 0, quantity: 10 }];
const options = { primer: false, delivery: 'abuja' };
const customer = { name: 'Ada Obi', email: 'ada@example.com', phone: '08012345678', address: '12 Aminu Kano Crescent, Wuse 2', notes: '' };

// Records every outgoing call and answers like Resend and Paystack would.
function fakeNetwork({ verify } = {}) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ url: String(url), method: init.method || 'GET', body });
    if (String(url).startsWith('https://api.resend.com')) return Response.json({ id: 'email_1' });
    if (String(url).endsWith('/transaction/initialize')) return Response.json({ status: true, data: { access_code: 'ac_123', reference: body.reference } });
    if (String(url).includes('/transaction/verify/')) return Response.json({ status: true, data: verify });
    return new Response('no', { status: 404 });
  };
  return calls;
}

const post = (path, body, headers = {}) => new Request(`https://orders.example${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://qutlas.com', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

test('a steel order is recorded by email before Paystack starts, at the server price', async () => {
  const calls = fakeNetwork();
  const response = await handle(post('/api/steel/orders', { lines, options, customer, total: 1 }), env);
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.paying, true);
  assert.equal(result.accessCode, 'ac_123');
  assert.match(result.reference, /^QS-\d{6}-[0-9A-Z]{4}$/);
  assert.equal(calls[0].url, 'https://api.resend.com/emails');
  assert.match(calls[0].body.subject, /^Awaiting payment: steel order QS-/);
  assert.equal(calls[0].body.to[0], 'ops@qutlas.com');
  assert.match(calls[0].body.text, /Cost check/);
  const init = calls[1];
  assert.match(init.url, /transaction\/initialize$/);
  const expected = Math.round(quoteOrder(lines, options, new Date()).total * 100);
  assert.equal(init.body.amount, String(expected));
  assert.equal(init.body.metadata.expected_kobo, expected);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://qutlas.com');
});

test('a broken or unpriceable order is refused without emails or payments', async () => {
  const calls = fakeNetwork();
  assert.equal((await handle(post('/api/steel/orders', { lines: [{ type: 'sheet', thickness: 'x' }], options, customer }), env)).status, 400);
  assert.equal((await handle(post('/api/steel/orders', { lines, options, customer: { ...customer, email: 'nope' } }), env)).status, 400);
  const tiny = [{ ...lines[0], width: 5000, length: 5000 }];
  assert.equal((await handle(post('/api/steel/orders', { lines: tiny, options, customer }), env)).status, 422);
  assert.equal(calls.length, 0);
});

test('without a Paystack key the order is emailed and the customer gets a receipt', async () => {
  const calls = fakeNetwork();
  const response = await handle(post('/api/steel/orders', { lines, options, customer }), { ...env, PAYSTACK_SECRET_KEY: '' });
  const result = await response.json();
  assert.equal(result.paying, false);
  assert.deepEqual(calls.map((call) => call.body.to[0]), ['ops@qutlas.com', 'ada@example.com']);
  assert.match(calls[1].body.text, /\+2348144455025/);
});

const signed = (payload, secret = env.PAYSTACK_SECRET_KEY) => {
  const body = JSON.stringify(payload);
  return post('/api/paystack/webhook', body, { 'x-paystack-signature': createHmac('sha512', secret).update(body).digest('hex') });
};

test('a webhook with a forged signature is rejected', async () => {
  const calls = fakeNetwork();
  const response = await handle(signed({ event: 'charge.success', data: { reference: 'QS-261215-ABCD' } }, 'wrong'), env);
  assert.equal(response.status, 401);
  assert.equal(calls.length, 0);
});

test('a short payment is flagged and the customer is not told it is paid', async () => {
  const calls = fakeNetwork({ verify: { status: 'success', currency: 'NGN', amount: 100000, customer: { email: 'ada@example.com' }, metadata: { order: 'QS-261215-ABCD', expected_kobo: 5000000, summary: 'Steel order QS-261215-ABCD' } } });
  const response = await handle(signed({ event: 'charge.success', data: { reference: 'QS-261215-ABCD' } }), env);
  assert.equal(response.status, 200);
  const emails = calls.filter((call) => call.url.startsWith('https://api.resend.com'));
  assert.equal(emails.length, 1);
  assert.match(emails[0].body.subject, /^CHECK PAYMENT/);
});

test('a full payment sends PAID to the team and a receipt to the customer', async () => {
  const calls = fakeNetwork({ verify: { status: 'success', currency: 'NGN', amount: 5000000, customer: { email: 'ada@example.com' }, metadata: JSON.stringify({ order: 'QS-261215-ABCD', expected_kobo: 5000000, name: 'Ada Obi', delivery: 'abuja', summary: 'Steel order QS-261215-ABCD' }) } });
  await handle(signed({ event: 'charge.success', data: { reference: 'QS-261215-ABCD' } }), env);
  const emails = calls.filter((call) => call.url.startsWith('https://api.resend.com'));
  assert.deepEqual(emails.map((call) => call.body.to[0]), ['ops@qutlas.com', 'ada@example.com']);
  assert.match(emails[0].body.subject, /^PAID: steel order QS-261215-ABCD, ₦50,000/);
  assert.match(emails[1].body.text, /on its way/);
});

test('the payment check only says paid when Paystack has the full amount', async () => {
  fakeNetwork({ verify: { status: 'success', currency: 'NGN', amount: 4999900, metadata: { order: 'QS-261215-ABCD', expected_kobo: 5000000 } } });
  const short = await (await handle(new Request('https://orders.example/api/steel/orders/QS-261215-ABCD/payment'), env)).json();
  assert.equal(short.paid, false);
  fakeNetwork({ verify: { status: 'success', currency: 'NGN', amount: 5000000, metadata: { order: 'QS-261215-ABCD', expected_kobo: 5000000 } } });
  const full = await (await handle(new Request('https://orders.example/api/steel/orders/QS-261215-ABCD/payment'), env)).json();
  assert.equal(full.paid, true);
});

const formRequest = (files, extra = {}) => {
  const body = new FormData();
  body.set('kind', 'project');
  body.set('reference', 'QT-261215-WXYZ');
  body.set('subject', 'Project request QT-261215-WXYZ: gate');
  body.set('replyTo', 'ada@example.com');
  body.set('fields', JSON.stringify({ Name: 'Ada Obi', Description: 'A steel gate' }));
  for (const [key, value] of Object.entries(extra)) body.set(key, value);
  for (const file of files) body.append('file', file, file.name);
  return new Request('https://orders.example/api/forms', { method: 'POST', headers: { Origin: 'https://qutlas.com' }, body });
};

test('forms arrive with their files attached and the customer gets a receipt', async () => {
  const calls = fakeNetwork();
  const response = await handle(formRequest([new File(['%PDF-1.4 gate'], 'gate.pdf'), new File([new Uint8Array([255, 216, 255])], 'site.heic')]), env);
  assert.equal(response.status, 200);
  assert.equal(calls[0].body.to[0], 'ops@qutlas.com');
  assert.equal(calls[0].body.reply_to, 'ada@example.com');
  assert.deepEqual(calls[0].body.attachments.map((file) => file.filename), ['gate.pdf', 'site.heic']);
  assert.equal(Buffer.from(calls[0].body.attachments[0].content, 'base64').toString(), '%PDF-1.4 gate');
  assert.equal(calls[1].body.to[0], 'ada@example.com');
  assert.match(calls[1].body.text, /within one working day/);
});

test('forms refuse unsafe files and quietly drop bots', async () => {
  const calls = fakeNetwork();
  assert.equal((await handle(formRequest([new File(['x'], 'run.exe')]), env)).status, 400);
  assert.equal((await handle(formRequest([], { website: 'spam' }), env)).status, 200);
  assert.equal(calls.length, 0);
});

test('other websites cannot call the server from a browser', async () => {
  fakeNetwork();
  const response = await handle(new Request('https://orders.example/api/forms', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }), env);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
});
