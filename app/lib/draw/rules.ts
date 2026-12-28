// Sizes that follow other sizes. A rule is a sum kept for one size of one piece, worked out again after every change.
import { bodyOf } from './body.ts';
import { grown, setForm } from './craft.ts';
import { itemOf, itemRect, setItem } from './edit.ts';
import type { Edits, Item } from './job.ts';
import { sum } from './sums.ts';

export const fields = ['x', 'y', 'z', 'w', 'h', 't', 'length', 'turn', 'corner'] as const;
export type Field = (typeof fields)[number];
export const fieldNames: Record<Field, string> = { x: 'Left to right', y: 'Height', z: 'Front to back', w: 'Width', h: 'Height', t: 'Thickness', length: 'Length', turn: 'Turn', corner: 'Corner' };
// A size that belongs to a bent, rolled or folded piece is written p_ and its name: p_deep, p_t.
const formField = (field: string) => (/^p_[a-z0-9]{1,8}$/.test(field) ? field.slice(2) : null);
const formNames_: Record<string, string> = { w: 'Width', h: 'Height', deep: 'Depth', long: 'Length', t: 'Thickness', d: 'Across', front: 'Front', back: 'Back', left: 'Left', right: 'Right', lip: 'Lip', r: 'Bend radius' };
export const fieldName = (field: string) => { const own = formField(field); return own ? formNames_[own] ?? own : fieldNames[field as Field] ?? field; };
export const splitKey = (key: string): [string, string] => { const at = key.lastIndexOf('.'); return [key.slice(0, at), key.slice(at + 1)]; };

export function readField(item: Item, field: string): number | null {
  const rect = () => itemRect(item, item.view);
  if (field === 'left') return rect().x;
  if (field === 'right') return rect().x + rect().w;
  if (field === 'bottom') return rect().y;
  if (field === 'top') return rect().y + rect().h;
  if (field === 'wide') return rect().w;
  if (field === 'tall') return rect().h;
  const own = formField(field);
  if (own) return item.type === 'form' ? item.p[own] ?? null : null;
  const now = (item as unknown as Record<string, unknown>)[field];
  return typeof now === 'number' ? now : field === 'turn' || field === 'corner' ? 0 : field === 'length' && item.type === 'form' ? bodyOf(item).length ?? null : null;
}
function write(edits: Edits, item: Item, field: string, value: number): Edits {
  const n = Math.round(value * 100) / 100;
  const own = formField(field);
  if (own) return item.type === 'form' && own in item.p && n >= 0 ? setForm(edits, item.id, { p: { ...item.p, [own]: n } }) : edits;
  if (['w', 'h', 't', 'length'].includes(field) && n < 0.5) return edits;
  if (item.type === 'form' && (field === 'w' || field === 'h')) return setForm(edits, item.id, grown(item, field === 'w' ? n : item.w, field === 'h' ? n : item.h));
  if (item.type === 'form' && (field === 't' || field === 'length')) return edits;
  return setItem(edits, item.id, (item.type === 'shape' && item.shape === 'circle' && field === 'w' ? { w: n, h: n } : { [field]: n }) as Partial<Item>);
}

// broken: rules that cannot be worked out. circling: rules that chase each other and never settle.
export function applyRules(edits: Edits, sizes: Record<string, number> = {}): { edits: Edits; broken: string[]; circling: boolean } {
  const rules = Object.entries(edits.more?.rules ?? {});
  const vars = edits.more?.vars ?? {};
  if (!rules.length) return { edits, broken: [], circling: false };
  let next = edits;
  let broken = new Set<string>();
  const look = (name: string, deep = 0): number | null => {
    if (deep > 12) return null;
    if (name.includes('.')) { const [id, field] = splitKey(name); const item = itemOf(next, id); return item ? readField(item, field) : null; }
    if (Object.keys(vars).includes(name)) return sum(vars[name], 'mm', (one) => look(one, deep + 1));
    return typeof sizes[name] === 'number' ? sizes[name] : null;
  };
  for (let pass = 0; pass < 12; pass += 1) {
    let moved = false;
    broken = new Set();
    for (const [key, words] of rules) {
      const [id, field] = splitKey(key);
      const item = itemOf(next, id);
      const value = sum(words, 'mm', look);
      if (!item || value === null || Math.abs(value) > 20000 || !((fields as readonly string[]).includes(field) || formField(field))) { broken.add(key); continue; }
      if (Math.abs((readField(item, field) ?? NaN) - value) < 0.06) continue;
      const done = write(next, item, field, value);
      if (done !== next) { next = done; moved = true; }
    }
    if (!moved) return { edits: next, broken: [...broken], circling: false };
  }
  return { edits: next, broken: [...broken], circling: true };
}
// What a named size comes to now, for showing beside it.
export const valueOf = (vars: Record<string, string>, name: string, sizes: Record<string, number> = {}): number | null => { const look = (one: string, deep = 0): number | null => (deep > 12 ? null : Object.keys(vars).includes(one) ? sum(vars[one], 'mm', (next) => look(next, deep + 1)) : sizes[one] ?? null); return look(name); };

// Ways one piece can be made to follow another.
export type Tie = 'width' | 'height' | 'length' | 'centre' | 'middle' | 'parallel' | 'square' | 'right' | 'left' | 'above' | 'below';
export const ties: Record<Tie, string> = { width: 'Same width', height: 'Same height', length: 'Same length', centre: 'Centred, side to side', middle: 'Centred, up and down', parallel: 'Parallel', square: 'Square to it', right: 'This far to its right', left: 'This far to its left', above: 'This far above it', below: 'This far below it' };
export function tie(kind: Tie, own: Item, to: Item): [string, string] | null {
  const [me, it] = [own.id, to.id];
  const gap = (n: number) => String(Math.round(Math.max(0, n) * 10) / 10);
  const [a, b] = [itemRect(own, own.view), itemRect(to, to.view)];
  if (own.view !== to.view || me === it) return null;
  if (kind === 'width' || kind === 'height') return own.type === 'bar' || to.type === 'bar' ? null : [`${me}.${kind === 'width' ? 'w' : 'h'}`, `{${it}.${kind === 'width' ? 'w' : 'h'}}`];
  if (kind === 'length') return own.type === 'bar' && to.type === 'bar' ? [`${me}.length`, `{${it}.length}`] : null;
  if (kind === 'centre') return [`${me}.x`, `{${it}.x}`];
  if (kind === 'middle') return [`${me}.y`, `{${it}.y}`];
  if (kind === 'parallel') return [`${me}.turn`, `{${it}.turn}`];
  if (kind === 'square') return [`${me}.turn`, `{${it}.turn}+90`];
  if (kind === 'right') return [`${me}.x`, `{${it}.right}+${gap(a.x - b.x - b.w)}+{${me}.wide}/2`];
  if (kind === 'left') return [`${me}.x`, `{${it}.left}-${gap(b.x - a.x - a.w)}-{${me}.wide}/2`];
  if (kind === 'above') return [`${me}.y`, `{${it}.top}+${gap(a.y - b.y - b.h)}+{${me}.tall}/2`];
  return [`${me}.y`, `{${it}.bottom}-${gap(b.y - a.y - a.h)}-{${me}.tall}/2`];
}

// A size changed by hand wins over the named sizes behind it. Where it is simply one named size, that size takes the new value and everything else follows.
// A rule that ties a piece to another piece still holds.
export function givingWay(before: Edits | undefined, after: Edits): Edits {
  const rules = after.more?.rules;
  if (!rules || before?.more?.rules !== rules && JSON.stringify(before?.more?.rules) !== JSON.stringify(rules) || JSON.stringify(before?.more?.vars) !== JSON.stringify(after.more?.vars)) return after;
  let more = after.more!;
  for (const [key, words] of Object.entries(rules)) {
    if (words.includes('{')) continue;
    const [id, field] = splitKey(key);
    const [was, now] = [itemOf(before!, id), itemOf(after, id)];
    if (!was || !now || was === now) continue;
    const [a, b] = [readField(was, field), readField(now, field)];
    if (a === null || b === null || Math.abs(a - b) < 0.02) continue;
    const name = words.trim();
    if (more.vars && Object.keys(more.vars).includes(name) && /^[\d.]+$/.test(more.vars[name])) more = { ...more, vars: { ...more.vars, [name]: String(Math.round(b * 100) / 100) } };
    else { const left = { ...more.rules }; delete left[key]; more = { ...more, rules: left }; }
  }
  return more === after.more ? after : { ...after, more };
}
