// The order book. Every order and request is written here first and nothing waits on an email: emails queue here and go out
// as fast as the mail service allows, the ones about money before the rest.
import { formatNaira } from '../../app/lib/steel-price.ts';
import type { Customer } from '../../app/lib/steel-order.ts';
import { makeReference } from '../../app/lib/reference.ts';
import { inWords, type Look } from './letter.ts';
import { sendMail, verifyPayment, type Env, type Mail, type Sent, type Verified } from './env.ts';

type Value = string | number | null;
type Row = Record<string, Value>;
export type Store = { all: (query: string, ...values: Value[]) => Row[]; atomic: <T>(work: () => T) => T; wake: (at: number) => void };
export type NewOrder = { customer: Customer; delivery: string; total: number; summary: string; cost: string; paying: boolean; print: string; lines: string }; // lines: the cut list itself, for the part record
export type Request_ = { reference: string; kind: string; subject: string; replyTo: string; name: string; text: string; files: string[]; parcel: string; lines?: string; cost?: string; about?: [string, string][]; hello?: string; link?: string }; // cost: our guide price, for us only. about, hello, link: what the customer's email says
export type Listed = { ref: string; at: number; kind: 'order' | 'request'; state: string; name: string; phone: string; email: string; total: number; subject: string; done: number };
export type Whole = Listed & { address: string; notes: string; summary: string; cost: string; paid: number; files: string[]; parcel: string; lines?: string };

const minute = 60000;
const hour = 60 * minute;
const asks = [10 * minute, hour, 6 * hour, 24 * hour, 72 * hour]; // when an unpaid order is checked with Paystack, in case its message never came
const perSecond = 5; // the mail service takes 10, and signing in shares them
const spare = 20; // the last of the day's emails are only for payments
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const whatsapp = (env: Env) => `Questions? Reply to this email${env.WHATSAPP_NUMBER ? ` or message us on WhatsApp at +${env.WHATSAPP_NUMBER.replace(/\D/g, '')}` : ''}.`;
const hash = async (text: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((byte) => byte.toString(16).padStart(2, '0')).join('');

const receipts: Record<string, (one: Request_) => { subject: string } & Look> = {
  project: ({ reference, hello, about = [], link }) => ({
    subject: `We have your request ${reference}`,
    title: 'We have your request.',
    hello,
    say: ['Your request has reached us and we are working on it.', 'We will reply with a price and delivery date within one working day. If we need anything else, we will ask.'],
    rows: [...about, ['Reference', reference]],
    button: link ? { words: 'Open your drawing', link } : undefined,
  }),
  lab: ({ reference, hello }) => ({
    subject: `Qutters Lab: we have your details (${reference})`,
    title: 'We have your details.',
    hello,
    say: ['Thank you for your interest in Qutters Lab. We will be in touch.'],
    rows: [['Reference', reference]],
  }),
};
export const kinds = Object.keys(receipts);

export class Ledger {
  private store: Store;
  private env: Env;
  private clock: () => number;
  private rest = 0; // no more emails before this
  constructor(store: Store, env: Env, clock = () => Date.now()) {
    this.store = store;
    this.env = env;
    this.clock = clock;
    for (const table of [
      'orders (ref TEXT PRIMARY KEY, at INTEGER, state TEXT, name TEXT, phone TEXT, email TEXT, address TEXT, notes TEXT, delivery TEXT, total INTEGER, paid INTEGER, summary TEXT, cost TEXT, print TEXT, access TEXT, asked INTEGER, due INTEGER, done INTEGER)',
      'requests (ref TEXT PRIMARY KEY, at INTEGER, kind TEXT, subject TEXT, email TEXT, name TEXT, body TEXT, files TEXT, parcel TEXT, done INTEGER)',
      'mail (key TEXT PRIMARY KEY, rank INTEGER, due INTEGER, tries INTEGER, body TEXT, parcel TEXT, dead TEXT)',
      'facts (key TEXT PRIMARY KEY, value TEXT)',
    ]) store.all(`CREATE TABLE IF NOT EXISTS ${table}`);
    if (!store.all("SELECT 1 FROM pragma_table_info('orders') WHERE name = 'lines'").length) store.all("ALTER TABLE orders ADD COLUMN lines TEXT DEFAULT ''"); // added after the first orders came in
    for (const column of ['lines', 'cost']) if (!store.all("SELECT 1 FROM pragma_table_info('requests') WHERE name = ?", column).length) store.all(`ALTER TABLE requests ADD COLUMN ${column} TEXT DEFAULT ''`);
    store.all('CREATE INDEX IF NOT EXISTS by_due ON orders (due)');
    store.all('CREATE INDEX IF NOT EXISTS by_time ON orders (at)');
    store.all('CREATE INDEX IF NOT EXISTS by_print ON orders (print)');
  }
  private get(key: string) { return String(this.store.all('SELECT value FROM facts WHERE key = ?', key)[0]?.value ?? ''); }
  private set(key: string, value: string | number) { this.store.all('INSERT OR REPLACE INTO facts VALUES (?, ?)', key, String(value)); }
  private get ops() { return this.env.OPS_EMAIL || 'hello@qutlas.com'; }

  // rank 0: about money. 1: a request to answer. 2: a receipt. key: the same email is never queued twice
  private queue(rank: number, key: string, mail: Mail, parcel = '') { this.store.all('INSERT OR IGNORE INTO mail VALUES (?, ?, ?, 0, ?, ?, NULL)', key, rank, this.clock(), JSON.stringify(mail), parcel); this.store.wake(this.clock()); }

  // An email to a customer.
  private write(rank: number, key: string, to: string, subject: string, look: Look) { const whole = { ...look, contact: whatsapp(this.env) }; this.queue(rank, key, { to, replyTo: this.ops, subject, text: inWords(whole), look: whole }); }

  addOrder(order: NewOrder): { reference: string; access: string } {
    const now = this.clock();
    // The same order sent again, by a double press or a dropped line, is the same order.
    const same = this.store.all("SELECT ref, access FROM orders WHERE print = ? AND state = 'waiting' AND access != '' AND at > ? LIMIT 1", order.print, now - hour / 2)[0];
    if (same) return { reference: String(same.ref), access: String(same.access) };
    let reference = makeReference('QS', new Date(now));
    while (this.store.all('SELECT 1 FROM orders WHERE ref = ?', reference).length) reference = makeReference('QS', new Date(now));
    const { customer } = order;
    const summary = order.summary.split('{reference}').join(reference);
    this.store.atomic(() => {
      this.store.all('INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, \'\', 0, ?, 0, ?)', reference, now, order.paying ? 'waiting' : 'unpaid', customer.name, customer.phone, customer.email, order.delivery === 'abuja' ? customer.address : 'Collecting from the workshop', customer.notes, order.delivery, Math.round(order.total * 100), summary, order.cost, order.print, order.paying ? now + asks[0] : null, order.lines);
      if (!order.paying) {
        this.queue(0, `new-${reference}`, { to: this.ops, replyTo: customer.email, subject: `Not paid: steel order ${reference}, ${formatNaira(order.total)}`, text: this.tell(reference, 'Not paid. Confirm with the customer and send a payment link.') });
        this.write(2, `got-${reference}`, customer.email, `Your Qutlas steel order ${reference}`, { title: 'We have your order.', hello: customer.name, say: [`We have your order ${reference}. We will call you on ${customer.phone} to confirm it and send you a payment link.`], more: summary });
      }
    });
    this.wake();
    return { reference, access: '' };
  }
  started(reference: string, access: string) { this.store.all('UPDATE orders SET access = ? WHERE ref = ?', access, reference); }
  private tell(reference: string, payment: string) {
    const row = this.store.all('SELECT * FROM orders WHERE ref = ?', reference)[0];
    return Object.entries({ Payment: payment, Name: row.name, Phone: row.phone, Email: row.email, 'Delivery address': row.address, Notes: row.notes, 'Cut list': row.summary, 'Cost check': row.cost }).filter(([, value]) => String(value ?? '').trim()).map(([key, value]) => `${key}:\n${value}`).join('\n\n');
  }

  // What Paystack says about an order, however often it says it. True once it is paid in full.
  settle(reference: string, said: Verified): boolean {
    return this.store.atomic(() => {
      const meta = said.metadata;
      let row = this.store.all('SELECT * FROM orders WHERE ref = ?', reference)[0];
      if (!row) { // placed before the order book existed
        if (!said.amountKobo) return false;
        this.store.all("INSERT INTO orders VALUES (?, ?, 'waiting', ?, ?, ?, ?, '', ?, ?, 0, ?, '', '', '', 0, NULL, 0, '')", reference, this.clock(), String(meta.name || ''), String(meta.phone || ''), said.email, 'In the earlier "Awaiting payment" email', String(meta.delivery || ''), said.expectedKobo, String(meta.summary || ''));
        row = this.store.all('SELECT * FROM orders WHERE ref = ?', reference)[0];
      }
      if (row.state === 'paid') return true;
      const full = said.paid && said.amountKobo >= Number(row.total);
      if (!full && !said.amountKobo) return false; // nothing paid yet
      if (!full && row.state === 'check') return false;
      this.store.all('UPDATE orders SET state = ?, paid = ?, due = NULL WHERE ref = ?', full ? 'paid' : 'check', said.amountKobo, reference);
      const amount = formatNaira(said.amountKobo / 100);
      if (!full) {
        this.queue(0, `check-${reference}`, { to: this.ops, subject: `CHECK PAYMENT: steel order ${reference}, do not cut`, text: `Paystack reported a payment for ${reference}, but it does not match the order.\n\nPaid: ${amount}\nExpected: ${formatNaira(Number(row.total) / 100)}\n\nCheck the transaction in the Paystack dashboard and call the customer before buying any steel.\n\n${this.tell(reference, 'Does not match')}` });
        return false;
      }
      this.queue(0, `paid-${reference}`, { to: this.ops, replyTo: String(row.email), subject: `PAID: steel order ${reference}, ${amount}`, text: this.tell(reference, 'Paystack has confirmed the full amount. You can buy the steel and book the machines.') });
      if (emailPattern.test(String(row.email))) this.write(1, `receipt-${reference}`, String(row.email), `Payment received for your Qutlas steel order ${reference}`, { title: 'Payment received.', hello: String(row.name), say: [`Thank you. Your payment of ${amount} has cleared and your order is in the queue.`], more: String(row.summary), then: [`We will message you when it is ${row.delivery === 'abuja' ? 'on its way' : 'ready to collect'}.`] });
      return true;
    });
  }

  // The visitor's page makes the reference, so a second send of the same request changes nothing.
  addRequest(one: Request_) {
    this.store.atomic(() => {
      if (this.store.all('SELECT 1 FROM requests WHERE ref = ?', one.reference).length) return;
      this.store.all('INSERT INTO requests VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)', one.reference, this.clock(), one.kind, one.subject, one.replyTo, one.name, one.text, JSON.stringify(one.files), one.parcel, one.lines ?? '', one.cost ?? '');
      this.queue(1, `ask-${one.reference}`, { to: this.ops, replyTo: one.replyTo || undefined, subject: one.subject, text: one.text }, one.files.length ? one.parcel : '');
      if (one.replyTo) { const { subject, ...look } = receipts[one.kind](one); this.write(2, `had-${one.reference}`, one.replyTo, subject, look); }
    });
  }

  private wake() {
    const next = this.store.all('SELECT MIN(at) AS at FROM (SELECT MIN(due) AS at FROM orders UNION ALL SELECT MIN(due) FROM mail WHERE dead IS NULL)')[0]?.at;
    if (typeof next === 'number') this.store.wake(Math.max(next, this.clock()));
  }
  private midnight() { return (Math.floor(this.clock() / (24 * hour)) + 1) * 24 * hour + minute; } // when the mail service starts a new day

  // One turn of the work that waits: a few emails, and a few payments to look up. Comes back until there is none.
  async work(): Promise<void> {
    const now = this.clock();
    if (now < this.rest) { this.store.wake(this.rest); return; }
    const today = String(Math.floor(now / (24 * hour)));
    if (this.get('day') !== today) {
      this.set('day', today);
      this.set('used', 0);
      // As the privacy page promises: what never became an order goes after two years.
      this.store.all('DELETE FROM requests WHERE at < ?', now - 730 * 24 * hour);
      this.store.all("DELETE FROM orders WHERE at < ? AND state IN ('waiting', 'unpaid')", now - 730 * 24 * hour);
    }
    const most = Number(this.env.MAIL_A_DAY) || Infinity;
    const left = most - Number(this.get('used'));
    const ranks = left <= 0 ? -1 : left <= spare ? 0 : 2;
    if (ranks < 2) this.store.all('UPDATE mail SET due = ? WHERE dead IS NULL AND rank > ? AND due < ?', this.midnight(), ranks, this.midnight());
    const batch = this.store.all('SELECT * FROM mail WHERE dead IS NULL AND due <= ? ORDER BY rank, due, key LIMIT ?', now, Math.min(perSecond, Math.max(0, left)));
    if (batch.length) this.rest = now + 1000;
    await Promise.all(batch.map(async (row) => {
      const mail = JSON.parse(String(row.body)) as Mail;
      const said: Sent = await (row.parcel ? this.env.PARCEL.get(this.env.PARCEL.idFromString(String(row.parcel))).send(mail) : sendMail(this.env, String(row.key), mail)).catch(() => ({ status: 0, name: '', used: null }));
      if (said.status >= 200 && said.status < 300) { this.store.all('DELETE FROM mail WHERE key = ?', row.key); this.set('used', said.used === null ? Number(this.get('used')) + 1 : Math.max(said.used, Number(this.get('used')))); return; }
      if (said.name.endsWith('quota_exceeded')) { this.store.all('UPDATE mail SET due = ? WHERE dead IS NULL AND due < ?', this.midnight(), this.midnight()); this.set('used', Math.max(most === Infinity ? 0 : most, Number(this.get('used')))); return; }
      const tries = Number(row.tries) + 1;
      if (said.status === 400 || said.status === 422) { this.store.all('UPDATE mail SET dead = ?, tries = ? WHERE key = ?', said.name || String(said.status), tries, row.key); return; } // an address that cannot exist. Shown on the orders page
      this.store.all('UPDATE mail SET due = ?, tries = ? WHERE key = ?', this.clock() + (said.status === 429 ? 1500 : Math.min(hour, 5000 * 2 ** Math.min(tries, 10))), tries, row.key);
    }));
    if (this.env.PAYSTACK_SECRET_KEY) for (const row of this.store.all('SELECT ref, asked, at FROM orders WHERE due <= ? ORDER BY due LIMIT 5', now)) {
      const asked = Number(row.asked) + 1;
      this.store.all('UPDATE orders SET asked = ?, due = ? WHERE ref = ?', asked, asked < asks.length ? Number(row.at) + asks[asked] : null, row.ref);
      const said = await verifyPayment(this.env, String(row.ref)).catch(() => null);
      if (said) this.settle(String(row.ref), said);
    } else this.store.all('UPDATE orders SET due = NULL WHERE due <= ?', now);
    if (this.store.all('SELECT 1 FROM mail WHERE dead IS NULL AND due <= ? LIMIT 1', this.clock()).length) this.store.wake(Math.max(this.rest, this.clock())); else this.wake();
  }

  // The orders page. Only whoever reads the orders inbox can open it.
  async ownerCode() {
    const asked = JSON.parse(this.get('codes') || '[]') as number[];
    const recent = asked.filter((at) => at > this.clock() - hour);
    if (recent.length >= 5 || recent.some((at) => at > this.clock() - minute)) return false;
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    this.set('codes', JSON.stringify([...recent, this.clock()]));
    this.set('code', JSON.stringify({ hash: await hash(code), at: this.clock(), tries: 0 }));
    this.queue(0, `code-${this.clock()}`, { to: this.ops, subject: `${code} opens the Qutlas orders`, text: `${code}\n\nIt works once, for 10 minutes. If you did not ask for it, ignore this email and share it with no one.`, look: { title: 'Open the orders.', code, say: ['It works once, for 10 minutes. If you did not ask for it, ignore this email and share it with no one.'] } });
    return true;
  }
  async ownerIn(code: string): Promise<string | null> {
    const print = await hash(code);
    const kept = JSON.parse(this.get('code') || 'null') as { hash: string; at: number; tries: number } | null;
    if (!kept || kept.at < this.clock() - 10 * minute || kept.tries >= 5) return null;
    if (kept.hash !== print) { this.set('code', JSON.stringify({ ...kept, tries: kept.tries + 1 })); return null; }
    this.set('code', 'null');
    const session = [...crypto.getRandomValues(new Uint8Array(24))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    const sessions = (JSON.parse(this.get('sessions') || '[]') as { hash: string; until: number }[]).filter((one) => one.until > this.clock());
    const next = { hash: await hash(session), until: this.clock() + 60 * 24 * hour };
    this.set('sessions', JSON.stringify([...sessions, next].slice(-20)));
    return session;
  }
  async isOwner(session: string) { const print = await hash(session); return (JSON.parse(this.get('sessions') || '[]') as { hash: string; until: number }[]).some((one) => one.hash === print && one.until > this.clock()); }

  list(show: string, find: string, most = 200): Listed[] {
    const like = `%${find.replace(/[%_]/g, '')}%`;
    const orders = { todo: "state IN ('paid', 'check', 'unpaid') AND done = 0", waiting: "state = 'waiting'", done: 'done = 1', all: '1 = 1' }[show] ?? '1 = 0';
    const requests = { requests: 'done = 0', done: 'done = 1', all: '1 = 1' }[show] ?? '1 = 0';
    return this.store.all(`SELECT ref, at, 'order' AS kind, state, name, phone, email, total, '' AS subject, done FROM orders WHERE ${orders} AND (ref LIKE ?1 OR name LIKE ?1 OR phone LIKE ?1 OR email LIKE ?1)
      UNION ALL SELECT ref, at, 'request', '', name, '', email, 0, subject, done FROM requests WHERE ${requests} AND (ref LIKE ?1 OR name LIKE ?1 OR subject LIKE ?1 OR email LIKE ?1) ORDER BY at DESC LIMIT ?2`, like, most) as unknown as Listed[];
  }
  one(reference: string): Whole | null {
    const order = this.store.all("SELECT *, 'order' AS kind, '' AS subject, '' AS parcel FROM orders WHERE ref = ?", reference)[0];
    if (order) { const { access: _access, print: _print, ...rest } = order; return { ...rest, files: [] } as unknown as Whole; }
    const request = this.store.all("SELECT *, 'request' AS kind, '' AS state FROM requests WHERE ref = ?", reference)[0];
    return request ? { ...request, summary: request.body, files: JSON.parse(String(request.files)) as string[] } as unknown as Whole : null;
  }
  // What can be made now: paid orders, and requests, which the team has priced and agreed.
  toMake(): { ref: string; kind: string; name: string; at: number; about: string }[] {
    return this.store.all("SELECT ref, 'order' AS kind, name, at, summary AS about FROM orders WHERE state = 'paid' AND done = 0 UNION ALL SELECT ref, 'request', name, at, subject FROM requests WHERE done = 0 AND kind = 'project' ORDER BY at DESC LIMIT 100").map((row) => ({ ref: String(row.ref), kind: String(row.kind), name: String(row.name), at: Number(row.at), about: row.kind === 'order' ? (String(row.about).split('\n')[1] ?? '').replace(/^1\. |\.? ₦.*$/g, '').slice(0, 160) : String(row.about) }));
  }
  tellCustomer(what: 'begun' | 'made', reference: string, name: string, email: string, link: string) {
    if (!emailPattern.test(email)) return;
    const said = what === 'begun'
      ? { subject: `We are making your parts (${reference})`, title: 'We are making your parts.', say: [`Your order ${reference} is with the workshop. You can follow each part as it is made.`], button: { words: 'Follow your parts', link } }
      : { subject: `Your parts are made and checked (${reference})`, title: 'Your parts are made and checked.', say: [`Every part of your order ${reference} has been measured and has passed.`, 'Keep the link for as long as you have the parts.'], button: { words: 'See what was checked', link } };
    const { subject, ...look } = said;
    this.write(what === 'made' ? 1 : 2, `${what}-${reference}`, email, subject, { ...look, hello: name });
  }
  done(reference: string, yes: boolean) { for (const table of ['orders', 'requests']) this.store.all(`UPDATE ${table} SET done = ? WHERE ref = ?`, yes ? 1 : 0, reference); }
  state() {
    const fresh = this.get('day') === String(Math.floor(this.clock() / (24 * hour)));
    return { queued: Number(this.store.all('SELECT COUNT(*) AS n FROM mail WHERE dead IS NULL')[0].n), used: fresh ? Number(this.get('used')) : 0, most: Number(this.env.MAIL_A_DAY) || 0, dead: this.store.all('SELECT key, body, dead FROM mail WHERE dead IS NOT NULL').map((row) => ({ to: (JSON.parse(String(row.body)) as Mail).to, subject: (JSON.parse(String(row.body)) as Mail).subject })) };
  }
}
