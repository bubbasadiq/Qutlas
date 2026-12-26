'use client';

import { useState } from 'react';
import { align, even, gapsOf, itemOf, itemRect, joinRects, mirror, partRects, remove, repeat, resize, setItem, setMove, shift, tubeSizes, wholeRect, type Side } from '../lib/draw/edit';
import { choices, isMetal, stuff, thickOf, type Group, type Stuff } from '../lib/draw/stuff';
import { mostHoles, nameOf, ways, type Fill, type Drawing, type Edits, type Item, type ShapeItem, type View } from '../lib/draw/models';
import { lines } from '../lib/draw/shapes';
import { Field } from '../request/parts';
import { lengthTo } from './Editor';
import Icon, { type IconName } from './Icon';

const sides: [Side, IconName, string][] = [['left', 'alignLeft', 'Line up the left sides'], ['centre', 'alignCentre', 'Line up the middles, across'], ['right', 'alignRight', 'Line up the right sides'], ['top', 'alignTop', 'Line up the tops'], ['middle', 'alignMiddle', 'Line up the middles, up and down'], ['bottom', 'alignBottom', 'Line up the bottoms']];

// Everything about the chosen piece, as numbers. What you type is what gets cut.
export default function Inspect({ model, drawing, edits, ids, view, deep, onChange, setChosen, onLock }: { model: string; drawing: Drawing; edits: Edits; ids: string[]; view: View; deep: boolean; onChange: (edits: Edits) => void; setChosen: (ids: string[]) => void; onLock: () => void }) {
  const [many, setMany] = useState(3);
  const [repeating, setRepeating] = useState(false);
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
  // What this one piece is made of, and any pattern cut in it.
  const kind: Group = part?.kind === 'board' && part.material === 'wood' ? 'wood' : 'steel';
  const solid = drawing.solids.find((one) => one.part === id);
  const madeOf = solid && solid.material !== 'panel' ? solid.material : kind;
  const rest = edits.made?.[kind] ?? kind;
  const options = part ? choices(part.kind === 'board' && kind === 'steel' ? 'plate' : model, kind).filter((one) => part.kind === 'board' || stuff[one].bars) : [];
  const own = part ? item?.m ?? edits.moved?.[part.id]?.m : undefined;
  const keep = (change: { m?: Stuff; fill?: Fill; t?: number; ease?: number }) => { if (item) set(change as Partial<ShapeItem>); else if (id) onChange(setMove(edits, id, change)); };
  const swap = (to: string) => { const next = to as Stuff | ''; const t = part?.kind === 'board' ? part.t : 0; keep({ m: next || undefined, ...(t && !stuff[next || kind].sheet.includes(t) ? { t: thickOf(next || kind, t) } : {}) }); };
  const fill = part?.kind === 'board' ? part.fill : undefined;
  const least = part?.kind === 'board' && isMetal(madeOf) ? Math.max(5, part.t) : 8; // a hole smaller than the plate is thick does not cut cleanly
  const cutIn = drawing.pieces.find((piece) => piece.key === solid?.piece);
  const count = fill ? (fill.shape === 'circle' ? cutIn?.flat?.holes.filter((hole) => hole.d === fill.size).length : (cutIn?.flat?.loops?.length ?? 1) - 1) ?? 0 : 0;
  // What the three directions are called depends on where you are looking from.
  const from = { front: ['From left', 'From floor', 'From front'], side: ['From front', 'From floor', 'From left'], top: ['From left', 'From front', 'From floor'] }[view];

  return (
    <div className="draw-inspect">
      <div className="draw-inspect-head"><h2>{id ? item ? (shape?.cut ? `${nameOf(item)}, cut out` : nameOf(item)) : part?.label : `${ids.length} pieces`}</h2><button type="button" className="text-button" onClick={() => setChosen([])}>Done</button></div>

      <div className="draw-acts">
        <Act icon="copy" words="Copy" onClick={() => take(repeat(edits, drawing, ids, view, 1, 40, view === 'top' ? 40 : 0))} />
        <Act icon="mirror" words="Mirror" onClick={() => take(mirror(edits, drawing, ids, view))} />
        <Act icon="repeat" words="Repeat" on={repeating} onClick={() => setRepeating(!repeating)} />
        {ids.length > 2 && <Act icon="even" words="Space evenly" onClick={() => onChange(even(edits, drawing, ids, view))} />}
        {part?.kind === 'board' && madeOf !== 'granite' && <Act icon="pattern" words="Pattern" on={Boolean(fill)} onClick={() => keep({ fill: fill ? undefined : { shape: 'circle', size: Math.max(least, 12), gap: Math.max(least, 12), edge: 15 } })} />}
        {shape && (shape.cut || face) && <Act icon={shape.cut ? 'shape' : 'cut'} words={shape.cut ? 'Make solid' : 'Cut out'} onClick={() => set({ cut: !shape.cut, ...(board ? { z: board } : {}) })} />}
        <Act icon="lock" words="Lock" onClick={onLock} />
        <Act icon="remove" words="Remove" bad onClick={() => { onChange(remove(edits, ids)); setChosen([]); }} />
      </div>

      {ids.length > 1 && <div className="draw-align" role="group" aria-label="Line up">{sides.map(([side, icon, words]) => <button key={side} type="button" aria-label={words} title={words} onClick={() => onChange(align(edits, drawing, ids, view, side))}><Icon name={icon} /></button>)}</div>}

      {repeating && (
        <div className="draw-rows draw-repeat">
          <Num label="How many more" unit="" value={many} least={1} most={50} whole onChange={setMany} />
          <Num label="One every" value={every} least={1} most={6000} onChange={setEvery} />
          <Field label="Going"><select value={way} onChange={(event) => { const next = event.target.value as 'across' | 'up'; setWay(next); setEvery(Math.round((next === 'across' ? rect.w : rect.h) + 100)); }}><option value="across">Across</option><option value="up">{view === 'top' ? 'Back' : 'Up'}</option></select></Field>
          <button type="button" className="secondary-button" onClick={() => { const made = repeat(edits, drawing, ids, view, many, way === 'across' ? every : 0, way === 'up' ? every : 0); onChange(made.edits); setChosen([...ids, ...made.ids]); }}>Add {many} more</button>
        </div>
      )}

      {id && (
        <div className="draw-rows">
          {part?.kind === 'tube' && !part.mitre && <Num label="Length" value={part.run ?? part.length} least={20} most={6000} onChange={(length) => onChange(lengthTo(edits, drawing, id, view, length))} />}
          {part?.kind === 'slant' && item && <Num label="Length" value={part.run ?? Math.hypot(...part.to.map((n, i) => n - part.from[i]))} least={20} most={6000} onChange={(length) => onChange(lengthTo(edits, drawing, id, view, length))} />}
          {deep && item?.type === 'bar' && item.view === 'front' && (item.turn ?? 0) % 180 === 0 && <Field label="Shelf on it"><select value={item.shelf ?? ''} onChange={(event) => onChange(setItem(edits, id, { shelf: (event.target.value || undefined) as 'wood' | 'steel' | undefined } as Partial<Item>))}><option value="">None</option><option value="wood">Board</option><option value="steel">Steel</option></select></Field>}
          {(part?.kind === 'tube' || part?.kind === 'slant') && <Field label="Tube"><select value={part.size} onChange={(event) => { const size = Number(event.target.value); if (item) set({ size }); else onChange(setMove(edits, id, { size })); }}>{tubeSizes.map((size) => <option key={size} value={size}>{size} mm</option>)}</select></Field>}
          {options.length > 1 && <Field label="Made of"><select value={own ?? ''} onChange={(event) => swap(event.target.value)}><option value="">Like the rest</option>{options.filter((one) => one !== rest).map((one) => <option key={one} value={one}>{stuff[one].name}</option>)}</select></Field>}
          {shape && <><Num label="Width" value={shape.w} least={10} most={2440} onChange={(w) => set(shape.shape === 'own' || shape.shape === 'circle' ? { w, h: Math.round((w * shape.h) / shape.w) } : { w })} />{shape.shape !== 'circle' && <Num label="Height" value={shape.h} least={10} most={2440} onChange={(h) => set(shape.shape === 'own' ? { h, w: Math.round((h * shape.w) / shape.h) } : { h })} />}</>}
          {across && !(part?.kind === 'board' && part.cut.disc) && <><Num label="Width" value={across.w} least={20} most={2440} onChange={(w) => onChange(setMove(edits, id, { w }))} /><Num label="Height" value={across.h} least={20} most={2440} onChange={(h) => onChange(setMove(edits, id, { h }))} /></>}
          {shape && !shape.cut && <Field label="Thickness"><select value={shape.t} onChange={(event) => set({ t: Number(event.target.value) })}>{(madeOf === 'wood' && shape.wood ? [12, 18, 25] : stuff[madeOf].sheet).map((t) => <option key={t} value={t}>{t} mm</option>)}</select></Field>}
          {across && part?.kind === 'board' && <Field label="Thickness"><select value={part.t} onChange={(event) => onChange(setMove(edits, id, { t: Number(event.target.value) }))}>{[...new Set([part.t, ...stuff[madeOf].sheet])].sort((a, b) => a - b).map((t) => <option key={t} value={t}>{t} mm</option>)}</select></Field>}
          {shape && shape.shape !== 'own' && !shape.wood && <Num label={lines.includes(shape.shape) ? 'Strip' : 'Outline'} value={shape.band ?? 0} least={lines.includes(shape.shape) ? 4 : 0} most={400} onChange={(band) => set({ band })} />}
          {(shape?.shape === 'square' || (across && part?.kind === 'board' && !part.cut.disc)) && <Num label="Rounded corners" value={shape ? shape.corner ?? 0 : part?.kind === 'board' ? part.cut.corner ?? 0 : 0} least={0} most={600} onChange={(corner) => (shape ? set({ corner }) : onChange(setMove(edits, id, { corner })))} />}
          {part?.kind === 'board' && !fill && <Field label="Edges"><select value={Math.min(part.ease ?? 0, part.t / 2)} onChange={(event) => keep({ ease: Number(event.target.value) })}><option value={0}>Sharp</option>{[2, 5, 10].filter((r) => r < part.t / 2).map((r) => <option key={r} value={r}>{r} mm round</option>)}<option value={part.t / 2}>Full round</option></select></Field>}
          {item && <Num label="Turn" unit="°" value={item.turn ?? 0} least={-360} most={360} onChange={(turn) => set({ turn })} />}
        </div>
      )}

      {fill && (
        <div className="draw-rows draw-repeat">
          <Field label="Holes"><select value={fill.shape} onChange={(event) => keep({ fill: { ...fill, shape: event.target.value as Fill['shape'] } })}><option value="circle">Round</option><option value="hexagon">Honeycomb</option><option value="diamond">Diamond</option><option value="square">Square</option></select></Field>
          <Num label="Across" value={fill.size} least={least} most={500} onChange={(size) => keep({ fill: { ...fill, size } })} />
          <Num label="Between" value={fill.gap} least={Math.max(3, part?.kind === 'board' ? part.t : 3)} most={500} onChange={(gap) => keep({ fill: { ...fill, gap } })} />
          <Num label="Plain edge" value={fill.edge} least={5} most={500} onChange={(edge) => keep({ fill: { ...fill, edge } })} />
          <p role="status">{count > 0 ? `${count} holes. ${Math.round((cutIn?.open ?? 0) * 100)}% open.` : `No room, or more than ${mostHoles} holes. Make them bigger or fewer.`}</p>
        </div>
      )}

      {id && gaps && (gaps.left != null || gaps.right != null || gaps.up != null || gaps.down != null) && (
        <div className="draw-around" role="group" aria-label="Space around it">
          {gaps.up != null && <Num label="Gap above" at="up" value={gaps.up} least={0} most={6000} onChange={(to) => slide(0, gaps.up! - to)} />}
          {gaps.left != null && <Num label="Gap left" at="left" value={gaps.left} least={0} most={6000} onChange={(to) => slide(to - gaps.left!, 0)} />}
          <span aria-hidden="true">Space around</span>
          {gaps.right != null && <Num label="Gap right" at="right" value={gaps.right} least={0} most={6000} onChange={(to) => slide(gaps.right! - to, 0)} />}
          {gaps.down != null && <Num label="Gap below" at="down" value={gaps.down} least={0} most={6000} onChange={(to) => slide(0, to - gaps.down!)} />}
        </div>
      )}

      {id && (
        <div className="draw-rows">
          <Num label={from[0]} value={rect.x - whole.x} least={-2000} most={8000} onChange={(x) => slide(x - (rect.x - whole.x), 0)} />
          <Num label={from[1]} value={rect.y - whole.y} least={-2000} most={8000} onChange={(y) => slide(0, y - (rect.y - whole.y))} />
          <Num label={from[2]} value={rect.near - whole.near} least={-2000} most={6000} onChange={(z) => slide(0, 0, z - (rect.near - whole.near))} />
        </div>
      )}

      {!id && group && (
        <div className="draw-rows">
          <Num label="Width" value={group.w} least={20} most={12000} onChange={(w) => onChange(resize(edits, drawing, ids, view, { w }))} />
          <Num label="Height" value={group.h} least={20} most={12000} onChange={(h) => onChange(resize(edits, drawing, ids, view, { h }))} />
          <Num label={from[0]} value={group.x - whole.x} least={-2000} most={12000} onChange={(x) => slide(x - (group.x - whole.x), 0)} />
          <Num label={from[1]} value={group.y - whole.y} least={-2000} most={12000} onChange={(y) => slide(0, y - (group.y - whole.y))} />
        </div>
      )}
    </div>
  );
}

function Act({ icon, words, bad, on, onClick }: { icon: IconName; words: string; bad?: boolean; on?: boolean; onClick: () => void }) {
  return <button type="button" className={bad ? 'is-bad' : undefined} aria-pressed={on} onClick={onClick}><Icon name={icon} /><span>{words}</span></button>;
}

// The few things people do most, beside the drawing on a phone.
export function Quick({ drawing, edits, ids, view, onChange, setChosen }: { drawing: Drawing; edits: Edits; ids: string[]; view: View; onChange: (edits: Edits) => void; setChosen: (ids: string[]) => void }) {
  const id = ids.length === 1 ? ids[0] : null;
  const item = id ? itemOf(edits, id) : undefined;
  const part = drawing.parts.find((one) => one.id === id);
  const long = part?.kind === 'tube' && !part.mitre ? part.run ?? part.length : part?.kind === 'slant' && item ? part.run ?? Math.hypot(...part.to.map((n, i) => n - part.from[i])) : null;
  const take = (made: { edits: Edits; ids: string[] }) => { onChange(made.edits); if (made.ids.length) setChosen(made.ids); };
  return (
    <div className="draw-quick">
      {id && long !== null ? <Num key={id} label="Length" value={long} least={20} most={6000} onChange={(length) => onChange(lengthTo(edits, drawing, id, view, length))} />
        : id && item?.type === 'shape' ? <Num key={id} label="Width" value={item.w} least={10} most={2440} onChange={(w) => onChange(setItem(edits, id, (item.shape === 'own' || item.shape === 'circle' ? { w, h: Math.round((w * item.h) / item.w) } : { w }) as Partial<Item>))} />
          : <strong>{id ? part?.label : `${ids.length} pieces`}</strong>}
      <button type="button" aria-label="Copy it" onClick={() => take(repeat(edits, drawing, ids, view, 1, 40, view === 'top' ? 40 : 0))}><Icon name="copy" /></button>
      <button type="button" aria-label="Mirror it" onClick={() => take(mirror(edits, drawing, ids, view))}><Icon name="mirror" /></button>
      <button type="button" className="is-bad" aria-label="Remove it" onClick={() => { onChange(remove(edits, ids)); setChosen([]); }}><Icon name="remove" /></button>
    </div>
  );
}

function Num({ label, value, unit = 'mm', least, most, whole = false, at, onChange }: { label: string; value: number; unit?: string; least: number; most: number; whole?: boolean; at?: string; onChange: (value: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const shown = String(Math.round(value * 10) / 10);
  const put = (to: number) => onChange(Math.min(most, Math.max(least, whole ? Math.round(to) : to)));
  const done = () => { if (typed !== null && typed.trim() !== '' && typed !== shown && Number.isFinite(Number(typed))) put(Number(typed)); setTyped(null); };
  const field = (
    <Field label={label} unit={at ? undefined : unit}>
      <input inputMode="decimal" value={typed ?? shown} onChange={(event) => setTyped(event.target.value.replace(/[^\d.-]/g, ''))} onFocus={(event) => event.target.select()} onBlur={done}
        onKeyDown={(event) => {
          if (event.key === 'Enter') { event.preventDefault(); done(); }
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); setTyped(null); put(Math.round(value + (event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 10 : 1))); }
        }} />
    </Field>
  );
  return at ? <div className={`is-${at}`}>{field}</div> : field;
}
