// The recipe book: hundreds of things people ask for by name, each drawn from its own sizes.
import { drives } from './drives.ts';
import { fittings } from './fittings.ts';
import { living } from './living.ts';
import { machines } from './machines.ts';
import { names } from './names.ts';
import { outside } from './outside.ts';
import { plant } from './plant.ts';
import type { Group, Recipe } from './recipe.ts';
import { refined } from './refined.ts';
import { rooms } from './rooms.ts';
import { basics } from './shapes.ts';
import { stocked } from './stock.ts';
import type { Sizes } from './tools.ts';
import { turbines } from './turbines.ts';

export const book: Recipe[] = [...living, ...outside, ...rooms, ...machines, ...drives, ...turbines, ...fittings, ...stocked, ...basics, ...plant, ...refined];
const byId = new Map(book.map((one) => [one.id, one]));
export const recipeOf = (id = '') => byId.get(id);
export const groups: Group[] = ['Furniture', 'Kitchen', 'Home', 'Shop and office', 'Buildings', 'Garden and farm', 'Wheels and transport', 'Sport and play', 'Farm and food machines', 'Machines', 'Gears and drives', 'Bearings and seals', 'Nuts and bolts', 'Brackets and fixings', 'Hardware', 'Pipe and fittings', 'Heat and water', 'Lengths and sheet', 'Basic shapes', 'Hand tools', 'Turbines and fans', 'Electronics', 'Care'];

// "Shelves" and "shelf" are one word here, and so are "wheel barrow" and "wheelbarrow".
export const one = (word: string) => (/(ss|us|is)$/.test(word) || word.length < 4 ? word : /ves$/.test(word) ? `${word.slice(0, -3)}f` : /ies$/.test(word) && word.length > 4 ? `${word.slice(0, -3)}y` : /(ch|sh|x|ss|zz)es$/.test(word) ? word.slice(0, -2) : /s$/.test(word) ? word.slice(0, -1) : word);
type Named = { recipe: Recipe; said: Sizes; name: string; words: string[] };
const called = new Map<string, Named>();
const plural = new Map<string, Named>(); // "gears" is a pair of them, "gear" is one
const joined: [RegExp, Named][] = []; // names with a small word in them: "rack and pinion", "chest of drawers"
const vocabulary = new Set<string>();
const small = / (?:of|and|with|for|in|on|to|by) /;
for (const line of names.trim().split('\n')) {
  const [id, list] = line.split(' | ');
  for (const each of list.split(', ')) {
    const [name, sizes = ''] = each.split(':');
    const words = name.split(' ').map(one);
    const entry: Named = { recipe: byId.get(id)!, name, words, said: Object.fromEntries(sizes.split(' ').filter(Boolean).map((pair) => { const [key, n] = pair.split('='); return [key, Number(n)]; })) };
    if (words.join(' ') !== name) plural.set(name.replace(/ /g, ''), entry);
    if (!called.has(words.join(''))) called.set(words.join(''), entry);
    if (small.test(name)) joined.push([new RegExp(`\\b${name.replace(/ /g, ' (?:an? |the )?')}s?\\b`), entry]);
    words.filter((word) => word.length > 4).forEach((word) => vocabulary.add(word));
  }
}
export const allNames = () => [...called.values()];
const longest = 5;

// Where one thing ends and what is said about it starts: "a kennel for two dogs", "gear, 40 teeth".
const breaks = /\s*(?:[,.;:()!?/]|\b(?:with|without|for|to|that|which|having|has|made|from|in|on|at|using|and|by|like|about|around|plus|is|are|of|so|because|where|when|while|i|we|my|our|it)\b|(?<![a-z\d])(?!3d\b)\d[\w.]*)\s*/;
const kinds = /\b(?:sets?|pairs?|designs?|drawings?|models?|kinds?|types?|pieces?|sort|plans?|blueprints?|prototypes?|pictures?|frames?) of\b/g;
const filler = /\b(?:please|pls|plz|now|asap|design(?:ed|s)?|drawing|unit|system|project|custom|thanks|thank you|today|sir|abeg|oo?|o|kindly|structure|assembly|set|item|product|model|prototype|type|style)$/;
export type Found = Named & { whole: boolean }; // whole: the name ends what was asked for, so nothing else can be meant by it
export function findRecipe(text: string): Found | null {
  const together = joined.find(([words]) => words.test(text));
  if (together) return { ...together[1], whole: true };
  const parts = text.replace(kinds, ' ').split(breaks).map((part) => part.trim()).filter(Boolean);
  const look = (part: string, atEnd: boolean): Named | null => {
    const raw = part.split(/[^a-z0-9]+/).filter(Boolean); const words = raw.map(one);
    for (let end = words.length; end > 0; end -= 1) {
      for (let start = Math.max(0, end - longest); start < end; start += 1) { const got = plural.get(raw.slice(start, end).join('')) ?? called.get(words.slice(start, end).join('')); if (got && (atEnd || got.words.length > 1)) return got; }
      if (atEnd) break;
    }
    return null;
  };
  const bare = (part: string) => { let left = part; while (filler.test(left) && left.replace(filler, '').trim()) left = left.replace(filler, '').trim(); return left; };
  // What is asked for comes first. A part with no name in it, like "I need something", says nothing and is passed over.
  for (const part of parts) { const got = look(part, true) ?? look(bare(part), true); if (got) return { ...got, whole: part === parts.find((each) => !empty.test(each)) }; }
  for (const part of parts) { const got = look(part, false); if (got) return { ...got, whole: false }; }
  return null;
}
const empty = /^(?:(?:please|can|could|you|need|want|would|like|make|build|design|draw|create|give|me|us|a|an|the|some|something|one|get|new|good|nice|help|looking|hi|hello|let|show|do|fabricate|produce|construct|weld|cut|am|be|will)\s*)+$/;

// "A cage for my dog" is a dog cage, and "something to hold shoes" is a shoe rack, when there is one.
const general = /\b(stand|holder|rack|cage|box|case|house|shed|shelter|table|cover|bench|stool|chair|trolley|shelf|cabinet|cupboard|frame|bracket|guard|hook|tank|mould|clamp|board|tray|pen|bed|lamp|gate|ramp|cart|kiosk|wheel|pulley|drawer|cooker|stove|oven|grill|feeder|roof|base|mount)s?\b/;
const uses: [RegExp, string[], string][] = [[/\bhang/, ['rail', 'rack', 'hanger', 'hook'], 'coat rack'], [/\b(?:hold|support|stand|put|place|keep|store|carry|organi[sz]e|arrange|display|show)/, ['rack', 'stand', 'holder', 'shelf', 'box', 'case', 'cabinet', 'trolley', 'cage'], ''], [/\b(?:cook|roast|fry|bake|smoke|dry|grill)/, ['oven', 'grill', 'smoker', 'rack', 'dryer'], 'charcoal grill'], [/\b(?:cover|shade|protect|shelter)/, ['cover', 'shelter', 'cage', 'guard', 'house'], 'shelter'], [/\b(?:climb|reach|get up)/, ['ladder'], 'step ladder'], [/\b(?:move|push|pull|transport)/, ['trolley', 'cart'], 'platform trolley'], [/\bsit\b/, ['chair', 'stool'], 'garden bench'], [/\b(?:crush|grind|mill)/, ['mill'], 'grinding mill'], [/\b(?:press|squeeze)/, ['press'], 'press'], [/\b(?:mix|stir)/, ['mixer'], 'mixer'], [/\b(?:lift|hoist|raise)/, ['hoist', 'lift', 'crane'], 'gantry']];
// A holder for a thing we have no name for is still a holder.
const shapes: Record<string, string> = { stand: 'toolstand', holder: 'shelfwall', rack: 'yamstand', cage: 'cage', box: 'crate', case: 'case', house: 'shed', shed: 'shed', shelter: 'shelter', cover: 'shelter', trolley: 'platformtruck', cart: 'platformtruck', shelf: 'floatingshelf', cabinet: 'locker', cupboard: 'locker', bracket: 'zbracket', mount: 'zbracket', frame: 'skidbase', base: 'skidbase', guard: 'fanguard', hook: 'hook', tank: 'roundtank', mould: 'mouldtray', clamp: 'pipeclamp', tray: 'servingtray', ramp: 'ramp' };
const looks = /^(?:wood(?:en)?|steel|metal|iron|stainless|aluminium|plastic|brass|big|small|large|long|short|heavy|light|simple|strong|good|nice|new|cheap|modern|black|white|custom|x|mm|cm|m|kg|inch|in)$/;
function plainly(noun: string, words: string[]): Found | null {
  const recipe = byId.get(shapes[noun]);
  const said = words.filter((word) => !looks.test(word)); const name = [...said.slice(0, 3), noun].join(' ');
  return recipe && said.length ? { recipe, said: {}, name, words: [noun], whole: false } : null;
}
export function forSomething(text: string): Found | null {
  const m = /^(.*?)\s*\b(?:for|to|that|which)\b\s*(.*)$/.exec(text.trim());
  if (!m) { const words = text.trim().split(/[^a-z]+/).filter((word) => word && !empty.test(word)); return words.length > 1 && words.length < 5 && !findRecipe(text) ? plainly(one(words[words.length - 1]), words.slice(0, -1)) : null; }
  const thing = m[2].replace(/\b(?:my|our|the|an?|some|all|can|will|i|we|you|up|in|on|\d+)\b/g, ' ');
  const words = thing.split(/[^a-z]+/).filter(Boolean).map(one);
  const noun = general.exec(m[1])?.[1];
  const use = /\b(?:something|anything|thing|stuff|machine|structure|tool|device|equipment)\b/.test(m[1]) || !m[1] ? uses.find(([verb]) => verb.test(m[2])) : undefined;
  const nouns = noun ? [noun] : use?.[1] ?? [];
  for (const each of nouns) for (let n = Math.min(3, words.length); n > 0; n -= 1) for (let from = 0; from + n <= words.length; from += 1) { const got = called.get(words.slice(from, from + n).join('') + each); if (got) return { ...got, whole: true }; }
  const plain = use?.[2] && called.get(use[2].split(' ').map(one).join(''));
  return plain ? { ...plain, whole: true } : noun ? plainly(noun, words) : null;
}

// Real words that sit one letter from something in the book.
const real = new Set('grater sheller kernel cutter thresher peeler cracker blender painter printer planer plater porter pouch money house mouse horse stable water waiter later letter better matter motor meter metre other mother father power paper party plant plans place spice slice space shape share shade shaft'.split(' '));
// A word one letter out from one the book knows.
export function respelt(text: string, near: (a: string, b: string) => boolean): string {
  return text.replace(/[a-z]{5,}/g, (word) => (vocabulary.has(one(word)) || real.has(word) ? word : [...vocabulary].find((right) => right[0] === word[0] && near(one(word), right)) ?? word));
}

// Everything with these letters in one of its names, the nearest first, each called by the name that was found.
export function findAll(text: string, most = 60): { recipe: Recipe; said: Sizes; name: string }[] {
  const want = text.toLowerCase().trim().replace(/\s+/g, ' ');
  const score = (name: string) => (name === want ? 0 : name.startsWith(want) ? 1 : name.includes(` ${want}`) ? 2 : name.includes(want) ? 3 : 9);
  const best = new Map<string, { recipe: Recipe; said: Sizes; name: string; by: number }>();
  const add = (recipe: Recipe, said: Sizes, name: string, by: number) => { if (by < 9 && by < (best.get(recipe.id)?.by ?? 9)) best.set(recipe.id, { recipe, said, name, by }); };
  for (const one of book) add(one, {}, one.name, score(one.name.toLowerCase()));
  for (const { recipe, said, name } of called.values()) add(recipe, said, name[0].toUpperCase() + name.slice(1), score(name));
  return [...best.values()].sort((a, b) => a.by - b.by || a.name.length - b.name.length).slice(0, most);
}
