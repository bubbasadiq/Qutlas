// The corners and edges of the piece being worked on: a square for each corner, a dot in the middle of each edge to curve it.
import { lineOf, nodesIn } from '../lib/draw/craft';
import { endsOf } from '../lib/draw/joints';
import { worldAt, ways, type FormItem, type Item, type ShapeItem } from '../lib/draw/models';
import { loopsOf, type Node, type Spot } from '../lib/draw/outline';
import { turned } from '../lib/draw/shapes';

type P = [number, number];
export const canShape = (item: Item | undefined): item is Item => Boolean(item && (item.type === 'bar' || item.type === 'shape' || (item.type === 'form' && item.form === 'path')) && !item.tilt?.some(Boolean) && !(item.type === 'shape' && item.on));
export const outOf = (item: ShapeItem, [x, y]: P): P => { const { across, up } = ways[item.view]; const p = worldAt(item, x * item.w - item.w / 2, y * item.h - item.h / 2); return [p[across], p[up]]; };
export const into = (item: ShapeItem, [x, y]: P): P => { const [a, b] = turned([x - item.x, y - item.y], -(item.turn ?? 0)); return [(a + item.w / 2) / item.w, (b + item.h / 2) / item.h]; };
export const pointsOf = (item: Item): P[] => (item.type === 'bar' ? endsOf(item) : item.type === 'form' ? lineOf(item as FormItem) : []);
// The top of the curve on an edge, or its middle.
export const apex = (a: Node, b: Node, w: number, h: number): P => { const [dx, dy] = [(b[0] - a[0]) * w, (b[1] - a[1]) * h]; return [(a[0] + b[0]) / 2 + ((dy / 2) * a[2]) / w, (a[1] + b[1]) / 2 - ((dx / 2) * a[2]) / h]; };

export default function Nodes({ item, node, X, Y }: { item: Item; node: Spot | null; X: (x: number) => number; Y: (y: number) => number }) {
  if (item.type !== 'shape') {
    const line = pointsOf(item);
    return <g className="draw-nodes"><path className="draw-node-line" d={`M${line.map(([x, y]) => `${X(x)} ${Y(y)}`).join('L')}`} />
      {line.slice(1).map((p, i) => <g key={`m${i}`} transform={`translate(${X((p[0] + line[i][0]) / 2)} ${Y((p[1] + line[i][1]) / 2)})`}><circle r="5" className="draw-node-mid" /><circle r="16" className="draw-grab" data-mid={`0,${i}`} /></g>)}
      {line.map((p, i) => <g key={i} transform={`translate(${X(p[0])} ${Y(p[1])})`} className={node?.at === i ? 'is-on' : undefined}><rect x="-5" y="-5" width="10" height="10" className="draw-node" /><circle r="16" className="draw-grab" data-node={`0,${i}`} /></g>)}
    </g>;
  }
  const path = nodesIn(item);
  const busy = path.reduce((n, nodes) => n + nodes.length, 0) > 90;
  const at = (p: P) => { const [x, y] = outOf(item, p); return `${X(x).toFixed(1)} ${Y(y).toFixed(1)}`; };
  return <g className="draw-nodes">
    {path.map((nodes, loop) => nodes.map((one, i) => { const next = nodes[(i + 1) % nodes.length]; const run = loopsOf([[one, next, [next[0], next[1], 0, 0]].map((n) => [n[0], n[1], n === one ? one[2] : 0, 0] as Node)], item.w, item.h)[0].slice(0, -1); return <path key={`${loop},${i}`} className="draw-node-edge" data-edge={`${loop},${i}`} d={`M${run.map(([x, y]) => at([x / item.w, y / item.h])).join('L')}`} />; }))}
    {!busy && path.map((nodes, loop) => nodes.map((one, i) => { const next = nodes[(i + 1) % nodes.length]; if (Math.hypot((next[0] - one[0]) * item.w, (next[1] - one[1]) * item.h) < 4) return null; return <g key={`m${loop},${i}`} transform={`translate(${at(apex(one, next, item.w, item.h)).replace(' ', ',')})`}><circle r="5" className="draw-node-mid" /><circle r="14" className="draw-grab" data-mid={`${loop},${i}`} /></g>; }))}
    {path.map((nodes, loop) => nodes.map((one, i) => <g key={`n${loop},${i}`} transform={`translate(${at([one[0], one[1]]).replace(' ', ',')})`} className={node?.loop === loop && node.at === i ? 'is-on' : undefined}><rect x="-5" y="-5" width="10" height="10" className="draw-node" /><circle r={busy ? 7 : 14} className="draw-grab" data-node={`${loop},${i}`} /></g>))}
  </g>;
}
