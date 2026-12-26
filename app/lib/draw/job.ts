// The pieces every drawing is made of, the changes people make to them by hand, and the cut list that comes out.
import type { MultiPolygon, Polygon } from 'polygon-clipping';
import { combine } from './combine.ts';
import { sections, type CutLine } from '../steel.ts';
import { fromEnds, partLines, solveJoints, type Joint } from './joints.ts';
import { isMetal, stuff, thickOf, type Group, type Made, type Stuff } from './stuff.ts';
import { areaOf, lengthOf, shapeOutline, stencil, turned, type Loop, type ShapeName } from './shapes.ts';

export type Vec = [number, number, number];
export type Hole = { x: number; y: number; d: number };
export type Material = 'steel' | 'stainless' | 'aluminium' | 'wood' | 'plywood' | 'hardwood' | 'granite' | 'panel'; // wood: board of any kind. panel: shown so the drawing makes sense, not made by us
// A box: a corner, and its three edges, at any angle. `face` cuts the u-v side to another shape: a disc, rounded corners, a bend.
export type Solid = { label: string; material: Material; hollow?: number; at: Vec; u: Vec; v: Vec; w: Vec; holes?: Hole[]; face?: Loop; inner?: Loop[]; seam?: boolean; piece?: string; part?: string; bites?: Bite[] }; // bites: shapes cut right through it, from one side to the other. holes sit on the u-v face; a seam is one slice of a bend; piece links to the cut list and part to the piece as it was placed; inner are openings through the face
// A shape cut through a bar, as seen in the view it was drawn in, in millimetres of the whole drawing.
export type Bite = { view: View; loops: Loop[] };
export type Flat = { width: number; height: number; outline: [number, number][]; holes: Hole[]; bends: [number, number, number, number][]; disc?: boolean; corner?: number; pattern?: string; loops?: Loop[] }; // loops: every line to cut, where the edge is not a plain rectangle or disc
export type Piece = {
  key: string;
  label: string;
  material: Material;
  size: string;
  quantity: number; // for all the units asked for
  line?: CutLine; // steel is priced from this
  flat?: Flat; // anything cut from sheet or board has a cutting file
  thickness?: number;
  kg: number; // one of them, about
  bar?: { sectionId: string; length: number }; // what it is cut from, when it is not priced by the length
  open?: number; // how much of it is holes, from 0 to 1, once a pattern is cut in it
};
export type Drawing = { solids: Solid[]; pieces: Piece[]; checks: string[]; engineer: string; span: Vec; parts: Part[]; loose: string[]; missed: string[] }; // missed: cut-outs with nothing under them

// Which way you look at something to work on it. Across and up are the directions on screen, into is away from you.
export type View = 'front' | 'side' | 'top';
export const ways: Record<View, { across: 0 | 1 | 2; up: 0 | 1 | 2; into: 0 | 1 | 2 }> = { front: { across: 0, up: 1, into: 2 }, side: { across: 2, up: 1, into: 0 }, top: { across: 0, up: 2, into: 1 } };

// Something added by hand. x and y are its middle as seen in its view, z is how far in. All in mm.
type Placed = { id: string; view: View; x: number; y: number; z: number; turn?: number };
// join: drawn to the middle of what it meets, and cut to fit. shelf: carries a board, once the drawing has depth.
// A pattern of holes cut all over a flat piece: how big, how far apart, and how much plain edge to leave.
export type Fill = { shape: 'circle' | 'hexagon' | 'diamond' | 'square'; size: number; gap: number; edge: number };
export const mostHoles = 400;
export type BarItem = Placed & { type: 'bar'; m?: Stuff; length: number; size: number; join?: boolean; shelf?: 'wood' | 'steel' };
export type ShapeItem = Placed & { type: 'shape'; m?: Stuff; fill?: Fill; shape: ShapeName; w: number; h: number; t: number; band?: number; corner?: number; flip?: boolean; wood?: boolean; cut?: boolean; text?: string; loops?: Loop[] }; // band: only the outline, this wide. cut: taken out instead of added
export type Item = BarItem | ShapeItem;
// A change to a piece the drawing made: where it went, how long, how thick.
export type Move = { d?: Vec; run?: number; size?: number; w?: number; h?: number; t?: number; corner?: number; m?: Stuff; fill?: Fill };
export type Edits = { made?: Made; gone?: string[]; moved?: Record<string, Move>; items?: Item[] };

type Cut = { disc?: boolean; corner?: number };
export type Part = { id: string; label: string; item?: Item; run?: number; m?: Stuff } & ( // run: end to end, for a bar made of several lengths
  | { kind: 'tube'; size: number; at: Vec; axis: 0 | 1 | 2; length: number; holes: number; mitre?: Vec }
  | { kind: 'slant'; size: number; from: Vec; to: Vec; side: Vec; lean?: [number, number]; up?: Vec } // lean: how far each end slopes for each mm across
  | { kind: 'board'; material: Material; t: number; at: Vec; u: Vec; v: Vec; holes: Hole[]; cut: Cut; loops?: Loop[]; fill?: Fill }
);
type Bare<T> = T extends Part ? Omit<T, 'id'> : never;

export const round = (value: number) => Math.round(value * 10) / 10;
const wallOf = (id: string) => Number(id.split('x').pop());
export const tubes: Record<number, string> = { 20: 'tube-20x20x1.5', 25: 'tube-25x25x1.5', 40: 'tube-40x40x2', 50: 'tube-50x50x2', 60: 'tube-60x60x2', 75: 'tube-75x75x3', 100: 'tube-100x100x3' };
export const tubeWall = (size: number) => wallOf(tubes[size]);

// Collects pieces as a model is built, and groups the identical ones into a cut list.
export class Job {
  solids: Solid[] = [];
  pieces = new Map<string, Piece>();
  checks: string[] = [];
  engineer = '';
  units: number;
  edits: Edits;
  deep = 0; // front to back, for drawings made from a blank sheet
  private parts: Part[] = [];
  private counts = new Map<string, number>();
  private struck = new Set<string>();
  private through: ShapeItem[] = []; // cut-outs that miss every board, so they go through the bars they cross
  constructor(units: number, edits: Edits = {}) { this.units = units; this.edits = edits; }

  private add(key: string, piece: Omit<Piece, 'quantity' | 'key'>) {
    const found = this.pieces.get(key);
    if (found) {
      found.quantity += this.units;
      if (!found.label.toLowerCase().split(', ').includes(piece.label.toLowerCase())) found.label += `, ${piece.label.toLowerCase()}`;
    } else this.pieces.set(key, { ...piece, key, quantity: this.units });
    return key;
  }

  // What a piece is really made of: its own choice, else the one for the whole design, else what it started as.
  // A timber frame still has metal plates and brackets, and only some materials come as a length.
  private of(group: Material, bar: boolean, own?: Stuff): Stuff {
    if (group === 'panel') return 'steel';
    const made = own ?? (group === 'steel' || group === 'wood' ? this.edits.made?.[group] : undefined) ?? group;
    if (bar) return stuff[made].bars ? made : 'steel';
    return group === 'steel' && !own && !isMetal(made) && !this.loosePlate ? 'steel' : made;
  }
  loosePlate = false; // the drawing is one plain plate, so it can be anything flat
  // How thick a board is once its material is known, so the rest of the drawing can allow for it.
  thick(group: Group, t: number): number {
    const made = this.of(group, false);
    if (made === group) return t;
    return thickOf(made, group === 'wood' || this.loosePlate ? this.edits.made?.thick ?? t : t);
  }

  private show(solid: Solid, key?: string) { this.solids.push({ ...solid, piece: key }); }

  // A square tube from one point, running along one axis. `at` is its lowest corner. A mitred one is cut at 45 degrees at both ends, `mitre` pointing to its short side.
  tube(label: string, size: number, at: Vec, axis: 0 | 1 | 2, length: number, holes = 0, mitre?: Vec) { this.place({ kind: 'tube', label, size, at, axis, length, holes, mitre }); }

  // A square tube at any angle, along the line through its middle. `side` is the way one of its faces looks.
  slant(label: string, size: number, from: Vec, to: Vec, side: Vec) { this.place({ kind: 'slant', label, size, from, to, side }); }

  // A flat plate or board. The face runs along u and v, the thickness along w.
  board(label: string, material: Material, t: number, at: Vec, u: Vec, v: Vec, holes: Hole[] = [], cut: Cut = {}) { this.place({ kind: 'board', label, material, t, at, u, v, holes, cut }); }

  // Four tubes round an opening, square to each other or mitred.
  ring(names: [string, string], a: number, at: Vec, W: number, H: number, mitred: boolean, sideHoles = 0) {
    const [x, y, z] = at;
    this.tube(names[0], a, [x, y, z], 0, W, 0, mitred ? [0, 1, 0] : undefined);
    this.tube(names[0], a, [x, y + H - a, z], 0, W, 0, mitred ? [0, -1, 0] : undefined);
    this.tube(names[1], a, mitred ? [x, y, z] : [x, y + a, z], 1, mitred ? H : H - 2 * a, sideHoles, mitred ? [1, 0, 0] : undefined);
    this.tube(names[1], a, mitred ? [x + W - a, y, z] : [x + W - a, y + a, z], 1, mitred ? H : H - 2 * a, sideHoles, mitred ? [-1, 0, 0] : undefined);
  }

  private place(part: Bare<Part>) {
    const n = (this.counts.get(part.label) ?? 0) + 1;
    this.counts.set(part.label, n);
    this.parts.push({ ...part, id: `${part.label}~${n}` } as Part);
  }

  private showTube({ label, size, at, axis, length, holes, mitre, id: part, m }: Extract<Part, { kind: 'tube' }>) {
    const id = tubes[size];
    const material = this.of('steel', true, m);
    const run = unitAt(axis, length);
    const [side1, side2] = ([0, 1, 2] as const).filter((i) => i !== axis).map((i) => unitAt(i, size));
    const { bites, cut } = this.bitesIn({ label, material, at, u: run, v: side1, w: side2 }, at, scaled(run, 1 / length), size);
    const key = this.bar(label, material, id, length, holes, Boolean(mitre), Boolean(mitre), undefined, cut);
    if (mitre) {
      const side = mitre.findIndex((n) => n !== 0);
      const start = mitre[side] > 0 ? at : plus(at, unitAt(side as 0 | 1 | 2, size));
      this.show({ label, material, at: start, u: run, v: scaled(mitre, size), w: unitAt((3 - axis - side) as 0 | 1 | 2, size), face: [[0, 0], [length, 0], [length - size, size], [size, size]], part, bites }, key);
      return;
    }
    const edges = ([0, 1, 2] as const).map((i) => (i === axis ? run : unitAt(i, size)));
    this.show({ label, material, hollow: material === 'hardwood' ? undefined : wallOf(id), at, u: edges[0], v: edges[1], w: edges[2], part, bites }, key);
  }

  private showSlant(part_: Extract<Part, { kind: 'slant' }>) {
    const material = this.of('steel', true, part_.m);
    const { label, size, from, to, side, id: part } = part_;
    const id = tubes[size];
    const run = minus(to, from);
    const length = Math.hypot(...run);
    if (part_.lean) {
      const U = scaled(run, 1 / length);
      const D = scaled(side, 1 / Math.hypot(...side));
      const N = part_.up ?? cross(D, U);
      const [a, b] = part_.lean.map((lean) => [(-lean * size) / 2, (lean * size) / 2]);
      const start = Math.min(...a);
      const long = length + Math.max(...b) - start;
      const square: Loop = [[a[0] - start, 0], [length + b[0] - start, 0], [length + b[1] - start, size], [a[1] - start, size]];
      // On a very short bar the two end cuts can meet before they reach the far side, which leaves a point.
      const [low, high] = [length + b[0] - a[0], length + b[1] - a[1]];
      const meet = low / (low - high);
      const tip: [number, number] = [a[0] - start + (a[1] - a[0]) * meet, size * meet];
      const face: Loop = low > 0 && high > 0 ? square : low > 0 ? [square[0], square[1], tip] : [tip, square[2], square[3]];
      const angles = part_.lean.map((lean) => Math.round((Math.atan(Math.abs(lean)) * 180) / Math.PI));
      const solid = { label, material, at: plus(from, plus(scaled(U, start), plus(scaled(N, -size / 2), scaled(D, -size / 2)))), u: scaled(U, long), v: scaled(N, size), w: scaled(D, size), face, part };
      const { bites, cut } = this.bitesIn(solid, plus(from, scaled(U, start)), U, size);
      this.show({ ...solid, bites }, this.bar(label, material, id, long, 0, true, false, angles, cut));
      return;
    }
    const other = scaled(cross(run, side), size / Math.hypot(...cross(run, side)));
    const one = scaled(side, size / Math.hypot(...side));
    const at = minus(minus(from, scaled(one, 0.5)), scaled(other, 0.5));
    const solid = { label, material, hollow: material === 'hardwood' ? undefined : wallOf(id), at, u: one, v: other, w: run, part };
    const { bites, cut } = this.bitesIn(solid, from, scaled(run, 1 / length), size);
    this.show({ ...solid, bites }, this.bar(label, material, id, length, 0, run.filter((n) => Math.abs(n) > 0.5).length > 1, false, undefined, cut));
  }

  // The shapes cut through a bar: where they land on it, in words for the workshop, and how much they take away.
  private bitesIn(solid: Solid, from: Vec, along: Vec, size: number): { bites?: Bite[]; cut?: { words: string[]; area: number; key: string } } {
    const found = this.through.flatMap((item) => {
      const { across, up, into } = ways[item.view];
      const corners = cornersOf(solid);
      const deep = corners.map((p) => p[into]);
      if (item.z < Math.min(...deep) - 1 || item.z > Math.max(...deep) + 1) return [];
      const loops = worldLoops(item).flat().map((loop) => loop.map((p): [number, number] => [p[across], p[up]]));
      const on = combine('intersection', asPolygons(loops), [hullOf(corners.map((p) => [p[across], p[up]]))]);
      const area = Math.abs(on.flat().reduce((sum, loop) => sum + areaOf(loop as Loop), 0));
      if (area < 20) return [];
      this.struck.add(item.id);
      const run = Math.round(dot(minus(worldAt(item, 0, 0), from), along) * 100) / 100; // settled first, so a hair either way cannot change the size said
      const name = item.shape === 'circle' && Math.abs(item.w - item.h) < 0.1 && !item.band ? `${round(item.w)}mm hole` : `${round(item.w)} x ${round(item.h)}mm ${shapeNames[item.shape].toLowerCase()} cut`;
      return [{ bite: { view: item.view, loops }, area, words: `${name} through it, ${Math.max(0, Math.round(run))}mm from one end`, key: `${item.view}${name}${Math.round(run)}${item.turn ?? 0}${item.band ?? ''}${Math.round(Math.round(area * 100) / 100)}` }];
    });
    return found.length ? { bites: found.map((one) => one.bite), cut: { words: found.map((one) => one.words), area: found.reduce((sum, one) => sum + one.area, 0) * (solid.hollow ? 2 * wallOf(tubes[size]) : size), key: found.map((one) => one.key).join() } } : {};
  }

  // A board, less anything cut out of it.
  private showBoard(board: Extract<Part, { kind: 'board' }>, cuts: ShapeItem[]) {
    const { label, at, u, v, id: part } = board;
    const material = this.of(board.material, false, board.m);
    const t = (board.m || board.item) && material !== board.material && !stuff[material].sheet.includes(board.t) ? thickOf(material, board.t) : board.t;
    const width = Math.hypot(...u);
    const height = Math.hypot(...v);
    const U = scaled(u, 1 / width);
    const V = scaled(v, 1 / height);
    const across = cross(u, v);
    const w = scaled(across, t / Math.hypot(...across));
    const holes = [...board.holes];
    const plain = board.loops ?? [outlineOf(width, height, board.cut)];
    const shapes: Polygon[] = [];
    for (const item of cuts) {
      const { into } = ways[item.view];
      if (Math.abs(w[into]) < t * 0.99 || item.z < Math.min(at[into], at[into] + w[into]) - 1 || item.z > Math.max(at[into], at[into] + w[into]) + 1) continue;
      const local = (p: Vec): [number, number] => [dot(minus(p, at), U), dot(minus(p, at), V)];
      const loops = worldLoops(item).map((polygon) => polygon.map((loop) => loop.map(local)));
      const middle = local(worldAt(item, 0, 0));
      const clear = Math.min(middle[0], middle[1], width - middle[0], height - middle[1]) > item.w / 2 + 1;
      if (item.shape === 'circle' && !item.band && Math.abs(item.w - item.h) < 0.1 && clear && !board.loops && !holes.some((hole) => Math.hypot(hole.x - middle[0], hole.y - middle[1]) < (hole.d + item.w) / 2 + 1)) holes.push({ x: middle[0], y: middle[1], d: item.w });
      else shapes.push(...loops);
    }
    const left: MultiPolygon = shapes.length ? combine('difference', asPolygons(plain), ...shapes.map((shape): MultiPolygon => [shape])) : asPolygons(plain);
    const clean = left.map((polygon) => polygon.map((ring, i) => tidyLoop(ring, i === 0))).filter((polygon) => Math.abs(areaOf(polygon[0])) > 25);
    // A pattern goes in last, keeping clear of every edge and hole already there.
    const pattern = board.fill && clean.length ? filled(board.fill, clean, holes) : null;
    if (pattern?.length === 0) this.checks.push(`${label}: no room for that pattern, or more than ${mostHoles} holes.`);
    if (pattern && board.fill!.shape === 'circle') holes.push(...pattern.map(([x, y]) => ({ x, y, d: board.fill!.size })));
    else if (pattern) for (const [x, y] of pattern) clean.find(([outer]) => inLoop([x, y], outer))!.push(holeLoop(board.fill!, x, y));
    const special = shapes.length > 0 || Boolean(board.loops) || Boolean(pattern?.length && board.fill!.shape !== 'circle');
    const loops = special ? clean.flat() : undefined;
    const key = this.flat(label, material, t, { width, height, outline: plain[0], holes, bends: [], ...(pattern?.length ? { pattern: board.fill!.shape === 'circle' ? 'pattern' : `${pattern.length} ${{ hexagon: 'honeycomb', diamond: 'diamond', square: 'square' }[board.fill!.shape as string]} holes, ${round(board.fill!.size)}mm across` } : {}), ...(special ? { loops } : board.cut) });
    for (const [face, ...inner] of clean) this.show({ label, material, at, u, v, w, holes: holes.filter((hole) => clean.length === 1 || inLoop([hole.x, hole.y], face)), face: special || face.length > 4 ? face : undefined, inner: inner.length ? inner : undefined, part }, key);
  }

  private bar(label: string, material: Stuff, id: string, length: number, holes: number, angled = false, mitred = false, angles?: number[], bitten?: { words: string[]; area: number; key: string }) {
    const cut = Math.round(length);
    const section = sections.find((item) => item.id === id)!;
    const side = Number(id.split('-')[1].split('x')[0]);
    const solidWood = material === 'hardwood';
    const across = side ** 2 - (solidWood ? 0 : (side - 2 * wallOf(id)) ** 2);
    const called = solidWood ? `Timber ${side} x ${side}mm` : `${material === 'steel' ? 'Tube' : `${stuff[material].name} tube`} ${section.label.replace(/ \(.*/, '')}`;
    return this.add(`${material}|${id}|${cut}|${holes}|${angled}|${mitred}|${angles ? [...angles].sort() : ''}${bitten ? `|${bitten.key}` : ''}`, { label, material, ...(bitten && material === 'steel' ? { bar: { sectionId: id, length: cut } } : {}), kg: (Math.max(0, across * cut - (bitten?.area ?? 0)) * stuff[material].kgPerM3) / 1e9, size: `${called}, ${cut}mm long${holes ? `, ${holes} holes` : ''}${angles ? `, longest side, ${angles[0] === angles[1] ? `both ends cut ${angles[0]}` : `ends cut ${Math.min(...angles)} and ${Math.max(...angles)}`} degrees off square` : mitred ? ', ends at 45 degrees' : angled ? ', ends cut to the slope' : ''}${bitten ? `, ${bitten.words.length > 4 ? `${bitten.words.length} shapes cut through it` : bitten.words.join(', ')}` : ''}`, line: material !== 'steel' || bitten ? undefined : { type: 'length', sectionId: id, length: cut, ends: angles ? (angles.every(Boolean) ? 'mitre-both' : angles.some(Boolean) ? 'mitre-one' : 'square') : angled ? 'mitre-both' : 'square', holes, quantity: 0 } });
  }

  // What a folded part is made of. Only metal bends.
  private metal(): Stuff { const made = this.edits.made?.steel ?? 'steel'; return stuff[made].bends ? made : 'steel'; }

  // A quarter turn in bent sheet: from the `start` side round to the `end` side, inside radius equal to the thickness.
  bend(label: string, t: number, centre: Vec, start: Vec, end: Vec, along: Vec, key: string) {
    const turn = (n: number, r: number): [number, number] => [r * Math.cos((n * Math.PI) / 12), r * Math.sin((n * Math.PI) / 12)];
    for (let n = 0; n < 6; n += 1) this.show({ label, material: this.metal(), at: centre, u: scaled(start, 2 * t), v: scaled(end, 2 * t), w: along, seam: true, face: [turn(n, t), turn(n, 2 * t), turn(n + 1, 2 * t), turn(n + 1, t)] }, key);
  }

  // One flat face of a folded part. `from` and `to` say which piece of the flat sheet it is, so holes land where they were cut.
  face(label: string, flat: Flat, from: [number, number], to: [number, number], at: Vec, u: Vec, v: Vec, w: Vec, key: string) {
    const holes = flat.holes.filter((hole) => hole.x >= from[0] && hole.x <= to[0] && hole.y >= from[1] && hole.y <= to[1]).map((hole) => ({ ...hole, x: hole.x - from[0], y: hole.y - from[1] }));
    this.show({ label, material: this.metal(), at, u, v, w, holes }, key);
  }

  // Something cut flat, drawn on its own (bent parts show their folded shape separately).
  flat(label: string, material_: Material, thickness: number, flat: Flat) {
    const material = flat.bends.length ? this.metal() : (material_ as Stuff);
    const w = Math.round(flat.width);
    const h = Math.round(flat.height);
    const sizes = [...new Set(flat.holes.map((hole) => hole.d))];
    // Extra cutting beyond a plain rectangle, priced as round holes that take the same time to cut.
    const plain = flat.disc ? Math.PI * flat.width : 2 * (flat.width + flat.height);
    const extra = Math.max(0, flat.loops ? flat.loops.reduce((sum, loop) => sum + lengthOf(loop), 0) - plain : 0) + flat.holes.reduce((sum, hole) => sum + Math.PI * hole.d, 0);
    const openings = Math.min(200, Math.max(flat.holes.length + (flat.loops ? flat.loops.length - 1 : 0), extra > 1 ? 1 : 0));
    const across = openings ? Math.max(5, thickness, Math.round(extra / Math.PI / openings)) : 10;
    const name = material === 'steel' ? `${thickness}mm ${thickness <= 3 ? 'sheet' : 'plate'}` : isMetal(material) ? `${thickness}mm ${stuff[material].name.toLowerCase()} ${thickness <= 3 ? 'sheet' : 'plate'}` : `${thickness}mm ${stuff[material].name.toLowerCase()}`;
    const solidArea = flat.loops ? Math.abs(flat.loops.reduce((sum, loop) => sum + areaOf(loop), 0)) : Math.abs(areaOf(flat.outline));
    const net = Math.max(0, solidArea - flat.holes.reduce((sum, hole) => sum + (Math.PI * hole.d ** 2) / 4, 0));
    const kg = (net * thickness * stuff[material].kgPerM3) / 1e9;
    const line: CutLine | undefined = material === 'steel' ? { type: 'sheet', thickness, shape: flat.disc ? 'disc' : 'rectangle', width: Math.min(w, h), length: Math.max(w, h), holes: openings, holeDiameter: across, bends: flat.bends.length, quantity: 0 } : undefined;
    const extras = [flat.corner ? `corners rounded ${flat.corner}mm` : '', ...sizes.map((d) => { const n = flat.holes.filter((hole) => hole.d === d).length; return `${n} ${n === 1 ? 'hole' : 'holes'} of ${round(d)}mm`; }), flat.pattern && flat.pattern !== 'pattern' ? flat.pattern : '', flat.loops && !(flat.pattern && flat.outline.length === 4 && shapesOnly(flat)) ? 'cut to shape' : '', flat.bends.length ? `${flat.bends.length} ${flat.bends.length === 1 ? 'bend' : 'bends'}` : ''].filter(Boolean).join(', ');
    return this.add(`${material}|${thickness}|${flat.disc}|${flat.corner}|${w}x${h}|${flat.holes.map((hole) => `${round(hole.x)},${round(hole.y)},${hole.d}`).join(';')}|${flat.bends.length}|${flat.loops ? JSON.stringify(flat.loops.map((loop) => loop.map(([x, y]) => [Math.round(x), Math.round(y)]))) : ''}`, { label, material, thickness, kg, open: flat.pattern ? 1 - net / Math.abs(areaOf(flat.loops?.[0] ?? flat.outline)) : undefined, size: `${name}, ${flat.disc ? `${w}mm across` : `${w} x ${h}mm`}${extras ? `, ${extras}` : ''}`, line, flat });
  }

  // Everything drawn on the front again at the back, with rails between wherever two bars meet.
  private behind(front: Part[], places: Joint[]): Part[] {
    const bars = front.filter((part) => part.item?.type === 'bar' && part.item.view === 'front' && (part.item as BarItem).join);
    const back = this.deep;
    const size = (part: Part) => (part.kind === 'board' ? part.t : part.size);
    const rear = bars.flatMap((part): Part[] => {
      const by: Vec = [0, 0, back - size(part)];
      const id = `${part.id}/back`;
      return part.kind === 'tube' ? [{ ...part, id, item: undefined, label: part.label, at: plus(part.at, by) }] : part.kind === 'slant' ? [{ ...part, id, item: undefined, from: plus(part.from, by), to: plus(part.to, by) }] : [];
    });
    const rails = places.filter((place) => bars.some((part) => part.id === place.id.slice(0, -1))).map((place): Part => ({ kind: 'tube', id: `${place.id}/side`, label: 'Side rail', size: place.size, at: [place.x - place.size / 2, place.y - place.size / 2, place.size], axis: 2, length: back - 2 * place.size, holes: 0 }));
    const shelves = bars.flatMap((part): Part[] => {
      const { shelf } = part.item as BarItem;
      if (!shelf || part.kind !== 'tube' || part.axis !== 0) return [];
      return [{ kind: 'board', id: `${part.id}/shelf`, label: 'Shelf', material: shelf, t: shelf === 'wood' ? this.thick('wood', 18) : 2, at: [part.at[0], part.at[1] + part.size, 0], u: [0, 0, back], v: [part.length, 0, 0], holes: [], cut: {} }];
    });
    return [...rear, ...rails, ...shelves];
  }

  done(): Drawing {
    const { gone = [], moved = {}, items = [] } = this.edits;
    const own = this.parts.filter((part) => !gone.includes(part.id)).map((part) => (moved[part.id] ? shifted(part, moved[part.id]) : part));
    const bars = items.filter((item): item is BarItem => item.type === 'bar');
    const { ends, places } = solveJoints(bars, (view) => partLines(own, view));
    const added = items.flatMap((item): Part[] => {
      const lengths = item.type === 'bar' ? ends.get(item.id) : undefined;
      if (item.type !== 'bar' || !lengths?.length) return [partOf(item)].flatMap((part) => part ?? []);
      const [from, to] = [lengths[0][0].at, lengths[lengths.length - 1][1].at];
      const run = Math.hypot(to[0] - from[0], to[1] - from[1]);
      return lengths.flatMap(([a, b]) => { const part = partOf({ ...item, ...fromEnds(a.at, b.at) }, item, [a.lean, b.lean]); return part ? [{ ...part, run }] : []; });
    });
    const parts = [...own, ...added, ...(this.deep ? this.behind(added, places).filter((part) => !gone.includes(part.id)) : [])];
    const cuts = items.filter((item): item is ShapeItem => item.type === 'shape' && Boolean(item.cut));
    this.through = cuts.filter((item) => !parts.some((part) => part.kind === 'board' && inBoard(item, part)));
    for (const part of parts) {
      if (part.kind === 'tube') this.showTube(part);
      else if (part.kind === 'slant') this.showSlant(part);
      else this.showBoard(part, cuts);
    }
    const pieces = [...this.pieces.values()].map((piece) => (piece.line ? { ...piece, line: { ...piece.line, quantity: piece.quantity } } : piece));
    const corners = this.solids.flatMap(cornersOf);
    const span = [0, 1, 2].map((i) => (corners.length ? round(Math.max(...corners.map((c) => c[i])) - Math.min(...corners.map((c) => c[i]))) : 0)) as Vec;
    return { solids: this.solids, pieces, checks: this.checks, engineer: this.engineer, span, parts, loose: items.length || gone.length || Object.keys(moved).length ? looseParts(this.solids) : [], missed: this.through.filter((item) => !this.struck.has(item.id)).map((item) => item.id) };
  }
}

// Whether a cut-out lies in this board.
function inBoard(item: ShapeItem, { at, u, v, t }: Extract<Part, { kind: 'board' }>): boolean {
  const { across, up, into } = ways[item.view];
  const side = cross(u, v);
  const w = scaled(side, t / Math.hypot(...side));
  if (Math.abs(w[into]) < t * 0.99 || item.z < Math.min(at[into], at[into] + w[into]) - 1 || item.z > Math.max(at[into], at[into] + w[into]) + 1) return false;
  const corners = [at, plus(at, u), plus(plus(at, u), v), plus(at, v)];
  const overlap = combine('intersection', asPolygons(worldLoops(item).flat().map((loop) => loop.map((p): [number, number] => [p[across], p[up]]))), [corners.map((p): [number, number] => [p[across], p[up]])]);
  return overlap.length > 0;
}
// The shadow of some points, as an outline.
function hullOf(points: Loop): Loop {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Loop) => { const out: Loop = []; for (const p of list) { while (out.length > 1 && (out[out.length - 1][0] - out[out.length - 2][0]) * (p[1] - out[out.length - 2][1]) - (out[out.length - 1][1] - out[out.length - 2][1]) * (p[0] - out[out.length - 2][0]) <= 1e-9) out.pop(); out.push(p); } return out.slice(0, -1); };
  return [...half(sorted), ...half(sorted.reverse())];
}

// A piece the drawing made, after someone has moved or resized it.
function shifted(part: Part, move: Move): Part {
  const d = move.d ?? [0, 0, 0];
  if (part.kind === 'tube') {
    const size = move.size ?? part.size;
    const m = move.m ?? part.m;
    const keep = (part.size - size) / 2; // a new size stays on the same middle line
    return { ...part, m, size, length: move.run ?? part.length, at: part.at.map((n, i) => n + d[i] + (i === part.axis ? 0 : keep)) as Vec };
  }
  if (part.kind === 'slant') return { ...part, m: move.m ?? part.m, size: move.size ?? part.size, from: plus(part.from, d), to: plus(part.to, d) };
  const w = Math.hypot(...part.u);
  const h = Math.hypot(...part.v);
  // Holes keep their distance from the edge they are nearest. Any left with no metal round them go.
  const [wide, tall] = [move.w ?? w, move.h ?? h];
  const along = (n: number, old: number, now: number) => (old === now ? n : Math.abs(n - old / 2) < old * 0.05 ? (n * now) / old : n < old / 2 ? n : now - (old - n));
  const holes = (move.w === undefined && move.h === undefined ? part.holes : part.holes.map((hole) => ({ ...hole, x: along(hole.x, w, wide), y: along(hole.y, h, tall) })).filter(({ x, y, d: big }, i, all) => x > big / 2 && y > big / 2 && x < wide - big / 2 && y < tall - big / 2 && !all.slice(0, i).some((other) => Math.hypot(other.x - x, other.y - y) < (other.d + big) / 2)));
  return { ...part, m: move.m ?? part.m, holes, fill: move.fill ?? part.fill, at: plus(part.at, d), t: move.t ?? part.t, u: scaled(part.u, (move.w ?? w) / w), v: scaled(part.v, (move.h ?? h) / h), cut: move.corner === undefined ? part.cut : { corner: Math.min(move.corner, (move.w ?? w) / 2, (move.h ?? h) / 2) } };
}

export function worldAt(item: Item, x: number, y: number): Vec {
  const { across, up, into } = ways[item.view];
  const [a, b] = turned([x, y], item.turn ?? 0);
  const out: Vec = [0, 0, 0];
  out[across] = item.x + a;
  out[up] = item.y + b;
  out[into] = item.z;
  return out;
}
const worldLoops = (item: ShapeItem) => stencil(shapeOutline(item)).map((polygon) => polygon.map((loop) => loop.map(([x, y]) => worldAt(item, x - item.w / 2, y - item.h / 2))));

export const nameOf = (item: Item) => (item.type === 'bar' ? (item.join ? ((item.turn ?? 0) % 180 === 0 ? 'Rail' : Math.abs((item.turn ?? 0) % 180) === 90 ? 'Upright' : 'Brace') : 'Added bar') : item.text ? `Letters ${item.text}` : item.wood ? 'Added board' : shapeNames[item.shape]);
export const shapeNames: Record<ShapeName, string> = { circle: 'Circle', square: 'Rectangle', diamond: 'Diamond', triangle: 'Triangle', hexagon: 'Hexagon', star: 'Star', heart: 'Heart', cross: 'Cross', arch: 'Arch', moon: 'Moon', leaf: 'Leaf', flower: 'Flower', scroll: 'S scroll', curl: 'C scroll', wave: 'Wave', spear: 'Spear', own: 'Your shape' };

function partOf(item: Item, from: Item = item, lean: [number, number] = [0, 0]): Part | null {
  const { across, up, into } = ways[item.view];
  const label = nameOf(item);
  if (item.type === 'bar') {
    const turn = (((item.turn ?? 0) % 180) + 180) % 180;
    if ((turn === 0 || turn === 90) && !lean.some(Boolean)) {
      const axis = turn ? up : across;
      const at = worldAt({ ...item, turn: 0 }, 0, 0).map((n, i) => n - (i === axis ? item.length : item.size) / 2) as Vec;
      return { kind: 'tube', id: item.id, item: from, m: item.m, label, size: item.size, at, axis, length: item.length, holes: 0 };
    }
    return { kind: 'slant', id: item.id, item: from, m: item.m, label, size: item.size, from: worldAt(item, -item.length / 2, 0), to: worldAt(item, item.length / 2, 0), side: unitAt(into, 1), ...(item.join ? { lean, up: minus(worldAt(item, 0, 1), worldAt(item, 0, 0)) } : {}) };
  }
  if (item.cut) return null;
  const at = worldAt(item, -item.w / 2, -item.h / 2);
  const u = minus(worldAt(item, item.w / 2, -item.h / 2), at);
  const v = minus(worldAt(item, -item.w / 2, item.h / 2), at);
  const w = cross(u, v);
  at[into] -= (Math.sign(w[into]) * item.t) / 2;
  const round = item.shape === 'circle' && Math.abs(item.w - item.h) < 0.1;
  const box = item.shape === 'square' && !item.band;
  const inner = round && item.band ? item.w - 2 * item.band : 0;
  return { kind: 'board', id: item.id, item, m: item.m, fill: item.fill, label, material: item.wood ? 'wood' : 'steel', t: item.t, at, u, v,
    holes: inner > 0 ? [{ x: item.w / 2, y: item.w / 2, d: inner }] : [], cut: round ? { disc: true } : box && item.corner ? { corner: Math.min(item.corner, item.w / 2, item.h / 2) } : {}, loops: round || box ? undefined : shapeOutline(item).flat() };
}

// Names of anything not touching the rest, so nothing is made that would fall out.
function looseParts(solids: Solid[]) {
  const boxes = solids.map((solid) => { const c = cornersOf(solid); return { lo: [0, 1, 2].map((i) => Math.min(...c.map((p) => p[i]))), hi: [0, 1, 2].map((i) => Math.max(...c.map((p) => p[i]))) }; });
  const slack = 2;
  const near = (a: number, b: number) => [0, 1, 2].every((i) => boxes[a].lo[i] <= boxes[b].hi[i] + slack && boxes[b].lo[i] <= boxes[a].hi[i] + slack);
  // Points along the real edge of a shape or an angled bar, since its box can touch where it does not.
  const edge = solids.map((solid) => {
    const { at, u, v, w } = solid;
    const U = scaled(u, 1 / Math.hypot(...u));
    const V = scaled(v, 1 / Math.hypot(...v));
    const flat = [at, u, v, w].slice(1).every((side) => (side as Vec).filter((n) => Math.abs(n) > 0.01).length === 1);
    if (flat && !solid.face) return null;
    if (solid.face) return solid.face.flatMap(([x, y], i) => { const [a, b] = solid.face![(i + 1) % solid.face!.length]; const n = Math.max(1, Math.ceil(Math.hypot(a - x, b - y) / 8)); return Array.from({ length: n }, (_, k) => plus(plus(at, scaled(U, x + ((a - x) * k) / n)), scaled(V, y + ((b - y) * k) / n))).flatMap((p) => [p, plus(p, scaled(w, 0.5)), plus(p, w)]); });
    const n = Math.ceil(Math.hypot(...w) / 8);
    return Array.from({ length: n + 1 }, (_, k) => plus(plus(plus(at, scaled(u, 0.5)), scaled(v, 0.5)), scaled(w, k / n)));
  });
  const reach = (i: number) => (solids[i].face ? slack : Math.hypot(...solids[i].u) * 0.75);
  const hits = (i: number, j: number) => !edge[i] || edge[i]!.some((p) => p.every((n, k) => n >= boxes[j].lo[k] - reach(i) && n <= boxes[j].hi[k] + reach(i)));
  const both = (i: number, j: number) => { // two shapes: the edge of one has to come near the edge of the other
    if (!edge[i] || !edge[j]) return hits(i, j) && hits(j, i);
    const room = 8 + reach(i) + reach(j);
    const close = (from: number, to: number) => edge[from]!.filter((p) => p.every((n, k) => n >= boxes[to].lo[k] - room && n <= boxes[to].hi[k] + room));
    const [mine, theirs] = [close(i, j), close(j, i)];
    return mine.some((p) => theirs.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < room));
  };
  const group = solids.map((_, i) => i);
  const root = (i: number): number => { let at = i; while (group[at] !== at) at = group[at]; return at; };
  for (let i = 0; i < solids.length; i += 1) for (let j = i + 1; j < solids.length; j += 1) if (root(i) !== root(j) && near(i, j) && (solids[i].seam || solids[j].seam || both(i, j))) group[root(i)] = root(j);
  const sizes = new Map<number, number>();
  solids.forEach((_, i) => sizes.set(root(i), (sizes.get(root(i)) ?? 0) + 1));
  const main = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0];
  // A second gate leaf stands on its own by design. A few pieces on their own do not.
  return [...new Set(solids.filter((solid, i) => solid.part && root(i) !== main && solid.material !== 'panel' && sizes.get(root(i))! < 5).map((solid) => solid.part!))];
}

const inLoop = ([x, y]: [number, number], loop: Loop) => loop.reduce((hit, [ax, ay], i) => { const [bx, by] = loop[(i + 1) % loop.length]; return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !hit : hit; }, false);
// Nothing but the plain outline and its pattern.
const shapesOnly = (flat: Flat) => flat.loops![0].length <= 4 && flat.loops!.length - 1 === Number(flat.pattern!.split(' ')[0]);
const holeLoop = (fill: Fill, x: number, y: number): Loop => {
  const r = fill.size / 2;
  const points: Loop = fill.shape === 'square' ? [[-r, -r], [r, -r], [r, r], [-r, r]] : fill.shape === 'diamond' ? [[0, -r], [r, 0], [0, r], [-r, 0]] : Array.from({ length: 6 }, (_, i) => [(r / Math.cos(Math.PI / 6)) * Math.sin((i * Math.PI) / 3), (r / Math.cos(Math.PI / 6)) * Math.cos((i * Math.PI) / 3)]);
  return tidyLoop(points.map(([px, py]) => [x + px, y + py]), false);
};
// Where the holes of a pattern go: even rows, centred, nowhere nearer an edge or another hole than asked.
function filled(fill: Fill, polygons: Loop[][], holes: Hole[]): [number, number][] {
  const { shape, size, gap, edge } = fill;
  const hair = 0.003; // so sums that land exactly on the limit always count the same way
  const reach = shape === 'square' ? size * Math.SQRT1_2 : shape === 'hexagon' ? size / Math.sqrt(3) : size / 2; // middle to its farthest point
  const step = shape === 'diamond' ? (size + gap * Math.SQRT2) : size + gap;
  const [rise, lean] = shape === 'square' ? [step, 0] : shape === 'diamond' ? [step / 2, step / 2] : [(step * Math.sqrt(3)) / 2, step / 2];
  const far = ([x, y]: [number, number], loop: Loop) => Math.min(...loop.map(([ax, ay], i) => { const [bx, by] = loop[(i + 1) % loop.length]; const [dx, dy] = [bx - ax, by - ay]; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - ax - t * dx, y - ay - t * dy); }));
  const out: [number, number][] = [];
  for (const [outer, ...inner] of polygons) {
    const [xs, ys] = [outer.map((p) => p[0]), outer.map((p) => p[1])];
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const [cols, rows] = [Math.floor((x1 - x0) / step), Math.floor((y1 - y0) / rise)];
    if (cols * rows > mostHoles * 12) return [];
    const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
    // Try the middle of the piece on a hole and between holes, and keep whichever leaves room for more.
    const tries = [0, 0.5].flatMap((a) => [0, 0.5].map((b) => {
      const spots: [number, number][] = [];
      for (let j = -Math.ceil(rows / 2) - 1; j <= Math.ceil(rows / 2) + 1; j += 1) for (let i = -Math.ceil(cols / 2) - 1; i <= Math.ceil(cols / 2) + 1; i += 1) {
        const p: [number, number] = [mx + (i + a) * step + (Math.abs(j) % 2) * lean, my + (j + b) * rise];
        if (p[0] < x0 + edge - hair || p[0] > x1 - edge + hair || p[1] < y0 + edge - hair || p[1] > y1 - edge + hair || !inLoop(p, outer)) continue;
        if (far(p, outer) < reach + edge - hair || inner.some((loop) => inLoop(p, loop) || far(p, loop) < reach + gap - hair) || holes.some((hole) => Math.hypot(hole.x - p[0], hole.y - p[1]) < hole.d / 2 + reach + gap - hair)) continue;
        spots.push(p);
      }
      return spots;
    }));
    out.push(...tries.reduce((best, one) => (one.length > best.length ? one : best)));
  }
  return out.length > mostHoles ? [] : out;
}
// Closed the way the clipping library wants, with every opening put with the edge around it.
function asPolygons(loops: Loop[]): MultiPolygon {
  const depth = loops.map((loop, i) => loops.filter((other, j) => i !== j && inLoop(loop[0], other)).length);
  return loops.flatMap((loop, i) => (depth[i] % 2 ? [] : [[loop, ...loops.filter((other, j) => depth[j] === depth[i] + 1 && inLoop(other[0], loop))]]));
}
function tidyLoop(ring: Loop, outside: boolean): Loop {
  const open = ring.filter(([x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return Math.hypot(a - x, b - y) > 0.01; });
  return areaOf(open) > 0 === outside ? open : [...open].reverse();
}
const unitAt = (axis: 0 | 1 | 2, size: number): Vec => [axis === 0 ? size : 0, axis === 1 ? size : 0, axis === 2 ? size : 0];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const scaled = (a: Vec, by: number): Vec => [a[0] * by, a[1] * by, a[2] * by];
const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const plus = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

// The edge of a flat part as points, anticlockwise.
export function outlineOf(width: number, height: number, { disc, corner = 0 }: { disc?: boolean; corner?: number }): [number, number][] {
  const arc = (cx: number, cy: number, r: number, from: number, steps: number, sweep: number) => Array.from({ length: steps + 1 }, (_, i): [number, number] => [cx + r * Math.cos(from + (i * sweep) / steps), cy + r * Math.sin(from + (i * sweep) / steps)]);
  if (disc) return arc(width / 2, width / 2, width / 2, 0, 48, Math.PI * 2).slice(0, -1);
  if (!corner) return [[0, 0], [width, 0], [width, height], [0, height]];
  const q = Math.PI / 2;
  return [...arc(width - corner, corner, corner, -q, 6, q), ...arc(width - corner, height - corner, corner, 0, 6, q), ...arc(corner, height - corner, corner, q, 6, q), ...arc(corner, corner, corner, 2 * q, 6, q)];
}

// The points round a part. One cut to a shape gives its real edge, not the box it was cut from.
export function cornersOf({ at, u, v, w, face }: Solid): Vec[] {
  if (face) {
    const U = scaled(u, 1 / Math.hypot(...u));
    const V = scaled(v, 1 / Math.hypot(...v));
    return face.flatMap(([x, y]) => { const p = plus(at, plus(scaled(U, x), scaled(V, y))); return [p, plus(p, w)]; });
  }
  return [0, 1, 2, 3, 4, 5, 6, 7].map((n) => [0, 1, 2].map((i) => at[i] + (n & 1 ? u[i] : 0) + (n & 2 ? v[i] : 0) + (n & 4 ? w[i] : 0)) as Vec);
}

// Even bars between two edges, never further apart than asked. Returns the left edge of each bar and the clear gap.
export function spread(from: number, to: number, bar: number, gap: number) {
  const bars = Math.max(0, Math.ceil((to - from - gap) / (bar + gap) - 1e-9));
  const clear = (to - from - bars * bar) / (bars + 1);
  return { clear: round(clear), at: Array.from({ length: bars }, (_, i) => from + clear * (i + 1) + bar * i) };
}

