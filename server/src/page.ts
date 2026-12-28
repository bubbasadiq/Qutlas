// The orders page, for whoever reads the orders inbox. Plain pages, no scripts.
import { formatNaira } from '../../app/lib/steel-price.ts';
import { bookOf, type Env } from './env.ts';
import type { Listed, Whole } from './ledger.ts';

const safe = (text: unknown) => String(text ?? '').replace(/[&<>"']/g, (mark) => `&#${mark.charCodeAt(0)};`);
const when = (at: number) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' }).format(new Date(at));
const states: Record<string, string> = { paid: 'Paid', check: 'Check payment', unpaid: 'Not paid', waiting: 'Waiting for payment' };
const tabs = [['todo', 'To do'], ['requests', 'Requests'], ['waiting', 'Waiting'], ['done', 'Done'], ['all', 'All']];
const style = `:root{--navy:#2a2a72;--amber:#ffa400;--panel:#f1f4f6;--mill:#e6ebef;--ink:#14152e;--quiet:#4f5667;--line:#ccd4db;--bad:#a3301c}
*{box-sizing:border-box}body{margin:0;color:var(--ink);font:400 1rem/1.6 "Mona Sans Variable","Mona Sans",system-ui,sans-serif}main{max-width:70rem;margin:0 auto;padding:2rem 1.25rem 5rem}
h1{margin:0 0 1.6rem;font-size:2.1rem;line-height:1.15;letter-spacing:-.02em}h2{margin:2rem 0 .5rem;font-size:1.1rem}a{color:var(--navy);text-underline-offset:.2em}p{margin:0 0 1rem}
nav{display:flex;flex-wrap:wrap;gap:.3rem;margin-bottom:1.4rem}nav a{padding:.55rem 1rem;border-radius:8px;font-weight:600;text-decoration:none}nav a[aria-current]{background:var(--mill)}
form.find{display:flex;gap:.5rem;margin-bottom:1.6rem}input{min-width:0;height:3rem;padding:0 1rem;border:1.5px solid #838d9a;border-radius:8px;font:inherit}form.find input{flex:1;max-width:24rem}
button{height:3rem;padding:0 1.4rem;border:0;border-radius:8px;background:var(--navy);color:#fff;font:600 1rem/1 inherit;font-family:inherit;cursor:pointer}button.soft{background:var(--mill);color:var(--navy)}
:is(input,button,a):focus-visible{outline:3px solid var(--amber);outline-offset:2px}ul{margin:0;padding:0;list-style:none}li.row{border-top:1px solid var(--line)}li.row:last-child{border-bottom:1px solid var(--line)}
.row a{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr) auto;gap:.2rem 1.5rem;padding:1rem 0;color:inherit;text-decoration:none}.row a:hover strong{text-decoration:underline}.row span{color:var(--quiet);overflow-wrap:anywhere}.row b{text-align:right;white-space:nowrap}
.bad{color:var(--bad)!important}.quiet{color:var(--quiet)}pre{margin:0;padding:1.2rem;border-radius:10px;background:var(--panel);font:inherit;white-space:pre-wrap;overflow-wrap:anywhere}.gate{display:grid;gap:1rem;max-width:22rem}.gate label{display:grid;gap:.4rem;font-weight:600}.foot{margin-top:2.4rem;font-size:.92rem}.foot form{display:inline}
@media (max-width:40rem){.row a{grid-template-columns:minmax(0,1fr) auto}.row .mid{grid-column:1/-1;order:3}}`;
const page = (title: string, body: string, status = 200, headers: Record<string, string> = {}) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safe(title)} | Qutlas</title><style>${style}</style></head><body><main>${body}</main></body></html>`, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'", 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', ...headers } });
const go = (to: string, headers: Record<string, string> = {}) => new Response(null, { status: 303, headers: { Location: to, 'Cache-Control': 'no-store', ...headers } });

const gate = (sent: boolean, wrong = '') => page('Orders', `<h1>Orders</h1>${wrong ? `<p class="bad" role="alert">${safe(wrong)}</p>` : ''}${sent
  ? '<form class="gate" method="post" action="/orders/in"><label>Code from the orders inbox<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" autofocus required></label><button>Open</button></form>'
  : '<form class="gate" method="post" action="/orders/code"><button>Send a code to the orders inbox</button></form>'}`, wrong ? 400 : 200);

const row = (one: Listed) => `<li class="row"><a href="/orders/${safe(one.ref)}"><strong>${safe(one.name || one.email || one.ref)}</strong><span class="mid">${safe(one.kind === 'order' ? one.ref : one.subject)}, ${safe(when(one.at))}</span><b${one.state === 'check' ? ' class="bad"' : ''}>${one.kind === 'order' ? `${safe(states[one.state])}, ${safe(formatNaira(one.total / 100))}` : 'Request'}</b></a></li>`;

function detail(one: Whole, site: string) {
  const lines: [string, string][] = one.kind === 'order' ? [['Phone', one.phone], ['Email', one.email], ['Delivery', one.address], ['Notes', one.notes]] : [];
  return page(one.ref, `<p><a href="/orders">All orders</a></p><h1>${safe(one.name || one.ref)}</h1>
<p>${safe(one.ref)}, ${safe(when(one.at))}${one.kind === 'order' ? `<br><strong${one.state === 'check' ? ' class="bad"' : ''}>${safe(states[one.state])}, ${safe(formatNaira(one.total / 100))}</strong>${one.state === 'check' ? ` but ${safe(formatNaira(one.paid / 100))} came in. Do not cut.` : ''}` : `<br>${safe(one.subject)}`}</p>
${lines.filter(([, value]) => value).map(([key, value]) => `<p><span class="quiet">${key}</span><br>${safe(value)}</p>`).join('')}
<h2>${one.kind === 'order' ? 'Cut list' : 'What they sent'}</h2><pre>${safe(one.summary)}</pre>${one.cost ? `<h2>${one.kind === 'order' ? 'Cost check' : 'Our guide price, not for the customer'}</h2><pre>${safe(one.cost)}</pre>` : ''}
${one.files.length ? `<h2>Files</h2><ul>${one.files.map((name, n) => `<li><a href="/orders/${safe(one.ref)}/file/${n}">${safe(name)}</a></li>`).join('')}</ul>` : ''}
${one.state === 'paid' || (one.kind === 'request' && one.ref.startsWith('Q')) ? `<p class="foot"><a href="${safe(site)}/record/#${safe(one.ref)}">Make its parts</a></p>` : ''}
<form class="foot" method="post" action="/orders/${safe(one.ref)}/${one.done ? 'open' : 'done'}"><button class="${one.done ? 'soft' : ''}">${one.done ? 'Put it back' : 'Mark as done'}</button></form>`);
}

export async function ordersPage(request: Request, env: Env, url: URL): Promise<Response> {
  const book = bookOf(env);
  const post = request.method === 'POST';
  if (post && request.headers.get('Origin') !== url.origin) return page('Orders', '<h1>That did not come from this page.</h1>', 403);
  if (post && url.pathname === '/orders/code') return (await book.ownerCode()) ? go('/orders/in') : gate(true, 'A code was sent a moment ago. Use that one, or wait a minute.');
  if (post && url.pathname === '/orders/in') {
    const session = await book.ownerIn(String((await request.formData()).get('code') ?? '').replace(/\D/g, ''));
    return session ? go('/orders', { 'Set-Cookie': `o=${session}; Path=/orders; HttpOnly; SameSite=Lax; Max-Age=${60 * 86400}${url.protocol === 'https:' ? '; Secure' : ''}` }) : gate(true, 'That code does not match, or it is too old.');
  }
  const session = /(?:^|;\s*)o=([0-9a-f]{48})(?:;|$)/.exec(request.headers.get('Cookie') ?? '')?.[1];
  if (!session || !(await book.isOwner(session))) return gate(url.pathname === '/orders/in');

  if (url.pathname === '/orders.csv') return go('/orders/list.csv');
  if (url.pathname === '/orders/list.csv') {
    // A cell that starts like a sum would run in Excel, so it is made plain text.
    const cell = (value: unknown) => { const text = String(value ?? ''); return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`; };
    const all = await book.list('all', '', 5000);
    return new Response(`\ufeff${[['Reference', 'Time', 'Kind', 'State', 'Name', 'Phone', 'Email', 'Naira', 'Subject', 'Done'], ...all.map((one) => [one.ref, new Date(one.at).toISOString(), one.kind, states[one.state] ?? '', one.name, one.phone, one.email, one.kind === 'order' ? one.total / 100 : '', one.subject, one.done ? 'Yes' : ''])].map((line) => line.map(cell).join(',')).join('\r\n')}`, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="Qutlas orders.csv"', 'Cache-Control': 'no-store' } });
  }
  const [, reference, , act, n] = /^\/orders\/([A-Z]{2}-\d{6}-[0-9A-Z]{4,8})(\/(done|open|file)(?:\/(\d))?)?$/.exec(url.pathname) ?? [];
  if (reference) {
    const one = await book.one(reference);
    if (!one) return page('Not found', '<p><a href="/orders">All orders</a></p><h1>No such order.</h1>', 404);
    if (post && (act === 'done' || act === 'open')) { await book.done(reference, act === 'done'); return go(act === 'done' ? '/orders' : `/orders/${reference}`); }
    if (act === 'file') {
      const file = one.parcel ? await env.PARCEL.get(env.PARCEL.idFromString(one.parcel)).file(Number(n)) : null;
      // Always a download: a file from a stranger never opens as a page here.
      return file ? new Response(file.bytes as BodyInit, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' } }) : page('Not found', '<h1>Files are kept for 90 days.</h1>', 404);
    }
    return detail(one, (env.SITE_URL || 'https://qutlas.com').replace(/\/+$/, ''));
  }
  const show = tabs.some(([key]) => key === url.searchParams.get('show')) ? url.searchParams.get('show')! : url.searchParams.get('find') ? 'all' : 'todo';
  const find = (url.searchParams.get('find') ?? '').trim().slice(0, 60);
  const [list, state] = await Promise.all([book.list(show, find), book.state()]);
  return page('Orders', `<h1>Orders</h1><p><a href="${safe((env.SITE_URL || 'https://qutlas.com').replace(/\/+$/, ''))}/record/">Parts and sheets</a></p><nav>${tabs.map(([key, words]) => `<a href="/orders?show=${key}"${key === show ? ' aria-current="page"' : ''}>${words}</a>`).join('')}</nav>
<form class="find" action="/orders"><input name="find" value="${safe(find)}" aria-label="Find an order" placeholder="Name, phone or order number"><button class="soft">Find</button></form>
${list.length ? `<ul>${list.map(row).join('')}</ul>` : '<p>Nothing here.</p>'}
${state.dead.map((one) => `<p class="bad">Could not be emailed to ${safe(one.to)}: ${safe(one.subject)}</p>`).join('')}
<p class="foot quiet">Emails today: ${state.used}${state.most ? ` of ${state.most}` : ''}.${state.queued ? ` ${state.queued} waiting to go.` : ''} <a href="/orders/list.csv">Download everything</a></p>`);
}
