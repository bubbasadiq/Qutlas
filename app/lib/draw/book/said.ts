// What was said about something in the book: its sizes, how many teeth or shelves it has, and what comes with it.
import { fromRow, type Recipe } from './recipe.ts';
import type { Sizes } from './tools.ts';

const scale: Record<string, number> = { mm: 1, cm: 10, m: 1000, ft: 304.8, in: 25.4 };
const NUM = '(\\d+(?:\\.\\d+)?)'; const UNIT = '(mm|cm|m|ft|in)?';
const ways: Record<string, string> = { thickness: 'thick(?:ness)?|gauge', width: 'wide|width|broad', depth: 'deep|depth', height: 'high|height|tall', across: 'across|diameter|dia', length: 'long|length', bore: 'bore|hole', columns: 'columns?|doors?', shelves: 'shel(?:f|ves)|tiers?|levels?', tiers: 'tiers?|shel(?:f|ves)|levels?|decks?|steps?', steps: 'steps?|treads?', blades: 'blades?|wings?|vanes?' };
// A word for a size this thing does not have means the nearest one it does: a shelf "2m long" is 2m wide.
const instead: Record<string, string[]> = { width: ['across', 'length', 'base', 'span'], length: ['width', 'span', 'height'], across: ['width', 'base'], height: ['length'], depth: ['width'] };
const word = (key: string) => ways[key] ?? key.split('_').map((part) => (part === 'teeth' ? '(?:teeth|tooth)' : part.replace(/(?:es|s)?$/, (end) => `${end && end !== 's' ? '(?:es|s)?' : 's?'}`))).join('[ -]');

const feet = new Set(['windowframe', 'wooddoor', 'bunk', 'mirrorframe', 'kiosk', 'shed', 'cage', 'screen']); // "a 4 by 4 window" is in feet
export function sizesSaid(recipe: Recipe, clean: string): { said: Sizes; rest: string } {
  const said: Sizes = {};
  let rest = clean;
  const keys = Object.keys(recipe.sizes);
  // With no unit, a number is read the way that makes something of this kind: "3 wide" for a gate is metres.
  const mm = (key: string, n: string, unit?: string) => { const { min, max } = recipe.sizes[key]; const value = Number(n); return unit ? value * scale[unit] : value >= min * 0.6 ? value : value * 1000 <= max * 1.5 && value * 1000 >= min * 0.6 ? value * 1000 : value * 10 >= min && value * 10 <= max && value > 12 ? value * 10 : value; };
  const take = (pattern: string, keep: (m: RegExpExecArray) => void) => { const found = new RegExp(pattern).exec(rest); if (!found) return false; keep(found); rest = rest.replace(found[0], ' ; '); return true; };
  // A size it is sold in: "M12", "6205", "2 inch". A length said straight after goes with it: "M12 x 50".
  if (recipe.series) for (const row of [...recipe.series.rows].sort((a, b) => b[0].length - a[0].length)) {
    const inches = /^([\d/ ]+) in$/.exec(row[0]);
    const name = inches ? `${inches[1].trim().split(' ').reduce((sum, part) => { const [a, b] = part.split('/').map(Number); return sum + (b ? a / b : a); }, 0)}in` : row[0].toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, ' ?');
    const found = new RegExp(`(?<![a-z\\d.])${name}(?![\\d.]\\d|\\d)(?:\\s*x\\s*${NUM}${UNIT})?`).exec(rest);
    if (!found) continue;
    Object.assign(said, fromRow(recipe.series, row));
    const long = found[1] && keys.find((key) => ['length', 'height'].includes(key));
    if (long) said[long] = Number(found[1]) * (found[2] ? scale[found[2]] : 1);
    rest = rest.replace(found[0], ' ; ');
    break;
  }
  for (const key of keys) { const list = recipe.sizes[key].names; const at = list?.findIndex((name) => new RegExp(`\\b${name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ x /g, ' ?x ?')}\\b`).test(rest)) ?? -1; if (at >= 0) said[key] = at; }
  // Two gears at once: "20 and 60 teeth", "3 to 1".
  const teeth = keys.filter((key) => /_teeth$/.test(key));
  if (teeth.length > 1) {
    take(`(\\d+)(?: ?(?:teeth|tooth))?(?: and | to |x|, ?)(\\d+) ?(?:teeth|tooth)`, (m) => { said[teeth[0]] = Number(m[1]); said[teeth[teeth.length - 1]] = Number(m[2]); });
    take(`(\\d+(?:\\.\\d+)?) ?(?::| to |x) ?1\\b`, (m) => { const small = said[teeth[0]] ?? Math.min(recipe.sizes[teeth[0]].start, 18); said[teeth[0]] = small; said[teeth[teeth.length - 1]] = small * Number(m[1]); });
  }
  // "Reducer 200 to 100"
  const ends = ['small_end', 'outlet', 'end_across'].find((key) => keys.includes(key));
  if (ends) take(`(?<![\\dx.])${NUM}${UNIT} (?:to|down to|x) ${NUM}${UNIT}`, (m) => { const [a, b] = [Number(m[1]) * scale[m[2] ?? m[4] ?? 'mm'], Number(m[3]) * scale[m[4] ?? 'mm']]; said[keys.find((key) => key === 'across' || key === 'inlet')!] = Math.max(a, b); said[ends] = Math.min(a, b); });
  // "For 24 bottles"
  if (recipe.id === 'winerack') take('(\\d+) bottles?', (m) => { said.across = Math.max(2, Math.ceil(Math.sqrt(Number(m[1]) * 1.25))); said.up = Math.max(2, Math.ceil(Number(m[1]) / said.across)); });
  for (const key of [...keys].sort((a, b) => b.length - a.length)) {
    if (key in said || recipe.sizes[key].names) continue;
    if (recipe.sizes[key].count) { const name = word(key.replace(/^(?:first|small)_/, '')); if (!take(`(?<![\\dx.])(\\d+)[ -]?(?:[a-z]+ )?(?:${name})\\b`, (m) => { said[key] = Number(m[1]); })) take(`\\b(?:${name})\\s*(?:of|is|to|=)?\\s*(\\d+)(?![\\dx.]|mm|cm|m\\b)`, (m) => { said[key] = Number(m[1]); }); continue; }
    take(`(?<![\\dx.])${NUM}${UNIT}\\s*(?:in )?(?:${word(key)})\\b|\\b(?:${word(key)})\\s*(?:of|is|to|at|=)?\\s*${NUM}${UNIT}(?![\\dx])`, (m) => { said[key] = mm(key, m[1] ?? m[3], m[2] ?? m[4]); });
  }
  for (const [key, others] of Object.entries(instead)) {
    if (keys.includes(key)) continue;
    const to = others.find((other) => keys.includes(other) && !(other in said));
    if (to) take(`(?<![\\dx.])${NUM}${UNIT}\\s*(?:in )?(?:${ways[key]})\\b`, (m) => { said[to] = mm(to, m[1], m[2]); });
  }
  const open = () => keys.filter((key) => !recipe.sizes[key].count && !recipe.sizes[key].names && !(key in said) && !['thickness', 'gap', 'rim', 'twist', 'tilt', 'pitch'].includes(key));
  take(`(?<![\\dx.])${NUM}${UNIT}x${NUM}${UNIT}(?:x${NUM}${UNIT})?`, (m) => { const unit = m[6] ?? m[4] ?? m[2]; const list = open(); [[m[1], m[2]], [m[3], m[4]], [m[5], m[6]]].forEach(([n, mine], i) => { if (n && list[i]) said[list[i]] = mm(list[i], n, mine ?? unit ?? (feet.has(recipe.id) && [m[1], m[3]].every((one) => Number(one) <= 12) ? 'ft' : undefined)); }); });
  if (keys.includes('thickness') && !('thickness' in said)) take(`(?<![\\dx.])(\\d(?:\\.\\d+)?|1\\d|2[0-5])mm\\b`, (m) => { said.thickness = Number(m[1]); });
  const first = open()[0];
  if (first && first === keys[0]) take(`(?<![\\dx.])${NUM}(mm|cm|m|ft|in)\\b`, (m) => { said[first] = Number(m[1]) * scale[m[2]]; });
  // A tank said by what it holds keeps its shape.
  const litres = /(\d+(?:\.\d+)?)\s*(?:l|lt?rs?|litres?|liters?)\b/.exec(rest);
  if (litres && keys.includes('across') && keys.includes('height') && !('across' in said) && !('height' in said)) { const [d, h] = [recipe.sizes.across.start, recipe.sizes.height.start]; const k = Math.cbrt((Number(litres[1]) * 1e6) / ((Math.PI * d * d * h) / 4)); said.across = Math.round((d * k) / 10) * 10; said.height = Math.round((h * k) / 10) * 10; }
  // One size said for something with a hole through it: the hole keeps its share.
  for (const key of ['inside', 'bore', 'hole']) if (said.across && recipe.sizes[key] && !(key in said) && recipe.sizes[key].start >= said.across * 0.7) said[key] = Math.round((said.across * recipe.sizes[key].start) / recipe.sizes.across.start);
  return { said, rest };
}

const extras: [string, RegExp][] = [['wheels', /\b(?:with|on|and|add|plus|,)\s*(?:\d+ |four |lockable |big |small |the |some )*(?:wheels?|castors?|casters?)\b|\b(?:mobile|movable|moveable|rolling|wheeled)\b/], ['shelf', /\b(?:with|and|add|plus|,)\s*(?:an? |\d+ |lower |bottom |under )*shel(?:f|ves)\b/], ['drawers', /\b(?:with|and|add|plus|,)\s*(?:an? |\d+ )*drawers?\b/], ['doors', /\b(?:with|and|add|plus|,)\s*(?:an? |\d+ |glass )*doors?\b/], ['back', /\b(?:back ?board|peg ?board|back ?panel|tool ?board)\b/], ['vice', /\b(?:with|and|add|plus|,)\s*(?:an? )?(?:bench )?vi[cs]es?\b/], ['steeltop', /\b(?:steel|metal) top\b/], ['sink', /\bsink\b/], ['norail', /\b(?:no|without)(?: a| any| the)? (?:hand ?)?rails?\b/]];
export const extrasSaid = (recipe: Recipe, clean: string) => extras.filter(([key, words]) => (key === 'wheels' ? !('wheels' in recipe.sizes || 'wheel' in recipe.sizes) : recipe.can?.includes(key)) && words.test(clean)).map(([key]) => key);

// "A shaft with two gears and a pulley": how many of each go on it, or nothing when it is a plain shaft.
export function onShaft(clean: string): Sizes | null {
  const [head, ...tail] = clean.split(/\b(?:with|carrying|having)\b/);
  if (!/\b(?:shaft|spindle|rod|axle)s?\b/.test(head) || !tail.length) return null;
  const counts = Object.fromEntries(['gear', 'pulley', 'sprocket', 'flywheel', 'coupling'].map((name) => { const m = new RegExp(`(?:(\\d+)|\\b(?:an?|the))?\\s*(?:[a-z]+ )?${name}s?\\b`).exec(tail.join(' ')); return [`${name}s`, m ? Math.max(1, Number(m[1] ?? 1)) : 0]; }));
  return Object.values(counts).some(Boolean) ? counts : null;
}
