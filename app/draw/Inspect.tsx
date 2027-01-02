'use client';

import { useState } from 'react';
import { layer } from '../lib/draw/arrange';
import { align, even, gapsOf, itemOf, itemRect, joinRects, mirror, partRects, remove, repeat, resize, setItem, setMove, shift, tubeSizes, wholeRect, type Side } from '../lib/draw/edit';
import { choices, isMetal, stuff, thickOf, type Group, type Stuff } from '../lib/draw/stuff';
import { mostHoles, nameOf, ways, type BarItem, type Fill, type Drawing, type FormItem, type Edits, type Item, type ShapeItem, type View } from '../lib/draw/models';
import { lines } from '../lib/draw/shapes';
import { Field } from '../request/parts';
import { asSection, setForm } from '../lib/draw/craft';
import { fits } from '../lib/draw/shop';
import { bodyOf } from '../lib/draw/body';
import { flexible, madeFrom, sheetFor, sheetsFor } from '../lib/draw/flex';
import { formNames, type Params } from '../lib/draw/forms';
import { finishes, colours, put, type Finish, type Look } from '../lib/draw/more';
import { does } from '../lib/draw/program';
import { sectionOf } from '../lib/draw/craft';
import { fieldName, splitKey, type Field as RuleField } from '../lib/draw/rules';
import { kinds, profileOf } from '../lib/draw/section';
import { lengthTo } from './Editor';
import { Joints } from './Join';
import { Inside } from './Inside';
import Num from './Num';
import Icon, { type IconName } from './Icon';

const sides: [Side, IconName, string][] = [['left', 'alignLeft', 'Line up the left sides'], ['centre', 'alignCentre', 'Line up the middles, across'], ['right', 'alignRight', 'Line up the right sides'], ['top', 'alignTop', 'Line up the tops'], ['middle', 'alignMiddle', 'Line up the middles, up and down'], ['bottom', 'alignBottom', 'Line up the bottoms']];

// Everything about the chosen piece, as numbers. What you type is what gets cut.
export default function Inspect({ block, model, drawing, edits, ids, view, deep, onChange, setChosen, onLock, onShape, onAsk, onJoint }: { block: React.ReactNode; onShape: () => void; onAsk: (id: string) => void; onJoint: (key: string) => void; model: string; drawing: Drawing; edits: Edits; ids: string[]; view: View; deep: boolean; onChange: (edits: Edits) => void; setChosen: (ids: string[]) => void; onLock: () => void }) {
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
  const joints = Object.entries(edits.more?.joints ?? {}).filter(([, one]) => one.a === id || one.b === id);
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
  const options = part && !(item?.type === 'form' && item.form === 'flex') ? choices(part.kind === 'board' && kind === 'steel' ? 'plate' : model, kind).filter((one) => part.kind === 'board' || stuff[one].bars).concat(item?.type === 'form' && (item.form === 'block' || item.form === 'free' || item.form === 'file') ? ['printed'] : []) : [];
  const own = part ? item?.m ?? edits.moved?.[part.id]?.m : undefined;
  const keep = (change: { m?: Stuff; fill?: Fill; t?: number; ease?: number }) => { if (item) set(change as Partial<ShapeItem>); else if (id) onChange(setMove(edits, id, change)); };
  const swap = (to: string) => { const next = to as Stuff | ''; const t = part?.kind === 'board' ? part.t : 0; keep({ m: next || undefined, ...(t && !stuff[next || kind].sheet.includes(t) ? { t: thickOf(next || kind, t) } : {}) }); };
  const fill = part?.kind === 'board' ? part.fill : undefined;
  const least = part?.kind === 'board' && isMetal(madeOf) ? Math.max(5, part.t) : 8; // a hole smaller than the plate is thick does not cut cleanly
  const cutIn = drawing.pieces.find((piece) => piece.key === solid?.piece);
  const count = fill ? (fill.shape === 'circle' ? cutIn?.flat?.holes.filter((hole) => hole.d === fill.size).length : (cutIn?.flat?.loops?.length ?? 1) - 1) ?? 0 : 0;
  const form = item?.type === 'form' ? item : undefined;
  const bar = part && (part.kind === 'tube' || part.kind === 'slant');
  const section = item?.type === 'bar' ? sectionOf(item) : part?.kind === 'slant' && part.section ? part.section : part?.kind === 'tube' ? sectionOf(part) : undefined;
  const looks = edits.more?.looks;
  const look: Look | undefined = looks?.[ids[0]] ?? looks?.all;
  const finish = (next: Look) => onChange(ids.reduce((all, one) => put(all, 'looks', one, next.f === 'raw' ? (looks?.all ? next : undefined) : next), edits));
  const ruleFor = (key: RuleField) => edits.more?.rules?.[`${id}.${key}`];
  const rules = (key: RuleField) => (item ? { rule: ruleFor(key), onRule: (words: string | undefined) => onChange(put(edits, 'rules', `${id}.${key}`, words)) } : {});
  const name = id ? edits.more?.names?.[id] ?? '' : '';
  const plainName = id ? (item ? `${nameOf(item)}${shape?.cut ? ', cut out' : ''}` : part?.label ?? '') : '';
  // What the three directions are called depends on where you are looking from.
  const from = { front: ['From left', 'From floor', 'From front'], side: ['From front', 'From floor', 'From left'], top: ['From left', 'From front', 'From floor'] }[view];

  return (
    <div className="draw-inspect">
      <div className="draw-inspect-head">{id ? <input className="draw-name" aria-label="Name of this piece" placeholder={plainName} maxLength={60} defaultValue={name} key={`${id}${name}`} onBlur={(event) => { const words = event.target.value.trim(); if (words !== name) onChange(put(edits, 'names', id, words && words !== plainName ? words : undefined)); }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /> : <h2>{ids.length} pieces</h2>}<button type="button" className="text-button" onClick={() => setChosen([])}>Done</button></div>

      <div className="draw-acts">
        {ids.length > 1 && <Act main icon="join" words="Join" onClick={() => onAsk('fix')} />}
        <Act icon="copy" words="Copy" onClick={() => onAsk('double')} />
        <Act icon="mirror" words="Mirror" onClick={() => take(mirror(edits, drawing, ids, view))} />
        <Act icon="toFront" words="Bring to front" onClick={() => onAsk('to-front')} />
        <Act icon="toBack" words="Send to back" onClick={() => onAsk('to-back')} />
        <Act icon="repeat" words="Repeat" on={repeating} onClick={() => setRepeating(!repeating)} />
        {ids.length > 2 && <Act icon="even" words="Space evenly" onClick={() => onChange(even(edits, drawing, ids, view))} />}
        {part?.kind === 'board' && madeOf !== 'granite' && <Act icon="pattern" words="Pattern" on={Boolean(fill)} onClick={() => keep({ fill: fill ? undefined : { shape: 'circle', size: Math.max(least, 12), gap: Math.max(least, 12), edge: 15 } })} />}
        {shape && (shape.cut || face) && <Act icon={shape.cut ? 'shape' : 'cut'} words={shape.cut ? 'Make solid' : 'Cut out'} onClick={() => set({ cut: !shape.cut, ...(board ? { z: board } : {}) })} />}
        {id && (part?.kind === 'board' || (shape && !shape.cut) || bar || form?.form === 'path') && <Act icon="draw" words={bar || form ? 'Bend' : 'Edge'} onClick={onShape} />}
        <Act icon="lock" words="Lock" onClick={onLock} />
        <Act icon="remove" words="Remove" bad onClick={() => { onChange(remove(edits, ids)); setChosen([]); }} />
      </div>

      {ids.length > 1 && <div className="draw-align" role="group" aria-label="Line up">{sides.map(([side, icon, words]) => <button key={side} type="button" aria-label={words} data-tip={words} onClick={() => onChange(align(edits, drawing, ids, view, side))}><Icon name={icon} /></button>)}<Act icon="group" words={edits.more?.groups?.[ids[0]] ? 'Ungroup' : 'Group'} onClick={() => onAsk(edits.more?.groups?.[ids[0]] ? 'ungroup' : 'group')} /></div>}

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
          {bar && section && <Field label="Section"><select value={section} onChange={(event) => { const to = event.target.value; const plain = tubeSizes.find((size) => sectionOf({ size }) === to); if (plain && !(item as BarItem | undefined)?.section) { if (item) set({ size: plain }); else onChange(setMove(edits, id, { size: plain })); } else onChange(asSection(edits, drawing, id, to)); }}>{!Object.values(kinds).some(({ sizes }) => sizes.includes(section)) && <option value={section}>{profileOf(section)?.name}</option>}{Object.values(kinds).map(({ name: called, sizes }) => <optgroup key={called} label={called}>{sizes.map((one) => <option key={one} value={one}>{profileOf(one)!.name}</option>)}</optgroup>)}</select></Field>}
          {options.length > 1 && <Field label="Made of"><select value={own ?? ''} onChange={(event) => swap(event.target.value)}><option value="">Like the rest</option>{options.filter((one) => one !== rest).map((one) => <option key={one} value={one}>{stuff[one].name}</option>)}</select></Field>}
          {shape && <><Num label="Width" {...rules('w')} value={shape.w} least={10} most={2440} onChange={(w) => set((shape.shape === 'own' && !shape.path) || shape.shape === 'circle' ? { w, h: Math.round((w * shape.h) / shape.w) } : { w })} />{shape.shape !== 'circle' && <Num label="Height" {...rules('h')} value={shape.h} least={10} most={2440} onChange={(h) => set(shape.shape === 'own' && !shape.path ? { h, w: Math.round((h * shape.w) / shape.h) } : { h })} />}</>}
          {across && !(part?.kind === 'board' && part.cut.disc) && <><Num label="Width" value={across.w} least={20} most={2440} onChange={(w) => onChange(setMove(edits, id, { w }))} /><Num label="Height" value={across.h} least={20} most={2440} onChange={(h) => onChange(setMove(edits, id, { h }))} /></>}
          {shape && !shape.cut && <Field label="Thickness"><select value={shape.t} onChange={(event) => set({ t: Number(event.target.value) })}>{[...new Set([shape.t, ...(madeOf === 'wood' && shape.wood ? [12, 18, 25] : stuff[madeOf].sheet)])].sort((a, b) => a - b).map((t) => <option key={t} value={t}>{t} mm</option>)}</select></Field>}
          {across && part?.kind === 'board' && <Field label="Thickness"><select value={part.t} onChange={(event) => onChange(setMove(edits, id, { t: Number(event.target.value) }))}>{[...new Set([part.t, ...stuff[madeOf].sheet])].sort((a, b) => a - b).map((t) => <option key={t} value={t}>{t} mm</option>)}</select></Field>}
          {shape && shape.shape !== 'own' && !shape.wood && <Num label={lines.includes(shape.shape) ? 'Strip' : 'Outline'} value={shape.band ?? 0} least={lines.includes(shape.shape) ? 4 : 0} most={400} onChange={(band) => set({ band })} />}
          {(shape?.shape === 'square' || (across && part?.kind === 'board' && !part.cut.disc)) && <Num label="Rounded corners" value={shape ? shape.corner ?? 0 : part?.kind === 'board' ? part.cut.corner ?? 0 : 0} least={0} most={600} onChange={(corner) => (shape ? set({ corner }) : onChange(setMove(edits, id, { corner })))} />}
          {part?.kind === 'board' && !fill && <Field label="Edges"><select value={Math.min(part.ease ?? 0, part.t / 2)} onChange={(event) => keep({ ease: Number(event.target.value) })}><option value={0}>Sharp</option>{[2, 5, 10].filter((r) => r < part.t / 2).map((r) => <option key={r} value={r}>{r} mm round</option>)}<option value={part.t / 2}>Full round</option></select></Field>}
          {shape && !shape.cut && shape.t > 5 && <Num label="Hollow walls" blank value={shape.shell ?? 0} least={0} most={shape.t} onChange={(shell) => set({ shell: shell || undefined })} />}
          {shape?.cut && shape.shape === 'circle' && <Field label="Kind"><select value={shape.hole ?? ''} onChange={(event) => set({ hole: (event.target.value || undefined) as ShapeItem['hole'] })}><option value="">Plain</option><option value="tapped">Tapped</option><option value="countersunk">Countersunk</option></select></Field>}
          {shape?.cut && shape.shape === 'circle' && <Field label="Made for"><select value={fits.flatMap(({ list: all }) => all).find(({ fit }) => fit.d === shape.w && fit.kind === shape.hole && fit.note === shape.fit)?.name ?? ''} onChange={(event) => { const fit = fits.flatMap(({ list: all }) => all).find((one) => one.name === event.target.value)?.fit; if (fit) set({ w: fit.d, h: fit.d, hole: fit.kind, fit: fit.note }); else set({ fit: undefined }); }}><option value="">Its own size</option>{fits.map(({ group: kind_, list: all }) => <optgroup key={kind_} label={kind_}>{all.map(({ name: one }) => <option key={one} value={one}>{one}</option>)}</optgroup>)}</select></Field>}
          {shape?.cut && drawing.parts.some((one) => one.item?.type === 'form' && one.item.form === 'tray') && <Field label="Goes through"><select value={shape.thru ?? ''} onChange={(event) => set({ thru: (event.target.value || undefined) as ShapeItem['thru'] })}><option value="">The near side</option><option value="far">The far side</option><option value="all">Both sides</option></select></Field>}
          {block}
          {form && (form.form === 'block' || (form.form === 'free' && !form.p.t && !form.p.layer)) && <Inside item={form} material={madeOf} onChange={(change) => onChange(setForm(edits, id, change))} />}
          {form && !block && <FormSizes item={form} onChange={(change) => onChange(setForm(edits, id, change))} />}
          {item && <Num label="Turn" {...rules('turn')} unit="°" value={item.turn ?? 0} least={-360} most={360} onChange={(turn) => set({ turn })} />}
        </div>
      )}

      {!shape?.cut && ids.some((one) => drawing.solids.find((each) => each.part === one)?.material === 'steel') && <button type="button" className="text-button draw-told" onClick={() => onAsk('program')}>{edits.more?.told?.[ids[0]] ? does[edits.more.told[ids[0]].does].name : 'Program the steel'}</button>}
      {!shape?.cut && <div className="draw-rows"><Finishing look={look} metal={isMetal(madeOf)} onPick={finish} /></div>}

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

      {id && <textarea className="draw-part-note" key={`${id}${edits.more?.notes?.[id] ?? ''}`} aria-label="Note for the workshop" placeholder="Note for the workshop" rows={1} maxLength={400} defaultValue={edits.more?.notes?.[id] ?? ''} onBlur={(event) => { const words = event.target.value.trim(); if (words !== (edits.more?.notes?.[id] ?? '')) onChange(put(edits, 'notes', id, words || undefined)); }} />}
      {id && item && Object.entries(edits.more?.rules ?? {}).some(([key]) => splitKey(key)[0] === id) && <ul className="draw-rules">{Object.entries(edits.more!.rules!).filter(([key]) => splitKey(key)[0] === id).map(([key, words]) => <li key={key}><span>{fieldName(splitKey(key)[1])} = {sayRule(words, drawing, edits)}</span><button type="button" className="text-button" onClick={() => onChange(put(edits, 'rules', key, undefined))}>Let go</button></li>)}</ul>}

      {id && joints.length > 0 && <Joints drawing={drawing} edits={edits} change={onChange} list={joints} onOpen={onJoint} />}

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

function Act({ icon, words, bad, main, on, onClick }: { icon: IconName; words: string; bad?: boolean; main?: boolean; on?: boolean; onClick: () => void }) {
  return <button type="button" className={bad ? 'is-bad' : main ? 'is-main' : undefined} aria-label={words} data-tip={main ? undefined : words} aria-pressed={on} onClick={onClick}><Icon name={icon} /><span>{words}</span></button>;
}

// The few things people do most, beside the drawing on a phone.
export function Quick({ drawing, edits, ids, view, onChange, setChosen, onJoin, onAsk }: { drawing: Drawing; edits: Edits; ids: string[]; view: View; onChange: (edits: Edits) => void; setChosen: (ids: string[]) => void; onJoin: () => void; onAsk?: (id: string) => void }) {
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
      {ids.length > 1 && <button type="button" aria-label="Join them" onClick={onJoin}><Icon name="join" /></button>}
      <button type="button" aria-label="Copy it" onClick={() => (onAsk ? onAsk('double') : take(repeat(edits, drawing, ids, view, 1, 40, view === 'top' ? 40 : 0)))}><Icon name="copy" /></button>
      <button type="button" aria-label="Mirror it" onClick={() => take(mirror(edits, drawing, ids, view))}><Icon name="mirror" /></button>
      <button type="button" aria-label="Bring to front" onClick={() => (onAsk ? onAsk('to-front') : onChange(layer(edits, drawing, ids, view, 'front')))}><Icon name="toFront" /></button>
      <button type="button" aria-label="Send to back" onClick={() => (onAsk ? onAsk('to-back') : onChange(layer(edits, drawing, ids, view, 'back')))}><Icon name="toBack" /></button>
      <button type="button" className="is-bad" aria-label="Remove it" onClick={() => { onChange(remove(edits, ids)); setChosen([]); }}><Icon name="remove" /></button>
    </div>
  );
}

// A rule in words, with the names of pieces instead of their numbers.
export const sayRule = (words: string, drawing: Drawing, edits: Edits) => words.replace(/\{([^{}]+)\}/g, (_, ref: string) => { const [id, field] = splitKey(ref); const part = drawing.parts.find((one) => one.id === id); const item = itemOf(edits, id); return `${(part?.label ?? (item ? nameOf(item) : 'something gone')).toLowerCase()} ${({ w: 'width', h: 'height', t: 'thickness', x: 'middle, across', y: 'middle, up', wide: 'width', tall: 'height' } as Record<string, string>)[field] ?? field}`; });

// The finish, its shine and its colour.
export function Finishing({ look, metal, onPick }: { look?: Look; metal: boolean; onPick: (look: Look) => void }) {
  return <>
    <Field label="Finish"><select value={look?.f ?? 'raw'} onChange={(event) => { const f = event.target.value as Finish; onPick({ f, ...(finishes[f].colour ? { c: look?.c ?? (f === 'stained' ? '#6e2f22' : '#17181c') } : {}) }); }}>{(Object.keys(finishes) as Finish[]).filter((f) => f === look?.f || (metal ? finishes[f].metal : finishes[f].wood)).map((f) => <option key={f} value={f}>{finishes[f].name}</option>)}</select></Field>
    {look?.f === 'painted' && <Field label="Shine"><select value={String(look.gloss ?? 0.5)} onChange={(event) => onPick({ ...look, gloss: Number(event.target.value) })}><option value="0.15">Matt</option><option value="0.5">Satin</option><option value="0.9">Gloss</option></select></Field>}
    {look && finishes[look.f].colour && <Swatches value={look.c} onPick={(c) => onPick({ ...look, c })} />}
  </>;
}

export function Swatches({ value, onPick }: { value?: string; onPick: (colour: string) => void }) {
  return <div className="draw-swatches" role="group" aria-label="Colour">{colours.map(([name, c]) => <button key={c} type="button" aria-label={name} data-tip={name} aria-pressed={value === c} style={{ background: c }} onClick={() => onPick(c)} />)}<label title="Any colour" style={{ background: value && !colours.some(([, c]) => c === value) ? value : undefined }}><input type="color" aria-label="Any colour" value={value ?? '#888888'} onChange={(event) => onPick(event.target.value.toLowerCase())} /></label></div>;
}

const sizesOf: Partial<Record<FormItem['form'], [string, string, number, number, string?][]>> = {
  path: [['r', 'Bend radius', 5, 3000]], ring: [['d', 'Across the middle', 20, 6000], ['deg', 'Part of a circle', 10, 360, '°']], roll: [['d', 'Inside, across', 5, 3000], ['deg', 'Part of a circle', 10, 360, '°'], ['long', 'Length', 5, 3000]], flex: [['d', 'Inside, across', 5, 6000], ['deg', 'Bends by', 5, 350, '°'], ['long', 'Length', 20, 3000], ['a', 'Flat before', 0, 3000], ['b', 'Flat after', 0, 3000]], fold: [['long', 'Length', 5, 3000]],
  blend: [['w', 'Bottom width', 1, 3000], ['h', 'Bottom depth', 1, 3000], ['w2', 'Top width', 1, 3000], ['h2', 'Top depth', 1, 3000], ['long', 'Height', 5, 3000]], spin: [['w', 'Across', 2, 2000], ['h', 'Height', 2, 3000], ['deg', 'Part of a circle', 10, 360, '°']],
  tray: [['w', 'Width', 30, 2400], ['deep', 'Depth', 30, 1200], ['front', 'Front up', 0, 600], ['back', 'Back up', 0, 600], ['left', 'Left up', 0, 600], ['right', 'Right up', 0, 600], ['lip', 'Lip turned in', 0, 200]],
  bolt: [['long', 'Holds', 1, 500]], hinge: [['h', 'Height', 20, 300], ['w', 'Leaf', 10, 200]], castor: [['d', 'Across', 25, 300]], foot: [['d', 'Across', 10, 200], ['h', 'Height', 5, 200]], handle: [['long', 'Length', 40, 1000], ['out', 'Stands out', 15, 200], ['d', 'Bar', 6, 32]], lock: [['w', 'Width', 20, 150], ['h', 'Height', 30, 200]],
  file: [['w', 'Width', 0.1, 20000], ['h', 'Height', 0.1, 20000], ['deep', 'Depth', 0.1, 20000]],
};
// What a curved board is cut from, and how far those cuts will let it go.
function Curving({ item, onChange }: { item: FormItem; onChange: (change: Partial<FormItem>) => void }) {
  const m = madeFrom(item.m);
  const { flex, words } = bodyOf(item);
  const turn = (to: Stuff) => onChange({ m: to, p: { ...item.p, t: sheetFor(to, item.p.t) } });
  return <>
    <Field label="Made of"><select value={m} onChange={(event) => turn(event.target.value as Stuff)}>{flexible.map((one) => <option key={one} value={one}>{stuff[one].name}</option>)}</select></Field>
    <Field label="Thickness"><select value={item.p.t} onChange={(event) => onChange({ p: { ...item.p, t: Number(event.target.value) } })}>{[...new Set([item.p.t, ...sheetsFor(m)])].sort((a, b) => a - b).map((t) => <option key={t} value={t}>{t} mm</option>)}</select></Field>
    {flex?.ok && <p role="status">{/(\d+) rows/.exec(words)?.[0]} of cuts. Goes to about {Math.ceil(flex.r * 2)} mm inside.</p>}
  </>;
}
function FormSizes({ item, onChange }: { item: FormItem; onChange: (change: Partial<FormItem>) => void }) {
  const set = (change: Params) => onChange({ p: { ...item.p, ...change } });
  return <>
    {(item.form === 'path' || item.form === 'ring') && <Field label="Section"><select value={item.section} onChange={(event) => onChange({ section: event.target.value })}>{Object.values(kinds).map(({ name, sizes }) => <optgroup key={name} label={name}>{sizes.map((one) => <option key={one} value={one}>{profileOf(one)!.name}</option>)}</optgroup>)}</select></Field>}
    {item.form === 'bolt' && <Field label="Size"><select value={item.p.d} onChange={(event) => set({ d: Number(event.target.value) })}>{[6, 8, 10, 12, 16, 20].map((d) => <option key={d} value={d}>M{d}</option>)}</select></Field>}
    {(sizesOf[item.form] ?? []).map(([key, label, least, most, unit]) => <Num key={key} label={label} unit={unit} value={item.p[key]} least={least} most={most} onChange={(value) => set({ [key]: value })} />)}
    {item.form === 'flex' && <Curving item={item} onChange={onChange} />}
    {(item.form === 'roll' || item.form === 'fold' || item.form === 'tray' || item.form === 'blend') && <Field label="Thickness"><select value={item.p.t} onChange={(event) => set({ t: Number(event.target.value) })}>{[...new Set([item.p.t, ...(item.form === 'blend' ? [0] : []), 1, 1.2, 1.5, 2, 3, 4, 5, 6, 8, 10])].sort((a, b) => a - b).map((t) => <option key={t} value={t}>{t ? `${t} mm` : 'Solid'}</option>)}</select></Field>}
    {item.form === 'blend' && <><Field label="Bottom"><select value={item.p.a} onChange={(event) => set({ a: Number(event.target.value) })}><option value={1}>Square</option><option value={0}>Round</option></select></Field><Field label="Top"><select value={item.p.b} onChange={(event) => set({ b: Number(event.target.value) })}><option value={1}>Square</option><option value={0}>Round</option></select></Field></>}
    {item.form === 'fold' && <div className="draw-folds"><strong>{formNames.fold}</strong>{item.runs!.map((run, i) => <div key={i}><Num label={`Side ${i + 1}`} value={run} least={3} most={3000} onChange={(to) => onChange({ runs: item.runs!.map((one, k) => (k === i ? to : one)) })} />{i < item.turns!.length && <Num label="Fold" unit="°" value={item.turns![i]} least={-180} most={180} onChange={(to) => onChange({ turns: item.turns!.map((one, k) => (k === i ? to : one)) })} />}</div>)}
      <button type="button" className="text-button" onClick={() => onChange({ runs: [...item.runs!, 40], turns: [...item.turns!, 90] })}>Add a fold</button>{item.runs!.length > 2 && <button type="button" className="text-button" onClick={() => onChange({ runs: item.runs!.slice(0, -1), turns: item.turns!.slice(0, -1) })}>Take one off</button>}<button type="button" className="text-button" onClick={() => onChange({ runs: [Math.max(8, item.p.t * 5), ...item.runs!, Math.max(8, item.p.t * 5)], turns: [180, ...item.turns!, 180] })}>Hem both edges</button></div>}
  </>;
}
