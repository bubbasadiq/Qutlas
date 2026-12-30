// The heavier tools: drawing point by point, cutting back, what goes between and across bars, folded edges, lining up in depth, and copies in rows or turned over.
import { barOf, arched, boxFrame, brace, edgeFold, edgeHoles, gusset, infill, knife, lattice, onEnds, roundCorner, windowIn } from '../lib/draw/frames';
import { bring, flipOver, grid, layer, scaleAll, spaced, toFloor, touchingAll, turnAll, type Place } from '../lib/draw/arrange';
import { partRects, itemOf, putDown, setItem } from '../lib/draw/edit';
import { newForm, sectionOf } from '../lib/draw/craft';
import type { Drawing, Edits, ShapeItem } from '../lib/draw/models';
import { fits } from '../lib/draw/shop';
import { lidFor } from '../lib/draw/tray';
import { profileOf } from '../lib/draw/section';
import { stuff, type Stuff } from '../lib/draw/stuff';
import { shownIn, units } from '../lib/draw/sums';
import type { Command, Kit } from './commands';
import type { ToolName } from './Editor';

type Done = { edits: Edits; ids: string[] };
type Add = (group: string, id: string, words: string, key: string | undefined, rest: Omit<Command, 'group' | 'id' | 'words' | 'key'>) => void;
type Take = (made: Done, did: string, none?: string) => void;
// Numbers out of what was typed, in the unit people work in: 3 x 2, 150, 200
const numbers = (words: string) => (words.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
export const pens: [ToolName, string, string, string][] = [
  ['line', 'Straight lines', 'K L', 'polyline'], ['arc', 'Arc through three points', 'K A', 'radius curve'], ['curve', 'Smooth curve', 'K C', 'spline bezier curving'], ['box', 'Box, corner to corner', 'K B', 'rectangle square'], ['round', 'Circle from its middle', 'K O', 'round ellipse'], ['sides', 'Even-sided shape', 'K P', 'polygon hexagon octagon'], ['slot', 'Slot, end to end', 'K S', 'obround'],
];

export function crafts(kit: Kit, add: Add, take: Take) {
  const { edits, drawing, ids, view, unit, spot } = kit;
  const mm = (n: number) => shownIn(n, unit);
  const size = units[unit].mm;
  const some = ids.length > 0;
  const one = ids.length === 1 ? ids[0] : null;
  const bars = ids.filter((id) => barOf(edits, drawing, id));
  const part = drawing.parts.find((each) => each.id === one);
  const item = one ? itemOf(edits, one) : undefined;
  const flat = part?.kind === 'board' || (item?.type === 'shape' && !item.cut);
  const pen = (tool: ToolName) => { kit.go('Edit'); kit.choose([]); kit.setTool(tool); };

  for (const [tool, words, key, also] of pens) add('Draw', `pen-${tool}`, words, key, { also, run: () => pen(tool) });
  add('Draw', 'knife', 'Cut across with a line', 'K X', { also: 'split slice knife scissors', run: () => { kit.go('Edit'); kit.setTool('knife'); } });
  add('Draw', 'trim', 'Trim back to what crosses it', 'K T', { also: 'power trim', run: () => pen('trim') });
  add('Do', 'lasso', 'Lasso', 'L', { also: 'choose select loop round', run: () => { kit.go('Edit'); kit.setTool('lasso'); } });
  add('Do', 'invert', 'Choose the others instead', 'Ctrl Shift I', { also: 'invert selection', run: () => kit.choose(drawing.parts.map((each) => each.id).filter((id) => !ids.includes(id) && !kit.locked.includes(id))) });
  add('Do', 'kinds', 'Choose by kind', 'H K', { also: 'filter select bars plates holes material', pick: () => kindPicks(kit) });

  const [rx, ry] = spot ?? [0, 0];
  add('Add', 'box-frame', 'Box frame', 'N X', { also: 'cube weldment structure', text: { label: 'Wide, tall, deep', start: `${mm(800)} x ${mm(600)} x ${mm(400)}`, go: (words) => { const [w, h, d] = numbers(words).map((n) => n * size); if (!(Math.min(w, h, d) >= 100)) { kit.say('Give it three sizes, each 100mm or more.'); return; } const all = [...partRects(drawing, 'front').values()]; const x = spot && view === 'front' ? rx : all.length ? Math.max(...all.map((r) => r.x + r.w)) + 200 : 0; take(boxFrame(edits, { x, y: spot && view === 'front' ? ry : 0, z: 0 }, w, h, d, sectionOf({ size: kit.tube })), 'Added a box frame'); } } });

  if (some) {
    const from = kit.tab === '3D' ? 'front' : view;
    for (const [id, words, key, to, step, also] of [['to-front', 'Bring to front', ']', 'front', false, 'layer above forward'], ['to-back', 'Send to back', '[', 'back', false, 'layer below backward'], ['forward', 'One step forward', 'Ctrl ]', 'front', true, 'layer'], ['backward', 'One step back', 'Ctrl [', 'back', true, 'layer']] as const)
      add('Line up', id, words, key, { also, run: () => { const next = layer(edits, drawing, ids, from, to, step); if (next === edits) kit.say(to === 'front' ? 'Nothing is in front of it.' : 'Nothing is behind it.'); else kit.change(next, to === 'front' ? 'Brought it forward' : 'Sent it back'); } });
    add('Do', 'touching', 'Choose everything joined to it', 'H J', { also: 'select chain connected', run: () => kit.choose(touchingAll(drawing, ids).filter((id) => !kit.locked.includes(id))) });
    add('Do', 'grid', 'Rows and columns', 'D G', { also: 'array pattern linear', text: { label: 'Across x up, every', start: `3 x 2, ${mm(200)} x ${mm(200)}`, go: (words) => { const [nx = 0, ny = 1, dx = 0, dy = dx] = numbers(words); if (nx * ny < 2 || nx * ny * ids.length > 400) { kit.say('Between 2 and 400 pieces, please.'); return; } const made = grid(edits, drawing, ids, view, Math.round(nx), Math.round(ny), dx * size, dy * size); if (made.ids.length) { kit.change(made.edits, 'Made rows'); kit.choose([...ids, ...made.ids]); } } } });
    add('Do', 'mirror-up', 'Mirror, top to bottom', 'D V', { run: () => { const all = [...partRects(drawing, view).values()]; const [low, high] = [Math.min(...all.map((r) => r.y)), Math.max(...all.map((r) => r.y + r.h))]; take(flipOver(edits, drawing, ids, view, 'up', (low + high) / 2, true), 'Mirrored it'); } });
    if (spot) add('Do', 'mirror-here', 'Mirror about this spot', 'D H', { run: () => take(flipOver(edits, drawing, ids, view, 'across', spot[0], true), 'Mirrored it') });
    add('Do', 'flip-x', 'Turn it over, left to right', 'D X', { also: 'flip horizontal', run: () => take(flipOver(edits, drawing, ids, view, 'across'), 'Turned it over', 'Look straight at it first.') });
    add('Do', 'flip-y', 'Turn it over, top to bottom', 'D Y', { also: 'flip vertical', run: () => take(flipOver(edits, drawing, ids, view, 'up'), 'Turned it over', 'Look straight at it first.') });
    add('Sizes', 'scale', 'Bigger or smaller', 'D S', { also: 'scale enlarge shrink', ask: { label: 'Percent of now', plain: true, start: '150', go: (n) => (n >= 5 && n <= 1000 ? take(scaleAll(edits, drawing, ids, view, n / 100), 'Changed its size') : kit.say('Between 5 and 1000 percent.')) } });
    add('Line up', 'floor', 'Down to the floor', 'Q G', { also: 'ground drop', run: () => kit.change(toFloor(edits, drawing, ids), 'Put it on the floor') });
  }
  if (ids.length > 1) {
    const places: [Place, string, string, string][] = [
      ['over', 'over', 'Middles on the first one', 'Q O'], ['rightOf', 'right', 'Touching, to the right of the first', 'Q R'], ['leftOf', 'left', 'Touching, to the left of the first', 'Q L'], ['onTop', 'top', view === 'top' ? 'Touching, behind the first' : 'Touching, on top of the first', 'Q T'], ['under', 'under', view === 'top' ? 'Touching, in front of the first' : 'Touching, under the first', 'Q U'],
      ['before', 'before', 'Against its near face', 'Q N'], ['behind', 'behind', 'Against its far face', 'Q F'], ['nearFace', 'near', 'Near faces level', 'Q I'], ['midFace', 'mid', 'Middles level, in depth', 'Q M'], ['farFace', 'far', 'Far faces level', 'Q B'],
    ];
    for (const [how, id, words, key] of places) add('Line up', `place-${id}`, words, key, { also: 'mate align flush concentric coincident', run: () => kit.change(bring(edits, drawing, ids, view, how), 'Lined them up') });
    for (const [way, words, key] of [['across', 'Same gap across', 'Q A'], ['up', 'Same gap up', 'Q V']] as const) add('Line up', `gap-${way}`, words, key, { also: 'distribute spacing', ask: { label: 'Gap between each', start: mm(100), go: (gap) => kit.change(spaced(edits, drawing, ids, view, way, gap), 'Spaced them') } });
    add('Sizes', 'turn-all', 'Turn them as one', 'D T', { also: 'rotate together', ask: { label: 'Degrees', plain: true, start: '90', go: (n) => take(turnAll(edits, drawing, ids, view, n, spot ?? undefined), 'Turned them', 'They have to face this way. Look straight at them first.') } });
  }
  if (bars.length === 2 && ids.length === 2) {
    const meet = 'They have to meet, and lie side by side in this view.';
    const run = 'They have to run side by side.';
    const bays = 'They have to run side by side, with room for that many. Try fewer.';
    add('Steel', 'gusset', 'Plate in the corner', 'B G', { also: 'gusset rib stiffener triangle', ask: { label: 'Along each bar', start: mm(150), go: (n) => take(gusset(edits, drawing, ids, n, 6), 'Added corner plates', meet) } });
    add('Steel', 'brace', 'Brace across the corner', 'B K', { also: 'diagonal knee strut', ask: { label: 'Along each bar', start: mm(300), go: (n) => take(brace(edits, drawing, ids, n), 'Added a brace', meet) } });
    add('Steel', 'round-corner', 'Bend them round the corner', 'B O', { also: 'fillet radius one bar', ask: { label: 'Bend radius', start: mm(Math.ceil((profileOf(sectionOf(barOf(edits, drawing, bars[0])!))!.h * 3) / 10) * 10), go: (r) => take(roundCorner(edits, drawing, ids, Math.max(5, r)), 'Bent them into one', meet) } });
    add('Steel', 'infill', 'Fill between them with bars', 'B I', { also: 'gate railing balusters pickets rungs', ask: { label: 'Biggest gap', start: mm(100), go: (gap) => { const own = barOf(edits, drawing, bars[0])!; const thin = own.size >= 40 && !own.section ? sectionOf({ size: 20 }) : undefined; take(infill(edits, drawing, ids, Math.max(10, gap), thin), 'Filled between them', run); } } });
    add('Steel', 'lattice', 'Zigzag between them', 'B Z', { also: 'truss lattice web warren', ask: { label: 'How many bays', plain: true, start: '6', go: (n) => take(lattice(edits, drawing, ids, Math.round(n)), 'Made a truss', bays) } });
    add('Steel', 'truss', 'Uprights and slopes between them', 'B U', { also: 'truss pratt web', ask: { label: 'How many bays', plain: true, start: '6', go: (n) => take(lattice(edits, drawing, ids, Math.round(n), true), 'Made a truss', bays) } });
  }
  if (bars.length) {
    if (one) {
      add('Steel', 'arch', 'Arch it', 'B A', { also: 'curve camber rolled', ask: { label: 'Rise in the middle, or a dip with a minus', start: mm(Math.round((barOf(edits, drawing, one)!.length * 0.12) / 5) * 5), go: (rise) => take(arched(edits, drawing, one, rise), 'Arched it', 'No more than half its length.') } });
    }
    add('Steel', 'close-ends', 'Close every open end', 'B E', { also: 'caps', run: () => take(onEnds(edits, drawing, bars, 'cap', false), 'Closed the ends', 'No open ends here.') });
    add('Steel', 'feet', 'Base plate on every foot', 'B Q', { also: 'legs floor plates', run: () => take(onEnds(edits, drawing, bars, 'plate', true), 'Added base plates', 'None of these stand on the floor.') });
  }
  if (one && (flat || (item?.type === 'form' && item.form === 'fold'))) {
    add('Sheet', 'edge-up', 'Turn an edge up', 'W E', { also: 'edge flange lip', ask: { label: 'How deep', start: mm(40), go: (n) => take(edgeFold(edits, drawing, one, 'flange', Math.max(8, n)), 'Turned an edge up') } });
    add('Sheet', 'edges-up', 'Turn two edges up', 'W U', { also: 'channel tray flange lip', ask: { label: 'How deep', start: mm(40), go: (n) => take(edgeFold(edits, drawing, one, 'flange', Math.max(8, n), true), 'Turned two edges up') } });
    add('Sheet', 'hem', 'Fold the edges flat', 'W H', { also: 'hem safe edge', run: () => take(edgeFold(edits, drawing, one, 'hem', 0, true), 'Hemmed it') });
    add('Sheet', 'step-fold', 'Step it', 'W J', { also: 'jog joggle offset', ask: { label: 'How high', start: mm(20), go: (n) => take(edgeFold(edits, drawing, one, 'step', Math.max(8, n)), 'Stepped it') } });
  }
  if (item?.type === 'form' && item.form === 'tray') {
    const { p } = item;
    const lap = Math.max(15, Math.ceil(p.t * 8));
    // Turned over and dropped on top, so its sides hang outside the tray's.
    add('Sheet', 'lid', 'Lid for it', 'W L', { also: 'cover box enclosure', run: () => { const lid = lidFor(p, lap); const tall = Math.max(p.front, p.back, p.left, p.right); const up = tall / 2 + p.t + 0.1 - lap / 2; if (item.tilt?.some(Boolean) || item.turn || item.view === 'side') { kit.say('Stand it level first, then make its lid.'); return; } take(putDown(edits, [{ ...newForm('tray', item.view, item.x, item.y, item.z, { p: lid, ...(item.m ? { m: item.m } : {}) }), ...(item.view === 'top' ? { tilt: [180, 0] as [number, number], z: item.z + up } : { turn: 180, y: item.y + up })}]), 'Made a lid'); } });
  }
  const round = (edits.items ?? []).filter((each): each is ShapeItem => ids.includes(each.id) && each.type === 'shape' && Boolean(each.cut) && each.shape === 'circle');
  if (round.length) add('Shape', 'hole-for', 'Size it for a bolt or bearing', 'E W', { also: 'clearance tolerance fit thread tapped bearing press h7 iso', pick: () => fits.flatMap(({ group, list }) => list.map(({ name, fit }) => ({ words: name, hint: group, run: () => kit.change(round.reduce((next, hole) => setItem(next, hole.id, { w: fit.d, h: fit.d, hole: fit.kind, fit: fit.note } as Partial<ShapeItem>), edits), `Sized it for ${name}`) }))) });
  if (one && flat) {
    add('Shape', 'edge-holes', 'Holes round the edge', 'E U', { also: 'bolt pattern perimeter', text: { label: 'Across, in from the edge, every', start: `${mm(10)}, ${mm(20)}, ${mm(150)}`, go: (words) => { const [d = 0, inset = d * 2, every] = numbers(words).map((n) => n * size); if (!(d >= 2)) { kit.say('Give the hole a size.'); return; } take(edgeHoles(edits, drawing, one, d, Math.max(inset, d), every), 'Cut holes round it', 'No room for them. Make them smaller or closer to the edge.'); } } });
    add('Shape', 'corner-holes', 'A hole in each corner', 'E K', { also: 'bolt pattern', text: { label: 'Across, in from the edge', start: `${mm(10)}, ${mm(20)}`, go: (words) => { const [d = 0, inset = d * 2] = numbers(words).map((n) => n * size); if (!(d >= 2)) { kit.say('Give the hole a size.'); return; } take(edgeHoles(edits, drawing, one, d, Math.max(inset, d)), 'Cut four holes', 'No room for them.'); } } });
    add('Shape', 'window', 'Open the middle', 'S W', { also: 'window cut out lighten rim frame', ask: { label: 'Rim to leave', start: mm(40), go: (rim) => take(windowIn(edits, drawing, one, Math.max(5, rim)), 'Opened the middle', 'No room for that rim.') } });
  }
  if (some) add('Sizes', 'cut-line', 'Cut it at a level', 'K Z', { also: 'split saw', ask: { label: 'From the floor', start: mm(Math.round([...partRects(drawing, 'front')].filter(([id]) => ids.includes(id)).reduce((sum, [, r], _, all) => sum + (r.y + r.h / 2) / all.length, 0))), go: (at) => take(knife(edits, drawing, 'front', [-1e5, at], [1e5, at], ids), 'Cut it', 'That level does not go through it.') } });
  if (drawing.solids.length) add('Sizes', 'about', some ? 'Weight and area of this' : 'Weight and area', 'M W', { also: 'mass properties centre of gravity volume paint surface', run: () => kit.act('about') });
  const [x, y] = spot ?? (() => { const all = [...partRects(drawing, view).values()]; return all.length ? [Math.round(Math.max(...all.map((r) => r.x + r.w)) + 200), Math.round((Math.min(...all.map((r) => r.y)) + Math.max(...all.map((r) => r.y + r.h))) / 2)] : [500, 500]; })();
  add('Add', 'form-spiral', spot ? 'Spiral here' : 'Spiral', 'N Z', { also: 'helix spring coil', run: () => take(putDown(edits, [newForm('spiral', view, x, y, 25, { section: 'rod-12' })]), 'Added a spiral') });
}

// Everything of one kind, or one material.
function kindPicks(kit: Kit): { words: string; hint?: string; run: () => void }[] {
  const { drawing, edits } = kit;
  const free = drawing.parts.filter((part) => !kit.locked.includes(part.id));
  const list: [string, string[]][] = [
    ['Bars', free.filter((part) => part.kind === 'tube' || part.kind === 'slant').map((part) => part.id)], ['Plates and boards', free.filter((part) => part.kind === 'board').map((part) => part.id)], ['Bent, rolled and bought', free.filter((part) => part.kind === 'form').map((part) => part.id)],
    ['Holes and cut-outs', (edits.items ?? []).filter((item) => item.type === 'shape' && item.cut).map((item) => item.id)],
    ...Object.entries(sections(drawing, edits, free.map((part) => part.id))),
    ...[...new Set(drawing.solids.map((solid) => solid.material))].filter((id): id is Stuff => id !== 'panel').map((id): [string, string[]] => [stuff[id].name, [...new Set(drawing.solids.filter((solid) => solid.material === id && solid.part).map((solid) => solid.part!))].filter((each) => !kit.locked.includes(each))]),
  ];
  return list.filter(([, found]) => found.length).map(([words, found]) => ({ words, hint: String(found.length), run: () => kit.choose(found) }));
}
const sections = (drawing: Drawing, edits: Edits, ids: string[]) => ids.reduce<Record<string, string[]>>((all, id) => { const bar = barOf(edits, drawing, id); const name = bar && profileOf(sectionOf(bar))?.name; return name ? { ...all, [name]: [...(all[name] ?? []), id] } : all; }, {});
