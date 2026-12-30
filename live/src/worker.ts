// Accounts, saved drawings and drawing together. Each person and each drawing has a small store of its own,
// so a busy drawing never slows another, and there is no one database for everything to wait on.
import { dressed, inWords } from '../../server/src/letter.ts';
import type { Patch } from '../../app/lib/draw/flat.ts';
import { words, type Env } from './shared.ts';

export { Person } from './person.ts';
export { Post } from './post.ts';
export { Room } from './room.ts';

class Problem extends Error { constructor(readonly status: number, message: string) { super(message); } }
const mostDrawings = 500;
const emailPattern = /^[^\s@"<>]{1,64}@[^\s@"<>]{1,180}\.[^\s@"<>]{2,}$/;
const json = (data: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });
const cookie = (value: string, age: number, secure: boolean) => `q=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}`;

async function mail(env: Env, to: string, code: string) {
  if (!env.RESEND_API_KEY || !env.FROM_EMAIL) throw new Problem(503, 'Signing in is not set up yet.');
  // The mail service takes a few a second. A class signing in together waits its turn.
  for (let turn = 0; turn < 16; turn += 1) {
    if (turn) await new Promise((done) => setTimeout(done, Math.min(4000, 400 * 1.6 ** turn) * (0.6 + Math.random() * 0.8)));
    const look = { title: 'Your sign-in code.', code, say: ['Type it on the Qutlas page to sign in. It works once, for 10 minutes.', 'If you did not ask for it, ignore this email.'] };
    const sent = await fetch(env.MAIL_URL || 'https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: env.FROM_EMAIL, to: [to], subject: `${code} is your Qutlas code`, text: inWords(look), html: dressed(look) }) }).catch(() => null);
    if (sent?.ok) return;
    if (sent && sent.status !== 429 && sent.status < 500) break;
  }
  throw new Problem(502, 'We could not send the code. Try again in a minute.');
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') ?? '';
    const ours = (env.ALLOWED_ORIGINS ?? '').split(',').includes(origin);
    const cors: Record<string, string> = ours ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Methods': 'GET, POST, DELETE', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } : {};
    if (url.pathname === '/health') return json({ ok: true, email: Boolean(env.RESEND_API_KEY) });
    // Every other request must come from our own pages, so no other site can act as someone signed in here.
    if (!ours) return json({ error: 'Not allowed' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try { return await route(request, env, url, cors); } catch (error) {
      if (error instanceof Problem) return json({ error: error.message }, error.status, cors);
      console.error(error);
      return json({ error: 'Something went wrong. Try again.' }, 500, cors);
    }
  },
} satisfies ExportedHandler<Env>;

async function route(request: Request, env: Env, url: URL, cors: Record<string, string>): Promise<Response> {
  const secure = url.protocol === 'https:';
  const from = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const [idText, session] = /(?:^|;\s*)q=([0-9a-f]{64})\.([A-Za-z0-9]{40})(?:;|$)/.exec(request.headers.get('Cookie') ?? '')?.slice(1) ?? [];
  const person = () => { try { return idText ? env.PERSON.get(env.PERSON.idFromString(idText)) : null; } catch { return null; } };
  const signedIn = async () => { const who = await person()?.check(session); if (!who) throw new Problem(401, 'Sign in first.'); return who; };
  const body = async (most = 10000) => { const text = await request.text(); if (text.length > most) throw new Problem(413, 'That drawing is too big to save here. Save it as a file.'); try { return JSON.parse(text) as Record<string, unknown>; } catch { throw new Problem(400, 'Not understood.'); } };
  const emailIn = (value: unknown) => { const email = String(value ?? '').trim().toLowerCase(); if (!emailPattern.test(email)) throw new Problem(400, 'Check the email address.'); return email; };
  const at = `${request.method} ${url.pathname}`;

  if (at === 'POST /code') {
    const email = emailIn((await body()).email);
    if (env.CODE_LIMIT && !(await env.CODE_LIMIT.limit({ key: from })).success) throw new Problem(429, 'A lot of codes were asked for. Wait a minute.');
    const stub = env.PERSON.get(env.PERSON.idFromName(email));
    const code = await stub.code();
    if (!code) throw new Problem(429, 'We just sent one. Check your email, or wait a minute.');
    if (!(await env.POST.get(env.POST.idFromName('post')).take())) { await stub.uncode(); throw new Problem(429, 'No more codes can be sent today. Try again tomorrow. Your drawings are still on this device.'); }
    try { await mail(env, email, code); } catch (error) { await stub.uncode(); throw error; }
    return json({ ok: true }, 200, cors);
  }
  if (at === 'POST /in') {
    const said = await body();
    const email = emailIn(said.email);
    const done = await env.PERSON.get(env.PERSON.idFromName(email)).signIn(email, String(said.code ?? '').replace(/\D/g, ''), words(said.name, 40));
    if (!done) throw new Problem(400, 'That code does not match, or it is over 10 minutes old.');
    return json({ me: { email: done.who.email, name: done.who.name } }, 200, { ...cors, 'Set-Cookie': cookie(`${done.who.id}.${done.session}`, 90 * 86400, secure) });
  }
  if (at === 'POST /out') { await person()?.signOut(session); return json({ ok: true }, 200, { ...cors, 'Set-Cookie': cookie('', 0, secure) }); }
  if (at === 'GET /me') { const me = await person()?.me(session); return json({ me: me ? { email: me.email, name: me.name, drawings: me.drawings } : null }, 200, cors); }
  if (at === 'POST /me') { await signedIn(); await person()!.rename(String((await body()).name ?? '')); return json({ ok: true }, 200, cors); }
  if (at === 'DELETE /me') { await signedIn(); await person()!.erase(); return json({ ok: true }, 200, { ...cors, 'Set-Cookie': cookie('', 0, secure) }); }

  if (at === 'POST /drawings') {
    const who = await signedIn();
    if (env.MAKE_LIMIT && !(await env.MAKE_LIMIT.limit({ key: who.id })).success) throw new Problem(429, 'Too many at once. Wait a minute.');
    const said = await body(1600000);
    if (!said.state || typeof said.state !== 'object' || Array.isArray(said.state)) throw new Problem(400, 'Not understood.');
    if ((await person()!.count()) >= mostDrawings) throw new Problem(409, 'Your account is full. Delete a drawing you do not need.');
    const id = env.ROOM.newUniqueId();
    const card = typeof said.link === 'string' && said.link.length < 24000 ? said.link : '';
    if (!(await env.ROOM.get(id).begin(who.id, said.state as Patch, card, words(said.title, 60)))) throw new Problem(400, 'That drawing could not be saved.');
    return json({ room: id.toString() }, 200, cors);
  }

  const [, which, what] = /^\/drawings\/([0-9a-f]{64})(?:\/(live|links|back))?$/.exec(url.pathname) ?? [];
  if (!which) throw new Problem(404, 'Not found.');
  let room;
  try { room = env.ROOM.get(env.ROOM.idFromString(which)); } catch { throw new Problem(404, 'Not found.'); }
  if (what === 'live') {
    if (request.headers.get('Upgrade') !== 'websocket') throw new Problem(426, 'Not understood.');
    const who = await person()?.check(session);
    const inside = new URL('https://room/');
    inside.searchParams.set('person', who?.id ?? ''); // decided here, never taken from the visitor
    inside.searchParams.set('key', url.searchParams.get('key') ?? '');
    inside.searchParams.set('name', words(url.searchParams.get('name'), 40) || who?.name || '');
    const answer = await room.fetch(new Request(inside, { headers: { Upgrade: 'websocket' } }));
    if (answer.status === 101) return answer;
    // A browser cannot read why a connection was refused, so it is opened and closed with the reason.
    const [theirs, mine] = Object.values(new WebSocketPair());
    mine.accept();
    mine.close(4000 + (answer.status % 400), 'No');
    return new Response(null, { status: 101, webSocket: theirs });
  }
  const who = await signedIn();
  if (request.method === 'DELETE' && !what) { await room.remove(who.id); return json({ ok: true }, 200, cors); }
  if (request.method === 'POST' && what === 'back') return json({ ok: await room.back(who.id) }, 200, cors);
  if (request.method === 'POST' && what === 'links') { const links = await room.relink(who.id); if (!links) throw new Problem(403, 'Only the owner can do that.'); return json({ links }, 200, cors); }
  throw new Problem(404, 'Not found.');
}
