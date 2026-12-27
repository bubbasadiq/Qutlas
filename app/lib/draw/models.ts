// The things Qutlas can draw by itself. Each model turns a few sizes into real pieces: what to show, what to cut, what to check.
// Pure functions, no network. All sizes are in millimetres. x runs left to right, y up, z front to back.
import { sections, sheetGauges, type CutLine } from '../steel.ts';

export type Vec = [number, number, number];
export type Hole = { x: number; y: number; d: number };
export type Material = 'steel' | 'wood';
// A box: a corner, and its three edges. Bars, boards and plates are all boxes, so one shape draws everything.
export type Solid = { label: string; material: Material; hollow?: number; at: Vec; u: Vec; v: Vec; w: Vec; holes?: Hole[] }; // holes sit on the u-v face
export type Flat = { width: number; height: number; outline: [number, number][]; holes: Hole[]; bends: [number, number, number, number][] };
export type Piece = {
  label: string;
  material: Material;
  size: string;
  quantity: number; // for all the units asked for
  line?: CutLine; // steel is priced from this
  flat?: Flat; // anything cut from sheet or board has a cutting file
  thickness?: number;
};
export type Drawing = { solids: Solid[]; pieces: Piece[]; checks: string[]; engineer: string; span: Vec };

export type Param = { key: string; label: string; min: number; max: number; step: number; start: number; unit?: 'mm'; choices?: number[]; names?: string[]; axis?: 'width' | 'length' | 'height' | 'depth' };
export type Sizes = Record<string, number>;
export type Model = { id: string; name: string; many: string; words: RegExp; order: string[]; params: Param[]; build: (s: Sizes, units: number) => Drawing };

const thicknesses = sheetGauges.map((gauge) => gauge.thickness);
const mm = (key: string, label: string, start: number, min: number, max: number, axis?: Param['axis'], step = 5): Param => ({ key, label, start, min, max, step, unit: 'mm', axis });
const count = (key: string, label: string, start: number, min: number, max: number): Param => ({ key, label, start, min, max, step: 1 });
const pick = (key: string, label: string, start: number, choices: number[], names?: string[]): Param => ({ key, label, start, choices, names, min: Math.min(...choices), max: Math.max(...choices), step: 1, unit: names ? undefined : 'mm' });

const round = (value: number) => Math.round(value * 10) / 10;
const tubes: Record<number, string> = { 20: 'tube-20x20x1.5', 25: 'tube-25x25x1.5', 40: 'tube-40x40x2', 50: 'tube-50x50x2', 60: 'tube-60x60x2' };
const wallOf = (id: string) => Number(id.split('x').pop());

// Collects pieces as a model is built, and groups the identical ones into a cut list.
class Job {
  solids: Solid[] = [];
  pieces = new Map<string, Piece>();
  checks: string[] = [];
  engineer = '';
  units: number;
  constructor(units: number) { this.units = units; }

  private add(key: string, piece: Omit<Piece, 'quantity'>) {
    const found = this.pieces.get(key);
    if (found) {
      found.quantity += this.units;
      if (!found.label.toLowerCase().split(', ').includes(piece.label.toLowerCase())) found.label += `, ${piece.label.toLowerCase()}`;
    } else this.pieces.set(key, { ...piece, quantity: this.units });
  }

  // A square tube from one point, running along one axis. `at` is its lowest corner.
  tube(label: string, size: number, at: Vec, axis: 0 | 1 | 2, length: number, holes = 0) {
    const id = tubes[size];
    const edges: Vec[] = [[size, 0, 0], [0, size, 0], [0, 0, size]];
    edges[axis] = [0, 1, 2].map((i) => (i === axis ? length : 0)) as Vec;
    this.solids.push({ label, material: 'steel', hollow: wallOf(id), at, u: edges[0], v: edges[1], w: edges[2] });
    const cut = Math.round(length);
    const section = sections.find((item) => item.id === id)!;
    this.add(`${id}|${cut}|${holes}`, { label, material: 'steel', size: `Tube ${section.label.replace(/ \(.*/, '')}, ${cut}mm long${holes ? `, ${holes} holes` : ''}`, line: { type: 'length', sectionId: id, length: cut, ends: 'square', holes, quantity: 0 } });
  }

  // A flat plate or board. The face runs along u and v, the thickness along w.
  board(label: string, material: Material, thickness: number, at: Vec, u: Vec, v: Vec, holes: Hole[] = []) {
    const width = Math.hypot(...u);
    const height = Math.hypot(...v);
    const across: Vec = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(...across);
    this.solids.push({ label, material, at, u, v, w: across.map((n) => (n / size) * thickness) as Vec, holes });
    this.flat(label, material, thickness, { width, height, outline: [[0, 0], [width, 0], [width, height], [0, height]], holes, bends: [] });
  }

  // Something cut flat, drawn on its own (bent parts show their folded shape separately).
  flat(label: string, material: Material, thickness: number, flat: Flat) {
    const w = Math.round(flat.width);
    const h = Math.round(flat.height);
    const d = flat.holes[0]?.d ?? 0;
    const name = material === 'steel' ? `${thickness}mm ${thickness <= 3 ? 'sheet' : 'plate'}` : `${thickness}mm board`;
    const line: CutLine | undefined = material === 'steel' ? { type: 'sheet', thickness, shape: 'rectangle', width: Math.min(w, h), length: Math.max(w, h), holes: flat.holes.length, holeDiameter: d || 10, bends: flat.bends.length, quantity: 0 } : undefined;
    const extras = [flat.holes.length ? `${flat.holes.length} ${flat.holes.length === 1 ? 'hole' : 'holes'} of ${d}mm` : '', flat.bends.length ? `${flat.bends.length} ${flat.bends.length === 1 ? 'bend' : 'bends'}` : ''].filter(Boolean).join(', ');
    this.add(`${material}|${thickness}|${w}x${h}|${flat.holes.map((hole) => `${round(hole.x)},${round(hole.y)},${hole.d}`).join(';')}|${flat.bends.length}`, { label, material, thickness, size: `${name}, ${w} x ${h}mm${extras ? `, ${extras}` : ''}`, line, flat });
  }

  done(): Drawing {
    const pieces = [...this.pieces.values()].map((piece) => (piece.line ? { ...piece, line: { ...piece.line, quantity: piece.quantity } } : piece));
    const corners = this.solids.flatMap(cornersOf);
    const span = [0, 1, 2].map((i) => round(Math.max(...corners.map((c) => c[i])) - Math.min(...corners.map((c) => c[i])))) as Vec;
    return { solids: this.solids, pieces, checks: this.checks, engineer: this.engineer, span };
  }
}

export function cornersOf({ at, u, v, w }: Solid): Vec[] {
  return [0, 1, 2, 3, 4, 5, 6, 7].map((n) => [0, 1, 2].map((i) => at[i] + (n & 1 ? u[i] : 0) + (n & 2 ? v[i] : 0) + (n & 4 ? w[i] : 0)) as Vec);
}

// Even bars between two edges, never further apart than asked. Returns the left edge of each bar and the clear gap.
export function spread(from: number, to: number, bar: number, gap: number) {
  const bars = Math.max(0, Math.ceil((to - from - gap) / (bar + gap) - 1e-9));
  const clear = (to - from - bars * bar) / (bars + 1);
  return { clear: round(clear), at: Array.from({ length: bars }, (_, i) => from + clear * (i + 1) + bar * i) };
}

// Sheet stretches when it is bent. This is the usual allowance for mild steel with the inside radius equal to the thickness.
const allowance = (t: number) => (Math.PI / 2) * (t + 0.4 * t);

const fourCorners = (w: number, h: number, inset: number, d: number): Hole[] => [{ x: inset, y: inset, d }, { x: w - inset, y: inset, d }, { x: w - inset, y: h - inset, d }, { x: inset, y: h - inset, d }];

// Holes along a strip, evenly spread, set in from the edges.
const row = (n: number, w: number, y: number, inset: number, d: number): Hole[] => (n === 1 ? [{ x: w / 2, y, d }] : Array.from({ length: n }, (_, i) => ({ x: inset + (i * (w - 2 * inset)) / (n - 1), y, d })));

const tubeChoice = (start: number, choices = [25, 40, 50]) => pick('tube', 'Tube', start, choices);

function table(s: Sizes, units: number): Drawing {
  const job = new Job(units);
  const { length: L, width: W, height: H, tube: a, top } = s;
  const t = top === 1 ? 18 : top === 2 ? 3 : 0;
  const y = H - t - a;
  job.tube('Long rail', a, [0, y, 0], 0, L);
  job.tube('Long rail', a, [0, y, W - a], 0, L);
  job.tube('Short rail', a, [0, y, a], 2, W - 2 * a);
  job.tube('Short rail', a, [L - a, y, a], 2, W - 2 * a);
  if (L > 1500) job.tube('Middle rail', a, [L / 2 - a / 2, y, a], 2, W - 2 * a);
  for (const x of [0, L - a]) for (const z of [0, W - a]) job.tube('Leg', a, [x, 0, z], 1, y);
  if (H >= 550) {
    for (const x of [0, L - a]) job.tube('Low rail', a, [x, 120, a], 2, W - 2 * a);
    job.tube('Stretcher', a, [a, 120, W / 2 - a / 2], 0, L - 2 * a);
  }
  // A top longer than a full sheet is made in two.
  const tops = t ? Math.ceil(L / 2440) : 0;
  for (let i = 0; i < tops; i += 1) job.board('Top', top === 1 ? 'wood' : 'steel', t, [(i * L) / tops, H - t, 0], [0, 0, W], [L / tops, 0, 0]);
  if (L > 2400) job.checks.push('Over 2.4m long, so add a middle pair of legs for heavy use.');
  return job.done();
}

function rack(s: Sizes, units: number): Drawing {
  const job = new Job(units);
  const { width: L, depth: W, height: H, shelves: n, tube: a, deck } = s;
  const t = deck === 1 ? 18 : 2;
  for (const x of [0, L - a]) for (const z of [0, W - a]) job.tube('Post', a, [x, 0, z], 1, H);
  const lowest = 100;
  for (let i = 0; i < n; i += 1) {
    const y = n === 1 ? H - a - t : lowest + (i * (H - a - t - lowest)) / (n - 1);
    for (const z of [0, W - a]) job.tube('Shelf rail', a, [a, y, z], 0, L - 2 * a);
    for (const x of [0, L - a]) job.tube('End rail', a, [x, y, a], 2, W - 2 * a);
    job.board('Shelf', deck === 1 ? 'wood' : 'steel', t, [a, y + a, 0], [0, 0, W], [L - 2 * a, 0, 0]);
  }
  if (L > 1500) job.checks.push('Shelves over 1.5m wide sag under heavy loads. Tell us the weight and we check it.');
  if (H > 4 * W) job.checks.push('Tall and narrow. Fix it to the wall.');
  return job.done();
}

function guard(s: Sizes, units: number): Drawing {
  const job = new Job(units);
  const { width: W, height: H, gap, tube: a } = s;
  const bar = 20;
  const inset = (a - bar) / 2;
  job.tube('Frame', a, [0, 0, 0], 0, W);
  job.tube('Frame', a, [0, H - a, 0], 0, W);
  for (const x of [0, W - a]) job.tube('Side with fixing holes', a, [x, a, 0], 1, H - 2 * a, 3);
  const bars = spread(a, W - a, bar, gap);
  const split = H > 1200;
  const middle = split ? H / 2 - a / 2 : 0;
  if (split) job.tube('Middle rail', a, [a, middle, 0], 0, W - 2 * a);
  for (const x of bars.at) {
    if (split) {
      job.tube('Bar', bar, [x, a, inset], 1, middle - a);
      job.tube('Bar', bar, [x, middle + a, inset], 1, H - a - (middle + a));
    } else job.tube('Bar', bar, [x, a, inset], 1, H - 2 * a);
  }
  job.checks.push(`Clear gap between bars: ${bars.clear}mm.`, 'Keep one window in every bedroom that opens from inside, for escape in a fire.');
  return job.done();
}

function railing(s: Sizes, units: number): Drawing {
  const job = new Job(units);
  const { length: L, height: H, gap } = s;
  const a = 50;
  const bar = 20;
  const foot = 8;
  const bays = Math.max(1, Math.ceil((L - a) / 1500));
  const posts = Array.from({ length: bays + 1 }, (_, i) => (i * (L - a)) / bays);
  job.tube('Handrail', a, [0, H - a, 0], 0, L);
  posts.forEach((x) => {
    job.tube('Post', a, [x, foot, 0], 1, H - a - foot);
    job.board('Foot plate', 'steel', foot, [x + a / 2 - 60, 0, a / 2 - 60], [0, 0, 120], [120, 0, 0], fourCorners(120, 120, 20, 12));
  });
  let clear = 0;
  for (let i = 0; i < bays; i += 1) {
    const from = posts[i] + a;
    const to = posts[i + 1];
    job.tube('Bottom rail', 25, [from, 80, 12.5], 0, to - from);
    const bars = spread(from, to, bar, gap);
    clear = bars.clear;
    for (const x of bars.at) job.tube('Bar', bar, [x, 105, 15], 1, H - a - 105);
  }
  job.checks.push(`Clear gap between bars: ${clear}mm.`);
  job.engineer = 'A railing stops people falling. An engineer must check it and its fixings before it is made.';
  return job.done();
}

function gate(s: Sizes, units: number): Drawing {
  const job = new Job(units);
  const { width: W, height: H, leaves, gap, tube: a } = s;
  const bar = 25;
  const inset = (a - bar) / 2;
  const play = 10;
  const leaf = (W - play * (leaves + 1)) / leaves;
  const middle = H / 2 - a / 2;
  let clear = 0;
  for (let i = 0; i < leaves; i += 1) {
    const x0 = play + i * (leaf + play);
    job.tube('Frame', a, [x0, 0, 0], 0, leaf);
    job.tube('Frame', a, [x0, H - a, 0], 0, leaf);
    job.tube('Frame side', a, [x0, a, 0], 1, H - 2 * a);
    job.tube('Frame side', a, [x0 + leaf - a, a, 0], 1, H - 2 * a);
    job.tube('Middle rail', a, [x0 + a, middle, 0], 0, leaf - 2 * a);
    const bars = spread(x0 + a, x0 + leaf - a, bar, gap);
    clear = bars.clear;
    for (const x of bars.at) {
      job.tube('Bar', bar, [x, a, inset], 1, middle - a);
      job.tube('Bar', bar, [x, middle + a, inset], 1, H - a - (middle + a));
    }
  }
  job.checks.push(`Leaves 10mm clear in a ${W}mm opening.`, `Clear gap between bars: ${clear}mm.`, 'Hinges, lock and posts are not included.');
  if (leaf > 2500) job.checks.push('A leaf over 2.5m sags on hinges. Use two leaves or a sliding track.');
  return job.done();
}

function bracket(s: Sizes, units: number): Drawing {
  const job = new Job(units);
  const { wall: A, arm: B, width: W, thickness: t, holes: n, hole: d } = s;
  const each = Math.floor(n / 2);
  const inset = Math.max(d * 1.5, 12);
  const line = (long: number, holes: number) => row(holes, W, long - Math.max(d * 1.5, 15), inset, d);
  // Two holes on a narrow leg sit one above the other instead of side by side.
  const place = (long: number, holes: number): Hole[] => (holes > 1 && W < 2 * inset + d * 3 ? Array.from({ length: holes }, (_, i) => ({ x: W / 2, y: long - Math.max(d * 1.5, 15) - i * Math.min(long / 2, (long - t - 3 * d) / Math.max(1, holes - 1)), d })) : line(long, holes));
  const onWall = place(A, n - each);
  const onArm = place(B, each);
  job.solids.push({ label: 'Bracket', material: 'steel', at: [0, 0, B - t], u: [W, 0, 0], v: [0, A, 0], w: [0, 0, t], holes: onWall });
  job.solids.push({ label: 'Bracket', material: 'steel', at: [0, 0, 0], u: [W, 0, 0], v: [0, 0, B - t], w: [0, t, 0], holes: onArm.map((hole) => ({ ...hole, y: B - hole.y })) });
  const straightA = A - 2 * t;
  const straightB = B - 2 * t;
  const flat = straightA + allowance(t) + straightB;
  const bend = straightA + allowance(t) / 2;
  job.flat('Bracket', 'steel', t, {
    width: W, height: flat, outline: [[0, 0], [W, 0], [W, flat], [0, flat]], bends: [[0, bend, W, bend]],
    holes: [...onWall.map((hole) => ({ ...hole, y: A - hole.y })), ...onArm.map((hole) => ({ ...hole, y: flat - (B - hole.y) }))].sort((one, two) => one.y - two.y || one.x - two.x),
  });
  if (B > 300) job.checks.push('An arm over 300mm bends under weight. Tell us the load and we check it.');
  return job.done();
}

function basePlate(s: Sizes, units: number): Drawing {
  const job = new Job(units);
  const { length: L, width: W, thickness: t, holes: n, hole: d } = s;
  const inset = Math.min(Math.max(d * 2, 20), Math.min(L, W) / 3);
  const holes = n === 0 ? [] : n === 1 ? [{ x: W / 2, y: L / 2, d }] : n === 2 ? [{ x: W / 2, y: inset, d }, { x: W / 2, y: L - inset, d }] : [...row(n / 2, W, inset, inset, d), ...row(n / 2, W, L - inset, inset, d)];
  job.board('Plate', 'steel', t, [0, 0, 0], [0, 0, W], [L, 0, 0], holes);
  return job.done();
}

function tray(s: Sizes, units: number): Drawing {
  const job = new Job(units);
  const { length: L, width: W, height: H, thickness: t } = s;
  const lift: [Vec, Vec, Vec][] = [
    [[0, 0, 0], [L, 0, 0], [0, H, 0]], [[0, 0, W - t], [L, 0, 0], [0, H, 0]],
    [[0, 0, t], [0, 0, W - 2 * t], [0, H, 0]], [[L - t, 0, t], [0, 0, W - 2 * t], [0, H, 0]],
  ];
  job.solids.push({ label: 'Box', material: 'steel', at: [t, 0, t], u: [L - 2 * t, 0, 0], v: [0, 0, W - 2 * t], w: [0, t, 0] });
  lift.forEach(([at, u, v]) => job.solids.push({ label: 'Box', material: 'steel', at, u, v, w: u[0] ? [0, 0, t] : [t, 0, 0] }));
  const wall = H - 2 * t;
  const curve = allowance(t);
  const insideL = L - 4 * t;
  const insideW = W - 4 * t;
  const flap = wall + curve;
  const width = insideL + 2 * flap;
  const height = insideW + 2 * flap;
  const x1 = flap;
  const x2 = width - flap;
  const y1 = flap;
  const y2 = height - flap;
  const half = curve / 2;
  job.flat('Box, cut flat', 'steel', t, {
    width, height, holes: [],
    outline: [[x1, 0], [x2, 0], [x2, y1], [width, y1], [width, y2], [x2, y2], [x2, height], [x1, height], [x1, y2], [0, y2], [0, y1], [x1, y1]],
    bends: [[x1 - half, y1, x1 - half, y2], [x2 + half, y1, x2 + half, y2], [x1, y1 - half, x2, y1 - half], [x1, y2 + half, x2, y2 + half]],
  });
  job.checks.push('Open at the top. The four corners are left for welding.');
  return job.done();
}

function cabinet(s: Sizes, units: number): Drawing {
  const job = new Job(units);
  const { width: W, height: H, depth: D, shelves: n, doors, thickness: t } = s;
  const back = 6;
  const inner = W - 2 * t;
  job.board('Side', 'wood', t, [0, 0, 0], [0, 0, D - back], [0, H, 0]);
  job.board('Side', 'wood', t, [W - t, 0, 0], [0, 0, D - back], [0, H, 0]);
  const flatBoard = (label: string, y: number, z: number, deep: number) => job.board(label, 'wood', t, [t, y, z], [0, 0, deep], [inner, 0, 0]);
  flatBoard('Top and bottom', 0, 0, D - back);
  flatBoard('Top and bottom', H - t, 0, D - back);
  const front = doors ? 5 : 0;
  for (let i = 1; i <= n; i += 1) flatBoard('Shelf', t + (i * (H - t)) / (n + 1) - t, front, D - back - front);
  const backs = Math.ceil(W / 1220); // a sheet of board is 1220 wide
  for (let i = 0; i < backs; i += 1) job.board('Back', 'wood', back, [(i * W) / backs, 0, D - back], [W / backs, 0, 0], [0, H, 0]);
  const gap = 3;
  const door = doors ? (W - gap * (doors + 1)) / doors : 0;
  for (let i = 0; i < doors; i += 1) job.board('Door', 'wood', t, [gap + i * (door + gap), gap, -t], [door, 0, 0], [0, H - 2 * gap, 0]);
  // Boards run in whichever direction the sum above gives, so set each thickness to face the right way.
  for (const solid of job.solids) {
    const flat = solid.label === 'Shelf' || solid.label === 'Top and bottom';
    if (flat) solid.w = [0, t, 0];
    else if (solid.label === 'Side') solid.w = [t, 0, 0];
    else solid.w = [0, 0, solid.label === 'Back' ? back : t];
  }
  const most = t >= 25 ? 1100 : t >= 18 ? 800 : 600;
  if (inner > most) job.checks.push(`Shelves over ${most}mm sag in ${t}mm board. Add a middle upright or use thicker board.`);
  if (H > 1200) job.checks.push('Fix it to the wall so it cannot tip.');
  if (door > 600) job.checks.push('Doors over 600mm wide pull on their hinges.');
  return job.done();
}

const flatThickness = (start: number, choices = thicknesses) => pick('thickness', 'Thickness', start, choices);

export const models: Model[] = [
  { id: 'bracket', name: 'Bracket', many: 'brackets', words: /\b(brackets?|l[- ]?shape[ds]?|angle bracket)\b/, order: ['wall', 'arm', 'width'], build: bracket,
    params: [mm('wall', 'Up the wall', 150, 40, 600, 'height'), mm('arm', 'Arm', 200, 40, 600, 'length'), mm('width', 'Width', 50, 30, 600, 'width'), flatThickness(5, [2, 3, 4, 5, 6]), count('holes', 'Holes', 4, 0, 12), pick('hole', 'Hole size', 10, [6, 8, 10, 12, 14, 16, 18])] },
  { id: 'guard', name: 'Window guard', many: 'window guards', words: /\b(burglar[a-z]*([- ]?proof[a-z]*)?|window (guards?|bars?|grills?|protectors?|grilles?)|security bars?)\b/, order: ['width', 'height'], build: guard,
    params: [mm('width', 'Width', 1200, 300, 3000, 'width', 10), mm('height', 'Height', 1200, 300, 2400, 'height', 10), mm('gap', 'Largest gap', 110, 60, 150), tubeChoice(25)] },
  { id: 'railing', name: 'Railing', many: 'railings', words: /\b(railings?|handrails?|hand rails?|balustrades?|balcony|banisters?|guard ?rails?)\b/, order: ['length', 'height'], build: railing,
    params: [mm('length', 'Length', 3000, 500, 6000, 'length', 10), mm('height', 'Height', 1100, 900, 1300, 'height', 10), mm('gap', 'Largest gap', 100, 60, 100)] },
  { id: 'gate', name: 'Gate', many: 'gates', words: /\b(gates?)\b/, order: ['width', 'height'], build: gate,
    params: [mm('width', 'Opening width', 3000, 700, 6000, 'width', 10), mm('height', 'Height', 2000, 900, 2700, 'height', 10), pick('leaves', 'Leaves', 2, [1, 2], ['One', 'Two']), mm('gap', 'Largest gap', 120, 60, 200), tubeChoice(50, [40, 50, 60])] },
  { id: 'rack', name: 'Rack', many: 'racks', words: /\b(racks?|racking|shelving|storage shel(f|ves)|(steel|metal|store|shop|warehouse) shel(f|ves|ving))\b/, order: ['width', 'depth', 'height'], build: rack,
    params: [mm('width', 'Width', 1200, 400, 2400, 'width', 10), mm('depth', 'Depth', 450, 250, 1000, 'depth', 10), mm('height', 'Height', 1800, 400, 3000, 'height', 10), count('shelves', 'Shelves', 4, 1, 8), pick('deck', 'Shelf', 1, [1, 2], ['Board', 'Steel']), tubeChoice(40, [25, 40, 50])] },
  { id: 'cabinet', name: 'Cabinet', many: 'cabinets', words: /\b(cabinets?|cupboards?|wardrobes?|book ?(shel(f|ves)|cases?|racks?)|(wood|wooden|plywood|timber) shel(f|ves)|shoe racks?|tv (stands?|units?|consoles?)|shel(f|ves))\b/, order: ['width', 'height', 'depth'], build: cabinet,
    params: [mm('width', 'Width', 900, 250, 2400, 'width', 10), mm('height', 'Height', 1800, 300, 2400, 'height', 10), mm('depth', 'Depth', 350, 150, 700, 'depth', 10), count('shelves', 'Shelves', 4, 0, 10), pick('doors', 'Doors', 0, [0, 1, 2, 3, 4], ['None', '1', '2', '3', '4']), pick('thickness', 'Board', 18, [12, 18, 25])] },
  { id: 'table', name: 'Table', many: 'tables', words: /\b(tables?|desks?|work ?bench(es)?|bench(es)?|stools?|counters?)\b/, order: ['length', 'width', 'height'], build: table,
    params: [mm('length', 'Length', 1200, 250, 3000, 'length', 10), mm('width', 'Width', 600, 250, 1200, 'width', 10), mm('height', 'Height', 750, 250, 1200, 'height', 10), tubeChoice(40), pick('top', 'Top', 1, [1, 2, 0], ['Board', 'Steel', 'Frame only'])] },
  { id: 'box', name: 'Box', many: 'boxes', words: /\b(box(es)?|trays?|enclosures?|housings?|bins?|troughs?|planters?)\b/, order: ['length', 'width', 'height'], build: tray,
    params: [mm('length', 'Length', 400, 60, 2000, 'length'), mm('width', 'Width', 300, 60, 1000, 'width'), mm('height', 'Height', 100, 20, 400, 'height'), flatThickness(1.5, [1, 1.2, 1.5, 2, 3])] },
  { id: 'plate', name: 'Plate', many: 'plates', words: /\b(base ?plates?|foot ?plates?|end ?plates?|flanges?|gussets?|plates?|sheets?)\b/, order: ['length', 'width'], build: basePlate,
    params: [mm('length', 'Length', 200, 40, 2440, 'length'), mm('width', 'Width', 200, 40, 1220, 'width'), flatThickness(10), pick('holes', 'Holes', 4, [0, 1, 2, 4, 6, 8], ['None', '1', '2', '4', '6', '8']), pick('hole', 'Hole size', 14, [6, 8, 10, 12, 14, 16, 18, 20, 22, 26])] },
];

export const findModel = (id: string) => models.find((model) => model.id === id);
export const startSizes = (model: Model): Sizes => Object.fromEntries(model.params.map((param) => [param.key, param.start]));

// Keeps a value inside what can be made: the nearest choice, or within the limits.
export function fit(param: Param, value: number) {
  if (param.choices) return param.choices.reduce((best, choice) => (Math.abs(choice - value) < Math.abs(best - value) ? choice : best));
  const held = Math.min(param.max, Math.max(param.min, value));
  return Math.round(held);
}

// A hole can never be smaller than the plate is thick (the cutter cannot make it) and must fit the part.
export function settle(model: Model, sizes: Sizes): Sizes {
  const next = Object.fromEntries(model.params.map((param) => [param.key, fit(param, Number.isFinite(sizes[param.key]) ? sizes[param.key] : param.start)]));
  if ('hole' in next && next.hole < next.thickness) next.hole = model.params.find((param) => param.key === 'hole')!.choices!.find((d) => d >= next.thickness) ?? next.hole;
  if (model.id === 'table' || model.id === 'rack') for (const key of ['width', 'length', 'depth']) if (key in next) next[key] = Math.max(next[key], next.tube * 2 + 100);
  if (model.id === 'box') next.height = Math.min(next.height, Math.floor((1210 - next.width) / 2), Math.floor((2430 - next.length) / 2));
  if (next.doors) next.doors = Math.max(next.doors, Math.ceil(next.width / 900)); // wider doors tear off their hinges
  // Take holes away until the ones left have steel around them and stay clear of any bend.
  const holes = model.params.find((param) => param.key === 'holes');
  while (holes && next.holes > 0 && model.build(next, 1).pieces.some(({ flat, thickness }) => flat && crowded(flat, thickness!))) next.holes = holes.choices ? holes.choices[holes.choices.indexOf(next.holes) - 1] : next.holes - 1;
  return next;
}

const crowded = (flat: Flat, thickness: number) => flat.holes.some((hole, index) => {
  const edge = Math.min(hole.x, hole.y, flat.width - hole.x, flat.height - hole.y);
  return edge < hole.d * 0.9 || flat.bends.some(([, y]) => Math.abs(hole.y - y) < hole.d / 2 + 2 * thickness)
    || flat.holes.slice(index + 1).some((other) => Math.hypot(hole.x - other.x, hole.y - other.y) < hole.d * 1.5);
});

export const draw = (model: Model, sizes: Sizes, units: number) => model.build(settle(model, sizes), Math.max(1, Math.round(units)));
