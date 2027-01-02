'use client';

import { Hands } from './Crew';
import type { Live } from './live';
import { ChangeEvent, PointerEvent, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { plainView } from '../lib/draw/art';
import { addSketch, addThing, asItem, depthFor, gapsOf, itemOf, itemRect, joinRects, lift, partRects, putDown, remove, repeat, setItem, setMove, sheetRect, shift, wholeRect, type NewItem, type NewThing, type Pen, type Rect } from '../lib/draw/edit';
import { cornersOf, outlineIn as shapeIn, shapeNames, worldAt, ways, type Drawing, type Edits, type Item, type ShapeItem, type Solid, type Vec, type View } from '../lib/draw/models';
import { barLine, endsOf, fromEnds, partLines } from '../lib/draw/joints';
import { recognise, straighten, type Sketch } from '../lib/draw/sketch';
import { areaOf, boxOf, shapeList, shapeOutline, turned, type Loop } from '../lib/draw/shapes';
import { type Note } from '../lib/draw/review';
import { trace, type Trace } from '../lib/draw/trace';
import { bendable, grown, newForm, nodesIn, ontoLine, sectionOf, setLine, setPath } from '../lib/draw/craft';
import { newKeyIn, put as putIn } from '../lib/draw/more';
import { addNode, moveNode, setBow, type Spot } from '../lib/draw/outline';
import { dimArt } from '../lib/draw/paper';
import { profileOf } from '../lib/draw/section';
import { shownIn, sum } from '../lib/draw/sums';
import type { Edge } from './commands';
import Nodes, { canShape, into, outOf, pointsOf } from './Nodes';
import { useUnit } from './Num';
import { twoFingers } from './fingers';
import { PenChoice, penShape, pressed as pressedPens, slotOf, stepped } from './Pen';
import { lassoed } from '../lib/draw/arrange';
import { arcBar, arcThrough, curveBar } from '../lib/draw/curves';
import { knife, trimAt } from '../lib/draw/frames';
import Icon, { type IconName } from './Icon';
import { gridStep, spots as twinSpots } from '../lib/draw/magnet';
import type { Pin } from './Comments';
import { Quick } from './Inspect';
import type { Can } from './Share';

export type ToolName = 'select' | 'lasso' | 'draw' | 'line' | 'arc' | 'curve' | 'box' | 'round' | 'sides' | 'slot' | 'knife' | 'trim' | 'measure' | 'comment' | 'size';
// Right click, or a finger held still: what is under it.
export type Touched = { x: number; y: number; id: string | null; spot: [number, number]; node?: Spot; edge?: Edge; dim?: string };
export type Pad = { fit: () => void; fitChosen: () => void; show: () => void; zoom: (by: number) => void; copy: () => void; cut: () => void; paste: (spot?: [number, number]) => void; open: (what: 'shapes' | 'letters') => void };

type Look = { x: number; y: number; k: number }; // the middle of the screen in mm, and mm for each dot
export type Underlay = { url: string; x: number; y: number; w: number; h: number; turn: number; sized: boolean }; // a picture to draw over: its middle, size and lean, in mm
type Guide = { x?: number; y?: number };
type Drag =
  | { kind: 'move'; from: [number, number]; base: Edits; rect: Rect; others: Rect[]; ids: string[]; started: boolean; copy?: boolean; places: Vec[] }
  | { kind: 'size'; from: [number, number]; base: Edits; id: string; sx: number; sy: number; rect: Rect; others: Rect[]; started: boolean }
  | { kind: 'turn'; base: Edits; id: string; started: boolean }
  | { kind: 'box'; from: [number, number]; to: [number, number]; keep: string[] }
  | { kind: 'ink'; points: [number, number][]; tapped: string | null }
  | { kind: 'rule'; from: [number, number]; to: [number, number] }
  | { kind: 'node'; base: Edits; spot: Spot; started: boolean }
  | { kind: 'mid'; base: Edits; spot: Spot; started: boolean }
  | { kind: 'measure'; from: [number, number]; to: [number, number] }
  | { kind: 'loop'; points: [number, number][]; keep: string[] } // a lasso
  | { kind: 'pull'; from: [number, number]; to: [number, number] } // a shape pulled out, corner to corner or from its middle
  | { kind: 'tap'; part: string | null } // acted on when the finger comes up, so a pinch puts nothing down
  | { kind: 'cut'; from: [number, number]; to: [number, number] }
  | { kind: 'pan'; at: [number, number]; look: Look; moved: boolean };

// Pieces copied here can be pasted into any drawing, in this tab or another.
const CLIP = 'qutlas-clip';
let clip: NewItem[] = [];
const clipped = (): NewItem[] => { try { const kept = JSON.parse(window.localStorage.getItem(CLIP) ?? 'null'); return Array.isArray(kept) ? kept : clip; } catch { return clip; } };
const clipIn = (things: NewItem[]) => { clip = things; try { window.localStorage.setItem(CLIP, JSON.stringify(things)); } catch { /* this tab still has it */ } };

const boxIn = (rect: Rect) => ({ lo: [rect.x, rect.y, rect.near] as Vec, hi: [rect.x + rect.w, rect.y + rect.h, rect.far] as Vec });
const viewNames: Record<View, string> = { front: 'Front', side: 'Side', top: 'Above' };
const pathOf = (loops: Loop[]) => loops.map((loop) => `M${loop.map(([x, y]) => `${x.toFixed(1)} ${(-y).toFixed(1)}`).join('L')}Z`).join('');

// What a piece looks like from here, to tap on and to light up.
function shadow(solid: Solid, view: View): Loop[] {
  const { across, up, into } = ways[view];
  const { at, u, v, w } = solid;
  if (Math.abs(w[into]) > 0.99 * Math.hypot(...w)) {
    const [U, V] = [u, v].map((side) => side.map((n) => n / Math.hypot(...side)));
    return [solid.face ?? ([[0, 0], [Math.hypot(...u), 0], [Math.hypot(...u), Math.hypot(...v)], [0, Math.hypot(...v)]] as Loop), ...(solid.inner ?? [])].map((loop) => loop.map(([x, y]) => [at[across] + U[across] * x + V[across] * y, at[up] + U[up] * x + V[up] * y]));
  }
  const points = cornersOf(solid).map((p): [number, number] => [p[across], p[up]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Loop) => { const out: Loop = []; for (const p of list) { while (out.length > 1) { const [a, b] = [out[out.length - 2], out[out.length - 1]]; if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break; out.pop(); } out.push(p); } return out.slice(0, -1); };
  return [[...half(points), ...half([...points].reverse())]];
}

export default function Editor({ drawing, edits, view, setView, chosen, setChosen, onChange, mark, full, onFull, widest, tube, tool, setTool, underlay, setUnderlay, photo, locked, can, notes, openNote, onNote, pin, onPin, live, pad, onMenu, onJoin, onTools, pointed, shaping, setShaping, node, setNode, canPaste, grid: grid_, onGrid, onTurn }: {
  grid: boolean; onGrid: () => void; onTurn: () => void;
  pad: React.RefObject<Pad | null>; onMenu: (touched: Touched) => void; onJoin: () => void; onTools?: () => void; pointed: string | null; shaping: string | null; setShaping: (id: string | null) => void; node: Spot | null; setNode: (node: Spot | null) => void; canPaste: (can: boolean) => void;
  live: Live | null; drawing: Drawing; edits: Edits; view: View; setView: (view: View) => void; chosen: string[]; setChosen: (ids: string[]) => void;
  onChange: (edits: Edits, remember?: boolean) => void; mark: () => void; full: boolean; onFull: () => void; widest: { d: number; x: number; y: number } | null;
  photo?: File; tube: number; tool: ToolName; setTool: (tool: ToolName) => void; locked: string[]; can: Can; notes: Note[]; openNote: string | null; onNote: (id: string) => void; pin: Pin | null; onPin: (spot: Pin) => void; underlay: Underlay | null; setUnderlay: (underlay: Underlay | null) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [area, setArea] = useState<[number, number]>([0, 0]);
  const [look, setLook] = useState<Look | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [twin, setTwin] = useState<{ x: number; y: number; w: number; h: number; on: boolean } | null>(null); // where it would match its twin
  const tapped = useRef<{ x: number; y: number; t: number } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [open, setOpen] = useState<'' | 'shapes' | 'letters'>('');
  const [notice, setNotice] = useState('');
  const [pen, setPen] = useState<Pen>('bar');
  const [ruled, setRuled] = useState<{ from: [number, number]; to: [number, number] } | null>(null); // a line drawn along something of known size
  const [typed, setTyped] = useState('');
  const [measured, setMeasured] = useState<{ from: [number, number]; to: [number, number]; view: View } | null>(null);
  const [dots, setDots] = useState<[number, number][]>([]); // where a line, arc or curve has been put down so far
  const [over, setOver] = useState<[number, number] | null>(null); // and where the next one would land
  const [corners, setCorners] = useState(6);
  const [touching, setTouching] = useState(true); // a lasso takes what it touches, or only what is wholly inside
  const unit = useUnit();
  const say = (n: number) => shownIn(unit === 'mm' ? Math.round(n) : n, unit);
  const hold = useRef(0);
  const [holding, setHolding] = useState(false); // the space bar, to move the page
  const sizing = Boolean(underlay && !underlay.sized);
  const lines = useMemo(() => [...(edits.items ?? []).flatMap((item) => (item.type === 'bar' && item.view === view ? [barLine(item)] : [])), ...partLines(drawing.parts, view)], [edits, drawing, view]);
  const empty = !drawing.solids.length;
  const fingers = useRef(new Map<number, [number, number]>());
  const pressed = useRef<[number, number] | null>(null);
  const before = useRef<string[]>(chosen); // what was chosen when the first finger went down
  const pinch = useRef<{ gap: number; look: Look; at: [number, number] } | null>(null);

  const whole = useMemo(() => wholeRect(drawing, view), [drawing, view]);
  const rects = useMemo(() => partRects(drawing, view), [drawing, view]);
  const art = useMemo(() => plainView(drawing, view), [drawing, view]);
  const cuts = useMemo(() => (edits.items ?? []).filter((item): item is ShapeItem => item.type === 'shape' && Boolean(item.cut) && !item.on), [edits]);
  const shadows = useMemo(() => {
    const { into } = ways[view];
    const depth = (solid: Solid) => { const all = cornersOf(solid).map((p) => p[into]); return view === 'front' ? -Math.min(...all) : Math.max(...all); };
    return drawing.solids.filter((solid) => solid.part).map((solid) => { const loops = shadow(solid, view); return { id: solid.part!, loops, d: pathOf(loops), depth: depth(solid), size: Math.abs(areaOf(loops[0])) }; }).sort((a, b) => a.depth - b.depth || b.size - a.size);
  }, [drawing, view]);
  const reach = useMemo(() => [...shadows.filter(({ id }) => !chosen.includes(id)), ...shadows.filter(({ id }) => chosen.includes(id))], [shadows, chosen]); // what is chosen can always be taken hold of, even behind something
  const rectFor = useCallback((id: string): Rect | null => { const item = itemOf(edits, id); return rects.get(id) ?? (item ? itemRect(item, view) : null); }, [edits, rects, view]);

  const fit = useCallback((size = area, whole_ = whole) => {
    if (!size[0]) return;
    // Clear of the bars along the top and bottom.
    const [side, top, low] = size[0] < 820 ? [24, 88, 136] : [48, 66, 124];
    const k = Math.max(whole_.w / Math.max(60, size[0] - side * 2), whole_.h / Math.max(60, size[1] - top - low), 0.05);
    setLook({ k, x: whole_.x + whole_.w / 2, y: whole_.y + whole_.h / 2 - ((low - top) / 2) * k });
  }, [area, whole]);
  const fitNow = useRef(fit);
  useEffect(() => { fitNow.current = fit; });
  useEffect(() => {
    const element = svg.current!;
    const watch = new ResizeObserver(() => { const size: [number, number] = [element.clientWidth, element.clientHeight]; setArea(size); fitNow.current(size); });
    watch.observe(element);
    return () => watch.disconnect();
  }, []);
  useEffect(() => { fitNow.current(); }, [view]);
  // Two fingers slide the page and pinch it closer. So does a mouse wheel.
  const moves = useRef({ slide: (_dx: number, _dy: number) => {}, closer: (_by: number, _x: number, _y: number) => {} });
  // eslint-disable-next-line react-hooks/immutability -- called later, from a finger or a wheel
  useEffect(() => { moves.current = { slide: (dx, dy) => setLook((now) => now && { ...now, x: now.x + dx * now.k, y: now.y - dy * now.k }), closer: (by, x, y) => zoom(1 / by, x, y) }; });
  useEffect(() => twoFingers(svg.current!, (dx, dy) => moves.current.slide(dx, dy), (by, x, y) => moves.current.closer(by, x, y)), []);

  // Far enough out to see all of it with room to spare, and no farther than anything we could make.
  const farthest = Math.max(12000, Math.max(whole.w, whole.h) * 2.5) / Math.max(300, Math.min(...area));
  const zoom = (by: number, px = area[0] / 2, py = area[1] / 2) => setLook((now) => {
    if (!now) return now;
    const k = Math.min(farthest, Math.max(0.05, now.k * by));
    const [dx, dy] = [px - area[0] / 2, py - area[1] / 2];
    return { k, x: now.x + dx * (now.k - k), y: now.y - dy * (now.k - k) };
  });
  const k = look?.k ?? 1;
  const at = (event: { clientX: number; clientY: number }): [number, number] => { const box = svg.current!.getBoundingClientRect(); return [look!.x + (event.clientX - box.left - area[0] / 2) * k, look!.y - (event.clientY - box.top - area[1] / 2) * k]; };

  // Pulls an edge onto the nearest edge or middle of something else, else onto whole steps.
  const snap = (edges: number[], stops: number[], loose: boolean): { by: number; to?: number } => {
    let best: { by: number; to?: number } | null = null;
    if (!loose) for (const edge of edges) for (const stop of stops) { const by = stop - edge; if (Math.abs(by) < 7 * k && (!best || Math.abs(by) < Math.abs(best.by))) best = { by, to: stop }; }
    if (best) return best;
    const step = loose ? 1 : k < 0.5 ? 1 : 5;
    return { by: Math.round(edges[0] / step) * step - edges[0] };
  };
  const lines_ = Object.entries(edits.more?.guides ?? {}).filter(([, one]) => one.view === view);
  const stopsOf = (others: Rect[], axis: 'x' | 'y') => { const size = axis === 'x' ? 'w' : 'h'; return [...lines_.filter(([, one]) => one.way === axis).map(([, one]) => one.at), ...[whole, ...others].flatMap((rect) => [rect[axis], rect[axis] + rect[size], rect[axis] + rect[size] / 2])]; };

  // Places worth landing on besides the ends of bars: their middles, where they cross, and the corners and middles of plates.
  const spots = useMemo((): [number, number][] => {
    const cross = lines.length > 60 ? [] : lines.flatMap((one, i) => lines.slice(i + 1).flatMap((two): [number, number][] => { const [ux, uy, vx, vy] = [one.b[0] - one.a[0], one.b[1] - one.a[1], two.b[0] - two.a[0], two.b[1] - two.a[1]]; const d = ux * vy - uy * vx; if (Math.abs(d) < 1) return []; const t = ((two.a[0] - one.a[0]) * vy - (two.a[1] - one.a[1]) * vx) / d; const s = ((two.a[0] - one.a[0]) * uy - (two.a[1] - one.a[1]) * ux) / d; return t > 0 && t < 1 && s > 0 && s < 1 ? [[one.a[0] + ux * t, one.a[1] + uy * t]] : []; }));
    const plates = drawing.parts.filter((part) => part.kind === 'board').slice(0, 60).flatMap((part) => { const rect = rects.get(part.id); return rect ? ([[rect.x, rect.y], [rect.x + rect.w, rect.y], [rect.x, rect.y + rect.h], [rect.x + rect.w, rect.y + rect.h], [rect.x + rect.w / 2, rect.y + rect.h / 2]] as [number, number][]) : []; });
    return [...lines.map((line): [number, number] => [(line.a[0] + line.b[0]) / 2, (line.a[1] + line.b[1]) / 2]), ...cross, ...plates];
  }, [lines, drawing, rects]);

  const grid = k < 0.6 ? 5 : k < 8 ? 10 : 50;
  const toGrid = (n: number) => Math.round(n / grid) * grid;
  const closest = (value: number, stops: number[], reach: number) => stops.reduce<number | null>((best, stop) => (Math.abs(stop - value) < Math.min(reach, best === null ? Infinity : Math.abs(best - value)) ? stop : best), null);
  // A point lands on the end of a bar, else on its middle line, else on a whole number.
  const land = ([x, y]: [number, number]): { p: [number, number]; held: boolean } => {
    const ends = lines.flatMap((line) => [line.a, line.b]);
    const end = [...ends, ...spots].map((p) => ({ p, d: Math.hypot(p[0] - x, p[1] - y) })).sort((a, b) => a.d - b.d)[0];
    if (end && end.d < 18 * k) return { p: end.p, held: true };
    for (const { a, b, size } of lines) {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      const p: [number, number] = [a[0] + t * dx, a[1] + t * dy];
      if (Math.hypot(p[0] - x, p[1] - y) < Math.max(18 * k, size / 2)) return { p: Math.abs(dx) < 0.5 ? [p[0], toGrid(p[1])] : Math.abs(dy) < 0.5 ? [toGrid(p[0]), p[1]] : p, held: true };
    }
    return { p: [closest(x, ends.map((p) => p[0]), 9 * k) ?? toGrid(x), closest(y, ends.map((p) => p[1]), 9 * k) ?? toGrid(y)], held: false };
  };
  // Where a measurement starts or stops: the nearest edge or corner, else exactly there. Close to level is level.
  const mark_ = ([x, y]: [number, number], from?: [number, number]): [number, number] => {
    const all = [...rects.values()];
    const near = all.filter((r) => x > r.x - 20 * k && x < r.x + r.w + 20 * k && y > r.y - 20 * k && y < r.y + r.h + 20 * k);
    const p: [number, number] = [closest(x, near.flatMap((r) => [r.x, r.x + r.w, r.x + r.w / 2]), 9 * k) ?? Math.round(x), closest(y, near.flatMap((r) => [r.y, r.y + r.h, r.y + r.h / 2]), 9 * k) ?? Math.round(y)];
    if (from) { const [dx, dy] = [Math.abs(p[0] - from[0]), Math.abs(p[1] - from[1])]; if (dy < dx * 0.08) p[1] = from[1]; else if (dx < dy * 0.08) p[0] = from[0]; }
    return p;
  };
  // What the pen drew, tidied and joined to what is already there.
  const meant = (points: [number, number][]): Sketch | null => {
    const sketch = recognise(points, k);
    if (!sketch) return null;
    if (sketch.kind === 'line') {
      const out: [number, number][] = [];
      for (const raw of sketch.points) {
        const last = out[out.length - 1];
        const spot = land(raw);
        if (!last) { out.push(spot.p); continue; }
        const [sx, sy] = straighten(last, spot.held ? spot.p : raw, 9);
        if (Math.abs(sy - last[1]) < 0.01) out.push([(spot.held && Math.abs(spot.p[1] - last[1]) < 14 * k ? spot.p[0] : null) ?? closest(sx, lines.filter((line) => Math.abs(line.a[0] - line.b[0]) < 0.5 && last[1] >= Math.min(line.a[1], line.b[1]) - 5 && last[1] <= Math.max(line.a[1], line.b[1]) + 5).map((line) => line.a[0]), Math.max(30 * k, Math.abs(sx - last[0]) * 0.09)) ?? closest(sx, [...out, ...lines.flatMap((line) => [line.a, line.b])].map((p) => p[0]), 24 * k) ?? last[0] + toGrid(sx - last[0]), last[1]]);
        else if (Math.abs(sx - last[0]) < 0.01) out.push([last[0], (spot.held && Math.abs(spot.p[0] - last[0]) < 14 * k ? spot.p[1] : null) ?? closest(sy, lines.filter((line) => Math.abs(line.a[1] - line.b[1]) < 0.5 && last[0] >= Math.min(line.a[0], line.b[0]) - 5 && last[0] <= Math.max(line.a[0], line.b[0]) + 5).map((line) => line.a[1]), Math.max(30 * k, Math.abs(sy - last[1]) * 0.09)) ?? closest(sy, [...out, ...lines.flatMap((line) => [line.a, line.b])].map((p) => p[1]), 24 * k) ?? last[1] + toGrid(sy - last[1])]);
        else out.push(spot.held ? spot.p : [toGrid(sx), toGrid(sy)]);
      }
      // Starting a little short of a bar counts as starting on it, the same as stopping short.
      if (out.length > 1 && !land(sketch.points[0]).held) for (const axis of [0, 1] as const) {
        const other = axis ? 0 : 1;
        if (Math.abs(out[0][other] - out[1][other]) > 0.01) continue;
        const met = closest(out[0][axis], lines.filter((line) => Math.abs(line.a[axis] - line.b[axis]) < 0.5 && out[0][other] >= Math.min(line.a[other], line.b[other]) - 5 && out[0][other] <= Math.max(line.a[other], line.b[other]) + 5).map((line) => line.a[axis]), Math.max(30 * k, Math.abs(out[1][axis] - out[0][axis]) * 0.09));
        if (met !== null && Math.abs(met - out[1][axis]) > 20) out[0] = axis ? [out[0][0], met] : [met, out[0][1]];
      }
      // Several runs in one go: make the outside of the steel a whole number, not its middle line.
      if (pen === 'bar' && out.length > 2 && !sketch.points.some((p) => land(p).held)) for (const axis of [0, 1] as const) {
        const over = overall(out, tube)[axis];
        const [low, high] = [Math.min(...out.map((p) => p[axis])), Math.max(...out.map((p) => p[axis]))];
        const by = toGrid(over) - over;
        if (high - low > 5) for (const p of out) if (Math.abs(p[axis] - high) < 0.5) p[axis] += by;
      }
      return { kind: 'line', points: out.filter((p, i) => i === 0 || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 1) };
    }
    if (sketch.kind === 'box') {
      // Whole numbers go on the outside of the steel, which is what people measure.
      const half = pen === 'bar' ? tube / 2 : 0;
      const xs = lines.flatMap((line) => (Math.abs(line.a[0] - line.b[0]) < 0.5 ? [line.a[0]] : [line.a[0], line.b[0]]));
      const ys = lines.flatMap((line) => (Math.abs(line.a[1] - line.b[1]) < 0.5 ? [line.a[1]] : [line.a[1], line.b[1]]));
      const side = (value: number, stops: number[], way: number) => closest(value, stops, 12 * k) ?? toGrid(value + way * half) - way * half;
      const [x0, x1, y0, y1] = [side(sketch.x, xs, -1), side(sketch.x + sketch.w, xs, 1), side(sketch.y, ys, -1), side(sketch.y + sketch.h, ys, 1)];
      return x1 - x0 > 5 && y1 - y0 > 5 ? { kind: 'box', x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
    }
    if (sketch.kind === 'round') { const [w, h] = [Math.max(grid, toGrid(sketch.w)), Math.max(grid, toGrid(sketch.h))]; const [cx, cy] = [toGrid(sketch.x + sketch.w / 2), toGrid(sketch.y + sketch.h / 2)]; return { kind: 'round', x: cx - w / 2, y: cy - h / 2, w, h }; }
    if (sketch.kind === 'corners') return { kind: 'corners', points: sketch.points.map((p) => land(p).p) };
    return sketch;
  };
  const finish = (points: [number, number][]) => {
    const sketch = meant(points);
    if (sketch && !(sketch.kind === 'line' && sketch.points.length < 2)) commit(sketch);
  };
  const commit = (sketch: Sketch) => {
    const box = 'points' in sketch ? boxOf([sketch.points]) : sketch;
    const t = pen === 'bar' ? tube : pen === 'board' ? 18 : 5;
    const flatKind = pen === 'bar' && (tool === 'draw' || tool === 'slot') && (sketch.kind === 'round' || sketch.kind === 'curve' || sketch.kind === 'blob');
    const z = depthFor(drawing, view, box, flatKind ? 5 : t, pen === 'cut' ? 'cut' : pen === 'bar' && !flatKind ? 'bar' : 'on');
    const bent = pen === 'bar' && tool !== 'draw' ? section_ : null; // the exact tools roll a real bar where a quick stroke is cut from plate
    const made = bent && tool === 'curve' && dots.length > 1 ? putDown(edits, [curveBar(view, z, bent, sketch.kind === 'blob' ? [...dots, dots[0]] : dots, sketch.kind === 'blob')])
        : bent && sketch.kind === 'round' ? putDown(edits, [newForm('ring', view, sketch.x + sketch.w / 2, sketch.y + sketch.h / 2, z, { section: bent, p: { d: Math.round(sketch.w), deg: 360 } })])
          : tool === 'slot' && 'points' in sketch ? putDown(edits, [slotOf(view, z, pullEnds!, pen)]) : addSketch(edits, view, sketch, pen, tube, z);
    onChange(made.edits);
    setChosen(made.ids);
  };
  const section_ = sectionOf({ size: tube });
  const pullEnds = drag?.kind === 'pull' ? ([drag.from, drag.to] as [[number, number], [number, number]]) : null;
  const pens_ = pressedPens.includes(tool);
  const dotted = tool === 'line' || tool === 'arc' || tool === 'curve';
  // Where the next point goes: the end of something, else straight on from the last in whole steps.
  const nextDot = (raw: [number, number], loose: boolean): [number, number] => {
    const spot = land(raw);
    const last = dots[dots.length - 1];
    if (dots.length > 2 && Math.hypot(raw[0] - dots[0][0], raw[1] - dots[0][1]) < 14 * k) return dots[0];
    if (loose) return [Math.round(raw[0]), Math.round(raw[1])];
    return spot.held || !last ? spot.p : stepped(last, raw, tool === 'line', toGrid);
  };
  const closing = (p: [number, number]) => dots.length > 2 && p[0] === dots[0][0] && p[1] === dots[0][1];
  const clear = () => { setDots([]); setOver(null); setTyped(''); };
  const endDots = (closed: boolean, points = dots) => {
    if (points.length > (closed ? 2 : 1)) { const sketch = penShape(tool, points, null, corners, closed); if (sketch) commit(sketch); }
    clear();
  };
  const putDot = (p: [number, number]) => {
    const last = dots[dots.length - 1];
    if (closing(p)) { endDots(true); return; }
    if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < Math.max(1, 6 * k)) { if (dots.length > 1) endDots(false); return; } // the same spot again ends it
    const all = [...dots, p];
    if (tool === 'arc' && all.length === 3) { const sketch = penShape('arc', all, null, corners, false); setDots(all); if (sketch) commitArc(all); clear(); return; }
    setDots(all); setOver(null); setTyped('');
  };
  const commitArc = (all: [number, number][]) => {
    const arc = arcThrough(all[0], all[1], all[2]);
    const sketch = penShape('arc', all, null, corners, false);
    if (!sketch || !arc) { setNotice('Those three points are in line.'); return; }
    if (pen !== 'bar') { commit(sketch); return; }
    const made = putDown(edits, [arcBar(view, depthFor(drawing, view, boxOf([(sketch as { points: Loop }).points]), tube, 'bar'), section_, arc)]);
    onChange(made.edits); setChosen(made.ids);
  };

  const working = shaping ? itemOf(edits, shaping) : undefined;
  const pair = (target: Element, name: string): Spot | null => { const raw = target.getAttribute(name); if (!raw) return null; const [loop, at_] = raw.split(',').map(Number); return { loop, at: at_ }; };
  const touchMenu = (event: { clientX: number; clientY: number; target: EventTarget }) => {
    if (!look || sizing) return;
    const target = event.target as Element;
    const spot = at(event);
    const id = target.getAttribute('data-part');
    const [node_, mid] = [pair(target, 'data-node'), pair(target, 'data-mid') ?? pair(target, 'data-edge')];
    const dim = target.getAttribute('data-dim') ?? undefined;
    setDrag(null);
    fingers.current.clear();
    if (node_) setNode(node_);
    else if (can === 'change' && id && !locked.includes(id) && !chosen.includes(id) && !mid && !dim) setChosen([id]);
    else if (!id && !mid && !dim) setChosen([]);
    let edge: Edge | undefined;
    if (mid && working?.type === 'shape') { const [x, y] = into(working, spot); edge = { ...mid, x, y }; }
    onMenu({ x: event.clientX, y: event.clientY, id: node_ || mid ? shaping : id && !locked.includes(id) ? id : null, spot: [Math.round(spot[0]), Math.round(spot[1])], ...(node_ ? { node: node_ } : {}), ...(edge ? { edge } : {}), ...(dim ? { dim } : {}) });
  };

  const down = (event: PointerEvent<SVGSVGElement>) => {
    if (!look) return;
    if (event.button === 2) return;
    window.clearTimeout(hold.current);
    if (event.pointerType !== 'mouse' && tool === 'select' && fingers.current.size === 0) { const { clientX, clientY, target } = event; hold.current = window.setTimeout(() => { hold.current = -1; touchMenu({ clientX, clientY, target }); }, 520); }
    setOpen('');
    setNotice('');
    (document.activeElement as HTMLElement | null)?.blur?.();
    svg.current!.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    pressed.current = [event.clientX, event.clientY];
    fingers.current.set(event.pointerId, [event.clientX, event.clientY]);
    if (fingers.current.size === 2) {
      window.clearTimeout(hold.current);
      const [a, b] = [...fingers.current.values()];
      pinch.current = { gap: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, look, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
      if (drag && !('started' in drag && drag.started) && drag.kind !== 'ink') setChosen(before.current);
      setDrag(null);
      return;
    }
    before.current = chosen;
    const from = at(event);
    const target = event.target as Element;
    setTyped('');
    if (holding && fingers.current.size === 1) { setDrag({ kind: 'pan', at: [event.clientX, event.clientY], look, moved: true }); return; }
    if (event.button !== 1 && sizing) { setRuled(null); setDrag({ kind: 'rule', from, to: from }); return; }
    if (event.button !== 1 && (dotted || tool === 'trim')) { if (dotted && !typed) setOver(nextDot(from, event.ctrlKey || event.metaKey)); setDrag({ kind: 'tap', part: target.getAttribute('data-part') }); return; }
    if (event.button !== 1 && pens_) { const p = land(from).p; setDrag({ kind: 'pull', from: p, to: p }); return; }
    if (event.button !== 1 && tool === 'lasso') { setDrag({ kind: 'loop', points: [from], keep: event.shiftKey ? chosen : [] }); return; }
    if (event.button !== 1 && tool === 'knife') { setDrag({ kind: 'cut', from, to: from }); return; }
    if (event.button !== 1 && tool === 'draw') { setDrag({ kind: 'ink', points: [from], tapped: target.getAttribute('data-part') }); return; }
    if (event.button !== 1 && tool === 'measure') { const p = mark_(from); setMeasured(null); setDrag({ kind: 'measure', from: p, to: p }); return; }
    if (event.button !== 1 && tool === 'comment') { setDrag({ kind: 'pan', at: [event.clientX, event.clientY], look, moved: false }); return; }
    if (event.button !== 1 && tool === 'size') { const p = mark_(from); setDrag({ kind: 'measure', from: p, to: p }); return; }
    if (working && event.button !== 1) {
      const [corner, mid] = [pair(target, 'data-node'), pair(target, 'data-mid')];
      if (corner) { setNode(corner); setDrag({ kind: 'node', base: edits, spot: corner, started: false }); return; }
      if (mid) { setNode(null); setDrag({ kind: 'mid', base: edits, spot: mid, started: false }); return; }
      if (target.getAttribute('data-edge')) return;
      if (target.getAttribute('data-part') !== shaping) { setShaping(null); setNode(null); }
    }
    const handle = target.getAttribute('data-handle');
    const others = (ids: string[]) => [...rects].filter(([id]) => !ids.includes(id)).map(([, rect]) => rect);
    if (handle && chosen.length === 1) {
      const rect = rectFor(chosen[0])!;
      if (handle === 'turn') setDrag({ kind: 'turn', base: edits, id: chosen[0], started: false });
      else { const [sx, sy] = handle.split(',').map(Number); setDrag({ kind: 'size', from, base: edits, id: chosen[0], sx, sy, rect, others: others(chosen), started: false }); }
      return;
    }
    if (event.button === 1) { setDrag({ kind: 'pan', at: [event.clientX, event.clientY], look, moved: false }); return; }
    const id = target.getAttribute('data-part');
    if (can !== 'change') { setDrag({ kind: 'pan', at: [event.clientX, event.clientY], look, moved: false }); return; }
    if (id && !locked.includes(id)) {
      const ids = event.shiftKey ? (chosen.includes(id) ? chosen.filter((item) => item !== id) : [...chosen, id]) : chosen.includes(id) ? chosen : [id];
      setChosen(ids);
      const list = ids.map(rectFor).filter((rect): rect is Rect => Boolean(rect));
      if (!list.length) return;
      const x = Math.min(...list.map((rect) => rect.x));
      const y = Math.min(...list.map((rect) => rect.y));
      const rect = { x, y, w: Math.max(...list.map((item) => item.x + item.w)) - x, h: Math.max(...list.map((item) => item.y + item.h)) - y, near: Math.min(...list.map((item) => item.near)), far: Math.max(...list.map((item) => item.far)) };
      // Alt leaves the first one where it is and drags out a copy.
      const made = event.altKey ? repeat(edits, drawing, ids, view, 1, 0, 0) : null;
      const rest = others(made ? [] : ids);
      setDrag({ kind: 'move', from, base: made?.edits ?? edits, rect, others: rest, places: twinSpots(boxIn(rect), rest.map(boxIn), [0, 1]).filter(([a, b]) => Math.hypot(a, b) > 0.5), ids: made?.ids ?? ids, started: false, copy: Boolean(made) });
    } else if (event.pointerType === 'mouse') setDrag({ kind: 'box', from, to: from, keep: event.shiftKey ? chosen : [] });
    else setDrag({ kind: 'pan', at: [event.clientX, event.clientY], look, moved: false });
  };

  const move = (event: PointerEvent<SVGSVGElement>) => {
    if (fingers.current.has(event.pointerId)) fingers.current.set(event.pointerId, [event.clientX, event.clientY]);
    if (pinch.current && fingers.current.size === 2) {
      const [a, b] = [...fingers.current.values()];
      const start = pinch.current;
      const next = Math.min(farthest, Math.max(0.05, (start.look.k * start.gap) / (Math.hypot(a[0] - b[0], a[1] - b[1]) || 1)));
      const box = svg.current!.getBoundingClientRect();
      const [px, py] = [start.at[0] - box.left - area[0] / 2, start.at[1] - box.top - area[1] / 2];
      const [qx, qy] = [(a[0] + b[0]) / 2 - box.left - area[0] / 2, (a[1] + b[1]) / 2 - box.top - area[1] / 2];
      setLook({ k: next, x: start.look.x + px * start.look.k - qx * next, y: start.look.y - py * start.look.k + qy * next });
      return;
    }
    if (drag && 'started' in drag && drag.started) window.clearTimeout(hold.current);
    if (hold.current > 0 && event.pointerType !== 'mouse' && before.current && Math.hypot(event.clientX - (pressed.current?.[0] ?? event.clientX), event.clientY - (pressed.current?.[1] ?? event.clientY)) > 8) window.clearTimeout(hold.current);
    if (look && dotted && fingers.current.size < 2 && !typed) setOver(nextDot(at(event), event.ctrlKey || event.metaKey));
    if (!drag || !look || drag.kind === 'tap') return;
    const begin = () => { if (!('started' in drag) || drag.started) return; mark(); if (drag.kind === 'move' && drag.copy) setChosen(drag.ids); setDrag({ ...drag, started: true }); };
    if (drag.kind === 'pan') { setLook({ ...drag.look, x: drag.look.x - (event.clientX - drag.at[0]) * k, y: drag.look.y + (event.clientY - drag.at[1]) * k }); if (!drag.moved && Math.hypot(event.clientX - drag.at[0], event.clientY - drag.at[1]) > 5) setDrag({ ...drag, moved: true }); return; }
    const [x, y] = at(event);
    if (drag.kind === 'ink') {
      // Fast strokes arrive as several points at once.
      const more = (event.nativeEvent.getCoalescedEvents?.() ?? []).map(at);
      setDrag((now) => (now?.kind === 'ink' ? { ...now, points: [...now.points, ...(more.length ? more : [[x, y] as [number, number]])] } : now));
      return;
    }
    if (drag.kind === 'node' || drag.kind === 'mid') {
      if (!drag.started && Math.hypot(event.clientX - pressed.current![0], event.clientY - pressed.current![1]) < 4) return;
      begin();
      reshape(drag, x, y, event.ctrlKey || event.metaKey, event.altKey);
      return;
    }
    if (drag.kind === 'measure') { setDrag({ ...drag, to: mark_([x, y], drag.from) }); return; }
    if (drag.kind === 'rule') { setDrag({ ...drag, to: [x, y] }); return; }
    if (drag.kind === 'loop') { setDrag((now) => (now?.kind === 'loop' ? { ...now, points: [...now.points, [x, y]] } : now)); return; }
    if (drag.kind === 'cut') { setDrag({ ...drag, to: event.shiftKey ? [x, y] : straighten(drag.from, [x, y], 4) }); return; }
    if (drag.kind === 'pull') { const p = event.ctrlKey || event.metaKey ? [Math.round(x), Math.round(y)] as [number, number] : land([x, y]).p; if (event.shiftKey && tool === 'box') { const by = Math.max(Math.abs(p[0] - drag.from[0]), Math.abs(p[1] - drag.from[1])); setDrag({ ...drag, to: [drag.from[0] + by * Math.sign(p[0] - drag.from[0] || 1), drag.from[1] + by * Math.sign(p[1] - drag.from[1] || 1)] }); } else setDrag({ ...drag, to: tool === 'slot' || tool === 'sides' ? straighten(drag.from, p, 5) : p }); return; }
    if (drag.kind === 'box') { setDrag({ ...drag, to: [x, y] }); return; }
    if (drag.kind === 'turn') {
      const item = itemOf(drag.base, drag.id)!;
      const { across, up } = ways[item.view];
      const middle = worldAt(item, 0, 0);
      const raw = (Math.atan2(y - middle[up], x - middle[across]) * 180) / Math.PI - 90;
      const near = Math.round(raw / 15) * 15;
      begin();
      onChange(setItem(drag.base, drag.id, { turn: ((Math.round(Math.abs(raw - near) < 4 ? near : raw) % 360) + 360) % 360 }), false);
      return;
    }
    const free = event.ctrlKey || event.metaKey; // no snapping
    let dx = x - drag.from[0];
    let dy = y - drag.from[1];
    if (!drag.started && Math.hypot(dx, dy) < 4 * k) return;
    begin();
    const stopsX = stopsOf(drag.others, 'x');
    const stopsY = stopsOf(drag.others, 'y');
    if (drag.kind === 'move') {
      if (event.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const r = drag.rect;
      // Close to where its twin says it belongs, it goes right in, in depth too.
      const place = free ? undefined : drag.places.map((one) => ({ one, off: Math.hypot(one[0] - dx, one[1] - dy) })).sort((a, b) => a.off - b.off)[0];
      const home = place && place.off < 28 * k ? place.one : null;
      setTwin(place ? { x: r.x + place.one[0], y: r.y + place.one[1], w: r.w, h: r.h, on: Boolean(home) } : null);
      if (home) { setGuides([]); onChange(shift(drag.base, drag.ids, view, ...home), false); return; }
      // Going straight across or up is what people mean most of the time, so a small drift the other way is ignored.
      const sx = !free && Math.abs(dx) < Math.max(6 * k, Math.abs(dy) * 0.08) && Math.abs(dy) > Math.abs(dx) ? { by: -dx, to: undefined } : snap([r.x + dx, r.x + r.w + dx, r.x + r.w / 2 + dx], stopsX, free);
      const sy = !free && Math.abs(dy) < Math.max(6 * k, Math.abs(dx) * 0.08) && Math.abs(dx) > Math.abs(dy) ? { by: -dy, to: undefined } : snap([r.y + dy, r.y + r.h + dy, r.y + r.h / 2 + dy], stopsY, free);
      const still = event.shiftKey;
      setGuides([...(sx.to !== undefined && !(still && dx === 0) ? [{ x: sx.to }] : []), ...(sy.to !== undefined && !(still && dy === 0) ? [{ y: sy.to }] : [])]);
      onChange(shift(drag.base, drag.ids, view, still && dx === 0 ? 0 : dx + sx.by, still && dy === 0 ? 0 : dy + sy.by), false);
      return;
    }
    // Stretching: the far side stays where it is.
    const { rect: r, sx, sy, id } = drag;
    const item = itemOf(drag.base, id);
    if (item?.type === 'bar' && item.join) { // its end goes where a pen would put it
      const ends = endsOf(item);
      const still = ends[sx > 0 ? 0 : 1];
      const free = ends[sx > 0 ? 1 : 0];
      const spot = land([free[0] + dx, free[1] + dy]);
      const to = free ? [free[0] + dx, free[1] + dy] as [number, number] : straighten(still, spot.p, spot.held ? 1 : 5);
      if (Math.hypot(to[0] - still[0], to[1] - still[1]) > 20) onChange(setItem(drag.base, id, sx > 0 ? fromEnds(still, to) : fromEnds(to, still)), false);
      return;
    }
    const plain = !((item?.turn ?? 0) % 90);
    const gx = sx && plain ? snap([(sx > 0 ? r.x + r.w : r.x) + dx], stopsX, free) : { by: 0, to: undefined };
    const gy = sy && plain ? snap([(sy > 0 ? r.y + r.h : r.y) + dy], stopsY, free) : { by: 0, to: undefined };
    setGuides([...(gx.to !== undefined ? [{ x: gx.to }] : []), ...(gy.to !== undefined ? [{ y: gy.to }] : [])]);
    onChange(stretched(drag.base, drawing, id, view, sx, sy, dx + gx.by, dy + gy.by, event.shiftKey, r), false);
  };

  // A corner, or the middle of an edge, following the hand.
  const reshape = ({ kind, base, spot }: { kind: 'node' | 'mid'; base: Edits; spot: Spot }, x: number, y: number, loose: boolean, split: boolean) => {
    const item = itemOf(base, shaping!);
    if (!item) return;
    const others = (points: [number, number][], skip: number): [number, number] => {
      const rest = points.filter((_, i) => i !== skip);
      const near = loose ? null : [...rest, ...spots].map((p) => ({ p, d: Math.hypot(p[0] - x, p[1] - y) })).sort((a, b) => a.d - b.d)[0];
      if (near && near.d < 9 * k && !rest.includes(near.p)) return near.p;
      const [gx, gy] = [loose ? null : closest(x, [...rest.map((p) => p[0]), ...stopsOf([], 'x')], 7 * k), loose ? null : closest(y, [...rest.map((p) => p[1]), ...stopsOf([], 'y')], 7 * k)];
      setGuides([...(gx !== null ? [{ x: gx }] : []), ...(gy !== null ? [{ y: gy }] : [])]);
      return [gx ?? (loose ? x : toGrid(x)), gy ?? (loose ? y : toGrid(y))];
    };
    if (item.type === 'shape') {
      const path = nodesIn(item);
      const nodes = path[spot.loop];
      if (!nodes) return;
      if (kind === 'node') { onChange(setPath(base, item.id, moveNode(path, spot, ...into(item, others(nodes.map((n) => outOf(item, [n[0], n[1]])), spot.at)))), false); return; }
      const [a, b] = [nodes[spot.at], nodes[(spot.at + 1) % nodes.length]];
      const [px, py] = into(item, [x, y]);
      if (split) { onChange(setPath(base, item.id, addNode(path, spot, ...into(item, others(nodes.map((n) => outOf(item, [n[0], n[1]])), -1)))), false); return; } // Alt pulls out a new corner instead of a curve
      const [dx, dy] = [(b[0] - a[0]) * item.w, (b[1] - a[1]) * item.h];
      const long = Math.hypot(dx, dy) || 1;
      const bow = (((px - a[0]) * item.w * dy - (py - a[1]) * item.h * dx) / long / long) * 2;
      onChange(setPath(base, item.id, setBow(path, spot, Math.abs(bow) < 0.03 ? 0 : Math.abs(Math.abs(bow) - 1) < 0.04 ? Math.sign(bow) : bow)), false);
      return;
    }
    if (item.type === 'bar') { // pulling its middle bends it
      const ends = endsOf(item);
      if (kind === 'node') { onChange(setItem(base, item.id, spot.at ? fromEnds(ends[0], others(ends, 1)) : fromEnds(others(ends, 0), ends[1])), false); return; }
      const deep = profileOf(sectionOf(item))!.h;
      const made = bendable(base, drawing, item.id, 0.01, Math.ceil((deep * 3) / 5) * 5);
      const bent = itemOf(made.edits, item.id);
      if (bent?.type === 'form') { const p = ontoLine(bent, others(ends, -1)); onChange(setLine(made.edits, item.id, bent.line!.map((one, i) => (i === 1 ? p : one))), false); }
      return;
    }
    const p = ontoLine(item, others(pointsOf(item), kind === 'node' ? spot.at : -1));
    const list = item.line!;
    onChange(setLine(base, item.id, kind === 'node' ? list.map((one, i) => (i === spot.at ? p : one)) : [...list.slice(0, spot.at + 1), p, ...list.slice(spot.at + 1)]), false);
  };

  const up = (event: PointerEvent<SVGSVGElement>) => {
    window.clearTimeout(hold.current);
    if (hold.current === -1) { hold.current = 0; fingers.current.delete(event.pointerId); return; }
    fingers.current.delete(event.pointerId);
    if (fingers.current.size < 2) pinch.current = null;
    if (drag?.kind === 'ink') {
      const travel = boxOf([drag.points]);
      if (Math.hypot(travel.w, travel.h) < 12 * k) setChosen(drag.tapped ? [drag.tapped] : []);
      else finish(drag.points);
    }
    if (drag?.kind === 'tap' && event.type === 'pointerup') {
      if (dotted) putDot(nextDot(at(event), event.ctrlKey || event.metaKey));
      else if (drag.part && !locked.includes(drag.part)) { const made = trimAt(edits, drawing, drag.part, at(event)); if (made.edits === edits) setNotice('Only bars you see side on can be trimmed.'); else onChange(made.edits); }
    }
    if (drag?.kind === 'pull' && Math.hypot(drag.to[0] - drag.from[0], drag.to[1] - drag.from[1]) > 6 * k) { const sketch = penShape(tool, [drag.from], drag.to, corners, false, pen === 'bar' ? tube : 0); if (sketch) commit(sketch); }
    if (drag?.kind === 'cut' && Math.hypot(drag.to[0] - drag.from[0], drag.to[1] - drag.from[1]) > 6 * k) { const made = knife(edits, drawing, view, drag.from, drag.to, chosen.length ? chosen : undefined); if (made.ids.length) { onChange(made.edits); setChosen(made.ids); } else setNotice('Draw it right across what you want cut.'); }
    if (drag?.kind === 'loop') { const all = [...shadows.map(({ id, loops }) => ({ id, loops })), ...cuts.map((item) => { const r = itemRect(item, view); return { id: item.id, loops: [[[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]] as Loop] }; })]; const found = [...new Set([...drag.keep, ...lassoIds(all, drag.points, touching)])].filter((id) => !locked.includes(id)); setChosen(found); if (found.length) setTool('select'); }
    if (drag?.kind === 'rule' && Math.hypot(drag.to[0] - drag.from[0], drag.to[1] - drag.from[1]) > 20 * k) setRuled({ from: drag.from, to: drag.to });
    if (drag?.kind === 'measure' && tool === 'size') { if (Math.hypot(drag.to[0] - drag.from[0], drag.to[1] - drag.from[1]) > 3 * k) { const [a, b] = [drag.from, drag.to]; const long = Math.hypot(b[0] - a[0], b[1] - a[1]); const [mx, my] = [(a[0] + b[0]) / 2 - whole.x - whole.w / 2, (a[1] + b[1]) / 2 - whole.y - whole.h / 2]; const side = (-(b[1] - a[1]) * mx + (b[0] - a[0]) * my) / long >= 0 ? 1 : -1; onChange(putIn(edits, 'dims', newKeyIn(edits.more?.dims, 'd'), { view, a: a.map((n) => Math.round(n * 10) / 10) as [number, number], b: b.map((n) => Math.round(n * 10) / 10) as [number, number], off: Math.round(side * 34 * k) })); } }
    else if (drag?.kind === 'measure') setMeasured(Math.hypot(drag.to[0] - drag.from[0], drag.to[1] - drag.from[1]) > 3 * k ? { from: drag.from, to: drag.to, view } : null);
    if (drag?.kind === 'pan' && !drag.moved && event.button !== 1) { if (tool === 'comment' && event.type === 'pointerup') { const [x, y] = at(event); if (Math.max(Math.abs(x), Math.abs(y)) < 20000) onPin({ view, x, y }); } else setChosen([]); }
    if (drag?.kind === 'box') { // pulled to the left, it takes whatever it touches
      const [x0, x1] = [Math.min(drag.from[0], drag.to[0]), Math.max(drag.from[0], drag.to[0])];
      const [y0, y1] = [Math.min(drag.from[1], drag.to[1]), Math.max(drag.from[1], drag.to[1])];
      const small = Math.hypot(x1 - x0, y1 - y0) < 4 * k;
      setChosen(small ? drag.keep : [...new Set([...drag.keep, ...[...rects, ...cuts.map((item): [string, Rect] => [item.id, itemRect(item, view)])].filter(([, r]) => (drag.to[0] < drag.from[0] ? r.x <= x1 && r.x + r.w >= x0 && r.y <= y1 && r.y + r.h >= y0 : r.x >= x0 && r.x + r.w <= x1 && r.y >= y0 && r.y + r.h <= y1)).map(([id]) => id).filter((id) => !locked.includes(id))])]);
    }
    // Tapped again on the same spot, it lets go of this piece and takes the one behind it.
    if (drag?.kind === 'move' && !drag.started && event.type === 'pointerup' && !event.shiftKey && chosen.length === 1) {
      const under = new Set(document.elementsFromPoint(event.clientX, event.clientY).map((one) => one.getAttribute('data-part')));
      const stack = [...new Set([...cuts.map((item) => item.id), ...shadows.map(({ id }) => id).reverse()])].filter((id) => under.has(id) && !locked.includes(id));
      const now = event.timeStamp;
      const again = tapped.current && Math.hypot(tapped.current.x - event.clientX, tapped.current.y - event.clientY) < 8;
      if (!again && stack.length) { if (stack[0] !== chosen[0]) setChosen([stack[0]]); } else if (again && now - tapped.current!.t > 380 && stack.length > 1) setChosen([stack[(stack.indexOf(chosen[0]) + 1) % stack.length]]);
      tapped.current = { x: event.clientX, y: event.clientY, t: now };
    }
    setDrag(null);
    setGuides([]);
    setTwin(null);
  };

  // eslint-disable-next-line react-hooks/set-state-in-effect -- another tool or side starts clean
  useEffect(() => { clear(); }, [tool, view]);
  const choose = (next: ToolName) => { setTool(next); setOpen(''); setMeasured(null); };
  const copyOut = (cut: boolean) => { clipIn(lift(edits, drawing, chosen)); if (cut) { onChange(remove(edits, chosen)); setChosen([]); } };
  const paste = (spot?: [number, number]) => {
    let made: { edits: Edits; ids: string[] };
    try { made = putDown(edits, clipped()); } catch { return; }
    if (!made.ids.length) return;
    const box = joinRects(made.ids.map((id) => itemRect(itemOf(made.edits, id)!, view)));
    const [dx, dy] = spot ? [Math.round(spot[0] - box.x - box.w / 2), Math.round(spot[1] - box.y - box.h / 2)] : [40, view === 'top' ? 40 : 0];
    onChange(shift(made.edits, made.ids, view, dx, dy));
    setChosen(made.ids);
  };
  useEffect(() => { canPaste(clipped().length > 0); });
  // eslint-disable-next-line react-hooks/immutability -- the studio reaches the editor through this
  useEffect(() => { pad.current = { show: () => { // only when what was added is out of sight
    const list = chosen.map(rectFor).filter((rect): rect is Rect => Boolean(rect)); const [w, h] = [area[0] * k * 0.46, area[1] * k * 0.42]; if (look && list.some((r) => r.x < look.x - w || r.x + r.w > look.x + w || r.y < look.y - h || r.y + r.h > look.y + h)) fit(); }, fit: () => fit(), fitChosen: () => { const list = chosen.map(rectFor).filter((rect): rect is Rect => Boolean(rect)); if (list.length) fit(area, joinRects(list)); }, zoom, copy: () => { copyOut(false); canPaste(true); }, cut: () => { copyOut(true); canPaste(true); }, paste, open: (what) => { setTool('select'); setOpen(what); } }; return () => { pad.current = null; }; });

  const keys = (event: React.KeyboardEvent) => {
    if ((event.target as Element).closest('input,select,textarea')) return;
    const command = event.ctrlKey || event.metaKey;
    if (event.key === ' ' && !typed) { if (!(event.target as Element).closest('button')) { event.preventDefault(); setHolding(true); } return; }
    if (event.key === 'Escape') {
      if (dots.length) clear(); else if (measured) setMeasured(null); else if (shaping) { setShaping(null); setNode(null); } else if (open) setOpen(''); else if (typed) setTyped(''); else if (tool !== 'select' && can === 'change') choose('select'); else if (chosen.length) setChosen([]); else if (full) onFull(); else return;
      event.preventDefault();
      return;
    }
    if (can !== 'change') return;
    if (dots.length) {
      const last = dots[dots.length - 1];
      if (event.key === 'Enter' && typed) { event.preventDefault(); const long = sum(typed, unit); if (long !== null && long >= 1 && long <= 20000) { const to = over ?? [last[0] + 100, last[1]]; const d = Math.hypot(to[0] - last[0], to[1] - last[1]) || 1; putDot([Math.round((last[0] + ((to[0] - last[0]) * long) / d) * 10) / 10, Math.round((last[1] + ((to[1] - last[1]) * long) / d) * 10) / 10]); } return; }
      if (event.key === 'Enter') { event.preventDefault(); endDots(false); return; }
      if (event.key === 'Backspace') { event.preventDefault(); if (typed) setTyped(typed.slice(0, -1)); else setDots(dots.slice(0, -1)); return; }
      if (!command && !event.altKey && (/^[\d.]$/.test(event.key) || (typed && /^[-+*/()a-z ]$/i.test(event.key)))) { event.preventDefault(); setTyped((now) => (now + event.key).slice(0, 24)); return; }
    }
    // Draw a line, type its length, press Enter. Sums and units work too.
    if (chosen.length === 1 && !command && !event.altKey && (/^[\d.]$/.test(event.key) || (typed && /^[-+*/()a-z ]$/i.test(event.key)))) { event.preventDefault(); setTyped((now) => (now + event.key).slice(0, 24)); return; }
    if (typed && event.key === 'Backspace') { event.preventDefault(); setTyped(typed.slice(0, -1)); return; }
    if (typed && event.key === 'Enter') { event.preventDefault(); const to = sum(typed, unit); if (to !== null && to >= 5 && to <= 6000) onChange(lengthTo(edits, drawing, chosen[0], view, to)); setTyped(''); return; }
    const by = event.shiftKey ? 50 : event.ctrlKey ? 1 : 5;
    const step = ({ ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, by], ArrowDown: [0, -by] } as Record<string, [number, number]>)[event.key];
    if (step && working?.type === 'shape' && node) { event.preventDefault(); const path = nodesIn(working); const now = path[node.loop]?.[node.at]; if (now) { const [x, y] = outOf(working, [now[0], now[1]]); onChange(setPath(edits, working.id, moveNode(path, node, ...into(working, [x + step[0], y + step[1]])))); } return; }
    if (step && chosen.length) { event.preventDefault(); onChange(shift(edits, chosen, view, ...step)); }
  };

  const put = (thing: NewThing) => {
    // Into the middle of what is on screen, so it lands where you are working.
    const spot = look && look.x > whole.x && look.x < whole.x + whole.w && look.y > whole.y && look.y < whole.y + whole.h ? { x: look.x, y: look.y } : undefined;
    const made = addThing(edits, drawing, view, thing, spot);
    onChange(made.edits);
    setChosen(made.ids);
    setOpen('');
  };

  const one = chosen.length === 1 ? chosen[0] : null;
  const oneRect = one ? rectFor(one) : null;
  const oneItem = one ? itemOf(edits, one) : undefined;
  const facing = oneItem ? oneItem.view === view : true;
  const gaps = one && oneRect && !drag?.kind.match(/turn|box|pan/) ? gapsOf(oneRect, [...rects].filter(([id]) => id !== one).map(([, rect]) => rect)) : null;
  const handles = one && oneRect && facing && tool === 'select' && !sizing && can === 'change' && shaping !== one ? handlesFor(drawing, edits, one, view, oneRect) : [];
  const ghost = drag?.kind === 'ink' ? meant(drag.points) : drag?.kind === 'pull' ? penShape(tool, [drag.from], drag.to, corners, false, pen === 'bar' ? tube : 0) : dots.length ? penShape(tool, dots, over, corners, Boolean(over && closing(over))) : null;
  const X = (x: number) => (x - (look?.x ?? 0)) / k + area[0] / 2;
  const Y = (y: number) => ((look?.y ?? 0) - y) / k + area[1] / 2;
  const canCut = drawing.parts.length > 0; // boards, or straight through a bar

  const faces = drawing.parts.some((part) => part.kind === 'board' && Math.abs(part.u[ways[view].into]) < 0.01 && Math.abs(part.v[ways[view].into]) < 0.01);
  const kinds = <div className="draw-switch" role="group" aria-label="Add"><button type="button" aria-pressed={open === 'shapes'} onClick={() => setOpen('shapes')}>Shape</button><button type="button" aria-pressed={open === 'letters'} onClick={() => setOpen('letters')}>Letters</button><Picture canCut={faces} onPick={put} say={setNotice} /></div>;

  return (
    <div className="draw-edit" onKeyDown={keys} onKeyUp={(event) => { if (event.key === ' ') setHolding(false); }} onBlur={() => setHolding(false)}>
      <svg ref={svg} tabIndex={0} className={holding ? 'draw-canvas-2d is-hand' : sizing || tool !== 'select' ? 'draw-canvas-2d is-pen' : 'draw-canvas-2d'} onContextMenu={(event) => { event.preventDefault(); if (hold.current !== -1) touchMenu(event); }} onDoubleClick={(event) => { if (!look || can !== 'change' || tool !== 'select') return; const target = event.target as Element; const mid = pair(target, 'data-mid') ?? pair(target, 'data-edge'); if (mid && working?.type === 'shape') { onChange(setPath(edits, working.id, addNode(nodesIn(working), mid, ...into(working, at(event))))); return; } const id = target.getAttribute('data-part'); if (id && !locked.includes(id)) setShaping(id); }} role="application" aria-label={can === 'change' ? 'Editor. Tap a piece to change it.' : 'The drawing.'} onPointerDown={down} onPointerMove={(event) => { move(event); if (live && look) { const [x, y] = at(event); live.point({ view, x: Math.round(x), y: Math.round(y), ids: chosen.slice(0, 30) }); } }} onPointerLeave={() => live?.point(null)} onPointerUp={up} onPointerCancel={up}>
        {look && (
          <>
            {grid_ && <Grid look={look} area={area} />}
            {underlay && <image href={underlay.url} x={X(underlay.x) - underlay.w / k / 2} y={Y(underlay.y) - underlay.h / k / 2} width={underlay.w / k} height={underlay.h / k} preserveAspectRatio="none" opacity={sizing ? 0.9 : 0.45} transform={`rotate(${underlay.turn} ${X(underlay.x)} ${Y(underlay.y)})`} />}
            {empty && !underlay && <line className="draw-floor" x1={X(0)} x2={X(sheetRect.w)} y1={Y(0)} y2={Y(0)} />}
            <g transform={`translate(${area[0] / 2 - look.x / k} ${area[1] / 2 + look.y / k}) scale(${1 / k})`}>
              {art.map((item, index) => (item.k === 'poly' ? <path key={index} d={`M${item.pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}${item.open ? '' : 'Z'}`} fill={item.fill ?? 'none'} stroke={item.stroke} strokeWidth="1.1" vectorEffect="non-scaling-stroke" strokeLinejoin="round" /> : null))}
              {cuts.map((item) => <path key={item.id} d={outlineIn(item, view)} className="draw-cut" vectorEffect="non-scaling-stroke" />)}
              {reach.map(({ id, d }, index) => <path key={index} d={d} data-part={id} fillRule="evenodd" className={chosen.includes(id) ? 'draw-hit is-chosen' : pointed === id ? 'draw-hit is-pointed' : 'draw-hit'} vectorEffect="non-scaling-stroke" />)}
              {cuts.map((item) => <path key={item.id} d={outlineIn(item, view)} data-part={item.id} className={chosen.includes(item.id) ? 'draw-hit is-chosen' : pointed === item.id ? 'draw-hit is-pointed' : 'draw-hit'} vectorEffect="non-scaling-stroke" />)}
            </g>
            {lines_.map(([id, one]) => <line key={id} className="draw-ruler" {...(one.way === 'x' ? { x1: X(one.at), x2: X(one.at), y1: 0, y2: area[1] } : { x1: 0, x2: area[0], y1: Y(one.at), y2: Y(one.at) })} />)}
            {Object.entries(edits.more?.dims ?? {}).filter(([, one]) => one.view === view).map(([id, one]) => <g key={id} className="draw-dim">{dimArt(one, ([x, y]) => [X(x), Y(y)], 13, say).map((part_, i) => (part_.k === 'poly' ? <path key={i} data-dim={id} d={`M${part_.pts.map((p) => p.join(' ')).join('L')}`} /> : part_.k === 'text' ? <text key={i} data-dim={id} x={part_.x} y={part_.y} transform={part_.turn ? `rotate(-90 ${part_.x} ${part_.y})` : undefined}>{part_.s}</text> : null))}</g>)}
            {working && working.view === view && canShape(working) && can === 'change' && <Nodes item={working} node={node} X={X} Y={Y} />}
            {twin && <rect className={twin.on ? 'draw-ghost is-on' : 'draw-ghost'} x={X(twin.x)} y={Y(twin.y + twin.h)} width={twin.w / k} height={twin.h / k} />}
            {guides.map((guide, index) => <line key={index} className="draw-guide" {...(guide.x !== undefined ? { x1: X(guide.x), x2: X(guide.x), y1: 0, y2: area[1] } : { x1: 0, x2: area[0], y1: Y(guide.y!), y2: Y(guide.y!) })} />)}
            {widest && view === 'front' && !chosen.length && <g className="draw-widest"><circle cx={X(widest.x)} cy={Y(widest.y)} r={widest.d / 2 / k} /><text x={X(widest.x)} y={Y(widest.y) + 5}>{widest.d}</text></g>}
            {gaps && oneRect && (
              <g className="draw-gaps">
                {gaps.left ? <Gap a={[X(oneRect.x - gaps.left), Y(oneRect.y + oneRect.h / 2)]} b={[X(oneRect.x), Y(oneRect.y + oneRect.h / 2)]} value={gaps.left} /> : null}
                {gaps.right ? <Gap a={[X(oneRect.x + oneRect.w), Y(oneRect.y + oneRect.h / 2)]} b={[X(oneRect.x + oneRect.w + gaps.right), Y(oneRect.y + oneRect.h / 2)]} value={gaps.right} /> : null}
                {gaps.down ? <Gap a={[X(oneRect.x + oneRect.w / 2), Y(oneRect.y)]} b={[X(oneRect.x + oneRect.w / 2), Y(oneRect.y - gaps.down)]} value={gaps.down} /> : null}
                {gaps.up ? <Gap a={[X(oneRect.x + oneRect.w / 2), Y(oneRect.y + oneRect.h)]} b={[X(oneRect.x + oneRect.w / 2), Y(oneRect.y + oneRect.h + gaps.up)]} value={gaps.up} /> : null}
              </g>
            )}
            {drag?.kind === 'ink' && <path className="draw-ink" d={`M${drag.points.map(([x, y]) => `${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join('L')}`} />}
            {drag?.kind === 'loop' && <path className="draw-lasso" d={`M${drag.points.map(([x, y]) => `${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join('L')}Z`} />}
            {drag?.kind === 'cut' && <line className="draw-saw" x1={X(drag.from[0])} y1={Y(drag.from[1])} x2={X(drag.to[0])} y2={Y(drag.to[1])} />}
            {ghost && <Ghost sketch={ghost} pen={pen} tube={tube} X={X} Y={Y} k={k} />}
            {(drag?.kind === 'rule' || ruled) && (() => { const { from, to } = drag?.kind === 'rule' ? drag : ruled!; return <g className="draw-rule"><line x1={X(from[0])} y1={Y(from[1])} x2={X(to[0])} y2={Y(to[1])} /><circle cx={X(from[0])} cy={Y(from[1])} r="4" /><circle cx={X(to[0])} cy={Y(to[1])} r="4" /></g>; })()}
            {(() => { const line = drag?.kind === 'measure' ? drag : measured?.view === view ? measured : null; if (!line) return null; const { from, to } = line; const [dx, dy] = [Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])]; const angle = Math.round((Math.atan2(dy, dx) * 1800) / Math.PI) / 10; const words = `${shownIn(Math.round(Math.hypot(dx, dy) * 10) / 10, unit)}${dx > 0.5 && dy > 0.5 ? ` (${say(dx)} across, ${say(dy)} up, ${angle}°)` : ''}`; const wide = words.length * 7.2 + 16; const [mx, my] = [(X(from[0]) + X(to[0])) / 2, (Y(from[1]) + Y(to[1])) / 2]; return <g className="draw-rule is-measure"><line x1={X(from[0])} y1={Y(from[1])} x2={X(to[0])} y2={Y(to[1])} /><circle cx={X(from[0])} cy={Y(from[1])} r="4" /><circle cx={X(to[0])} cy={Y(to[1])} r="4" /><rect x={mx - wide / 2} y={my - 12} width={wide} height="24" rx="5" /><text x={mx} y={my + 5}>{words}</text></g>; })()}
            {notes.map((note, i) => (note.view === view && (!note.done || note.id === openNote) ? <g key={note.id} className={note.id === openNote ? 'draw-pin is-open' : 'draw-pin'} transform={`translate(${X(note.x!)} ${Y(note.y!)})`} onPointerDown={(event) => { event.stopPropagation(); onNote(note.id); }}><path d="M0 0L-6 -9A13 13 0 1 1 6 -9Z" /><text y="-17">{i + 1}</text></g> : null))}
            {pin?.view === view && <g className="draw-pin is-new" transform={`translate(${X(pin.x)} ${Y(pin.y)})`}><path d="M0 0L-6 -9A13 13 0 1 1 6 -9Z" /></g>}
            {dots.map(([x, y], i) => <circle key={i} className={i ? 'draw-dot-at' : 'draw-dot-at is-first'} cx={X(x)} cy={Y(y)} r="5" />)}
            {dots.length > 0 && over && (typed || tool !== 'line' || dots.length > 1) && (() => { const last = dots[dots.length - 1]; const [dx, dy] = [over[0] - last[0], over[1] - last[1]]; return <text className={typed ? 'draw-tag is-typed' : 'draw-tag'} x={X(over[0])} y={Y(over[1]) - 18}>{typed || `${say(Math.hypot(dx, dy))}${Math.abs(dx) > 0.5 && Math.abs(dy) > 0.5 ? `, ${Math.round((Math.atan2(dy, dx) * 1800) / Math.PI) / 10}°` : ''}`}</text>; })()}
            {typed && oneRect && !dots.length && <text className="draw-tag is-typed" x={X(oneRect.x + oneRect.w / 2)} y={Y(oneRect.y + oneRect.h) - 16}>{typed}</text>}
            <Scale k={k} area={area} />
            {live && <Hands live={live} view={view} X={X} Y={Y} rectFor={rectFor} />}
            {drag?.kind === 'box' && <rect className="draw-marquee" x={X(Math.min(drag.from[0], drag.to[0]))} y={Y(Math.max(drag.from[1], drag.to[1]))} width={Math.abs(drag.to[0] - drag.from[0]) / k} height={Math.abs(drag.to[1] - drag.from[1]) / k} />}
            {handles.map((handle) => (
              <g key={handle.name} transform={`translate(${X(handle.x) + handle.ox} ${Y(handle.y) + handle.oy})`} className={handle.name === 'turn' ? 'draw-handle is-turn' : 'draw-handle'}>
                {handle.name === 'turn' ? <circle r="7" /> : <rect x="-6" y="-6" width="12" height="12" rx="2" />}
                <circle r="19" data-handle={handle.name} className="draw-grab" />
              </g>
            ))}
            {oneRect && drag && 'started' in drag && drag.started && <text className="draw-tag" x={X(oneRect.x + oneRect.w / 2)} y={Y(oneRect.y) + 24}>{drag.kind === 'turn' ? `${oneItem?.turn ?? 0}°` : drag.kind === 'size' ? sizeWords(drawing, edits, one!) : `${Math.round(oneRect.x - whole.x)}, ${Math.round(oneRect.y - whole.y)}`}</text>}
          </>
        )}
      </svg>

      <LookFrom now={view} onView={setView} onTurn={onTurn} />
      <div className="draw-zoom">
        <Tool label="Zoom out" icon="minus" onClick={() => zoom(1.3)} />
        <Tool label="Zoom in" icon="plus" onClick={() => zoom(1 / 1.3)} />
        <Tool label="See it all" icon="fit" onClick={() => fit()} />
        <Tool label={full ? 'Bring the panels back, Ctrl \\' : 'Only the drawing, Ctrl \\'} icon={full ? 'small' : 'full'} onClick={onFull} />
      </div>
      {empty && !drag && !underlay && tool === 'draw' && <p className="draw-hello">Draw a line, a box or a circle.</p>}

      <div className="draw-dock">
        {notice && <p className="draw-options draw-notice" role="alert">{notice}</p>}
        {sizing ? <div className="draw-options">{ruled ? <KnownSize onSize={(mm) => {
        const [dx, dy] = [ruled.to[0] - ruled.from[0], ruled.to[1] - ruled.from[1]];
        const by = mm / Math.hypot(dx, dy);
        const lean = (Math.atan2(dy, dx) * 180) / Math.PI;
        const level = Math.round(lean / 90) * 90;
        const off = Math.abs(lean - level) < 12 ? lean - level : 0; // a photo taken slightly crooked is set straight
        const middle = turned([(underlay!.x - ruled.from[0]) * by, (underlay!.y - ruled.from[1]) * by], -off);
        const w = underlay!.w * by;
        const h = underlay!.h * by;
        setUnderlay({ ...underlay!, w, h, x: empty ? w / 2 : ruled.from[0] + middle[0], y: empty ? h / 2 : ruled.from[1] + middle[1], turn: underlay!.turn + off, sized: true });
        setRuled(null);
        setTool('draw');
        if (empty) setLook({ x: w / 2, y: h / 2, k: Math.max(w / (area[0] - 40), h / (area[1] - 180), 0.05) });
      }} /> : <p>Draw along something you know the size of.</p>}</div>
          : open === 'shapes' ? <Shapes canCut={canCut} onPick={put}>{kinds}</Shapes>
            : open === 'letters' ? <Letters canCut={canCut} onPick={put}>{kinds}</Letters>
              : tool === 'comment' && !pin && !openNote ? <div className="draw-options"><p>Tap the spot you mean.</p></div>
              : shaping ? <div className="draw-options"><p>{working?.type === 'shape' ? 'Pull a square to move a corner, a dot to curve an edge.' : 'Pull the dot to bend it.'}</p><button type="button" className="secondary-button" onClick={() => { setShaping(null); setNode(null); }}>Done</button></div>
              : tool === 'size' && !drag ? <div className="draw-options"><p>Drag between the two points to size.</p></div>
              : tool === 'measure' && !measured && !drag ? <div className="draw-options"><p>Drag from one point to another.</p></div>
              : tool === 'lasso' ? <div className="draw-options"><div className="draw-switch" role="group" aria-label="What the lasso takes"><button type="button" aria-pressed={touching} onClick={() => setTouching(true)}>What it touches</button><button type="button" aria-pressed={!touching} onClick={() => setTouching(false)}>Only what is inside</button></div></div>
              : tool === 'knife' ? <div className="draw-options"><p>{chosen.length ? 'Draw a line across what is chosen.' : 'Draw a line across what you want cut.'}</p></div>
              : tool === 'trim' ? <div className="draw-options"><p>Tap the stretch you want gone.</p></div>
              : pens_ && !drag ? <PenChoice tool={tool} pen={pen} setPen={setPen} canCut={canCut} corners={corners} setCorners={setCorners} dots={dots.length} onDone={() => endDots(false)} onClose={() => endDots(true)} />
              : tool === 'draw' ? <div className="draw-options"><div className="draw-switch" role="group" aria-label="Draw with">{([['bar', 'Bar'], ['plate', 'Plate'], ['board', 'Board'], ...(canCut ? [['cut', 'Cut out']] : [])] as [Pen, string][]).map(([name, words]) => <button key={name} type="button" aria-pressed={pen === name} onClick={() => setPen(name)}>{words}</button>)}</div></div>
                : chosen.length > 0 ? <div className="draw-options is-quick"><Quick drawing={drawing} edits={edits} ids={chosen} view={view} onChange={onChange} setChosen={setChosen} onJoin={onJoin} /></div> : null}
        <div className="draw-tools" role="toolbar" aria-label="Tools">
          {can === 'change' && <>
            <Tool label="Select and move, V" words="Select" icon="select" on={tool === 'select' && !open} onClick={() => choose('select')} />
            <Tool label="Draw by hand, P" words="Draw" icon="draw" on={tool === 'draw' && !open} onClick={() => choose('draw')} />
            <Tool label="Add a shape, letters or a logo, A" words="Add" icon="shape" on={Boolean(open)} onClick={() => setOpen(open ? '' : 'shapes')} />
            <Under first={photo} say={setNotice} underlay={underlay} setUnderlay={(next) => { setUnderlay(next); setRuled(null); setOpen(''); }} at={look} area={area} />
            <i aria-hidden="true" />
          </>}
          <Tool label="Measure, M" words="Measure" icon="measure" on={tool === 'measure' && !open} onClick={() => choose(tool === 'measure' && can !== 'change' ? 'select' : 'measure')} />
          <Tool label="Grid" words="Grid" icon="lines" soft on={grid_} onClick={onGrid} />
          {onTools && <Tool label="All the tools" words="Tools" icon="more" onClick={onTools} />}
          {can !== 'look' && <Tool label="Comment, C" words="Comment" icon="comment" on={tool === 'comment' && !open} onClick={() => choose('comment')} />}
        </div>
      </div>
    </div>
  );
}

const lassoIds = (all: { id: string; loops: Loop[] }[], ring: [number, number][], touch: boolean) => { // several shadows can belong to one piece: inside means all of them
  const found = lassoed(all, ring, !touch);
  return touch ? found : found.filter((id) => all.filter((one) => one.id === id).every((one) => lassoed([one], ring, true).length));
};

// The outside size of bars drawn along a line: half a bar more wherever a run lies along the edge.
function overall(points: [number, number][], tube: number): [number, number] {
  return ([0, 1] as const).map((axis) => {
    const all = points.map((p) => p[axis]);
    const [low, high] = [Math.min(...all), Math.max(...all)];
    const lies = (edge: number) => points.some((p, i) => i > 0 && Math.abs(p[axis] - edge) < 0.5 && Math.abs(points[i - 1][axis] - edge) < 0.5);
    return high - low + (lies(low) ? tube / 2 : 0) + (lies(high) ? tube / 2 : 0);
  }) as [number, number];
}

// What the stroke will become, shown while the pen is still down.
function Ghost({ sketch, pen, tube, X, Y, k }: { sketch: Sketch; pen: Pen; tube: number; X: (x: number) => number; Y: (y: number) => number; k: number }) {
  const wide = pen === 'bar' ? Math.max(3, tube / k) : 2;
  const half = pen === 'bar' ? tube / 2 : 0;
  const tag = (x: number, y: number, words: string) => <text className="draw-tag" x={X(x)} y={Y(y) - 14 - half / k}>{words}</text>;
  if (sketch.kind === 'line') return <g className="draw-ghost"><path d={`M${sketch.points.map(([x, y]) => `${X(x)} ${Y(y)}`).join('L')}`} strokeWidth={wide} />{sketch.points.length > 2 && pen === 'bar' ? tag((Math.min(...sketch.points.map((p) => p[0])) + Math.max(...sketch.points.map((p) => p[0]))) / 2, Math.max(...sketch.points.map((p) => p[1])), overall(sketch.points, tube).map(Math.round).join(' x ')) : sketch.points.slice(1).map((p, i) => { const q = sketch.points[i]; return <g key={i}>{tag((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, String(Math.round(Math.hypot(p[0] - q[0], p[1] - q[1]))))}</g>; })}</g>;
  if (sketch.kind === 'box') return <g className="draw-ghost"><rect x={X(sketch.x)} y={Y(sketch.y + sketch.h)} width={sketch.w / k} height={sketch.h / k} strokeWidth={wide} />{tag(sketch.x + sketch.w / 2, sketch.y + sketch.h, `${Math.round(sketch.w + 2 * half)} x ${Math.round(sketch.h + 2 * half)}`)}</g>;
  if (sketch.kind === 'round') return <g className="draw-ghost"><ellipse cx={X(sketch.x + sketch.w / 2)} cy={Y(sketch.y + sketch.h / 2)} rx={sketch.w / 2 / k} ry={sketch.h / 2 / k} strokeWidth="3" />{tag(sketch.x + sketch.w / 2, sketch.y + sketch.h, Math.abs(sketch.w - sketch.h) < 1 ? `${Math.round(sketch.w)} across` : `${Math.round(sketch.w)} x ${Math.round(sketch.h)}`)}</g>;
  return <g className="draw-ghost"><path d={`M${sketch.points.map(([x, y]) => `${X(x)} ${Y(y)}`).join('L')}${sketch.kind === 'curve' ? '' : 'Z'}`} strokeWidth={sketch.kind === 'corners' ? wide : 3} /></g>;
}

// A length to judge by, since a blank sheet has none.
function Scale({ k, area }: { k: number; area: [number, number] }) {
  const mm = [10, 20, 50, 100, 200, 500, 1000, 2000].find((size) => size / k > 44) ?? 5000;
  const [x, y] = [18, area[0] < 820 ? 82 : area[1] - 22];
  return <g className="draw-scale"><path d={`M${x} ${y - 4}v8M${x} ${y}h${mm / k}M${x + mm / k} ${y - 4}v8`} /><text x={x + mm / k + 7} y={y + 4}>{mm >= 1000 ? `${mm / 1000}m` : `${mm}mm`}</text></g>;
}

function KnownSize({ onSize }: { onSize: (mm: number) => void }) {
  const [text, setText] = useState('');
  return <form className="draw-letters" onSubmit={(event) => { event.preventDefault(); const mm = Number(text); if (mm > 0 && mm < 20000) onSize(mm); }}><input autoFocus inputMode="decimal" value={text} onChange={(event) => setText(event.target.value.replace(/[^\d.]/g, ''))} aria-label="How long is it, in millimetres" placeholder="How long is it? mm" /><button type="submit" className="primary-button">Set size</button></form>;
}

// A photo or scan of a sketch, laid under the drawing to follow.
function Under({ first, say, underlay, setUnderlay, at, area }: { first?: File; say: (words: string) => void; underlay: Underlay | null; setUnderlay: (underlay: Underlay | null) => void; at: Look | null; area: [number, number] }) {
  const input = useRef<HTMLInputElement>(null);
  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) await lay(file);
  };
  const lay = async (file: File) => {
    if (!at) return;
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const by = Math.min((area[0] - 40) / canvas.width, (area[1] - 180) / canvas.height) * at.k;
      setUnderlay({ url: canvas.toDataURL('image/jpeg', 0.85), x: at.x, y: at.y, w: canvas.width * by, h: canvas.height * by, turn: 0, sized: false });
      say('');
    } catch { say('That picture would not open. Use a PNG or JPG.'); }
  };
  // A picture that came with the drawing goes down by itself, once there is somewhere to put it.
  const laid = useRef(false);
  const ready = Boolean(at && area[0]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once
  useEffect(() => { if (first && ready && !laid.current && !underlay) { laid.current = true; void lay(first); } }, [first, ready]);
  return <><input ref={input} type="file" hidden accept="image/*" onChange={pick} /><Tool label={underlay ? 'Take the picture away' : 'Draw over a photo of a sketch'} words={underlay ? 'Clear' : 'Trace'} icon={underlay ? 'remove' : 'trace'} on={Boolean(underlay)} onClick={() => (underlay ? setUnderlay(null) : input.current?.click())} /></>;
}

const outlineIn = (item: ShapeItem, view: View) => {
  if (item.view !== view) { const r = itemRect(item, view); return pathOf([[[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]]]); }
  const { across, up } = ways[view];
  return pathOf(shapeIn(item).flat().map((loop) => loop.map(([x, y]) => { const p = worldAt(item, x - item.w / 2, y - item.h / 2); return [p[across], p[up]] as [number, number]; })));
};

function Gap({ a, b, value }: { a: [number, number]; b: [number, number]; value: number }) {
  const flat = Math.abs(a[1] - b[1]) < 1;
  const long = Math.hypot(a[0] - b[0], a[1] - b[1]);
  const unit = useUnit();
  const words = shownIn(unit === 'mm' ? Math.round(value) : value, unit);
  const [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const wide = words.length * 7.5 + 10;
  if (long < 8) return null;
  return <g><line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />{(flat ? long > wide + 4 : long > 24) && <><rect x={x - wide / 2} y={y - 9} width={wide} height="18" rx="4" /><text x={x} y={y + 4.5}>{words}</text></>}</g>;
}

function Grid({ look, area }: { look: Look; area: [number, number] }) {
  const size = gridStep(look.k * 13) / look.k;
  const big = size * 5;
  const x = area[0] / 2 - look.x / look.k;
  const y = area[1] / 2 + look.y / look.k;
  return <><defs>
    <pattern id="draw-grid" width={size} height={size} x={x} y={y} patternUnits="userSpaceOnUse"><path className="draw-line-fine" d={`M0 0H${size}M0 0V${size}`} /></pattern>
    <pattern id="draw-grid-big" width={big} height={big} x={x} y={y} patternUnits="userSpaceOnUse"><path className="draw-line-big" d={`M0 0H${big}M0 0V${big}`} /></pattern>
  </defs><rect width={area[0]} height={area[1]} fill="url(#draw-grid)" /><rect width={area[0]} height={area[1]} fill="url(#draw-grid-big)" /></>;
}

function Tool({ label, words, icon, on, soft, onClick }: { label: string; words?: string; icon: IconName; on?: boolean; soft?: boolean; onClick: () => void }) {
  return <button type="button" aria-label={label.replace(/, [^,]*$/, (key) => (/^, (Ctrl |[A-Z]$)/.test(key) ? '' : key))} data-tip={label} data-soft={soft ? '' : undefined} aria-pressed={on} className={words ? undefined : 'ws-icon'} onClick={onClick}><Icon name={icon} />{words && <span>{words}</span>}</button>;
}

// Straight at one side, to draw on it, or turned any way.
export function LookFrom({ now, onView, onTurn }: { now: View | 'turned'; onView: (view: View) => void; onTurn: () => void }) {
  return <div className="draw-views-pick draw-switch" role="group" aria-label="Look from">{(Object.keys(ways) as View[]).map((name) => <button key={name} type="button" aria-pressed={now === name} onClick={() => onView(name)}>{viewNames[name]}</button>)}<button type="button" aria-pressed={now === 'turned'} onClick={onTurn}>Turned</button></div>;
}

function AddOrCut({ cut, setCut }: { cut: boolean; setCut: (cut: boolean) => void }) {
  return <div className="draw-switch"><button type="button" aria-pressed={!cut} onClick={() => setCut(false)}>Add</button><button type="button" aria-pressed={cut} onClick={() => setCut(true)}>Cut out</button></div>;
}

function Shapes({ canCut, onPick, children }: { canCut: boolean; onPick: (thing: NewThing) => void; children: ReactNode }) {
  const [cut, setCut] = useState(false);
  return (
    <div className="draw-options is-tall">
      {children}
      {canCut && <AddOrCut cut={cut} setCut={setCut} />}
      <div className="draw-shapes">{shapeList.map((shape) => (
        <button key={shape} type="button" aria-label={shapeNames[shape]} data-tip={shapeNames[shape]} onClick={() => onPick({ type: 'shape', shape, cut })}>
          <svg viewBox="-4 -44 48 48" aria-hidden="true"><path d={pathOf(shapeOutline({ shape, w: shape === 'spear' || shape === 'leaf' ? 22 : 40, h: shape === 'wave' ? 14 : 40, band: cut ? (['scroll', 'curl', 'wave'].includes(shape) ? 4 : 0) : 4 }).flat().map((loop) => loop.map(([x, y]) => [x + (shape === 'spear' || shape === 'leaf' ? 9 : 0), y + (shape === 'wave' ? 13 : 0)] as [number, number])))} fillRule="evenodd" /></svg>
        </button>
      ))}</div>
    </div>
  );
}

// Any picture of black on white, as lines from 0 to 1 that can be stretched to any size.
function unitLoops(found: Trace): { loops: Loop[]; ratio: number } {
  const box = boxOf(found.loops);
  return { ratio: box.h / box.w, loops: found.loops.map((loop) => loop.map(([x, y]) => [Math.round(((x - box.x) / box.w) * 1000) / 1000, Math.round(((y - box.y) / box.h) * 1000) / 1000])) };
}

function Letters({ canCut, onPick, children }: { canCut: boolean; onPick: (thing: NewThing) => void; children: ReactNode }) {
  const [text, setText] = useState('');
  const [cut, setCut] = useState(false);
  const add = async () => {
    const words = text.trim();
    if (!words) return;
    const face = getComputedStyle(document.body).fontFamily;
    const font = `800 190px ${face}`;
    await document.fonts.load(font, words).catch(() => {});
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.font = font;
    canvas.width = Math.min(4000, Math.ceil(context.measureText(words).width) + 40);
    canvas.height = 280;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.font = font;
    context.fillStyle = '#000000';
    context.fillText(words, 20, 210, canvas.width - 40);
    const found = trace(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, false, 0.8);
    if (found.loops.length) onPick({ type: 'shape', shape: 'own', text: words, cut, ...unitLoops(found) });
  };
  return (
    <div className="draw-options is-tall">
      {children}
      {canCut && <AddOrCut cut={cut} setCut={setCut} />}
      <form className="draw-letters" onSubmit={(event) => { event.preventDefault(); void add(); }}><input autoFocus maxLength={40} value={text} onChange={(event) => setText(event.target.value)} aria-label="Letters or numbers" placeholder="No. 24" /><button type="submit" className="primary-button">Add</button></form>
    </div>
  );
}

function Picture({ canCut, onPick, say }: { canCut: boolean; say: (words: string) => void; onPick: (thing: NewThing) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    const found = await tracePicture(file);
    say(found?.loops.length ? '' : 'No clear shape in that picture. Dark on a plain background works best.');
    if (found?.loops.length) onPick({ type: 'shape', shape: 'own', cut: canCut, ...unitLoops(found) });
  };
  return <><input ref={input} type="file" hidden accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={pick} /><button type="button" aria-label="Logo from a picture" onClick={() => input.current?.click()}>Logo</button></>;
}

async function tracePicture(file: File, most = 700): Promise<Trace | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, most / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return trace(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  } catch { return null; }
}

type Knob = { name: string; x: number; y: number; ox: number; oy: number };
function handlesFor(drawing: Drawing, edits: Edits, id: string, view: View, rect: Rect): Knob[] {
  const item = itemOf(edits, id);
  const { across, up, into } = ways[view];
  if (item) {
    const w = item.type === 'bar' ? item.length : item.w;
    const h = item.type === 'bar' ? item.size : item.h;
    const spot = (sx: number, sy: number) => { const p = worldAt(item, (sx * w) / 2, (sy * h) / 2); return { x: p[across], y: p[up] }; };
    const push = (sx: number, sy: number, by: number) => { const n = Math.hypot(sx, sy) || 1; const [a, b] = turned([(sx / n) * by, (sy / n) * by], item.turn ?? 0); return { ox: a, oy: -b }; };
    const sides = item.type === 'bar' ? [[-1, 0], [1, 0]] : [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    return [...sides.map(([sx, sy]) => ({ name: `${sx},${sy}`, ...spot(sx, sy), ...push(sx, sy, item.type === 'bar' ? 0 : 7) })), { name: 'turn', ...spot(0, 1), ...push(0, 1, 30) }];
  }
  const part = drawing.parts.find((one) => one.id === id);
  if (!part || part.kind === 'slant') return [];
  const mid = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, ox: 0, oy: 0 };
  if (part.kind === 'tube') {
    if (part.axis === into || part.mitre) return [];
    return part.axis === across ? [{ ...mid, name: '-1,0', x: rect.x }, { ...mid, name: '1,0', x: rect.x + rect.w }] : [{ ...mid, name: '0,-1', y: rect.y }, { ...mid, name: '0,1', y: rect.y + rect.h }];
  }
  if (part.kind !== 'board' || part.cut.disc || Math.abs(part.u[into]) > 0.01 || Math.abs(part.v[into]) > 0.01) return [];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => ({ name: `${sx},${sy}`, x: sx < 0 ? rect.x : rect.x + rect.w, y: sy < 0 ? rect.y : rect.y + rect.h, ox: sx * 7, oy: -sy * 7 }));
}

// Pulling one end or corner of a piece by dx, dy while the opposite one stays put.
function stretched(base: Edits, drawing: Drawing, id: string, view: View, sx: number, sy: number, dx: number, dy: number, keep: boolean, rect: Rect): Edits {
  const item = itemOf(base, id);
  if (item) {
    const [lx, ly] = turned([dx, dy], -(item.turn ?? 0));
    const w0 = item.type === 'bar' ? item.length : item.w;
    const h0 = item.type === 'bar' ? item.size : item.h;
    let w = Math.max(20, Math.round((w0 + sx * lx) * 10) / 10);
    let h = item.type === 'bar' ? h0 : Math.max(20, Math.round((h0 + sy * ly) * 10) / 10);
    if (item.type === 'bar') w = Math.min(6000, w);
    else if (keep || (item.type === 'shape' && (item.text || (item.shape === 'own' && !item.path) || item.shape === 'circle'))) { const by = Math.max(w / w0, h / h0); w = Math.round(w0 * by); h = Math.round(h0 * by); }
    if (item.type === 'form') { const next = grown(item, w, h); [w, h] = [next.w, next.h]; const [mx, my] = turned([(sx * (w - w0)) / 2, (sy * (h - h0)) / 2], item.turn ?? 0); return setItem(base, id, { ...next, x: Math.round((item.x + mx) * 10) / 10, y: Math.round((item.y + my) * 10) / 10 }); }
    const [mx, my] = turned([(sx * (w - w0)) / 2, (sy * (h - h0)) / 2], item.turn ?? 0);
    const spot = { x: Math.round((item.x + mx) * 10) / 10, y: Math.round((item.y + my) * 10) / 10 };
    return setItem(base, id, item.type === 'bar' ? { ...spot, length: w } : ({ ...spot, w, h } as Partial<Item>));
  }
  const part = drawing.parts.find((one) => one.id === id);
  const { across, up } = ways[view];
  const d = [...(base.moved?.[id]?.d ?? [0, 0, 0])] as Vec;
  if (part?.kind === 'tube') {
    const along = part.axis === across;
    const start = along ? rect.w : rect.h;
    const way = along ? sx : sy;
    const run = Math.min(6000, Math.max(20, Math.round(start + way * (along ? dx : dy))));
    if (way < 0) d[part.axis] -= run - start;
    return setMove(base, id, { d, run });
  }
  if (part?.kind === 'board') {
    const w = Math.max(20, Math.round(rect.w + sx * dx));
    const h = Math.max(20, Math.round(rect.h + sy * dy));
    // The corner a board is measured from can be on either side of it.
    const low = (axis: 0 | 1 | 2) => part.u[axis] + part.v[axis] > 0;
    if ((sx < 0) === low(across)) d[across] -= (w - rect.w) * (low(across) ? 1 : -1);
    if ((sy < 0) === low(up)) d[up] -= (h - rect.h) * (low(up) ? 1 : -1);
    const flat = Math.abs(part.u[across]) > 0.01;
    return setMove(base, id, { d, w: flat ? w : h, h: flat ? h : w });
  }
  return base;
}

// Sets the length of a bar, or the width of anything else, keeping its left or lower end where it is.
export function lengthTo(edits: Edits, drawing: Drawing, id: string, view: View, to: number): Edits {
  const item = itemOf(edits, id);
  const part = drawing.parts.find((one) => one.id === id);
  if (item?.type === 'bar') {
    // The typed number is the finished piece. What is stored runs to the middle of its neighbours.
    const now = part?.run ?? (part?.kind === 'tube' ? part.length : item.length);
    const [a, b] = endsOf(item);
    const long = item.length + to - now;
    const by = long / item.length;
    // An end that is joined stays put, so the free one moves.
    const loose = (p: [number, number]) => !partLines(drawing.parts, view).concat((edits.items ?? []).flatMap((other) => (other.type === 'bar' && other.id !== id && other.view === item.view ? [barLine(other)] : []))).some((line) => { const [dx, dy] = [line.b[0] - line.a[0], line.b[1] - line.a[1]]; const t = Math.max(0, Math.min(1, ((p[0] - line.a[0]) * dx + (p[1] - line.a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - line.a[0] - t * dx, p[1] - line.a[1] - t * dy) < line.size / 2 + 3; });
    return long < 10 ? edits : setItem(edits, id, loose(a) && !loose(b) ? fromEnds([b[0] - (b[0] - a[0]) * by, b[1] - (b[1] - a[1]) * by], b) : fromEnds(a, [a[0] + (b[0] - a[0]) * by, a[1] + (b[1] - a[1]) * by]));
  }
  if (item?.type === 'form') return setItem(edits, id, grown(item, to, item.h));
  if (item) return setItem(edits, id, item.shape === 'circle' || (item.shape === 'own' && !item.path) ? { w: to, h: Math.round((to * item.h) / item.w) } : { w: to });
  return part?.kind === 'tube' && !part.mitre ? setMove(edits, id, { run: to }) : edits;
}

function sizeWords(drawing: Drawing, edits: Edits, id: string) {
  const item = itemOf(edits, id) ?? (() => { const part = drawing.parts.find((one) => one.id === id); return part && asItem(part); })();
  return !item ? '' : item.type === 'bar' ? `${Math.round(item.length)}` : `${Math.round(item.w)} x ${Math.round(item.h)}`;
}
