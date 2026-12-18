// The Qutlas order server. It prices steel orders itself, starts Paystack payments for that exact amount,
// records every order by email before payment, confirms payments with Paystack, and sends forms, files
// and customer receipts. It is a plain web request handler, so it runs on Cloudflare Workers or any
// server with the standard Request and Response objects (Node 18 and later).
import { formatNaira } from '../../app/lib/steel.ts';
import { canOrder, costCheck, orderText, parseOrder, quoteOrder } from '../../app/lib/steel-order.ts';
import { makeReference } from '../../app/lib/reference.ts';
import { parseDesignRequest, runDesign, type ModelCall } from './design.ts';

export type Env = {
  PAYSTACK_SECRET_KEY?: string;
  RESEND_API_KEY?: string;
  OPS_EMAIL?: string; // where orders and requests go
  FROM_EMAIL?: string; // a sender on a domain verified in Resend, for example Qutlas <orders@qutlas.com>
  SITE_URL?: string;
  ALLOWED_ORIGINS?: string; // comma separated
  WHATSAPP_NUMBER?: string;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_MODEL?: string;
  DESIGN_LIMIT?: { limit: (options: { key: string }) => Promise<{ success: boolean }> };
};

const PAYSTACK = 'https://api.paystack.co';
const allowedExtensions = new Set(['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'dxf', 'dwg', 'step', 'stp', 'csv', 'xlsx']);
const maxFiles = 8;
const maxTotalBytes = 20 * 1024 * 1024;
const referencePattern = /^[A-Z]{2}-\d{6}-[0-9A-Z]{4}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

class Problem extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') || '';
  const allowed = (env.ALLOWED_ORIGINS || 'https://qutlas.com,https://www.qutlas.com').split(',').map((item) => item.trim());
  if (!allowed.includes(origin)) return {};
  return { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
}

// Email

type Attachment = { filename: string; content: string };

function base64(bytes: Uint8Array) {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(binary);
}

async function sendEmail(env: Env, message: { to: string; subject: string; text: string; replyTo?: string; attachments?: Attachment[] }) {
  if (!env.RESEND_API_KEY || !env.FROM_EMAIL) throw new Problem(503, 'Email is not set up on the order server.');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.FROM_EMAIL, to: [message.to], subject: message.subject, text: message.text, reply_to: message.replyTo, attachments: message.attachments }),
  }).catch(() => null);
  if (!response?.ok) throw new Problem(502, 'We could not send your details just now. Please try again.');
}

const opsEmail = (env: Env) => env.OPS_EMAIL || 'hello@qutlas.com';

const fieldsText = (fields: Record<string, string>) => Object.entries(fields).filter(([, value]) => value.trim()).map(([key, value]) => `${key}:\n${value}`).join('\n\n');

const contactLine = (env: Env) => `Questions? Reply to this email${env.WHATSAPP_NUMBER ? ` or message us on WhatsApp at +${env.WHATSAPP_NUMBER.replace(/\D/g, '')}` : ''}.`;

// Paystack

async function paystack(env: Env, path: string, init: RequestInit = {}) {
  const response = await fetch(`${PAYSTACK}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json' },
  }).catch(() => null);
  const result = (await response?.json().catch(() => null)) as { status?: boolean; message?: string; data?: Record<string, unknown> } | null;
  if (!response?.ok || !result?.status || !result.data) throw new Problem(502, result?.message || 'Paystack did not respond. Please try again.');
  return result.data;
}

type Verified = { paid: boolean; amountKobo: number; expectedKobo: number; metadata: Record<string, unknown>; email: string };

async function verifyPayment(env: Env, reference: string): Promise<Verified> {
  const data = await paystack(env, `/transaction/verify/${encodeURIComponent(reference)}`);
  let metadata = data.metadata as Record<string, unknown> | string | null;
  if (typeof metadata === 'string') {
    try { metadata = JSON.parse(metadata) as Record<string, unknown>; } catch { metadata = {}; }
  }
  const meta = (metadata || {}) as Record<string, unknown>;
  const amountKobo = Number(data.amount) || 0;
  const expectedKobo = Number(meta.expected_kobo) || 0;
  const paid = data.status === 'success' && data.currency === 'NGN' && expectedKobo > 0 && amountKobo >= expectedKobo && meta.order === reference;
  return { paid, amountKobo, expectedKobo, metadata: meta, email: String((data.customer as Record<string, unknown> | undefined)?.email || '') };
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

async function createSteelOrder(request: Request, env: Env) {
  const parsed = parseOrder(await request.json().catch(() => null));
  if (!parsed) throw new Problem(400, 'Some order details are missing or not valid. Please check the form and try again.');
  const { lines, options, customer } = parsed;
  const order = quoteOrder(lines, options, new Date());
  if (!canOrder(order, lines.length)) throw new Problem(422, order.errors[0] || 'This order cannot be placed online. Please contact us.');

  const reference = makeReference('QS');
  const summary = orderText(order, options, reference);
  const paying = Boolean(env.PAYSTACK_SECRET_KEY);

  // The order is recorded before any payment starts, so a paid order can never arrive without its cut list.
  await sendEmail(env, {
    to: opsEmail(env),
    replyTo: customer.email,
    subject: `${paying ? 'Awaiting payment' : 'Not paid'}: steel order ${reference}, ${formatNaira(order.total)}`,
    text: fieldsText({
      Payment: paying
        ? 'Awaiting payment on Paystack. A second email marked PAID follows once Paystack confirms the full amount. Do not buy steel before it.'
        : 'Not paid. Confirm with the customer and send a payment link.',
      Name: customer.name,
      Phone: customer.phone,
      Email: customer.email,
      'Delivery address': options.delivery === 'abuja' ? customer.address : 'Collecting from the workshop',
      Notes: customer.notes,
      'Cut list': summary,
      'Cost check': costCheck(order),
    }),
  });

  if (!paying) {
    await sendEmail(env, {
      to: customer.email,
      replyTo: opsEmail(env),
      subject: `Your Qutlas steel order ${reference}`,
      text: `Hello ${customer.name},\n\nWe have your order ${reference}. We will call you on ${customer.phone} to confirm it and send you a payment link.\n\n${summary}\n\n${contactLine(env)}\n\nQutlas`,
    }).catch(() => undefined);
    return json({ reference, total: order.total, summary, paying: false });
  }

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
  return json({ reference, total: order.total, summary, paying: true, accessCode: String(data.access_code || '') });
}

async function paymentStatus(env: Env, reference: string) {
  if (!referencePattern.test(reference)) throw new Problem(400, 'Unknown order.');
  if (!env.PAYSTACK_SECRET_KEY) throw new Problem(503, 'Payments are not set up.');
  const result = await verifyPayment(env, reference).catch(() => null);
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
  const result = await verifyPayment(env, reference);
  const meta = result.metadata;
  const summary = String(meta.summary || '');
  if (!result.paid) {
    await sendEmail(env, {
      to: opsEmail(env),
      subject: `CHECK PAYMENT: steel order ${reference}, do not cut`,
      text: `Paystack reported a payment for ${reference}, but it does not match the order.\n\nPaid: ${formatNaira(result.amountKobo / 100)}\nExpected: ${formatNaira(result.expectedKobo / 100)}\n\nCheck the transaction in the Paystack dashboard and call the customer before doing anything.\n\n${summary}`,
    });
    return new Response('Checked', { status: 200 });
  }

  await sendEmail(env, {
    to: opsEmail(env),
    subject: `PAID: steel order ${reference}, ${formatNaira(result.amountKobo / 100)}`,
    text: `Paystack has confirmed the full amount for ${reference}. You can buy the steel and book the machines.\n\nName: ${String(meta.name || '')}\nPhone: ${String(meta.phone || '')}\nEmail: ${result.email}\n\n${summary}\n\nThe cost check is in the earlier "Awaiting payment" email for this order.`,
  });
  if (emailPattern.test(result.email)) {
    await sendEmail(env, {
      to: result.email,
      replyTo: opsEmail(env),
      subject: `Payment received for your Qutlas steel order ${reference}`,
      text: `Hello ${String(meta.name || '')},\n\nThank you. Your payment of ${formatNaira(result.amountKobo / 100)} has cleared and your order is in the queue.\n\n${summary}\n\nWe will message you when it is ${meta.delivery === 'abuja' ? 'on its way' : 'ready to collect'}. ${contactLine(env)}\n\nQutlas`,
    }).catch(() => undefined);
  }
  return new Response('Recorded', { status: 200 });
}

const receipts: Record<string, (reference: string, name: string) => { subject: string; text: string }> = {
  project: (reference, name) => ({
    subject: `We have your request ${reference}`,
    text: `Hello${name ? ` ${name}` : ''},\n\nWe have your request ${reference}. We will review it and reply with a price and delivery date within one working day. If we need anything else, we will ask.`,
  }),
  lab: (reference, name) => ({
    subject: `Qutters Lab: we have your details (${reference})`,
    text: `Hello${name ? ` ${name}` : ''},\n\nThank you for your interest in Qutters Lab. We have your details, reference ${reference}, and will be in touch.`,
  }),
};

async function submitForm(request: Request, env: Env) {
  const form = await request.formData().catch(() => null);
  if (!form) throw new Problem(400, 'The form could not be read. Please try again.');
  if (String(form.get('website') || '').trim()) return json({ ok: true });

  const kind = String(form.get('kind') || '');
  const reference = String(form.get('reference') || '');
  const subject = String(form.get('subject') || '').slice(0, 200);
  const replyTo = String(form.get('replyTo') || '').trim();
  if (!receipts[kind] || !referencePattern.test(reference) || !subject) throw new Problem(400, 'The form is missing details. Please try again.');
  if (replyTo && !emailPattern.test(replyTo)) throw new Problem(400, 'Please enter a valid email address.');

  let fields: Record<string, string> = {};
  try {
    const raw = JSON.parse(String(form.get('fields') || '{}')) as Record<string, unknown>;
    const entries = Object.entries(raw).slice(0, 40).map(([key, value]) => [key.slice(0, 80), String(value ?? '').slice(0, 5000)] as const);
    fields = Object.fromEntries(entries);
  } catch {
    throw new Problem(400, 'The form could not be read. Please try again.');
  }

  const files = form.getAll('file').filter((item): item is File => typeof item === 'object' && item !== null && 'arrayBuffer' in item);
  if (files.length > maxFiles) throw new Problem(400, `Please attach up to ${maxFiles} files.`);
  let total = 0;
  const attachments: Attachment[] = [];
  for (const file of files) {
    const extension = file.name.split('.').pop()?.toLowerCase() || '';
    if (!allowedExtensions.has(extension)) throw new Problem(400, `${file.name} is not a supported file type.`);
    total += file.size;
    if (total > maxTotalBytes) throw new Problem(400, 'Your files are larger than 20 MB in total. Please send fewer or smaller files.');
    attachments.push({ filename: file.name.slice(0, 120), content: base64(new Uint8Array(await file.arrayBuffer())) });
  }

  await sendEmail(env, { to: opsEmail(env), replyTo: replyTo || undefined, subject, text: fieldsText(fields), attachments: attachments.length ? attachments : undefined });

  if (replyTo) {
    const receipt = receipts[kind](reference, fields.Name || '');
    await sendEmail(env, { to: replyTo, replyTo: opsEmail(env), subject: receipt.subject, text: `${receipt.text}\n\n${contactLine(env)}\n\nQutlas` }).catch(() => undefined);
  }
  return json({ ok: true, reference });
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
  const cors = corsHeaders(request, env);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

  try {
    if (request.method === 'GET' && url.pathname === '/api/health') {
      return json({ ok: true, payments: Boolean(env.PAYSTACK_SECRET_KEY), email: Boolean(env.RESEND_API_KEY && env.FROM_EMAIL), design: Boolean(env.ANTHROPIC_API_KEY) }, 200, cors);
    }
    if (request.method === 'POST' && url.pathname === '/api/design') return withCors(await design(request, env), cors);
    if (request.method === 'POST' && url.pathname === '/api/paystack/webhook') return await paystackWebhook(request, env);
    if (request.method === 'POST' && url.pathname === '/api/steel/orders') return withCors(await createSteelOrder(request, env), cors);
    const status = url.pathname.match(/^\/api\/steel\/orders\/([^/]+)\/payment$/);
    if (request.method === 'GET' && status) return withCors(await paymentStatus(env, decodeURIComponent(status[1])), cors);
    if (request.method === 'POST' && url.pathname === '/api/forms') return withCors(await submitForm(request, env), cors);
    return json({ error: 'Not found' }, 404, cors);
  } catch (error) {
    if (error instanceof Problem) return json({ error: error.message }, error.status, cors);
    return json({ error: 'Something went wrong. Please try again.' }, 500, cors);
  }
}

function withCors(response: Response, cors: Record<string, string>) {
  for (const [key, value] of Object.entries(cors)) response.headers.set(key, value);
  return response;
}
