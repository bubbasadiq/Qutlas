// The pieces every drawing is made of, the changes people make to them by hand, and the cut list that comes out.
import type { Rib } from './free.ts';
import type { Pull } from './pull.ts';
import type { MultiPolygon, Polygon } from 'polygon-clipping';
import { combine } from './combine.ts';
import { madeFrom } from './flex.ts';
import { canEase } from './ease.ts';
import { sections, sheetGauges, type LengthLine, type SheetLine } from '../steel.ts';
import { bodyOf, type Body } from './body.ts';
import type { Bit as Cut6 } from './block.ts';
import { blend, bought, formNames, saddle, skin, type FormName, type Params } from './forms.ts';
import { coreShare, coreWords, type Core } from './core.ts';
import type { Fix } from './more.ts';
import { fromEnds, partLines, solveJoints, type Joint } from './joints.ts';
import type { Charge, Joined, Plan, Work } from './joinery.ts';
import { sayLook, type More } from './more.ts';
import { sayTold } from './program.ts';
import { loopsOf, offset, type Node } from './outline.ts';
import { kinds, plainTube, profileOf, reachIn, spun } from './section.ts';
import { isMetal, isTimber, stuff, thickOf, type Group, type Made, type Stuff } from './stuff.ts';
import { areaOf, hullOf, boxOf, inLoop, lengthOf, shapeOutline, stencil, turned, type Loop, type ShapeName } from './shapes.ts';
import { cornersOf, looseParts, ways, type Bite, type Hole, type Solid, type View } from './solid.ts';
import { cross, dot, minus, plus, scaled, size as longOf, unitAt, type Vec } from './vec.ts';

export type Material = 'steel' | 'stainless' | 'aluminium' | 'wood' | 'plywood' | 'hardwood' | 'granite' | 'mahogany' | 'iroko' | 'teak' | 'oak' | 'walnut' | 'ebony' | 'pine' | 'bamboo' | 'mdf' | 'chequer' | 'brass' | 'copper' | 'acrylic' | 'glass' | 'marble' | 'quartz' | 'printed' | 'panel'; // wood: board of any kind. panel: shown so the drawing makes sense, not made by us
export type Flat = { width: number; height: number; outline: [number, number][]; holes: Hole[]; bends: [number, number, number, number][]; slits?: [number, number, number, number][]; disc?: boolean; corner?: number; ease?: number; pattern?: string; loops?: Loop[]; angles?: number[] }; // loops: every line to cut, where the edge is not a plain rectangle or disc
export type Piece = {
  key: string;
  label: string;
  material: Material;
  size: string;
  quantity: number; // for all the units asked for
  line?: SheetLine | LengthLine; // steel is priced from this
  flat?: Flat; // anything cut from sheet or board has a cutting file
  thickness?: number;
  kg: number; // one of them, about
  bar?: { sectionId: string; length: number }; // what it is cut from, when it is not priced by the length
  ends?: { d: number; on: number; degrees: number }[]; // pipe ends shaped to sit on another, for a paper pattern
  bought?: boolean; // comes ready made
  extra?: 'in' | 'out'; // bought for a joint: part of its price, or for the customer to buy
  open?: number; // how much of it is holes, from 0 to 1, once a pattern is cut in it
};
export type Drawing = { solids: Solid[]; pieces: Piece[]; checks: string[]; engineer: string; span: Vec; parts: Part[]; loose: string[]; missed: string[]; bare?: Solid[]; fixed?: Solid[]; joined?: Joined[]; charge?: Charge; joints?: Record<string, Fix> }; // missed: cut-outs with nothing under them. fixed: welds, bolts and pins, drawn where they go. bare: the pieces before any joint was cut in them

// Something added by hand. x and y are its middle as seen in its view, z is how far in. All in mm.
type Placed = { id: string; view: View; x: number; y: number; z: number; turn?: number; tilt?: [number, number]; like?: string }; // tilt: turned about its own across and up. like: a copy that follows the others with this name
// join: drawn to the middle of what it meets, and cut to fit. shelf: carries a board, once the drawing has depth.
// A pattern of holes cut all over a flat piece: how big, how far apart, and how much plain edge to leave.
export type Fill = { shape: 'circle' | 'hexagon' | 'diamond' | 'square'; size: number; gap: number; edge: number };
export const mostHoles = 400;
export type BarItem = Placed & { type: 'bar'; m?: Stuff; length: number; size: number; section?: string; roll?: number; join?: boolean; shelf?: 'wood' | 'steel' }; // section: what it is when it is not one of the plain square tubes. roll: quarter turns about its own run
export type ShapeItem = Placed & { type: 'shape'; m?: Stuff; fill?: Fill; shape: ShapeName; w: number; h: number; t: number; band?: number; corner?: number; ease?: number; flip?: boolean; wood?: boolean; cut?: boolean; text?: string; loops?: Loop[]; path?: Node[][]; shell?: number; on?: string; hole?: 'tapped' | 'countersunk'; thru?: 'all' | 'far'; fit?: string }; // thru: in a tray, which walls it goes through. Without it, the one nearest you
// // path: an outline whose corners and edges can be worked on. shell: hollowed out, leaving walls this thick. on: drawn on the face of this piece, x and y from its corner. band: only the outline, this wide. cut: taken out instead of added
export type FormItem = Placed & { type: 'form'; m?: Stuff; form: FormName; file?: string; section?: string; roll?: number; p: Params; line?: [number, number][]; runs?: number[]; turns?: number[]; loops?: Loop[]; cuts?: Cut6[]; ribs?: Rib[]; pulls?: Pull[]; core?: Core; w: number; h: number; t: number; cut?: undefined }; // ribs: the sections of a freeform piece. cuts: what is worked into a block. w, h and t are the box round it
export type Item = BarItem | ShapeItem | FormItem;
// A change to a piece the drawing made: where it went, how long, how thick.
export type Move = { d?: Vec; run?: number; size?: number; w?: number; h?: number; t?: number; corner?: number; ease?: number; m?: Stuff; fill?: Fill };
export type Edits = { made?: Made; gone?: string[]; moved?: Record<string, Move>; items?: Item[]; more?: More };

type Cut = { disc?: boolean; corner?: number };
export type Part = { id: string; label: string; item?: Item; run?: number; m?: Stuff } & ( // run: end to end, for a bar made of several lengths
  | { kind: 'tube'; size: number; at: Vec; axis: 0 | 1 | 2; length: number; holes: number; mitre?: Vec }
  | { kind: 'slant'; size: number; from: Vec; to: Vec; side: Vec; lean?: [number, number]; up?: Vec; section?: string; roll?: number; on?: (string | undefined)[] } // lean: how far each end slopes for each mm across
  | { kind: 'form'; size: number; material: Material; t: number; at: Vec }
  | { kind: 'board'; material: Material; t: number; at: Vec; u: Vec; v: Vec; holes: Hole[]; cut: Cut; loops?: Loop[]; fill?: Fill; ease?: number; off?: [number, number] } // off: how far its corner has moved, once a joint has made it bigger
);
type Bare<T> = T extends Part ? Omit<T, 'id'> : never;

const round = (value: number) => Math.round(value * 10) / 10;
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
  private plan?: Plan; // what the joints do
  constructor(units: number, edits: Edits = {}, plan?: Plan) { this.units = units; this.edits = edits; this.plan = plan; }

  private with = { key: '', words: '', unpriced: false }; // what the piece being shown has done to it besides its shape
  private aside: Solid[] | null = null; // where the shapes that only cut others are put
  private add(plain: string, given: Omit<Piece, 'quantity' | 'key'>) {
    if (this.aside) return '';
    const key = plain + this.with.key;
    const piece = this.with.key ? { ...given, size: given.size + this.with.words, ...(this.with.unpriced ? { line: undefined } : {}) } : given;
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

  private show(solid: Solid, key?: string) { if (this.aside) this.aside.push(solid); else this.solids.push(key === undefined ? { ...solid, piece: key } : { ...solid, piece: key, ...(this.look && { look: this.look }) }); }
  private look: Solid['look'];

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
    this.show({ label, material, hollow: isTimber(material) ? undefined : wallOf(id), at, u: edges[0], v: edges[1], w: edges[2], part, bites }, key);
  }

  private showSlant(part_: Extract<Part, { kind: 'slant' }>) {
    if (part_.section) { this.showSection(part_, part_.section); return; }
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
    const solid = { label, material, hollow: isTimber(material) ? undefined : wallOf(id), at, u: one, v: other, w: run, part };
    const { bites, cut } = this.bitesIn(solid, from, scaled(run, 1 / length), size);
    this.show({ ...solid, bites }, this.bar(label, material, id, length, 0, run.filter((n) => Math.abs(n) > 0.5).length > 1, false, undefined, cut));
  }

  // Any other section: pipe, angle, channel, bar, timber. Its outline pushed from one end to the other.
  private showSection({ label, from, to, side, up, lean = [0, 0], roll = 0, on = [], id: part, m, size }: Extract<Part, { kind: 'slant' }>, section: string) {
    const profile = profileOf(section)!;
    const made = this.of('steel', true, m);
    const material: Stuff = profile.kind === 'timber' && !isTimber(made) ? (this.edits.made?.wood && isTimber(this.edits.made.wood) ? this.edits.made.wood : 'hardwood') : made;
    const loops = spun(profile, roll).slice(0, isTimber(material) ? 1 : undefined);
    const run = minus(to, from);
    const length = Math.hypot(...run);
    const U = scaled(run, 1 / length);
    const D = scaled(side, 1 / Math.hypot(...side));
    const N = up ?? cross(D, U);
    const { across, deep } = reachIn(profile, roll);
    const ends = loops[0].map(([, y]) => [lean[0] * y, length + lean[1] * y]);
    const [start, end] = [Math.min(...ends.map((one) => one[0])), Math.max(...ends.map((one) => one[1]))];
    const corner = minus(minus(from, scaled(D, deep / 2)), scaled(N, across / 2));
    const box = { label, material, at: plus(corner, scaled(U, start)), u: scaled(D, deep), v: scaled(N, across), w: scaled(U, end - start), part };
    const shifted_ = loops.map((loop) => loop.map(([x, y]): [number, number] => [x + deep / 2, y + across / 2]));
    const spot = (x: number, y: number, k: number) => plus(plus(plus(from, scaled(D, x)), scaled(N, y)), scaled(U, k));
    const solid: Solid = lean.some(Boolean) ? { ...box, made: skin([0, 1].map((k) => loops[0].map(([x, y]) => spot(x, y, k * length + lean[k] * y))), loops[1] ? [0, 1].map((k) => loops[1].map(([x, y]) => spot(x, y, k * length + lean[k] * y))) : null, false) } : { ...box, face: shifted_[0], ...(shifted_[1] ? { inner: [shifted_[1]] } : {}) };
    const { bites, cut } = this.bitesIn(solid, box.at, U, size, isTimber(material) || loops.length === 1 ? Math.min(across, deep) : 2 * profile.t);
    // Ends shaped to sit on a round bar. The bar reaches its middle, and what is inside it is taken away once every piece is known.
    const shaped = on.flatMap((id) => { const host = id === undefined ? undefined : this.hosts.get(id)?.[0]; return host ? [{ id: id!, d: profile.w, on: host.size, degrees: Math.round((Math.acos(Math.min(1, Math.abs(dot(host.way, U)))) * 180) / Math.PI) }] : []; });
    const long = end - start - shaped.reduce((sum, one) => sum + saddle(one.d, one.on, one.degrees).reach, 0);
    const angles = lean.some(Boolean) ? lean.map((one) => Math.round((Math.atan(Math.abs(one)) * 180) / Math.PI)) : undefined;
    const before = this.with;
    if (shaped.length) this.with = { key: `${before.key}|on${shaped.map((one) => `${one.on}/${one.degrees}`).sort().join()}`, words: `, ${shaped.length > 1 ? 'both ends' : 'one end'} shaped to sit on ${[...new Set(shaped.map((one) => `${round(one.on)}mm`))].join(' and ')} pipe${before.words}`, unpriced: true };
    const key = this.bar(label, material, section, long, 0, Boolean(angles), false, angles, cut);
    this.with = before;
    const piece = this.pieces.get(key);
    if (piece && shaped.length && profile.round) piece.ends = shaped.map(({ d, on: host, degrees }) => ({ d, on: host, degrees }));
    this.show({ ...solid, bites }, key);
    if (shaped.length && !this.aside) this.after.push({ at: this.solids.length - 1, less: shaped.map((one) => one.id) });
  }
  private hosts = new Map<string, { size: number; from: Vec; way: Vec; long: number }[]>(); // every round bar others can sit on, in the lengths it is made of
  private after: { at: number; less: string[] }[] = [];

  // Something bent, rolled, folded, turned or bought in.
  private showForm(part: Extract<Part, { kind: 'form' }>) {
    const item = part.item as FormItem;
    const body = bodyOf(item);
    const metal = isMetal(this.of('steel', false, item.m)) ? this.of('steel', false, item.m) : item.form === 'spin' ? item.m! : 'steel';
    const material: Stuff = body.profile ? (body.profile.kind === 'timber' ? (item.m && isTimber(item.m) ? item.m : 'hardwood') : metal) : bought.includes(item.form) ? 'steel' : item.form === 'flex' ? madeFrom(item.m) : (item.form === 'blend' || item.form === 'block' || item.form === 'free' || item.form === 'file') && item.m ? item.m : metal;
    const { label } = part;
    const place = (p: Vec) => worldAt(item, p[0] - body.middle[0], p[1] - body.middle[1], p[2] - body.middle[2]);
    const o = worldAt(item, 0, 0);
    const way = (p: Vec) => minus(worldAt(item, p[0], p[1], p[2]), o);
    const core = coreOf(item); // a lattice inside, where it is one solid lump
    const kg = (body.mm3 * (core ? coreShare(core, body.mm3, body.mm2 ?? 0) : 1) * stuff[material].kgPerM3) / 1e9;
    const inside = core ? `, ${coreWords(core)}` : '';
    for (const check of body.checks) if (!this.checks.includes(`${label}: ${check}`)) this.checks.push(`${label}: ${check}`);
    if (item.m && !isMetal(item.m) && ['path', 'ring', 'spiral', 'roll', 'fold', 'tray'].includes(item.form) && body.profile?.kind !== 'timber') this.checks.push(`${label}: only metal bends, so it is drawn in steel.`);
    const drilled = bought.includes(item.form) ? null : this.drilled(part, body, place);
    const bites = drilled?.bites;
    if (body.stack) { this.showStack(part, body, { label, material, bites }, place, way, drilled?.words ?? ''); return; }
    let key: string;
    if (body.flat && body.thick) {
      const { width, height, angles } = body.flat;
      const bends = drilled?.bends ?? body.flat.bends;
      const loops = drilled?.loops ?? body.flat.loops;
      const before = this.with;
      const square = (item.form === 'fold' || item.form === 'tray') && angles!.every((angle) => Math.abs(Math.abs(angle) - 90) < 0.01);
      this.with = { key: `${before.key}|${item.form}${JSON.stringify([item.p, item.runs, item.turns])}${drilled?.key ?? ''}`, words: `${body.words ? `, ${body.words}` : ''}${drilled?.words ?? ''}${square || !angles ? '' : `, to ${[...new Set(angles.map((angle) => round(Math.abs(angle))))].join(' and ')} degrees`}${before.words}`, unpriced: before.unpriced || !square || Boolean(drilled?.words) };
      key = this.flat(label, material, body.thick, { width, height, outline: outlineOf(width, height, {}), holes: drilled?.holes ?? [], bends, loops, angles, slits: body.flat.slits }, material);
      this.with = before;
    } else if (body.profile) {
      const long = Math.round(body.length!);
      key = this.add(`${material}|${item.form}|${JSON.stringify([item.section, item.p, item.line])}${drilled?.key ?? ''}`, { label, material, kg, ...(material === 'steel' && body.profile.priced && !drilled ? { bar: { sectionId: item.section!, length: long } } : {}), size: `${material === 'steel' ? '' : `${stuff[material].name}, `}${body.profile.name}, ${long}mm long before bending${body.words ? `, ${body.words}` : ''}${drilled?.words ?? ''}` });
    } else key = this.add(`${material}|${item.form}|${JSON.stringify([item.p, item.loops, item.cuts, item.ribs, item.pulls, core, item.file])}${drilled?.key ?? ''}`, { label, material, kg, ...(bought.includes(item.form) ? { bought: true } : {}), size: `${stuff[material].name}${body.thick ? `, ${body.thick}mm` : ''}, ${body.words}${inside}${drilled?.words ?? ''}${bought.includes(item.form) ? ', bought in' : ''}` });
    if (item.form === 'block') { this.show({ ...this.blockSolid(body, { label, material, part: part.id, bites }, place, way, item.p.r), ...(core ? { core } : {}) }, key); return; }
    const one: Solid[] = [];
    for (const bit of body.bits) {
      if ('made' in bit) {
        const points = bit.made.points.flatMap((_, i, all) => (i % 3 ? [] : place([all[i], all[i + 1], all[i + 2]])));
        const box = [0, 1, 2].map((k) => { let [lo, hi] = [Infinity, -Infinity]; for (let i = k; i < points.length; i += 3) { lo = Math.min(lo, points[i]); hi = Math.max(hi, points[i]); } return [lo, hi]; });
        const { light } = bit.made;
        const own = bit.made.id && { id: `${bit.made.id} ${[[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]].map((p) => place(p as Vec).map((n) => Math.round(n * 1e5)).join()).join(' ')}`, ...(light ? { light: { points: light.points.flatMap((_, i, all) => (i % 3 ? [] : place([all[i], all[i + 1], all[i + 2]]))), faces: light.faces } } : {}) };
        this.show({ label, material, at: box.map((one) => one[0]) as Vec, u: [box[0][1] - box[0][0], 0, 0], v: [0, box[1][1] - box[1][0], 0], w: [0, 0, box[2][1] - box[2][0]], made: { points, faces: bit.made.faces, rings: bit.made.rings, ...own }, part: part.id, bites, ...(core ? { core } : {}), ...(body.flex ? { slit: true } : {}) }, key);
        continue;
      }
      const edge = boxOf([bit.loops[0]]);
      const at = place(bit.at.map((n, i) => n + bit.U[i] * edge.x + bit.V[i] * edge.y) as Vec);
      const [face, ...inner] = bit.loops.map((loop) => loop.map(([x, y]): [number, number] => [x - edge.x, y - edge.y]));
      const solid: Solid = { label, material, at, u: scaled(way(bit.U), edge.w), v: scaled(way(bit.V), edge.h), w: way(bit.W), face: areaOf(face) < 0 ? face.reverse() : face, ...(inner.length ? { inner } : {}), part: part.id, bites };
      if (body.whole) one.push(solid); else this.show(solid, key);
    }
    if (one.length) this.show({ ...one[0], ...(one.length > 1 ? { whole: body.thick ?? 1, more: one.slice(1) } : {}) }, key);
  }

  // A freeform piece in layers: each is cut flat, and they are stacked in the order they are listed.
  private showStack(part: Part, body: Body, { label, material, bites }: { label: string; material: Stuff; bites?: Bite[] }, place: (p: Vec) => Vec, way: (p: Vec) => Vec, words: string) {
    const { way: up, across, t, layers, rods } = body.stack!;
    const [U, V, W] = [across[0], across[1], up].map((k): Vec => [0, 1, 2].map((i) => (i === k ? 1 : 0)) as Vec);
    const levels = [...new Set(layers.map((one) => one.at))];
    const before = this.with;
    for (const { at, loops } of layers) {
      const box = boxOf([loops[0]]);
      const moved = loops.map((loop) => loop.map(([x, y]): [number, number] => [x - box.x, y - box.y]));
      const holes = rods.map(([x, y]) => ({ x: round(x - box.x), y: round(y - box.y), d: body.rod! }));
      if (words) this.with = { key: `${before.key}|${words}`, words: `${words}${before.words}`, unpriced: true };
      const key = this.flat(`${label} layer ${levels.indexOf(at) + 1}`, material, t, { width: round(box.w), height: round(box.h), outline: outlineOf(round(box.w), round(box.h), {}), holes, bends: [], loops: moved }, material);
      this.with = before;
      const spot: Vec = [0, 0, 0]; spot[across[0]] = box.x; spot[across[1]] = box.y; spot[up] = at;
      this.show({ label, material, at: place(spot), u: scaled(way(U), box.w), v: scaled(way(V), box.h), w: scaled(way(W), t), face: moved[0], ...(moved.length > 1 ? { inner: moved.slice(1) } : {}), ...(holes.length ? { holes } : {}), part: part.id, bites }, key);
    }
    // The rods that line the layers up and hold them, a hair shorter than the stack.
    const long = levels.length * t - 2;
    const d = body.rod!;
    for (const [x, y] of rods) {
      const key = this.bar(`${label} rod`, 'steel', `rod-${d}`, long, 0);
      const piece = this.pieces.get(key);
      if (piece) piece.bought = true;
      const spot: Vec = [0, 0, 0]; spot[across[0]] = x - d / 2; spot[across[1]] = y - d / 2; spot[up] = levels[0] + 1;
      this.show({ label: `${label} rod`, material: 'steel', at: place(spot), u: scaled(way(U), d), v: scaled(way(V), d), w: scaled(way(W), long), face: profileOf(`rod-${d}`)!.loops[0].map(([a, b]): [number, number] => [a + d / 2, b + d / 2]), part: part.id }, key);
    }
  }

  // A block with everything that is worked into it, as one solid.
  // Its corners are drawn in short straight steps, so the edge is rounded a hair less than they are, or they would fold over themselves.
  private blockSolid(body: Body, given: Pick<Solid, 'label' | 'material' | 'part' | 'bites'>, place: (p: Vec) => Vec, way: (p: Vec) => Vec, ease: number): Solid {
    const solidOf = (bit: Body['bits'][number]): Solid => {
      if ('made' in bit) throw new Error('a block is only pushed');
      const edge = boxOf([bit.loops[0]]);
      const face = bit.loops[0].map(([x, y]): [number, number] => [x - edge.x, y - edge.y]);
      return { label: given.label, material: given.material, at: place(bit.at.map((n, i) => n + bit.U[i] * edge.x + bit.V[i] * edge.y) as Vec), u: scaled(way(bit.U), edge.w), v: scaled(way(bit.V), edge.h), w: way(bit.W), face: areaOf(face) < 0 ? face.reverse() : face };
    };
    const [more, less] = [body.more, body.less].map((list) => (list ?? []).map(solidOf));
    return { ...solidOf(body.bits[0]), ...given, ...(ease ? { ease: ease * 0.98 } : {}), ...(more.length ? { more, whole: Math.min(...body.span) / 4 } : {}), ...(less.length ? { less } : {}) };
  }

  // Holes and cuts through something bent. In folded sheet each lands on its place in the flat pattern. Anything else is drilled once it is bent.
  private drilled(part: Part, body: Body, place: (p: Vec) => Vec): { bites: Bite[]; words: string; key: string; holes?: Hole[]; loops?: Loop[]; bends?: Flat['bends'] } | null {
    if (body.flat?.faces) return this.drilledTray(part, body, place);
    const reach = [0, 1].map((i) => [0, 1].map((j) => [0, 1].map((k) => place([i, j, k].map((n, axis) => body.middle[axis] + (n - 0.5) * body.span[axis]) as Vec)))).flat(2);
    const bites: Bite[] = [];
    const names: string[] = [];
    const holes: Hole[] = [];
    const cut: Polygon[] = [];
    const { sides, width, height: long } = body.flat ?? { width: 0, height: 0 };
    const t = body.thick ?? 0;
    const warn = (words: string) => { const all = `${part.label}: ${words}`; if (!this.checks.includes(all)) this.checks.push(all); };
    // Seen from the side it folds up towards, whichever way round the piece stands.
    const [o, px, py, pz] = [place([0, 0, 0]), place([1, 0, 0]), place([0, 1, 0]), place([0, 0, 1])];
    const mirrored = dot(cross(minus(px, o), minus(py, o)), minus(pz, o)) < 0;
    for (const item of this.through) {
      const { across, up, into } = ways[item.view];
      const deep = reach.map((p) => p[into]);
      if (item.z < Math.min(...deep) - 1 || item.z > Math.max(...deep) + 1) continue;
      const shapes = worldLoops(item).map((polygon) => polygon.map((loop) => loop.map((p): [number, number] => [p[across], p[up]])));
      const on = combine('intersection', shapes, [hullOf(reach.map((p) => [p[across], p[up]]))]);
      if (Math.abs(on.flat().reduce((sum, loop) => sum + areaOf(loop as Loop), 0)) < 20) continue;
      const round_ = item.shape === 'circle' && Math.abs(item.w - item.h) < 0.1 && !item.band && !item.path;
      const name = round_ ? `${round(item.w)}mm hole` : `${round(item.w)} x ${round(item.h)}mm ${shapeNames[item.shape].toLowerCase()} cut`;
      let hit = !sides;
      for (const [i, side] of (sides ?? []).entries()) {
        const at = (s: number, z: number): [number, number] => { const p = place([side.from[0] + side.way[0] * s, side.from[1] + side.way[1] * s, z]); return [p[across], p[up]]; };
        const [a, b, c] = [at(0, 0), at(1, 0), at(0, 1)];
        const [bx, by, cx, cy] = [b[0] - a[0], b[1] - a[1], c[0] - a[0], c[1] - a[1]];
        const det = bx * cy - by * cx;
        const spread = [side.at - (i ? (side.at - sides![i - 1].at - sides![i - 1].run) / 2 : 0), side.at + side.run + (sides![i + 1] ? (sides![i + 1].at - side.at - side.run) / 2 : 0)].map((n, k) => (body.flex ? side.at + k * side.run : n)); // out to the middle of each fold
        if (Math.abs(det) < 0.05) { // seen on edge
          const edge = [at(0, 0), at(side.run, 0), at(side.run, long), at(0, long)].map(([x, y]): [number, number] => [x, y]);
          const wide = [...edge, ...edge.map(([x, y]): [number, number] => [x + 0.5, y + 0.5])];
          if (combine('intersection', shapes, [hullOf(wide)]).length) { hit = true; warn('a cut runs along the edge of a side. The flat pattern does not show it.'); }
          continue;
        }
        const flat = ([x, y]: [number, number]): [number, number] => { const [dx, dy] = [x - a[0], y - a[1]]; const z = (bx * dy - by * dx) / det; return [side.at + (dx * cy - dy * cx) / det, mirrored ? long - z : z]; };
        const laid = shapes.map((polygon) => polygon.map((loop) => loop.map(flat)));
        const rect: Polygon = [[[spread[0], 0], [spread[1], 0], [spread[1], long], [spread[0], long]]];
        const lands = combine('intersection', laid, rect);
        if (Math.abs(lands.flat().reduce((sum, loop) => sum + areaOf(loop as Loop), 0)) < 1) continue;
        hit = true;
        const xs = lands.flatMap((polygon) => polygon[0].map((p) => p[0]));
        const [left, right] = [Math.min(...xs) - side.at, side.at + side.run - Math.max(...xs)];
        const need = 2.5 * t;
        if ((i && left < need) || (sides![i + 1] && right < need)) warn(`a ${name} is under ${round(need)}mm from a fold. It will pull out of shape. Move it, or drill it after folding.`);
        const box = boxOf(laid.map((polygon) => polygon[0]));
        if (round_ && Math.abs(Math.abs(det) - 1) < 0.001 && box.x >= spread[0] && box.x + box.w <= spread[1] && box.y >= 0 && box.y + box.h <= long) holes.push({ x: round(box.x + box.w / 2), y: round(box.y + box.h / 2), d: item.w });
        else cut.push(...lands as Polygon[]);
      }
      if (!hit) { if (body.flex) warn('a hole can only go through its flat ends.'); continue; }
      this.struck.add(item.id);
      bites.push({ view: item.view, loops: shapes.flat() });
      names.push(name);
    }
    if (!bites.length) return null;
    if (sides) {
      const left = cut.length ? combine('difference', body.flat?.loops ? asPolygons(body.flat.loops) : [[[0, 0], [width, 0], [width, long], [0, long]]], ...cut) : null;
      if (left && left.length > 1) warn('the cuts leave it in more than one piece.');
      return { bites, words: '', key: JSON.stringify(bites.length), holes, ...(left ? { loops: left.flat().map((loop) => (loop.length > 1 && loop[0][0] === loop[loop.length - 1][0] && loop[0][1] === loop[loop.length - 1][1] ? loop.slice(0, -1) : loop) as Loop) } : {}) };
    }
    if (body.flat) warn('drill it after bending. The flat pattern does not show the holes.');
    return { bites, words: `, ${names.join(', ')} through it once bent`, key: JSON.stringify([names, bites.map((one) => one.loops.map((loop) => { const box = boxOf([loop]); return [Math.round(box.x - reach[0][0]), Math.round(box.y - reach[0][1])]; }))]) };
  }

  // The same in a tray, where each cut goes through the wall nearest you unless it is told to go further.
  private drilledTray(part: Part, body: Body, place: (p: Vec) => Vec) {
    const { faces, loops, bends, height } = body.flat!;
    const t = body.thick!;
    const [o, px, py, pz] = [place([0, 0, 0]), place([1, 0, 0]), place([0, 1, 0]), place([0, 0, 1])];
    const mirrored = dot(cross(minus(px, o), minus(py, o)), minus(pz, o)) < 0;
    const flip = ([x, y]: [number, number]): [number, number] => [x, mirrored ? height - y : y];
    const laid = loops!.map((loop) => { const next = loop.map(flip); return mirrored ? next.reverse() : next; });
    const folds = bends.map(([a, b, c, d]): [number, number, number, number] => (mirrored ? [a, height - b, c, height - d] : [a, b, c, d]));
    const bites: Bite[] = [];
    const holes: Hole[] = [];
    const cut: Polygon[] = [];
    const all = [...body.bits].flatMap((bit) => ('made' in bit ? [] : bit.loops[0].flatMap(([a, b]) => [0, 1].map((k) => place(bit.at.map((n, i) => n + bit.U[i] * a + bit.V[i] * b + bit.W[i] * k) as Vec)))));
    for (const item of this.through) {
      const { across, up, into } = ways[item.view];
      const deep = all.map((p) => p[into]);
      if (item.z < Math.min(...deep) - 1 || item.z > Math.max(...deep) + 1) continue;
      const shapes = worldLoops(item).map((polygon) => polygon.map((loop) => loop.map((p): [number, number] => [p[across], p[up]])));
      const found = faces!.flatMap((face) => {
        const at = (a: number, b: number) => place(face.o.map((n, i) => n + face.U[i] * a + face.V[i] * b) as Vec);
        const [p, q, r] = [at(0, 0), at(1, 0), at(0, 1)];
        const [bx, by, cx, cy] = [q[across] - p[across], q[up] - p[up], r[across] - p[across], r[up] - p[up]];
        const det = bx * cy - by * cx;
        if (Math.abs(det) < 0.05) return []; // on edge from here
        const flat = shapes.map((polygon) => polygon.map((loop) => loop.map(([x, y]): [number, number] => { const [dx, dy] = [x - p[across], y - p[up]]; return [face.x + (dx * cy - dy * cx) / det, face.y + (bx * dy - by * dx) / det]; })));
        const lands = combine('intersection', flat, [[[face.x, face.y], [face.x + face.w, face.y], [face.x + face.w, face.y + face.h], [face.x, face.y + face.h]]]);
        if (Math.abs(lands.flat().reduce((sum, loop) => sum + areaOf(loop as Loop), 0)) < 1) return [];
        const ends = [at(0, 0), at(face.w, 0), at(0, face.h), at(face.w, face.h)].map((one) => one[into]);
        return [{ face, flat, lands, det, lo: Math.min(...ends) - t / 2, hi: Math.max(...ends) + t / 2 }];
      }).sort((a, b) => (item.view === 'front' ? a.lo - b.lo : b.hi - a.hi));
      if (!found.length) continue;
      this.struck.add(item.id);
      const end = item.thru === 'far' ? found[found.length - 1] : found[0];
      const chosen = item.thru === 'all' ? found : found.filter((one) => one.lo < end.hi && one.hi > end.lo);
      const round_ = item.shape === 'circle' && Math.abs(item.w - item.h) < 0.1 && !item.band && !item.path;
      for (const { face, flat, lands, det, lo, hi } of chosen) {
        bites.push({ view: item.view, loops: shapes.flat(), span: [lo - 0.5, hi + 0.5] });
        const box = boxOf(flat.map((polygon) => polygon[0]));
        if (round_ && Math.abs(Math.abs(det) - 1) < 0.001 && box.x >= face.x && box.x + box.w <= face.x + face.w && box.y >= face.y && box.y + box.h <= face.y + face.h) { const [x, y] = flip([box.x + box.w / 2, box.y + box.h / 2]); holes.push({ x: round(x), y: round(y), d: item.w, ...(item.hole ? { kind: item.hole } : {}), ...(item.fit ? { fit: item.fit } : {}) }); } else cut.push(...(lands as Polygon[]).map((polygon) => polygon.map((loop) => loop.map(flip))));
      }
    }
    if (!bites.length && !mirrored) return null;
    const left = cut.length ? combine('difference', asPolygons(laid), ...cut) : null;
    if (left && left.length > 1) { const all_ = `${part.label}: the cuts leave it in more than one piece.`; if (!this.checks.includes(all_)) this.checks.push(all_); }
    return { bites, words: '', key: JSON.stringify([mirrored, holes, cut.length]), holes, loops: left ? left.flat().map((loop) => tidy(loop as Loop)) : laid, bends: folds };
  }

  // The shapes cut through a bar: where they land on it, in words for the workshop, and how much they take away.
  private bitesIn(solid: Solid, from: Vec, along: Vec, size: number, through = solid.hollow ? 2 * wallOf(tubes[size]) : size): { bites?: Bite[]; cut?: { words: string[]; area: number; key: string } } {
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
    return found.length ? { bites: found.map((one) => one.bite), cut: { words: found.map((one) => one.words), area: found.reduce((sum, one) => sum + one.area, 0) * through, key: found.map((one) => one.key).join() } } : {};
  }

  // A board, less anything cut out of it.
  private showBoard(board: Extract<Part, { kind: 'board' }>, cuts: ShapeItem[]) {
    const { label, at, u, v, id: part } = board;
    const material = this.of(board.material, false, board.m);
    const width = Math.hypot(...u);
    const height = Math.hypot(...v);
    // Thicker than any sheet is a solid lump of metal, or a board seen on its edge, and stays as it was drawn.
    const lump = board.t > Math.max(...stuff[material].sheet) && (isMetal(material) || Math.min(width, height) < board.t);
    const t = (board.m || board.item) && material !== board.material && !stuff[material].sheet.includes(board.t) && !lump ? thickOf(material, board.t) : board.t;
    const U = scaled(u, 1 / width);
    const V = scaled(v, 1 / height);
    const across = cross(u, v);
    const w = scaled(across, t / Math.hypot(...across));
    const holes = [...board.holes];
    const plain = board.loops ?? [outlineOf(width, height, board.cut)];
    const shapes: Polygon[] = [];
    const sunk: Solid[] = [];
    for (const item of cuts) {
      if (item.on ? item.on !== part : !reaches(item, at, w)) continue;
      const local = (p: Vec): [number, number] => [dot(minus(p, at), U), dot(minus(p, at), V)];
      if (!item.on) { const [x, y] = local(worldAt(item, 0, 0)); const room = Math.hypot(item.w, item.h) * 0.6 + 5; if (x < -room || y < -room || x > width + room || y > height + room) continue; } // nowhere near it
      const onFace = ([x, y]: [number, number]): [number, number] => { const [a, b] = turned([x - item.w / 2, y - item.h / 2], item.turn ?? 0); return [item.x + a - (board.off?.[0] ?? 0), item.y + b - (board.off?.[1] ?? 0)]; };
      const loops = item.on ? stencil(outlineIn(item)).map((polygon) => polygon.map((loop) => loop.map(onFace))) : worldLoops(item).map((polygon) => polygon.map((loop) => loop.map(local)));
      const middle = item.on ? [item.x, item.y] : local(worldAt(item, 0, 0));
      if (item.hole === 'countersunk') { // a cone down from the side you look at, as wide again as the hole
        const near = item.on ? false : (w[ways[item.view].into] > 0) === (item.view === 'front');
        const n = scaled(w, (near ? 1 : -1) / longOf(w));
        const top = plus(plus(plus(at, scaled(U, middle[0])), scaled(V, middle[1])), near ? [0, 0, 0] : w);
        const cone = blend({ w: item.w * 2 + 1, h: item.w * 2 + 1, w2: item.w, h2: item.w, long: item.w / 2 + 0.5, t: 0, a: 0, b: 0 });
        const points = cone.points.flatMap((_, i, all) => (i % 3 ? [] : plus(plus(plus(top, scaled(U, all[i])), scaled(V, all[i + 1])), scaled(n, all[i + 2] + item.w / 4 - 0.25))));
        sunk.push({ label, material, at: top, u: U, v: V, w: n, made: { points, faces: cone.faces } });
      }
      const clear = Math.min(middle[0], middle[1], width - middle[0], height - middle[1]) > item.w / 2 + 1;
      if (item.shape === 'circle' && !item.band && Math.abs(item.w - item.h) < 0.1 && clear && !board.loops && !holes.some((hole) => Math.hypot(hole.x - middle[0], hole.y - middle[1]) < (hole.d + item.w) / 2 + 1)) holes.push({ x: middle[0], y: middle[1], d: item.w, ...(item.hole ? { kind: item.hole } : {}), ...(item.fit ? { fit: item.fit } : {}) });
      else shapes.push(...loops);
    }
    const left: MultiPolygon = shapes.length ? combine('difference', asPolygons(plain), ...shapes.map((shape): MultiPolygon => [shape])) : asPolygons(plain);
    const clean = left.map((polygon) => polygon.map((ring, i) => tidyLoop(ring, i === 0))).filter((polygon) => Math.abs(areaOf(polygon[0])) > 25);
    // A pattern goes in last, keeping clear of every edge and hole already there.
    const pattern = board.fill && clean.length ? filled(board.fill, clean, holes) : null;
    if (pattern?.length === 0) this.checks.push(`${label}: no room for that pattern, or more than ${mostHoles} holes.`);
    if (pattern && board.fill!.shape === 'circle') holes.push(...pattern.map(([x, y]) => ({ x, y, d: board.fill!.size })));
    else if (pattern) for (const [x, y] of pattern) clean.find(([outer]) => inLoop([x, y], outer))!.push(holeLoop(board.fill!, x, y));
    const wanted = board.fill ? 0 : Math.min(board.ease ?? 0, t / 2);
    const ease = wanted && clean.every((polygon) => canEase(polygon, wanted)) ? wanted : undefined;
    if (wanted && !ease) this.checks.push(`${label}: too narrow in places to round the edges that much.`);
    const own = board.item?.type === 'shape' ? board.item.shell : undefined;
    const shell = own && own < t - 0.5 && offset(clean[0]?.[0] ?? [], -own).length ? own : 0;
    const special = shapes.length > 0 || Boolean(board.loops) || Boolean(pattern?.length && board.fill!.shape !== 'circle');
    const loops = special ? clean.flat() : undefined;
    const before = this.with;
    if (shell) this.with = { key: `${before.key}|shell${shell}`, words: `, hollowed out to ${round(shell)}mm walls${before.words}`, unpriced: true };
    const key = this.flat(label, material, t, { width, height, outline: plain[0], holes, bends: [], ...(pattern?.length ? { pattern: board.fill!.shape === 'circle' ? 'pattern' : `${pattern.length} ${{ hexagon: 'honeycomb', diamond: 'diamond', square: 'square' }[board.fill!.shape as string]} holes, ${round(board.fill!.size)}mm across` } : {}), ...(special ? { loops } : board.cut), ease });
    this.with = before;
    if (shell && !this.aside) { const piece = this.pieces.get(key)!; piece.kg = (Math.abs(areaOf(clean[0][0])) * t - Math.abs(areaOf(offset(clean[0][0], -shell))) * (t - shell)) * stuff[material].kgPerM3 / 1e9; }
    for (const [face, ...inner] of clean) this.show({ label, material, at, u, v, w, holes: holes.filter((hole) => clean.length === 1 || inLoop([hole.x, hole.y], face)), face: special || face.length > 4 ? face : undefined, inner: inner.length ? inner : undefined, ease, part, ...(sunk.length || shell ? { less: [...sunk, ...(shell ? [{ label, material, at: plus(at, scaled(w, shell / t)), u, v, w: scaled(w, (t - shell + 1) / t), face: offset(face, -shell) }] : [])] } : {}) }, key);
  }

  private bar(label: string, material: Stuff, id: string, length: number, holes: number, angled = false, mitred = false, angles?: number[], bitten?: { words: string[]; area: number; key: string }) {
    const cut = Math.round(length);
    const profile = profileOf(id)!;
    const listed = sections.some((item) => item.id === id);
    const solidWood = isTimber(material);
    const across = solidWood ? Math.abs(areaOf(profile.loops[0])) : profile.area;
    const called = solidWood ? (profile.round ? `${material === 'hardwood' ? 'Timber' : stuff[material].name} pole ${round(profile.w)}mm` : `${material === 'hardwood' ? 'Timber' : stuff[material].name} ${round(profile.h)} x ${round(profile.w)}mm`) : material === 'steel' ? profile.name : `${stuff[material].name} ${profile.name[0].toLowerCase()}${profile.name.slice(1)}`;
    return this.add(`${material}|${id}|${cut}|${holes}|${angled}|${mitred}|${angles ? [...angles].sort() : ''}${bitten ? `|${bitten.key}` : ''}`, { label, material, ...((bitten || this.with.unpriced) && listed && material === 'steel' ? { bar: { sectionId: id, length: cut } } : {}), kg: (Math.max(0, across * cut - (bitten?.area ?? 0)) * stuff[material].kgPerM3) / 1e9, size: `${called}, ${cut}mm long${holes ? `, ${holes} holes` : ''}${angles ? `, longest side, ${angles[0] === angles[1] ? `both ends cut ${angles[0]}` : `ends cut ${Math.min(...angles)} and ${Math.max(...angles)}`} degrees off square` : mitred ? ', ends at 45 degrees' : angled ? ', ends cut to the slope' : ''}${bitten ? `, ${bitten.words.length > 4 ? `${bitten.words.length} shapes cut through it` : bitten.words.join(', ')}` : ''}`, line: material !== 'steel' || bitten || !listed ? undefined : { type: 'length', sectionId: id, length: cut, ends: angles ? (angles.every(Boolean) ? 'mitre-both' : angles.some(Boolean) ? 'mitre-one' : 'square') : angled ? 'mitre-both' : 'square', holes, quantity: 0 } });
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
  flat(label: string, material_: Material, thickness: number, flat: Flat, bent?: Stuff) {
    const material = bent ?? (flat.bends.length ? this.metal() : (material_ as Stuff));
    const w = Math.round(flat.width);
    const h = Math.round(flat.height);
    const sizes = [...new Map(flat.holes.map((hole) => [`${hole.d}${hole.kind ?? ''}${hole.fit ?? ''}`, hole])).values()];
    const cut = flat.holes.filter((hole) => !hole.joint); // the rest are charged with the joint they are for
    const worked = cut.some((hole) => hole.kind || hole.fit);
    // Extra cutting beyond a plain rectangle, priced as round holes that take the same time to cut.
    const plain = flat.disc ? Math.PI * flat.width : 2 * (flat.width + flat.height);
    const extra = Math.max(0, flat.loops ? flat.loops.reduce((sum, loop) => sum + lengthOf(loop), 0) - plain : 0) + cut.reduce((sum, hole) => sum + Math.PI * hole.d, 0);
    const openings = Math.min(200, Math.max(cut.length + (flat.loops ? flat.loops.length - 1 : 0), extra > 1 ? 1 : 0));
    const across = openings ? Math.max(5, thickness, Math.round(extra / Math.PI / openings)) : 10;
    const name = material === 'steel' ? `${thickness}mm ${thickness <= 3 ? 'sheet' : 'plate'}` : isMetal(material) ? `${thickness}mm ${stuff[material].name.toLowerCase()} ${thickness <= 3 ? 'sheet' : 'plate'}` : `${thickness}mm ${stuff[material].name.toLowerCase()}`;
    const solidArea = flat.loops ? Math.abs(flat.loops.reduce((sum, loop) => sum + areaOf(loop), 0)) : Math.abs(areaOf(flat.outline));
    const net = Math.max(0, solidArea - flat.holes.reduce((sum, hole) => sum + (Math.PI * hole.d ** 2) / 4, 0));
    const shaved = flat.ease ? (2 - Math.PI / 2) * flat.ease ** 2 * (flat.loops ?? [flat.outline]).reduce((sum, loop) => sum + lengthOf(loop), 0) : 0; // off the edges, top and bottom
    const kg = (Math.max(0, net * thickness - shaved) * stuff[material].kgPerM3) / 1e9;
    const line: SheetLine | undefined = material === 'steel' && !flat.ease && !worked && sheetGauges.some((one) => one.thickness === thickness) ? { type: 'sheet', thickness, shape: flat.disc ? 'disc' : 'rectangle', width: Math.min(w, h), length: Math.max(w, h), holes: openings, holeDiameter: across, bends: flat.bends.length, quantity: 0 } : undefined;
    const extras = [flat.corner ? `corners rounded ${flat.corner}mm` : '', ...sizes.map(({ d, kind, fit }) => { const n = flat.holes.filter((hole) => hole.d === d && hole.kind === kind && hole.fit === fit).length; return `${n} ${n === 1 ? 'hole' : 'holes'} of ${round(d)}mm${kind ? `, ${kind}` : ''}${fit ? `, ${fit}` : ''}`; }), flat.pattern && flat.pattern !== 'pattern' ? flat.pattern : '', flat.loops && !(flat.pattern && flat.outline.length === 4 && shapesOnly(flat)) ? 'cut to shape' : '', flat.bends.length ? `${flat.bends.length} ${flat.bends.length === 1 ? 'bend' : 'bends'}` : '', flat.ease ? (flat.ease === thickness / 2 ? 'edges fully rounded' : `edges rounded ${flat.ease}mm`) : ''].filter(Boolean).join(', ');
    return this.add(`${material}|${thickness}|${flat.disc}|${flat.corner}|${flat.ease ? `${flat.ease}|` : ''}${w}x${h}|${flat.holes.map((hole) => `${round(hole.x)},${round(hole.y)},${hole.d}${hole.kind ?? ''}${hole.fit ?? ''}`).join(';')}|${flat.bends.length}|${flat.loops ? JSON.stringify(flat.loops.map((loop) => loop.map(([x, y]) => [Math.round(x), Math.round(y)]))) : ''}`, { label, material, thickness, kg, open: flat.pattern ? 1 - net / Math.abs(areaOf(flat.loops?.[0] ?? flat.outline)) : undefined, size: `${name}, ${flat.disc ? `${w}mm across` : `${w} x ${h}mm`}${extras ? `, ${extras}` : ''}`, line, flat });
  }

  // Everything drawn on the front again at the back, with rails between wherever two bars meet.
  private behind(front: Part[], places: Joint[]): Part[] {
    const bars = front.filter((part) => part.item?.type === 'bar' && part.item.view === 'front' && (part.item as BarItem).join);
    const back = this.deep;
    const size = (part: Part) => { const own = part.kind === 'slant' && part.section ? profileOf(part.section) : null; return own ? reachIn(own, (part as { roll?: number }).roll).deep : part.kind === 'board' ? part.t : part.size; };
    const rear_ = (id: string | undefined) => (id && bars.some((part) => part.id === id) ? `${id}/back` : id);
    const rear = bars.flatMap((part): Part[] => {
      const by: Vec = [0, 0, back - size(part)];
      const id = `${part.id}/back`;
      return part.kind === 'tube' ? [{ ...part, id, item: undefined, label: part.label, at: plus(part.at, by) }] : part.kind === 'slant' ? [{ ...part, id, item: undefined, from: plus(part.from, by), to: plus(part.to, by), ...(part.on ? { on: part.on.map(rear_) } : {}) }] : [];
    });
    const rails = places.filter((place) => bars.some((part) => part.id === place.id.slice(0, -1))).map((place): Part => {
      const from = bars.find((part) => part.id === place.id.slice(0, -1))!;
      const section = (from.item as BarItem).section;
      if (!plainTube(section)) { // the same section run back, to the middle of a round one and to the face of any other
        const profile = profileOf(section!)!;
        const in_ = profile.round ? place.size / 2 : size(from);
        const spot = (z: number): Vec => [place.x, place.y, z];
        return { kind: 'slant', id: `${place.id}/side`, label: 'Side rail', size: place.size, from: spot(in_), to: spot(back - in_), side: [1, 0, 0], up: [0, 1, 0], section, ...(profile.round ? { on: [from.id, `${from.id}/back`] } : {}) };
      }
      return { kind: 'tube', id: `${place.id}/side`, label: 'Side rail', size: place.size, at: [place.x - place.size / 2, place.y - place.size / 2, place.size], axis: 2, length: back - 2 * place.size, holes: 0 };
    });
    const shelves = bars.flatMap((part): Part[] => {
      const { shelf } = part.item as BarItem;
      if (!shelf || part.kind !== 'tube' || part.axis !== 0) return [];
      return [{ kind: 'board', id: `${part.id}/shelf`, label: 'Shelf', material: shelf, t: shelf === 'wood' ? this.thick('wood', 18) : 2, at: [part.at[0], part.at[1] + part.size, 0], u: [0, 0, back], v: [part.length, 0, 0], holes: [], cut: {} }];
    });
    return [...rear, ...rails, ...shelves];
  }

  done(): Drawing {
    const { gone = [], moved = {}, items = [], more = {} } = this.edits;
    const own = this.parts.filter((part) => !gone.includes(part.id)).map((part) => (moved[part.id] ? shifted(part, moved[part.id]) : part));
    const bars = items.filter((item): item is BarItem => item.type === 'bar');
    const { ends, places } = solveJoints(bars, (view) => partLines(own, view));
    const added = items.flatMap((item): Part[] => {
      const lengths = item.type === 'bar' ? ends.get(item.id) : undefined;
      if (item.type === 'shape' && item.on) return []; // laid on its piece below
      if (item.type !== 'bar' || !lengths?.length) return [partOf(item)].flatMap((part) => part ?? []);
      const [from, to] = [lengths[0][0].at, lengths[lengths.length - 1][1].at];
      const run = Math.hypot(to[0] - from[0], to[1] - from[1]);
      return lengths.flatMap(([a, b]) => { const part = partOf({ ...item, ...fromEnds(a.at, b.at) }, item, [a.lean, b.lean], [a.on, b.on]); return part ? [{ ...part, run }] : []; });
    });
    const parts = [...own, ...added, ...(this.deep ? this.behind(added, places).filter((part) => !gone.includes(part.id)) : [])].map((part) => { const own = part.id.replace(/\/(back|side|shelf)$/, ''); return more.names?.[part.id] ? { ...part, label: more.names[part.id] } : more.names?.[own] && part.id.endsWith('/back') ? { ...part, label: more.names[own] } : part; });
    // Shapes drawn on the face of another piece, now that every piece is known.
    parts.push(...items.flatMap((item): Part[] => { const host = item.type === 'shape' && item.on && !item.cut ? parts.find((part) => part.id === item.on) : undefined; return host?.kind === 'board' ? [onBoard(item as ShapeItem, host, more.names?.[item.id])] : []; }));
    const cuts = items.filter((item): item is ShapeItem => item.type === 'shape' && Boolean(item.cut));
    this.through = cuts.filter((item) => !item.on && !parts.some((part) => part.kind === 'board' && inBoard(item, part)));
    for (const part of parts) if (part.kind === 'slant' && part.section && profileOf(part.section)?.round) { const run = minus(part.to, part.from); const long = longOf(run); this.hosts.set(part.id, [...(this.hosts.get(part.id) ?? []), { size: profileOf(part.section)!.w, from: part.from, way: scaled(run, 1 / long), long }]); }
    const ops = Object.entries(more.ops ?? {}).filter(([id]) => parts.some((part) => part.id === id));
    const tools = new Map<string, Solid[]>(ops.flatMap(([, one]) => one.with.map((id) => [id, []] as [string, Solid[]])));
    const work = ops.filter(([id]) => !tools.has(id));
    const suited = (id: string) => { const words = [...new Set((more.fits?.[id] ?? []).flatMap((one) => parts.find((part) => part.id === one)?.label.toLowerCase() ?? []))]; return words.length ? `cut to suit the ${words.join(' and the ')}` : ''; };
    for (const part of [...parts.filter((one) => tools.has(one.id)), ...parts.filter((one) => !tools.has(one.id))]) {
      this.aside = tools.get(part.id) ?? null;
      const own = part.id.replace(/\/(back|side|shelf)$/, '');
      const look = more.looks?.[part.id] ?? more.looks?.[own] ?? more.looks?.all;
      this.look = look;
      const op = work.find(([id]) => id === part.id)?.[1];
      const joint = this.plan?.work.get(part.id);
      const with_ = op ? op.with.map((id) => parts.find((one) => one.id === id)?.label.toLowerCase()).filter(Boolean).join(' and ') : '';
      const said = [op && with_ ? { cut: `cut to the shape of ${with_}`, keep: `only what it shares with ${with_}`, add: `made as one with ${with_}` }[op.op] : '', suited(part.id), sayTold(more.told?.[part.id] ?? more.told?.[own]), sayLook(look), ...(joint ? [...tally(joint.words), joint.grown && part.kind !== 'board' && part.kind !== 'form' ? `cut ${Math.round((part.kind === 'tube' ? part.length : longOf(minus(part.to, part.from))) + joint.grown)}mm long to allow for the joints` : ''] : []), more.notes?.[part.id] ?? ''].filter(Boolean);
      this.with = said.length ? { key: `|${op ? part.id : ''}${said.join('|')}`, words: said.map((one) => `, ${one}`).join(''), unpriced: Boolean(op || joint?.own || more.told?.[part.id] || more.told?.[own] || (look && look.f !== 'raw')) } : { key: '', words: '', unpriced: false };
      if (part.kind === 'tube') this.showTube(part);
      else if (part.kind === 'slant') this.showSlant(part);
      else if (part.kind === 'form') this.showForm(part);
      else this.showBoard(joint ? worked(part, joint) : part, cuts);
    }
    this.aside = null;
    // What a round bar takes out of another's end: a hair bigger than itself, so two of one size do not meet at a knife edge.
    const round_ = (id: string) => (this.hosts.get(id) ?? []).map(({ size, from, way, long }): Solid => {
      const r = size / 2 + 0.1;
      const side = scaled(cross(way, Math.abs(way[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]), 1);
      const [U, V] = [scaled(side, 1 / longOf(side)), cross(way, scaled(side, 1 / longOf(side)))];
      return { label: '', material: 'steel', at: minus(minus(from, scaled(U, r)), scaled(V, r)), u: scaled(U, 2 * r), v: scaled(V, 2 * r), w: scaled(way, long), face: Array.from({ length: 96 }, (_, i) => [r + r * Math.cos((i * Math.PI) / 48), r + r * Math.sin((i * Math.PI) / 48)]) };
    });
    const rank = new Map<string, number>();
    for (let pass = 0; pass < 6; pass += 1) for (const { at, less } of this.after) rank.set(this.solids[at].part!, 1 + Math.max(0, ...less.map((id) => (id === this.solids[at].part ? 0 : Math.min(rank.get(id) ?? 0, 5)))));
    for (const { at, less } of this.after) this.solids[at] = { ...this.solids[at], coped: rank.get(this.solids[at].part!), less: [...(this.solids[at].less ?? []), ...less.flatMap(round_)] };
    for (const [id, op] of work) {
      const list = op.with.flatMap((one) => tools.get(one) ?? []);
      if (list.length) this.solids = this.solids.map((solid) => (solid.part === id ? { ...solid, [{ cut: 'less', keep: 'only', add: 'more' }[op.op]]: [...(op.op === 'cut' ? solid.less ?? [] : []), ...list] } : solid));
    }
    const whole = new Map<string, Solid[]>(); if (more.fits) for (const solid of this.solids) if (solid.part) whole.set(solid.part, [...(whole.get(solid.part) ?? []), solid]);
    for (const [id, others] of Object.entries(more.fits ?? {})) { const list = others.flatMap((one) => whole.get(one) ?? []); if (list.length) this.solids = this.solids.map((solid) => (solid.part === id ? { ...solid, less: [...(solid.less ?? []), ...list] } : solid)); }
    if (this.plan) {
      this.solids = this.solids.map((solid) => { const joint = solid.part === undefined ? undefined : this.plan!.work.get(solid.part); return joint && (joint.less.length || joint.more.length) ? { ...solid, ...(joint.less.length ? { less: [...(solid.less ?? []), ...joint.less] } : {}), ...(joint.more.length ? { more: [...(solid.more ?? []), ...joint.more] } : {}) } : solid; });
      for (const { label, size, n, kg, extra } of this.plan.buy) this.pieces.set(`buy|${label}|${size}`, { key: `buy|${label}|${size}`, label, material: 'steel', size: `${size}, bought in`, quantity: n * this.units, kg, bought: true, ...(extra ? { extra } : {}) });
    }
    this.standard();
    const pieces = [...this.pieces.values()].map((piece) => (piece.line ? { ...piece, line: { ...piece.line, quantity: piece.quantity } } : piece));
    const corners = this.solids.flatMap(cornersOf);
    const span = [0, 1, 2].map((i) => (corners.length ? round(corners.reduce((most, c) => Math.max(most, c[i]), -Infinity) - corners.reduce((least, c) => Math.min(least, c[i]), Infinity)) : 0)) as Vec;
    return { solids: this.solids, pieces, checks: this.checks, engineer: this.engineer, span, parts, loose: items.length || gone.length || Object.keys(moved).length ? looseParts(this.solids) : [], missed: this.through.filter((item) => !this.struck.has(item.id)).map((item) => item.id), ...(this.plan ? { fixed: this.plan.fixed, joined: this.plan.joined, charge: { weld: this.plan.charge.weld * this.units, rivets: this.plan.charge.rivets * this.units, holes: this.plan.charge.holes * this.units, wood: this.plan.charge.wood * this.units, other: this.plan.charge.other } } : {}) };
  }

  // Whatever makes up one standard part, like the rings and balls of a bearing, is one line on the list, to buy.
  private standard() {
    const std = this.edits.more?.std;
    if (!std) return;
    const sets = new Map<string, Set<string>>();
    for (const solid of this.solids) { const name = solid.part && std[solid.part]; if (name && solid.piece && this.pieces.has(solid.piece)) sets.set(name, (sets.get(name) ?? new Set()).add(solid.piece)); }
    for (const [name, keys] of sets) {
      const all = [...keys].map((key) => this.pieces.get(key)!);
      const quantity = Math.min(...all.map((piece) => piece.quantity)); const key = `std|${name}`;
      keys.forEach((one) => this.pieces.delete(one));
      this.pieces.set(key, { key, label: name, material: all[0].material, size: 'Standard part', quantity, kg: all.reduce((sum, piece) => sum + piece.kg * piece.quantity, 0) / quantity, bought: true });
      this.solids = this.solids.map((solid) => (solid.piece && keys.has(solid.piece) ? { ...solid, piece: key } : solid));
    }
  }
}

// The same words said twice become one, with how many.
const tally = (words: string[]) => { const count = new Map<string, number>(); for (const one of words) count.set(one, (count.get(one) ?? 0) + 1); return [...count].map(([one, n]) => (n > 1 ? `${n} times: ${one}` : one)); };
// A board with its joints cut: tabs and tenons added to its outline, slots and holes taken out.
function worked(board: Extract<Part, { kind: 'board' }>, { add, cut, holes }: Work): Extract<Part, { kind: 'board' }> {
  if (!add.length && !cut.length) return holes.length ? { ...board, holes: [...board.holes, ...holes] } : board;
  const [w, h] = [longOf(board.u), longOf(board.v)];
  const plain = asPolygons(board.loops ?? [outlineOf(w, h, board.cut)]);
  const bigger = add.length ? combine('union', plain, ...add.map((loop): Polygon => [loop])) : plain;
  const left = cut.length ? combine('difference', bigger, ...cut.map((loop): Polygon => [loop])) : bigger;
  const loops = left.flat().map((loop) => tidy(loop as Loop));
  const box = boxOf(loops);
  return { ...board, at: plus(plus(board.at, scaled(board.u, box.x / w)), scaled(board.v, box.y / h)), u: scaled(board.u, box.w / w), v: scaled(board.v, box.h / h), cut: {}, loops: loops.map((loop) => loop.map(([x, y]): [number, number] => [x - box.x, y - box.y])), holes: [...board.holes, ...holes].map((hole) => ({ ...hole, x: hole.x - box.x, y: hole.y - box.y })), off: [box.x, box.y] };
}
// Without the closing point, or points in the middle of a straight side.
const tidy = (loop: Loop): Loop => { const open = loop.length > 1 && Math.hypot(loop[0][0] - loop[loop.length - 1][0], loop[0][1] - loop[loop.length - 1][1]) < 1e-6 ? loop.slice(0, -1) : loop; return open.filter(([x, y], i) => { const [a, b] = [open[(i - 1 + open.length) % open.length], open[(i + 1) % open.length]]; return Math.abs((x - a[0]) * (b[1] - y) - (y - a[1]) * (b[0] - x)) > 1e-6; }); };

// Whether a cut-out faces this board and is as deep as it. `w` is the way through the board.
const reaches = ({ view, z }: ShapeItem, at: Vec, w: Vec) => { const { into } = ways[view]; return Math.abs(w[into]) >= Math.hypot(...w) * 0.99 && z >= Math.min(at[into], at[into] + w[into]) - 1 && z <= Math.max(at[into], at[into] + w[into]) + 1; };
// Whether a cut-out lies in this board.
function inBoard(item: ShapeItem, { at, u, v, t }: Extract<Part, { kind: 'board' }>): boolean {
  const { across, up } = ways[item.view];
  const side = cross(u, v);
  const w = scaled(side, t / Math.hypot(...side));
  if (!reaches(item, at, w)) return false;
  const corners = [at, plus(at, u), plus(plus(at, u), v), plus(at, v)];
  const [cx, cy, room] = [item.x, item.y, Math.hypot(item.w, item.h) * 0.6 + 5];
  if ([[across, cx], [up, cy]].some(([k, n]) => { const all = corners.map((p) => p[k]); return n < Math.min(...all) - room || n > Math.max(...all) + room; })) return false;
  const overlap = combine('intersection', asPolygons(worldLoops(item).flat().map((loop) => loop.map((p): [number, number] => [p[across], p[up]]))), [corners.map((p): [number, number] => [p[across], p[up]])]);
  return overlap.length > 0;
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
  if (part.kind === 'form') return part;
  if (part.kind === 'slant') return { ...part, m: move.m ?? part.m, size: move.size ?? part.size, from: plus(part.from, d), to: plus(part.to, d) };
  const w = Math.hypot(...part.u);
  const h = Math.hypot(...part.v);
  // Holes keep their distance from the edge they are nearest. Any left with no metal round them go.
  const [wide, tall] = [move.w ?? w, move.h ?? h];
  const along = (n: number, old: number, now: number) => (old === now ? n : Math.abs(n - old / 2) < old * 0.05 ? (n * now) / old : n < old / 2 ? n : now - (old - n));
  const holes = (move.w === undefined && move.h === undefined ? part.holes : part.holes.map((hole) => ({ ...hole, x: along(hole.x, w, wide), y: along(hole.y, h, tall) })).filter(({ x, y, d: big }, i, all) => x > big / 2 && y > big / 2 && x < wide - big / 2 && y < tall - big / 2 && !all.slice(0, i).some((other) => Math.hypot(other.x - x, other.y - y) < (other.d + big) / 2)));
  return { ...part, m: move.m ?? part.m, holes, fill: move.fill ?? part.fill, ease: move.ease ?? part.ease, at: plus(part.at, d), t: move.t ?? part.t, u: scaled(part.u, (move.w ?? w) / w), v: scaled(part.v, (move.h ?? h) / h), cut: move.corner === undefined ? part.cut : { corner: Math.min(move.corner, (move.w ?? w) / 2, (move.h ?? h) / 2) } };
}

export function worldAt(item: Placed, x: number, y: number, z = 0): Vec {
  const { across, up, into } = ways[item.view];
  if (item.tilt && (item.tilt[0] || item.tilt[1])) { // leaned back about its own across, then swung about its own up
    const [p, q] = item.tilt.map((n) => (n * Math.PI) / 180);
    const [y1, z1] = [y * Math.cos(p) - z * Math.sin(p), y * Math.sin(p) + z * Math.cos(p)];
    [x, y, z] = [x * Math.cos(q) + z1 * Math.sin(q), y1, z1 * Math.cos(q) - x * Math.sin(q)];
  }
  const [a, b] = turned([x, y], item.turn ?? 0);
  const out: Vec = [0, 0, 0];
  out[across] = item.x + a;
  out[up] = item.y + b;
  out[into] = item.z + z;
  return out;
}
// How an added piece stands once it has been turned in space. turn: where the drawing's three directions go.
export function leaning(item: Item, turn: [Vec, Vec, Vec]): Pick<Placed, 'turn' | 'tilt'> {
  const { across, up, into } = ways[item.view];
  const o = worldAt(item, 0, 0, 0);
  const go = (p: Vec): Vec => [0, 1, 2].map((i) => p[0] * turn[0][i] + p[1] * turn[1][i] + p[2] * turn[2][i]) as Vec;
  const [X, Y, Z] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vec[]).map((p) => { const d = go(minus(worldAt(item, ...p), o)); return [d[across], d[up], d[into]] as Vec; }); // each of its own directions, as seen in its view
  const swing = Math.asin(Math.max(-1, Math.min(1, -X[2])));
  const flat = Math.abs(Math.cos(swing)) < 1e-4;
  const spin = flat ? Math.atan2(-Y[0], Y[1]) : Math.atan2(X[1], X[0]);
  const lean = flat ? 0 : Math.atan2(Y[2], Z[2]);
  const deg = (n: number) => { const d = Math.round((n * 18000) / Math.PI) / 100; return Object.is(d, -0) ? 0 : d; };
  const tilt: [number, number] = [deg(lean), deg(swing)];
  return { turn: deg(spin), tilt: tilt.some(Boolean) ? tilt : undefined };
}
// The outline of a shape in its own box, from its corners and edges where it has them.
export const outlineIn = (item: ShapeItem): MultiPolygon => shapeOutline(item.path ? { ...item, loops: loopsOf(item.path, item.w, item.h).map((loop) => loop.map(([x, y]): [number, number] => [x / item.w, y / item.h])) } : item);
const worldLoops = (item: ShapeItem) => stencil(outlineIn(item)).map((polygon) => polygon.map((loop) => loop.map(([x, y]) => worldAt(item, x - item.w / 2, y - item.h / 2))));

export const coreOf = (item: FormItem) => (item.core && (item.form === 'block' || (item.form === 'free' && !item.p.t && !item.p.layer)) ? item.core : undefined);
export const nameOf = (item: Item) => (item.type === 'bar' ? (item.join ? ((item.turn ?? 0) % 180 === 0 ? 'Rail' : Math.abs((item.turn ?? 0) % 180) === 90 ? 'Upright' : 'Brace') : item.section ? kinds[profileOf(item.section)?.kind ?? 'tube'].name : 'Added bar') : item.type === 'form' ? formNames[item.form] : item.text ? `Letters ${item.text}` : item.wood ? 'Added board' : shapeNames[item.shape]);
export const shapeNames: Record<ShapeName, string> = { circle: 'Circle', square: 'Rectangle', diamond: 'Diamond', triangle: 'Triangle', hexagon: 'Hexagon', star: 'Star', heart: 'Heart', cross: 'Cross', arch: 'Arch', moon: 'Moon', leaf: 'Leaf', flower: 'Flower', scroll: 'S scroll', curl: 'C scroll', wave: 'Wave', spear: 'Spear', slot: 'Slot', own: 'Your shape' };

// A flat piece lying on the face of another, at any slope.
function onBoard(item: ShapeItem, host: Extract<Part, { kind: 'board' }>, called?: string): Part {
  const flat = partOf({ ...item, view: 'front', x: 0, y: 0, z: 0 }) as Extract<Part, { kind: 'board' }>;
  const [U, V] = [scaled(host.u, 1 / longOf(host.u)), scaled(host.v, 1 / longOf(host.v))];
  const W = cross(U, V);
  const start = plus(host.at, scaled(W, host.t + item.t / 2));
  const lay = ([x, y, z]: Vec) => plus(plus(scaled(U, x), scaled(V, y)), scaled(W, z));
  return { ...flat, label: called ?? flat.label, at: plus(start, lay([flat.at[0] + item.x, flat.at[1] + item.y, flat.at[2]])), u: lay(flat.u), v: lay(flat.v), item };
}

function partOf(item: Item, from: Item = item, lean: [number, number] = [0, 0], on: (string | undefined)[] = []): Part | null {
  const { across, up, into } = ways[item.view];
  const label = nameOf(item);
  if (item.type === 'form') return { kind: 'form', id: item.id, item: from, m: item.m, label, size: Math.min(item.w, item.h, item.t), material: 'steel', t: item.t, at: worldAt(item, -item.w / 2, -item.h / 2, -item.t / 2) };
  if (item.type === 'bar') {
    if (!plainTube(item.section) || (item.tilt && item.tilt.some(Boolean)) || on.some(Boolean)) return { kind: 'slant', id: item.id, item: from, m: item.m, label, size: item.section ? reachIn(profileOf(item.section)!, item.roll).across : item.size, section: item.section ?? tubes[item.size], roll: item.roll, from: worldAt(item, -item.length / 2, 0), to: worldAt(item, item.length / 2, 0), side: minus(worldAt(item, 0, 0, 1), worldAt(item, 0, 0)), up: minus(worldAt(item, 0, 1), worldAt(item, 0, 0)), lean, ...(on.some(Boolean) ? { on } : {}) };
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
  const leaning = Boolean(item.tilt?.some(Boolean));
  if (!leaning) at[into] -= (Math.sign(w[into]) * item.t) / 2;
  const round = item.shape === 'circle' && Math.abs(item.w - item.h) < 0.1;
  const box = item.shape === 'square' && !item.band;
  const inner = round && item.band ? item.w - 2 * item.band : 0;
  return { kind: 'board', id: item.id, item, m: item.m, fill: item.fill, ease: item.ease, label, material: item.wood ? 'wood' : 'steel', t: item.t, at: leaning ? minus(at, scaled(w, item.t / 2 / longOf(w))) : at, u, v,
    holes: inner > 0 ? [{ x: item.w / 2, y: item.w / 2, d: inner }] : [], cut: round ? { disc: true } : box && item.corner ? { corner: Math.min(item.corner, item.w / 2, item.h / 2) } : {}, loops: round || box ? undefined : outlineIn(item).flat() };
}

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
// The edge of a flat part as points, anticlockwise.
export function outlineOf(width: number, height: number, { disc, corner = 0 }: { disc?: boolean; corner?: number }): [number, number][] {
  const arc = (cx: number, cy: number, r: number, from: number, steps: number, sweep: number) => Array.from({ length: steps + 1 }, (_, i): [number, number] => [cx + r * Math.cos(from + (i * sweep) / steps), cy + r * Math.sin(from + (i * sweep) / steps)]);
  if (disc) return arc(width / 2, width / 2, width / 2, 0, 48, Math.PI * 2).slice(0, -1);
  if (!corner) return [[0, 0], [width, 0], [width, height], [0, height]];
  const q = Math.PI / 2;
  return [...arc(width - corner, corner, corner, -q, 6, q), ...arc(width - corner, height - corner, corner, 0, 6, q), ...arc(corner, height - corner, corner, q, 6, q), ...arc(corner, corner, corner, 2 * q, 6, q)];
}

// Even bars between two edges, never further apart than asked. Returns the left edge of each bar and the clear gap.
export function spread(from: number, to: number, bar: number, gap: number) {
  const bars = Math.max(0, Math.ceil((to - from - gap) / (bar + gap) - 1e-9));
  const clear = (to - from - bars * bar) / (bars + 1);
  return { clear: round(clear), at: Array.from({ length: bars }, (_, i) => from + clear * (i + 1) + bar * i) };
}

