'use client';

import { useState } from 'react';
import { even, gapsOf, itemOf, itemRect, joinRects, mirror, partRects, remove, repeat, resize, setItem, setMove, shift, tubeSizes, wholeRect } from '../lib/draw/edit';
import { nameOf, ways, type Drawing, type Edits, type Item, type ShapeItem, type View } from '../lib/draw/models';
import { lines } from '../lib/draw/shapes';
import { sheetGauges } from '../lib/steel';
import { Field } from '../request/parts';
import { lengthTo } from './Editor';

// Everything about the chosen piece, as numbers. What you type is what gets cut.
export default function Inspect({ drawing, edits, ids, view, deep, onChange, setChosen }: { drawing: Drawing; edits: Edits; ids: string[]; view: View; deep: boolean; onChange: (edits: Edits) => void; setChosen: (ids: string[]) => void }) {
  const [many, setMany] = useState(3);
  const rects = partRects(drawing, view);
  const rectFor = (id: string) => { const item = itemOf(edits, id); return rects.get(id) ?? (item ? itemRect(item, view) : undefined); };
  const list = ids.flatMap((id) => rectFor(id) ?? []);
  const [every, setEvery] = useState(() => Math.round((list[0]?.w ?? 0) + 100));
  const [way, setWay] = useState<'across' | 'up'>('across');
  if (!list.length) return null;

  const id = ids.length === 1 ? ids[0] : null;
  const item = id ? itemOf(edits, id) : undefined;
  const part = drawing.parts.find((one) => one.id === id);
  const whole = wholeRect(drawing, view);
  const rect = list[0];
  const gaps = id ? gapsOf(rect, [...rects].filter(([other]) => other !== id).map(([, other]) => other)) : null;
  const group = !id && ids.every((one) => itemOf(edits, one)) ? joinRects(list) : null;
  const slide = (dx: number, dy: number, dz = 0) => onChange(shift(edits, ids, view, dx, dy, dz));
  const set = (change: Partial<ShapeItem> & { length?: number; size?: number }) => onChange(setItem(edits, id!, change as Partial<Item>));
  const shape = item?.type === 'shape' ? item : undefined;
  const across = part?.kind === 'board' && !item ? { w: Math.hypot(...part.u), h: Math.hypot(...part.v) } : null;
  // Cutting needs a plate or board facing this way.
  const { into } = ways[shape?.view ?? view];
  const boards = drawing.parts.filter((one) => one.id !== id && one.kind === 'board' && Math.abs(one.u[into]) < 0.01 && Math.abs(one.v[into]) < 0.01);
  const face = shape && !shape.cut ? boards.map((one) => partRects(drawing, shape.view).get(one.id)).find((one) => one && shape.x > one.x && shape.x < one.x + one.w && shape.y > one.y && shape.y < one.y + one.h) : undefined;
  const board = face ? (face.near + face.far) / 2 : 0;
  const take = (made: { edits: Edits; ids: string[] }) => { onChange(made.edits); if (made.ids.length) setChosen(made.ids); };

  return (
    <div className="draw-inspect">
      <div className="draw-inspect-head"><h2>{id ? item ? (shape?.cut ? `${nameOf(item)}, cut out` : nameOf(item)) : part?.label : `${ids.length} pieces`}</h2><button type="button" className="text-button" onClick={() => setChosen([])}>Done</button></div>

      <div className="draw-acts">
        {ids.length > 2 && <button type="button" onClick={() => onChange(even(edits, drawing, ids, view))}>Space evenly</button>}
        <button type="button" onClick={() => take(repeat(edits, drawing, ids, view, 1, 40, view === 'top' ? 40 : 0))}>Copy</button>
        <button type="button" onClick={() => take(mirror(edits, drawing, ids, view))}>Mirror</button>
        {shape && (shape.cut || face) && <button type="button" onClick={() => set({ cut: !shape.cut, ...(board ? { z: board } : {}) })}>{shape.cut ? 'Make it solid' : 'Cut it out'}</button>}
        <button type="button" className="is-bad" onClick={() => { onChange(remove(edits, ids)); setChosen([]); }}>Remove</button>
      </div>

      {id && (
        <div className="draw-sizes">
          {part?.kind === 'tube' && !part.mitre && <Num label="Length" value={part.run ?? part.length} least={20} most={6000} onChange={(length) => onChange(lengthTo(edits, drawing, id, view, length))} />}
          {part?.kind === 'slant' && item && <Num label="Length" value={part.run ?? Math.hypot(...part.to.map((n, i) => n - part.from[i]))} least={20} most={6000} onChange={(length) => onChange(lengthTo(edits, drawing, id, view, length))} />}
          {deep && item?.type === 'bar' && item.view === 'front' && (item.turn ?? 0) % 180 === 0 && <Field label="Shelf on it"><select value={item.shelf ?? ''} onChange={(event) => onChange(setItem(edits, id, { shelf: (event.target.value || undefined) as 'wood' | 'steel' | undefined } as Partial<Item>))}><option value="">None</option><option value="wood">Board</option><option value="steel">Steel</option></select></Field>}
          {(part?.kind === 'tube' || part?.kind === 'slant') && <Field label="Tube"><select value={part.size} onChange={(event) => { const size = Number(event.target.value); if (item) set({ size }); else onChange(setMove(edits, id, { size })); }}>{tubeSizes.map((size) => <option key={size} value={size}>{size} mm</option>)}</select></Field>}
          {shape && <><Num label="Width" value={shape.w} least={10} most={2440} onChange={(w) => set(shape.shape === 'own' || shape.shape === 'circle' ? { w, h: Math.round((w * shape.h) / shape.w) } : { w })} />{shape.shape !== 'circle' && <Num label="Height" value={shape.h} least={10} most={2440} onChange={(h) => set(shape.shape === 'own' ? { h, w: Math.round((h * shape.w) / shape.h) } : { h })} />}</>}
          {across && !(part?.kind === 'board' && part.cut.disc) && <><Num label="Width" value={across.w} least={20} most={2440} onChange={(w) => onChange(setMove(edits, id, { w }))} /><Num label="Height" value={across.h} least={20} most={2440} onChange={(h) => onChange(setMove(edits, id, { h }))} /></>}
          {shape && !shape.cut && <Field label="Thickness"><select value={shape.t} onChange={(event) => set({ t: Number(event.target.value) })}>{(shape.wood ? [12, 18, 25] : sheetGauges.map((gauge) => gauge.thickness)).map((t) => <option key={t} value={t}>{t} mm</option>)}</select></Field>}
          {across && part?.kind === 'board' && <Field label="Thickness"><select value={part.t} onChange={(event) => onChange(setMove(edits, id, { t: Number(event.target.value) }))}>{(part.material === 'wood' ? [6, 12, 18, 25] : sheetGauges.map((gauge) => gauge.thickness)).map((t) => <option key={t} value={t}>{t} mm</option>)}</select></Field>}
          {shape && shape.shape !== 'own' && !shape.wood && <Num label={lines.includes(shape.shape) ? 'Strip' : 'Outline'} value={shape.band ?? 0} least={lines.includes(shape.shape) ? 4 : 0} most={400} onChange={(band) => set({ band })} />}
          {(shape?.shape === 'square' || (across && part?.kind === 'board' && !part.cut.disc)) && <Num label="Rounded corners" value={shape ? shape.corner ?? 0 : part?.kind === 'board' ? part.cut.corner ?? 0 : 0} least={0} most={600} onChange={(corner) => (shape ? set({ corner }) : onChange(setMove(edits, id, { corner })))} />}
          {item && <Num label="Turn" unit="°" value={item.turn ?? 0} least={-360} most={360} onChange={(turn) => set({ turn })} />}
          <Num label="From left" value={rect.x - whole.x} least={-2000} most={8000} onChange={(x) => slide(x - (rect.x - whole.x), 0)} />
          <Num label={view === 'top' ? 'From front' : 'From floor'} value={rect.y - whole.y} least={-2000} most={8000} onChange={(y) => slide(0, y - (rect.y - whole.y))} />
          {gaps?.left != null && <Num label="Gap left" value={gaps.left} least={0} most={6000} onChange={(to) => slide(to - gaps.left!, 0)} />}
          {gaps?.right != null && <Num label="Gap right" value={gaps.right} least={0} most={6000} onChange={(to) => slide(gaps.right! - to, 0)} />}
          {gaps?.down != null && <Num label="Gap below" value={gaps.down} least={0} most={6000} onChange={(to) => slide(0, to - gaps.down!)} />}
          {gaps?.up != null && <Num label="Gap above" value={gaps.up} least={0} most={6000} onChange={(to) => slide(0, gaps.up! - to)} />}
          <Num label={view === 'top' ? 'Height off floor' : 'Depth in'} value={rect.near - whole.near} least={-2000} most={6000} onChange={(z) => slide(0, 0, z - (rect.near - whole.near))} />
        </div>
      )}

      {!id && group && (
        <div className="draw-sizes">
          <Num label="Width" value={group.w} least={20} most={12000} onChange={(w) => onChange(resize(edits, drawing, ids, view, { w }))} />
          <Num label="Height" value={group.h} least={20} most={12000} onChange={(h) => onChange(resize(edits, drawing, ids, view, { h }))} />
          <Num label="From left" value={group.x - whole.x} least={-2000} most={12000} onChange={(x) => slide(x - (group.x - whole.x), 0)} />
          <Num label={view === 'top' ? 'From front' : 'From floor'} value={group.y - whole.y} least={-2000} most={12000} onChange={(y) => slide(0, y - (group.y - whole.y))} />
        </div>
      )}

      <details className="draw-more"><summary>Repeat it</summary><div className="draw-sizes">
        <Num label="Repeat" unit="more" value={many} least={1} most={50} onChange={setMany} />
        <Num label="Every" value={every} least={1} most={6000} onChange={setEvery} />
        <Field label="Going"><select value={way} onChange={(event) => { const next = event.target.value as 'across' | 'up'; setWay(next); setEvery(Math.round((next === 'across' ? rect.w : rect.h) + 100)); }}><option value="across">Across</option><option value="up">{view === 'top' ? 'Back' : 'Up'}</option></select></Field>
        <div className="draw-acts draw-acts-end"><button type="button" onClick={() => { const made = repeat(edits, drawing, ids, view, many, way === 'across' ? every : 0, way === 'up' ? every : 0); onChange(made.edits); setChosen([...ids, ...made.ids]); }}>Repeat</button></div>
      </div></details>
    </div>
  );
}

function Num({ label, value, unit = 'mm', least, most, onChange }: { label: string; value: number; unit?: string; least: number; most: number; onChange: (value: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const shown = String(Math.round(value * 10) / 10);
  const put = (to: number) => onChange(Math.min(most, Math.max(least, to)));
  const done = () => { if (typed !== null && typed.trim() !== '' && typed !== shown && Number.isFinite(Number(typed))) put(Number(typed)); setTyped(null); };
  return (
    <Field label={label} unit={unit}>
      <input inputMode="decimal" value={typed ?? shown} onChange={(event) => setTyped(event.target.value.replace(/[^\d.-]/g, ''))} onFocus={(event) => event.target.select()} onBlur={done}
        onKeyDown={(event) => {
          if (event.key === 'Enter') { event.preventDefault(); done(); }
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); setTyped(null); put(Math.round(value + (event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 10 : 1))); }
        }} />
    </Field>
  );
}
