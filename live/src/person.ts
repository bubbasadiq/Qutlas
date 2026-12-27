// One person: how they sign in, and the list of drawings that are theirs or shared with them.
import { DurableObject } from 'cloudflare:workers';
import { hash, now, secret, words, type Env, type Listed } from './shared.ts';

const day = 86400;
const stays = 90 * day;
type Who = { id: string; email: string; name: string };

export class Person extends DurableObject<Env> {
  sql = this.ctx.storage.sql;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS facts (key TEXT PRIMARY KEY, value TEXT);
      CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, until INTEGER);
      CREATE TABLE IF NOT EXISTS codes (at INTEGER, hash TEXT, tries INTEGER);
      CREATE TABLE IF NOT EXISTS drawings (room TEXT PRIMARY KEY, title TEXT, at INTEGER, can TEXT, mine INTEGER, link TEXT);`);
  }
  private get(key: string) { return this.sql.exec<{ value: string }>('SELECT value FROM facts WHERE key = ?', key).toArray()[0]?.value ?? ''; }
  private set(key: string, value: string) { this.sql.exec('INSERT OR REPLACE INTO facts VALUES (?, ?)', key, value); }
  private who(): Who { return { id: this.ctx.id.toString(), email: this.get('email'), name: this.get('name') }; }

  // A code to send, or null when too many were asked for.
  async code(): Promise<string | null> {
    this.sql.exec('DELETE FROM codes WHERE at < ?', now() - 3600);
    const asked = this.sql.exec<{ at: number }>('SELECT at FROM codes ORDER BY at DESC').toArray();
    if (asked.length >= 6 || (asked[0] && now() - asked[0].at < 30)) return null;
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    this.sql.exec('INSERT INTO codes VALUES (?, ?, 0)', now(), await hash(`${this.ctx.id}${code}`));
    return code;
  }
  async uncode() { this.sql.exec('DELETE FROM codes WHERE at = (SELECT MAX(at) FROM codes)'); } // it could not be sent

  async signIn(email: string, code: string, name: string): Promise<{ who: Who; session: string } | null> {
    const print = await hash(`${this.ctx.id}${code}`);
    const last = this.sql.exec<{ at: number; hash: string; tries: number }>('SELECT * FROM codes ORDER BY at DESC LIMIT 1').toArray()[0];
    if (!last || !last.hash || now() - last.at > 600 || last.tries >= 5) return null;
    if (last.hash !== print) { this.sql.exec('UPDATE codes SET tries = tries + 1 WHERE at = ?', last.at); return null; }
    this.sql.exec("UPDATE codes SET hash = ''"); // works once
    this.set('email', email);
    if (name) this.set('name', name);
    const session = secret(40);
    this.sql.exec('DELETE FROM sessions WHERE until < ?', now());
    this.sql.exec('INSERT INTO sessions VALUES (?, ?)', await hash(session), now() + stays);
    return { who: this.who(), session };
  }
  private async live(session: string) { return this.sql.exec('SELECT 1 FROM sessions WHERE hash = ? AND until > ?', await hash(session), now()).toArray().length > 0; }
  async check(session: string): Promise<Who | null> { return (await this.live(session)) ? this.who() : null; }
  async me(session: string): Promise<(Who & { drawings: Listed[] }) | null> {
    if (!(await this.live(session))) return null;
    // Only the newest carry their picture, so a long list still opens quickly.
    const rows = this.sql.exec<Omit<Listed, 'mine'> & { mine: number }>('SELECT * FROM drawings ORDER BY at DESC LIMIT 500').toArray();
    let room = 1500000;
    return { ...this.who(), drawings: rows.map((row) => { room -= row.link?.length ?? 0; return { ...row, link: room > 0 ? row.link : null, mine: Boolean(row.mine) }; }) };
  }
  async rename(name: string) { this.set('name', words(name, 40)); }
  async signOut(session: string) { this.sql.exec('DELETE FROM sessions WHERE hash = ?', await hash(session)); }

  async count() { return this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM drawings WHERE mine = 1').one().n; }
  async list(one: Listed) {
    if (!this.get('email')) return; // the account is gone
    this.sql.exec('INSERT INTO drawings VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(room) DO UPDATE SET title = excluded.title, at = excluded.at, can = excluded.can, mine = excluded.mine, link = excluded.link', one.room, one.title, one.at, one.can, one.mine ? 1 : 0, one.link);
  }
  async unlist(room: string) { this.sql.exec('DELETE FROM drawings WHERE room = ?', room); }

  // Everything about them, and every drawing that is theirs.
  async erase() {
    for (const { room, mine } of this.sql.exec<{ room: string; mine: number }>('SELECT room, mine FROM drawings').toArray()) {
      const stub = this.env.ROOM.get(this.env.ROOM.idFromString(room));
      if (mine) await stub.erase(); else await stub.leave(this.ctx.id.toString());
    }
    this.sql.exec('DELETE FROM facts; DELETE FROM sessions; DELETE FROM drawings; DELETE FROM codes;');
  }
}
