// The things Qutlas can draw by itself. Each model turns a few sizes into real pieces: what to show, what to cut, what to check.
// Pure functions, no network. All sizes are in millimetres. x runs left to right, y up, z front to back.
import { sheetGauges } from '../steel.ts';
import { bought } from './forms.ts';
import { planJoints, type Plan } from './joinery.ts';
import { Job, outlineOf, spread, type Drawing, type Edits, type Flat } from './job.ts';
import type { Hole } from './solid.ts';
import { plus, scaled, type Vec } from './vec.ts';

export * from './job.ts';
export * from './solid.ts';
export type { Vec };

// What each edge of the model changes when it is pulled: left to right, up, and front to back.
type Pull = [string | null, string | null, string | null];
export type Param = { key: string; label: string; min: number; max: number; step: number; start: number; unit?: 'mm'; choices?: number[]; names?: string[]; axis?: 'width' | 'length' | 'height' | 'depth' };
export type Sizes = Record<string, number>;
export type Model = { id: string; name: string; many: string; words: RegExp; order: string[]; pull: Pull; params: Param[]; build: (s: Sizes, job: Job, holes?: Hole[]) => Drawing };

const thicknesses = sheetGauges.map((gauge) => gauge.thickness);
const mm = (key: string, label: string, start: number, min: number, max: number, axis?: Param['axis'], step = 5): Param => ({ key, label, start, min, max, step, unit: 'mm', axis });
const count = (key: string, label: string, start: number, min: number, max: number): Param => ({ key, label, start, min, max, step: 1 });
const pick = (key: string, label: string, start: number, choices: number[], names?: string[]): Param => ({ key, label, start, choices, names, min: Math.min(...choices), max: Math.max(...choices), step: 1, unit: names ? undefined : 'mm' });

// Sheet stretches when it is bent. This is the usual allowance for mild steel with the inside radius equal to the thickness.
const allowance = (t: number) => (Math.PI / 2) * (t + 0.4 * t);

const fourCorners = (w: number, h: number, inset: number, d: number): Hole[] => [{ x: inset, y: inset, d }, { x: w - inset, y: inset, d }, { x: w - inset, y: h - inset, d }, { x: inset, y: h - inset, d }];

// Holes along a strip, evenly spread, set in from the edges.
const row = (n: number, w: number, y: number, inset: number, d: number): Hole[] => (n === 1 ? [{ x: w / 2, y, d }] : Array.from({ length: n }, (_, i) => ({ x: inset + (i * (w - 2 * inset)) / (n - 1), y, d })));

const tubeChoice = (start: number, choices = [25, 40, 50]) => pick('tube', 'Tube', start, choices);

function table(s: Sizes, job: Job): Drawing {
  const { length: L, width: W, height: H, tube: a, top } = s;
  const t = top === 1 ? job.thick('wood', 18) : top === 2 ? 3 : 0;
  const y = H - t - a;
  job.tube('Long rail', a, [0, y, 0], 0, L);
  job.tube('Long rail', a, [0, y, W - a], 0, L);
  job.tube('Short rail', a, [0, y, a], 2, W - 2 * a);
  job.tube('Short rail', a, [L - a, y, a], 2, W - 2 * a);
  for (let i = 1; i <= s.rails; i += 1) job.tube('Cross rail', a, [(i * (L - a)) / (s.rails + 1), y, a], 2, W - 2 * a);
  for (const x of [0, L - a]) for (const z of [0, W - a]) job.tube('Leg', a, [x, 0, z], 1, y);
  if (H >= 550) {
    for (const x of [0, L - a]) job.tube('Low rail', a, [x, 120, a], 2, W - 2 * a);
    job.tube('Stretcher', a, [a, 120, W / 2 - a / 2], 0, L - 2 * a);
  }
  // A top longer than a full sheet is made in two.
  const tops = t ? Math.ceil(L / 2440) : 0;
  for (let i = 0; i < tops; i += 1) job.board('Top', top === 1 ? 'wood' : 'steel', t, [(i * L) / tops, H - t, 0], [0, 0, W], [L / tops, 0, 0], [], tops === 1 && s.corner ? { corner: s.corner } : {});
  if (L > 2400) job.checks.push('Over 2.4m long, so add a middle pair of legs for heavy use.');
  return job.done();
}

function rack(s: Sizes, job: Job): Drawing {
  const { width: L, depth: W, height: H, shelves: n, tube: a, deck } = s;
  const t = deck === 1 ? job.thick('wood', 18) : 2;
  for (const x of [0, L - a]) for (const z of [0, W - a]) job.tube('Post', a, [x, 0, z], 1, H);
  const lowest = 100;
  for (let i = 0; i < n; i += 1) {
    const y = n === 1 ? H - a - t : lowest + (i * (H - a - t - lowest)) / (n - 1);
    for (const z of [0, W - a]) job.tube('Shelf rail', a, [a, y, z], 0, L - 2 * a);
    for (const x of [0, L - a]) job.tube('End rail', a, [x, y, a], 2, W - 2 * a);
    for (let k = 1; k <= s.rails; k += 1) job.tube('Cross rail', a, [(k * (L - a)) / (s.rails + 1), y, a], 2, W - 2 * a);
    job.board('Shelf', deck === 1 ? 'wood' : 'steel', t, [a, y + a, 0], [0, 0, W], [L - 2 * a, 0, 0]);
  }
  if (H > 4 * W) job.checks.push('Tall and narrow. Fix it to the wall.');
  return job.done();
}

function guard(s: Sizes, job: Job): Drawing {
  const { width: W, height: H, gap, tube: a } = s;
  const bar = 20;
  const inset = (a - bar) / 2;
  job.ring(['Frame', 'Side with fixing holes'], a, [0, 0, 0], W, H, s.joint === 1, 3);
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

function railing(s: Sizes, job: Job): Drawing {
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

function gate(s: Sizes, job: Job): Drawing {
  const { width: W, height: H, leaves, gap, tube: a } = s;
  const bar = 25;
  const inset = (a - bar) / 2;
  const play = 10;
  const leaf = (W - play * (leaves + 1)) / leaves;
  const middle = H / 2 - a / 2;
  let clear = 0;
  for (let i = 0; i < leaves; i += 1) {
    const x0 = play + i * (leaf + play);
    job.ring(['Frame', 'Frame side'], a, [x0, 0, 0], leaf, H, s.joint === 1);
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

function bracket(s: Sizes, job: Job, placed?: Hole[]): Drawing {
  const { wall: A, arm: B, width: W, thickness: t, holes: n, hole: d } = s;
  const each = Math.floor(n / 2);
  const inset = Math.max(d * 1.5, 12);
  const line = (long: number, holes: number) => row(holes, W, long - Math.max(d * 1.5, 15), inset, d);
  // Two holes on a narrow leg sit one above the other instead of side by side.
  const place = (long: number, holes: number): Hole[] => (holes > 1 && W < 2 * inset + d * 3 ? Array.from({ length: holes }, (_, i) => ({ x: W / 2, y: long - Math.max(d * 1.5, 15) - i * Math.min(long / 2, (long - t - 3 * d) / Math.max(1, holes - 1)), d })) : line(long, holes));
  const onWall = place(A, n - each);
  const onArm = place(B, each);
  const straightA = A - 2 * t;
  const straightB = B - 2 * t;
  const flat = straightA + allowance(t) + straightB;
  const bend = straightA + allowance(t) / 2;
  const cut: Flat = {
    width: W, height: flat, outline: outlineOf(W, flat, {}), bends: [[0, bend, W, bend]],
    holes: placed ?? [...onWall.map((hole) => ({ ...hole, y: A - hole.y })), ...onArm.map((hole) => ({ ...hole, y: flat - (B - hole.y) }))].sort((one, two) => one.y - two.y || one.x - two.x),
  };
  const key = job.flat('Bracket', 'steel', t, cut);
  job.face('Bracket', cut, [0, 0], [W, straightA], [0, A, B - t], [W, 0, 0], [0, -straightA, 0], [0, 0, t], key);
  job.face('Bracket', cut, [0, flat - straightB], [W, flat], [0, 0, straightB], [W, 0, 0], [0, 0, -straightB], [0, t, 0], key);
  job.bend('Bracket', t, [0, 2 * t, B - 2 * t], [0, 0, 1], [0, -1, 0], [W, 0, 0], key);
  if (B > 300) job.checks.push('An arm over 300mm bends under weight. Tell us the load and we check it.');
  return job.done();
}

function basePlate(s: Sizes, job: Job, placed?: Hole[]): Drawing {
  const { length: L, width: W, thickness, holes: n, hole: d, shape, corner } = s;
  job.loosePlate = true;
  const t = job.thick('steel', thickness);
  const inset = Math.min(Math.max(d * 2, 20), Math.min(L, W) / 3);
  const ring = L / 2 - Math.max(d * 1.5, 15);
  const even = n === 0 ? [] : n === 1 ? [{ x: W / 2, y: L / 2, d }]
    : shape === 1 ? Array.from({ length: n }, (_, i) => ({ x: W / 2 + ring * Math.cos((2 * Math.PI * (i + 0.5)) / n), y: L / 2 + ring * Math.sin((2 * Math.PI * (i + 0.5)) / n), d }))
      : n === 2 ? [{ x: W / 2, y: inset, d }, { x: W / 2, y: L - inset, d }] : [...row(n / 2, W, inset, inset, d), ...row(n / 2, W, L - inset, inset, d)];
  job.board('Plate', 'steel', t, [0, 0, 0], [0, 0, W], [L, 0, 0], placed ?? even, shape === 1 ? { disc: true } : corner ? { corner } : {});
  return job.done();
}

function tray(s: Sizes, job: Job, placed: Hole[] = []): Drawing {
  const { length: L, width: W, height: H, thickness: t } = s;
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
  const cut: Flat = {
    width, height, holes: placed,
    outline: [[x1, 0], [x2, 0], [x2, y1], [width, y1], [width, y2], [x2, y2], [x2, height], [x1, height], [x1, y2], [0, y2], [0, y1], [x1, y1]],
    bends: [[x1 - half, y1, x1 - half, y2], [x2 + half, y1, x2 + half, y2], [x1, y1 - half, x2, y1 - half], [x1, y2 + half, x2, y2 + half]],
  };
  const key = job.flat('Box', 'steel', t, cut);
  const c = 2 * t;
  const long: Vec = [L - 2 * c, 0, 0];
  const wide: Vec = [0, 0, W - 2 * c];
  job.face('Box', cut, [x1, y1], [x2, y2], [c, 0, c], long, wide, [0, t, 0], key);
  job.face('Box', cut, [x1, 0], [x2, wall], [c, H, 0], long, [0, -wall, 0], [0, 0, t], key);
  job.face('Box', cut, [x1, height - wall], [x2, height], [c, c, W - t], long, [0, wall, 0], [0, 0, t], key);
  job.face('Box', cut, [0, y1], [wall, y2], [0, H, c], [0, -wall, 0], wide, [t, 0, 0], key);
  job.face('Box', cut, [width - wall, y1], [width, y2], [L - t, c, c], [0, wall, 0], wide, [t, 0, 0], key);
  for (const near of [true, false]) {
    job.bend('Box', t, [c, c, near ? c : W - c], [0, 0, near ? -1 : 1], [0, -1, 0], long, key);
    job.bend('Box', t, [near ? c : L - c, c, c], [near ? -1 : 1, 0, 0], [0, -1, 0], wide, key);
  }
  job.checks.push('Open at the top. The four corners are left for welding.');
  return job.done();
}

// A strip of sheet folded up along both sides.
function channel(s: Sizes, job: Job, placed: Hole[] = []): Drawing {
  const { length: L, width: W, sides: H, thickness: t } = s;
  const side = H - 2 * t;
  const curve = allowance(t);
  const flat = W - 4 * t + 2 * (side + curve);
  const bends = [side + curve / 2, flat - side - curve / 2].map((y): [number, number, number, number] => [0, y, L, y]);
  const cut: Flat = { width: L, height: flat, outline: outlineOf(L, flat, {}), holes: placed, bends };
  const key = job.flat('Channel', 'steel', t, cut);
  const c = 2 * t;
  job.face('Channel', cut, [0, side + curve], [L, flat - side - curve], [0, 0, c], [L, 0, 0], [0, 0, W - 2 * c], [0, t, 0], key);
  job.face('Channel', cut, [0, 0], [L, side], [0, H, 0], [L, 0, 0], [0, -side, 0], [0, 0, t], key);
  job.face('Channel', cut, [0, flat - side], [L, flat], [0, c, W - t], [L, 0, 0], [0, side, 0], [0, 0, t], key);
  for (const near of [true, false]) {
    job.bend('Channel', t, [0, c, near ? c : W - c], [0, 0, near ? -1 : 1], [0, -1, 0], [L, 0, 0], key);
  }
  return job.done();
}

// A welded rectangle, with bars across and down if asked.
function frame(s: Sizes, job: Job): Drawing {
  const { width: W, height: H, across, down, tube: a } = s;
  job.ring(['Top and bottom', 'Side'], a, [0, 0, 0], W, H, s.joint === 1);
  const gap = (W - a * (down + 2)) / (down + 1);
  const xs = Array.from({ length: down + 2 }, (_, i) => i * (gap + a));
  xs.slice(1, -1).forEach((x) => job.tube('Upright', a, [x, a, 0], 1, H - 2 * a));
  for (let j = 1; j <= across; j += 1) for (let i = 0; i <= down; i += 1) job.tube('Cross rail', a, [xs[i] + a, (j * (H - a)) / (across + 1), 0], 0, gap);
  return job.done();
}

function bed(s: Sizes, job: Job): Drawing {
  const { width: W, length: L, height: H, head, tube: a } = s;
  const slat = job.thick('wood', 18);
  const y = H - slat - a;
  for (const x of [0, W - a]) job.tube('Side rail', a, [x, y, 0], 2, L);
  for (const z of [0, L - a]) job.tube('End rail', a, [a, y, z], 0, W - 2 * a);
  for (const x of [0, W - a]) for (const z of [0, L - a]) job.tube('Leg', a, [x, 0, z], 1, y);
  if (W > 1000) {
    job.tube('Middle rail', a, [W / 2 - a / 2, y, a], 2, L - 2 * a);
    job.tube('Leg', a, [W / 2 - a / 2, 0, L / 2 - a / 2], 1, y);
  }
  if (L > 1500) for (const x of [0, W - a]) job.tube('Leg', a, [x, 0, L / 2 - a / 2], 1, y);
  for (const z of [0, ...spread(90, L - 90, 90, 70).at, L - 90]) job.board('Slat', 'wood', slat, [0, y + a, z], [0, 0, 90], [W, 0, 0]);
  if (head) {
    const top = head;
    for (const x of [0, W - a]) job.tube('Headboard post', a, [x, y + a, L], 1, top - y - a);
    job.tube('Headboard rail', a, [a, top - a, L], 0, W - 2 * a);
    job.tube('Headboard rail', a, [a, y + a + 60, L], 0, W - 2 * a);
    const bars = spread(a, W - a, 20, 110);
    for (const x of bars.at) job.tube('Headboard bar', 20, [x, y + 2 * a + 60, L + (a - 20) / 2], 1, top - y - 3 * a - 60);
    job.checks.push('The headboard posts bolt or weld to the back of the end rail.');
  }
  job.checks.push(`Inside edge to edge, the mattress sits on ${W} x ${L}mm.`);
  return job.done();
}

function tankStand(s: Sizes, job: Job): Drawing {
  const { side: W, height: H, tube: a, litres } = s;
  const foot = 10;
  const deck = 50;
  const top = H - deck;
  for (const x of [0, W - a]) for (const z of [0, W - a]) {
    job.tube('Leg', a, [x, foot, z], 1, top - foot);
    job.board('Foot plate', 'steel', foot, [x + a / 2 - 100, 0, z + a / 2 - 100], [0, 0, 200], [200, 0, 0], fourCorners(200, 200, 30, 18));
  }
  const bays = Math.max(1, Math.round((H - 300) / 1500));
  const rings = Array.from({ length: bays + 1 }, (_, i) => (i === bays ? top - a : 300 + (i * (top - a - 300)) / bays));
  for (const y of rings) {
    for (const z of [0, W - a]) job.tube('Ring rail', a, [a, y, z], 0, W - 2 * a);
    for (const x of [0, W - a]) job.tube('Ring rail', a, [x, y, a], 2, W - 2 * a);
  }
  const brace = 40;
  for (let i = 0; i < bays; i += 1) {
    const low = rings[i] + a + brace;
    const high = rings[i + 1] - brace;
    const near = a + brace / 2;
    const far = W - a - brace / 2;
    const [p, q] = i % 2 ? [far, near] : [near, far];
    for (const z of [a / 2, W - a / 2]) job.slant('Brace', brace, [p, low, z], [q, high, z], [0, 0, 1]);
    for (const x of [a / 2, W - a / 2]) job.slant('Brace', brace, [x, low, q], [x, high, p], [1, 0, 0]);
  }
  const bars = spread(0, W, deck, 200);
  for (const x of [0, ...bars.at, W - deck]) job.tube('Deck bar', deck, [x, top, 0], 2, W);
  job.engineer = `A full ${litres} litre tank weighs about ${(litres * 1.03) / 1000} tonnes. An engineer must check the stand and its foundation before it is made.`;
  return job.done();
}

const solarPanel = { width: 1134, length: 2279, deep: 35 };
function solar(s: Sizes, job: Job): Drawing {
  const { panels, front, tilt, tube: a } = s;
  const gap = 20;
  const wide = panels * solarPanel.width + (panels - 1) * gap;
  const angle = (tilt * Math.PI) / 180;
  const up: Vec = [0, Math.sin(angle), Math.cos(angle)];
  const out: Vec = [0, Math.cos(angle), -Math.sin(angle)];
  const at = (x: number, along: number, off: number): Vec => plus([x, front, 0], plus(scaled(up, along), scaled(out, off)));
  const bays = Math.max(1, Math.ceil((wide - a) / 1800));
  const reach = solarPanel.length * 0.76; // the posts stand in from the panel edges
  for (let i = 0; i <= bays; i += 1) {
    const x = a / 2 + (i * (wide - a)) / bays;
    job.slant('Rafter', a, at(x, -100, 0), at(x, reach + 100, 0), [1, 0, 0]);
    for (const along of [a / 2, reach - a / 2]) {
      const [, y, z] = at(x, along, 0);
      job.tube(along < reach / 2 ? 'Front post' : 'Back post', a, [x - a / 2, 8, z - a / 2], 1, y - a / 2 / Math.cos(angle) - (a / 2) * Math.tan(angle) - 8);
      job.board('Foot plate', 'steel', 8, [x - 75, 0, z - 75], [0, 0, 150], [150, 0, 0], fourCorners(150, 150, 25, 12));
    }
  }
  const rails = Math.ceil(wide / 6000); // a bar is 6m long
  for (const along of [reach * 0.12, reach * 0.88]) for (let i = 0; i < rails; i += 1) job.slant('Panel rail', a, at((i * wide) / rails, along, a), at(((i + 1) * wide) / rails, along, a), up);
  if (rails > 1) job.checks.push('The panel rails are joined in the middle.');
  for (let i = 0; i < panels; i += 1) job.solids.push({ label: 'Solar panel, not included', material: 'panel', at: at(i * (solarPanel.width + gap), (reach - solarPanel.length) / 2, a * 1.5), u: [solarPanel.width, 0, 0], v: scaled(up, solarPanel.length), w: scaled(out, solarPanel.deep) });
  job.checks.push(`Drawn for panels ${solarPanel.width} x ${solarPanel.length}mm. Check yours.`);
  job.engineer = 'Wind lifts solar panels. An engineer must check the frame and what holds it down before it is made.';
  return job.done();
}

function cabinet(s: Sizes, job: Job): Drawing {
  const { width: W, height: H, depth: D, shelves: n, doors, thickness } = s;
  const t = job.thick('wood', thickness);
  const back = t === thickness ? 6 : Math.min(t, 6);
  const inner = W - 2 * t;
  job.board('Side', 'wood', t, [t, 0, 0], [0, 0, D - back], [0, H, 0]);
  job.board('Side', 'wood', t, [W, 0, 0], [0, 0, D - back], [0, H, 0]);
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
  const most = t >= 25 ? 1100 : t >= 18 ? 800 : 600;
  if (inner > most) job.checks.push(`Shelves over ${most}mm sag in ${t}mm board. Add a middle upright or use thicker board.`);
  if (H > 1200) job.checks.push('Fix it to the wall so it cannot tip.');
  if (door > 600) job.checks.push('Doors over 600mm wide pull on their hinges.');
  return job.done();
}

const flatThickness = (start: number, choices = thicknesses) => pick('thickness', 'Thickness', start, choices);

// What a drawing made by hand can be made of: anything flat if it is all plates, metal that bends if it is all bent, else what bars come in.
export function madeLike(model: string, edits?: Edits): string {
  if (model !== 'own') return model;
  const items = (edits?.items ?? []).filter((item) => !(item.type === 'shape' && item.cut) && !(item.type === 'form' && bought.includes(item.form)));
  return !items.length ? model : items.every((item) => item.type === 'shape') ? 'plate' : items.every((item) => item.type === 'form') ? 'bracket' : model;
}
// A blank sheet. Everything on it is drawn by hand.
function ownDrawing(s: Sizes, job: Job): Drawing {
  job.deep = s.deep;
  job.loosePlate = madeLike('own', job.edits) === 'plate';
  return job.done();
}

export const models: Model[] = [
  { id: 'bracket', name: 'Bracket', many: 'brackets', words: /\b(brackets?|l[- ]?shape[ds]?|angle bracket)\b/, order: ['wall', 'arm', 'width'], pull: ['width', 'wall', 'arm'], build: bracket,
    params: [mm('wall', 'Up the wall', 150, 40, 600, 'height'), mm('arm', 'Arm', 200, 40, 600, 'length'), mm('width', 'Width', 50, 30, 600, 'width'), flatThickness(5, [2, 3, 4, 5, 6]), count('holes', 'Holes', 4, 0, 12), pick('hole', 'Hole size', 10, [6, 8, 10, 12, 14, 16, 18])] },
  { id: 'guard', name: 'Window guard', many: 'window guards', words: /\b(burglar[a-z]*([- ]?proof[a-z]*)?|window (guards?|bars?|grills?|protectors?|grilles?)|security bars?|(?:iron |rod |steel )*protectors?|guards?(?! ?rails?))\b/, order: ['width', 'height'], pull: ['width', 'height', null], build: guard,
    params: [mm('width', 'Width', 1200, 300, 3000, 'width', 10), mm('height', 'Height', 1200, 300, 2400, 'height', 10), mm('gap', 'Largest gap', 110, 60, 150), tubeChoice(25), pick('joint', 'Corners', 0, [0, 1], ['Square', 'Mitred'])] },
  { id: 'railing', name: 'Railing', many: 'railings', words: /\b(railings?|handrails?|hand rails?|balustrades?|balcony|banisters?|guard ?rails?|fenc(?:e|es|ing))\b/, order: ['length', 'height'], pull: ['length', 'height', null], build: railing,
    params: [mm('length', 'Length', 3000, 500, 6000, 'length', 10), mm('height', 'Height', 1100, 900, 1300, 'height', 10), mm('gap', 'Largest gap', 100, 60, 100)] },
  { id: 'gate', name: 'Gate', many: 'gates', words: /\b(gates?)\b/, order: ['width', 'height'], pull: ['width', 'height', null], build: gate,
    params: [mm('width', 'Opening width', 3000, 700, 6000, 'width', 10), mm('height', 'Height', 2000, 900, 2700, 'height', 10), pick('leaves', 'Leaves', 2, [1, 2], ['One', 'Two']), mm('gap', 'Largest gap', 120, 60, 200), tubeChoice(50, [40, 50, 60]), pick('joint', 'Corners', 0, [0, 1], ['Square', 'Mitred'])] },
  { id: 'rack', name: 'Rack', many: 'racks', words: /\b(racks?|racking|shelving|storage shel(f|ves)|(steel|metal|store|shop|warehouse) shel(f|ves|ving))\b/, order: ['width', 'depth', 'height'], pull: ['width', 'height', 'depth'], build: rack,
    params: [mm('width', 'Width', 1200, 400, 2400, 'width', 10), mm('depth', 'Depth', 450, 250, 1000, 'depth', 10), mm('height', 'Height', 1800, 400, 3000, 'height', 10), count('shelves', 'Shelves', 4, 1, 8), pick('deck', 'Shelf', 1, [1, 2], ['Board', 'Steel']), tubeChoice(40, [25, 40, 50, 60]), count('rails', 'Cross rails', 0, 0, 6)] },
  { id: 'cabinet', name: 'Cabinet', many: 'cabinets', words: /\b(cabinets?|cupboards?|wardrobes?|book ?(shel(f|ves)|cases?|racks?)|(wood|wooden|plywood|timber) shel(f|ves)|shoe racks?|tv (stands?|units?|consoles?)|shel(f|ves))\b/, order: ['width', 'height', 'depth'], pull: ['width', 'height', 'depth'], build: cabinet,
    params: [mm('width', 'Width', 900, 250, 2400, 'width', 10), mm('height', 'Height', 1800, 300, 2400, 'height', 10), mm('depth', 'Depth', 350, 150, 700, 'depth', 10), count('shelves', 'Shelves', 4, 0, 10), pick('doors', 'Doors', 0, [0, 1, 2, 3, 4], ['None', '1', '2', '3', '4']), pick('thickness', 'Board', 18, [12, 18, 25])] },
  { id: 'table', name: 'Table', many: 'tables', words: /\b(tables?|desks?|work ?bench(es)?|bench(es)?|stools?|counters?)\b/, order: ['length', 'width', 'height'], pull: ['length', 'height', 'width'], build: table,
    params: [mm('length', 'Length', 1200, 250, 3000, 'length', 10), mm('width', 'Width', 600, 250, 1200, 'width', 10), mm('height', 'Height', 750, 250, 1200, 'height', 10), tubeChoice(40, [25, 40, 50, 60]), pick('top', 'Top', 1, [1, 2, 0], ['Board', 'Steel', 'Frame only']), count('rails', 'Cross rails', 0, 0, 6), mm('corner', 'Rounded corners', 0, 0, 300)] },
  { id: 'box', name: 'Box', many: 'boxes', words: /\b(box(es)?|trays?|enclosures?|housings?|bins?|troughs?|planters?)\b/, order: ['length', 'width', 'height'], pull: ['length', 'height', 'width'], build: tray,
    params: [mm('length', 'Length', 400, 60, 2000, 'length'), mm('width', 'Width', 300, 60, 1000, 'width'), mm('height', 'Height', 100, 20, 400, 'height'), flatThickness(1.5, [1, 1.2, 1.5, 2, 3])] },
  { id: 'channel', name: 'Channel', many: 'channels', words: /\b(u[- ]?channels?|channels?|u[- ]?shape[ds]?|gutters?|c[- ]?channels?)\b/, order: ['length', 'width', 'sides'], pull: ['length', 'sides', 'width'], build: channel,
    params: [mm('length', 'Length', 1000, 60, 2440, 'length', 10), mm('width', 'Width', 100, 30, 800, 'width'), mm('sides', 'Sides', 50, 20, 200, 'height'), flatThickness(2, [1, 1.2, 1.5, 2, 3, 4])] },
  { id: 'bed', name: 'Bed', many: 'beds', words: /\b(beds?(?! ?side)|bed ?frames?)\b/, order: ['width', 'length', 'height'], pull: ['width', null, 'length'], build: bed,
    params: [mm('width', 'Width', 1370, 750, 2150, 'width', 10), mm('length', 'Length', 1900, 1200, 2150, 'length', 10), mm('height', 'Height', 350, 200, 600, 'height', 10), pick('head', 'Headboard', 1000, [0, 800, 1000, 1200], ['None', '800 mm', '1000 mm', '1200 mm']), tubeChoice(50, [40, 50, 60])] },
  { id: 'tank', name: 'Tank stand', many: 'tank stands', words: /\b((water |gee ?pee )?tank (stands?|towers?|supports?|frames?)|stands? for (a |my |the )?.{0,16}tanks?|overhead tanks?)\b/, order: ['height'], pull: ['side', 'height', null], build: tankStand,
    params: [pick('litres', 'Tank', 1000, [500, 1000, 2000, 3000], ['500 litres', '1000 litres', '2000 litres', '3000 litres']), mm('height', 'Height', 3000, 800, 6000, 'height', 50), mm('side', 'Top, each side', 1300, 700, 2400, 'width', 10), tubeChoice(75, [60, 75, 100])] },
  { id: 'solar', name: 'Solar frame', many: 'solar frames', words: /\b(solar( panels?)?( (frames?|stands?|racks?|mounts?|mounting|structures?|supports?))?)\b/, order: ['front'], pull: [null, 'front', null], build: solar,
    params: [count('panels', 'Panels', 4, 1, 8), mm('front', 'Front height', 400, 200, 2500, 'height', 10), pick('tilt', 'Tilt', 10, [5, 10, 15, 20], ['5 degrees', '10 degrees', '15 degrees', '20 degrees']), tubeChoice(50, [40, 50, 60])] },
  { id: 'own', name: 'Your design', many: 'of your design', words: /(?!)/, order: [], pull: [null, null, 'deep'], build: ownDrawing,
    params: [mm('deep', 'Front to back', 0, 0, 3000, 'depth', 10), pick('tube', 'Tube', 40, [20, 25, 40, 50, 60, 75])] },
  { id: 'frame', name: 'Frame', many: 'frames', words: /\b(frames?|grids?)\b/, order: ['width', 'height'], pull: ['width', 'height', null], build: frame,
    params: [mm('width', 'Width', 1200, 200, 6000, 'width', 10), mm('height', 'Height', 900, 200, 3000, 'height', 10), count('across', 'Bars across', 0, 0, 12), count('down', 'Bars down', 0, 0, 20), tubeChoice(25, [20, 25, 40, 50, 60]), pick('joint', 'Corners', 0, [0, 1], ['Square', 'Mitred'])] },
  { id: 'plate', name: 'Plate', many: 'plates', words: /\b(base ?plates?|discs?|disks?|circle plates?|round plates?|foot ?plates?|end ?plates?|flanges?|gussets?|plates?|sheets?)\b/, order: ['length', 'width'], pull: ['length', null, 'width'], build: basePlate,
    params: [mm('length', 'Length', 200, 40, 2440, 'length'), mm('width', 'Width', 200, 40, 1220, 'width'), flatThickness(10), pick('shape', 'Shape', 0, [0, 1], ['Rectangle', 'Round']), mm('corner', 'Rounded corners', 0, 0, 600), pick('holes', 'Holes', 4, [0, 1, 2, 4, 6, 8], ['None', '1', '2', '4', '6', '8']), pick('hole', 'Hole size', 14, [6, 8, 10, 12, 14, 16, 18, 20, 22, 26])] },
];

export const findModel = (id: string) => models.find((model) => model.id === id);
export const startSizes = (model: Model): Sizes => Object.fromEntries(model.params.map((param) => [param.key, param.start]));

// Keeps a value inside what can be made: the nearest choice, or within the limits.
function fit(param: Param, value: number) {
  if (param.choices) return param.choices.reduce((best, choice) => (Math.abs(choice - value) < Math.abs(best - value) ? choice : best));
  const held = Math.min(param.max, Math.max(param.min, value));
  return Math.round(held);
}

// A hole can never be smaller than the plate is thick (the cutter cannot make it) and must fit the part.
export function settle(model: Model, sizes: Sizes): Sizes {
  const next = Object.fromEntries(model.params.map((param) => [param.key, fit(param, Number.isFinite(sizes[param.key]) ? sizes[param.key] : param.start)]));
  if ('hole' in next && next.hole < next.thickness) next.hole = model.params.find((param) => param.key === 'hole')!.choices!.find((d) => d >= next.thickness) ?? next.hole;
  if (model.id === 'table' || model.id === 'rack') for (const key of ['width', 'length', 'depth']) if (key in next) next[key] = Math.max(next[key], next.tube * 2 + 100);
  if (model.id === 'plate' && next.shape === 1) next.width = next.length = Math.min(next.length, 1220);
  if ('corner' in next) next.corner = Math.min(next.corner, Math.floor(Math.min(next.length, next.width) / 2));
  if (model.id === 'own' && next.deep < next.tube * 2 + 20) next.deep = 0; // too shallow to have a front and a back
  if (model.id === 'channel') next.sides = Math.max(6 * next.thickness, Math.min(next.sides, Math.floor((1215 - next.width) / 2)));
  if (model.id === 'channel') next.width = Math.max(next.width, 8 * next.thickness);
  if (model.id === 'frame') {
    next.down = Math.min(next.down, Math.floor((next.width - 2 * next.tube) / (next.tube + 40)));
    next.across = Math.min(next.across, Math.floor((next.height - 2 * next.tube) / (next.tube + 40)));
  }
  if (model.id === 'bed' && next.head) next.head = Math.max(next.head, next.height + 300 <= 800 ? 800 : 1000);
  if (model.id === 'table') next.rails = Math.max(next.rails, next.length > 1500 ? 1 : 0);
  if ('rails' in next) next.rails = Math.min(next.rails, Math.floor((next.length ?? next.width) / (next.tube * 3)));
  if (model.id === 'box') next.height = Math.min(next.height, Math.floor((1210 - next.width) / 2), Math.floor((2430 - next.length) / 2));
  if (next.doors) next.doors = Math.max(next.doors, Math.ceil(next.width / 900)); // wider doors tear off their hinges
  // Take holes away until the ones left have steel around them and stay clear of any bend.
  const holes = model.params.find((param) => param.key === 'holes');
  while (holes && next.holes > 0 && model.build(next, new Job(1)).pieces.some(({ flat, thickness }) => flat && crowded(flat, thickness!))) next.holes = holes.choices ? holes.choices[holes.choices.indexOf(next.holes) - 1] : next.holes - 1;
  return next;
}

// Whether any hole is too near an edge, a bend or another hole to cut well.
export const crowded = (flat: Flat, thickness: number) => flat.holes.some((hole, index) => {
  const off = ([ax, ay]: [number, number], [bx, by]: [number, number]) => { const n = (bx - ax) ** 2 + (by - ay) ** 2 || 1; const t = Math.max(0, Math.min(1, ((hole.x - ax) * (bx - ax) + (hole.y - ay) * (by - ay)) / n)); return Math.hypot(hole.x - ax - t * (bx - ax), hole.y - ay - t * (by - ay)); };
  const inside = flat.outline.reduce((hit, [ax, ay], i) => { const [bx, by] = flat.outline[(i + 1) % flat.outline.length]; return ay > hole.y !== by > hole.y && hole.x < ((bx - ax) * (hole.y - ay)) / (by - ay) + ax ? !hit : hit; }, false);
  return !inside || flat.outline.some((point, i) => off(point, flat.outline[(i + 1) % flat.outline.length]) < hole.d * 0.9)
    || flat.bends.some(([x1, y1, x2, y2]) => off([x1, y1], [x2, y2]) < hole.d / 2 + 2 * thickness)
    || flat.holes.slice(index + 1).some((other) => Math.hypot(hole.x - other.x, hole.y - other.y) < (hole.d + other.d) * 0.75);
});

export function draw(model: Model, sizes: Sizes, units: number, holes?: Hole[], edits?: Edits): Drawing {
  const build = (plan?: Plan) => model.build(settle(model, sizes), new Job(Math.max(1, Math.round(units)), edits, plan), holes);
  const bare = build();
  // Joints are worked out from the pieces as drawn, then the pieces are made again with the joints cut in them.
  const joints = edits?.more?.joints;
  return joints && Object.keys(joints).length ? { ...build(planJoints(bare, joints)), bare: bare.solids, loose: bare.loose, joints } : bare;
}
