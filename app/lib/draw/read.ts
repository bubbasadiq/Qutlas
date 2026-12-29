// Reads a request in plain words and turns it into a part and its sizes. No AI and no network, so it is instant and free.
import { atCorners, bitsOf, newBit, sideSize } from './block.ts';
import { newForm, newFree, settled } from './craft.ts';
import type { Pull } from './pull.ts';
import { coreFor } from './core.ts';
import { sheetFor } from './flex.ts';
import { findRecipe, forSomething, recipeOf, respelt } from './book/index.ts';
import { design, extrasIn, recipeIn, remade } from './book/make.ts';
import { settled as fitted } from './book/recipe.ts';
import { extrasSaid, onShaft, sizesSaid } from './book/said.ts';
import { bestWay, freeStarts, type FreeStart, type Rib } from './free.ts';
import type { FormItem } from './job.ts';
import type { Approval, Note } from './review.ts';
import { choices, stuff, type Made, type Stuff } from './stuff.ts';
import { kitEdits, kits, sayVar } from './kits.ts';
import type { ShapeName } from './shapes.ts';
import { holds, strongEnough } from './strength.ts';
import { addThing, hasEdits, remove, resize, setItem, stretch, wholeRect } from './edit.ts';
import { canProgram, saidDoes, tellAll } from './program.ts';
import { kinds, profileOf } from './section.ts';
import { draw, findModel, models, settle, startSizes, type Item, type Model, type Edits, type Hole, type Param, type Sizes } from './models.ts';

export type Spec = { model: string; sizes: Sizes; units: number; load?: number; holes?: Hole[]; edits?: Edits; name?: string; id?: string; notes?: Note[]; locked?: string[]; ok?: Approval }; // load in kg; holes only when placed by hand
export type Reading =
  | { kind: 'drawn'; spec: Spec; limited: string[]; notes: string[] } // limited: sizes brought back to what can be made
  | { kind: 'unclear' } // a change with nothing we recognise in it
  | { kind: 'unknown' }; // not something we draw yet

const ones: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const spoken = Object.keys(ones).sort((a, b) => b.length - a.length).join('|');
// "two hundred and fifty" is 250, "two and a half" is 2.5.
const numbers = (text: string) => text
  .replace(new RegExp(`\\b(?:${spoken})(?:(?:[ -]| and )(?:${spoken}|hundred|thousand))*\\b`, 'g'), (words) => {
    let sum = 0;
    let run = 0;
    for (const word of words.split(/[ -]/)) { if (word === 'hundred') run = (run || 1) * 100; else if (word === 'thousand') { sum += (run || 1) * 1000; run = 0; } else if (word !== 'and') { if (run % 10 && ones[word] < 100 && run < 20) return words.replace(new RegExp(`\\b(${spoken})\\b`, 'g'), (one) => String(ones[one])); run += ones[word]; } }
    return String(sum + run);
  })
  .replace(/\ba hundred\b/g, '100').replace(/\ba thousand\b/g, '1000')
  .replace(/\b(\d+) and (?:a )?half\b/g, (_, whole) => `${whole}.5`).replace(/\b(?:a )?half (?:an? )?(?=met|foot|feet|inch)/g, '0.5 ').replace(/\b3 quarters? (?:of an? )?(?=inch)/g, '0.75 ').replace(/\b(?:a )?quarter (?:of an? )?(?=inch)/g, '0.25 ').replace(/\bhalf\b/g, '0.5')
  .replace(/(?<!\d\s*)\b(\d)\/(\d)(?=\s*(?:"|”|in\b|inch))/g, (_, a, b) => String(Number(a) / Number(b)));
const unitScale: Record<string, number> = { mm: 1, cm: 10, m: 1000, ft: 304.8, in: 25.4 };
const NUM = '(\\d+(?:\\.\\d+)?)';
const UNIT = '(mm|cm|m|ft|in)?';

// Words worth correcting when they are one letter out: "railling", "tabel", "braket".
const known = ['bracket', 'brackets', 'table', 'tables', 'railing', 'railings', 'cabinet', 'cabinets', 'wardrobe', 'wardrobes', 'cupboard', 'window', 'guard', 'burglary', 'shelf', 'shelves', 'plate', 'plates', 'channel', 'bench', 'stool', 'stools', 'frame', 'frames', 'solar', 'panel', 'panels', 'height', 'width', 'length', 'thick', 'holes', 'balcony', 'handrail', 'bookshelf', 'headboard', 'workbench', 'stand', 'litres'];
const fine = new Set([...known, 'these', 'there', 'three', 'light', 'tall', 'think', 'glass', 'hold', 'holds', 'cable', 'able', 'plane', 'plain', 'place', 'polar', 'shell', 'shelve', 'guards', 'windows', 'widths', 'heights', 'lengths', 'channels', 'cages', 'paint', 'planes', 'grate', 'planter', 'tanks', 'tablet', 'tablets', 'stands', 'litre', 'weight', 'eight', 'tight', 'right', 'stable', 'later', 'latest', 'bookshelves']);
function near(a: string, b: string) { // one letter added, dropped or changed, or two swapped
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  const ends = (x: string, y: string) => x === y;
  return ends(a.slice(i + 1), b.slice(i + 1)) || ends(a.slice(i), b.slice(i + 1)) || ends(a.slice(i + 1), b.slice(i)) || (a[i] === b[i + 1] && a[i + 1] === b[i] && ends(a.slice(i + 2), b.slice(i + 2)));
}
const spell = (word: string) => (fine.has(word) ? word : known.find((right) => near(word, right)) ?? word);

function tidy(text: string) {
  return numbers(` ${text.slice(0, 600).toLowerCase()} `.replace(/[a-z]{5,}/g, spell))
    .replace(/[×✕]/g, 'x').replace(/(\d),(\d{3})(?!\d)/g, '$1$2')
    .replace(/\b(\d+)\s+(\d)\/(\d)/g, (_, a, b, c) => String(Number(a) + Number(b) / Number(c)))
    .replace(/(\d)\s*(millimet(?:er|re)s?|mils?)\b/g, '$1mm').replace(/(\d)\s*centimet(?:er|re)s?\b/g, '$1cm').replace(/(\d)\s*(met(?:er|re)s?|mtrs?)\b/g, '$1m')
    .replace(/(\d)\s*(feet|foot|ft|')(?=\W|\d|x)/g, '$1ft').replace(/(\d)\s*(inches|inch|ins|"|”)(?=\W|x)/g, '$1in').replace(/(\d)\s+(mm|cm|m|in)\b(?! (?:the|a|my|steel|wood|black|white)\b)/g, '$1$2')
    .replace(/(\d+(?:\.\d+)?)ft\s*(\d+(?:\.\d+)?)in/g, (_, a, b) => `${Math.round(Number(a) * 304.8 + Number(b) * 25.4)}mm`)
    .replace(/(\d(?:mm|cm|m|ft|in)?)\s*(?:by|x|\*)\s*(?=\d)/g, '$1x')
    .replace(/\b\d+(?:\.\d+)?(?:in)?\s*(?=(?:smart |led |flat )*(?:tv|television|screen|monitor)\b)/g, ''); // how big a screen is says nothing about its bracket
}

// "3 wide" means metres and "900 wide" means millimetres, unless a unit is given.
const toMm = (value: string, unit: string | undefined) => Number(value) * (unit ? unitScale[unit] : Number(value) <= 12 ? 1000 : 1);

const axisWords: Record<NonNullable<Param['axis']>, string> = {
  width: 'wide|width|across', length: 'long|length|lengthy', height: 'high|height|tall|up', depth: 'deep|depth',
};

function readSizes(model: Model, source: string, from: Sizes, fresh: boolean) {
  let text = source;
  const got: Sizes = {};
  const has = (key: string) => model.params.some((param) => param.key === key);
  const take = (pattern: RegExp, keep: (match: RegExpMatchArray) => void) => {
    const match = text.match(pattern);
    if (!match) return false;
    keep(match);
    text = text.replace(match[0], ' ; ');
    return true;
  };

  // Things with their own words come first, so their numbers are not mistaken for sizes.
  if (has('tube')) take(/(\d{2})(?:mm)?x\1(?:mm)?(?:x[\d.]+(?:mm)?)?\s*(?:square\s*)?(?:tubes?|pipes?|hollow|bars?|frame|section)/, (m) => { got.tube = Number(m[1]); }) || take(/(\d{2})mm\s*(?:square\s*)?(?:tubes?|pipes?|frame)/, (m) => { got.tube = Number(m[1]); });
  if (has('holes')) {
    if (has('hole')) take(new RegExp(`(\\d+)\\s*(?:x\\s*)?${NUM}mm\\s*(?:bolt |fixing |screw )?holes?`), (m) => { got.holes = Number(m[1]); got.hole = Number(m[2]); })
      || take(new RegExp(`(\\d+)\\s*(?:bolt |fixing |screw )?holes?,?\\s*(?:of|at|for)?\\s*(?:m|${''})(\\d+(?:\\.\\d+)?)(?:mm)?\\b`), (m) => { got.holes = Number(m[1]); got.hole = Number(m[2]) + (/\bm\d/.test(m[0]) ? 2 : 0); })
      || take(/(?:for )?m(\d{1,2}) (?:bolts?|screws?)/, (m) => { got.hole = Number(m[1]) + 2; });
    take(/(?:no|without)(?: any)? holes?/, () => { got.holes = 0; });
    take(/(\d+)\s*(?:bolt |fixing |screw |drilled )?holes?/, (m) => { got.holes = Number(m[1]); });
    if (has('hole')) take(/holes?\s*(?:of|at|are|to|size)?\s*(\d+(?:\.\d+)?)mm/, (m) => { got.hole = Number(m[1]); }) || take(/(\d+(?:\.\d+)?)mm holes?/, (m) => { got.hole = Number(m[1]); });
  }
  if (has('shelves')) {
    take(/(?:add|1 more|another|extra)\s*(\d+|an?|another)?\s*(?:more |extra )?shel(?:f|ves)/, (m) => { got.shelves = from.shelves + (Number(m[1]) || 1); })
      || take(/(?:remove|take out|less|minus)\s*(\d+|an?)?\s*shel(?:f|ves)/, (m) => { got.shelves = from.shelves - (Number(m[1]) || 1); })
      || take(/(?:no|without)(?: any)? shel(?:f|ves)/, () => { got.shelves = 0; })
      || take(/(\d+)\s*(?:shel(?:f|ves)|levels?|tiers?|layers?|steps?)/, (m) => { got.shelves = Number(m[1]); });
  }
  if (has('doors')) take(/(?:no|without)(?: any)? doors?|open front/, () => { got.doors = 0; }) || take(/(\d)\s*doors?/, (m) => { got.doors = Number(m[1]); }) || take(/with (?:a )?(doors?)/, (m) => { got.doors = m[1] === 'doors' ? 2 : 1; });
  if (has('leaves')) take(/([12])\s*(?:leaf|leaves|panels?|sided?|swing)/, (m) => { got.leaves = Number(m[1]); }) || take(/double|twin/, () => { got.leaves = 2; }) || take(/single|sliding|slide/, () => { got.leaves = 1; });
  if (has('gap')) take(new RegExp(`(?:gaps?|spac(?:ing|ed)|centres?)\\s*(?:of|at|between bars|to|is)?\\s*${NUM}${UNIT}`), (m) => { got.gap = Number(m[1]) * (m[2] ? unitScale[m[2]] : 1); }) || take(new RegExp(`${NUM}${UNIT}\\s*(?:apart|gaps?|spacing|between)`), (m) => { got.gap = Number(m[1]) * (m[2] ? unitScale[m[2]] : 1); });
  if (has('thickness')) take(/(0\.\d+|1)in\s*(?:thick|gauge|plate|sheet|ply|steel)/, (m) => { got.thickness = Number(m[1]) * 25.4; }) || take(new RegExp(`${NUM}mm\\s*(?:thick(?:ness)?|gauge|plate|sheet|ply(?:wood)?|board|mdf|hdf|(?:mild )?steel|metal)`), (m) => { got.thickness = Number(m[1]); }) || take(new RegExp(`thick(?:ness)?\\s*(?:of|is|to)?\\s*${NUM}(?:mm)?`), (m) => { got.thickness = Number(m[1]); });
  if (has('litres')) take(/(\d+(?:\.\d+)?)\s*(?:l|lt?rs?|litres?|liters?)\b/, (m) => { got.litres = Number(m[1]); });
  if (has('panels')) take(/(\d+)\s*(?:x\s*)?(?:\d+\s*(?:w|watts?)\s*)?(?:solar |pv )?(?:panels?|modules?)/, (m) => { got.panels = Number(m[1]); }) || take(/(\d+)\s+(?=solar)/, (m) => { got.panels = Number(m[1]); });
  if (has('tilt')) take(/(\d+)\s*(?:degrees?|deg|°)/, (m) => { got.tilt = Number(m[1]); });
  if (has('across')) {
    take(/(\d+)\s*(?:bars?|rails?)?\s*(?:across|horizontal(?:ly)?)(?: bars?| rails?)?/, (m) => { got.across = Number(m[1]); });
    take(/(\d+)\s*(?:bars?|uprights?)?\s*(?:down|vertical(?:ly)?|upright)s?(?: bars?)?/, (m) => { got.down = Number(m[1]); });
  }
  if (has('head')) take(/(?:no|without)(?: a)? head ?board/, () => { got.head = 0; }) || take(/with (?:a )?head ?board/, () => { got.head = from.head || 1000; });
  if (has('shape')) {
    if (/\b(round|circular|circle|discs?|disks?|flanges?|diameter)\b/.test(text)) got.shape = 1;
    else if (/\b(square|rectang\w+)\b/.test(text) && from.shape) got.shape = 0;
    take(/(?:rounded corners?|corners? rounded|radius)\s*(?:of|at)?\s*(\d+)(?:mm)?/, (m) => { got.corner = Number(m[1]); }) || take(/(\d+)mm\s*(?:corner )?radius/, (m) => { got.corner = Number(m[1]); }) || take(/rounded corners?|round corners?/, () => { got.corner = 10; if (got.shape === 1) delete got.shape; });
    take(new RegExp(`${NUM}${UNIT}\\s*(?:in )?(?:diameter|dia|across|round)`), (m) => { got.length = Number(m[1]) * (m[2] ? unitScale[m[2]] : 1); });
  }
  if (has('rails')) take(/(\d+)\s*(?:cross|middle|support) (?:rails?|bars?|supports?)/, (m) => { got.rails = Number(m[1]); });
  if (has('joint')) { if (/mitred?|mitered?|45 ?(?:degrees?)? corners?/.test(text)) got.joint = 1; else if (/square corners?|butt/.test(text)) got.joint = 0; }
  if (has('corner') && !has('shape')) take(/(?:rounded corners?|corners? rounded|radius)\s*(?:of|at|to)?\s*(\d+)(?:mm)?/, (m) => { got.corner = Number(m[1]); }) || take(/(\d+)mm\s*(?:corner |rounded )?(?:radius|corners?)/, (m) => { got.corner = Number(m[1]); }) || take(/round(?:ed)? (?:the )?corners?/, () => { got.corner = 50; });
  if (has('top')) {
    if (/frame only|no top|without (?:a )?top|just the frame/.test(text)) got.top = 0;
    else if (/(steel|metal|sheet)\s*top|top (?:in|of) (?:steel|metal)/.test(text)) got.top = 2;
    else if (/(wood|wooden|ply|plywood|board|timber)\s*top|top (?:in|of) (?:wood|ply)/.test(text)) got.top = 1;
    text = text.replace(/\d+mm (?=(?:steel|wood|ply)\w* top)/, ' ');
  }
  if (has('deck')) { if (/(steel|metal|sheet) (shel|deck)/.test(source) && /(steel|metal|sheet) (shelves|decks?)/.test(source)) got.deck = 2; else if (/(wood|wooden|ply|plywood|board) (shel|deck)/.test(source)) got.deck = 1; }

  // "200mm taller", "make it 100 shorter"
  const relative: [RegExp, NonNullable<Param['axis']>, number][] = [
    [/taller|higher/, 'height', 1], [/shorter|lower/, 'height', -1], [/wider|broader/, 'width', 1], [/narrower|slimmer/, 'width', -1], [/longer/, 'length', 1], [/deeper/, 'depth', 1], [/shallower/, 'depth', -1],
  ];
  const onAxis = (axis: NonNullable<Param['axis']>) => {
    const swap: Record<string, NonNullable<Param['axis']>[]> = { width: ['width', 'length'], length: ['length', 'width'], height: ['height'], depth: ['depth', 'width'] };
    return swap[axis].map((name) => model.params.find((param) => param.axis === name)).find(Boolean);
  };
  for (const [word, axis, way] of relative) {
    take(new RegExp(`(?:by )?${NUM}${UNIT}\\s*(?:${word.source})`), (m) => { const param = onAxis(axis); if (param) got[param.key] = from[param.key] + way * Number(m[1]) * (m[2] ? unitScale[m[2]] : 1); })
      || take(new RegExp(`(?:${word.source})\\s*by\\s*${NUM}${UNIT}`), (m) => { const param = onAxis(axis); if (param) got[param.key] = from[param.key] + way * Number(m[1]) * (m[2] ? unitScale[m[2]] : 1); });
  }

  // Named sizes: "3m wide", "height 750", "750 high"
  for (const axis of ['height', 'depth', 'length', 'width'] as const) {
    const names = axisWords[axis];
    const param = model.params.find((item) => item.axis === axis) ?? (axis === 'width' || axis === 'length' ? onAxis(axis) : undefined);
    if (!param || param.key in got) continue;
    const keep = (m: RegExpMatchArray) => { got[param.key] = toMm(m[1], m[2]); };
    take(new RegExp(`(?<![\\dx.])${NUM}${UNIT}\\s*(?:in )?(?:${names})\\b`), keep) || take(new RegExp(`(?<!\\d(?:mm|cm|m|ft|in)?\\s*)\\b(?:${names})\\s*(?:of|is|to|at|=|:)?\\s*${NUM}${UNIT}(?![\\dx.])`), keep);
  }

  // "Channel 100 x 50" is how it looks from the end.
  const ended = model.id === 'channel' && new RegExp(`(?<![\\dx.])${NUM}${UNIT}x${NUM}${UNIT}(?!x)`).test(text) && !('width' in got) ? ['width', 'sides'] : null;
  // "1200 x 600 x 750": in the order people say them for this part, skipping sizes already named.
  const open = (ended ?? model.order).filter((key) => !(key in got));
  take(new RegExp(`${NUM}${UNIT}(?:x${NUM}${UNIT})(?:x${NUM}${UNIT})?(?:x${NUM}${UNIT})?`), (m) => {
    const group: [string, string | undefined][] = [];
    for (let i = 1; i < 9; i += 2) if (m[i]) group.push([m[i], m[i + 1]]);
    const shared = [...group].reverse().find(([, unit]) => unit)?.[1];
    const small = !shared && group.every(([value]) => Number(value) <= 12);
    group.forEach(([value, unit], index) => {
      const feet = ['bed', 'guard'].includes(model.id) && small; // "a 6 by 6 bed" and "a 4 by 4 window" are in feet
      const size = Number(value) * unitScale[unit ?? (feet ? 'ft' : shared && !(shared === 'mm' && Number(value) < 5) && !(shared === 'm' && Number(value) > 12) ? shared : small ? 'm' : 'mm')];
      const key = open[index];
      // A small last number on a plate or bracket is its thickness.
      if (has('thickness') && size <= 25 && index === group.length - 1 && !('thickness' in got)) got.thickness = size;
      else if (key) got[key] = size;
    });
  });

  // A small size on its own next to a plate or bracket is its thickness: "200 x 150, 6mm".
  if (has('thickness') && !('thickness' in got)) take(new RegExp(`(?<![\\dx.])(\\d(?:\\.\\d+)?|1\\d|2[0-5])mm\\b`), (m) => { got.thickness = Number(m[1]); });

  // One size on its own: "a 3m gate". A square thing is that size both ways.
  const first = model.order.find((key) => !(key in got));
  if (first && (fresh || !Object.keys(got).length)) take(new RegExp(`(?<![\\dx.])${NUM}(mm|cm|m|ft|in)\\b`), (m) => { got[first] = toMm(m[1], m[2]); })
    || take(/(?<![\dx.-])(\d{3,5})(?=\s*(?:[;,.!?]|please|pls|$))/, (m) => { got[first] = Number(m[1]); }); // "gate 3000"
  const [one, two] = model.order;
  if (/\bsquare\b(?! ?(?:tube|pipe|corner|hollow|bar|section))/.test(source) && two && one in got && !(two in got)) got[two] = got[one];
  return got;
}

function readUnits(model: Model, text: string): number | null {
  const noun = `(?:${model.words.source.replace(/\\b/g, '')})`;
  const match = text.match(/\b(\d+)\s*(?:pieces|pcs|units|sets|nos?|of (?:them|these|it|this)|off)\b/) ?? text.match(/\b(?:quantity|qty|make)\s*(?:of|is|to|:)?\s*(\d+)\b(?!\s*(?:mm|cm|m|ft|in|x|\d|shel|door|hole|high|wide|long|tall|deep))/)
    ?? text.match(new RegExp(`(?<![\\dx.])(\\d+)\\s+(?:(?!\\d|holes?|shel|doors?)[a-z-]+\\s+){0,3}?${noun}`));
  // "5 shelves" is how many shelves it has, not how many of it.
  const value = match && !/shel(f|ves)$/.test(match[0].replace(/book ?shel(f|ves)$/, '')) ? Number(match[1]) : NaN;
  return Number.isInteger(value) && value >= 1 ? value : null;
}

const says = {
  wood: /\b(wood|wooden|ply|plywood|timber|hardwood|softwood|mdf|hdf)\b/,
  steel: /\b(steel|metal|iron|metallic)\b/,
  other: /\b(marble|quartz|glass|plastic|acrylic|concrete)\b/,
};

// Frames, gates and plates are drawn in steel, cabinets in board. Asked for in anything else, the team takes it.
function madeOf(model: Model, clean: string) {
  if (says.other.test(clean)) return false;
  if (Object.keys(madeIn(model, clean)).length) return true;
  if (model.id === 'cabinet') return !says.steel.test(clean);
  const parts = clean.replace(/\b(wood|wooden|ply|plywood|timber|board|mdf)\s+(top|shel(f|ves)|deck)/g, '');
  return says.steel.test(clean) || !says.wood.test(parts);
}

// "Stainless gate", "table with a granite top", "hardwood railing": which part of it that means depends on what it is.
function madeIn(model: Model, clean: string): Made {
  const made: Made = {};
  const framed = choices(model.id, 'steel');
  const boarded = ['table', 'rack', 'cabinet', 'bed'].includes(model.id);
  const metal = /\bstainless\b/.test(clean) ? 'stainless' : /\balumini?um\b/.test(clean) ? 'aluminium' : /\bbrass\b/.test(clean) ? 'brass' : /\bcopper\b/.test(clean) ? 'copper' : null;
  const wood = (/\b(mahogany|iroko|teak|oak|walnut|ebony|pine|bamboo)\b/.exec(clean)?.[1] ?? 'hardwood') as Stuff;
  if (metal && framed.includes(metal) && model.id !== 'cabinet') made.steel = metal;
  const board = /\bgranite\b/.test(clean) ? 'granite' : /\b(ply|plywood)\b/.test(clean) ? 'plywood' : /\bmarble\b/.test(clean) ? 'marble' : /\bquartz\b/.test(clean) ? 'quartz' : /\bmdf\b/.test(clean) ? 'mdf' : /\bglass\b/.test(clean) ? 'glass' : /\b(acrylic|perspex)\b/.test(clean) ? 'acrylic' : wood !== 'hardwood' || /\b(hardwood|solid wood)\b/.test(clean) ? wood : null;
  if (board && boarded && choices(model.id, 'wood').includes(board)) made.wood = board;
  if (board && model.id === 'plate') made.steel = board;
  if (!boarded && model.id !== 'plate' && (wood !== 'hardwood' || /\b(hardwood|wood|wooden|timber)\b/.test(clean)) && framed.includes(wood)) made.steel = wood;
  // A wooden table is wood all through. A table with a wooden top is not.
  if (['table', 'bed'].includes(model.id) && /\b(wooden|timber|hardwood)\b(?! (?:top|shel|slat|board))/.test(clean) && !says.steel.test(clean)) { made.steel = wood; made.wood = wood; }
  if (/\b(hardwood|wood|wooden|timber|mahogany|iroko|teak|oak|walnut|ebony|pine|bamboo) (frame|legs?)\b/.test(clean) && framed.includes(wood)) made.steel = wood;
  return made;
}

const loadIn = (clean: string) => { const m = clean.match(/(\d+(?:\.\d+)?)\s*(kg|kilos?|kilograms?|tonnes?|tons?)\b/); return m ? Number(m[1]) * (/^t/.test(m[2]) ? 1000 : 1) : null; };

function nameModel(text: string): Model | undefined {
  const clean = tidy(text);
  const model = findNamed(clean);
  return model && madeOf(model, clean) ? model : undefined;
}

function findNamed(clean: string): Model | undefined {
  // The part named first wins, so "table with a shelf" is a table. "Shelf bracket" is still a bracket.
  if (/bracket/.test(clean)) return findModel('bracket');
  if (/\b(steel|metal|iron)\b/.test(clean) && /\bshel(f|ves|ving)\b/.test(clean) && !/\b(wood|ply|book)/.test(clean)) return findModel('rack');
  const found = models.map((model) => ({ model, at: clean.search(model.words) })).filter((item) => item.at >= 0);
  if (!found.length && /\bwindows?\b/.test(clean)) return findModel('guard');
  const best = found.sort((a, b) => a.at - b.at)[0]?.model;
  // "Plate", "sheet" and "frame" are said about other things too, so anything else named wins over those.
  return found.find(({ model }) => model.id !== 'plate' && model.id !== 'frame')?.model ?? best;
}

// Words that belong to the drawing we already have, not to a new part.
const partOfDrawing: Record<string, string[]> = { cabinet: ['plate', 'frame'], rack: ['cabinet', 'plate', 'frame'], table: ['cabinet', 'plate', 'frame'], gate: ['guard', 'plate', 'frame'], guard: ['plate', 'frame'], railing: ['guard', 'plate', 'frame'], bracket: ['cabinet', 'plate'], box: ['plate'], plate: [], channel: ['plate'], bed: ['plate', 'frame'], tank: ['plate', 'frame', 'table'], solar: ['plate', 'frame'], frame: ['plate'] };

// "with 3 diamonds", "add a star at the top", "cut a circle 60mm in the middle"
type Extra = { shape: ShapeName; count: number; cut: boolean; upright?: boolean; bar?: boolean; size?: number; place: string };
const shapeWords: [RegExp, ShapeName][] = [[/circles?|rings?/, 'circle'], [/diamonds?|lozenges?/, 'diamond'], [/triangles?/, 'triangle'], [/hexagons?/, 'hexagon'], [/stars?/, 'star'], [/hearts?/, 'heart'], [/crosses|cross(?! ?(?:rails?|bars?))/, 'cross'], [/arch(?:es)?/, 'arch'], [/moons?|crescents?/, 'moon'], [/leaf|leaves/, 'leaf'], [/flowers?/, 'flower'], [/c[- ]?scrolls?/, 'curl'], [/s?[- ]?scrolls?/, 'scroll'], [/waves?/, 'wave'], [/spears?|spikes?/, 'spear'], [/squares?|rectangles?|slots?/, 'square']];
function takeExtras(clean: string, current: Spec | null): { rest: string; extras: Extra[]; drop: string | null } {
  let rest = clean;
  const extras: Extra[] = [];
  let drop: string | null = null;
  rest = rest.replace(/(?:remove|delete|take (?:out|off|away))\s+(?:the |all (?:the )?)?((?:[a-z]+ ){0,2}?(?:rails?|stretchers?|bars?|legs?|posts?|braces?|top|back|doors?|slats?|uprights?|frame sides?|sides?))\b/, (_, name) => { if (/shel/.test(name)) return _; drop = name.trim(); return ' '; });
  for (const [word, shape] of shapeWords) {
    const leaf = shape === 'leaf' ? '(?<!(?:2|1|single|double|two|one) )' : '';
    rest = rest.replace(new RegExp(`((?:add|with|put|plus|and|cut(?: out)?|draw)\\s+)(?:(an?|\\d+)\\s+)?(?:(\\d+(?:\\.\\d+)?)(mm|cm|m|in)?\\s+)?${leaf}(?:${word.source})(?: shapes?)?(?:\\s+(?:of )?(\\d+(?:\\.\\d+)?)(mm|cm|m|in)?(?: (?:wide|big|across))?)?((?: cut)? ?(?:out )?(?:(?:in|at|on|to|near) (?:the )?)?(top|middle|centre|center|bottom|left|right)?)`), (whole, verb, many, a, au, b, bu, _tail, place) => {
      if (shape === 'square' && !/cut|add/.test(verb)) return whole;
      // "with scrolls 4m wide" is about the gate, not the scrolls.
      const long = !a && b && Number(b) * (bu ? unitScale[bu] : Number(b) <= 12 ? 1000 : 1) > 600;
      const value = a ?? (long ? undefined : b);
      extras.push({ shape, count: Math.min(20, Number(many) || 1), cut: /cut/.test(whole), size: value ? Number(value) * unitScale[(a ? au : bu) ?? 'mm'] : undefined, place: place ?? '' });
      return long ? ` ${b}${bu ?? ''} wide ` : ' ';
    });
  }
  // More bars, once there is something to put them in.
  if (current) rest = rest.replace(/add\s+(?:(an?|\d+)\s+)?(?:more |another |extra )?(upright|vertical|cross|horizontal)\s*(?:bars?|rails?|tubes?)?/, (_, many, way) => { extras.push({ shape: 'square', bar: true, upright: /up|vert/.test(way), count: Math.min(20, Number(many) || 1), cut: false, place: '' }); return ' '; });
  return { rest, extras, drop };
}

function applyExtras(spec: Spec, extras: Extra[], drop: string | null): Spec {
  const model = findModel(spec.model)!;
  let edits = spec.edits ?? {};
  const show = () => draw(model, spec.sizes, 1, spec.holes, edits);
  if (drop) {
    const name = drop.replace(/s$/, '');
    edits = remove(edits, show().parts.filter((part) => part.label.toLowerCase().includes(name)).map((part) => part.id));
  }
  for (const extra of extras) {
    const drawing = show();
    const view = ['table', 'plate'].includes(model.id) ? 'top' : 'front';
    const whole = wholeRect(drawing, view);
    for (let n = 0; n < extra.count; n += 1) {
      const along = (n + 1) / (extra.count + 1);
      const x = whole.x + whole.w * (extra.count === 1 ? { left: 0.25, right: 0.75 }[extra.place] ?? 0.5 : along);
      const y = whole.y + whole.h * ({ top: 0.8, bottom: 0.2 }[extra.place] ?? 0.5);
      const cut = extra.cut || ['plate', 'cabinet'].includes(model.id) || (model.id === 'table' && !extra.bar);
      const spot = extra.bar && !extra.upright ? { x: whole.x + whole.w / 2, y: whole.y + whole.h * along } : { x, y };
      const added = addThing(edits, show(), view, extra.bar ? { type: 'bar', upright: Boolean(extra.upright) } : { type: 'shape', shape: extra.shape, cut }, spot);
      edits = added.edits;
      const made = edits.items!.find((item) => item.id === added.ids[0])!;
      if (extra.size && made.type === 'shape') edits = setItem(edits, made.id, { w: extra.size, h: Math.round((extra.size * made.h) / made.w) });
    }
  }
  return hasEdits(edits) ? { ...spec, edits } : spec;
}

// "with a 20mm hole in the middle", "4 holes of 9mm at the corners", "a pocket 40 x 30, 10 deep"
type Said = { kind: 'hole' | 'pocket' | 'slot'; many: number; w: number; h: number; d: number; corners: boolean };
function takeHoles(text: string): [string, Said[]] {
  const out: Said[] = [];
  const size = '(\\d+(?:\\.\\d+)?)(mm|cm|in)?';
  const deep = `(?:[ ,]+${size}\\s*deep)?`;
  const place = '((?:[ ,]+(?:drilled )?(?:in|at|near|on) (?:the |each |every )?(?:four |4 )?(?:middle|centre|center|corners?))?)';
  const mm = (n: string | undefined, unit: string | undefined) => (n ? Number(n) * (unit ? unitScale[unit] : 1) : 0);
  const cut = (pattern: string, keep: (m: string[]) => Said) => { text = text.replace(new RegExp(pattern, 'g'), (...m) => { out.push(keep(m as string[])); return ' ; '; }); };
  const many = (n: string | undefined) => Math.min(8, Number(n) || 1);
  cut(`(?:with |and |, ?)*(?:(\\d+|an?) )?(pocket|slot)s?,? (?:of )?${size}x${size}${deep}${place}`, (m) => ({ kind: m[2] as Said['kind'], many: many(m[1]), w: mm(m[3], m[4] || m[6]), h: mm(m[5], m[6]), d: mm(m[7], m[8]), corners: /corner/.test(m[9]) }));
  cut(`(?:with |and |, ?)*(\\d+|an?) (?:bolt )?holes?,? (?:of |at )?(?:m)?${size}${deep}${place}`, (m) => ({ kind: 'hole', many: many(m[1]), w: mm(m[2], m[3]), h: 0, d: mm(m[4], m[5]), corners: /corner/.test(m[6]) }));
  // How many, with nothing said about how big: a usual one, to change after.
  cut(`(?:with |and |, ?)*(?<![\\dm.x])(\\d+|an?) (?:bolt |fixing |screw |drilled )?holes?(?! ?(?:of|at|for)? ?m?\\d)(?: through)?${place}`, (m) => ({ kind: 'hole', many: many(m[1]), w: 10, h: 0, d: 0, corners: /corner/.test(m[2] ?? '') }));
  cut(`(?:with |and |, ?)*(?:(\\d+|an?)(?: ?x ?| ))?(?:m)?${size} (?:bolt )?holes?(?: through)?${deep}${place}`, (m) => ({ kind: 'hole', many: many(m[1]), w: mm(m[2], m[3]), h: 0, d: mm(m[4], m[5]), corners: /corner/.test(m[6]) }));
  return [text, out.filter((one) => one.w >= 1)];
}
function workedInto(edits: Edits, said: Said[]): Edits {
  return { ...edits, items: edits.items?.map((item) => {
    if (item.type !== 'form' || item.form !== 'block') return item;
    let block: FormItem = item;
    for (const one of said) {
      const { w, h } = sideSize(block.p, 'top');
      const bit = { ...newBit(block, 'top', one.kind), w: one.w, h: one.h || one.w, ...(one.kind === 'hole' || one.d ? { d: one.d } : {}) };
      if (one.corners || one.many === 4) { const list = [...bitsOf(block), bit]; block = { ...block, cuts: atCorners({ ...block, cuts: list }, bit.id) }; continue; }
      // More than one goes in a row along the longer way.
      for (let i = 0; i < one.many; i += 1) { const off = ((i + 1) / (one.many + 1) - 0.5) * Math.max(w, h); block = { ...block, cuts: [...bitsOf(block), { ...bit, id: `c${bitsOf(block).length + 1}`, x: w >= h ? Math.round(off) : 0, y: w >= h ? 0 : Math.round(off) }] }; }
    }
    return block;
  }) };
}

// A board that curves because of the cuts in it: "plywood that bends to 200mm", "living hinge in 3mm ply, 400 long".
function flexFrom(text: string): Reading | null {
  const clean = tidy(text);
  const woods = '(?:plywood|ply|mdf|acrylic|board|wood|wooden|sheet|panel)';
  if (!new RegExp(`\\bliving hinges?\\b|\\bkerf(?:ed)?\\b|\\b(?:bendy|flexible|bendable|curved|flexing) (?:\\d+(?:\\.\\d+)?mm )?${woods}\\b|\\b${woods}(?: \\w+)? (?:that|which|to) (?:can )?(?:bends?|curves?|flex(?:es)?)\\b`).test(clean)) return null;
  if (/\b(table|desk|shelf|shelves|bench|chair|bed|gate|handrail)\b/.test(clean)) return null;
  let rest = clean;
  const take = (words: RegExp) => { const found = words.exec(rest); if (found) rest = rest.replace(found[0], ' ; '); return found; };
  const mm = (n: string, unit?: string) => Number(n) * (unit ? unitScale[unit] : 1);
  const named = /\b(plywood|ply|mdf|acrylic|stainless|aluminium|aluminum|brass|copper|steel)\b/.exec(clean)?.[1];
  const m = (named === 'ply' || !named ? 'plywood' : named === 'aluminum' ? 'aluminium' : named) as Stuff;
  const deg = take(/(\d+)\s*(?:degrees?|deg|°)/)?.[1] ?? (take(/\bhalf (?:a )?(?:circle|round)\b|\bu shape\b/) ? '180' : '90');
  const round = take(new RegExp(`${NUM}${UNIT}\\s*(?:bend |inside )?radius|radius (?:of |to )?${NUM}${UNIT}`));
  const across = round ? null : take(new RegExp(`(?:bends?|curves?|flex(?:es)?) (?:to|round|around) (?:a )?${NUM}${UNIT}|${NUM}${UNIT}\\s*(?:inside|across|diameter)`));
  const thin = take(new RegExp(`${NUM}mm\\s*(?:thick|ply|plywood|mdf|acrylic|steel|board|sheet)\\b`)) ?? take(new RegExp(`(?<![\\dx.])(\\d(?:\\.\\d+)?|1[0-9])mm\\b`));
  const long = take(new RegExp(`${NUM}${UNIT}\\s*(?:long|length|wide|width)`));
  const pair = take(new RegExp(`(?<![\\dx.])${NUM}${UNIT}x${NUM}${UNIT}`));
  const t = sheetFor(m, Math.min(18, Number(thin?.[1] ?? 6)));
  const d = Math.min(6000, Math.max(5, round ? 2 * mm(round[1] ?? round[3], round[2] ?? round[4]) : across ? mm(across[1] ?? across[3], across[2] ?? across[4]) : 200));
  const turn = Math.min(350, Math.max(5, Number(deg)));
  const arc = ((d + t) * turn * Math.PI) / 360;
  const whole = pair ? mm(pair[1], pair[2]) : arc + 200;
  const flat = Math.max(0, Math.round((whole - arc) / 2));
  const item = newForm('flex', 'front', 0, 0, 0, { m, p: { d, deg: turn, long: Math.min(3000, Math.max(20, pair ? mm(pair[3], pair[4]) : long ? mm(long[1], long[2]) : 300)), a: Math.min(3000, flat), b: Math.min(3000, flat), t } }) as Omit<FormItem, 'id'>;
  const units = /\b(\d+)\s*(?:pieces|pcs|units|sets|of (?:them|these))\b/.exec(clean);
  const own = { ...item, id: '+1', x: item.w / 2, y: item.h / 2, z: item.t / 2 } as Item;
  return { kind: 'drawn', limited: [], notes: [], spec: { model: 'own', sizes: startSizes(findModel('own')!), units: Math.min(500, Math.max(1, Number(units?.[1] ?? 1))), name: 'Curved board', edits: { items: [own], more: { names: { '+1': 'Curved board' } } } } };
}

// "with a gyroid inside", "lattice core", "3D printed": what goes inside a solid piece, and what that means it is made of.
function printed(item: Item, text: string): Item {
  if (item.type !== 'form' || (item.form !== 'block' && item.form !== 'free') || item.p.t || item.p.layer) return item;
  const inside = /\b(?:lattice|gyroid|struts?|honeycomb|infill)\b/.exec(text)?.[0];
  if (!inside && !/\b3d ?print(?:ed)?\b/.test(text)) return item;
  const metal = /\b(stainless|alumini?um|steel|titanium)\b/.exec(text)?.[1];
  const m: Stuff = !metal || metal === 'titanium' ? 'printed' : metal === 'steel' || metal === 'stainless' ? metal : 'aluminium';
  return { ...item, m, ...(inside ? { core: coreFor([item.w, item.h, item.t], m, /^strut/.test(inside) ? 'struts' : 'gyroid') } : {}) };
}

// Freeform things people ask for by name. The first thing named is what they want, so "gate with a handle" is still a gate.
function freeFrom(text: string): Reading | null {
  const clean = tidy(text);
  const head = clean.split(/ with | and | for |,/)[0];
  const start: FreeStart | null = /\b(lamp ?shades?|vases?|(?:flower|plant) ?pots?|(?:round|curved|freeform) planters?)\b/.test(head) ? 'planter' : /\b(?:curved|freeform|layered|drum|pedestal|solid) (?:\w+ )?stools?\b/.test(head) ? 'stool' : /\bducts?\b|\bsquare to round\b/.test(head) ? 'duct' : /\bknobs?\b/.test(head) ? 'knob' : /\b(?:handles?|hand ?grips?|(?:door|drawer|cabinet|cupboard) pulls?)\b/.test(head) && !/\b(?:hammer|tool|saw) /.test(head) ? 'handle' : /\b(?:table|chair|sofa|bed|desk|bench|furniture|cabinet|stool|curved|tapered|turned) legs?\b/.test(head) ? 'leg' : /\b(?:free ?form|organic|sculpted) (?:shape|part|piece|form|solid)s?\b|^free ?form\b/.test(head) ? 'plain' : null;
  if (!start) return null;
  let rest = clean;
  const mm = (n: string, unit?: string) => Number(n) * (unit ? unitScale[unit] : 1);
  const layer = new RegExp(`${NUM}mm (?:\\w+ ){0,2}layers?\\b|\\blayers?\\b(?:.*?${NUM}mm)?`).exec(rest);
  if (layer) rest = rest.replace(layer[0], ' ; ');
  const said = (words: string) => { const found = new RegExp(`${NUM}${UNIT}\\s*(?:${words})\\b|\\b(?:${words})\\s*(?:of|is|to|at)?\\s*${NUM}${UNIT}(?![\\dx])`).exec(rest); if (!found) return undefined; rest = rest.replace(found[0], ' ; '); return mm(found[1] ?? found[3], found[2] ?? found[4]); };
  let long = said('long|length|high|height|tall');
  const ends = start === 'duct' ? new RegExp(`${NUM}x${NUM}(?:mm)? to ${NUM}(?:x${NUM})?`).exec(rest) : null;
  if (ends) rest = rest.replace(ends[0], ' ; ');
  let across = said('across|diameter|dia|wide|width');
  const spare = new RegExp(`(?<![\\dx.])${NUM}(mm|cm|m|ft|in)\\b`).exec(rest);
  if (spare) { if (long === undefined && start !== 'knob') long = mm(spare[1], spare[2]); else if (across === undefined) across = mm(spare[1], spare[2]); }
  if (/\b(vases?|pots?)\b/.test(head) && across === undefined && long !== undefined) across = long * 0.65;
  const fit = (n: number | undefined, least: number, most: number) => (n === undefined ? undefined : Math.min(most, Math.max(least, n)));
  const shaped = /\b(?:dished|scooped|hollowed|sculpted|comfortable|contoured) (?:seat|top)\b|\b(?:seat|top) (?:that is )?(?:dished|scooped)\b/.test(clean);
  const grips = /\b(?:finger|ergonomic|contoured) ?(?:grips?|grooves?|handles?)?\b/.test(clean) && start === 'handle';
  const flutes = start === 'knob' ? /\b(\d+) (?:flutes|grooves|dents|scallops)\b|\b(?:fluted|scalloped|grooved)\b/.exec(clean) : null;
  if (flutes) rest = rest.replace(flutes[0], ' ; ');
  const wood = /\b(granite|marble|hardwood|mahogany|iroko|teak|oak|walnut|ebony|pine|bamboo|plywood|ply|mdf|acrylic|copper|brass|stainless|aluminium|aluminum|steel)\b/.exec(clean)?.[1];
  const m = (wood === 'ply' ? 'plywood' : wood === 'aluminum' ? 'aluminium' : wood ?? (/\b(wood|wooden|timber)\b/.test(clean) ? 'hardwood' : undefined)) as Stuff | undefined;
  const item = newFree(start, 0, 0, { ...(across ? { across: fit(across, 10, 2000) } : {}), ...(long ? { long: fit(long, 15, 3000) } : {}) }, m) as FormItem;
  let { ribs, p } = item as { ribs: Rib[]; p: FormItem['p'] };
  if (ends) { const [, w, h, w2, h2] = ends; ribs = ribs.map((rib, i) => (i === 2 ? { ...rib, w: Number(w2), h: Number(h2 ?? w2), k: h2 ? 1 : 0 } : { ...rib, w: Number(w) * (i ? 0.92 : 1), h: Number(h) })); }
  if (/\bshades?\b/.test(head)) p = { ...p, base: 0, t: 15 };
  const sheet = stuff[item.m ?? 'steel'].sheet;
  const nearest = (n: number) => (sheet.length ? sheet.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a)) : n);
  if (layer) p = { ...p, layer: nearest(Number(layer[1] ?? layer[2]) || p.layer || 18) }; else if (p.layer) p = { ...p, layer: nearest(p.layer) };
  if (p.layer && !(start === 'planter' || start === 'stool')) p = { ...p, way: bestWay(ribs, p, p.layer) };
  const slim = Math.min(...ribs.map((rib) => Math.min(rib.w, rib.h)));
  const last = ribs[ribs.length - 1];
  const pulls: Pull[] = [
    ...(shaped ? [{ id: 'p1', on: 'end' as const, at: [0, 0] as [number, number], d: -Math.min(14, Math.round(Math.min(last.w, last.h) * 0.05)), r: Math.round(Math.min(last.w, last.h) * 0.44) }] : []),
    ...(grips ? [0.3, 0.43, 0.57, 0.7].map((s, i) => ({ id: `p${i + 1}`, on: 'side' as const, at: [s, 90] as [number, number], d: -Math.min(3, slim * 0.16), r: Math.round(ribs[last === ribs[0] ? 0 : ribs.length - 1].at[1] * 0.07) })) : []),
    ...(flutes ? [{ id: 'p1', on: 'side' as const, at: [0.72, 0] as [number, number], d: -Math.round(last.w * 0.05 * 10) / 10, r: Math.round(last.w * 0.18 * 10) / 10, f: 0.2, n: Math.min(16, Math.max(3, Number(flutes[1] ?? 8))) }] : []),
  ];
  const done = settled({ ...item, ribs, ...(pulls.length ? { pulls } : {}), p });
  const edits: Edits = { items: [printed({ ...done, id: '+1', x: done.w / 2, y: done.h / 2, z: done.t / 2 } as Item, clean)] };
  const units = /\b(\d+)\s*(?:pieces|pcs|units|sets|of (?:them|these))\b|^\s*(\d+)\s+(?!mm)[a-z]/.exec(clean);
  const name = /\bshades?\b/.test(head) ? 'Lampshade' : /\bvases?\b/.test(head) ? 'Vase' : freeStarts[start].name;
  return { kind: 'drawn', limited: [], notes: [], spec: { model: 'own', sizes: startSizes(findModel('own')!), units: Math.min(500, Math.max(1, Number(units?.[1] ?? units?.[2] ?? 1))), name, edits: { ...edits, more: { names: { '+1': name } } } } };
}

// Something from the ready designs, with any of its named sizes that were said.
function kitFrom(text: string): Reading | null {
  const clean = tidy(text);
  const kit = kits.find((one) => one.words.test(clean));
  if (!kit) return null;
  const got: Record<string, number> = {};
  let holesSaid: Said[] = [];
  let rest = clean;
  if (kit.id === 'block' || kit.id === 'shaft') [rest, holesSaid] = takeHoles(rest);
  // A cube is said with one size. A round bar is said by how long it is, and by how far across even in the words "50mm round".
  if (kit.id === 'block' && /\bcubes?\b/.test(rest)) rest = rest.replace(new RegExp(`(?<![\\dx.])${NUM}(mm|cm|m|in)?(?![\\d.x]| ?(?:pieces|pcs))`), '$1$2x$1$2x$1$2');
  if (kit.id === 'block') rest = rest.replace(/\bthick(?:ness)?\b/g, 'high');
  if (kit.id === 'shaft') rest = rest.replace(/\blength\b/g, 'height').replace(/\blong\b/g, 'high').replace(new RegExp(`${NUM}${UNIT} round\\b`), '$1$2 across');
  const size = (n: string, unit?: string) => (unit ? Number(n) * unitScale[unit] : Number(n) <= 12 && Number.isInteger(Number(n)) ? Number(n) : Number(n));
  for (const key of Object.keys(kit.vars).sort((a, b) => b.length - a.length)) {
    const said = { thickness: 'thick(?:ness)?', width: 'wide|width', depth: 'deep|depth', height: 'high|height|tall', across: 'across|diameter|dia' }[key] ?? sayVar(key).toLowerCase();
    const found = new RegExp(`${NUM}${UNIT}\\s*(?:${said})\\b|\\b(?:${said})\\s*(?:of|is|to|at|=)?\\s*${NUM}${UNIT}(?![\\dx])`).exec(rest);
    if (found) { got[key] = size(found[1] ?? found[3], found[2] ?? found[4]); rest = rest.replace(found[0], ' ; '); }
  }
  const open = kit.order.filter((key) => !(key in got));
  const run = new RegExp(`${NUM}${UNIT}x${NUM}${UNIT}(?:x${NUM}${UNIT})?`).exec(rest);
  if (run) { const unit = run[6] ?? run[4] ?? run[2]; [[run[1], run[2]], [run[3], run[4]], [run[5], run[6]]].forEach(([n, own], i) => { if (n && open[i]) got[open[i]] = size(n, own ?? unit); }); }
  else { const one = new RegExp(`(?<![\\dx.])${NUM}(mm|cm|m|ft|in)\\b`).exec(rest); if (one && open[0]) got[open[0]] = size(one[1], one[2]); }
  const made = kitEdits(kit, Object.fromEntries(Object.entries(got).filter(([, n]) => n > 0 && n <= 6000)));
  if (kit.id === 'block' || kit.id === 'shaft') { made.edits = workedInto(made.edits, holesSaid); const m = /\b(granite|marble|hardwood|mahogany|iroko|teak|oak|walnut|ebony|pine|bamboo|copper|acrylic)\b/.exec(clean)?.[1] ?? (/\b(wood|wooden|timber)\b/.test(clean) ? 'hardwood' : null); if (m) made.edits = { ...made.edits, items: made.edits.items?.map((item) => ({ ...item, m: m as Stuff })) }; }
  made.edits = { ...made.edits, items: made.edits.items?.map((item) => printed(item, clean)) };
  const metal = /\bstainless\b/.test(clean) ? 'stainless' : /\balumini?um\b/.test(clean) ? 'aluminium' : /\bbrass\b/.test(clean) ? 'brass' : /\b(mild )?steel\b/.test(clean) ? 'steel' : null;
  const units = /\b(\d+)\s*(?:pieces|pcs|units|sets|of (?:them|these))\b|^\s*(\d+)\s+(?!mm)[a-z]/.exec(clean);
  return { kind: 'drawn', limited: [], notes: [], spec: { model: 'own', sizes: made.sizes, units: Math.min(500, Math.max(1, Number(units?.[1] ?? units?.[2] ?? 1))), name: made.name, edits: { ...made.edits, ...(metal ? { made: metal === 'steel' ? {} : { steel: metal } } : {}) } } };
}

// What it is to be made of, when that was said.
const metalIn = (clean: string): Stuff | undefined => (/\bstainless\b/.test(clean) ? 'stainless' : /\balumini?um\b/.test(clean) ? 'aluminium' : /\bbrass|bronze\b/.test(clean) ? 'brass' : /\bcopper\b/.test(clean) ? 'copper' : /\b(?:mild steel|steel|iron)\b(?! top)/.test(clean) ? 'steel' : undefined);
const woodIn = (clean: string): Stuff | undefined => (/\b(mahogany|iroko|teak|oak|walnut|ebony|pine|bamboo|plywood|mdf|hardwood)\b/.exec(clean)?.[1] ?? (/\bply\b/.test(clean) ? 'plywood' : /\b(?:wood|wooden|timber)\b/.test(clean) ? 'hardwood' : undefined)) as Stuff | undefined;
const stoneIn = (clean: string) => /\b(marble|quartz|granite)\b/.exec(clean)?.[1] as Stuff | undefined;
const boardy = new Set<Stuff>(['plywood', 'mdf', 'hardwood', 'mahogany', 'iroko', 'teak', 'oak', 'walnut', 'ebony', 'pine', 'bamboo']);
const inWood = (edits: Edits, wood: Stuff): Edits => ({ ...edits, items: edits.items?.map((item) => (item.m && (boardy.has(wood) ? boardy.has(item.m) : item.m === 'granite') ? { ...item, m: wood } : item)) });

const runs = new Set(['fence', 'barrier', 'trough', 'cabletray', 'ductpiece', 'conveyor', 'trellis', 'screen', 'grating', 'gondola', 'worktop', 'scaffold']);
// The plain table and shelf have no wheels or drawers of their own, so asked for with those they come from the book.
const fuller: Record<string, string> = { table: 'worktable', cabinet: 'bookcase' };
function bySense(clean: string) {
  const model = nameModel(clean);
  const other = model && fuller[model.id] ? recipeOf(fuller[model.id])! : undefined;
  const plain = findRecipe(clean);
  if (other && !plain?.whole && extrasSaid(other, clean).some((one) => one === 'wheels' || one === 'drawers')) return { recipe: other, said: {}, name: model!.id === 'table' ? 'table' : 'shelf', words: ['table'], whole: true };
  const meant = plain?.whole || (model && !['table', 'cabinet', 'frame', 'plate', 'box'].includes(model.id)) ? null : forSomething(clean);
  if (meant?.whole) return meant;
  // A longer name once its spelling is put right: "chiken cage" is more than a cage.
  const right = respelt(clean, near);
  const better = right === clean ? null : findRecipe(right);
  return better?.whole && better.words.length > (plain?.words.length ?? 1) ? better : meant ?? plain;
}

// Something from the recipe book, by any of its names. whole: the name was all of what was asked for.
function bookFrom(text: string): { reading: Reading; whole: boolean; recipe: string } | null {
  const clean = tidy(text);
  const shaft = onShaft(clean);
  const found = shaft ? { recipe: recipeOf('drive')!, said: shaft, name: 'shaft', words: ['shaft'], whole: true } : bySense(clean);
  if (!found) return null;
  const { recipe } = found;
  // Its own name is taken out first, so "3 step ladder" is not three of them and "wine rack" is not a size.
  const { said, rest } = sizesSaid(recipe, shaft ? clean.replace(/\d+ (?=[a-z ]*(?:gear|pulley|sprocket|flywheel|coupling))/g, '') : clean);
  const sizes = { ...found.said, ...said };
  if (recipe.id === 'gear' && sizes.teeth && !sizes.across) sizes.across = 6 * (sizes.teeth + 2); // more teeth is a bigger gear, not smaller teeth
  const many = /\b(\d+)\s*(?:pieces|pcs|units|sets|of (?:them|these))\b/.exec(rest)?.[1] ?? /^\s*(?:(?:i|we|please|can|you|need|want|make|me|us|would|like|build|draw|get)\s+)*(\d{1,3})\s+(?!mm|cm|m\b|l\b|lt?rs?\b|lit|kg|kilo|ton|inch|foot|feet)[a-z]/.exec(rest)?.[1];
  // Longer than one can be made: so many of them, end to end.
  const run = Object.keys(recipe.sizes)[0]; const { start, max } = recipe.sizes[run];
  const lots = runs.has(recipe.id) && !many && sizes[run] > max ? Math.min(500, Math.ceil(sizes[run] / start)) : 0;
  if (lots) { sizes[run] = Math.round(sizes[run] / lots); said[run] = sizes[run]; }
  const made = design(recipe, sizes, extrasSaid(recipe, clean), metalIn(clean) ? { steel: metalIn(clean)! } : undefined);
  const wood = woodIn(clean) ?? stoneIn(clean);
  const fit = fitted(recipe, sizes);
  const limited = Object.keys(said).filter((key) => Math.abs(fit[key] - said[key]) > Math.max(0.6, said[key] * 0.001)).map(sayVar);
  const name = found.name.length > 3 ? sayVar(found.name) : recipe.name;
  return { recipe: recipe.id, whole: found.whole, reading: { kind: 'drawn', limited, notes: [...(lots ? [`Drawn as ${lots} pieces to go end to end.`] : []), ...(recipe.start ? ['A first shape. Our team works out the rest with you.'] : []), ...made.without.map((one) => `Drawn without ${one}.`)], spec: { model: 'own', sizes: made.sizes, units: ['gears', 'pulleys', 'train'].includes(recipe.id) ? 1 : lots || Math.min(500, Math.max(1, Number(many ?? 1))), name, edits: wood ? inWood(made.edits, wood) : made.edits } } };
}

// "40 teeth", "make it 1.8m wide", "add wheels": a change to something drawn from the book.
function bookChange(text: string, current: Spec): Reading | null {
  const recipe = recipeIn(current.edits);
  if (!recipe) return null;
  const clean = tidy(text);
  const vars = { ...current.edits!.more!.vars };
  const was = Object.fromEntries(Object.entries(vars).map(([key, n]) => [key, Number(n)]));
  let rest = clean; const said: Sizes = {};
  for (const [words, keys, way] of [['taller|higher', ['height', 'length'], 1], ['shorter|lower', ['height', 'length'], -1], ['wider|broader|bigger', ['width', 'across', 'length'], 1], ['narrower|smaller', ['width', 'across', 'length'], -1], ['longer', ['length', 'width'], 1], ['deeper', ['depth'], 1], ['shallower', ['depth'], -1], ['thicker', ['thickness'], 1], ['thinner', ['thickness'], -1]] as const) {
    const m = new RegExp(`(?:by )?${NUM}${UNIT}\\s*(?:${words})\\b|\\b(?:${words})(?:\\s*by\\s*${NUM}${UNIT})?`).exec(rest); const key = keys.find((one) => one in recipe.sizes);
    if (m && key) { const n = m[1] ?? m[3]; said[key] = n ? was[key] + way * Number(n) * ((m[2] ?? m[4]) ? unitScale[(m[2] ?? m[4])!] : 1) : was[key] * (way > 0 ? 1.2 : 0.8); rest = rest.replace(m[0], ' ; '); }
  }
  for (const key of Object.keys(recipe.sizes).filter((one) => recipe.sizes[one].count)) { const name = key.replace(/^.*_/, '').replace(/teeth$/, '(?:teeth|tooth)').replace(/(?:s|es)$/, '(?:es|s)?').replace(/shelv\(\?:es\|s\)\?/, 'shel(?:f|ves)'); const m = new RegExp(`\\b(?:add|1 more|another|extra)\\s*(\\d+|an?|another)?\\s*(?:more |extra )?${name}\\b`).exec(rest) ?? new RegExp(`()\\b(?:remove|less|minus|take out)\\s*(\\d+|an?|1)?\\s*${name}\\b`).exec(rest); if (m) { const less = m[1] === ''; said[key] = was[key] + (less ? -1 : 1) * (Number(less ? m[2] : m[1]) || 1); rest = rest.replace(m[0], ' ; '); } }
  Object.assign(said, sizesSaid(recipe, rest).said);
  const off = /\b(?:remove|without|no|take off|take away)\b/.test(clean);
  const have = extrasIn(current.edits); const asked = extrasSaid(recipe, clean.replace(/\b(?:remove|without|no|take off|take away)\b/, 'with'));
  const with_ = off ? have.filter((one) => !asked.includes(one)) : [...new Set([...have, ...asked])];
  const [metal, wood] = [metalIn(clean), woodIn(clean)];
  if (!Object.keys(said).length && with_.join() === have.join() && !metal && !wood) return null;
  const fit = fitted(recipe, { ...was, ...said });
  const from = { recipe: recipe.id, ...(with_.length ? { with: with_.join() } : {}) };
  let edits = remade(current.edits, { ...current.edits!, ...(metal ? { made: { ...current.edits!.made, steel: metal } } : {}), more: { ...current.edits!.more, from, vars: { ...vars, ...Object.fromEntries(Object.keys(said).map((key) => [key, String(fit[key])])) } } });
  if (wood) edits = inWood(edits, wood);
  return { kind: 'drawn', limited: Object.keys(said).filter((key) => Math.abs(fit[key] - said[key]) > Math.max(0.6, said[key] * 0.001)).map(sayVar), notes: [], spec: { ...current, edits } };
}

// A length of steel on its own: "square tube 50x50x3 6m", "2 inch pipe 3m".
function lengthFrom(text: string): Reading | null {
  let clean = tidy(text);
  const kind = /\b(angle|flat bar|round bar|rod|square bar|channel|beam|pipe|tube|hollow section)s?\b/.exec(clean)?.[1];
  if (!kind || /\b(with|for|bracket|frame|stand|holes?|bent|bend)\b/.test(clean) || (kind === 'channel' && !/\bsteel channel\b/.test(clean))) return null;
  const family = { angle: 'angle', 'flat bar': 'flat', 'round bar': 'rod', rod: 'rod', 'square bar': 'bar', channel: 'channel', beam: 'beam', pipe: 'pipe', tube: /\bround\b/.test(clean) ? 'pipe' : 'tube', 'hollow section': 'tube' }[kind]!;
  if (kind === 'pipe' && /\bsquare\b/.test(clean)) return lengthFrom(text.replace(/pipes?/i, 'tube'));
  let long = 1000;
  clean = clean.replace(new RegExp(`(?<![\\dx.])${NUM}(m|ft)\\b|(?<![\\dx.])${NUM}(mm|cm)?\\s*long|(?<![\\dx.])(\\d{3,5})mm\\b`), (_, a, au, b, bu, c) => { long = a ? Number(a) * unitScale[au] : b ? toMm(b, bu) : Number(c); return ' '; });
  const inches = /\d(?:\.\d+)?in\b/.test(clean);
  const said = (/(\d+(?:\.\d+)?)(?:mm|in)?(?:x(\d+(?:\.\d+)?)(?:mm|in)?)?(?:x(\d+(?:\.\d+)?)(?:mm)?)?/.exec(clean) ?? []).slice(1).filter(Boolean).map((n, i) => Number(n) * (inches && i < 2 ? 25.4 : 1));
  if (family === 'tube' && said.length === 1) said.push(said[0]);
  // A pipe is called by its bore, so 2 inch pipe is 60mm outside.
  if (family === 'pipe' && inches && said.length === 1) { const bores: [number, number][] = [[0.5, 21.3], [0.75, 26.9], [1, 33.7], [1.25, 42.4], [1.5, 48.3], [2, 60.3], [2.5, 76.1], [3, 88.9]]; const by = said[0] / 25.4; said[0] = bores.reduce((best, one) => (Math.abs(one[0] - by) < Math.abs(best[0] - by) ? one : best))[1]; }
  const sizes = kinds[family].sizes;
  const start = { tube: 'tube-40x40x2', pipe: 'pipe-48.3x2.5', angle: 'angle-50x50x5', flat: 'flat-50x5', rod: 'rod-12', bar: 'bar-12', channel: 'channel-100x50x5', beam: 'beam-100x55x5' }[family]!;
  const off = (id: string) => id.split('-')[1].split('x').map(Number).reduce((sum, n, i) => sum + (said[i] ? Math.abs(n - said[i]) * (i === 2 || (i === 1 && !['tube', 'angle', 'channel', 'beam'].includes(family)) ? 0.5 : 1) : 0), 0);
  const section = said.length ? sizes.reduce((best, one) => (off(one) < off(best) - 1e-6 ? one : best)) : start;
  const deep = profileOf(section)!.h;
  long = Math.min(12000, Math.max(10, Math.round(long)));
  const units = /\b(\d+)\s*(?:pieces|pcs|lengths|no\.?s?)\b/.exec(tidy(text));
  const id = '+1';
  const item: Item = { id, type: 'bar', view: 'front', x: long / 2, y: deep / 2, z: deep / 2, length: long, size: Math.round(deep), turn: 0, section };
  return { kind: 'drawn', limited: said.length && off(section) > 6 ? ['Size'] : [], notes: [], spec: { model: 'own', sizes: startSizes(findModel('own')!), units: Math.min(500, Number(units?.[1] ?? 1)), name: kinds[family].name, edits: { items: [item] } } };
}

export function readRequest(text: string, current: Spec | null = null): Reading {
  const what = saidDoes(text);
  const reading = read(what && current ? '' : text, current);
  if (!what) return reading;
  // "A mill beater that resists wear" is the beater, in steel treated to do that.
  const spec = reading.kind === 'drawn' ? reading.spec : current;
  if (!spec) return reading;
  const drawing = draw(findModel(spec.model)!, spec.sizes, 1, spec.holes, spec.edits);
  const ids = canProgram(drawing, spec.edits?.more);
  return ids.length ? { kind: 'drawn', spec: { ...spec, edits: tellAll(spec.edits ?? {}, drawing, ids, what, spec.name) }, limited: [], notes: [], ...(reading.kind === 'drawn' ? { limited: reading.limited, notes: reading.notes } : {}) } : reading;
}
function read(text: string, current: Spec | null): Reading {
  if (!current) {
    const curved = flexFrom(text);
    if (curved) return curved;
    const made = bookFrom(text);
    // A part we can work out the strength of is used when a weight is given, and a smooth one when it can be pulled into shape.
    const free = made?.whole && !smooth.has(made.recipe) ? null : freeFrom(text);
    if (free) return free;
    if (loadIn(tidy(text)) && !(made && !['worktable', 'lookout'].includes(made.recipe))) { const held = readPart(text, null); if (held.kind === 'drawn' && held.spec.load) return held; }
    const cut = made && lengths.has(made.recipe) && /\d/.test(text) ? lengthFrom(text) : null; // "angle 50x50 3m" is that length of it
    if (cut) return cut;
    const kit = kitFrom(text);
    if (kit && (!made?.whole || closer.test(tidy(text)))) return kit;
    if (made?.whole) return made.reading;
    const length = lengthFrom(text);
    if (length) return length;
    const drawn = readPart(text, null);
    if (drawn.kind === 'drawn') return drawn;
    // Said in passing, or spelt nearly right.
    return made?.reading ?? bookFrom(respelt(tidy(text), near))?.reading ?? drawn;
  }
  return bookChange(text, current) ?? readPart(text, current);
}
const lengths = new Set(['pipelength', 'stocktube', 'stockangle', 'stockflat', 'stockrod', 'stockbar', 'stockchannel', 'stockbeam']);
const smooth = new Set(['doorhandle', 'cup', 'rollingpin', 'knob', 'ductpiece', 'tablelamp', 'stool', 'planter']);
const closer = /\b(?:adapt[eo]r|exhaust (?!hood|fan|stack|cone|nozzle)|(?:engine|gear ?box|motor|alternator|pump|starter) (?:mount|bracket)|drip|iv stand|infusion)/; // one of our ready designs is made for just this
function readPart(text: string, current: Spec | null): Reading {
  let { rest: clean } = takeExtras(tidy(text), current);
  const { extras, drop } = takeExtras(tidy(text), current);
  // A drawing made by hand has no sizes of its own to set, so width and height stretch it.
  const to: { w?: number; h?: number } = {};
  if (current?.model === 'own') for (const [key, words] of [['w', 'wide|width|long|length|across'], ['h', 'high|height|tall']] as const) {
    clean = clean.replace(new RegExp(`${NUM}${UNIT}\\s*(?:${words})\\b|\\b(?:${words})\\s*(?:of|is|to|=)?\\s*${NUM}${UNIT}`), (_, a, au, b, bu) => { to[key] = toMm(a ?? b, au ?? bu); return ' '; });
  }
  // Something to stand a machine or a pot on is a low table with a steel top.
  const plinth = !current && /\b(stands?|platform|pedestal|base)\b/.test(clean) && /\b(generator|gen|flower|pot|printer|fridge|freezer|washing machine|cooker|gas|ac|air ?condition\w*|speaker|microwave|dispenser|machine|inverter|battery|batteries|compressor|pump)\b/.exec(clean)?.[1];
  // A stand with nothing said about what goes on it is a low table too. "Music stand" is something else, so it is left alone.
  const bare = !current && !plinth && /\b(stands?|platform|pedestal)\b/.test(clean) && !/[a-z]/.test(clean.replace(/\b(a|an|the|small|big|low|tall|strong|heavy|duty|simple|metal|steel|stainless|wood|wooden|stands?|platform|pedestal|for|of|to|that|can|must|hold|holds|holding|carry|carries|carrying|take|takes|load|weight|weighing|about|up|by|and|with|x|kg|kgs|kilos?|tonnes?|tons?|mm|cm|m|ft|in|inch|inches|wide|width|long|length|high|height|deep|depth|across|square)\b|\d+(?:mm|cm|m|ft|in|kg|x)*/g, ' ')) ? 'plain' : undefined;
  const plinth_ = plinth || bare;
  const named = nameModel(clean) ?? (plinth_ ? findModel('table') : undefined);
  // A new thing we do not draw, or not in that material, is never forced into the drawing on screen.
  if (current && !named && (says.other.test(clean) || (findNamed(clean) && findNamed(clean)!.id !== current.model && !partOfDrawing[current.model]?.includes(findNamed(clean)!.id)))) return { kind: 'unknown' };
  const same = current && (!named || named.id === current.model || partOfDrawing[current.model]?.includes(named.id));
  const model = same ? findModel(current.model)! : named;
  if (!model) return { kind: current ? 'unclear' : 'unknown' };
  const from = same ? current.sizes : startSizes(model);
  // Common furniture has its own usual sizes.
  if (!same && model.id === 'table') {
    if (plinth_) Object.assign(from, /flower|pot|speaker|dispenser/.test(plinth_) ? { length: 350, width: 350, height: 600, tube: 25, top: 2 } : { length: 700, width: 550, height: 300, tube: 40, top: 2 });
    else if (/\b(coffee|centre|center)\b/.test(clean)) Object.assign(from, { length: 1000, width: 500, height: 450 });
    else if (/\bstools?\b/.test(clean)) Object.assign(from, { length: 350, width: 350, height: 450, tube: 25 });
    else if (/\bbench(es)?\b/.test(clean) && !/work ?bench/.test(clean)) Object.assign(from, { length: 1500, width: 350, height: 450 });
    else if (/work ?bench|counter/.test(clean)) Object.assign(from, { length: 1500, width: 600, height: 900, tube: 50 });
  }
  if (!same && model.id === 'cabinet') {
    if (/wardrobe/.test(clean)) Object.assign(from, { width: 1200, height: 2100, depth: 600, shelves: 3, doors: 2 });
    else if (/tv /.test(clean)) Object.assign(from, { width: 1500, height: 450, depth: 400, shelves: 1, doors: 0 });
    else if (/cabinet|cupboard/.test(clean)) Object.assign(from, { width: 800, height: 900, depth: 450, shelves: 1, doors: 2 });
  }
  if (!same && model.id === 'bed') {
    const mattress: [RegExp, number, number][] = [[/super ?king/, 1830, 2000], [/king/, 1830, 1900], [/queen/, 1520, 1900], [/double/, 1370, 1900], [/single|student|bunk/, 920, 1900]];
    const [, width, length] = mattress.find(([word]) => word.test(clean)) ?? [];
    if (width && length) Object.assign(from, { width, length });
  }
  if (!same && model.id === 'table') {
    const people = Number(clean.match(/(\d+)[- ]?(?:people|persons?|seaters?|seats?|chairs|guests)/)?.[1] ?? 0);
    if (people) Object.assign(from, { length: Math.min(3000, Math.max(800, Math.ceil(people / 2) * 600)), width: people > 2 ? 900 : 700 });
  }
  if (!same && model.id === 'table' && /dining|dinner/.test(clean)) {
    const people = Number(clean.match(/for (\d{1,2})(?!\d|\s*(?:mm|cm|m|ft|in|kg|x)\b)/)?.[1] ?? 0);
    if (people) Object.assign(from, { length: Math.min(3000, Math.max(800, Math.ceil(people / 2) * 600)), width: people > 2 ? 900 : 700 });
  }
  if (!same && model.id === 'gate' && /pedestrian|walk|foot|side gate|small/.test(clean)) Object.assign(from, { width: 1000, leaves: 1 });
  const wanted = readUnits(model, clean.replace(/\d+(?=\s*(?:x|solar|panel))/g, ' '));
  const got = readSizes(model, clean, from, !same);
  if (model.id === 'tank' && 'litres' in got && !('side' in got)) got.side = got.litres <= 500 ? 1000 : got.litres <= 1000 ? 1300 : got.litres <= 2000 ? 1600 : 1800;
  // Longer than one railing can be made: so many panels, side by side.
  const lots = model.id === 'railing' && got.length > 6000 && wanted === null ? Math.ceil(got.length / 3000) : 0;
  if (lots) got.length = Math.round(got.length / lots);
  const units = lots ? Math.min(500, lots) : wanted === null ? null : Math.min(500, wanted);
  if (!same && model.id === 'gate' && !('leaves' in got) && (got.width ?? from.width) <= 1500) got.leaves = 1;
  const asked = loadIn(clean);
  const notes = [...(lots ? [`Drawn as ${Math.min(500, lots)} panels to stand side by side.`] : []), ...notesOn(clean, model)];
  const stuffed = madeIn(model, clean);
  if (stuffed.wood && 'top' in from) got.top = 1;
  if (stuffed.wood && 'deck' in from) got.deck = 1;
  if (same && !Object.keys(got).length && units === null && asked === null && !extras.length && !drop && !to.w && !to.h && !notes.length && !Object.keys(stuffed).length) return { kind: 'unclear' };
  let sizes = settle(model, { ...from, ...got });
  // Asked to hold a weight, it picks the steel for it.
  const load = asked ?? (same ? current.load : undefined);
  if (load && holds(model, sizes)) sizes = strongEnough(model.id, sizes, load, !same && !('width' in got));
  const limited = Object.entries(got).filter(([key, value]) => Math.abs(sizes[key] - value) > 0.6).map(([key]) => model.params.find((item) => item.key === key)!.label);
  if (wanted !== null && wanted > 500) limited.push('How many');
  const before = same && current.edits ? stretch(current.edits, draw(model, current.sizes, 1), draw(model, sizes, 1)) : undefined;
  const spec: Spec = { model: model.id, sizes, units: units ?? (same ? current.units : 1), ...(load ? { load } : {}), ...(same && current.holes && !Object.keys(got).length ? { holes: current.holes } : {}), ...(before ? { edits: before } : {}) };
  if (Object.keys(stuffed).length) spec.edits = { ...spec.edits, made: { ...spec.edits?.made, ...stuffed } };
  if (same && current.name) spec.name = current.name;
  if ((to.w || to.h) && spec.edits) spec.edits = resize(spec.edits, draw(model, spec.sizes, 1, undefined, spec.edits), (spec.edits.items ?? []).map((item) => item.id), 'front', to);
  // "Table 120x60x75" with no unit is in centimetres: in millimetres it would be a toy.
  if (!same && limited.length > 1) {
    const asCm = tidy(text).replace(/(?<![\dx.])(\d+(?:\.\d+)?(?:x\d+(?:\.\d+)?){1,2})(?!\d|\.\d| ?(?:mm|cm|m|ft|in)\b)/, '$1cm');
    if (asCm !== tidy(text)) { const again = readRequest(asCm, current); if (again.kind === 'drawn' && again.limited.length < limited.length) return again; }
  }
  return { kind: 'drawn', spec: applyExtras(spec, extras, drop), limited, notes };
}

// What was asked for but is not in the drawing. Said out loud, so nobody orders thinking it was included.
const single = ['gate', 'guard', 'railing', 'table', 'box', 'rack', 'bed', 'tank', 'solar'];
function notesOn(clean: string, model: Model) {
  const notes: string[] = [];
  const metal = clean.match(/\b(galvani[sz]ed|brass|copper)\b/);
  if (metal) notes.push(`Drawn in plain steel, not ${metal[1]}. Ask us for that.`);
  const colour = clean.match(/\b(red|blue|green|yellow|orange|brown|gold|silver|gr[ae]y|white|pink|purple|cream|black(?! (?:steel|pipe|tube|metal|iron)))\b/);
  if (colour) notes.push(`Drawn without colour. Ask us for ${colour[1]}.`);
  if (/\b(round|oval|circular)\b/.test(clean) && model.id === 'table') notes.push('Drawn with a straight-sided top. Ask us for a round one.');
  if (/\bslid(?:ing|e)\b/.test(clean) && model.id === 'gate') notes.push('The track and rollers are not included.');
  const others = models.filter((item) => item.id !== model.id && single.includes(item.id) && !(model.id === 'solar' && ['rack', 'table'].includes(item.id)) && item.words.test(clean));
  if (others.length && single.includes(model.id)) notes.push(`One thing at a time. This is the ${model.name.toLowerCase()}.`);
  return notes;
}
