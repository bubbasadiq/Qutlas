// The part record: which sheet each part came from, how it was made and how it measured. Shared by the site and the order server,
// so what a workshop is asked for and what is kept are always the same thing.
import type { Stuff } from './draw/stuff.ts';

export type CheckKey = 'width' | 'height' | 'deep' | 'length' | 'across' | 'hole' | 'angle' | 'curve' | 'hard';
export type Check = { key: CheckKey; want: number; give: number; say?: number; of?: string }; // give: how far out it may be. say: what we worked out it would do, to learn from. of: which steel, when it is not the plain one
export type Plan = { name: string; material: Stuff; size: string; n: number; t?: number; steps: string[]; checks: Check[] };
// Sheet is often sold thicker than it is. More than a tenth out is worth saying.
export const thinBy = ({ t, got }: { t: number; got: number }) => (got < t * 0.9 ? Math.round((t - got) * 10) / 10 : 0);
export type Got = Partial<Record<CheckKey, number>>;
export const checkWords: Record<CheckKey, string> = { width: 'Width', height: 'Height', deep: 'Front to back', length: 'Length', across: 'Across', hole: 'Hole', angle: 'Bend', curve: 'Tightest it bends, inside', hard: 'Hardness' };
// What is measured on a part. One that is folded is measured flat first, since that is all the cutter can answer for.
export const checkName = (key: CheckKey, checks: Check[]) => (['width', 'height'].includes(key) && checks.some((one) => one.key === 'angle') ? `Flat ${checkWords[key].toLowerCase()}` : checkWords[key]);
export const unitOf = (key: CheckKey) => (key === 'angle' ? '°' : key === 'hard' ? ' HB' : 'mm');
export const outBy = ({ key, want, give }: Check, got: Got) => { const n = got[key]; return n === undefined ? null : key === 'curve' ? (n <= want + give ? 0 : Math.round((n - want) * 10) / 10) : Math.abs(n - want) <= give + 1e-9 ? 0 : Math.round((n - want) * 10) / 10; };

export type SheetState = 'waiting' | 'passed' | 'failed' | 'gone';
export type Sheet = { id: string; at: number; material: Stuff; t: number; size: string; supplier: string; mark: string; got: number; state: SheetState; by: string; passer: string };
export type PartState = 'todo' | 'made' | 'passed' | 'again';
export type Part = Plan & { code: string; job: string; state: PartState; sheets: string[]; set: number | null; got: Got; maker: string; made: number; passer: string; passed: number; note: string; tries: number };
export type Job = { ref: string; at: number; name: string; email: string; title: string; design: string; key: string; view: string; state: 'open' | 'closed'; by: string };
export type Learned = { bends: Record<string, { n: number; sum: number }>; sizes: Record<string, { n: number; sum: number }>; curves: Record<string, { n: number; sum: number }>; hards: Record<string, { n: number; sum: number }> }; // sum: of how far each came back at 90 degrees, or out in mm. curves and hards: of what each board or steel reached, against what we said

// The number on every sheet: family, material, maker or recipe, delivery, and which one of it. PLY-01.1-B014-S03
export const families: Record<Stuff, string> = {
  steel: 'STL-01', chequer: 'STL-02', stainless: 'STS-01', aluminium: 'ALU-01', copper: 'CPR-01', brass: 'CPR-02', plywood: 'PLY-01', mdf: 'PLY-02', wood: 'PLY-03',
  hardwood: 'WOD-01', mahogany: 'WOD-02', iroko: 'WOD-03', teak: 'WOD-04', oak: 'WOD-05', walnut: 'WOD-06', ebony: 'WOD-07', pine: 'WOD-08', bamboo: 'BAM-01', printed: 'PRN-01', acrylic: 'CLR-01', glass: 'CLR-02', granite: 'STN-01', marble: 'STN-02', quartz: 'STN-03',
};
export const sheetNumber = (material: Stuff, batch: number, n: number) => `${families[material]}.1-B${String(batch).padStart(3, '0')}-S${String(n).padStart(2, '0')}`;

// Metal springs back a little when it is let go, so it is bent past where it should end. These are workshop rules of thumb, and count as three bends until there are real ones.
const guess: Partial<Record<Stuff, number>> = { steel: 1.5, chequer: 1.5, stainless: 3, aluminium: 2, brass: 1.5, copper: 1 };
const guessed = 3;
export const bendKey = (material: Stuff, t = 0) => `${material}|${t}`;
export function pressTo(material: Stuff, t: number | undefined, angle: number, learned?: Learned): { set: number; from: number } | null {
  const start = guess[material];
  if (start === undefined) return null;
  const { n = 0, sum = 0 } = learned?.bends[bendKey(material, t)] ?? {};
  return { set: Math.round((angle + ((start * guessed + sum) / (guessed + n)) * (angle / 90)) * 2) / 2, from: n };
}
// What one bend taught: how far it came back, as if it had been a right angle. Nothing, if it was plainly misread.
export const backBy = (set: number | null, got: Got, checks: Check[]): number | null => {
  const want = checks.find((one) => one.key === 'angle')?.want;
  if (set === null || got.angle === undefined || !want) return null;
  const back = ((set - got.angle) * 90) / want;
  return back > -5 && back < 20 ? back : null;
};
type Made = Pick<Part, 'material' | 't' | 'checks' | 'set' | 'got'>;
export function learnedFrom(parts: Made[]): Learned {
  const out: Learned = { bends: {}, sizes: {}, curves: {}, hards: {} };
  const put = (where: Learned['bends'], key: string, by: number) => { const one = (where[key] ??= { n: 0, sum: 0 }); one.n += 1; one.sum += by; };
  for (const part of parts) {
    const back = backBy(part.set, part.got, part.checks);
    if (back !== null) put(out.bends, bendKey(part.material, part.t), back);
    for (const { key, want, say, of } of part.checks) { const got = part.got[key]; if (key === 'hard') { if (got && say && of) put(out.hards, of, got / say); } else if (key === 'curve') { if (got && say) put(out.curves, bendKey(part.material, part.t), got / say); } else if (key !== 'angle' && got !== undefined && Math.abs(got - want) < 20) put(out.sizes, `${part.material}|${key === 'hole' ? 'hole' : 'cut'}`, got - want); }
  }
  return out;
}
// How far out our advice would have been for each bend, using only what was known before it. This is what shows the record is worth keeping.
export function adviceError(parts: Made[]): number[] {
  const before: Made[] = [];
  const out: number[] = [];
  for (const part of parts) {
    const want = part.checks.find((one) => one.key === 'angle')?.want;
    const told = want ? pressTo(part.material, part.t, want, learnedFrom(before)) : null;
    if (want && told && backBy(part.set, part.got, part.checks) !== null) out.push(Math.abs(told.set - (part.set! - part.got.angle!) - want));
    before.push(part);
  }
  return out;
}

// Everything that comes in from a browser is looked over before it is kept.
const words = (value: unknown, most: number) => (typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, most) : '');
const num = (value: unknown, least: number, most: number): value is number => typeof value === 'number' && Number.isFinite(value) && value >= least && value <= most;
const isKey = (value: unknown): value is CheckKey => typeof value === 'string' && Object.keys(checkWords).includes(value);
export const isStuffHere = (value: unknown): value is Stuff => typeof value === 'string' && Object.keys(families).includes(value);
export function planIn(raw: unknown): Plan | null {
  const one = raw as Partial<Plan> | null;
  if (!one || typeof one !== 'object' || !isStuffHere(one.material) || !num(one.n, 1, 100000) || !words(one.name, 80) || (one.t !== undefined && !num(one.t, 0.1, 3000))) return null;
  const checks = Array.isArray(one.checks) ? one.checks.slice(0, 7) : [];
  if (!checks.every((each) => isKey(each?.key) && num(each.want, 0, 30000) && num(each.give, 0.01, 1000) && (each.say === undefined || num(each.say, 0.1, 30000)) && (each.of === undefined || /^\d{4}$/.test(String(each.of)))) || new Set(checks.map((each) => each.key)).size !== checks.length) return null;
  return { name: words(one.name, 80), material: one.material, size: words(one.size, 400), n: Math.round(one.n), ...(one.t ? { t: one.t } : {}), steps: (Array.isArray(one.steps) ? one.steps : []).slice(0, 12).map((step) => words(step, 80)).filter(Boolean), checks: checks.map(({ key, want, give, say, of }) => ({ key, want, give, ...(say ? { say } : {}), ...(of ? { of: String(of) } : {}) })) };
}
export function gotIn(raw: unknown, checks: Check[]): Got | null {
  const all = (raw ?? {}) as Record<string, unknown>;
  const out: Got = {};
  for (const { key } of checks) { if (!num(all[key], 0, 30000)) return null; out[key] = Math.round((all[key] as number) * 100) / 100; }
  return out;
}
export const wordsIn = words;
export const numIn = num;
