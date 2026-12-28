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
export type Kit = { id: string; name: string; words: RegExp; vars: Record<string, number>; order: string[]; made?: { steel?: Stuff }; build: () => Thing[] };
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
  return { sizes: own, edits: applyRules({ items, more, ...(kit.made ? { made: kit.made } : {}) }, own).edits, name: kit.name };
}
export const sayVar = (key: string) => { const words = key.replace(/_/g, ' '); return words[0].toUpperCase() + words.slice(1); };
