// Reads a request in plain words and turns it into a part and its sizes. No AI and no network, so it is instant and free.
import { findModel, models, settle, startSizes, type Model, type Param, type Sizes } from './models.ts';

export type Spec = { model: string; sizes: Sizes; units: number };
export type Reading =
  | { kind: 'drawn'; spec: Spec; limited: string[]; notes: string[] } // limited: sizes brought back to what can be made
  | { kind: 'unclear' } // a change with nothing we recognise in it
  | { kind: 'unknown' }; // not something we draw yet

const numberWords: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12', twenty: '20', half: '0.5' };
const unitScale: Record<string, number> = { mm: 1, cm: 10, m: 1000, ft: 304.8, in: 25.4 };
const NUM = '(\\d+(?:\\.\\d+)?)';
const UNIT = '(mm|cm|m|ft|in)?';

function tidy(text: string) {
  return ` ${text.toLowerCase()} `
    .replace(/[×✕]/g, 'x').replace(/(\d),(\d{3})\b/g, '$1$2')
    .replace(/\b(\d+)\s+(\d)\/(\d)/g, (_, a, b, c) => String(Number(a) + Number(b) / Number(c)))
    .replace(/(\d)\s*(millimet(?:er|re)s?|mils?)\b/g, '$1mm').replace(/(\d)\s*centimet(?:er|re)s?\b/g, '$1cm').replace(/(\d)\s*(met(?:er|re)s?|mtrs?)\b/g, '$1m')
    .replace(/(\d)\s*(feet|foot|ft|')(?=\W|\d|x)/g, '$1ft').replace(/(\d)\s*(inches|inch|ins|"|”)(?=\W|x)/g, '$1in').replace(/(\d)\s+(mm|cm|m|in)\b(?! (?:the|a|my|steel|wood|black|white)\b)/g, '$1$2')
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|half)\b/g, (word) => numberWords[word])
    .replace(/(\d+(?:\.\d+)?)ft\s*(\d+(?:\.\d+)?)in/g, (_, a, b) => `${Math.round(Number(a) * 304.8 + Number(b) * 25.4)}mm`)
    .replace(/(\d(?:mm|cm|m|ft|in)?)\s*(?:by|x|\*)\s*(?=\d)/g, '$1x');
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
  if (has('leaves')) take(/([12])\s*(?:leaf|leaves|panels?|sided?|swing)/, (m) => { got.leaves = Number(m[1]); }) || take(/double|twin/, () => { got.leaves = 2; }) || take(/single/, () => { got.leaves = 1; });
  if (has('gap')) take(new RegExp(`(?:gaps?|spac(?:ing|ed)|centres?)\\s*(?:of|at|between bars|to|is)?\\s*${NUM}${UNIT}`), (m) => { got.gap = Number(m[1]) * (m[2] ? unitScale[m[2]] : 1); }) || take(new RegExp(`${NUM}${UNIT}\\s*(?:apart|gaps?|spacing|between)`), (m) => { got.gap = Number(m[1]) * (m[2] ? unitScale[m[2]] : 1); });
  if (has('thickness')) take(new RegExp(`${NUM}mm\\s*(?:thick(?:ness)?|gauge|plate|sheet|ply(?:wood)?|board|mdf|hdf|(?:mild )?steel|metal)`), (m) => { got.thickness = Number(m[1]); }) || take(new RegExp(`thick(?:ness)?\\s*(?:of|is|to)?\\s*${NUM}(?:mm)?`), (m) => { got.thickness = Number(m[1]); });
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
    take(new RegExp(`(?<![\\dx.])${NUM}${UNIT}\\s*(?:in )?(?:${names})\\b`), keep) || take(new RegExp(`\\b(?:${names})\\s*(?:of|is|to|at|=|:)?\\s*${NUM}${UNIT}(?![\\dx.])`), keep);
  }

  // "1200 x 600 x 750": in the order people say them for this part, skipping sizes already named.
  const open = model.order.filter((key) => !(key in got));
  take(new RegExp(`${NUM}${UNIT}(?:x${NUM}${UNIT})(?:x${NUM}${UNIT})?(?:x${NUM}${UNIT})?`), (m) => {
    const group: [string, string | undefined][] = [];
    for (let i = 1; i < 9; i += 2) if (m[i]) group.push([m[i], m[i + 1]]);
    const shared = [...group].reverse().find(([, unit]) => unit)?.[1];
    const small = !shared && group.every(([value]) => Number(value) <= 12);
    group.forEach(([value, unit], index) => {
      const size = Number(value) * unitScale[unit ?? (shared && !(shared === 'mm' && Number(value) < 5) ? shared : small ? 'm' : 'mm')];
      const key = open[index];
      // A small last number on a plate or bracket is its thickness.
      if (has('thickness') && size <= 25 && index === group.length - 1 && !('thickness' in got)) got.thickness = size;
      else if (key) got[key] = size;
    });
  });

  // A small size on its own next to a plate or bracket is its thickness: "200 x 150, 6mm".
  if (has('thickness') && !('thickness' in got)) take(new RegExp(`(?<![\\dx.])${NUM}mm\\b`), (m) => { if (Number(m[1]) <= 25) got.thickness = Number(m[1]); });

  // One size on its own: "a 3m gate".
  const first = model.order.find((key) => !(key in got));
  if (first && (fresh || !Object.keys(got).length)) take(new RegExp(`(?<![\\dx.])${NUM}(mm|cm|m|ft|in)\\b`), (m) => { got[first] = toMm(m[1], m[2]); });
  return got;
}

function readUnits(model: Model, text: string): number | null {
  const noun = `(?:${model.words.source.replace(/\\b/g, '')})`;
  const match = text.match(/\b(\d+)\s*(?:pieces|pcs|units|sets|nos?|of (?:them|these|it|this)|off)\b/) ?? text.match(/\b(?:quantity|qty|make)\s*(?:of|is|to|:)?\s*(\d+)\b(?!\s*(?:mm|cm|m|ft|in|x|\d|shel|door|hole|high|wide|long|tall|deep))/)
    ?? text.match(new RegExp(`(?<![\\dx.])(\\d+)\\s+(?:(?!\\d|holes?|shel|doors?)[a-z-]+\\s+){0,3}?${noun}`));
  // "5 shelves" is how many shelves it has, not how many of it.
  const value = match && !/shel(f|ves)$/.test(match[0].replace(/book ?shel(f|ves)$/, '')) ? Number(match[1]) : NaN;
  return Number.isInteger(value) && value >= 1 && value <= 500 ? value : null;
}

const says = {
  wood: /\b(wood|wooden|ply|plywood|timber|hardwood|softwood|mdf|hdf)\b/,
  steel: /\b(steel|metal|iron|metallic)\b/,
  other: /\b(granite|marble|quartz|glass|plastic|acrylic|concrete)\b/,
};

// Frames, gates and plates are drawn in steel, cabinets in board. Asked for in anything else, the team takes it.
function madeOf(model: Model, clean: string) {
  if (says.other.test(clean)) return false;
  if (model.id === 'cabinet') return !says.steel.test(clean);
  const parts = clean.replace(/\b(wood|wooden|ply|plywood|timber|board|mdf)\s+(top|shel(f|ves)|deck)/g, '');
  return says.steel.test(clean) || !says.wood.test(parts);
}

export function nameModel(text: string): Model | undefined {
  const clean = tidy(text);
  const model = findNamed(clean);
  return model && madeOf(model, clean) ? model : undefined;
}

function findNamed(clean: string): Model | undefined {
  // The part named first wins, so "table with a shelf" is a table. "Shelf bracket" is still a bracket.
  if (/bracket/.test(clean)) return findModel('bracket');
  if (/\b(steel|metal|iron)\b/.test(clean) && /\bshel(f|ves|ving)\b/.test(clean) && !/\b(wood|ply|book)/.test(clean)) return findModel('rack');
  const found = models.map((model) => ({ model, at: clean.search(model.words) })).filter((item) => item.at >= 0);
  const best = found.sort((a, b) => a.at - b.at)[0]?.model;
  // Holes and thickness are said with "plate" and "sheet", so another part named later still wins over those.
  return best?.id === 'plate' && found.length > 1 ? found[1].model : best;
}

// Words that belong to the drawing we already have, not to a new part.
const partOfDrawing: Record<string, string[]> = { cabinet: ['cabinet', 'plate'], rack: ['cabinet', 'rack', 'plate'], table: ['cabinet', 'plate'], gate: ['guard', 'plate'], guard: ['plate'], railing: ['guard', 'plate'], bracket: ['cabinet', 'plate'], box: ['plate'], plate: [] };

export function readRequest(text: string, current: Spec | null = null): Reading {
  const clean = tidy(text);
  const named = nameModel(text);
  // A new thing we do not draw, or not in that material, is never forced into the drawing on screen.
  if (current && !named && (says.other.test(clean) || (findNamed(clean) && findNamed(clean)!.id !== current.model && !partOfDrawing[current.model]?.includes(findNamed(clean)!.id)))) return { kind: 'unknown' };
  const same = current && (!named || named.id === current.model || partOfDrawing[current.model]?.includes(named.id));
  const model = same ? findModel(current.model)! : named;
  if (!model) return { kind: current ? 'unclear' : 'unknown' };
  const from = same ? current.sizes : startSizes(model);
  // Common furniture has its own usual sizes.
  if (!same && model.id === 'table') {
    if (/\bstools?\b/.test(clean)) Object.assign(from, { length: 350, width: 350, height: 450, tube: 25 });
    else if (/\bbench(es)?\b/.test(clean) && !/work ?bench/.test(clean)) Object.assign(from, { length: 1500, width: 350, height: 450 });
    else if (/work ?bench|counter/.test(clean)) Object.assign(from, { length: 1500, width: 600, height: 900, tube: 50 });
  }
  if (!same && model.id === 'cabinet') {
    if (/wardrobe/.test(clean)) Object.assign(from, { width: 1200, height: 2100, depth: 600, shelves: 3, doors: 2 });
    else if (/tv /.test(clean)) Object.assign(from, { width: 1500, height: 450, depth: 400, shelves: 1, doors: 0 });
    else if (/cabinet|cupboard/.test(clean)) Object.assign(from, { width: 800, height: 900, depth: 450, shelves: 1, doors: 2 });
  }
  const units = readUnits(model, clean);
  const got = readSizes(model, clean, from, !same);
  if (same && !Object.keys(got).length && units === null) return { kind: 'unclear' };
  const sizes = settle(model, { ...from, ...got });
  const limited = Object.entries(got).filter(([key, value]) => Math.abs(sizes[key] - value) > 0.6).map(([key]) => model.params.find((item) => item.key === key)!.label);
  return { kind: 'drawn', spec: { model: model.id, sizes, units: units ?? (same ? current.units : 1) }, limited, notes: notesOn(clean, model) };
}

// What was asked for but is not in the drawing. Said out loud, so nobody orders thinking it was included.
function notesOn(clean: string, model: Model) {
  const notes: string[] = [];
  const load = clean.match(/(\d+(?:\.\d+)?)\s*(kg|kilos?|kilograms?|tonnes?|tons?)\b/);
  if (load) notes.push(`Not yet checked for ${load[1]}${/^k/.test(load[2]) ? 'kg' : load[1] === '1' ? ' tonne' : ' tonnes'}. Ask us to check it.`);
  const metal = clean.match(/\b(stainless|alumini?um|galvani[sz]ed|brass|copper)\b/);
  if (metal) notes.push(`Drawn in plain steel, not ${metal[1]}. Ask us for that.`);
  const others = models.filter((item) => item.id !== model.id && ['gate', 'guard', 'railing', 'table', 'box', 'rack'].includes(item.id) && item.words.test(clean));
  if (others.length && ['gate', 'guard', 'railing', 'table', 'box', 'rack'].includes(model.id)) notes.push(`One thing at a time. This is the ${model.name.toLowerCase()}.`);
  return notes;
}
