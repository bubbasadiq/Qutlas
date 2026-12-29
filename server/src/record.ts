// The part record, for the three who use it: us, the workshop doing one job, and the customer looking at their own part.
import type { CutLine } from '../../app/lib/steel.ts';
import { json } from './app.ts';
import { bookOf, Problem, recordOf, type Env } from './env.ts';
import type { JobIn, SheetIn } from './parts.ts';

const reference = /^[A-Z]{2}-\d{6}-[0-9A-Z]{4,8}$/;
const cookie = (value: string, age: number, secure: boolean) => `r=${value}; Path=/api/record; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}`;
type Body = Record<string, unknown>;
async function bodyOf(request: Request, most = 20000): Promise<Body> {
  const text = await request.text();
  if (text.length > most) throw new Problem(413, 'That is too much at once.');
  try { const read = JSON.parse(text || '{}') as unknown; if (read && typeof read === 'object' && !Array.isArray(read)) return read as Body; } catch { /* said below */ }
  throw new Problem(400, 'Not understood.');
}
const site = (env: Env) => (env.SITE_URL || 'https://qutlas.com').replace(/\/+$/, '');

// ours: it came from our own pages. Nothing here answers anywhere else, so no other site can act as someone signed in.
export async function recordRoute(request: Request, env: Env, url: URL, ours: boolean): Promise<Response | null> {
  if (!/^\/api\/(record|job|part)(\/|$)/.test(url.pathname)) return null;
  if (!ours) throw new Problem(403, 'Not allowed.');
  const record = recordOf(env);
  const post = request.method === 'POST';

  const part = /^\/api\/part\/([0-9A-Z]{8}|[0-9A-Z]{12})$/.exec(url.pathname);
  if (part && !post) {
    if (env.FORM_LIMIT && !(await env.FORM_LIMIT.limit({ key: `part ${request.headers.get('CF-Connecting-IP') || 'unknown'}` })).success) throw new Problem(429, 'That is a lot in a short time. Please wait a minute and try again.');
    return json(await record.forCustomer(part[1]), 200, { 'Cache-Control': 'no-store' });
  }

  const [, key, what, code] = /^\/api\/job\/([0-9A-Z]{32})(?:\/(sheets|parts)(?:\/([0-9A-Z]{8}))?)?$/.exec(url.pathname) ?? [];
  if (key) {
    if (!what && !post) return json(await record.forWorkshop(key), 200, { 'Cache-Control': 'no-store' });
    if (post && what === 'sheets' && !code) return json({ ids: await record.workshopSheets(key, (await bodyOf(request)) as unknown as SheetIn) });
    if (post && what === 'parts' && code) return json(await record.make(key, code, await bodyOf(request)));
    throw new Problem(404, 'Not found.');
  }
  if (!url.pathname.startsWith('/api/record')) throw new Problem(404, 'Not found.');

  const book = bookOf(env);
  const at = `${request.method} ${url.pathname}`;
  if (at === 'POST /api/record/code') { if (!(await book.ownerCode())) throw new Problem(429, 'A code was sent a moment ago. Use that one, or wait a minute.'); return json({ ok: true }); }
  if (at === 'POST /api/record/in') {
    const session = await book.ownerIn(String((await bodyOf(request)).code ?? '').replace(/\D/g, ''));
    if (!session) throw new Problem(400, 'That code does not match, or it is over 10 minutes old.');
    return json({ ok: true }, 200, { 'Set-Cookie': cookie(session, 60 * 86400, url.protocol === 'https:') });
  }
  if (at === 'POST /api/record/out') return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0, url.protocol === 'https:') });
  const session = /(?:^|;\s*)r=([0-9a-f]{48})(?:;|$)/.exec(request.headers.get('Cookie') ?? '')?.[1];
  if (!session || !(await book.isOwner(session))) throw new Problem(401, 'Sign in first.');
  const fresh = { 'Cache-Control': 'no-store' };

  if (at === 'GET /api/record') {
    const [desk, orders] = await Promise.all([record.desk(url.searchParams.get('who') ?? ''), book.toMake()]);
    const begun = new Set(desk.jobs.map((job) => job.ref));
    return json({ ...desk, orders: orders.filter((one) => !begun.has(one.ref)) }, 200, fresh);
  }
  const order = /^\/api\/record\/orders\/([A-Z]{2}-\d{6}-[0-9A-Z]{4,8})$/.exec(url.pathname);
  if (order && !post) {
    const one = await book.one(order[1]);
    if (!one) throw new Problem(404, 'No such order.');
    let lines: CutLine[] | null = null;
    try { lines = JSON.parse(one.lines || 'null') as CutLine[] | null; } catch { /* from before they were kept */ }
    return json({ ref: one.ref, state: one.state, name: one.name, email: one.email, text: `${one.notes ?? ''}\n${one.kind === 'request' ? one.summary : ''}`, lines, summary: one.summary }, 200, fresh);
  }
  if (at === 'POST /api/record/jobs') {
    const said = (await bodyOf(request, 900000)) as unknown as JobIn;
    if (typeof said.ref !== 'string' || !reference.test(said.ref) || !Array.isArray(said.plans)) throw new Problem(400, 'Not understood.');
    const one = await book.one(said.ref);
    // Steel is only bought and cut once the money is in.
    if (one?.kind === 'order' && one.state !== 'paid') throw new Problem(409, 'That order has not been paid for.');
    const job = await record.addJob({ ref: said.ref, name: one?.name || String(said.name ?? ''), email: one?.email || String(said.email ?? ''), title: String(said.title ?? ''), design: String(said.design ?? ''), plans: said.plans, by: String(said.by ?? '') });
    if (job.email) await book.tellCustomer('begun', job.ref, job.name, job.email, `${site(env)}/part/#${job.view}`);
    return json({ job });
  }
  const [, ref, act] = /^\/api\/record\/jobs\/([A-Z]{2}-\d{6}-[0-9A-Z]{4,8})\/(close|link)$/.exec(url.pathname) ?? [];
  if (post && ref) {
    const { by } = await bodyOf(request);
    if (act === 'link') return json({ key: await record.newKey(ref, by) });
    const job = await record.close(ref, by);
    if (job.email) await book.tellCustomer('made', job.ref, job.name, job.email, `${site(env)}/part/#${job.view}`);
    return json({ job });
  }
  if (at === 'POST /api/record/sheets') return json({ ids: await record.addSheets((await bodyOf(request)) as unknown as SheetIn) });
  const sheet = /^\/api\/record\/sheets\/([A-Z]{3}-\d{2}\.\d-B\d{3,5}-S\d{2,3})$/.exec(url.pathname);
  if (post && sheet) { const { state, by } = await bodyOf(request); await record.judgeSheet(sheet[1], String(state ?? ''), by); return json({ ok: true }); }
  const judged = /^\/api\/record\/parts\/([0-9A-Z]{8})$/.exec(url.pathname);
  if (post && judged) { const { passed, by, note } = await bodyOf(request); await record.judgePart(judged[1], passed === true, by, note); return json({ ok: true }); }
  if (at === 'GET /api/record/everything') return json({ rows: await record.everything(url.searchParams.get('who') ?? '') }, 200, fresh);
  throw new Problem(404, 'Not found.');
}
