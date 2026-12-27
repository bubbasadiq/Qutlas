// Drawings waiting in the steel cut list. Their links go to the workshop with the order, since a cut list alone does not say where holes and shapes go.
import type { CutLine } from '../steel.ts';

const KEY = 'qutlas-steel-drawings';
export const roomForLinks = 1780; // characters the order server accepts in a note, less a little for the customer's own words
export type Waiting = { model: string; url: string; lines: CutLine[]; check?: string }; // check: what the workshop looks at before it cuts

export function waiting(): Waiting[] {
  try { const saved = JSON.parse(window.localStorage.getItem(KEY) || '[]') as Waiting[]; return Array.isArray(saved) ? saved.filter((item) => typeof item?.url === 'string' && Array.isArray(item.lines)) : []; } catch { return []; }
}
export const keepWaiting = (list: Waiting[]) => window.localStorage.setItem(KEY, JSON.stringify(list));

// Takes these lines out of a cut list, once each. Null if any of them is no longer there.
export function without(lines: CutLine[], drawn: CutLine[]): CutLine[] | null {
  const left = [...lines];
  for (const line of drawn) { const at = left.findIndex((item) => JSON.stringify(item) === JSON.stringify(line)); if (at < 0) return null; left.splice(at, 1); }
  return left;
}

// The links for the drawings still in the list.
const still = (lines: CutLine[]) => {
  let left = lines;
  return waiting().filter((item) => { const rest = without(left, item.lines); if (rest) left = rest; return rest; });
};
export const linksFor = (lines: CutLine[]) => still(lines).map((item) => item.url);
export const checksIn = (lines: CutLine[]) => [...new Set(still(lines).flatMap((item) => item.check ?? []))].join(' ').slice(0, 170);
