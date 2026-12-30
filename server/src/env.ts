import type { Ledger } from './ledger.ts';
import { dressed, fromWords, type Look } from './letter.ts';
import type { Parts } from './parts.ts';

type Limit = { limit: (options: { key: string }) => Promise<{ success: boolean }> };
type Remote<T> = { [key in keyof T]: T[key] extends (...args: infer A) => infer R ? (...args: A) => Promise<Awaited<R>> : never };
export type Book = Remote<Pick<Ledger, 'addOrder' | 'started' | 'settle' | 'addRequest' | 'ownerCode' | 'ownerIn' | 'isOwner' | 'list' | 'one' | 'done' | 'state' | 'toMake' | 'tellCustomer'>>;
export type Record_ = Remote<Pick<Parts, 'desk' | 'everything' | 'addJob' | 'newKey' | 'close' | 'addSheets' | 'judgeSheet' | 'judgePart' | 'forWorkshop' | 'workshopSheets' | 'make' | 'forCustomer'>>;
export type Desk = { fetch: (request: Request) => Promise<Response>; send: (mail: Mail) => Promise<Sent>; file: (n: number) => Promise<{ name: string; bytes: Uint8Array } | null> };

export type Env = {
  PAYSTACK_SECRET_KEY?: string;
  RESEND_API_KEY?: string;
  OPS_EMAIL?: string; // where orders and requests go
  FROM_EMAIL?: string; // a sender on a domain verified in Resend, for example Qutlas <orders@qutlas.com>
  MAIL_A_DAY?: string; // what the email plan allows. Empty or 0: no limit
  MAIL_URL?: string; // for tests only
  PAYSTACK_URL?: string; // for tests only
  ONLINE_PRICES?: string; // 'on' to price and take payment for steel by itself. Until then every design is priced by the team
  SITE_URL?: string;
  ALLOWED_ORIGINS?: string; // comma separated
  WHATSAPP_NUMBER?: string;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_MODEL?: string;
  DESIGN_LIMIT?: Limit;
  ORDER_LIMIT?: Limit;
  FORM_LIMIT?: Limit;
  BOOK: { get: (id: unknown) => Book; idFromName: (name: string) => unknown };
  RECORD: { get: (id: unknown) => { call: (name: string, args: unknown[]) => Promise<Answer> }; idFromName: (name: string) => unknown };
  PARCEL: { get: (id: unknown) => Desk; newUniqueId: () => unknown; idFromString: (id: string) => unknown };
};
export const bookOf = (env: Env) => env.BOOK.get(env.BOOK.idFromName('orders'));

// A refusal has to be carried out of the store as words, since an error thrown inside it arrives here without its kind.
export type Answer = { done: unknown } | { no: string; status: number };
export async function answer(work: () => unknown): Promise<Answer> { try { return { done: await work() }; } catch (error) { if (error instanceof Problem) return { no: error.message, status: error.status }; throw error; } }
export const recordOf = (env: Env) => new Proxy({}, { get: (_, name) => async (...args: unknown[]) => { const said = await env.RECORD.get(env.RECORD.idFromName('parts')).call(String(name), args); if ('no' in said) throw new Problem(said.status, said.no); return said.done; } }) as Record_;

export type Mail = { to: string; subject: string; text: string; replyTo?: string; look?: Look }; // look: the same words, laid out
export type Sent = { status: number; name: string; used: number | null }; // used: emails sent today, when the mail service says

export async function sendMail(env: Env, key: string, mail: Mail, attachments: { filename: string; content: string }[] = []): Promise<Sent> {
  if (!env.RESEND_API_KEY || !env.FROM_EMAIL) return { status: 0, name: 'not set up', used: null };
  const html = dressed(mail.look ?? fromWords(mail.subject, mail.text));
  // Mail apps cut a very long one short, so that one goes as plain text.
  const head = JSON.stringify({ from: env.FROM_EMAIL, to: [mail.to], subject: mail.subject, text: mail.text, html: html.length < 95000 ? html : undefined, reply_to: mail.replyTo });
  // Files are joined on in pieces, because turning 20MB into JSON in one go is slow.
  const body = attachments.length ? new Blob([head.slice(0, -1), ',"attachments":[', ...attachments.flatMap((one, i) => [`${i ? ',' : ''}{"filename":${JSON.stringify(one.filename)},"content":"`, one.content, '"}']), ']}']) : head;
  // The key stops a retry after a dropped line from sending the same email twice.
  const answer = await fetch(env.MAIL_URL || 'https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': key }, body }).catch(() => null);
  const said = answer && !answer.ok ? (await answer.json().catch(() => null)) as { name?: string } | null : null;
  const used = Number(answer?.headers.get('x-resend-daily-quota') ?? NaN);
  return { status: answer?.status ?? 0, name: said?.name ?? '', used: Number.isFinite(used) ? used : null };
}

export type Verified = { paid: boolean; amountKobo: number; expectedKobo: number; metadata: Record<string, unknown>; email: string };
export class Problem extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export async function paystack(env: Env, path: string, init: RequestInit = {}) {
  for (let turn = 0; ; turn += 1) {
    const response = await fetch(`${env.PAYSTACK_URL || 'https://api.paystack.co'}${path}`, { ...init, headers: { Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json' } }).catch(() => null);
    const result = (await response?.json().catch(() => null)) as { status?: boolean; message?: string; data?: Record<string, unknown> } | null;
    if (response?.ok && result?.status && result.data) return result.data;
    // Busy, or a dropped line: worth another try. Anything else is an answer.
    if (turn < 3 && (!response || response.status === 429 || response.status >= 500)) { await new Promise((done) => setTimeout(done, 300 * 2 ** turn * (0.6 + Math.random() * 0.8))); continue; }
    throw new Problem(502, 'Payment could not start just now. Please try again.');
  }
}

export async function verifyPayment(env: Env, reference: string): Promise<Verified> {
  const data = await paystack(env, `/transaction/verify/${encodeURIComponent(reference)}`);
  let metadata = data.metadata as Record<string, unknown> | string | null;
  if (typeof metadata === 'string') {
    try { metadata = JSON.parse(metadata) as Record<string, unknown>; } catch { metadata = {}; }
  }
  const meta = (metadata || {}) as Record<string, unknown>;
  const amountKobo = Number(data.amount) || 0;
  const expectedKobo = Number(meta.expected_kobo) || 0;
  const paid = data.status === 'success' && data.currency === 'NGN' && expectedKobo > 0 && amountKobo >= expectedKobo && meta.order === reference;
  return { paid, amountKobo: data.status === 'success' ? amountKobo : 0, expectedKobo, metadata: meta, email: String((data.customer as Record<string, unknown> | undefined)?.email || '') };
}
