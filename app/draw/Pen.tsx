import type { NewItem, Pen } from '../lib/draw/edit';
import { arcPoints, arcThrough, evenSided, smoothThrough } from '../lib/draw/curves';
import type { View } from '../lib/draw/models';
import { straighten, type Sketch } from '../lib/draw/sketch';
import type { ToolName } from './Editor';

type P = [number, number];
// The drawing tools that put down exact shapes: some point by point, some pulled out.
export const pressed: ToolName[] = ['line', 'arc', 'curve', 'box', 'round', 'sides', 'slot'];

// On from the last point: level, upright or at 45 degrees when it is close, and in whole steps.
export function stepped(last: P, raw: P, straight: boolean, toGrid: (n: number) => number): P {
  const [x, y] = straight ? straighten(last, raw, 5) : raw;
  const [dx, dy] = [x - last[0], y - last[1]];
  if (straight && Math.abs(Math.abs(dx) - Math.abs(dy)) < 0.01) { const by = toGrid(Math.abs(dx)); return [last[0] + by * Math.sign(dx), last[1] + by * Math.sign(dy)]; }
  return [last[0] + toGrid(dx), last[1] + toGrid(dy)];
}
const ends = (a: P, b: P, wide: number): P[] => { const [dx, dy] = [b[0] - a[0], b[1] - a[1]]; const from = Math.atan2(dy, dx); const cap = (c: P, start: number) => Array.from({ length: 13 }, (_, i): P => [c[0] + (wide / 2) * Math.cos(start + (Math.PI * i) / 12), c[1] + (wide / 2) * Math.sin(start + (Math.PI * i) / 12)]); return [...cap(b, from - Math.PI / 2), ...cap(a, from + Math.PI / 2)]; };
const slotWide = (a: P, b: P) => Math.max(8, Math.min(60, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)));
export function slotOf(view: View, z: number, [a, b]: [P, P], pen: Pen): NewItem {
  const wide = slotWide(a, b);
  const turn = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  return { type: 'shape', shape: 'slot', view, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z, turn: Math.round((((turn % 180) + 180) % 180) * 100) / 100, w: Math.round(Math.hypot(b[0] - a[0], b[1] - a[1])) + wide, h: wide, t: pen === 'board' ? 18 : 5, ...(pen === 'board' ? { wood: true } : {}), ...(pen === 'cut' ? { cut: true } : {}) } as NewItem;
}

// What the points make so far. over: where the hand is now. steel: how wide the bar is, so a box comes out the size it was pulled to.
export function penShape(tool: ToolName, points: P[], over: P | null, corners: number, closed: boolean, steel = 0): Sketch | null {
  const all = over && !closed ? [...points, over] : points;
  const [a, b] = all;
  if (!b) return null;
  if (tool === 'line') return closed ? { kind: 'corners', points } : { kind: 'line', points: all };
  if (tool === 'curve') return closed ? { kind: 'blob', points: smoothThrough(points, true) } : { kind: 'curve', points: smoothThrough(all) };
  if (tool === 'arc') { const arc = all.length > 2 ? arcThrough(all[0], all[1], all[2]) : null; return arc ? { kind: 'curve', points: arcPoints(arc) } : { kind: 'line', points: [a, b] }; }
  if (tool === 'box') { const half = steel / 2; const [x, y, w, h] = [Math.min(a[0], b[0]) + half, Math.min(a[1], b[1]) + half, Math.abs(a[0] - b[0]) - steel, Math.abs(a[1] - b[1]) - steel]; return w > 1 && h > 1 ? { kind: 'box', x, y, w, h } : null; }
  if (tool === 'round') { const r = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1])); return r > 1 ? { kind: 'round', x: a[0] - r, y: a[1] - r, w: 2 * r, h: 2 * r } : null; }
  if (tool === 'sides') return { kind: 'corners', points: evenSided(a, b, corners) };
  if (tool === 'slot') return { kind: 'blob', points: ends(a, b, slotWide(a, b)) };
  return null;
}

// What to draw with, and how to finish, above the tools while one is in hand.
export function PenChoice({ tool, pen, setPen, canCut, corners, setCorners, dots, onDone, onClose }: { tool: ToolName; pen: Pen; setPen: (pen: Pen) => void; canCut: boolean; corners: number; setCorners: (n: number) => void; dots: number; onDone: () => void; onClose: () => void }) {
  const list = ([['bar', 'Bar'], ['plate', 'Plate'], ['board', 'Board'], ...(canCut ? [['cut', 'Cut out']] : [])] as [Pen, string][]).filter(([name]) => !(tool === 'slot' && name === 'bar'));
  return (
    <div className="draw-options">
      <div className="draw-switch" role="group" aria-label="Draw with">{list.map(([name, words]) => <button key={name} type="button" aria-pressed={pen === name || (tool === 'slot' && pen === 'bar' && name === 'plate')} onClick={() => setPen(name)}>{words}</button>)}</div>
      {tool === 'sides' && <label className="draw-corners">Sides<input type="number" min={3} max={24} value={corners} onChange={(event) => setCorners(Math.max(3, Math.min(24, Math.round(Number(event.target.value)) || 3)))} /></label>}
      {tool === 'arc' && <p>{['Tap where it starts.', 'Tap where it ends.', 'Tap a point on its curve.'][dots]}</p>}
      {(tool === 'line' || tool === 'curve') && (dots > 1 ? <><button type="button" className="secondary-button" onClick={onDone}>Done</button>{dots > 2 && <button type="button" className="secondary-button" onClick={onClose}>Close it</button>}</> : !dots && <p>Tap each point.</p>)}
    </div>
  );
}
