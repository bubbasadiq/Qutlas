// One drawing: what is in it, who may do what, and the people working on it now. Every change passes through here one at a time,
// so everybody ends with the same drawing.
import { DurableObject } from 'cloudflare:workers';
import { aboutComments, known, type Flat, type Patch } from '../../app/lib/draw/flat.ts';
import { now, rank, secret, words, type Can, type Env } from './shared.ts';

const mostPeople = 100;
const mostValues = 4000;
const mostBytes = 1500000;
const mostValue = 120000;
const mostVersions = 40;
const keepsFor = 30 * 86400; // a deleted drawing can come back for this long
type Seat = { seat: string; name: string; can: Can; person: string };
type Said = { patch?: Patch; at?: unknown; card?: unknown; keep?: { name?: unknown; link?: unknown }; versions?: boolean; name?: unknown };

export class Room extends DurableObject<Env> {
  sql = this.ctx.storage.sql;
  listing = false; // everyone's list is due an update
  pace = new Map<WebSocket, { left: number; at: number }>();
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  // Tables are made with the drawing, so asking for one that never was leaves nothing behind.
  private made() { return this.sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'facts'").toArray().length > 0 && Boolean(this.get('owner')); }
  private get(key: string) { return this.sql.exec<{ value: string }>('SELECT value FROM facts WHERE key = ?', key).toArray()[0]?.value ?? ''; }
  private set(key: string, value: string) { this.sql.exec('INSERT OR REPLACE INTO facts VALUES (?, ?)', key, value); }
  private links() { return { change: this.get('key.change'), note: this.get('key.note'), look: this.get('key.look') }; }
  private newLinks() { for (const can of Object.keys(rank)) this.set(`key.${can}`, secret(16)); }
  private isOwner(person: string) { return Boolean(person) && this.made() && this.get('owner') === person; }

  async begin(owner: string, state: Patch, card: string, title: string): Promise<boolean> {
    this.sql.exec(`CREATE TABLE IF NOT EXISTS facts (key TEXT PRIMARY KEY, value TEXT);
      CREATE TABLE IF NOT EXISTS state (n INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT UNIQUE, value TEXT);
      CREATE TABLE IF NOT EXISTS members (person TEXT PRIMARY KEY, can TEXT);
      CREATE TABLE IF NOT EXISTS versions (n INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER, name TEXT, link TEXT);`);
    if (this.write(state)) { await this.ctx.storage.deleteAll(); return false; }
    this.set('owner', owner);
    this.newLinks();
    this.set('title', title);
    this.set('card', card);
    this.set('at', String(now()));
    await this.tell();
    return true;
  }

  // Puts a change in, whole or not at all. Returns what was wrong with it, if anything.
  private write(patch: Patch): string {
    try {
      this.ctx.storage.transactionSync(() => {
        for (const [key, value] of Object.entries(patch)) {
          if (!known(key)) throw new Error('unknown');
          if (value === null) { this.sql.exec('DELETE FROM state WHERE key = ?', key); continue; }
          const text = JSON.stringify(value);
          if (text.length > mostValue) throw new Error('big');
          this.sql.exec('INSERT INTO state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, text);
        }
        const { n, size } = this.sql.exec<{ n: number; size: number }>('SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(value)), 0) AS size FROM state').one();
        if (n > mostValues || size > mostBytes) throw new Error('full');
      });
      return '';
    } catch (error) { return ['unknown', 'big', 'full'].includes((error as Error).message) ? (error as Error).message : 'failed'; }
  }
  private state(): Flat { return Object.fromEntries(this.sql.exec<{ key: string; value: string }>('SELECT key, value FROM state ORDER BY n').toArray().map(({ key, value }) => [key, JSON.parse(value)])); }

  async fetch(request: Request): Promise<Response> {
    const query = new URL(request.url).searchParams;
    const person = query.get('person') ?? '';
    if (!this.made() || this.get('gone')) return new Response('Gone', { status: 404 });
    const mine = this.isOwner(person);
    const links = this.links();
    const key = query.get('key') ?? '';
    const byLink = (Object.keys(rank) as Can[]).find((one) => key.length === 16 && links[one] === key);
    const known_ = person ? (this.sql.exec<{ can: Can }>('SELECT can FROM members WHERE person = ?', person).toArray()[0]?.can) : undefined;
    const can = mine ? 'change' : [byLink, known_].filter((one): one is Can => Boolean(one)).sort((a, b) => rank[b] - rank[a])[0];
    if (!can) return new Response('Not allowed', { status: 403 });
    if (this.ctx.getWebSockets().length >= mostPeople) return new Response('Full', { status: 429 });
    if (person && !mine && known_ !== can) { this.sql.exec('INSERT OR REPLACE INTO members VALUES (?, ?)', person, can); this.ctx.waitUntil(this.tell(person)); }
    const [theirs, ours] = Object.values(new WebSocketPair());
    const seat: Seat = { seat: secret(8), name: words(query.get('name'), 40), can, person };
    this.ctx.acceptWebSocket(ours);
    ours.serializeAttachment(seat);
    ours.send(JSON.stringify({ hello: { seat: seat.seat, can, mine, n: Number(this.get('n')), state: this.state(), links: mine ? links : byLink ? { [can]: key } : {} } }));
    this.people();
    return new Response(null, { status: 101, webSocket: theirs });
  }

  private others(but: WebSocket | null, data: unknown) { const text = JSON.stringify(data); for (const one of this.ctx.getWebSockets()) if (one !== but) try { one.send(text); } catch { /* it is closing */ } }
  private people(leaving?: WebSocket) { this.others(leaving ?? null, { people: this.ctx.getWebSockets().filter((one) => one !== leaving && one.readyState === 1).map((one) => { const { seat, name, can } = one.deserializeAttachment() as Seat; return { seat, name, can }; }) }); }

  async webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer) {
    const me = socket.deserializeAttachment() as Seat;
    const pace = this.pace.get(socket) ?? { left: 80, at: Date.now() };
    pace.left = Math.min(80, pace.left + (Date.now() - pace.at) * 0.03) - 1;
    pace.at = Date.now();
    this.pace.set(socket, pace);
    if (pace.left < 0) { socket.close(4029, 'Too fast'); return; }
    let said: Said;
    try { if (typeof raw !== 'string' || raw.length > mostBytes) throw new Error(); said = JSON.parse(raw) as Said; } catch { socket.close(4000, 'Not understood'); return; }
    if (!said || typeof said !== 'object') return;
    if (this.get('gone')) { socket.close(4004, 'Gone'); return; }

    if (said.patch && typeof said.patch === 'object' && !Array.isArray(said.patch)) {
      const allowed = me.can === 'change' || (me.can === 'note' && Object.keys(said.patch).every(aboutComments));
      const wrong = allowed ? this.write(said.patch) : 'not allowed';
      // The store could not take it, for example past a day's free allowance. The line closes and the change stays on their device to go up later.
      if (wrong === 'failed') { socket.close(4029, 'Later'); return; }
      if (wrong) { socket.send(JSON.stringify({ no: wrong, state: this.state(), n: Number(this.get('n')) })); return; }
      // Numbered, so a screen that misses one knows it.
      const n = Number(this.get('n')) + 1;
      this.set('n', String(n));
      socket.send(JSON.stringify({ ok: 1, n }));
      this.others(socket, { patch: said.patch, n });
      if (!this.listing) { this.listing = true; this.set('at', String(now())); if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + 60000); }
    }
    if (said.at !== undefined && JSON.stringify(said.at).length < 2000) this.others(socket, { at: said.at, seat: me.seat });
    if (typeof said.name === 'string') { socket.serializeAttachment({ ...me, name: words(said.name, 40) }); this.people(); }
    if (me.can === 'change' && typeof said.card === 'string') { const [title, link] = [words(said.card.split('\n')[0], 60), said.card.split('\n')[1] ?? '']; this.set('title', title); this.set('card', link.length < 24000 ? link : ''); this.set('told', ''); }
    if (me.can === 'change' && said.keep && typeof said.keep.link === 'string' && said.keep.link.length < mostValue) {
      this.sql.exec('INSERT INTO versions (at, name, link) VALUES (?, ?, ?)', now(), words(said.keep.name, 80) || 'Saved', said.keep.link);
      this.sql.exec('DELETE FROM versions WHERE n <= (SELECT MAX(n) FROM versions) - ?', mostVersions);
    }
    if (said.versions) socket.send(JSON.stringify({ versions: this.sql.exec('SELECT at, name, link FROM versions ORDER BY n').toArray() }));
  }
  async webSocketClose(socket: WebSocket) {
    this.pace.delete(socket);
    this.people(socket);
    if (!this.ctx.getWebSockets().some((one) => one !== socket && one.readyState === 1) && this.made() && !this.get('gone')) await this.tell();
  }
  async webSocketError(socket: WebSocket) { await this.webSocketClose(socket); }

  // Everyone whose list has this drawing hears its name, picture and time.
  private async tell(only?: string) {
    const [title, link, at, owner] = [this.get('title'), this.get('card') || null, Number(this.get('at')), this.get('owner')];
    if (!only && this.get('told') === `${title}${at}`) return;
    const all: { person: string; can: Can }[] = [{ person: owner, can: 'change' }, ...this.sql.exec<{ person: string; can: Can }>('SELECT person, can FROM members').toArray()];
    await Promise.all(all.filter((one) => !only || one.person === only).map((one) => this.env.PERSON.get(this.env.PERSON.idFromString(one.person)).list({ room: this.ctx.id.toString(), title, at, can: one.can, mine: one.person === owner, link }).catch(() => {})));
    if (!only) this.set('told', `${title}${at}`);
  }
  async alarm() { this.listing = false; if (!this.made()) return; if (this.get('gone')) await this.erase(); else await this.tell(); }

  // Old links stop working and everyone who came by one is out.
  async relink(person: string) {
    if (!this.isOwner(person)) return null;
    this.newLinks();
    await this.empty('Links changed', person);
    return this.links();
  }
  private async empty(why: string, but = '') {
    for (const one of this.ctx.getWebSockets()) if (!but || (one.deserializeAttachment() as Seat).person !== but) one.close(4003, why);
    const id = this.ctx.id.toString();
    const members = this.sql.exec<{ person: string }>('SELECT person FROM members').toArray();
    this.sql.exec('DELETE FROM members');
    await Promise.all(members.map((one) => this.env.PERSON.get(this.env.PERSON.idFromString(one.person)).unlist(id).catch(() => {})));
  }
  async remove(person: string) {
    if (!this.isOwner(person)) { await this.leave(person); return; }
    this.set('gone', String(now()));
    for (const one of this.ctx.getWebSockets()) one.close(4004, 'Gone');
    await this.ctx.storage.setAlarm(Date.now() + keepsFor * 1000);
    await this.env.PERSON.get(this.env.PERSON.idFromString(person)).unlist(this.ctx.id.toString());
  }
  async back(person: string) {
    if (!this.isOwner(person)) return false;
    this.sql.exec("DELETE FROM facts WHERE key IN ('gone', 'told')");
    await this.ctx.storage.deleteAlarm();
    await this.tell();
    return true;
  }
  async leave(person: string) {
    if (!this.made()) return;
    this.sql.exec('DELETE FROM members WHERE person = ?', person);
    for (const one of this.ctx.getWebSockets()) if ((one.deserializeAttachment() as Seat).person === person) one.close(4003, 'Left');
    await this.env.PERSON.get(this.env.PERSON.idFromString(person)).unlist(this.ctx.id.toString());
  }
  async erase() {
    if (this.made()) await this.empty('Gone');
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }
}
