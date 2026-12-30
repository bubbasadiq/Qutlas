// Can it be made as drawn? Every rule here is a workshop's, and wherever there is one clear way to put a thing right, it comes with it.
// The designer sees a plain sentence and one button. What the cutter, bender or welder needs is worked out underneath.
import { bitsOf, troubles } from './block.ts';
import { bodyOf, hems, isFold } from './body.ts';
import { asItem, itemOf, partRects, remove, setItem, setMove, shift } from './edit.ts';
import { setForm, setRibs, split } from './craft.ts';
import { cellsIn, finest, fullness, insideShare, mostCells, printable, type Core } from './core.ts';
import { cutsFor, flexible, meets, reachable, sheetFor, sheetsFor, withCuts } from './flex.ts';
import { bestWay, freeShape, mostLayers, placesOf, type Rib } from './free.ts';
import { through, type Pull } from './pull.ts';
import { knife } from './frames.ts';
import { coreOf, worldAt, type Drawing, type Edits, type FormItem, type Item, type Part, type ShapeItem } from './job.ts';
import { ways } from './solid.ts';
import { newKeyIn, put } from './more.ts';
import { profileOf } from './section.ts';
import { areaOf, inLoop, type Loop } from './shapes.ts';
import { rulesOf } from './shop.ts';
import { isMetal, nameOfStuff, stuff, type Stuff } from './stuff.ts';
import { leastWall, wallsOf } from './tray.ts';
import { cross, dot, minus, plus, scaled, size, type Vec } from './vec.ts';

export type Snag = { key: string; words: string; ids: string[]; fix?: { words: string; go: (edits: Edits) => Edits } };
type P = [number, number];
const mm = (n: number) => String(Math.round(n * 10) / 10);
const up = (n: number, step = 0.5) => Math.ceil(n / step - 1e-9) * step;
const label = (drawing: Drawing, id: string) => drawing.parts.find((part) => part.id === id)?.label ?? 'A piece';

// The nearest place on some outlines, and how far away it is.
function nearest(loops: Loop[], [x, y]: P): { d: number; p: P } {
  let best = { d: Infinity, p: [0, 0] as P };
  for (const loop of loops) for (let i = 0; i < loop.length; i += 1) {
    const [a, b] = [loop[i], loop[(i + 1) % loop.length]];
    const [ux, uy] = [b[0] - a[0], b[1] - a[1]];
    const k = Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1)));
    const p: P = [a[0] + ux * k, a[1] + uy * k];
    const d = Math.hypot(p[0] - x, p[1] - y);
    if (d < best.d) best = { d, p };
  }
  return best;
}

// The nearest place with that much room round it: straight away from the edge first, then in widening rings.
function roomy(loops: Loop[], from: P, edge: P, need: number): P | null {
  const good = (p: P) => inLoop(p, loops[0]) && !loops.slice(1).some((loop) => inLoop(p, loop)) && nearest(loops, p).d >= need - 0.08;
  const far = Math.hypot(from[0] - edge[0], from[1] - edge[1]) || 1;
  const out: P = [edge[0] + ((from[0] - edge[0]) * need) / far, edge[1] + ((from[1] - edge[1]) * need) / far];
  if (good(out)) return out;
  for (let r = 0.5; r < need * 4; r += Math.max(0.5, need / 40)) for (let i = 0; i < 48; i += 1) { const a = (i * Math.PI) / 24; const p: P = [from[0] + r * Math.cos(a), from[1] + r * Math.sin(a)]; if (good(p)) return p; }
  return null;
}
const roundOf = (loop: Loop): { x: number; y: number; d: number } | null => { if (loop.length < 20) return null; const x = loop.reduce((sum, p) => sum + p[0], 0) / loop.length; const y = loop.reduce((sum, p) => sum + p[1], 0) / loop.length; const all = loop.map((p) => Math.hypot(p[0] - x, p[1] - y)); const [lo, hi] = [Math.min(...all), Math.max(...all)]; return hi - lo < 0.05 + hi * 0.004 ? { x, y, d: hi * 2 } : null; };

// The thinnest strip in a flat shape: from many places round the edge, how far it is straight across to the other side.
// A sharp point is thin at its tip by nature, so only a run of it counts.
export function thinnest(loops: Loop[], under: number): number | null {
  const sides = loops.flatMap((loop, n) => { const way = (areaOf(loop) > 0 ? 1 : -1) * (n ? -1 : 1); let so = 0; const round = loop.reduce((sum, a, i) => { const b = loop[(i + 1) % loop.length]; return sum + Math.hypot(b[0] - a[0], b[1] - a[1]); }, 0); return loop.map((a, i) => { const b = loop[(i + 1) % loop.length]; const long = Math.hypot(b[0] - a[0], b[1] - a[1]); so += long; return { a, b, long, n, round, from: so - long, in: long ? [(-(b[1] - a[1]) / long) * way, ((b[0] - a[0]) / long) * way] as P : [0, 0] as P }; }); }).filter((side) => side.long > 1e-6);
  if (sides.length > 1500) return null; // letters and traced pictures by the hundred are looked at by eye
  const step = Math.max(1, under / 2, sides.reduce((sum, side) => sum + side.long, 0) / 1200);
  let [run, thin] = [0, Infinity];
  for (const side of sides) {
    const n = Math.max(1, Math.round(side.long / step));
    for (let k = 0; k < n; k += 1) {
      const at = (k + 0.5) / n;
      const p: P = [side.a[0] + (side.b[0] - side.a[0]) * at, side.a[1] + (side.b[1] - side.a[1]) * at];
      let near = under;
      for (const other of sides) {
        if (other === side || side.in[0] * other.in[0] + side.in[1] * other.in[1] > -0.9) continue; // only what faces it. The point of a star does not
        const [ex, ey] = [other.b[0] - other.a[0], other.b[1] - other.a[1]];
        const by = side.in[0] * ey - side.in[1] * ex;
        if (Math.abs(by) < 1e-9) continue;
        const [dx, dy] = [other.a[0] - p[0], other.a[1] - p[1]];
        const far = (dx * ey - dy * ex) / by;
        const along = (dx * side.in[1] - dy * side.in[0]) / by;
        if (!(far > 0.05 && far < near && along >= -0.001 && along <= 1.001)) continue;
        // Close by along the edge too, it is only the tip of a point, which comes out a little blunt.
        const apart = Math.abs(side.from + side.long * at - other.from - other.long * along);
        if (side.n === other.n && Math.min(apart, side.round - apart) < under * 5) continue;
        near = far;
      }
      if (near < under - 0.05) { run += side.long / n; thin = Math.min(thin, near); }
    }
  }
  return run > under * 3 ? thin : null;
}

// Moves a cut-out by a distance in the drawing.
function nudge(edits: Edits, item: ShapeItem, by: Vec, host?: Extract<Part, { kind: 'board' }>): Edits {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  if (item.on && host) return setItem(edits, item.id, { x: r2(item.x + dot(by, scaled(host.u, 1 / size(host.u)))), y: r2(item.y + dot(by, scaled(host.v, 1 / size(host.v)))) });
  const { across, up: rise, into } = ways[item.view];
  return setItem(edits, item.id, { x: r2(item.x + by[across]), y: r2(item.y + by[rise]), z: r2(item.z + by[into]) });
}

export function snagsOf(drawing: Drawing, edits: Edits = {}): Snag[] {
  const out: Snag[] = [];
  const std = edits.more?.std ?? {}; // bought in, so how it is made is not ours to check
  const add = (key: string, words: string, ids: string[], fix?: Snag['fix']) => { if (ids.length && ids.every((id) => std[id])) return; const same = out.find((one) => one.words === words && Boolean(one.fix) === Boolean(fix)); if (same) { if (!same.ids.includes(ids[0])) same.ids.push(...ids); if (fix && same.fix) { const before = same.fix.go; same.fix = { words: fix.words, go: (now) => fix.go(before(now)) }; } } else out.push({ key, words, ids: [...ids], ...(fix ? { fix } : {}) }); };
  const cuts = (edits.items ?? []).filter((item): item is ShapeItem => item.type === 'shape' && Boolean(item.cut));
  const pieceOf = new Map(drawing.solids.flatMap((solid) => (solid.part && solid.piece ? [[solid.part, solid] as const] : [])));

  for (const part of drawing.parts) {
    if (/\/(back|side|shelf)$/.test(part.id)) continue; // the same as the one it copies
    const solid = pieceOf.get(part.id);
    const piece = solid && drawing.pieces.find((one) => one.key === solid.piece);
    if (!piece || piece.material === 'panel') continue;
    const m = piece.material as Stuff;
    const rules = rulesOf(m);
    const name = part.label;
    const item = itemOf(edits, part.id);
    const own = item ?? asItem(part);

    if (part.kind === 'board' && piece.flat && piece.thickness) {
      const t = piece.thickness;
      const { flat } = piece;
      const all: Loop[] = flat.loops ?? [flat.outline];
      // A hole hard against an edge is kept as a line to cut, and is still a hole.
      const rounds = all.map((loop, i) => (i ? roundOf(loop) : null));
      const loops = all.filter((_, i) => !rounds[i]);
      const [U, V] = [scaled(part.u, 1 / size(part.u)), scaled(part.v, 1 / size(part.v))];
      const world = ([x, y]: P): Vec => plus(plus(part.at, scaled(U, x)), scaled(V, y));
      const flatTo = (d: P): Vec => plus(scaled(U, d[0]), scaled(V, d[1]));
      const found = (x: number, y: number, d: number) => cuts.find((cut) => { if (Math.abs(cut.w - d) > 0.05) return false; if (cut.on) return cut.on === part.id && Math.hypot(cut.x - x - (part.off?.[0] ?? 0), cut.y - y - (part.off?.[1] ?? 0)) < 0.6; const { across, up: rise } = ways[cut.view]; const at = world([x, y]); return Math.hypot(at[across] - cut.x, at[rise] - cut.y) < 0.6; });
      const drilled = [...flat.holes.filter((hole) => !hole.joint), ...rounds.flatMap((one) => one ?? [])] as typeof flat.holes;
      const pattern = part.fill;

      // ---- how thick it is, and whether it comes out of a sheet
      const solidPiece = item?.type === 'shape' && t > Math.max(...stuff[m].sheet);
      if (item?.type === 'shape' && !solidPiece && !stuff[m].sheet.some((one) => Math.abs(one - t) < 0.01)) {
        const next = stuff[m].sheet.find((one) => one > t) ?? stuff[m].sheet[stuff[m].sheet.length - 1];
        add(`thick:${part.id}`, `${name}: ${nameOfStuff(m)} is not sold ${mm(t)}mm thick.`, [part.id], { words: `Make it ${mm(next)}mm`, go: (now) => setItem(now, part.id, { t: next } as Partial<Item>) });
      }
      const [long, wide] = [Math.max(flat.width, flat.height), Math.min(flat.width, flat.height)];
      const [sl, sw] = rules.sheet;
      if (!(m === 'steel' && flat.disc) && (long > sl + 0.5 || wide > sw + 0.5)) {
        const tall = flat.height > flat.width === long > sl; // the way it is too big
        const [a, b]: [P, P] = tall ? [[-20, flat.height / 2], [flat.width + 20, flat.height / 2]] : [[flat.width / 2, -20], [flat.width / 2, flat.height + 20]];
        const view = own?.view;
        const flatOn = view && Math.abs(part.u[ways[view].into]) < 0.01 && Math.abs(part.v[ways[view].into]) < 0.01;
        const on = (p: P): P => { const at = world(p); return [at[ways[view!].across], at[ways[view!].up]]; };
        add(`sheet:${part.id}`, `${name} is bigger than a sheet of ${nameOfStuff(m)}, ${sl} x ${sw}mm.`, [part.id], flatOn ? { words: 'Cut it in two', go: (now) => knife(now, drawing, view, on(a), on(b), [part.id]).edits } : undefined);
      }

      // ---- each hole
      const milled = Boolean(solidPiece) && isMetal(m); // drilled and bored, not burnt out of a plate
      const least = milled ? Math.max(2, t / 10) : rules.hole(t);
      drilled.forEach((hole, i) => {
        const cut = found(hole.x, hole.y, hole.d);
        if (pattern && !cut) return;
        const grow = (d: number) => (cut ? { words: `Make it ${mm(d)}mm`, go: (now: Edits) => setItem(now, cut.id, { w: d, h: d } as Partial<Item>) } : undefined);
        const ids = [cut?.id ?? part.id];
        if (hole.d < least - 0.01 && hole.kind !== 'tapped') { add(`small:${ids[0]}`, `A ${mm(hole.d)}mm hole is too small to cut in ${mm(t)}mm ${nameOfStuff(m)}.`, ids, grow(up(least))); return; }
        if (hole.kind === 'tapped' && !rules.thread) add(`thread:${ids[0]}`, `${stuff[m].name} does not hold a thread.`, ids, cut && { words: 'Make it a plain hole', go: (now) => setItem(now, cut.id, { hole: undefined } as Partial<Item>) });
        else if (hole.kind === 'tapped' && t < hole.d * 0.5 - 0.01) add(`thread:${ids[0]}`, `${mm(t)}mm is too thin for an M${mm(hole.d)} thread. A bolt and nut holds better.`, ids, cut && { words: 'Make it a plain hole', go: (now) => setItem(now, cut.id, { hole: undefined, w: up(hole.d * 1.1), h: up(hole.d * 1.1) } as Partial<Item>) });
        if (hole.kind === 'countersunk' && t < hole.d * 0.5) add(`sunk:${ids[0]}`, `${mm(t)}mm is too thin to sink a ${mm(hole.d)}mm screw head.`, ids, cut && { words: 'Make it a plain hole', go: (now) => setItem(now, cut.id, { hole: undefined } as Partial<Item>) });
        const { d, p } = nearest(loops, [hole.x, hole.y]);
        const gap = d - hole.d / 2;
        const need = milled ? Math.max(3, hole.d * 0.15) : rules.edge(t);
        if (gap < need - 0.05 && d > 0.01) {
          const to = roomy(loops, [hole.x, hole.y], p, need + hole.d / 2 + 0.1);
          const step: P = to ? [to[0] - hole.x, to[1] - hole.y] : [0, 0];
          add(`edge:${ids[0]}`, `A hole is ${mm(Math.max(0, gap))}mm from the edge. ${stuff[m].name} needs ${mm(need)}mm.`, ids, cut && to ? { words: 'Move it in', go: (now) => { const one = itemOf(now, cut.id); return one ? nudge(now, one as ShapeItem, flatTo(step), part) : now; } } : undefined);
        }
        drilled.slice(i + 1).forEach((other) => {
          const far = Math.hypot(other.x - hole.x, other.y - hole.y);
          const room = far - (hole.d + other.d) / 2;
          const wanted = milled ? 3 : rules.web(t);
          if (room >= wanted - 0.05 || far < 0.01) return;
          const mate = found(other.x, other.y, other.d);
          const by = (wanted - room + 0.2) / far;
          add(`web:${ids[0]}${mate?.id ?? ''}`, `Two holes are ${mm(Math.max(0, room))}mm apart. ${stuff[m].name} needs ${mm(wanted)}mm between them.`, [...ids, ...(mate ? [mate.id] : [])], mate && mate.id !== cut?.id ? { words: 'Move them apart', go: (now) => { const one = itemOf(now, mate.id); return one ? nudge(now, one as ShapeItem, flatTo([(other.x - hole.x) * by, (other.y - hole.y) * by]), part) : now; } } : undefined);
        });
      });
      if (pattern && (pattern.size < least || pattern.gap < rules.web(t))) {
        const next = { ...pattern, size: Math.max(pattern.size, up(least)), gap: Math.max(pattern.gap, up(rules.web(t))) };
        add(`fill:${part.id}`, `${name}: that pattern is too fine for ${mm(t)}mm ${nameOfStuff(m)}.`, [part.id], { words: 'Open it up', go: (now) => (itemOf(now, part.id) ? setItem(now, part.id, { fill: next } as Partial<Item>) : setMove(now, part.id, { fill: next })) });
      }

      // ---- strips too thin to survive, and corners that would crack
      const neck = solidPiece ? 0 : rules.neck(t);
      const thin = neck && flat.loops && !pattern ? thinnest(loops, neck) : null;
      if (thin !== null && thin !== 0) add(`neck:${part.id}`, `${name} is only ${mm(thin)}mm wide in places. ${stuff[m].name} needs ${mm(neck)}mm.`, [part.id], item?.type === 'shape' && item.band && item.band < neck ? { words: `Make it ${mm(up(neck, 1))}mm`, go: (now) => setItem(now, part.id, { band: up(neck, 1) } as Partial<Item>) } : undefined);
      if (rules.inside) for (const cut of cuts) if (cut.shape === 'square' && !cut.path && (cut.corner ?? 0) < rules.inside && (cut.on === part.id || (!cut.on && flat.loops && flat.loops.length > 1 && partRects(drawing, cut.view).get(part.id) && within(cut, partRects(drawing, cut.view).get(part.id)!)))) add(`crack:${cut.id}`, `${stuff[m].name} cracks from a sharp inside corner.`, [cut.id], { words: `Round it ${rules.inside}mm`, go: (now) => setItem(now, cut.id, { corner: rules.inside } as Partial<Item>) });
      continue;
    }

    if (item?.type === 'form' && coreOf(item)) lattice(item, name, (drawing.solids.find((one) => one.part === part.id)?.material ?? m) as Stuff, add);
    if (item?.type === 'form' && item.form === 'block') { for (const one of troubles(item, isMetal(m))) add(`${one.key}:${part.id}`, `${name}: ${one.words}`, [part.id], one.fix && { words: one.fix.words, go: (now) => { const at = itemOf(now, part.id); return at?.type === 'form' ? setForm(now, part.id, { cuts: bitsOf(at).map((bit) => (one.key.endsWith(`:${bit.id}`) ? { ...bit, ...one.fix!.bit } : bit)) }) : now; } }); continue; }
    if (part.kind === 'form' && item?.type === 'form' && item.form === 'free') { flowing(item, name, (drawing.solids.find((one) => one.part === part.id)?.material ?? m) as Stuff, add); continue; }
    if (part.kind === 'form' && item?.type === 'form') { bent(item, name, m, add, drawing, piece, cuts); continue; }

    // ---- bars
    const run = part.kind === 'tube' ? part.run ?? part.length : part.kind === 'slant' ? part.run ?? size(minus(part.to, part.from)) : 0;
    const most = isMetal(m) ? 6000 : 4800;
    if (run > most) add(`long:${part.id}`, `${name} is longer than the ${most / 1000}m bars it is cut from.`, [part.id], part.kind === 'tube' && part.mitre ? undefined : { words: isMetal(m) ? 'Weld it from two' : 'Make it from two', go: (now) => { const two = split(now, drawing, part.id); if (two.ids.length < 2) return now; return put(two.edits, 'joints', newKeyIn(two.edits.more?.joints, 'j'), { a: two.ids[0], b: two.ids[1], how: isMetal(m) ? 'butt' : 'scarf' }); } });
  }
  // Two round holes drawn across each other. One inside another, or a slot out of a hole, is drawn on purpose.
  const round_ = cuts.filter((cut) => cut.shape === 'circle' && !cut.band && Math.abs(cut.w - cut.h) < 0.1);
  round_.forEach((a, i) => round_.slice(i + 1).forEach((b) => {
    if (a.view !== b.view || a.on !== b.on || Math.abs(a.z - b.z) > 1) return;
    const far = Math.hypot(a.x - b.x, a.y - b.y);
    if (far >= (a.w + b.w) / 2 - 0.01 || far < Math.abs(a.w - b.w) / 2 + 0.5) return;
    const [still, moving] = a.w >= b.w ? [a, b] : [b, a];
    const by = ((a.w + b.w) / 2 + 8 - far) / far;
    add(`cross:${a.id}${b.id}`, 'Two holes run into each other.', [still.id, moving.id], { words: 'Move them apart', go: (now) => { const one = itemOf(now, moving.id); return one ? nudge(now, one as ShapeItem, plus(scaled(axisOf(moving.view, 0), (moving.x - still.x) * by), scaled(axisOf(moving.view, 1), (moving.y - still.y) * by))) : now; } });
  }));
  for (const id of drawing.missed) add('missed', 'A cut-out has nothing under it.', [id], { words: 'Remove it', go: (now) => remove(now, [id]) });
  // Something a little way off everything else is brought to touch.
  const [front, top] = [partRects(drawing, 'front'), partRects(drawing, 'top')];
  for (const id of drawing.loose) {
    const [a, b] = [front.get(id), top.get(id)];
    if (!a || !b) continue;
    const me: [number, number][] = [[a.x, a.x + a.w], [a.y, a.y + a.h], [b.y, b.y + b.h]];
    let best: Vec | null = null;
    for (const [other, r] of front) {
      const q = top.get(other);
      if (other === id || drawing.loose.includes(other) || !q) continue;
      const them: [number, number][] = [[r.x, r.x + r.w], [r.y, r.y + r.h], [q.y, q.y + q.h]];
      const by = them.map(([lo, hi], i) => (lo > me[i][1] ? lo - me[i][1] : hi < me[i][0] ? hi - me[i][0] : 0)) as Vec;
      if (!best || size(by) < size(best)) best = by;
    }
    const by = best && size(best) > 0.1 && size(best) < 300 ? best : null;
    add(`loose:${id}`, `${label(drawing, id)} is not joined to the rest.`, [id], by ? { words: 'Bring it to touch', go: (now) => shift(now, [id], 'front', ...by) } : undefined);
  }
  return out;
}
const axisOf = (view: ShapeItem['view'], n: 0 | 1): Vec => { const at = n ? ways[view].up : ways[view].across; return [0, 1, 2].map((k) => (k === at ? 1 : 0)) as Vec; };
const within = (cut: ShapeItem, r: { x: number; y: number; w: number; h: number }) => cut.x > r.x && cut.x < r.x + r.w && cut.y > r.y && cut.y < r.y + r.h;

// Freeform pieces.
function flowing(item: FormItem, name: string, m: Stuff, add: (key: string, words: string, ids: string[], fix?: Snag['fix']) => void) {
  const { id, p } = item;
  const ribs = item.ribs!;
  const { folds, hollow } = freeShape(ribs, { ...p, layer: 0 });
  const pulls = item.pulls ?? [];
  const change = (next: Rib[], to?: FormItem['p']) => (now: Edits) => setRibs(now, id, next, to);
  dented(item, name, m, add);
  if (folds.length) add(`over:${id}`, `${name} bends too tightly for how wide it is.`, [id], { words: 'Make it slimmer there', go: (now) => {
    let slim = ribs;
    for (let go = 0, bad = folds; go < 16 && bad.length; go += 1, bad = freeShape(slim, { ...p, layer: 0 }).folds) slim = slim.map((rib) => (bad.includes(rib.id) ? { ...rib, w: Math.max(2, Math.round(rib.w * 8.5) / 10), h: Math.max(2, Math.round(rib.h * 8.5) / 10) } : rib));
    return setRibs(now, id, slim);
  } });
  if (p.t && !hollow) add(`fill:${id}`, `${name} is too slim in places to be hollow, so it is solid.`, [id], { words: 'Make it solid', go: change(ribs, { ...p, t: 0 }) });
  if (!p.layer) { if (hollow && p.t < (isMetal(m) ? 1.2 : 2)) add(`thin:${id}`, `${name}: a wall this thin will not hold its shape.`, [id], { words: `Make it ${isMetal(m) ? 1.5 : 2}mm`, go: change(ribs, { ...p, t: isMetal(m) ? 1.5 : 2 }) }); return; }
  const stack = bodyOf(item).stack!;
  const sold = stuff[m].sheet;
  if (sold.length && !sold.includes(p.layer)) { const near = sold.reduce((a, b) => (Math.abs(b - p.layer) < Math.abs(a - p.layer) ? b : a)); add(`gauge:${id}`, `${name}: ${stuff[m].name.toLowerCase()} is not sold ${mm(p.layer)}mm thick.`, [id], { words: `Use ${mm(near)}mm`, go: change(ribs, { ...p, layer: near }) }); }
  if (stack.layers.length >= mostLayers) { const thick = [...sold].filter((t) => t > p.layer).pop(); add(`many:${id}`, `${name} takes more than ${mostLayers} layers.`, [id], thick ? { words: `Use ${mm(thick)}mm`, go: change(ribs, { ...p, layer: thick }) } : undefined); }
  if (stack.loose) { const way = bestWay(ribs, p, p.layer, pulls); add(`loose:${id}`, `${name}: some layers have nothing to rest on.`, [id], way !== p.way ? { words: 'Stack it another way', go: change(ribs, { ...p, way }) } : undefined); }
  // Each ring has to overlap the one below it by enough to glue or weld.
  const need = isMetal(m) ? 6 : 14;
  if (hollow && p.t < need) add(`ring:${id}`, `${name}: rings this thin are weak and hard to join.`, [id], { words: `Make the wall ${need}mm`, go: change(ribs, { ...p, t: need }) });
}

// Places pulled in or out by hand: how much is left behind them, and whether the skin can follow.
function dented(item: FormItem, name: string, m: Stuff, add: (key: string, words: string, ids: string[], fix?: Snag['fix']) => void) {
  const { id, p } = item;
  const [ribs, pulls] = [item.ribs!, item.pulls ?? []];
  if (!pulls.length) return;
  const { plain, made, steep, hollow } = freeShape(ribs, { ...p, layer: 0 }, pulls);
  const least = isMetal(m) ? 2 : 6;
  const change = (next: Pull[]) => (now: Edits) => setRibs(now, id, ribs, undefined, next);
  const deep = pulls.flatMap((pull) => {
    if (pull.d >= 0) return [];
    // Measured in the finished piece, so two dents back to back are both counted. In a hollow piece the inside wall must not meet the far one.
    const place = placesOf(ribs, p, pull)[0];
    const before = through(plain, place);
    const room = hollow ? (before[1] ?? 0) - (before[0] ?? 0) : before[0] ?? 0;
    const left = hollow ? room + pull.d : through(made, { at: plus(place.at, scaled(place.out, pull.d)), out: place.out })[0] ?? 0;
    const keep = Math.min(least, room * 0.5);
    return room > 0 && (left < keep - 0.05 || left > room + 1) ? [{ pull, to: -Math.max(0, Math.floor(Math.min(room - keep, -pull.d - (keep - Math.min(left, keep))) * 10) / 10) }] : [];
  });
  if (deep.length) add(`deep:${id}`, `${name} is pushed in so far that it is too thin there.`, [id], { words: 'Make it shallower', go: change(pulls.map((pull) => { const one = deep.find((each) => each.pull === pull); return one ? { ...pull, d: one.to } : pull; }).filter((pull) => Math.abs(pull.d) >= 0.1)) });
  const sheer = steep.filter((one) => !deep.some((each) => each.pull.id === one));
  if (sheer.length) add(`sheer:${id}`, `${name} is pulled too sharply to be made.`, [id], { words: 'Ease it off', go: (now) => {
    let next = pulls;
    for (let go = 0, bad = steep; go < 12 && bad.length; go += 1, bad = freeShape(ribs, { ...p, layer: 0 }, next).steep) next = next.map((pull) => (bad.includes(pull.id) ? { ...pull, d: Math.round(pull.d * 8) / 10, f: pull.f ? Math.round(pull.f * 7) / 10 : undefined } : pull));
    return setRibs(now, id, ribs, undefined, next.filter((pull) => Math.abs(pull.d) >= 0.1));
  } });
}

// A lattice too fine to print, or with no room for it.
function lattice(item: FormItem, name: string, m: Stuff, add: (key: string, words: string, ids: string[], fix?: Snag['fix']) => void) {
  const { id } = item;
  const core = coreOf(item)!;
  const least = finest(m);
  const to = (change: Partial<Core>, more: Partial<FormItem> = {}) => (now: Edits) => setForm(now, id, { ...more, core: { ...core, ...change } });
  if (!printable.includes(m)) { add(`core:${id}`, `${name}: ${nameOfStuff(m)} cannot be printed with a lattice inside.`, [id], { words: 'Make it printed plastic', go: to({ web: Math.max(core.web, finest('printed').web), wall: Math.max(core.wall, finest('printed').wall) }, { m: 'printed' }) }); return; }
  const next = { wall: Math.max(core.wall, least.wall), web: Math.max(core.web, least.web), cell: Math.max(core.cell, least.cell) };
  if (next.wall !== core.wall || next.web !== core.web || next.cell !== core.cell) { add(`core:${id}`, `${name}: the lattice is finer than ${nameOfStuff(m)} prints.`, [id], { words: 'Make it as fine as it goes', go: to(next) }); return; }
  const slim = Math.min(item.w, item.h, item.t);
  const { mm3, mm2 = 0 } = bodyOf(item);
  if (slim - 2 * core.wall < core.cell * 0.5) {
    const cell = Math.floor((slim - 2 * least.wall) / 1.5);
    add(`core:${id}`, `${name} is too thin for that lattice.`, [id], cell >= least.cell ? { words: `Make the cells ${cell}mm`, go: to({ cell, wall: least.wall, web: Math.max(least.web, Math.min(core.web, up(cell * 0.12, 0.1))) }) } : { words: 'Make it solid', go: (now) => setForm(now, id, { core: undefined }) });
  } else if (cellsIn(core, mm3, mm2) > mostCells) {
    const cell = Math.ceil(Math.cbrt((mm3 * insideShare(mm3, mm2, core.wall)) / mostCells) + 0.5);
    add(`core:${id}`, `${name}: more cells than can be worked out.`, [id], { words: `Make the cells ${cell}mm`, go: to({ cell, web: Math.max(core.web, up(cell * (core.kind === 'gyroid' ? 0.07 : 0.12), 0.1)) }) });
  } else if (fullness(core) > 0.85) add(`core:${id}`, `${name}: strands that thick leave it solid.`, [id], { words: 'Thin them', go: to({ web: Math.max(least.web, up(core.cell * (core.kind === 'gyroid' ? 0.09 : 0.16), 0.1)) }) });
}

// Bent, rolled and folded pieces.
function bent(item: FormItem, name: string, m: Stuff, add: (key: string, words: string, ids: string[], fix?: Snag['fix']) => void, drawing: Drawing, piece: Drawing['pieces'][number], cuts: ShapeItem[]) {
  const { id, p } = item;
  const set = (change: Partial<FormItem>) => (now: Edits) => setForm(now, id, change);
  const profile = item.section ? profileOf(item.section) : null;
  const rules = rulesOf(m);
  if (item.form === 'path' && profile) {
    const need = up(profile.h * 2.5, 5);
    if (piece.size.includes('bend') && p.r < need - 0.5) add(`tight:${id}`, `${name}: a bend this tight can kink the bar.`, [id], { words: `Bend it at ${mm(need)}mm`, go: set({ p: { ...p, r: need } }) });
    else if (piece.size.includes('bend')) { const said = /, ([\d.]+)mm radius/.exec(piece.size); if (said && Number(said[1]) < profile.h * 2.5 - 0.5) add(`tight:${id}`, `${name}: two bends are too close together to be made.`, [id]); }
  }
  if ((item.form === 'ring' || item.form === 'spiral') && profile && p.d / 2 < profile.h * 5 - 0.5) add(`tight:${id}`, `${name}: rolled this small, the bar can wrinkle.`, [id], { words: `Make it ${mm(up(profile.h * 10, 10))}mm across`, go: set({ p: { ...p, d: up(profile.h * 10, 10) } }) });
  if (item.form === 'spiral' && profile && p.rise < profile.w) add(`rise:${id}`, `${name}: its turns run into each other.`, [id], { words: 'Open the turns', go: set({ p: { ...p, rise: up(profile.w + 2) } }) });
  if (item.form === 'roll' && p.d < p.t * 10) add(`tight:${id}`, `${name}: ${mm(p.t)}mm sheet does not roll that small.`, [id], { words: `Make it ${mm(up(p.t * 10, 1))}mm inside`, go: set({ p: { ...p, d: up(p.t * 10, 1) } }) });
  if (item.form === 'flex') {
    if (item.m && !flexible.includes(item.m)) add(`bends:${id}`, `${name}: ${nameOfStuff(item.m)} does not bend this way.`, [id], { words: 'Make it plywood', go: set({ m: 'plywood', p: { ...p, t: sheetFor('plywood', p.t) } }) });
    else if (!sheetsFor(m).some((one) => Math.abs(one - p.t) < 0.01)) add(`thick:${id}`, `${name}: ${nameOfStuff(m)} is not sold ${mm(p.t)}mm thick.`, [id], { words: `Make it ${mm(sheetFor(m, p.t))}mm`, go: set({ p: { ...p, t: sheetFor(m, p.t) } }) });
    if (!cutsFor(p, m)) {
      const can = reachable(p, m);
      const thin = sheetsFor(m).reverse().find((t) => t < p.t && cutsFor({ ...p, t }, m));
      add(`tight:${id}`, `${name}: ${mm(p.t)}mm ${nameOfStuff(m)} does not curve this tightly.`, [id], thin ? { words: `Use ${mm(thin)}mm`, go: set({ p: { ...p, t: thin } }) } : can ? { words: `Make it ${mm(can)}mm inside`, go: set({ p: { ...p, d: can } }) } : undefined);
    }
    if (meets(withCuts(p, item.m))) add(`meets:${id}`, `${name}: its ends run into each other.`, [id], { words: 'Stop at half a circle', go: set({ p: { ...p, deg: 180 } }) });
    const flat = piece.flat;
    const { sides = [] } = bodyOf(item).flat ?? {};
    for (const hole of flat?.holes ?? []) { // clear of the first cut, or it breaks through
      const side = sides.find((one) => hole.x >= one.at && hole.x <= one.at + one.run);
      const gap = side && (side.at ? hole.x - side.at : side.at + side.run - hole.x) - hole.d / 2;
      const cut = cuts.find((one) => Math.abs(one.w - hole.d) < 0.05 && within(one, partRects(drawing, one.view).get(id) ?? { x: 0, y: 0, w: 0, h: 0 }));
      if (gap !== undefined && gap < rules.web(p.t) - 0.05) add(`fold:${cut?.id ?? id}`, 'A hole is too close to where the board starts to curve.', [cut?.id ?? id]);
    }
    const [sl, sw] = rules.sheet;
    if (flat && (Math.max(flat.width, flat.height) > sl + 0.5 || Math.min(flat.width, flat.height) > sw + 0.5)) add(`sheet:${id}`, `${name} opens out to ${mm(flat.width)} x ${mm(flat.height)}mm, bigger than a ${sl} x ${sw}mm sheet.`, [id]);
  }
  if (item.form === 'fold') {
    const turns = item.turns ?? [];
    const bend = (i: number) => (isFold(turns[i]) && !hems(turns[i])) || (isFold(turns[i - 1]) && !hems(turns[i - 1]));
    const sharp = turns.some((turn) => Math.abs(turn) > 145 && !hems(turn));
    if (sharp) add(`sharp:${id}`, `${name}: a fold this sharp needs a tool most benders do not have.`, [id], { words: 'Open it to 135 degrees', go: set({ turns: turns.map((turn) => (Math.abs(turn) > 145 && !hems(turn) ? Math.sign(turn) * 135 : turn)) }) });
    const hemmed = (i: number) => hems(turns[i]) || hems(turns[i - 1]);
    const least = up(leastWall(p.t), 1);
    const short = (item.runs ?? []).some((run, i) => bend(i) && !hemmed(i) && run < least);
    if (short) add(`short:${id}`, `${name}: a side is too short for the bender to hold.`, [id], { words: `Make it ${mm(least)}mm`, go: set({ runs: item.runs!.map((run, i) => (bend(i) && !hemmed(i) ? Math.max(run, least) : run)) }) });
  }
  if (item.form === 'tray') {
    const walls = wallsOf(p);
    const least = up(leastWall(p.t), 1);
    const names = ['front', 'back', 'left', 'right'] as const;
    if (names.some((side) => walls[side] > 0 && walls[side] < least)) add(`short:${id}`, `${name}: a side is too short for the bender to hold.`, [id], { words: `Make it ${mm(least)}mm`, go: set({ p: { ...p, ...Object.fromEntries(names.map((side) => [side, p[side] > 0 ? Math.max(p[side], least) : 0])) } }) });
    if (p.lip > 0 && (!walls.lip || walls.lip < least)) {
      const low = Math.min(...names.map((side) => p[side]).filter((n) => n > 0));
      const fits = low > least + 2 * p.t && least * 2 + 4 * p.t < Math.min(p.w, p.deep);
      add(`lip:${id}`, `${name}: the lip is too small to fold.`, [id], { words: fits ? `Make it ${mm(least)}mm` : 'Take the lip off', go: set({ p: { ...p, lip: fits ? least : 0 } }) });
    }
  }
  if (piece.flat && piece.thickness && piece.flat.bends.length) {
    const { flat } = piece;
    const t = piece.thickness;
    const [sl, sw] = rules.sheet;
    if (Math.max(flat.width, flat.height) > sl + 0.5 || Math.min(flat.width, flat.height) > sw + 0.5) add(`sheet:${id}`, `${name} opens out to ${mm(flat.width)} x ${mm(flat.height)}mm, bigger than a ${sl} x ${sw}mm sheet.`, [id]);
    // Holes by a fold: the metal round them stretches as it bends.
    const need = 2 * t + rules.bend(t);
    for (const hole of flat.holes) {
      const near = Math.min(...flat.bends.map(([a, b, c, d]) => nearest([[[a, b], [c, d]] as Loop], [hole.x, hole.y]).d)) - hole.d / 2;
      if (near >= need - 0.05) continue;
      const cut = cuts.find((one) => Math.abs(one.w - hole.d) < 0.05 && within(one, partRects(drawing, one.view).get(id) ?? { x: 0, y: 0, w: 0, h: 0 }));
      const away = clear(item, piece.flat, [hole.x, hole.y], hole.d / 2 + need + 0.3);
      add(`fold:${cut?.id ?? id}`, 'A hole is too close to a fold. It would pull out of shape.', [cut?.id ?? id], cut && away ? { words: 'Move it clear', go: (now) => { const one = itemOf(now, cut.id); return one ? nudge(now, one as ShapeItem, away) : now; } } : undefined);
    }
  }
}
// Which way, in the drawing, takes a hole clear of every fold and still leaves it on the same flat side. Null if there is no room.
function clear(item: FormItem, flat: NonNullable<Drawing['pieces'][number]['flat']>, [x, y]: P, need: number): Vec | null {
  const body = bodyOf(item).flat;
  const o = worldAt(item, 0, 0, 0);
  const [X, Y, Z] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vec[]).map((p) => minus(worldAt(item, ...p), o));
  const flip = dot(cross(X, Y), Z) < 0;
  const at: P = [x, flip ? flat.height - y : y];
  const side = body?.faces?.find((one) => at[0] >= one.x - 0.5 && at[0] <= one.x + one.w + 0.5 && at[1] >= one.y - 0.5 && at[1] <= one.y + one.h + 0.5) ?? body?.sides?.map((one) => ({ x: one.at, y: 0, w: one.run, h: flat.height, U: [...one.way, 0] as Vec, V: [0, 0, 1] as Vec })).find((one) => at[0] >= one.x - 0.5 && at[0] <= one.x + one.w + 0.5);
  if (!side) return null;
  const lines = body!.bends.map(([a, b, c, d]): Loop => [[a, b], [c, d]]);
  const room = (p: P) => Math.min(...lines.map((line) => nearest([line], p).d));
  // The nearest clear spot, tried on a fine grid over that side.
  let best: { p: P; d: number } | null = null;
  for (let i = 0; i <= 40; i += 1) for (let j = 0; j <= 40; j += 1) {
    const p: P = [i === 0 ? at[0] : side.x + (side.w * i) / 40, j === 0 ? at[1] : side.y + (side.h * j) / 40];
    const edge = Math.min(...(body!.loops ?? [[[0, 0], [flat.width, 0], [flat.width, flat.height], [0, flat.height]] as Loop]).map((loop) => nearest([loop], p).d));
    const d = Math.hypot(p[0] - at[0], p[1] - at[1]);
    if (room(p) >= need && edge >= need - 1 && (!best || d < best.d)) best = { p, d };
  }
  if (!best) return null;
  const local = plus(scaled(side.U, best.p[0] - at[0]), scaled(side.V, best.p[1] - at[1]));
  return minus(worldAt(item, ...local), o);
}
