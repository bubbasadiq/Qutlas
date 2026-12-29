// The part record: every sheet that came in, every job, and every part with the sheet it came from and what it measured.
// Nothing here is public. What a customer or a workshop may see is made afresh below, field by field.
import { adviceError, type CheckKey, gotIn, isStuffHere, learnedFrom, numIn, outBy, planIn, pressTo, sheetNumber, wordsIn, type Got, type Job, type Learned, type Part, type Plan, type Sheet } from '../../app/lib/record.ts';
import type { Stuff } from '../../app/lib/draw/stuff.ts';
import { Problem } from './env.ts';

type Value = string | number | null;
type Row = Record<string, Value>;
export type Keep = { all: (query: string, ...values: Value[]) => Row[]; atomic: <T>(work: () => T) => T };
const letters = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // none that are mistaken for another
const secret = (most: number) => Array.from(crypto.getRandomValues(new Uint8Array(most)), (byte) => letters[byte % 32]).join('');
const same = (a: string, b: string) => a.trim().toLowerCase().replace(/\s+/g, ' ') === b.trim().toLowerCase().replace(/\s+/g, ' ');
const mostParts = 200;

export type JobIn = { ref: string; name: string; email: string; title: string; design: string; plans: unknown[]; by: string };
export type SheetIn = { material: unknown; t: unknown; size: unknown; supplier: unknown; mark: unknown; got: unknown; n: unknown; by: unknown };
export type ForWorkshop = { title: string; ref: string; design: string; parts: (Pick<Part, 'code' | 'name' | 'material' | 'size' | 'n' | 't' | 'steps' | 'checks' | 'state' | 'sheets' | 'set' | 'got' | 'note'> & { press: { set: number; from: number } | null })[]; sheets: Pick<Sheet, 'id' | 'material' | 't' | 'size' | 'state'>[] };
export type ForCustomer = { title: string; design: string; parts: { code: string; name: string; material: Stuff; size: string; n: number; state: 'waiting' | 'made' | 'passed'; made: number; checked: CheckKey[] }[] };
export type Desk = { jobs: (Job & { parts: Part[] })[]; sheets: Sheet[]; learned: Learned; totals: Totals; log: { at: number; who: string; what: string; id: string }[] };
export type Totals = { jobs: number; whole: number; parts: number; measured: number; again: number; first: number | null; latest: number | null; bends: number };

export class Parts {
  private store: Keep;
  private clock: () => number;
  constructor(store: Keep, clock = () => Date.now()) {
    this.store = store;
    this.clock = clock;
    for (const table of [
      'sheets (id TEXT PRIMARY KEY, at INTEGER, material TEXT, t REAL, size TEXT, supplier TEXT, mark TEXT, got REAL, state TEXT, by TEXT, passer TEXT, batch INTEGER)',
      'jobs (ref TEXT PRIMARY KEY, at INTEGER, name TEXT, email TEXT, title TEXT, design TEXT, key TEXT, view TEXT, state TEXT, by TEXT)',
      'parts (code TEXT PRIMARY KEY, job TEXT, i INTEGER, plan TEXT, state TEXT, sheets TEXT, pressed REAL, got TEXT, maker TEXT, made INTEGER, passer TEXT, passed INTEGER, note TEXT, tries INTEGER)',
      'tried (at INTEGER, code TEXT, sheets TEXT, pressed REAL, got TEXT, maker TEXT, why TEXT)', // what was made again, kept beside what replaced it
      'log (at INTEGER, who TEXT, what TEXT, id TEXT)',
    ]) store.all(`CREATE TABLE IF NOT EXISTS ${table}`);
    store.all('CREATE INDEX IF NOT EXISTS by_job ON parts (job, i)');
    store.all('CREATE INDEX IF NOT EXISTS by_when ON log (at)');
    store.all('CREATE UNIQUE INDEX IF NOT EXISTS by_key ON jobs (key)');
    store.all('CREATE UNIQUE INDEX IF NOT EXISTS by_view ON jobs (view)');
  }
  private log(who: string, what: string, id: string) {
    // Someone looking again within the hour is one visit.
    if (this.store.all('SELECT 1 FROM log WHERE who = ? AND what = ? AND id = ? AND at > ? LIMIT 1', who, what, id, this.clock() - (/^Opened/.test(what) ? 3600000 : 0)).length) return;
    this.store.all('INSERT INTO log VALUES (?, ?, ?, ?)', this.clock(), who, what, id);
    this.store.all('DELETE FROM log WHERE at < ?', this.clock() - 730 * 86400000);
  }
  private sheet = (row: Row) => { const { batch: _batch, ...rest } = row; return rest as unknown as Sheet; };
  private part = (row: Row): Part => ({ ...(JSON.parse(String(row.plan)) as Plan), code: String(row.code), job: String(row.job), state: row.state as Part['state'], sheets: JSON.parse(String(row.sheets)) as string[], set: row.pressed as number | null, got: JSON.parse(String(row.got)) as Got, maker: String(row.maker), made: Number(row.made), passer: String(row.passer), passed: Number(row.passed), note: String(row.note), tries: Number(row.tries) });
  private partsOf(ref: string) { return this.store.all('SELECT * FROM parts WHERE job = ? ORDER BY i', ref).map(this.part); }
  // Everything ever measured, oldest first. What had to be made again taught us just as much.
  private measured(): Part[] {
    const now = this.store.all("SELECT * FROM parts WHERE state IN ('made', 'passed') AND got != '{}' ORDER BY made DESC LIMIT 4000").map(this.part);
    const tried = this.store.all('SELECT tried.at AS at, tried.pressed AS pressed_, tried.got AS got_, parts.* FROM tried JOIN parts ON parts.code = tried.code ORDER BY tried.at DESC LIMIT 1000').map((row) => ({ ...this.part(row), made: Number(row.at), set: row.pressed_ as number | null, got: JSON.parse(String(row.got_)) as Got }));
    return [...now, ...tried].sort((a, b) => a.made - b.made);
  }
  private job(where: 'ref' | 'key' | 'view', value: string) { return (this.store.all(`SELECT * FROM jobs WHERE ${where} = ?`, value)[0] ?? null) as unknown as Job | null; }
  private need<T>(found: T | null | undefined, words: string): T { if (!found) throw new Problem(404, words); return found; }

  // ---- what came in
  private receive(raw: SheetIn, by: string): string[] {
    const { material, t, got, n } = raw;
    if (!isStuffHere(material) || !numIn(t, 0.1, 200) || !numIn(n, 1, 200)) throw new Problem(400, 'Say what it is, how thick, and how many.');
    if (!numIn(got, 0.1, 210)) throw new Problem(400, 'Measure how thick it really is.');
    return this.store.atomic(() => {
      const batch = Number(this.store.all('SELECT MAX(batch) AS most FROM sheets WHERE material = ?', material)[0]?.most ?? 0) + 1;
      return Array.from({ length: Math.round(n) }, (_, i) => {
        const id = sheetNumber(material, batch, i + 1);
        this.store.all("INSERT INTO sheets VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'waiting', ?, '', ?)", id, this.clock(), material, t, wordsIn(raw.size, 60), wordsIn(raw.supplier, 80), wordsIn(raw.mark, 60), got, by, batch);
        return id;
      });
    });
  }
  addSheets(raw: SheetIn) { const by = this.who(raw.by); const ids = this.receive(raw, by); this.log(by, 'Received', ids.length > 1 ? `${ids[0]} to ${ids[ids.length - 1].slice(-3)}` : ids[0]); return ids; }
  // Whoever measured it cannot also be the one who lets it through.
  judgeSheet(id: string, state: string, by: unknown) {
    const who = this.who(by);
    const row = this.need(this.store.all('SELECT * FROM sheets WHERE id = ?', id)[0], 'No such sheet.');
    if (!['passed', 'failed', 'gone'].includes(state)) throw new Problem(400, 'Not understood.');
    if (state === 'passed' && same(String(row.by), who)) throw new Problem(409, `${who} measured it, so someone else has to pass it.`);
    this.store.all('UPDATE sheets SET state = ?, passer = ? WHERE id = ?', state, state === 'gone' ? row.passer : who, id);
    this.log(who, { passed: 'Passed', failed: 'Turned away', gone: 'Used up' }[state]!, id);
  }
  private who(value: unknown) { const name = wordsIn(value, 40); if (!name) throw new Problem(400, 'Say who you are first.'); return name; }

  // ---- a job
  addJob(raw: JobIn): Job {
    const by = this.who(raw.by);
    const old = this.job('ref', raw.ref);
    if (old) throw new Problem(409, 'That order already has its parts.');
    const plans = raw.plans.slice(0, mostParts + 1).map(planIn);
    if (!plans.length || plans.some((one) => !one)) throw new Problem(400, 'Those parts could not be read.');
    if (plans.length > mostParts) throw new Problem(400, `A job can have ${mostParts} different parts. Split it.`);
    const job: Job = { ref: raw.ref, at: this.clock(), name: wordsIn(raw.name, 120), email: wordsIn(raw.email, 200), title: wordsIn(raw.title, 120), design: /^[\w%&=.,;:~+*!'()/-]{0,60000}$/.test(raw.design) ? raw.design : '', key: secret(32), view: secret(12), state: 'open', by };
    this.store.atomic(() => {
      this.store.all('INSERT INTO jobs VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', job.ref, job.at, job.name, job.email, job.title, job.design, job.key, job.view, job.state, job.by);
      plans.forEach((plan, i) => { let code = secret(8); while (this.store.all('SELECT 1 FROM parts WHERE code = ?', code).length) code = secret(8); this.store.all("INSERT INTO parts VALUES (?, ?, ?, ?, 'todo', '[]', NULL, '{}', '', 0, '', 0, '', 0)", code, job.ref, i, JSON.stringify(plan)); });
    });
    this.log(by, 'Started', job.ref);
    return job;
  }
  newKey(ref: string, by: unknown) { const who = this.who(by); this.need(this.job('ref', ref), 'No such job.'); const key = secret(32); this.store.all('UPDATE jobs SET key = ? WHERE ref = ?', key, ref); this.log(who, 'Changed the workshop link', ref); return key; }
  // Closed once every part has passed. The workshop's link stops then, and the customer can be told.
  close(ref: string, by: unknown): Job {
    const who = this.who(by);
    const job = this.need(this.job('ref', ref), 'No such job.');
    if (job.state === 'closed') return job;
    if (this.partsOf(ref).some((part) => part.state !== 'passed')) throw new Problem(409, 'Some parts have not passed yet.');
    this.store.all("UPDATE jobs SET state = 'closed' WHERE ref = ?", ref);
    this.log(who, 'Finished', ref);
    return { ...job, state: 'closed' };
  }
  judgePart(code: string, passed: boolean, by: unknown, note: unknown) {
    const who = this.who(by);
    const part = this.part(this.need(this.store.all('SELECT * FROM parts WHERE code = ?', code)[0], 'No such part.'));
    if (part.state !== 'made') throw new Problem(409, part.state === 'passed' ? 'It has already passed.' : 'It has not been made yet.');
    if (!passed) {
      this.store.atomic(() => {
        this.store.all('INSERT INTO tried VALUES (?, ?, ?, ?, ?, ?, ?)', this.clock(), code, JSON.stringify(part.sheets), part.set, JSON.stringify(part.got), part.maker, wordsIn(note, 200));
        this.store.all("UPDATE parts SET state = 'again', note = ?, tries = tries + 1 WHERE code = ?", wordsIn(note, 200), code);
      });
      this.log(who, 'Sent back', code);
      return;
    }
    if (same(part.maker, who)) throw new Problem(409, `${who} measured it, so someone else has to pass it.`);
    const held = part.sheets.filter((id) => !['passed', 'gone'].includes(String(this.store.all('SELECT state FROM sheets WHERE id = ?', id)[0]?.state)));
    if (held.length) throw new Problem(409, `Pass ${held.join(' and ')} first.`);
    this.store.all("UPDATE parts SET state = 'passed', passer = ?, passed = ? WHERE code = ?", who, this.clock(), code);
    this.log(who, 'Passed', code);
  }

  // ---- the workshop, by its link
  forWorkshop(key: string): ForWorkshop {
    const job = this.need(this.job('key', key), 'This link does not work any more. Ask us for a new one.');
    if (job.state === 'closed') throw new Problem(410, 'This job is finished. Thank you.');
    this.log('Workshop', 'Opened the job', job.ref);
    const learned = learnedFrom(this.measured());
    const parts = this.partsOf(job.ref);
    const materials = new Set(parts.map((part) => part.material));
    return {
      title: job.title, ref: job.ref, design: job.design,
      parts: parts.map(({ code, name, material, size, n, t, steps, checks, state, sheets, set, got, note }) => { const angle = checks.find((one) => one.key === 'angle')?.want; return { code, name, material, size, n, t, steps, checks, state, sheets, set, got, note, press: angle ? pressTo(material, t, angle, learned) : null }; }),
      sheets: this.store.all("SELECT * FROM sheets WHERE state IN ('waiting', 'passed') ORDER BY state, at DESC LIMIT 300").map(this.sheet).filter((one) => materials.has(one.material)).map(({ id, material, t, size, state }) => ({ id, material, t, size, state })),
    };
  }
  workshopSheets(key: string, raw: SheetIn) { this.forWorkshop(key); return this.addSheets(raw); }
  make(key: string, code: string, raw: { by?: unknown; sheets?: unknown; set?: unknown; got?: unknown; note?: unknown }) {
    const job = this.need(this.job('key', key), 'This link does not work any more. Ask us for a new one.');
    if (job.state === 'closed') throw new Problem(410, 'This job is finished. Thank you.');
    const row = this.store.all('SELECT * FROM parts WHERE code = ? AND job = ?', code, job.ref)[0];
    const part = this.part(this.need(row, 'No such part.'));
    if (part.state === 'passed') throw new Problem(409, 'It has already passed.');
    const maker = this.who(raw.by);
    const sheets = Array.isArray(raw.sheets) ? [...new Set(raw.sheets.map((id) => wordsIn(id, 30)))].slice(0, 40) : [];
    if (!sheets.length) throw new Problem(400, 'Choose the sheet it came from.');
    for (const id of sheets) { const sheet = this.store.all('SELECT material, state FROM sheets WHERE id = ?', id)[0]; if (!sheet || sheet.material !== part.material || sheet.state === 'failed') throw new Problem(400, `${id} cannot be used for this part.`); }
    const got = gotIn(raw.got, part.checks);
    if (!got) throw new Problem(400, 'Fill in every measurement.');
    const bent = part.checks.some((one) => one.key === 'angle');
    if (bent && raw.set !== undefined && raw.set !== null && !numIn(raw.set, 0, 200)) throw new Problem(400, 'Check what the press was set to.');
    this.store.all("UPDATE parts SET state = 'made', sheets = ?, pressed = ?, got = ?, maker = ?, made = ?, note = ? WHERE code = ?", JSON.stringify(sheets), bent && typeof raw.set === 'number' ? raw.set : null, JSON.stringify(got), maker, this.clock(), wordsIn(raw.note, 200), code);
    this.log(maker, 'Made', code);
    return { out: part.checks.filter((one) => outBy(one, got)).map((one) => one.key) };
  }

  // ---- the customer, by their own code
  forCustomer(code: string): ForCustomer {
    const row = this.store.all('SELECT * FROM parts WHERE code = ?', code)[0];
    const job = row ? this.job('ref', String(row.job)) : this.job('view', code);
    if (!job) throw new Problem(404, 'We do not know that code. Check it and try again.');
    this.log('Customer', row ? 'Opened a part' : 'Opened the order', row ? code : job.ref);
    const parts = row ? [this.part(row)] : this.partsOf(job.ref);
    // One part's code is on the part for anyone to read, so it says nothing about the rest of the order.
    return { title: row ? parts[0].name : job.title, design: row ? '' : job.design, parts: parts.map(({ code: own, name, material, size, n, state, made, checks }) => ({ code: own, name, material, size, n, state: state === 'passed' ? 'passed' : state === 'made' ? 'made' : 'waiting', made: state === 'passed' ? made : 0, checked: state === 'passed' ? checks.map((one) => one.key) : [] })) };
  }

  // ---- us
  desk(who: string): Desk {
    this.log(wordsIn(who, 40) || 'Us', 'Opened the record', '');
    const measured = this.measured();
    const jobs = this.store.all("SELECT * FROM jobs ORDER BY state = 'closed', at DESC LIMIT 100") as unknown as Job[];
    return { jobs: jobs.map((job) => ({ ...job, parts: this.partsOf(job.ref) })), sheets: this.store.all("SELECT * FROM sheets ORDER BY at DESC, id LIMIT 400").map(this.sheet), learned: learnedFrom(measured), totals: this.totals(measured), log: this.store.all('SELECT * FROM log ORDER BY at DESC LIMIT 60') as unknown as Desk['log'] };
  }
  private totals(measured: Part[]): Totals {
    const count = (query: string) => Number(this.store.all(query)[0].n);
    const errors = adviceError(measured);
    const few = Math.min(10, Math.floor(errors.length / 2));
    const mean = (list: number[]) => (list.length ? Math.round((list.reduce((sum, n) => sum + n, 0) / list.length) * 100) / 100 : null);
    return { jobs: count('SELECT COUNT(*) AS n FROM jobs'), whole: count("SELECT COUNT(*) AS n FROM jobs WHERE state = 'closed'"), parts: count('SELECT COUNT(*) AS n FROM parts'), measured: count("SELECT COUNT(*) AS n FROM parts WHERE state IN ('made', 'passed')"), again: count('SELECT COUNT(*) AS n FROM tried'), first: few >= 3 ? mean(errors.slice(0, few)) : null, latest: few >= 3 ? mean(errors.slice(-few)) : null, bends: errors.length };
  }
  everything(who: string): (string | number)[][] {
    this.log(wordsIn(who, 40) || 'Us', 'Downloaded everything', '');
    const rows = this.store.all('SELECT * FROM parts ORDER BY made, job, i').map(this.part);
    const day = (at: number) => (at ? new Date(at).toISOString() : '');
    return [['Job', 'Part', 'Name', 'Material', 'Thickness', 'How many', 'State', 'Sheets', 'Press set to', 'Asked for', 'Measured', 'Made by', 'Made', 'Passed by', 'Passed', 'Made again'], ...rows.map((one) => [one.job, one.code, one.name, one.material, one.t ?? '', one.n, one.state, one.sheets.join(' '), one.set ?? '', one.checks.map(({ key, want }) => `${key} ${want}`).join(', '), Object.entries(one.got).map(([key, n]) => `${key} ${n}`).join(', '), one.maker, day(one.made), one.passer, day(one.passed), one.tries])];
  }
}
