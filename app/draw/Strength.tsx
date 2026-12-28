'use client';

import { useEffect, useState } from 'react';
import { fixings } from '../lib/draw/fixings';
import { calledIn, type Wall } from '../lib/draw/holding';
import type { Life } from '../lib/draw/shake';
import type { Held, Load, Result, Way } from '../lib/draw/load';
import type { Drawing } from '../lib/draw/models';
import { blocky } from '../lib/draw/lump';
import { platesIn } from '../lib/draw/plates';
import { shownIn } from '../lib/draw/sums';
import { Field } from '../request/parts';
import { askKernel } from './ask-kernel';
import Icon from './Icon';
import { weightOf as plainWeight } from './Materials';
import Num, { useUnit } from './Num';
import { useNarrow } from './panels';

const ways: Record<Way, string> = { down: 'Down', side: 'Sideways', front: 'From the front' };
const held: Record<Held, string> = { floor: 'Standing on the floor', bolted: 'Bolted to the floor', back: 'The wall behind', left: 'Its left side', right: 'Its right side', sides: 'Both sides', holes: 'Its holes' };
// What a joint is called: which two pieces, and what holds them.
const jointIn = (drawing: Drawing, key: string) => { const one = drawing.joints?.[key.replace(/\/back$/, '')]; if (!one) return 'A joint'; return `${calledIn(drawing, one.a)} to ${calledIn(drawing, one.b).toLowerCase()}, ${fixings[one.how].name.toLowerCase()}`; };
// What to join it with, in a line.
export const saysJoints = (drawing: Drawing, result: Result): string => {
  const own = result.held?.[0];
  const parts = [
    result.weld ? `Weld ${own ? 'the rest' : 'it'} with ${result.weld}mm fillets, all round.` : '',
    own && result.worst?.id !== `joint:${own.key}` ? `${jointIn(drawing, own.key)}, works ${Math.round(own.use * 100)}%.` : '',
    result.bolts ? (result.bolts.d ? `M${result.bolts.d} ${result.bolts.into === 'through' ? 'bolts' : 'anchors'} or bigger will hold it.` : result.bolts.into === 'block' ? 'Hollow block will not hold this. Bolt right through the wall, or use concrete.' : result.bolts.need <= result.bolts.n * 4 ? `It needs ${result.bolts.need} bolts, or bigger holes.` : 'The bolts would pull out. Spread them wider, or use a bigger plate.') : '',
  ];
  return parts.filter(Boolean).join(' ');
};
// Joints there is no sum for, like glue and cut timber joints. The workshop is told.
const leftOut = (drawing: Drawing, result: Result) => { const all = Object.entries(drawing.joints ?? {}).filter(([key]) => !result.held?.some((one) => one.key === key)); return all.length ? ` Not worked out: ${[...new Set(all.map(([, one]) => fixings[one.how].name.toLowerCase()))].join(', ')}.` : ''; };
const nameIn = (drawing: Drawing, id?: string) => (id === 'wall' ? 'What it is bolted into' : id?.startsWith('joint:') ? jointIn(drawing, id.slice(6)) : drawing.parts.some((part) => part.id === id) ? calledIn(drawing, id!) : undefined) ?? drawing.solids.find((solid) => solid.piece === id)?.label ?? 'A piece';
const lives: Record<Life, string> = { often: 'On and off all day', knock: 'Set down hard', machine: 'On a machine that shakes', car: 'In a car', truck: 'In a truck', engine: 'On an engine' };
const walls: Record<Wall, string> = { concrete: 'Concrete', brick: 'Solid brick', block: 'Hollow block', timber: 'Timber', through: 'Metal, bolted through' };
const places = { edge: 'Its far edge', bore: 'Its biggest hole' };
// Where each kind of thing is usually held, so the first answer is a fair one.
export const usualLoad = (model: string, drawing: Drawing, kg?: number): Load => {
  const { sheet, holes, thin } = platesIn(drawing);
  const bars = drawing.parts.some((part) => part.kind === 'tube' || part.kind === 'slant');
  const base: Load = { kg: kg || (model === 'tank' ? 1000 : sheet && !bars && !(thin !== null && holes > 2) ? (model !== 'bracket' && drawing.pieces.reduce((sum, piece) => sum + piece.kg, 0) < 3 ? 5 : 20) : 100), ids: [], way: model === 'railing' ? 'front' : 'down', held: ({ railing: 'bolted', gate: 'sides', guard: 'sides', frame: 'sides', tank: 'bolted', solar: 'bolted', bracket: 'back', channel: 'sides' } as Record<string, Held>)[model] ?? 'floor' };
  // A lump on its own sticks out from what it is fixed to, unless it has bolt holes to stand on.
  if (blocky(drawing) && drawing.parts.every((part) => part.item?.type === 'form' && part.item.form === 'free')) return { ...base, kg: kg || 100, held: 'floor' };
  if (blocky(drawing)) return { ...base, kg: kg || 100, ...(holes > 2 ? { held: 'bolted' as const, on: undefined } : { held: 'left' as const, on: 'edge' as const }) };
  if (model === 'bracket') return { ...base, on: 'edge' };
  // One flat plate: a flange is held by its bolts and pushed at its bore. Anything else sticks out from a wall.
  if (thin !== null) return holes > 2 ? { ...base, way: (['side', 'down', 'front'] as const)[thin], held: 'holes', on: 'bore' } : { ...base, held: 'left', on: 'edge' };
  return base;
};
const weightOf = (kg: number) => plainWeight(kg).replace(/\.0(?=\D|$)/, '');
export const loadWords = (load: Load, result: Result) => ({ held: held[load.held].toLowerCase(), way: ways[load.way].toLowerCase(), on: load.on ? places[load.on].toLowerCase() : load.ids.length ? 'the chosen pieces' : 'its top', used: load.life ? lives[load.life].toLowerCase() : 'stands still', wall: result.bolts && load.held !== 'holes' ? walls[result.bolts.into].toLowerCase() : '' });
const flatOut = (result: Result) => result.most >= 100000; // it lies on what holds it
const round = (n: number) => (n >= 1000 ? Math.floor(n / 50) * 50 : n >= 100 ? Math.floor(n / 10) * 10 : n >= 20 ? Math.floor(n / 5) * 5 : n >= 3 ? Math.floor(n) : Math.floor(n * 10) / 10);
export const saysLoad = (drawing: Drawing, load: Load, result: Result) => `${weightOf(load.kg)} ${ways[load.way].toLowerCase()}${load.life ? `, ${lives[load.life].toLowerCase()}` : ''}${load.on ? ` on ${places[load.on].toLowerCase()}` : ''}, held by ${held[load.held].toLowerCase()}${result.bolts && load.held !== 'holes' ? `, bolted into ${walls[result.bolts.into].toLowerCase()}` : ''}: ${result.why ?? (flatOut(result) ? 'it lies flat, so nothing bends.' : `${result.most < 0.1 ? 'cannot carry even itself like this' : `takes about ${weightOf(round(result.most))}`}. ${nameIn(drawing, result.worst?.id)} works hardest, ${Math.round((result.worst?.use ?? 0) * 100)}%. Moves ${Math.round(result.sag * 10) / 10}mm.${result.buckles ? ' Its sheet would buckle first.' : ''}${result.cracks && result.most < load.kg ? ' It would crack in time.' : ''}${result.rings ? ` Rings at ${Math.round(result.rings)} times a second.` : ''} ${saysJoints(drawing, result)}${leftOut(drawing, result)}`.trim())}`;

// A load on the design, and what it does. The 3D view is coloured by how hard each piece works.
export default function Strength({ drawing, load, picked, onLoad, onResult, fixing, onFix, onSheet, onClose }: { drawing: Drawing; load: Load; picked: string[]; onLoad: (load: Load) => void; onResult: (result: Result | null) => void; fixing: boolean; onFix: () => void; onSheet: (result: Result) => void; onClose: () => void }) {
  const unit = useUnit();
  const narrow = useNarrow();
  const [open, setOpen] = useState(false); // on a phone the load is one line until it is being changed
  const [found, setFound] = useState<{ drawing: Drawing; load: Load; result: Result } | null>(null);
  useEffect(() => {
    let gone = false;
    const wait = window.setTimeout(() => { void (blocky(drawing) ? askKernel('lump', { drawing, load }) : askKernel('load', { drawing, load })).then((result) => { if (gone || !result) return; setFound({ drawing, load, result }); onResult(result); }); }, 120);
    return () => { gone = true; window.clearTimeout(wait); };
  }, [drawing, load, onResult]);
  const result = found?.drawing === drawing && found.load === load ? found.result : null;
  const now = result ?? found?.result;
  const enough = now && !now.why && now.most >= load.kg * 0.999;
  const label = (id: string) => nameIn(drawing, id);
  const { sheet, holes } = platesIn(drawing);
  const into = load.held !== 'floor' && load.held !== 'holes' ? now?.bolts?.into : undefined;
  const on = load.ids.filter((id) => drawing.parts.some((part) => part.id === id));
  return (
    <section className="draw-strength" aria-label="Load">
      <header>{narrow ? <button type="button" className="draw-load-line" aria-expanded={open} onClick={() => setOpen(!open)}><strong>{weightOf(load.kg)}</strong> {ways[load.way].toLowerCase()}, {held[load.held].toLowerCase()}</button> : <strong>Load</strong>}<button type="button" className="ws-icon" aria-label="Take the load off" onClick={onClose}><Icon name="close" /></button></header>
      {(!narrow || open) && <div className="draw-rows">
        <Num label="Weight" unit="kg" value={load.kg} least={0.1} most={100000} onChange={(kg) => onLoad({ ...load, kg: kg < 10 ? Math.round(kg * 10) / 10 : Math.round(kg) })} />
        <Field label="Pushed"><select value={load.way} onChange={(event) => onLoad({ ...load, way: event.target.value as Way })}>{(Object.keys(ways) as Way[]).map((one) => <option key={one} value={one}>{ways[one]}</option>)}</select></Field>
        <Field label="Held by"><select value={load.held} onChange={(event) => onLoad({ ...load, held: event.target.value as Held })}>{(Object.keys(held) as Held[]).filter((one) => one !== 'holes' || holes > 0 || load.held === 'holes').map((one) => <option key={one} value={one}>{held[one]}</option>)}</select></Field>
        <Field label="Used"><select value={load.life ?? ''} onChange={(event) => onLoad({ ...load, life: (event.target.value || undefined) as Life | undefined })}><option value="">Stands still</option>{(Object.keys(lives) as Life[]).map((one) => <option key={one} value={one}>{lives[one]}</option>)}</select></Field>
        {into && <Field label="Bolted into"><select value={into} onChange={(event) => onLoad({ ...load, wall: event.target.value as Wall })}>{(Object.keys(walls) as Wall[]).map((one) => <option key={one} value={one}>{walls[one]}</option>)}</select></Field>}
        <Field label="Resting on"><select value={on.length ? 'chosen' : load.on ?? 'top'} onChange={(event) => { const to = event.target.value; if (to === 'top' || to === 'edge' || to === 'bore') onLoad({ ...load, ids: [], on: to === 'top' ? undefined : to }); else if (to === 'picked') onLoad({ ...load, ids: picked, on: undefined }); }}><option value="top">Its top</option>{(sheet || load.on === 'edge') && <option value="edge">{places.edge}</option>}{(holes > 0 || load.on === 'bore') && <option value="bore">{places.bore}</option>}{on.length > 0 && <option value="chosen">{on.length === 1 ? label(on[0]) : `${on.length} pieces`}</option>}{picked.length > 0 && picked.join() !== on.join() ? <option value="picked">What I have chosen</option> : null}</select></Field>
      </div>}
      {now && <div className={result ? 'draw-verdict' : 'draw-verdict is-old'} role="status">
        {now.why ? <p>{now.why}</p> : flatOut(now) ? <p>It lies flat, so nothing bends.</p> : <>
          <p className={enough ? undefined : 'is-over'}><strong>{enough ? `Takes about ${weightOf(round(now.most))}` : now.most < 0.1 ? 'Cannot carry even itself like this' : `Only takes about ${weightOf(round(now.most))}`}</strong>{now.worst && <>{label(now.worst.id)} works hardest, {Math.round(now.worst.use * 100)}%. Moves {now.sag < 0.05 ? 'under ' : ''}{shownIn(Math.max(0.1, Math.round(now.sag * 10) / 10), unit)} {unit}{!now.sagOk && !(now.worst.use > 1) ? ', which is too far' : ''}.{now.buckles && ' Its sheet would buckle first.'}{now.cracks && !enough && ' It would crack in time.'}</>}{now.tips && ' It tips over.'}</p>
          {now.notch && (now.worst?.use ?? 0) > 0.5 && <p>A sharp inside corner works hardest. Rounding it helps.</p>}
          {saysJoints(drawing, now) && <p>{saysJoints(drawing, now)}</p>}
          <span className="draw-scale" aria-hidden="true"><i>0</i><i>All it should take</i></span>
          {!enough && <button type="button" className="primary-button" disabled={fixing} onClick={onFix}>{fixing ? 'Working it out' : 'Make it strong enough'}</button>}
          {result && <button type="button" className="text-button" onClick={() => onSheet(result)}>Sheet for an engineer</button>}
        </>}
      </div>}
    </section>
  );
}
