// Everything that can be done to a drawing, in one list. The command bar, the right-click menus, the keys and the list of keys all read it, so they never disagree.
import { reachOf } from '../lib/draw/solid';
import { asSection, bendable, bolt, capEnd, centreOf, extend, inLayers, joinBars, newForm, newFree, nodesIn, offsetShape, ownShape, roundSpots, alongLine, atSpots, lineOf, sectionOf, setForm, setLine, setPath, spinShape, split, swap, tabs, wrap } from '../lib/draw/craft';
import { align, asItem, even, itemOf, mirror, partRects, putDown, remove, repeat, setItem, setMove, shift, type NewItem, type Side } from '../lib/draw/edit';
import { bought, formNames, type FormName } from '../lib/draw/forms';
import { coreFor, coreNames, printable, type CoreKind } from '../lib/draw/core';
import { madeFrom, sheetFor } from '../lib/draw/flex';
import { freeStarts, type FreeStart } from '../lib/draw/free';
import { endsOf } from '../lib/draw/joints';
import { draw, findModel, nameOf, startSizes, type BarItem, type Drawing, type Edits, type FormItem, type Item, type ShapeItem, type View } from '../lib/draw/models';
import { colours, finishes, newKeyIn, put, putAll, sayLook, type Finish, type Look, type Op } from '../lib/draw/more';
import { addNode, dropNode, roomAt, setBow, setCorner, smoothed, straightened, type Node, type Spot } from '../lib/draw/outline';
import { tie, ties, type Tie } from '../lib/draw/rules';
import { kinds, profileOf } from '../lib/draw/section';
import { stuff, thickOf, woods, type Stuff } from '../lib/draw/stuff';
import { shownIn, units, type Unit } from '../lib/draw/sums';
import type { Order } from '../lib/draw/typed';
import { crafts } from './crafts';
import type { ToolName } from './Editor';

export type Edge = { loop: number; at: number; x: number; y: number }; // x, y: where along it, as shares of the box
export type Face = { x: number; y: number }; // a spot on the face of a sloping board, from its corner
export type Kit = {
  drawing: Drawing; edits: Edits; ids: string[]; view: View; tab: string; own: boolean;
  spot: [number, number] | null; node: Spot | null; edge: Edge | null; face: Face | null; shaping: string | null;
  unit: Unit; can: 'change' | 'note' | 'look'; can_undo: boolean; can_redo: boolean; tool: ToolName; full: boolean; apart: boolean; slicing: boolean; hiding: boolean; locked: string[]; clip: boolean; mine: { name: string; items: NewItem[] }[]; tube: number;
  change: (edits: Edits, did?: string) => void; choose: (ids: string[]) => void; go: (tab: '3D' | 'Edit' | 'Drawing' | 'Cut list') => void;
  setView: (view: View) => void; setTool: (tool: ToolName) => void; shape: (id: string | null) => void; setNode: (node: Spot | null) => void; setUnit: (unit: Unit) => void; lock: (ids: string[]) => void;
  act: (what: 'load' | 'fixAll' | 'pack' | '3mf' | 'glb' | 'obj' | 'undo' | 'redo' | 'copy' | 'cut' | 'paste' | 'fit' | 'fitChosen' | 'zoomIn' | 'zoomOut' | 'full' | 'apart' | 'slice' | 'keys' | 'say' | 'shapes' | 'letters' | 'pdf' | 'dxf' | 'step' | 'stl' | 'png' | 'csv' | 'file' | 'picture' | 'templates' | 'open' | 'share' | 'versions' | 'history' | 'order' | 'names' | 'rules' | 'sheet' | 'steps' | 'swing' | 'joints' | 'fix' | 'numbers' | 'pieces' | 'search' | 'comment' | 'stuff' | 'move3' | 'turn3' | 'stretch3' | 'dim' | 'keep' | 'about' | 'program' | 'look' | 'grid' | 'round' | 'pull') => void;
  say: (words: string) => void;
};
export type Command = {
  id: string; words: string; group: string; key?: string; // key: Ctrl K, F2, or two letters one after the other, like B E
  run?: () => void;
  ask?: { label: string; start: string; go: (mm: number) => void; plain?: boolean }; // plain: a number that is not a size
  text?: { label: string; start: string; go: (words: string) => void };
  pick?: () => { words: string; hint?: string; colour?: string; run: () => void }[];
  bad?: boolean;
  also?: string; // other words people look for it by
};
export const groups = ['Do', 'Draw', 'Edges', 'Bars', 'Steel', 'Sheet', 'Shape', 'Join', 'Line up', 'Look', 'Sizes', 'Order', 'Add', 'See', 'File'];

// One order, however it was given: typed, or picked from a list.
export function carryOut(kit: Kit, order: Order): void {
  const { drawing, edits, ids, view, spot } = kit;
  const take = (made: { edits: Edits; ids: string[] }, did: string, none = 'Choose what to do that to first.') => { if (!made.ids.length) { kit.say(none); return; } kit.change(made.edits, did); kit.choose(made.ids); if (!spot && /^Added/.test(did)) kit.act('look'); };
  const [x, y] = spot ?? (ids.length && (order.do === 'bolt' || (order.do === 'flat' && order.cut)) ? centreOf(drawing, edits, ids, view) : order.do === 'bar' ? beside(kit, order.upright ? 60 : order.long) : order.do === 'flat' && !order.cut ? beside(kit, order.w) : middle(kit));
  const list = shapesIn(kit);
  switch (order.do) {
    case 'bar': { const h = profileOf(order.section)!; take(putDown(edits, [{ type: 'bar', view, x, y, z: depthNow(kit, h.w), turn: order.upright ? 90 : 0, length: order.long, size: h.h, section: order.section } as NewItem]), 'Added a bar'); return; }
    case 'flat': {
      const part = order.cut ? under(kit, x, y) : null;
      take(putDown(edits, [{ type: 'shape', shape: order.shape, view, x, y, z: part ? (part.near + part.far) / 2 : depthNow(kit, order.t), w: order.w, h: order.h, t: order.t, ...(order.wood ? { wood: true } : {}), ...(order.cut ? { cut: true } : {}) } as NewItem]), order.cut ? 'Cut a hole' : 'Added a piece');
      return;
    }
    case 'ring': take(putDown(edits, [newForm('ring', view, x, y, depthNow(kit, 48), { section: barsIn(kit)[0] ? sectionOf(barsIn(kit)[0]) : 'pipe-48.3x2.5', p: { d: order.by, deg: 360 } })]), 'Added a ring'); return;
    case 'corner': {
      if (kit.shaping && kit.node) { const item = itemOf(edits, kit.shaping) as ShapeItem; kit.change(setPath(edits, item.id, setCorner(nodesIn(item), kit.node, order.by)), 'Changed a corner'); return; }
      if (!ids.length) { kit.say('Choose a flat piece first.'); return; }
      let next = edits;
      for (const id of ids) {
        const item = itemOf(next, id);
        const part = drawing.parts.find((one) => one.id === id);
        if (item?.type === 'shape') next = item.shape === 'square' && order.by > 0 && !item.path ? setItem(next, id, { corner: order.by }) : setPath(next, id, setCorner(nodesIn(item), null, order.by));
        else if (part?.kind === 'board') { if (order.by > 0) next = setMove(next, id, { corner: order.by }); else { const own = ownShape(next, drawing, id); if (own.ids[0]) next = setPath(own.edits, own.ids[0], setCorner(nodesIn(itemOf(own.edits, own.ids[0]) as ShapeItem), null, order.by)); } }
      }
      kit.change(next, 'Changed the corners');
      return;
    }
    case 'offset': if (list[0]) take(offsetShape(edits, list[0].id, order.by), 'Offset the edge'); else kit.say('Choose a flat piece first.'); return;
    case 'turn': if (!turnable(kit).length) { kit.say('Only pieces you added can be turned.'); return; } kit.change(turnable(kit).reduce((next, item) => setItem(next, item.id, { turn: Math.round(((item.turn ?? 0) + order.by) * 100) / 100 }), edits), 'Turned it'); return;
    case 'length': case 'width': case 'height': case 'thick': { const next = ids.reduce((done, id) => sized(done, drawing, id, order.do as 'length', order.by), edits); if (next === edits) kit.say('That size cannot be set on this piece.'); else kit.change(next, 'Changed a size'); return; }
    case 'bolt': take(bolt(edits, drawing, view, x, y, order.by), 'Added a bolt', 'Nothing there to bolt through.'); return;
    case 'shell': { const next = list.filter((item) => !item.cut && item.t > order.by).reduce((done, item) => setItem(done, item.id, { shell: order.by } as Partial<Item>), edits); if (next === edits) kit.say('Choose a solid thicker than that.'); else kit.change(next, 'Hollowed it out'); return; }
    case 'bend': { const bar = barsIn(kit)[0]; if (bar) { const deep = profileOf(sectionOf(bar))!.h; take(bendable(edits, drawing, ids[0], order.angle, order.r ?? Math.ceil((deep * 3) / 5) * 5, along(bar, kit.spot)), 'Bent it'); } else kit.say('Choose a bar or pipe first.'); return; }
    case 'copy': { const made = repeat(edits, drawing, ids, view, order.count, order.way === 'across' ? order.every : 0, order.way === 'up' ? order.every : 0); if (made.ids.length) { kit.change(made.edits, 'Made copies'); kit.choose([...ids, ...made.ids]); } else kit.say('Choose what to copy first.'); return; }
    case 'around': { if (!ids.length) { kit.say('Choose what to copy first.'); return; } const from = centreOf(drawing, edits, ids, view); const centre: [number, number] = spot && Math.hypot(spot[0] - from[0], spot[1] - from[1]) > 20 ? spot : [from[0], from[1] - 200]; const made = atSpots(edits, drawing, ids, view, roundSpots(centre, from, order.count, order.whole)); kit.change(made.edits, 'Copied round a circle'); kit.choose([...ids, ...made.ids]); return; }
    case 'move': if (ids.length) kit.change(shift(edits, ids, view, order.x, order.y, order.z), 'Moved it'); else kit.say('Choose what to move first.'); return;
    case 'name': rename(kit, order.text); return;
    case 'note': kit.change(putAll(edits, 'notes', ids.map((id) => [id, order.text])), 'Wrote a note'); return;
    case 'look': paint(kit, { f: order.f, ...(order.c ? { c: order.c } : finishes[order.f].colour ? { c: '#17181c' } : {}) }); return;
    case 'made': makeOf(kit, order.m); return;
  }
}

export const paint = (kit: Kit, look: Look | undefined) => { const to = look?.f === 'raw' ? undefined : look; kit.change(kit.ids.length ? putAll(kit.edits, 'looks', kit.ids.map((id) => [id, to])) : put(kit.edits, 'looks', 'all', to), look ? sayLook(look) || 'Took the finish off' : 'Took the finish off'); };
export const rename = (kit: Kit, name: string) => { const words = name.trim().slice(0, 60); const group = groupOf(kit); if (group && kit.ids.length > 1) kit.change(put(kit.edits, 'called', group, words || undefined), 'Named the group'); else if (kit.ids.length) kit.change(putAll(kit.edits, 'names', kit.ids.map((id) => [id, words || undefined])), 'Named it'); };
export function makeOf(kit: Kit, m: Stuff) {
  const next = kit.ids.reduce((edits, id) => {
    const item = itemOf(edits, id);
    const part = kit.drawing.parts.find((one) => one.id === id);
    if (!part) return edits;
    const t = part.kind === 'board' && !stuff[m].sheet.includes(part.t) && part.t <= 60 ? { t: thickOf(m, part.t) } : {};
    return item ? setItem(edits, id, { m, ...t } as Partial<Item>) : setMove(edits, id, { m, ...t });
  }, kit.edits);
  if (next === kit.edits) kit.say('Choose a piece first.'); else kit.change(next, `Made it ${stuff[m].name.toLowerCase()}`);
}
function sized(edits: Edits, drawing: Drawing, id: string, what: 'length' | 'width' | 'height' | 'thick', to: number): Edits {
  const item = itemOf(edits, id);
  const part = drawing.parts.find((one) => one.id === id);
  if (what === 'length') { if (item?.type === 'bar') return setItem(edits, id, { length: to }); if (item?.type === 'form' && 'long' in item.p) return setForm(edits, id, { p: { ...item.p, long: to } }); return part?.kind === 'tube' ? setMove(edits, id, { run: to }) : edits; }
  if (what === 'thick') return item?.type === 'shape' ? setItem(edits, id, { t: to }) : part?.kind === 'board' ? setMove(edits, id, { t: to }) : edits;
  if (item?.type === 'shape') return setItem(edits, id, what === 'width' ? (item.shape === 'circle' ? { w: to, h: to } : { w: to }) : { h: to });
  return part?.kind === 'board' && !item ? setMove(edits, id, what === 'width' ? { w: to } : { h: to }) : edits;
}
// Clear of the design, to its right, so nothing new lands inside something else.
export const beside = (kit: Kit, wide: number): [number, number] => { const rects = [...partRects(kit.drawing, kit.view).values()]; const [x, y] = middle(kit); return rects.length ? [Math.round(Math.max(...rects.map((r) => r.x + r.w)) + 80 + wide / 2), y] : [x, y]; };
const middle = (kit: Kit): [number, number] => { const rects = [...partRects(kit.drawing, kit.view).values()]; if (!rects.length) return [500, 500]; const [x0, x1, y0, y1] = [Math.min(...rects.map((r) => r.x)), Math.max(...rects.map((r) => r.x + r.w)), Math.min(...rects.map((r) => r.y)), Math.max(...rects.map((r) => r.y + r.h))]; return [Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2)]; };
const depthNow = (kit: Kit, t: number) => { const rects = [...partRects(kit.drawing, kit.view).values()]; if (!rects.length) return t / 2; const near = Math.min(...rects.map((r) => r.near)); const far = Math.max(...rects.map((r) => r.far)); return Math.round((kit.view === 'front' ? near + t / 2 : far - t / 2) * 10) / 10; };
const under = (kit: Kit, x: number, y: number) => { const over = [...partRects(kit.drawing, kit.view).values()].filter((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h).sort((a, b) => (kit.view === 'front' ? a.near - b.near : b.far - a.far)); return over[0] ?? null; };
const barsIn = (kit: Kit): BarItem[] => kit.ids.flatMap((id) => { const part = kit.drawing.parts.find((one) => one.id === id); const one = itemOf(kit.edits, id) ?? (part && asItem(part)); return one?.type === 'bar' ? [{ ...one, id } as BarItem] : []; });
const shapesIn = (kit: Kit): ShapeItem[] => kit.ids.flatMap((id) => { const item = itemOf(kit.edits, id); return item?.type === 'shape' ? [item] : []; });
const formsIn = (kit: Kit): FormItem[] => kit.ids.flatMap((id) => { const item = itemOf(kit.edits, id); return item?.type === 'form' ? [item] : []; });
const turnable = (kit: Kit): Item[] => kit.ids.flatMap((id) => itemOf(kit.edits, id) ?? []);
const along = (bar: BarItem, spot: [number, number] | null) => { if (!spot) return 0.5; const [a, b] = endsOf(bar); const long = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1; const k = ((spot[0] - a[0]) * (b[0] - a[0]) + (spot[1] - a[1]) * (b[1] - a[1])) / long; return Math.max(0.05, Math.min(0.95, k)); };
export const groupOf = (kit: Pick<Kit, 'edits' | 'ids'>): string | undefined => { const all = kit.ids.map((id) => kit.edits.more?.groups?.[id]); return all[0] && all.every((one) => one === all[0]) ? all[0] : undefined; };
const labelOf = (kit: Kit, id: string) => { const part = kit.drawing.parts.find((one) => one.id === id); const item = itemOf(kit.edits, id); return part?.label ?? kit.edits.more?.names?.[id] ?? (item ? nameOf(item) : 'Piece'); };

export function commands(kit: Kit): Command[] {
  const { edits, drawing, ids, view, unit, spot } = kit;
  const out: Command[] = [];
  const add = (group: string, id: string, words: string, key: string | undefined, rest: Omit<Command, 'group' | 'id' | 'words' | 'key'>) => { out.push({ group, id, words, key, ...rest }); };
  const change = kit.can === 'change';
  const take = (made: { edits: Edits; ids: string[] }, did: string, none = 'Nothing there to do that to.') => { if (!made.ids.length) { kit.say(none); return; } kit.change(made.edits, did); kit.choose(made.ids); if (!spot && /^Added/.test(did)) kit.act('look'); };
  const mm = (n: number) => shownIn(n, unit);
  const some = ids.length > 0;
  const one = ids.length === 1 ? ids[0] : null;
  const part = drawing.parts.find((each) => each.id === one);
  const item = one ? itemOf(edits, one) : undefined;
  const [bars, shapes, forms] = [barsIn(kit), shapesIn(kit), formsIn(kit)];
  const flat = part?.kind === 'board' || (item?.type === 'shape' && !item.cut);
  const pickView = (to: View) => { kit.go('Edit'); kit.setView(to); };

  if (change) {
    // The outline being worked on.
    const shaping = kit.shaping ? itemOf(edits, kit.shaping) : undefined;
    if (shaping?.type === 'shape') {
      const path = nodesIn(shaping);
      const { node, edge } = kit;
      const work = (next: Node[][], did: string) => kit.change(setPath(edits, shaping.id, next), did);
      if (node && path[node.loop]?.[node.at]) {
        const now = path[node.loop][node.at];
        const room = Math.floor(roomAt(path[node.loop], node.at, shaping.w, shaping.h) * 10) / 10;
        add('Edges', 'node-round', 'Round this corner', 'E R', { ask: { label: 'Radius', start: mm(now[3] > 0 ? now[3] : Math.min(20, room)), go: (by) => work(setCorner(path, node, by), 'Rounded a corner') } });
        add('Edges', 'node-cut', 'Cut this corner off', 'E C', { ask: { label: 'How much', start: mm(now[3] < 0 ? -now[3] : 10), go: (by) => work(setCorner(path, node, -by), 'Cut a corner') } });
        if (now[3]) add('Edges', 'node-sharp', 'Make it sharp', 'E H', { run: () => work(setCorner(path, node, 0), 'Made a corner sharp') });
        add('Edges', 'node-drop', 'Remove this point', 'Delete', { run: () => { work(dropNode(path, node), 'Removed a point'); kit.setNode(null); }, bad: true });
      }
      if (edge && path[edge.loop]?.[edge.at]) {
        const bow = path[edge.loop][edge.at][2];
        const [a, b] = [path[edge.loop][edge.at], path[edge.loop][(edge.at + 1) % path[edge.loop].length]];
        const long = Math.hypot((b[0] - a[0]) * shaping.w, (b[1] - a[1]) * shaping.h);
        add('Edges', 'edge-curve', 'Curve this edge', 'E V', { ask: { label: `Radius, ${mm(long / 2)} or more`, start: mm(bow ? (long / 4) * (Math.abs(bow) + 1 / Math.abs(bow)) : long), go: (r) => { const half = Math.asin(Math.min(1, long / 2 / Math.max(r, long / 2))); work(setBow(path, edge, Math.tan(half / 2) * (bow < 0 ? -1 : 1)), 'Curved an edge'); } } });
        if (bow) { add('Edges', 'edge-straight', 'Straighten this edge', 'E S', { run: () => work(setBow(path, edge, 0), 'Straightened an edge') }); add('Edges', 'edge-flip', 'Curve it the other way', 'E F', { run: () => work(setBow(path, edge, -bow), 'Turned a curve over') }); }
        else add('Edges', 'edge-tabs', 'Add tabs to this edge', 'E B', { ask: { label: 'How many', plain: true, start: '3', go: (n) => kit.change(tabs(edits, shaping.id, edge, Math.max(1, Math.min(40, Math.round(n))), 10), 'Added tabs') } });
        add('Edges', 'edge-point', 'Add a point here', 'E A', { run: () => work(addNode(path, edge, edge.x, edge.y), 'Added a point') });
      }
      add('Edges', 'smooth', 'Smooth it all', 'E M', { run: () => work(smoothed(path, shaping.w, shaping.h), 'Smoothed the edge') });
      add('Edges', 'straight', 'Straighten it all', 'E L', { run: () => work(straightened(path), 'Straightened the edge') });
      add('Edges', 'shape-done', 'Done with the edge', 'Enter', { run: () => kit.shape(null) });
    }
    if (kit.shaping && shaping?.type === 'form' && shaping.form === 'path' && kit.node && shaping.line!.length > 2) add('Edges', 'line-drop', 'Remove this point', 'Delete', { run: () => { kit.change(setLine(edits, shaping.id, lineIn(shaping).filter((_, i) => i !== kit.node!.at)), 'Removed a point'); kit.setNode(null); }, bad: true });

    if (some) {
      const group = groupOf(kit);
      add('Do', 'rename', ids.length > 1 && group ? 'Name the group' : 'Name it', 'F2', { text: { label: 'Name', start: ids.length > 1 && group ? edits.more?.called?.[group] ?? '' : one ? labelOf(kit, one) : '', go: (words) => rename(kit, words) } });
      if (one && forms[0]?.form === 'free') add('Do', 'pull', 'Pull its surface', 'L P', { also: 'push dent dish bump sculpt grip seat freeform smooth points', run: () => kit.act('pull') });
      if (one && (forms[0]?.form === 'block' || (forms[0]?.form === 'free' && !forms[0].p.t && !forms[0].p.layer))) add('Do', 'core', forms[0].core ? 'Make it solid again' : 'Lattice inside', 'L N', { also: 'gyroid infill lightweight honeycomb 3d print struts hollow', ...(forms[0].core ? { run: () => kit.change(setForm(edits, one, { core: undefined }), 'Made it solid') } : { pick: () => (Object.keys(coreNames) as CoreKind[]).map((kind) => ({ words: coreNames[kind], run: () => { const now = forms[0]; const m = drawing.solids.find((each) => each.part === one)?.material as Stuff; const to = printable.includes(m) ? m : 'printed'; kit.change(setForm(edits, one, { m: to, core: coreFor([now.w, now.h, now.t], to, kind) }), 'Put a lattice inside'); } })) }) });
      if (one && forms[0]?.form === 'free') add('Do', 'layers', forms[0].p.layer ? 'Make it in one piece' : 'Cut it in layers', 'L Y', { also: 'slice stack laminate sheet', ...(forms[0].p.layer ? { run: () => kit.change(inLayers(edits, one, 0), 'Made it in one piece') } : { ask: { label: 'How thick each', start: mm(18), go: (t: number) => kit.change(inLayers(edits, one, t), 'Cut it in layers') } }) });
      if (!kit.shaping && one && (flat || bars.length === 1 || forms[0]?.form === 'path')) add('Do', 'shape', flat ? 'Work on its edge' : 'Bend it by hand', 'E E', { run: () => { kit.go('Edit'); if (item) { kit.setView(item.view); kit.shape(one); } else { const made = flat ? ownShape(edits, drawing, one) : (() => { const bar = asItem(part!); return bar ? swap(edits, one, bar) : { edits, ids: [] }; })(); if (made.ids[0]) { kit.change(made.edits, 'Opened its edge'); kit.choose(made.ids); const now = itemOf(made.edits, made.ids[0])!; kit.setView(now.view); kit.shape(made.ids[0]); } } } });
      add('Do', 'copy', 'Copy', 'Ctrl C', { run: () => kit.act('copy') });
      add('Do', 'cut', 'Cut', 'Ctrl X', { run: () => kit.act('cut') });
      add('Do', 'double', 'Copy beside it', 'Ctrl D', { run: () => { take(repeat(edits, drawing, ids, view, 1, 40, view === 'top' ? 40 : 0), 'Copied it'); if (kit.tab === '3D') kit.act('move3'); } });
      add('Do', 'mirror', 'Mirror', 'D M', { run: () => take(mirror(edits, drawing, ids, view), 'Mirrored it') });
      add('Do', 'repeat', 'Repeat in a row', 'D R', { also: 'array pattern', text: { label: 'How many, and how far apart', start: '4 every 100', go: (words) => { const [, n, every] = /(\d+)\D+([\d.]+)/.exec(words) ?? []; if (n) carryOut(kit, { do: 'copy', count: Math.min(100, Number(n)), every: Number(every) * units[unit].mm, way: 'across' }); } } });
      add('Do', 'repeat-up', 'Repeat going up', 'D U', { text: { label: 'How many, and how far apart', start: '4 every 100', go: (words) => { const [, n, every] = /(\d+)\D+([\d.]+)/.exec(words) ?? []; if (n) carryOut(kit, { do: 'copy', count: Math.min(100, Number(n)), every: Number(every) * units[unit].mm, way: 'up' }); } } });
      add('Do', 'around', 'Repeat round a circle', 'D C', { also: 'polar array pattern', ask: { label: spot ? 'How many, round the spot you touched' : 'How many', plain: true, start: '6', go: (n) => carryOut(kit, { do: 'around', count: Math.max(2, Math.min(100, Math.round(n))), whole: 360 }) } });
      const lines = (edits.items ?? []).filter((each): each is FormItem => each.type === 'form' && each.form === 'path' && !ids.includes(each.id) && each.view === view);
      if (lines.length) add('Do', 'along', 'Repeat along a bent bar', 'D A', { ask: { label: 'How many', plain: true, start: '6', go: (n) => { const made = atSpots(edits, drawing, ids, view, alongLine(lineOf(lines[lines.length - 1]), Math.max(2, Math.min(100, Math.round(n))))); take(made, 'Copied along a line'); } } });
      if (ids.some((id) => itemOf(edits, id))) add('Do', 'linked', 'Copy that follows this one', 'D L', { run: () => { let next = edits; const made: string[] = []; for (const id of ids) { const from = itemOf(next, id); if (!from) continue; const like = from.like ?? newKeyIn(undefined, 'c'); next = setItem(next, id, { like }); const done = putDown(next, [{ ...itemOf(next, id)! } as NewItem]); next = shift(done.edits, done.ids, view, 40, view === 'top' ? 40 : 0); made.push(...done.ids); } take({ edits: next, ids: made }, 'Made a linked copy'); } });
      if (ids.some((id) => itemOf(edits, id)?.like)) add('Do', 'unlink', 'Stop following the others', 'D N', { run: () => kit.change(ids.reduce((next, id) => (itemOf(next, id) ? setItem(next, id, { like: undefined }) : next), edits), 'Unlinked it') });
      if (ids.length > 1) add('Do', 'group', 'Group', 'Ctrl G', { run: () => { const key = newKeyIn(edits.more?.called, 'g'); kit.change(putAll(edits, 'groups', ids.map((id) => [id, key])), 'Grouped them'); } });
      if (ids.some((id) => edits.more?.groups?.[id])) add('Do', 'ungroup', 'Ungroup', 'Ctrl Shift G', { run: () => kit.change(putAll(edits, 'groups', ids.map((id) => [id, undefined])), 'Ungrouped them') });
      add('Do', 'alike', 'Choose all like this', 'Ctrl Shift A', { also: 'select similar', run: () => { const keys = new Set(drawing.solids.filter((solid) => ids.includes(solid.part ?? '')).map((solid) => solid.piece)); const like = [...new Set(drawing.solids.filter((solid) => keys.has(solid.piece)).map((solid) => solid.part!))].filter(Boolean); kit.choose(like.length ? like : ids); } });
      add('Do', 'hide', 'Hide', 'H H', { run: () => { kit.change(putAll(edits, 'hidden', ids.map((id) => [id, 1])), 'Hid it'); kit.choose([]); } });
      add('Do', 'only', 'Show only this', 'H O', { run: () => kit.change(putAll(edits, 'hidden', drawing.parts.filter((each) => !ids.includes(each.id)).map((each) => [each.id, 1])), 'Hid the rest') });
      add('Do', 'lock', 'Lock', 'Ctrl Shift L', { run: () => { kit.lock([...new Set([...kit.locked, ...ids])]); kit.choose([]); } });
      add('Do', 'note', 'Note for the workshop', 'N N', { text: { label: 'Note', start: one ? edits.more?.notes?.[one] ?? '' : '', go: (words) => kit.change(putAll(edits, 'notes', ids.map((id) => [id, words.trim().slice(0, 400) || undefined])), 'Wrote a note') } });
      add('Do', 'keep', 'Keep for other drawings', 'N K', { text: { label: 'Name', start: one ? labelOf(kit, one) : 'My part', go: () => kit.act('keep') } });
      add('Do', 'remove', 'Remove', kit.node ? undefined : 'Delete', { run: () => { kit.change(remove(edits, ids), 'Removed it'); kit.choose([]); }, bad: true });

      if (bars.length) {
        add('Bars', 'section', 'Change the section', 'B S', { also: 'angle channel beam pipe tube profile', pick: () => sectionPicks((section) => kit.change(ids.reduce((next, id) => (itemOf(next, id) || bars.some((bar) => bar.id === id) ? asSection(next, drawing, id, section) : next), edits), 'Changed the section')) });
        if (one) {
          add('Bars', 'bend', spot ? 'Bend it here' : 'Bend it', 'B B', { ask: { label: 'Degrees', plain: true, start: '90', go: (n) => carryOut(kit, { do: 'bend', angle: Math.max(-175, Math.min(175, n)) }) } });
          add('Bars', 'split', spot ? 'Cut in two here' : 'Cut in two', 'B C', { run: () => take(split(edits, drawing, one, spot?.[0], spot?.[1]), 'Cut it in two') });
          add('Bars', 'extend', 'Run it on to the next piece', 'B X', { run: () => take(extend(edits, drawing, one, spot ?? undefined), 'Ran it on', 'Nothing in its way to run on to.') });
          const ends = (kind: 'cap' | 'plate' | 'flange', did: string) => { const bar = bars[0]; const [a, b] = endsOf(bar); const end = spot && Math.hypot(spot[0] - a[0], spot[1] - a[1]) > Math.hypot(spot[0] - b[0], spot[1] - b[1]) ? 1 : 0; const low = !spot && b[1] < a[1] ? 1 : end; take(capEnd(edits, drawing, one, low as 0 | 1, kind), did); };
          add('Bars', 'cap', 'Close the end', 'B P', { run: () => ends('cap', 'Capped the end') });
          add('Bars', 'plate', 'Base plate on the end', 'B L', { run: () => ends('plate', 'Added a base plate') });
          add('Bars', 'flange', 'Flange on the end', 'B F', { run: () => ends('flange', 'Added a flange') });
          add('Sheet', 'sleeve', 'Wrap a sleeve round it', 'W S', { ask: { label: 'Sheet thickness', start: mm(2), go: (t) => take(wrap(edits, drawing, one, 'sleeve', Math.min(12, t)), 'Wrapped a sleeve') } });
          add('Sheet', 'saddle', 'Saddle half round it', 'W A', { ask: { label: 'Sheet thickness', start: mm(2), go: (t) => take(wrap(edits, drawing, one, 'saddle', Math.min(12, t)), 'Added a saddle') } });
          add('Sheet', 'clamp', 'Clamp with ears', 'W C', { ask: { label: 'Sheet thickness', start: mm(3), go: (t) => take(wrap(edits, drawing, one, 'clamp', Math.min(12, t)), 'Added a clamp') } });
        }
        if (bars.length === 2) add('Bars', 'join', 'Make these two one bar', 'B J', { run: () => take(joinBars(edits, drawing, ids), 'Joined two bars', 'They have to be in line and the same section.') });
        add('Bars', 'roll', 'Turn it about itself', 'B R', { run: () => kit.change(ids.reduce((next, id) => { const own = asSection(next, drawing, id); const now = itemOf(own, id); return now?.type === 'bar' ? setItem(own, id, { roll: ((now.roll ?? 0) + 1) % 4 }) : own; }, edits), 'Turned it about itself') });
      }
      if (flat && one) {
        add('Edges', 'round-all', 'Round the corners', 'E O', { also: 'fillet radius', ask: { label: 'Radius', start: mm(10), go: (by) => carryOut(kit, { do: 'corner', by }) } });
        add('Edges', 'cut-all', 'Cut the corners off', 'E T', { also: 'chamfer bevel', ask: { label: 'How much', start: mm(10), go: (by) => carryOut(kit, { do: 'corner', by: -by }) } });
        const mine = (work: (edits: Edits, id: string) => { edits: Edits; ids: string[] }, did: string) => { const made = ownShape(edits, drawing, one); if (made.ids[0]) take(work(made.edits, made.ids[0]), did); };
        add('Edges', 'offset', 'Offset the edge', 'E I', { ask: { label: 'Out by, or in with a minus', start: mm(10), go: (by) => mine((next, id) => offsetShape(next, id, by), 'Offset the edge') } });
        add('Shape', 'solid', 'Pull it into a solid', 'S P', { also: 'extrude thicken', ask: { label: 'How thick', start: mm(100), go: (t) => mine((next, id) => ({ edits: setItem(next, id, { t }), ids: [id] }), 'Pulled it into a solid') } });
        add('Shape', 'spin', 'Spin it into a round part', 'S S', { also: 'revolve lathe turn', run: () => mine((next, id) => spinShape(next, id), 'Spun it round') });
        add('Shape', 'hollow', 'Hollow it out', 'S H', { also: 'shell', ask: { label: 'Wall thickness', start: mm(5), go: (by) => mine((next, id) => ({ edits: setItem(next, id, { shell: by } as Partial<Item>), ids: [id] }), 'Hollowed it out') } });
        add('Sheet', 'fold', 'Fold it', 'W F', { ask: { label: 'Degrees', plain: true, start: '90', go: (n) => mine((next, id) => foldOf(next, id, n), 'Folded it') } });
        add('Sheet', 'flex-up', 'Curve it with cuts', 'W B', { also: 'living hinge kerf bend flexible lattice plywood', ask: { label: 'Inside, across', start: mm(200), go: (d) => mine((next, id) => curveOf(next, id, d), 'Curved it') } });
        add('Sheet', 'roll-up', 'Roll it up', 'W R', { ask: { label: 'Inside, across', start: mm(100), go: (d) => mine((next, id) => rollOf(next, id, d), 'Rolled it') } });
      }
      const holes = shapes.filter((each) => each.cut && each.shape === 'circle');
      if (holes.length) add('Shape', 'hole-kind', 'Tap or countersink', 'S K', { pick: () => ([['Plain hole', undefined], ['Tapped, with a thread', 'tapped'], ['Countersunk', 'countersunk']] as [string, ShapeItem['hole']][]).map(([words, hole]) => ({ words, run: () => kit.change(holes.reduce((next, each) => setItem(next, each.id, { hole } as Partial<Item>), edits), words) })) });
      if (ids.length > 1) {
        add('Join', 'fix', ids.length > 2 ? `Join these ${ids.length}` : 'Join these two', 'J W', { also: 'weld rivet bolt screw nail glue solder fold dovetail tenon joinery', run: () => kit.act('fix') });
        const op = (kind: Op['op'], words: string, id: string, key: string) => add('Shape', id, words, key, { run: () => { kit.change(put(edits, 'ops', ids[0], { op: kind, with: ids.slice(1) }), words); kit.choose([ids[0]]); } });
        op('cut', `Cut the others out of ${labelOf(kit, ids[0]).toLowerCase()}`, 'op-cut', 'S C');
        op('add', 'Make them one piece', 'op-add', 'S A');
        op('keep', 'Keep only where they meet', 'op-keep', 'S I');
        const sides: [Side, string, string][] = [['left', 'left sides', 'Alt A'], ['centre', 'middles, across', 'Alt H'], ['right', 'right sides', 'Alt D'], ['top', 'tops', 'Alt W'], ['middle', 'middles, up and down', 'Alt V'], ['bottom', 'bottoms', 'Alt S']];
        for (const [side, words, key] of sides) add('Do', `align-${side}`, `Line up the ${words}`, key, { run: () => kit.change(align(edits, drawing, ids, view, side), 'Lined them up') });
        if (ids.length > 2) add('Do', 'even', 'Space evenly', 'Alt E', { run: () => kit.change(even(edits, drawing, ids, view), 'Spaced them evenly') });
      }
      if (one && edits.more?.ops?.[one]) add('Shape', 'op-off', 'Take it apart again', 'S U', { run: () => kit.change(put(edits, 'ops', one, undefined), 'Took it apart') });
      if (ids.length === 2) {
        const [a, b] = ids;
        const [own, to] = ids.map((id) => itemOf(edits, id));
        if (own && to) add('Sizes', 'tie', `Make ${labelOf(kit, a).toLowerCase()} follow ${labelOf(kit, b).toLowerCase()}`, 'R R', { pick: () => (Object.keys(ties) as Tie[]).flatMap((kind) => { const rule = tie(kind, own, to); return rule ? [{ words: ties[kind], run: () => kit.change(put(edits, 'rules', ...rule), 'Added a rule') }] : []; }) });
      }
      if (one && item && Object.keys(edits.more?.rules ?? {}).some((key) => key.startsWith(`${one}.`))) add('Sizes', 'untie', 'Let go of its rules', 'R U', { run: () => kit.change(putAll(edits, 'rules', Object.keys(edits.more!.rules!).filter((key) => key.startsWith(`${one}.`)).map((key) => [key, undefined])), 'Took its rules off') });
      add('Join', 'swing', 'Make it swing', 'J S', { run: () => kit.act('swing') });
      add('Join', 'step', 'Add as the next step', 'J T', { text: { label: 'What to do', start: '', go: (words) => { const at = Math.max(0, ...Object.values(edits.more?.steps ?? {}).map((each) => each.at)) + 1; kit.change(put(edits, 'steps', newKeyIn(edits.more?.steps, 's'), { at, ids, ...(words.trim() ? { words: words.trim().slice(0, 200) } : {}) }), 'Added a step'); } } });
      add('Look', 'made', 'Make it of', 'F M', { also: 'material wood steel mahogany timber', pick: () => madePicks(kit) });
      add('Sizes', 'move-by', 'Move by', 'Alt M', { text: { label: 'Across, up, back', start: '0, 0, 0', go: (words) => { const [x = 0, y = 0, z = 0] = words.split(/[, ]+/).map((n) => Number(n) * units[unit].mm); if ([x, y, z].every(Number.isFinite)) kit.change(shift(edits, ids, view, x, y, z), 'Moved it'); } } });
      if (turnable(kit).length) { add('Sizes', 'turn', 'Turn it', 'Alt R', { ask: { label: 'Degrees', plain: true, start: '45', go: (by) => carryOut(kit, { do: 'turn', by }) } }); add('Sizes', 'quarter', 'Quarter turn', 'R Q', { run: () => carryOut(kit, { do: 'turn', by: 90 }) }); add('Sizes', 'lean', 'Lean it back', 'R L', { ask: { label: 'Degrees', plain: true, start: '15', go: (by) => kit.change(turnable(kit).reduce((next, each) => setItem(next, each.id, { tilt: [((each.tilt?.[0] ?? 0) + by) % 360, each.tilt?.[1] ?? 0] }), edits), 'Leaned it') } }); add('Sizes', 'swivel', 'Swing it round', 'R S', { ask: { label: 'Degrees', plain: true, start: '15', go: (by) => kit.change(turnable(kit).reduce((next, each) => setItem(next, each.id, { tilt: [each.tilt?.[0] ?? 0, ((each.tilt?.[1] ?? 0) + by) % 360] }), edits), 'Swung it round') } }); }
      if (kit.tab === '3D') { add('Sizes', 'move3', 'Move it by hand', 'T M', { run: () => kit.act('move3') }); add('Sizes', 'turn3', 'Turn it by hand', 'T R', { run: () => kit.act('turn3') }); add('Sizes', 'stretch3', 'Stretch it by hand', 'T S', { run: () => kit.act('stretch3') }); }
    }
    add('Look', 'finish', some ? 'Finish' : 'Finish for all of it', 'F F', { also: 'texture paint galvanise polish rust varnish stain', pick: () => finishPicks(kit) });
    add('Look', 'colour', some ? 'Paint it' : 'Paint all of it', 'F C', { also: 'color colour', pick: () => colours.map(([words, c]) => ({ words, colour: c, run: () => paint(kit, { f: 'painted', c }) })) });
    if (some ? ids.some((id) => edits.more?.looks?.[id]) : edits.more?.looks) add('Look', 'bare', 'Take the finish off', 'F X', { run: () => (some ? paint(kit, undefined) : kit.change({ ...edits, more: { ...edits.more, looks: undefined } }, 'Took the finish off')) });

    crafts(kit, add, take);
    add('Add', 'draw', 'Draw by hand', 'P', { run: () => { kit.go('Edit'); kit.setTool('draw'); } });
    add('Add', 'shapes', 'Shape', 'A', { run: () => { kit.go('Edit'); kit.act('shapes'); } });
    add('Add', 'letters', 'Letters', 'A L', { run: () => { kit.go('Edit'); kit.act('letters'); } });
    add('Add', 'bar', 'Bar or pipe', 'N B', { pick: () => sectionPicks((section) => carryOut(kit, { do: 'bar', section, long: 1000, upright: false })) });
    add('Add', 'hole', spot ? 'Hole here' : 'Hole', 'N H', { ask: { label: 'Across', start: mm(12), go: (d) => holeAt(kit, 'circle', d, d) } });
    add('Add', 'slot', spot ? 'Slot here' : 'Slot', 'N S', { text: { label: 'Long by wide', start: `${mm(40)} x ${mm(12)}`, go: (words) => { const [w, h] = words.split(/[x×,* ]+/).map((n) => Number(n) * units[unit].mm); if (w > 0 && h > 0) holeAt(kit, 'slot', w, h); } } });
    add('Add', 'plate', spot ? 'Plate here' : 'Plate', 'N P', { text: { label: 'Wide by tall', start: `${mm(200)} x ${mm(200)}`, go: (words) => { const [w, h] = words.split(/[x×,* ]+/).map((n) => Number(n) * units[unit].mm); if (w > 0 && h > 0) plateAt(kit, w, h); } } });
    add('Add', 'bolt', spot ? 'Bolt here' : 'Bolt', 'N O', { pick: () => [6, 8, 10, 12, 16, 20].map((d) => ({ words: `M${d}`, hint: `${d + 1}mm hole`, run: () => carryOut(kit, { do: 'bolt', by: d }) })) });
    add('Add', 'free', 'Freeform', 'N J', { also: 'loft sweep blend organic curved handle leg vase planter stool duct sculpt sections', pick: () => (Object.keys(freeStarts) as FreeStart[]).map((start) => ({ words: freeStarts[start].name, run: () => { const all = drawing.solids.length ? drawing.solids.map(reachOf) : []; const made = putDown(edits, [newFree(start, all.length ? Math.max(...all.map((each) => each.hi[0])) + 40 : 0, all.length ? Math.min(...all.map((each) => each.lo[1])) : 0)]); take({ ...made, edits: put(made.edits, 'names', made.ids[0], freeStarts[start].name) }, `Added a ${freeStarts[start].name.toLowerCase()}`); kit.go('3D'); } })) });
    for (const [round, key] of [[0, 'N G'], [1, 'N V']] as const) add('Add', round ? 'block-round' : 'block', round ? 'Round block' : 'Block', key, { also: 'solid billet cube machined mill lathe cylinder shaft', run: () => { const all = drawing.solids.length ? drawing.solids.map(reachOf) : []; const right = all.length ? Math.max(...all.map((one) => one.hi[0])) + 40 : 0; const floor = all.length ? Math.min(...all.map((one) => one.lo[1])) : 0; const p = round ? { w: 50, h: 120, deep: 50, r: 0, round: 1 } : { w: 100, h: 40, deep: 60, r: 0, round: 0 }; take(putDown(edits, [newForm('block', 'front', right + p.w / 2, floor + p.h / 2, p.deep / 2, { p })]), round ? 'Added a round block' : 'Added a block'); kit.go('3D'); } });
    for (const [form, key] of [['path', 'N T'], ['ring', 'N R'], ['roll', 'N L'], ['flex', 'N Q'], ['fold', 'N F'], ['tray', 'N Y'], ['blend', 'N C'], ['spin', 'N U'], ['hinge', 'N I'], ['handle', 'N A'], ['lock', 'N D'], ['castor', 'N W'], ['foot', 'N E']] as [FormName, string][]) add('Add', `form-${form}`, `${formNames[form]}${spot ? ' here' : ''}`, key, { run: () => { const [x, y] = spot ?? beside(kit, (newForm(form, view, 0, 0, 0) as FormItem).w); take(putDown(edits, [newForm(form, view, x, y, depthNow(kit, bought.includes(form) ? 10 : 48))]), `Added a ${formNames[form].toLowerCase()}`); } });
    if (kit.mine.length) add('Add', 'mine', 'One of my parts', 'N M', { pick: () => kit.mine.map((each) => ({ words: each.name, run: () => { const made = putDown(edits, each.items); const [cx, cy] = centreOf(drawing, made.edits, made.ids, view); const [x, y] = spot ?? beside(kit, 400); take({ edits: shift(made.edits, made.ids, view, x - cx, y - cy), ids: made.ids }, `Added ${each.name.toLowerCase()}`); } })) });
    if (kit.clip) add('Do', 'paste', spot ? 'Paste here' : 'Paste', 'Ctrl V', { run: () => kit.act('paste') });
    add('Do', 'all', 'Choose everything', 'Ctrl A', { also: 'select all', run: () => kit.choose(drawing.parts.map((each) => each.id).filter((id) => !kit.locked.includes(id))) });
    if (Object.keys(edits.more?.hidden ?? {}).length) add('Do', 'show', 'Show everything hidden', 'H S', { run: () => kit.change(putAll(edits, 'hidden', Object.keys(edits.more!.hidden!).map((id) => [id, undefined])), 'Showed everything') });
    if (kit.locked.length) add('Do', 'unlock', 'Unlock everything', 'Ctrl Shift U', { run: () => kit.lock([]) });
    if (kit.can_undo) add('Do', 'undo', 'Undo', 'Ctrl Z', { run: () => kit.act('undo') });
    if (kit.can_redo) add('Do', 'redo', 'Redo', 'Ctrl Shift Z', { run: () => kit.act('redo') });
    add('Do', 'history', 'Go back to an earlier step', 'Ctrl H', { run: () => kit.act('history') });
    if (kit.own) add('Do', 'say', 'Say a change', '/', { run: () => kit.act('say') });
    add('Sizes', 'names', 'Named sizes', 'R N', { also: 'variables parameters formula', run: () => kit.act('names') });
    if (Object.keys(edits.more?.rules ?? {}).length) add('Sizes', 'rules', 'See the rules', 'R V', { run: () => kit.act('rules') });
    add('Sizes', 'dim', 'Put a size on the drawing', 'M D', { also: 'dimension', run: () => { kit.go('Edit'); kit.act('dim'); } });
    add('Sizes', 'guide-x', spot ? 'Upright guide here' : 'Upright guide', 'M U', { ask: { label: 'From the left', start: mm(Math.round(spot?.[0] ?? 0)), go: (at) => kit.change(put(edits, 'guides', newKeyIn(edits.more?.guides, 'l'), { view, way: 'x', at }), 'Added a guide') } });
    add('Sizes', 'guide-y', spot ? 'Level guide here' : 'Level guide', 'M L', { ask: { label: 'From the floor', start: mm(Math.round(spot?.[1] ?? 0)), go: (at) => kit.change(put(edits, 'guides', newKeyIn(edits.more?.guides, 'l'), { view, way: 'y', at }), 'Added a guide') } });
    if (edits.more?.guides) add('Sizes', 'guides-off', 'Clear the guides', 'M X', { run: () => kit.change({ ...edits, more: { ...edits.more, guides: undefined } }, 'Cleared the guides') });
    if (edits.more?.dims) add('Sizes', 'dims-off', 'Clear the sizes put on it', 'M C', { run: () => kit.change({ ...edits, more: { ...edits.more, dims: undefined } }, 'Cleared the sizes') });
    if (edits.more?.joints) add('Join', 'joints', 'See the joints', 'J L', { run: () => kit.act('joints') });
    if (edits.more?.steps) add('Join', 'steps', 'See the steps', 'J V', { run: () => kit.act('steps') });
  }
  if (drawing.solids.length) {
    add('Sizes', 'load', 'Put a load on it', 'M S', { also: 'strength stress fea simulate hold weight strong', run: () => kit.act('load') });
    if (drawing.solids.some((one) => one.material === 'steel')) add('Do', 'program', 'Program the steel', 'H P', { also: 'harden temper heat treat wear resistant hard tough strength hardness', run: () => kit.act('program') });
    add('Do', 'fix-all', 'Make it easy to make', 'H F', { also: 'dfm manufacturable check fix sort out', run: () => kit.act('fixAll') });
  }
  add('Sizes', 'measure', 'Measure', 'M', { run: () => { kit.go('Edit'); kit.setTool('measure'); } });
  add('Sizes', 'unit', `Sizes in ${units[unit].name.toLowerCase()}`, 'M I', { also: 'units inches feet metres centimetres millimetres mm cm', pick: () => (Object.keys(units) as Unit[]).map((each) => ({ words: units[each].name, run: () => kit.setUnit(each) })) });
  add('See', 'search', 'Find a piece', 'Ctrl F', { run: () => kit.act('search') });
  add('See', 'select', 'Select', 'V', { run: () => kit.setTool('select') });
  if (kit.can !== 'look') add('See', 'comment', spot ? 'Comment here' : 'Comment', 'C', { run: () => kit.act('comment') });
  add('See', 'tab-3d', 'See it in 3D', '1', { run: () => kit.go('3D') });
  add('See', 'tab-edit', 'Edit it', '2', { run: () => kit.go('Edit') });
  add('See', 'tab-drawing', 'See the drawing', '3', { run: () => kit.go('Drawing') });
  add('See', 'tab-list', 'See the cut list', '4', { run: () => kit.go('Cut list') });
  add('See', 'front', 'From the front', 'G F', { run: () => pickView('front') });
  add('See', 'side', 'From the side', 'G S', { run: () => pickView('side') });
  add('See', 'top', 'From above', 'G A', { run: () => pickView('top') });
  add('See', 'fit', 'See it all', 'Shift 1', { run: () => kit.act('fit') });
  if (some) add('See', 'fit-chosen', 'See what is chosen', 'Shift 2', { run: () => kit.act('fitChosen') });
  add('See', 'zoom-in', 'Zoom in', '+', { run: () => kit.act('zoomIn') });
  add('See', 'zoom-out', 'Zoom out', '-', { run: () => kit.act('zoomOut') });
  add('See', 'round', 'Turn it round', 'G R', { also: 'orbit rotate view 3d', run: () => kit.act('round') });
  add('See', 'grid-lines', 'Grid on or off', 'G L', { also: 'lines squares', run: () => kit.act('grid') });
  add('See', 'pieces', 'Show or hide the pieces', 'G P', { also: 'layers panel left', run: () => kit.act('pieces') });
  add('See', 'numbers', 'Show or hide the sizes', 'G N', { also: 'properties panel right', run: () => kit.act('numbers') });
  add('See', 'full', kit.full ? 'Bring the panels back' : 'Only the drawing', 'Ctrl \\', { also: 'full screen hide panels', run: () => kit.act('full') });
  add('See', 'apart', kit.apart ? 'Put together' : 'Take apart', 'G T', { run: () => { kit.go('3D'); kit.act('apart'); } });
  add('See', 'slice', kit.slicing ? 'Whole again' : 'Cut through', 'G C', { run: () => { kit.go('3D'); kit.act('slice'); } });
  add('See', 'keys', 'All the keys', '?', { run: () => kit.act('keys') });
  add('See', 'stuff', 'Compare materials', 'G M', { run: () => kit.act('stuff') });
  if (drawing.solids.length) {
    add('File', 'file', 'Save as a file', 'Ctrl S', { run: () => kit.act('file') });
    add('File', 'pdf', 'Drawing, PDF', 'Ctrl P', { run: () => kit.act('pdf') });
    add('File', 'picture', '3D picture', 'Ctrl Shift P', { run: () => { kit.go('3D'); kit.act('picture'); } });
    add('File', 'png', 'Line picture, PNG', 'O P', { run: () => kit.act('png') });
    add('File', 'pack', 'Everything for the workshop', 'O W', { also: 'zip handover handoff job card bom package', run: () => kit.act('pack') });
    add('File', '3mf', '3D print with colours, 3MF', 'O M', { run: () => kit.act('3mf') });
    add('File', 'glb', '3D for the web and phones, GLB', 'O G', { also: 'gltf', run: () => kit.act('glb') });
    add('File', 'obj', '3D for drawing programs, OBJ', 'O J', { run: () => kit.act('obj') });
    add('File', 'dxf', 'Cutting file, DXF', 'O D', { run: () => kit.act('dxf') });
    add('File', 'step', '3D file, STEP', 'O S', { also: 'export cad', run: () => kit.act('step') });
    add('File', 'stl', '3D print, STL', 'O T', { also: 'export', run: () => kit.act('stl') });
    add('File', 'csv', 'Cut list, CSV', 'O C', { run: () => kit.act('csv') });
    add('File', 'templates', 'Full size patterns, PDF', 'O F', { run: () => kit.act('templates') });
    if (change) {
      const rects = [...partRects(drawing, view)].filter(([id]) => ids.includes(id)).map(([, r]) => r);
      const around = rects.length && !spot ? Math.max(Math.max(...rects.map((r) => r.x + r.w)) - Math.min(...rects.map((r) => r.x)), Math.max(...rects.map((r) => r.y + r.h)) - Math.min(...rects.map((r) => r.y))) : 200;
      add('File', 'close-up', 'Close up on the drawing', 'O U', { also: 'detail zoom bigger', ask: { label: 'How wide a square to show', start: mm(Math.round(around)), go: (wide) => { const [x, y] = spot ?? (ids.length ? centreOf(drawing, edits, ids, view) : middle(kit)); kit.change(put(edits, 'close', newKeyIn(edits.more?.close, 'c'), { view, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, r: Math.min(5000, Math.max(5, wide / 2)) }), 'Added a close up'); } } });
      if (edits.more?.close) add('File', 'close-off', 'Clear the close ups', 'O X', { run: () => kit.change({ ...edits, more: { ...edits.more, close: undefined } }, 'Cleared the close ups') });
    }
    if (change) add('File', 'sheet', 'Title block', 'O B', { run: () => kit.act('sheet') });
    add('File', 'versions', 'Versions', 'O V', { run: () => kit.act('versions') });
    if (kit.can !== 'look') add('File', 'share', 'Share', 'Ctrl Shift S', { run: () => kit.act('share') });
  }
  if (change) add('File', 'open', 'Open a file', 'Ctrl O', { run: () => kit.act('open') });
  return out;
}

const sectionPicks = (go: (section: string) => void) => Object.values(kinds).flatMap(({ sizes }) => sizes.map((id) => { const profile = profileOf(id)!; return { words: profile.name, run: () => go(id) }; }));
const madePicks = (kit: Kit) => { const part = kit.drawing.parts.find((one) => one.id === kit.ids[0]); const bar = part && part.kind !== 'board'; const list = (Object.keys(stuff) as Stuff[]).filter((id) => !bar || stuff[id].bars); return [...list.filter((id) => woods.includes(id) || !bar || stuff[id].bars)].map((id) => ({ words: stuff[id].name, colour: stuff[id].look.color, run: () => makeOf(kit, id) })); };
const finishPicks = (kit: Kit) => { const now = kit.edits.more?.looks?.[kit.ids[0] ?? 'all']; return (Object.keys(finishes) as Finish[]).map((f) => ({ words: finishes[f].name, run: () => paint(kit, { f, ...(finishes[f].colour ? { c: now?.c ?? (f === 'stained' ? '#6e2f22' : '#17181c') } : {}) }) })); };
// A bar as one with a section of its own, whoever made it.
function foldOf(edits: Edits, id: string, angle: number) {
  const item = itemOf(edits, id) as ShapeItem;
  const half = Math.max(item.t * 6, item.h / 2);
  const turn = Math.max(-170, Math.min(170, angle));
  return swap(edits, id, { ...newForm('fold', item.view, item.x, item.y, item.z, { runs: [half, half].map((n) => Math.round(n * 10) / 10), turns: [turn], p: { long: item.w, t: Math.min(item.t, 12) }, m: item.m }), turn: item.turn, tilt: [0, 90] } as NewItem);
}
function rollOf(edits: Edits, id: string, d: number) {
  const item = itemOf(edits, id) as ShapeItem;
  const deg = Math.min(360, Math.round((item.h / (Math.PI * (d / 2 + 0.4 * item.t))) * 180));
  return swap(edits, id, { ...newForm('roll', item.view, item.x, item.y, item.z, { p: { d, deg: deg > 350 ? 360 : Math.max(10, deg), long: item.w, t: Math.min(item.t, 12) }, m: item.m }), turn: item.turn } as NewItem);
}
// Curved in the middle by a quarter turn, or as far as there is board for.
function curveOf(edits: Edits, id: string, d: number) {
  const item = itemOf(edits, id) as ShapeItem;
  const m = madeFrom(item.m ?? (item.wood ? 'plywood' : edits.made?.steel ?? 'steel'));
  const t = sheetFor(m, item.t);
  const deg = Math.max(5, Math.min(90, Math.floor((item.h / (d / 2 + t / 2)) * (180 / Math.PI))));
  const left = Math.max(0, Math.round((item.h - ((d / 2 + t / 2) * deg * Math.PI) / 180) * 5) / 10);
  return swap(edits, id, { ...newForm('flex', item.view, item.x, item.y, item.z, { p: { d, deg, long: item.w, a: left, b: left, t }, m }), turn: item.turn, tilt: [0, 90] } as NewItem);
}
const lineIn = (item: FormItem) => item.line!;
// A hole or a plate on what is under the hand: on a sloping face it lies in that face.
function holeAt(kit: Kit, shape: 'circle' | 'slot', w: number, h: number) {
  const host = kit.ids.length === 1 ? kit.drawing.parts.find((part) => part.id === kit.ids[0] && part.kind === 'board') : undefined;
  if (kit.face && host) { const made = putDown(kit.edits, [{ type: 'shape', shape, view: 'front', on: host.id, cut: true, x: kit.face.x, y: kit.face.y, z: 0, w, h, t: 5 }]); kit.change(made.edits, 'Cut a hole'); kit.choose(made.ids); return; }
  carryOut(kit, { do: 'flat', shape, w, h, t: 5, wood: false, cut: true });
}
function plateAt(kit: Kit, w: number, h: number) {
  const host = kit.ids.length === 1 ? kit.drawing.parts.find((part) => part.id === kit.ids[0] && part.kind === 'board') : undefined;
  if (kit.face && host) { const made = putDown(kit.edits, [{ type: 'shape', shape: 'square', view: 'front', on: host.id, x: kit.face.x, y: kit.face.y, z: 0, w, h, t: 5 }]); kit.change(made.edits, 'Added a plate'); kit.choose(made.ids); return; }
  carryOut(kit, { do: 'flat', shape: 'square', w, h, t: 5, wood: false, cut: false });
}

// What belongs in the short menu for each thing you can touch.
const shortLists = {
  node: ['node-round', 'node-cut', 'node-sharp', 'node-drop', 'line-drop', 'smooth', 'straight', 'shape-done'],
  edge: ['edge-curve', 'edge-straight', 'edge-flip', 'edge-point', 'edge-tabs', 'smooth', 'straight', 'shape-done'],
  bar: ['rename', 'shape', 'bend', 'arch', 'split', 'extend', 'section', 'cap', 'plate', 'hole', 'sleeve', 'finish', 'made', 'double', 'to-front', 'to-back', 'group', 'hide', 'remove'],
  flat: ['rename', 'shape', 'round-all', 'hole', 'slot', 'edge-holes', 'fold', 'edge-up', 'solid', 'finish', 'made', 'double', 'mirror', 'to-front', 'to-back', 'hide', 'remove'],
  hole: ['rename', 'hole-kind', 'double', 'around', 'repeat', 'mirror', 'remove'],
  form: ['rename', 'shape', 'section', 'finish', 'made', 'double', 'mirror', 'to-front', 'to-back', 'hide', 'remove'],
  many: ['fix', 'gusset', 'brace', 'infill', 'round-corner', 'group', 'ungroup', 'rename', 'op-cut', 'op-add', 'op-keep', 'tie', 'join', 'even', 'mirror', 'to-front', 'to-back', 'finish', 'made', 'hide', 'only', 'remove'],
  none: ['paste', 'bar', 'plate', 'hole', 'mine', 'finish', 'colour', 'all', 'show', 'unlock', 'guide-x', 'guide-y', 'comment', 'fit'],
};
export function shortList(kit: Kit, all: Command[]): Command[] {
  const one = kit.ids.length === 1 ? itemOf(kit.edits, kit.ids[0]) : undefined;
  const part = kit.drawing.parts.find((each) => each.id === kit.ids[0]);
  const kind = kit.node ? 'node' : kit.edge ? 'edge' : !kit.ids.length ? 'none' : kit.ids.length > 1 ? 'many' : one?.type === 'shape' && one.cut ? 'hole' : part?.kind === 'board' ? 'flat' : part?.kind === 'form' ? 'form' : 'bar';
  const list = shortLists[kind].flatMap((id) => all.find((each) => each.id === id) ?? []);
  return kit.can === 'change' ? list : list.filter((each) => ['comment', 'fit'].includes(each.id));
}

// Every command there is, whatever is chosen now, for the list of keys. A small made-up drawing brings out the ones that need something to work on.
export function everyCommand(kit: Kit): Command[] {
  const plate = { type: 'shape', view: 'front', shape: 'square', x: 0, y: 0, z: 3, w: 200, h: 100, t: 5 } as const;
  const bar = { type: 'bar', view: 'front', y: 500, z: 20, turn: 0, length: 400, size: 40 } as const;
  const edits: Edits = { items: [{ ...plate, id: '+1', like: 'c' }, { ...plate, id: '+2', path: [[[0, 0, 0.3, 5], [1, 0, 0, 0], [1, 1, 0, 0], [0, 1, 0, 0]]], shape: 'own', x: 300 }, { ...bar, id: '+3', x: 0 }, { ...bar, id: '+4', x: 400 }, { ...plate, id: '+5', shape: 'circle', w: 20, h: 20, cut: true }, newForm('path', 'front', 900, 0, 30), newForm('tray', 'front', 1500, 0, 100), newForm('free', 'front', 2200, 0, 100)].map((item, i) => ({ ...item, id: `+${i + 1}` }) as Item), more: { groups: { '+3': 'g', '+4': 'g' }, hidden: { '+5': 1 }, looks: { all: { f: 'galvanised' } }, joints: {}, rules: { '+1.x': '0' }, dims: {}, guides: {}, welds: {}, steps: {}, ops: { '+1': { op: 'cut', with: ['+2'] } } } };
  const model = findModel('own')!;
  const base: Kit = { ...kit, edits, drawing: draw(model, startSizes(model), 1, undefined, edits), node: null, edge: null, face: null, spot: null, shaping: null, locked: ['x'], clip: true, can: 'change', can_undo: true, can_redo: true, tab: '3D', mine: [{ name: '', items: [] }] };
  const out = new Map<string, Command>();
  for (const more of [{ ids: [] }, { ids: ['+1'] }, { ids: ['+3'] }, { ids: ['+3', '+4'] }, { ids: ['+1', '+5', '+4'] }, { ids: ['+5'] }, { ids: ['+7'] }, { ids: ['+8'] }, { ids: ['+2'], shaping: '+2', node: { loop: 0, at: 0 } }, { ids: ['+2'], shaping: '+2', edge: { loop: 0, at: 0, x: 0, y: 0 } }, { ids: ['+2'], shaping: '+2', edge: { loop: 0, at: 1, x: 0, y: 0 } }] as Partial<Kit>[]) for (const one of commands({ ...base, ...more })) if (!out.has(one.id)) out.set(one.id, one);
  return [...out.values()].map((one) => (one.id === 'op-cut' ? { ...one, words: 'Cut the others out of the first' } : one.id === 'tie' ? { ...one, words: 'Make one follow the other' } : one));
}
