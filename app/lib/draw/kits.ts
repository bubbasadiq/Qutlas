// Finished designs that stay open: every size has a name, and changing one works all the others out again.
// They are ordinary drawings, so any piece can still be moved, cut or replaced.
import { newForm } from './craft.ts';
import type { NewItem } from './edit.ts';
import { startSizes, findModel, type Edits, type Item, type Sizes } from './models.ts';
import type { FormItem, ShapeItem } from './job.ts';
import type { More } from './more.ts';
import { applyRules } from './rules.ts';
import type { Stuff } from './stuff.ts';

type Rules = Record<string, string>;
type Thing = NewItem & { is?: Rules; as?: string };
export type Kit = { id: string; name: string; words: RegExp; vars: Record<string, number>; order: string[]; made?: { steel?: Stuff }; build: () => Thing[]; plain?: true }; // plain: its sizes are its own, so nothing needs a name
const flat = (o: Partial<ShapeItem>, is: Rules = {}, as?: string): Thing => ({ type: 'shape', shape: 'square', view: 'front', x: 0, y: 0, z: 0, w: 100, h: 100, t: 5, ...o, is, as }) as Thing;
const hole = (is: Rules, o: Partial<ShapeItem> = {}): Thing => flat({ shape: 'circle', cut: true, ...o }, { ...is, ...(is.w && !is.h ? { h: is.w } : {}) });
const bar = (section: string, size: number, turn: number, is: Rules, as: string, view: 'front' | 'top' | 'side' = 'front', z = size / 2): Thing => ({ type: 'bar', view, x: 0, y: 0, z, length: 100, size, turn, ...(/^tube-(25x25x1.5|40x40x2)$/.test(section) ? {} : { section }), is, as }) as Thing;
const form = (name: FormItem['form'], is: Rules, as: string, o: Partial<FormItem> = {}, view: 'front' | 'top' | 'side' = 'front'): Thing => ({ ...newForm(name, view, 0, 0, 0, o), is, as }) as Thing;
const round4 = (r: string, turned = false) => (turned ? [['1', '0'], ['-1', '0'], ['0', '1'], ['0', '-1']] : [['0.70711', '0.70711'], ['-0.70711', '0.70711'], ['0.70711', '-0.70711'], ['-0.70711', '-0.70711']]).map(([a, b]) => [`${r}*${a}`, `${r}*${b}`]);

export const kits: Kit[] = [
  { id: 'adapter', name: 'Adapter plate', words: /\badapt[eo]rs?( plates?)?\b/, vars: { across: 200, thickness: 10, centre_bore: 60, bolt_circle: 100, bolt_hole: 11, second_circle: 150, second_hole: 13.5 }, order: ['across', 'thickness'], build: () => [
    flat({ shape: 'circle' }, { x: 'across/2', y: 'across/2', z: 'thickness/2', w: 'across', h: 'across', t: 'thickness' }, 'Plate'),
    hole({ x: 'across/2', y: 'across/2', z: 'thickness/2', w: 'centre_bore' }),
    ...round4('bolt_circle/2').map(([x, y]) => hole({ x: `across/2+${x}`, y: `across/2+${y}`, z: 'thickness/2', w: 'bolt_hole' })),
    ...round4('second_circle/2', true).map(([x, y]) => hole({ x: `across/2+${x}`, y: `across/2+${y}`, z: 'thickness/2', w: 'second_hole' })),
  ] },
  { id: 'exhaust', name: 'Exhaust flange', words: /\bexhaust( pipe)?( flanges?| gaskets?)?\b/, vars: { pipe: 51, bolts_apart: 90, bolt_hole: 11, rim: 14, thickness: 8 }, order: ['pipe', 'bolts_apart'], build: () => [
    flat({ shape: 'slot' }, { x: '(bolts_apart+bolt_hole+2*rim)/2', y: 'pipe/2+rim', z: 'thickness/2', w: 'bolts_apart+bolt_hole+2*rim', h: 'pipe+2*rim', t: 'thickness' }, 'Flange'),
    hole({ x: '(bolts_apart+bolt_hole+2*rim)/2', y: 'pipe/2+rim', z: 'thickness/2', w: 'pipe+0.5' }),
    ...['-', '+'].map((side) => hole({ x: `(bolts_apart+bolt_hole+2*rim)/2${side}bolts_apart/2`, y: 'pipe/2+rim', z: 'thickness/2', w: 'bolt_hole' })),
  ] },
  { id: 'enclosure', name: 'Enclosure', words: /\b(electronics?|electrical|control|circuit|device|battery|inverter|project)\b.{0,14}\b(box(es)?|enclosures?|housings?|cases?|panels?)\b|\benclosures?\b/, vars: { width: 220, depth: 160, height: 70, thickness: 1.5, screw_hole: 3.4, cable_hole: 20 }, order: ['width', 'depth', 'height'], build: () => {
    const lid = { p_w: 'width+2*thickness+1.6', p_deep: 'depth+2*thickness+1.6', p_t: 'thickness' };
    return [
      form('tray', { p_w: 'width', p_deep: 'depth', p_front: 'height', p_back: 'height', p_left: 'height', p_right: 'height', p_t: 'thickness', x: 'width/2', y: 'height/2', z: 'depth/2' }, 'Case'),
      form('tray', { ...lid, x: 'width/2', y: 'height+thickness-9', z: 'depth/2' }, 'Lid', { p: { w: 220, deep: 160, front: 18, back: 18, left: 18, right: 18, lip: 0, t: 1.5 }, turn: 180 }),
      // One screw each side, through the lid and the case behind it.
      hole({ x: 'depth/2', y: 'height-9', z: 'width/2', w: 'screw_hole' }, { view: 'side', thru: 'all' }),
      hole({ x: 'width/2', y: '(height-18)/2+2', z: 'depth/2', w: 'cable_hole' }, { thru: 'far' }),
      ...['20', 'width-20'].flatMap((x) => ['20', 'depth-20'].map((y) => hole({ x, y, z: 'thickness/2', w: 'screw_hole' }, { view: 'top' }))),
      ...[-2, -1, 0, 1, 2].map((n) => flat({ shape: 'slot', cut: true, view: 'side' }, { x: `depth/2+${n}*9`.replace('+-', '-'), y: '(height-18)/2+2', z: 'width/2', w: '(height-18)*0.45', h: '4', turn: '90' })),
    ];
  } },
  { id: 'trolley', name: 'Trolley', words: /\b(hospital |instrument |medical |clinic |service |ward )?(trolley|trolleys|carts?)\b/, vars: { width: 700, depth: 450, height: 900, lower_shelf: 250 }, order: ['width', 'depth', 'height'], made: { steel: 'stainless' }, build: () => {
    const low = '88'; // on 75mm wheels
    const [xs, zs] = [['12.5', 'width-12.5'], ['12.5', 'depth-12.5']];
    const tube = 'tube-25x25x1.5';
    const levels = [['lower_shelf', 'Lower'], ['height-140', 'Upper']];
    const shelf = (y: string, as: string) => form('tray', { p_w: 'width-50', p_deep: 'depth', x: 'width/2', y: `${y}+37.5`, z: 'depth/2' }, as, { p: { w: 650, deep: 450, front: 50, back: 50, left: 50, right: 50, lip: 0, t: 1.2 } });
    return [
      ...xs.flatMap((x) => zs.map((z) => bar(tube, 25, 90, { x, z, y: `(${low}+height)/2`, length: `height-${low}` }, 'Post'))),
      ...levels.flatMap(([y, as]) => [...zs.map((z) => bar(tube, 25, 0, { x: 'width/2', y, z, length: 'width-50' }, `${as} rail`)), ...xs.map((z) => bar(tube, 25, 0, { x: 'depth/2', y, z, length: 'depth-50' }, `${as} side rail`, 'side'))]),
      ...xs.map((z) => bar(tube, 25, 0, { x: 'depth/2', y: 'height-12.5', z, length: 'depth-50' }, 'Push bar', 'side')),
      shelf('lower_shelf', 'Lower tray'), shelf('height-140', 'Upper tray'),
      ...xs.flatMap((x) => zs.map((z) => form('castor', { x, z, y: '44' }, 'Wheel', { p: { d: 75 } }))),
    ];
  } },
  { id: 'drip', name: 'Drip stand', words: /\b(drip|iv|i\.v\.|infusion) ?(stands?|poles?)\b/, vars: { height: 1900, base: 600 }, order: ['height', 'base'], made: { steel: 'stainless' }, build: () => {
    const leg = 'tube-40x20x1.5';
    const y = '69';
    return [
      bar(leg, 40, 0, { x: 'base/2', y, z: 'base/2', length: 'base' }, 'Leg'),
      ...['base/4-5', 'base*0.75+5'].map((x) => bar(leg, 40, 0, { x, y, z: 'base/2', length: 'base/2-10' }, 'Leg', 'side')),
      bar('pipe-26.9x2', 26.9, 90, { x: 'base/2', z: 'base/2', y: '(height+89)/2', length: 'height-89' }, 'Pole'),
      ...[0, 180].map((turn) => form('path', { x: `base/2${turn ? '-' : '+'}58`, y: 'height-30', z: 'base/2' }, 'Hook', { section: 'rod-8', p: { r: 20 }, line: turn ? [[0, 0], [-90, 0], [-90, 40]] : [[0, 0], [90, 0], [90, 40]] })),
      ...[['20', 'base/2'], ['base-20', 'base/2'], ['base/2', '20'], ['base/2', 'base-20']].map(([x, z]) => form('castor', { x, z, y: '24.5' }, 'Wheel', { p: { d: 40 } })),
    ];
  } },
  { id: 'stand', name: 'Laptop stand', words: /\b(laptop|notebook|tablet|monitor|desk) stands?\b/, vars: { wide: 260 }, order: ['wide'], made: { steel: 'aluminium' }, build: () => [
    form('fold', { x: '125', y: '66', p_long: 'wide', z: 'wide/2' }, 'Stand', { runs: [230, 115, 240, 24], turns: [95, 103, -108], p: { long: 260, t: 4 } }),
  ] },
  { id: 'shaft', name: 'Round block', words: /\b(shafts?|round blocks?|pucks?|cylinders?|rollers?|solid rounds?|bush(?:es|ings?)?)\b|\b(?:round|solid round) (?:[a-z]+ )?bars?\b(?=.*\blong\b)|\bbars?\b(?=.*\bround\b.*\blong\b)|\bspacers?\b(?=.*\b(?:long|tall|high)\b)/, vars: { across: 50, height: 120 }, order: ['across', 'height'], plain: true, build: () => [
    form('block', { p_w: 'across', p_deep: 'across', p_h: 'height', x: 'across/2', y: 'height/2', z: 'across/2' }, 'Round block', { p: { w: 50, h: 120, deep: 50, r: 0, round: 1 } }),
  ] },
  { id: 'block', name: 'Block', words: /\b(?<!(?:concrete|cement|hollow|sandcrete|building|engine|cylinder|solid concrete) )blocks?\b|\bcubes?\b|\bbillets?\b/, vars: { width: 100, depth: 60, height: 40 }, order: ['width', 'depth', 'height'], plain: true, build: () => [
    form('block', { p_w: 'width', p_deep: 'depth', p_h: 'height', x: 'width/2', y: 'height/2', z: 'depth/2' }, 'Block'),
  ] },
  { id: 'phone', name: 'Phone stand', words: /\b(phone|mobile|handset) (stands?|holders?|docks?)\b/, vars: { wide: 80 }, order: ['wide'], made: { steel: 'aluminium' }, build: () => [
    form('fold', { x: '45', y: '27', p_long: 'wide', z: 'wide/2' }, 'Stand', { runs: [80, 45, 90, 14], turns: [95, 103, -108], p: { long: 80, t: 2 } }),
  ] },
  { id: 'door', name: 'Security door', words: /\b(security|steel|metal|iron|strong ?room|back|front|main|entrance)? ?\b(?<!(?:\d|with|no|and|cabinet|cupboard|wardrobe|of|two|double) )doors?\b/, vars: { width: 900, height: 2100, lock_height: 1000, thickness: 1.5 }, order: ['width', 'height'], build: () => {
    const tube = 'tube-40x40x2';
    return [
      ...['20', 'width-20'].map((x) => bar(tube, 40, 90, { x, y: 'height/2', z: 'thickness+20', length: 'height' }, 'Upright')),
      ...['20', 'lock_height', '(lock_height+height)/2', 'height-20'].map((y) => bar(tube, 40, 0, { x: 'width/2', y, z: 'thickness+20', length: 'width-80' }, 'Rail')),
      flat({}, { x: 'width/2', y: 'height/2', z: 'thickness/2', w: 'width', h: 'height', t: 'thickness' }, 'Sheet'),
      hole({ x: 'width-60', y: 'lock_height+60', z: 'thickness/2', w: '22' }),
    ];
  } },
  { id: 'chair', name: 'Chair', words: /\b(?<!(?:wheel|\d|for|with|and) ?)(chairs?|seats?)\b/, vars: { width: 430, depth: 430, seat_height: 450, height: 850 }, order: ['width', 'depth', 'height'], build: () => {
    const tube = 'tube-25x25x1.5';
    const xs = ['12.5', 'width-12.5'];
    return [
      ...xs.map((x) => bar(tube, 25, 90, { x, z: '12.5', y: '(seat_height-18)/2', length: 'seat_height-18' }, 'Front leg')),
      ...xs.map((x) => bar(tube, 25, 90, { x, z: 'depth-12.5', y: 'height/2', length: 'height' }, 'Back leg')),
      ...['12.5', 'depth-12.5'].map((z) => bar(tube, 25, 0, { x: 'width/2', y: 'seat_height-30.5', z, length: 'width-50' }, 'Seat rail')),
      ...xs.flatMap((z) => ['seat_height-30.5', '150'].map((y) => bar(tube, 25, 0, { x: 'depth/2', y, z, length: 'depth-50' }, 'Side rail', 'side'))),
      flat({ view: 'top', m: 'plywood', t: 18 }, { x: 'width/2', y: '(depth-25)/2', z: 'seat_height-9', w: 'width', h: 'depth-25' }, 'Seat'),
      ...['height-50', 'height-170'].map((y) => flat({ m: 'plywood', t: 12, h: 80 }, { x: 'width/2', y, z: 'depth-31', w: 'width' }, 'Back')),
    ];
  } },
  { id: 'canopy', name: 'Canopy', words: /\b(canop(y|ies)|car ?ports?|carports?|gazebos?|pergolas?|lean[- ]?to|car park shades?|shades? structures?)\b/, vars: { width: 3000, depth: 5000, height: 2400 }, order: ['width', 'depth', 'height'], build: () => {
    const post = 'tube-75x75x3';
    const [xs, zs] = [['37.5', 'width-37.5'], ['37.5', 'depth-37.5']];
    return [
      ...xs.flatMap((x) => zs.map((z) => bar(post, 75, 90, { x, z, y: '(height+10)/2', length: 'height-10' }, 'Post'))),
      ...zs.map((z) => bar(post, 75, 0, { x: 'width/2', y: 'height-37.5', z, length: 'width-150' }, 'End beam')),
      ...xs.map((z) => bar(post, 75, 0, { x: 'depth/2', y: 'height-37.5', z, length: 'depth-150' }, 'Side beam', 'side')),
      ...[0, 1, 2, 3, 4, 5].map((n) => bar('tube-50x50x2', 50, 0, { x: 'width/2', y: 'height+25', z: `25+(depth-50)*${n}/5`, length: 'width' }, 'Purlin')),
      ...xs.flatMap((x) => zs.map((z) => flat({ view: 'top', w: 75, h: 75, t: 10 }, { x, y: z, z: '5' }, 'Foot plate'))),
    ];
  } },
  { id: 'roofrack', name: 'Roof rack', words: /\b(roof (racks?|carriers?|baskets?)|racks? for (my |the |a )?(car|jeep|suv|truck|van|hilux|roof))\b/, vars: { width: 1100, length: 1400, height: 140 }, order: ['length', 'width'], build: () => {
    const tube = 'tube-25x25x1.5';
    const [xs, zs] = [['12.5', 'width-12.5'], ['length*0.2', 'length*0.8']];
    return [
      ...xs.map((z) => bar(tube, 25, 0, { x: 'length/2', y: 'height-12.5', z, length: 'length' }, 'Side', 'side')),
      ...[0, 1, 2, 3, 4, 5, 6].map((n) => bar(tube, 25, 0, { x: 'width/2', y: 'height-12.5', z: `12.5+(length-25)*${n}/6`, length: 'width-50' }, 'Cross bar')),
      ...xs.flatMap((x) => zs.flatMap((z) => [bar(tube, 25, 90, { x, z, y: '(height-20)/2', length: 'height-30' }, 'Foot'), flat({ view: 'top', w: 60, h: 80, t: 5 }, { x: x === '12.5' ? '30' : 'width-30', y: z, z: '2.5' }, 'Foot plate')])),
    ];
  } },
  { id: 'mount', name: 'Mounting bracket', words: /\b(engine|gear ?box|motor|alternator|compressor|pump|battery|starter|bearing) (mounts?|mountings?|brackets?|seats?)\b/, vars: { width: 120, depth: 90, height: 100, thickness: 6, centre_hole: 40, bolt_hole: 11 }, order: ['width', 'depth', 'height'], build: () => [
    flat({ view: 'top' }, { x: 'width/2', y: 'depth/2', z: 'thickness/2', w: 'width', h: 'depth', t: 'thickness' }, 'Base'),
    flat({}, { x: 'width/2', y: '(height+thickness)/2', z: 'thickness/2', w: 'width', h: 'height-thickness', t: 'thickness' }, 'Upright'),
    ...['thickness/2', 'width-thickness/2'].map((z) => flat({ view: 'side' }, { x: '(depth+thickness)/2', y: 'thickness+(height-thickness)*0.3', z, w: 'depth-thickness', h: '(height-thickness)*0.6', t: 'thickness' }, 'Rib')),
    hole({ x: 'width/2', y: 'thickness+(height-thickness)*0.6', z: 'thickness/2', w: 'centre_hole' }),
    ...['0.28', '0.72'].map((k) => hole({ x: `width*${k}`, y: 'depth*0.62', z: 'thickness/2', w: 'bolt_hole' }, { view: 'top' })),
  ] },
  { id: 'sign', name: 'Sign', words: /\b(sign ?(boards?|posts?)?|signage|bill ?boards?|notice ?boards?)\b/, vars: { width: 1200, height: 800, clear_below: 1400, thickness: 2 }, order: ['width', 'height'], build: () => [
    flat({}, { x: 'width/2', y: 'clear_below+height/2', z: 'thickness/2', w: 'width', h: 'height', t: 'thickness' }, 'Face'),
    ...['width*0.2', 'width*0.8'].flatMap((x) => [bar('tube-50x50x2', 50, 90, { x, y: '(clear_below+height+8)/2', z: 'thickness+25', length: 'clear_below+height-8' }, 'Post'), flat({ view: 'top', w: 200, h: 200, t: 8 }, { x, y: 'thickness+25', z: '4' }, 'Foot plate')]),
  ] },
  { id: 'pegs', name: 'Peg rail', words: /\b(coat|bag|key|towel|clothes|cloth|hat)? ?(hooks?|pegs?|hangers?)\b|\bhang my\b/, vars: { width: 600, height: 80, thickness: 4, peg: 70 }, order: ['width', 'height'], build: () => [
    flat({}, { x: 'width/2', y: 'height/2', z: 'peg+thickness/2', w: 'width', h: 'height', t: 'thickness' }, 'Rail'),
    ...[0, 1, 2, 3, 4].map((n) => bar('rod-12', 12, 0, { x: 'peg/2', y: 'height/2', z: `50+(width-100)*${n}/4`, length: 'peg' }, 'Peg', 'side')),
    ...['20', 'width-20'].map((x) => hole({ x, y: 'height/2', z: 'peg+thickness/2', w: '7' })),
  ] },
  { id: 'ramp', name: 'Ramp', words: /\bramps?\b/, vars: { width: 900, length: 1800, rise: 150, thickness: 4 }, order: ['length', 'width', 'rise'], build: () => {
    const tilt = 'asin(rise/length)';
    const at = (n: string) => ({ x: `cos(${tilt})*length/2-sin(${tilt})*(${n}-50)`, y: `rise/2+cos(${tilt})*(${n})` });
    return [
      ...['12.5', 'width/2', 'width-12.5'].map((z) => bar('tube-50x25x1.5', 50, 0, { ...at('25'), z, length: 'length', turn: tilt }, 'Runner')),
      ...['12.5', 'width/2', 'width-12.5'].map((z) => { const tall = `rise/2+tan(${tilt})*(cos(${tilt})*length/2-40-sin(${tilt})*50)`; return bar('tube-25x25x1.5', 25, 90, { x: `cos(${tilt})*length-40`, y: `(${tall})/2`, z, length: tall }, 'Leg'); }),
      form('fold', { ...at('50+thickness/2'), z: 'width/2', p_long: 'width', p_t: 'thickness', w: 'length', turn: tilt }, 'Deck', { runs: [1000, 800], turns: [0], p: { long: 900, t: 4 } }),
    ];
  } },
  { id: 'grill', name: 'Grill', words: /\b(?<!(?:window|door|burglary|burglar|security|protector|front|radiator|car) )(grills?|barbe[cq]ues?|bbq|mangal)\b/, vars: { width: 800, depth: 400, height: 850, fire_box: 180, thickness: 2 }, order: ['width', 'depth', 'height'], build: () => {
    const tube = 'tube-25x25x1.5';
    return [
      form('tray', { p_w: 'width', p_deep: 'depth', p_front: 'fire_box', p_back: 'fire_box', p_left: 'fire_box', p_right: 'fire_box', p_t: 'thickness', x: 'width/2', y: 'height-fire_box/2', z: 'depth/2' }, 'Fire box'),
      ...['30', 'width-30'].flatMap((x) => ['30', 'depth-30'].map((z) => bar(tube, 25, 90, { x, z, y: '(height-fire_box)/2', length: 'height-fire_box' }, 'Leg'))),
      ...['30', 'width-30'].map((z) => bar(tube, 25, 0, { x: 'depth/2', y: '200', z, length: 'depth-85' }, 'Foot rail', 'side')),
      ...Array.from({ length: 15 }, (_, n) => bar('rod-10', 10, 0, { x: 'depth/2', y: 'height+5', z: `40+(width-80)*${n}/14`, length: 'depth' }, 'Grate bar', 'side')),
      ...[0, 1, 2, 3].map((n) => hole({ x: `width*(0.2+0.2*${n})`, y: 'height-fire_box+45', z: 'depth/2', w: '20' }, { thru: 'all' })),
    ];
  } },
  { id: 'washer', name: 'Washer', words: /\b(washers?|spacers?|shims?)\b(?! ?machine)/, vars: { across: 50, hole: 20, thickness: 3 }, order: ['across', 'hole', 'thickness'], build: () => [
    flat({ shape: 'circle' }, { x: 'across/2', y: 'across/2', z: 'thickness/2', w: 'across', h: 'across', t: 'thickness' }, 'Washer'),
    hole({ x: 'across/2', y: 'across/2', z: 'thickness/2', w: 'hole' }),
  ] },
];

// A kit with its sizes, as a drawing.
export function kitEdits(kit: Kit, sizes: Record<string, number> = {}): { sizes: Sizes; edits: Edits; name: string } {
  const things = kit.build();
  const rules: Rules = {};
  const names: Record<string, string> = {};
  const items = things.map(({ is, as, ...item }, i): Item => {
    const id = `+${i + 1}`;
    for (const [field, words] of Object.entries(is ?? {})) rules[`${id}.${field}`] = words;
    if (as) names[id] = as;
    return { ...item, id } as Item;
  });
  const vars = Object.fromEntries(Object.entries({ ...kit.vars, ...sizes }).map(([key, n]) => [key, String(n)]));
  const more: More = { rules, vars, ...(Object.keys(names).length ? { names } : {}) };
  const own = startSizes(findModel('own')!);
  const made = applyRules({ items, more, ...(kit.made ? { made: kit.made } : {}) }, own).edits;
  return { sizes: own, edits: kit.plain ? { items: made.items } : made, name: kit.name };
}
export const sayVar = (key: string) => { const words = key.replace(/_/g, ' '); return words[0].toUpperCase() + words.slice(1); };
