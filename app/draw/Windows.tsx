'use client';

import { useEffect, useState } from 'react';
import { partRects } from '../lib/draw/edit';
import type { Drawing, Edits } from '../lib/draw/models';
import { newKeyIn, put, type Swing } from '../lib/draw/more';
import { fieldNames, splitKey, valueOf, type Field as RuleField } from '../lib/draw/rules';
import { shownIn } from '../lib/draw/sums';
import { Field } from '../request/parts';
import type { About } from '../lib/draw/kernel';
import { askKernel } from './ask-kernel';
import Dialog from './Dialog';
import { sayRule } from './Inspect';
import { useUnit } from './Num';

type Work = { drawing: Drawing; edits: Edits; change: (edits: Edits, did?: string) => void; onClose: () => void };
const labelIn = (drawing: Drawing, id: string) => drawing.parts.find((part) => part.id === id)?.label ?? 'Something gone';

export function History({ steps, now, onGo, onClose }: { steps: string[]; now: number; onGo: (step: number) => void; onClose: () => void }) {
  return <Dialog title="Steps so far" onClose={onClose}><ol className="draw-history">{steps.map((words, i) => <li key={i}><button type="button" aria-current={i === now || undefined} onClick={() => onGo(i)}>{words}</button></li>).reverse()}</ol></Dialog>;
}

export function Names({ edits, sizes, change, onClose }: Omit<Work, 'drawing'> & { sizes: Record<string, number> }) {
  const unit = useUnit();
  const vars = edits.more?.vars ?? {};
  const [name, setName] = useState('');
  const [sum, setSum] = useState('');
  const good = /^[a-z_][a-z0-9_]{0,20}$/i.test(name) && !(name in vars) && valueOf({ ...vars, [name]: sum }, name, sizes) !== null;
  return (
    <Dialog title="Named sizes" onClose={onClose}>
      <table className="draw-table"><tbody>{Object.entries(vars).map(([key, words]) => { const value = valueOf(vars, key, sizes); return <tr key={key}><th scope="row">{key}</th><td><input aria-label={key} defaultValue={words} onBlur={(event) => { const next = event.target.value.trim(); if (next && next !== words) change(put(edits, 'vars', key, next), 'Changed a named size'); }} /></td><td>{value === null ? 'Does not add up' : `${shownIn(value, unit)} ${unit}`}</td><td><button type="button" className="text-button" onClick={() => change(put(edits, 'vars', key, undefined), 'Took a named size out')}>Remove</button></td></tr>; })}</tbody></table>
      <form className="draw-inline" onSubmit={(event) => { event.preventDefault(); if (!good) return; change(put(edits, 'vars', name, sum.trim()), 'Named a size'); setName(''); setSum(''); }}><Field label="Name"><input value={name} placeholder="gap" onChange={(event) => setName(event.target.value.replace(/[^\w]/g, ''))} /></Field><Field label="Size"><input value={sum} placeholder="100 or width/2" onChange={(event) => setSum(event.target.value.slice(0, 200))} /></Field><button type="submit" className="primary-button" disabled={!good}>Add</button></form>
      <p>In any size of a piece you added, type = and the name: =gap*2</p>
    </Dialog>
  );
}

export function Rules({ drawing, edits, change, broken, onClose }: Work & { broken: string[] }) {
  const rules = Object.entries(edits.more?.rules ?? {});
  return <Dialog title="Rules" onClose={onClose}>{rules.length ? <ul className="draw-rules">{rules.map(([key, words]) => { const [id, field] = splitKey(key); return <li key={key}><span><strong>{labelIn(drawing, id)}</strong> {fieldNames[field as RuleField]?.toLowerCase()} = {sayRule(words, drawing, edits)}{broken.includes(key) ? <em> Does not add up</em> : null}</span><button type="button" className="text-button" onClick={() => change(put(edits, 'rules', key, undefined), 'Took a rule off')}>Let go</button></li>; })}</ul> : <p>No rules yet. Choose two pieces, then press R R.</p>}</Dialog>;
}

const blocks: [string, string][] = [['client', 'For'], ['number', 'Drawing number'], ['revision', 'Revision'], ['by', 'Drawn by']];
export function Block({ edits, change, onClose }: Omit<Work, 'drawing'>) {
  const [now, setNow] = useState<Record<string, string>>(edits.more?.sheet ?? {});
  return <Dialog title="Title block" onClose={onClose}><form className="draw-dialog-form" onSubmit={(event) => { event.preventDefault(); change(blocks.reduce((next, [key]) => put(next, 'sheet', key, now[key]?.trim().slice(0, 120) || undefined), edits), 'Filled the title block'); onClose(); }}>{blocks.map(([key, label]) => <Field key={key} label={label}><input value={now[key] ?? ''} maxLength={120} onChange={(event) => setNow({ ...now, [key]: event.target.value })} /></Field>)}<button type="submit" className="primary-button">Put it on the drawing</button></form></Dialog>;
}

export function Steps({ drawing, edits, change, onClose }: Work) {
  const list = Object.entries(edits.more?.steps ?? {}).sort(([, a], [, b]) => a.at - b.at);
  const swap = (i: number, j: number) => { const [[a, one], [b, two]] = [list[i], list[j]]; change(put(put(edits, 'steps', a, { ...one, at: two.at }), 'steps', b, { ...two, at: one.at }), 'Moved a step'); };
  return <Dialog title="Putting it together" onClose={onClose}><ol className="draw-steps-list">{list.map(([key, one], i) => <li key={key}><input aria-label={`Step ${i + 1}`} defaultValue={one.words ?? ''} placeholder={`Fit ${[...new Set(one.ids.map((id) => labelIn(drawing, id).toLowerCase()))].join(', ')}`} maxLength={200} onBlur={(event) => { const words = event.target.value.trim(); if (words !== (one.words ?? '')) change(put(edits, 'steps', key, { ...one, words: words || undefined }), 'Changed a step'); }} /><span>{i > 0 && <button type="button" className="text-button" onClick={() => swap(i, i - 1)}>Up</button>}{i < list.length - 1 && <button type="button" className="text-button" onClick={() => swap(i, i + 1)}>Down</button>}<button type="button" className="text-button" onClick={() => change(put(edits, 'steps', key, undefined), 'Took a step out')}>Remove</button></span></li>)}</ol><p>These go on the PDF, each with its own picture.</p></Dialog>;
}

const hangs = { left: 'Left side', right: 'Right side', top: 'Top', bottom: 'Bottom' };
// Pieces that open: where the hinge is, how far it goes, and what it hits.
export function Swings({ drawing, edits, change, ids, angles, setAngles }: Omit<Work, 'onClose'> & { ids: string[]; angles: Record<string, number>; setAngles: (angles: Record<string, number>) => void }) {
  const [said, setSaid] = useState<Record<string, string>>({});
  const list = Object.entries(edits.more?.swings ?? {});
  const add = (side: keyof typeof hangs) => {
    const rects = ids.flatMap((id) => partRects(drawing, 'front').get(id) ?? []);
    if (!rects.length) return;
    const [x0, x1, y0, y1, near, far] = [Math.min(...rects.map((r) => r.x)), Math.max(...rects.map((r) => r.x + r.w)), Math.min(...rects.map((r) => r.y)), Math.max(...rects.map((r) => r.y + r.h)), Math.min(...rects.map((r) => r.near)), Math.max(...rects.map((r) => r.far))];
    const upright = side === 'left' || side === 'right';
    const one: Swing = { ids, at: [side === 'right' ? x1 : x0, side === 'top' ? y1 : y0, (near + far) / 2].map((n) => Math.round(n * 10) / 10) as Swing['at'], axis: upright ? 1 : 0, to: side === 'left' || side === 'bottom' ? 90 : -90 };
    const key = newKeyIn(edits.more?.swings, 'h');
    change(put(edits, 'swings', key, one), 'Made it swing');
    setAngles({ ...angles, [key]: 45 });
  };
  const test = async (key: string, one: Swing) => { setSaid({ ...said, [key]: 'Checking' }); const found = await askKernel('swing', { drawing, ids: one.ids, at: one.at, axis: one.axis, to: one.to }); setSaid((now) => ({ ...now, [key]: !found ? 'Could not check that here.' : found.hits ? `Stops at ${Math.round(found.free)}°, against ${found.hits.toLowerCase()}.` : `Clear all the way to ${Math.round(found.free)}°.` })); };
  return (
    <div className="draw-swings">
      {list.map(([key, one]) => <div key={key}><strong>{[...new Set(one.ids.map((id) => labelIn(drawing, id)))].slice(0, 3).join(', ')}</strong><input type="range" min="0" max={Math.abs(one.to)} value={Math.abs(angles[key] ?? 0)} aria-label="How far open" onChange={(event) => setAngles({ ...angles, [key]: Number(event.target.value) * Math.sign(one.to) })} /><span><button type="button" className="text-button" onClick={() => void test(key, one)}>Does it hit anything?</button><button type="button" className="text-button" onClick={() => { change(put(edits, 'swings', key, { ...one, to: -one.to }), 'Turned the swing over'); setAngles({ ...angles, [key]: -(angles[key] ?? 0) }); }}>Other way</button><button type="button" className="text-button" onClick={() => change(put(edits, 'swings', key, undefined), 'Took the swing off')}>Remove</button></span>{said[key] && <p role="status">{said[key]}</p>}</div>)}
      {ids.length > 0 && !list.some(([, one]) => ids.every((id) => one.ids.includes(id))) && <div className="draw-switch" role="group" aria-label="Hinged on">{(Object.keys(hangs) as (keyof typeof hangs)[]).map((side) => <button key={side} type="button" onClick={() => add(side)}>{hangs[side]}</button>)}</div>}
    </div>
  );
}

// What it weighs, how much there is to paint, and where it balances.
export function Weighing({ drawing, ids, units, onClose }: { drawing: Drawing; ids: string[]; units: number; onClose: () => void }) {
  const unit = useUnit();
  const [found, setFound] = useState<About | null | undefined>(undefined);
  useEffect(() => { let gone = false; void askKernel('about', { drawing, ids }).then((about) => { if (!gone) setFound(about); }); return () => { gone = true; }; }, [drawing, ids]);
  const kg = drawing.pieces.reduce((sum, piece) => { const mine = drawing.solids.filter((solid) => solid.piece === piece.key); const all = new Set(mine.map((solid) => solid.part)); const some = [...all].filter((part) => !ids.length || ids.includes(part ?? '')); return sum + (all.size ? (piece.kg * piece.quantity * some.length) / all.size : ids.length ? 0 : piece.kg * piece.quantity); }, 0) / units;
  const rows: [string, string][] = found ? [['Weight', `${kg >= 100 ? Math.round(kg) : Math.round(kg * 10) / 10} kg`], ['Surface to paint', `${Math.round(found.m2 * 100) / 100} m²`], ['Solid volume', `${Math.round(found.cm3).toLocaleString('en-GB')} cm³`], ['Balances at, from the left', `${shownIn(Math.round(found.at[0]), unit)} ${unit}`], ['From the floor', `${shownIn(Math.round(found.at[1]), unit)} ${unit}`], ['From the front', `${shownIn(Math.round(found.at[2]), unit)} ${unit}`]] : [];
  return <Dialog title={ids.length ? (ids.length === 1 ? labelIn(drawing, ids[0]) : `${ids.length} pieces`) : 'All of it'} onClose={onClose}>{found ? <table className="draw-table"><tbody>{rows.map(([name, value]) => <tr key={name}><th scope="row">{name}</th><td>{value}</td></tr>)}</tbody></table> : <p role="status">{found === undefined ? 'Working it out.' : 'This device cannot work that out.'}</p>}</Dialog>;
}
