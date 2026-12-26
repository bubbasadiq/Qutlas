'use client';

import { PointerEvent, useRef, useState } from 'react';
import { flatArt, flatPlace, type Box } from '../lib/draw/art';
import { crowded, type Flat, type Hole } from '../lib/draw/models';
import { Field } from '../request/parts';
import Picture from './Picture';

// The flat plate, with holes that can be put anywhere. Tap the steel for a new one, drag to move it.
export default function HoleEditor({ flat, thickness, size, onChange }: { flat: Flat; thickness: number; size: number; onChange: (holes: Hole[]) => void }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [moving, setMoving] = useState(false);
  const svg = useRef<HTMLDivElement>(null);
  const box: Box = { x: 0, y: 0, w: 130, h: 100 };
  const place = flatPlace(flat, box, 4);
  const hole = chosen === null ? undefined : flat.holes[chosen];
  const fits = (holes: Hole[]) => !crowded({ ...flat, holes }, thickness);

  const at = (event: PointerEvent) => {
    const matrix = svg.current!.querySelector('svg')!.getScreenCTM()!;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x: (point.x - place.x0) / place.scale, y: flat.height - (point.y - place.y0) / place.scale };
  };
  const snap = (value: number) => Math.round(value / 5) * 5;
  const move = (index: number, x: number, y: number) => { const holes = flat.holes.map((item, i) => (i === index ? { ...item, x, y } : item)); if (fits(holes)) onChange(holes); };

  const press = (event: PointerEvent<HTMLDivElement>) => {
    const { x, y } = at(event);
    const reach = Math.max(size * 0.8, 5 / place.scale);
    const found = flat.holes.findIndex((item) => Math.hypot(item.x - x, item.y - y) < Math.max(reach, item.d / 2));
    if (found >= 0) { event.currentTarget.setPointerCapture(event.pointerId); setChosen(found); setMoving(true); return; }
    const added = { x: snap(x), y: snap(y), d: size };
    if (fits([...flat.holes, added])) { onChange([...flat.holes, added]); setChosen(flat.holes.length); } else setChosen(null);
  };

  return (
    <div className="draw-holes">
      <div ref={svg} className="draw-holes-plate" onPointerDown={press} onPointerMove={(event) => { if (moving && chosen !== null) { const { x, y } = at(event); move(chosen, snap(x), snap(y)); } }} onPointerUp={() => setMoving(false)} onPointerCancel={() => setMoving(false)}>
        <Picture box={box} label="The plate, flat. Tap it to add a hole." art={[...flatArt(flat, box, 4), ...(hole ? [{ k: 'circle' as const, x: place.x0 + hole.x * place.scale, y: place.y0 + (flat.height - hole.y) * place.scale, r: (hole.d / 2) * place.scale + 1.4, stroke: '#ffa400', w: 0.9 }] : [])]} />
      </div>
      {hole && chosen !== null ? (
        <div className="draw-holes-row draw-options">
          <Field label="From left" unit="mm"><Spot value={hole.x} onChange={(x) => move(chosen, x, hole.y)} /></Field>
          <Field label="From bottom" unit="mm"><Spot value={hole.y} onChange={(y) => move(chosen, hole.x, y)} /></Field>
          <button type="button" className="text-button" onClick={() => { onChange(flat.holes.filter((_, i) => i !== chosen)); setChosen(null); }}>Remove</button>
        </div>
      ) : <p>Tap to add a hole. Drag to move one.</p>}
    </div>
  );
}

function Spot({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const done = () => { if (typed !== null && Number(typed) > 0) onChange(Math.round(Number(typed))); setTyped(null); };
  return <input inputMode="numeric" value={typed ?? String(Math.round(value))} onChange={(event) => setTyped(event.target.value.replace(/\D/g, ''))} onFocus={(event) => event.target.select()} onBlur={done} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); done(); } }} />;
}
