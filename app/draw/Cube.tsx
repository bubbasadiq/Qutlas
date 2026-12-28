import { useRef } from 'react';
import type { Side3 } from './Model3D';

// A small cube that shows which way you are looking. Drag it to turn the design, or tap a side to look straight at it.
const sides: [Side3, string][] = [['front', 'Front'], ['back', 'Back'], ['side', 'Side'], ['left', 'Left'], ['top', 'Above'], ['under', 'Below']];
export const cubeTurn = (round: number, down: number) => `rotateX(${(down - Math.PI / 2).toFixed(4)}rad) rotateY(${(-round).toFixed(4)}rad)`;

export default function Cube({ cube, onTurn, onSide }: { cube: React.RefObject<HTMLSpanElement | null>; onTurn: (dx: number, dy: number) => void; onSide: (side: Side3) => void }) {
  const held = useRef<{ x: number; y: number; moved: boolean; side?: Side3 } | null>(null);
  return (
    <button type="button" className="draw-cube" aria-label="Turn it. Use the arrow keys, or tap a side." data-tip="Drag to turn it"
      onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); held.current = { x: event.clientX, y: event.clientY, moved: false, side: (event.target as HTMLElement).dataset.side as Side3 | undefined }; }}
      onPointerMove={(event) => { const now = held.current; if (!now) return; const [dx, dy] = [event.clientX - now.x, event.clientY - now.y]; if (!now.moved && Math.hypot(dx, dy) < 4) return; held.current = { ...now, x: event.clientX, y: event.clientY, moved: true }; onTurn(dx * 0.016, dy * 0.016); }}
      onPointerUp={() => { const now = held.current; held.current = null; if (now && !now.moved && now.side) onSide(now.side); }} onPointerCancel={() => { held.current = null; }}
      onKeyDown={(event) => { const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[event.key]; if (by) { event.preventDefault(); event.stopPropagation(); onTurn(by[0] * 0.2, by[1] * 0.2); } }}>
      <span ref={cube} className="draw-cube-in">{sides.map(([side, words]) => <i key={side} data-side={side}>{words}</i>)}</span>
    </button>
  );
}
