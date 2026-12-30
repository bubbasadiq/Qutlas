// The Qutlas order server. It takes in every request with its files, works out our own guide price for the steel in it, and
// keeps the part record. It can also price and take payment by itself, once ONLINE_PRICES is on.
import { canOrder, costCheck, orderText, parseOrder, quoteOrder } from '../../app/lib/steel-order.ts';
import { parseDesignRequest, runDesign, type ModelCall } from './design.ts';
import { bookOf, paystack, Problem, verifyPayment, type Env } from './env.ts';
import { ordersPage } from './page.ts';
import { recordRoute } from './record.ts';

const referencePattern = /^[A-Z]{2}-\d{6}-[0-9A-Z]{4,8}$/;

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') || '';
  const allowed = (env.ALLOWED_ORIGINS || 'https://qutlas.com,https://www.qutlas.com').split(',').map((item) => item.trim());
  if (!allowed.includes(origin)) return {};
  return { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
}

// One connection can only send so much. An office or a class shares one, so it is not tight.
async function notTooFast(limit: Env['ORDER_LIMIT'], request: Request) {
  if (limit && !(await limit.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' })).success) throw new Problem(429, 'That is a lot in a short time. Please wait a minute and try again.');
}

async function hmacSha512Hex(secret: string, body: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function sameText(a: string, b: string) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return difference === 0;
}

// Routes

// Switched off while every design is priced by the team. Payments already on their way still come in.
const pricesItself = (env: Env) => env.ONLINE_PRICES === 'on';

async function createSteelOrder(request: Request, env: Env) {
  await notTooFast(env.ORDER_LIMIT, request);
  const body = await request.text();
  let raw: unknown = null;
  try { raw = JSON.parse(body); } catch { /* said below */ }
  const parsed = body.length < 200000 ? parseOrder(raw) : null;
  if (!parsed) throw new Problem(400, 'Some order details are missing or not valid. Please check the form and try again.');
  const { lines, options, customer } = parsed;
  const order = quoteOrder(lines, options, new Date());
  if (!canOrder(order, lines.length)) throw new Problem(422, order.errors[0] || 'This order cannot be placed online. Please contact us.');

  // In the order book before any payment starts, so a paid order can never arrive without its cut list.
  const paying = Boolean(env.PAYSTACK_SECRET_KEY);
  const words = orderText(order, options, '{reference}');
  const book = bookOf(env);
  const { reference, access } = await book.addOrder({ customer, delivery: options.delivery, total: order.total, summary: words, cost: costCheck(order), paying, print: await sha256(JSON.stringify([parsed, order.total])), lines: JSON.stringify(lines) });
  const summary = words.split('{reference}').join(reference);
  if (!paying) return json({ reference, total: order.total, summary, paying: false });
  if (access) return json({ reference, total: order.total, summary, paying: true, accessCode: access });

  const expectedKobo = Math.round(order.total * 100);
  const data = await paystack(env, '/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({
      email: customer.email,
      amount: String(expectedKobo),
      currency: 'NGN',
      reference,
      callback_url: `${(env.SITE_URL || 'https://qutlas.com').replace(/\/+$/, '')}/materials/steel/`,
      metadata: {
        order: reference,
        expected_kobo: expectedKobo,
        name: customer.name,
        phone: customer.phone,
        delivery: options.delivery,
        summary: summary.slice(0, 3500),
        custom_fields: [
          { display_name: 'Order', variable_name: 'order', value: reference },
          { display_name: 'Phone', variable_name: 'phone', value: customer.phone },
        ],
      },
    }),
  });
  const accessCode = String(data.access_code || '');
  await book.started(reference, accessCode).catch(() => undefined);
  return json({ reference, total: order.total, summary, paying: true, accessCode });
}
const sha256 = async (text: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), (byte) => byte.toString(16).padStart(2, '0')).join('');

async function paymentStatus(env: Env, reference: string) {
  if (!referencePattern.test(reference)) throw new Problem(400, 'Unknown order.');
  if (!env.PAYSTACK_SECRET_KEY) throw new Problem(503, 'Payments are not set up.');
  const result = await verifyPayment(env, reference).catch(() => null);
  // The customer's own page can bring the news before Paystack's message does.
  if (result?.amountKobo && reference.startsWith('QS-')) await bookOf(env).settle(reference, result);
  return json({ reference, paid: Boolean(result?.paid) });
}

async function paystackWebhook(request: Request, env: Env) {
  if (!env.PAYSTACK_SECRET_KEY) return new Response('Not set up', { status: 503 });
  const body = await request.text();
  const expected = await hmacSha512Hex(env.PAYSTACK_SECRET_KEY, body);
  if (!sameText(expected, request.headers.get('x-paystack-signature') || '')) return new Response('Bad signature', { status: 401 });

  const event = JSON.parse(body) as { event?: string; data?: { reference?: string } };
  const reference = event.data?.reference || '';
  if (event.event !== 'charge.success' || !referencePattern.test(reference) || !reference.startsWith('QS-')) return new Response('Ignored', { status: 200 });

  // The event is only a hint. The payment itself is read back from Paystack before anything is promised.
  // If that fails, Paystack is told so and sends the event again.
  await bookOf(env).settle(reference, await verifyPayment(env, reference));
  return new Response('Recorded', { status: 200 });
}

// A request keeps its own files, away from the order book, so a large drawing never holds up an order.
async function submitForm(request: Request, env: Env) {
  await notTooFast(env.FORM_LIMIT, request);
  if (Number(request.headers.get('Content-Length') || 0) > 22 * 1024 * 1024) throw new Problem(400, 'Your files are larger than 20 MB in total. Please send fewer or smaller files.');
  return env.PARCEL.get(env.PARCEL.newUniqueId()).fetch(request);
}

async function design(request: Request, env: Env) {
  if (!env.ANTHROPIC_API_KEY) throw new Problem(503, 'The design assistant is not switched on yet.');
  if (env.DESIGN_LIMIT) {
    const visitor = request.headers.get('CF-Connecting-IP') || 'unknown';
    const { success } = await env.DESIGN_LIMIT.limit({ key: visitor });
    if (!success) throw new Problem(429, 'That is a lot of designs in a short time. Please wait a minute and try again.');
  }
  const parsed = parseDesignRequest(await request.json().catch(() => null));
  if (!parsed) throw new Problem(400, 'Please describe what you need and try again.');
  const callModel: ModelCall = async (body) => {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY as string, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => null);
    if (!response?.ok) throw new Problem(502, 'The design assistant is busy. Please try again in a moment.');
    return response.json() as ReturnType<ModelCall>;
  };
  return json(await runDesign(parsed, callModel, env.ANTHROPIC_MODEL || 'claude-sonnet-5-5'));
}

export async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (/^\/orders(\/|\.csv$|$)/.test(url.pathname)) return ordersPage(request, env, url);
  const cors = corsHeaders(request, env);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

  try {
    if (request.method === 'GET' && url.pathname === '/api/health') {
      return json({ ok: true, payments: Boolean(env.PAYSTACK_SECRET_KEY), email: Boolean(env.RESEND_API_KEY && env.FROM_EMAIL), design: Boolean(env.ANTHROPIC_API_KEY) && pricesItself(env) }, 200, cors);
    }
    if (request.method === 'POST' && ['/api/design', '/api/steel/orders'].includes(url.pathname) && !pricesItself(env)) throw new Problem(409, 'We price every design ourselves now. Refresh the page and press Send for price.');
    if (request.method === 'POST' && url.pathname === '/api/design') return withCors(await design(request, env), cors);
    if (request.method === 'POST' && url.pathname === '/api/paystack/webhook') return await paystackWebhook(request, env);
    if (request.method === 'POST' && url.pathname === '/api/steel/orders') return withCors(await createSteelOrder(request, env), cors);
    const status = url.pathname.match(/^\/api\/steel\/orders\/([^/]+)\/payment$/);
    if (request.method === 'GET' && status) return withCors(await paymentStatus(env, decodeURIComponent(status[1])), cors);
    // A page we do not know could never read our answer, so its request is not taken in and then called a failure.
    if (request.method === 'POST' && url.pathname === '/api/forms' && request.headers.get('Origin') && !Object.keys(cors).length) throw new Problem(403, 'Please send this from qutlas.com.');
    if (request.method === 'POST' && url.pathname === '/api/forms') return withCors(await submitForm(request, env), cors);
    const recorded = await recordRoute(request, env, url, Object.keys(cors).length > 0);
    if (recorded) return withCors(recorded, cors);
    return json({ error: 'Not found' }, 404, cors);
  } catch (error) {
    if (error instanceof Problem) return json({ error: error.message }, error.status, cors);
    console.error(error);
    return json({ error: 'Something went wrong. Please try again.' }, 500, cors);
  }
}

function withCors(response: Response, cors: Record<string, string>) {
  const own = new Response(response.body, response);
  for (const [key, value] of Object.entries(cors)) own.headers.set(key, value);
  return own;
}
