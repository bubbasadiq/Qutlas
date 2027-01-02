// 3D parts brought in from someone else's program. Their shapes are far too big for a link, so a drawing only names them, and the shapes themselves are held here.
import type { Made } from './forms.ts';
import type { Vec } from './vec.ts';

type Skin = { points: number[]; faces: number[][] };
// Corners about the middle of its own box, in the drawing's directions. light: the same with far fewer sides, for flat views.
export type Brought = Skin & { span: Vec; mm3: number; mm2: number; light: Skin };

const held = new Map<string, Brought>();
const told = new Set<() => void>();
let count = 0;
export const broughtOf = (id?: string) => (id ? held.get(id) : undefined);
export function hold(all: Record<string, Brought>) {
  const fresh = Object.entries(all).filter(([id]) => !held.has(id));
  for (const [id, one] of fresh) held.set(id, one);
  if (!fresh.length) return;
  count += 1;
  for (const tell of told) tell();
}
export const onHeld = (tell: () => void) => { told.add(tell); return () => { told.delete(tell); }; };
export const heldCount = () => count;

export const isFileId = (id: unknown): id is string => typeof id === 'string' && /^[0-9a-z]{6,40}$/.test(id);
type Named = { items?: { type: string; file?: string }[] };
export const filesIn = (edits: Named | undefined) => [...new Set((edits?.items ?? []).flatMap((item) => (item.type === 'form' && item.file ? [item.file] : [])))];
export const heldFor = (edits: Named | undefined): Record<string, Brought> => Object.fromEntries(filesIn(edits).flatMap((id) => { const one = held.get(id); return one ? [[id, one]] : []; }));

// The same shape gets the same name wherever in its file it stood, so two alike are counted as two of one.
export function nameOfSkin({ points, faces }: Skin) {
  const all = points.map((n) => Math.round(n * 20) || 0);
  let [a, b] = [2166136261, 52711];
  for (const n of [faces.length, ...all]) { a = Math.imul(a ^ (n & 0xffff), 16777619); a = Math.imul(a ^ (n >> 16), 16777619); b = (Math.imul(b, 33) ^ n) | 0; }
  return `${(a >>> 0).toString(36).padStart(7, '0')}${(b >>> 0).toString(36).padStart(7, '0')}`;
}

// As it stands at this size. by: how much longer, taller and deeper than it came. Below nothing turns it over in a mirror.
export const sized = ({ points, faces }: Skin, by: Vec): Made => ({ points: points.map((n, i) => n * by[i % 3]), faces });

// For a saved file: whole numbers, a thousandth of a millimetre each.
export type Packed = { p: number[]; f: number[]; lp: number[]; lf: number[]; s: Vec; v: number; a: number };
const steps = (points: number[]) => points.map((n) => Math.round(n * 1000));
const unsteps = (points: number[]) => points.map((n) => n / 1000);
const threes = (flat: number[]) => Array.from({ length: flat.length / 3 }, (_, i) => flat.slice(i * 3, i * 3 + 3));
export const pack = (one: Brought): Packed => ({ p: steps(one.points), f: one.faces.flat(), lp: steps(one.light.points), lf: one.light.faces.flat(), s: one.span, v: Math.round(one.mm3), a: Math.round(one.mm2) });
export function unpack(raw: unknown): Brought | null {
  const { p, f, lp, lf, s, v, a } = (raw ?? {}) as Packed;
  const nums = (list: unknown, most: number): list is number[] => Array.isArray(list) && list.length > 8 && list.length <= most && list.length % 3 === 0 && list.every((n) => Number.isFinite(n) && Math.abs(n) < 4e7);
  const ok = (points: unknown, faces: unknown) => nums(points, 6e5) && nums(faces, 6e5) && faces.every((i) => Number.isInteger(i) && i >= 0 && i < points.length / 3);
  if (!ok(p, f) || !ok(lp, lf) || !Array.isArray(s) || s.length !== 3 || !s.every((n) => Number.isFinite(n) && n > 0) || !(v > 0) || !(a > 0)) return null;
  return { points: unsteps(p), faces: threes(f), light: { points: unsteps(lp), faces: threes(lf) }, span: s, mm3: v, mm2: a };
}
