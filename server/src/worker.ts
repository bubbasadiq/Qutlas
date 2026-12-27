// Cloudflare Workers entry point, and the two stores: one order book, and one parcel for each request with files.
import { DurableObject, type State } from 'cloudflare:workers';
import { handle } from './app.ts';
import type { Env, Mail } from './env.ts';
import { Ledger, type NewOrder, type Request_ } from './ledger.ts';
import { fileOf, sendOn, takeIn, type Shelf } from './parcel.ts';
import type { Verified } from './env.ts';

export class Book extends DurableObject<Env> {
  private due = Infinity;
  private ledger: Ledger;
  constructor(ctx: State, env: Env) {
    super(ctx, env);
    this.ledger = new Ledger({
      all: (query, ...values) => ctx.storage.sql.exec(query, ...values).toArray() as Record<string, string | number | null>[],
      atomic: (work) => ctx.storage.transactionSync(work),
      wake: (at) => { if (at < this.due) { this.due = at; void ctx.storage.setAlarm(at); } },
    }, env);
  }
  addOrder(order: NewOrder) { return this.ledger.addOrder(order); }
  started(reference: string, access: string) { this.ledger.started(reference, access); }
  settle(reference: string, said: Verified) { return this.ledger.settle(reference, said); }
  addRequest(one: Request_) { this.ledger.addRequest(one); }
  ownerCode() { return this.ledger.ownerCode(); }
  ownerIn(code: string) { return this.ledger.ownerIn(code); }
  isOwner(session: string) { return this.ledger.isOwner(session); }
  list(show: string, find: string, most?: number) { return this.ledger.list(show, find, most); }
  one(reference: string) { return this.ledger.one(reference); }
  done(reference: string, yes: boolean) { this.ledger.done(reference, yes); }
  state() { return this.ledger.state(); }
  // If a turn ever fails, the queue is tried again a minute later instead of being forgotten.
  async alarm() { this.due = Infinity; try { await this.ledger.work(); } catch (error) { console.error(error); await this.ctx.storage.setAlarm(Date.now() + 60000); } }
}

const keepsFiles = 90 * 86400000;
export class Parcel extends DurableObject<Env> {
  private get shelf(): Shelf { const { storage, id } = this.ctx; return { all: (query, ...values) => storage.sql.exec(query, ...values).toArray(), atomic: (work) => storage.transactionSync(work), id: id.toString() }; }
  async fetch(request: Request) { const answer = await takeIn(this.shelf, this.env, request); if (this.shelf.all("SELECT 1 FROM sqlite_master WHERE name = 'files'").length) await this.ctx.storage.setAlarm(Date.now() + keepsFiles); return answer; }
  send(mail: Mail) { return sendOn(this.shelf, this.env, mail); }
  file(n: number) { return fileOf(this.shelf, n); }
  async alarm() { await this.ctx.storage.deleteAll(); }
}

export default { fetch: (request: Request, env: Env) => handle(request, env) };
