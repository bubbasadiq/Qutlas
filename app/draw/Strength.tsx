'use client';

import { useEffect, useState } from 'react';
import type { Held, Load, Result, Way } from '../lib/draw/load';
import type { Drawing } from '../lib/draw/models';
import { shownIn } from '../lib/draw/sums';
import { Field } from '../request/parts';
import { askKernel } from './ask-kernel';
import Icon from './Icon';
import { weightOf } from './Materials';
import Num, { useUnit } from './Num';
import { useNarrow } from './panels';

const ways: Record<Way, string> = { down: 'Down', side: 'Sideways', front: 'From the front' };
const held: Record<Held, string> = { floor: 'Standing on the floor', bolted: 'Bolted to the floor', back: 'The wall behind', left: 'Its left side', right: 'Its right side', sides: 'Both sides' };
// Where each kind of thing is usually held, so the first answer is a fair one.
export const usualLoad = (model: string, kg?: number): Load => ({ kg: kg || (model === 'tank' ? 1000 : 100), ids: [], way: model === 'railing' ? 'front' : 'down', held: ({ railing: 'bolted', gate: 'left', guard: 'sides', frame: 'sides', tank: 'bolted', solar: 'bolted' } as Record<string, Held>)[model] ?? 'floor' });
const round = (n: number) => (n >= 1000 ? Math.floor(n / 50) * 50 : n >= 100 ? Math.floor(n / 10) * 10 : n >= 20 ? Math.floor(n / 5) * 5 : Math.floor(n));
export const saysLoad = (drawing: Drawing, load: Load, result: Result) => `${weightOf(load.kg)} ${ways[load.way].toLowerCase()}, held by ${held[load.held].toLowerCase()}: ${result.why ?? `takes about ${weightOf(round(result.most))}. ${drawing.parts.find((part) => part.id === result.worst?.id)?.label ?? 'A bar'} works hardest, ${Math.round((result.worst?.use ?? 0) * 100)}%. Moves ${Math.round(result.sag * 10) / 10}mm.`}`;

// A load on the design, and what it does. The 3D view is coloured by how hard each piece works.
export default function Strength({ drawing, load, picked, onLoad, onResult, onFix, onClose }: { drawing: Drawing; load: Load; picked: string[]; onLoad: (load: Load) => void; onResult: (result: Result | null) => void; onFix: () => void; onClose: () => void }) {
  const unit = useUnit();
  const narrow = useNarrow();
  const [open, setOpen] = useState(false); // on a phone the load is one line until it is being changed
  const [found, setFound] = useState<{ drawing: Drawing; load: Load; result: Result } | null>(null);
  useEffect(() => {
    let gone = false;
    const wait = window.setTimeout(() => { void askKernel('load', { drawing, load }).then((result) => { if (gone || !result) return; setFound({ drawing, load, result }); onResult(result); }); }, 120);
    return () => { gone = true; window.clearTimeout(wait); };
  }, [drawing, load, onResult]);
  const result = found?.drawing === drawing && found.load === load ? found.result : null;
  const now = result ?? found?.result;
  const enough = now && !now.why && now.most >= load.kg * 0.999;
  const label = (id: string) => drawing.parts.find((part) => part.id === id)?.label ?? '';
  const on = load.ids.filter((id) => drawing.parts.some((part) => part.id === id));
  return (
    <section className="draw-strength" aria-label="Load">
      <header>{narrow ? <button type="button" className="draw-load-line" aria-expanded={open} onClick={() => setOpen(!open)}><strong>{weightOf(load.kg)}</strong> {ways[load.way].toLowerCase()}, {held[load.held].toLowerCase()}</button> : <strong>Load</strong>}<button type="button" className="ws-icon" aria-label="Take the load off" onClick={onClose}><Icon name="close" /></button></header>
      {(!narrow || open) && <div className="draw-rows">
        <Num label="Weight" unit="kg" value={load.kg} least={1} most={100000} onChange={(kg) => onLoad({ ...load, kg: Math.round(kg) })} />
        <Field label="Pushed"><select value={load.way} onChange={(event) => onLoad({ ...load, way: event.target.value as Way })}>{(Object.keys(ways) as Way[]).map((one) => <option key={one} value={one}>{ways[one]}</option>)}</select></Field>
        <Field label="Held by"><select value={load.held} onChange={(event) => onLoad({ ...load, held: event.target.value as Held })}>{(Object.keys(held) as Held[]).map((one) => <option key={one} value={one}>{held[one]}</option>)}</select></Field>
        <Field label="Resting on"><select value={on.length ? 'chosen' : 'top'} onChange={(event) => { if (event.target.value === 'top') onLoad({ ...load, ids: [] }); else if (event.target.value === 'picked') onLoad({ ...load, ids: picked }); }}><option value="top">Its top</option>{on.length > 0 && <option value="chosen">{on.length === 1 ? label(on[0]) : `${on.length} pieces`}</option>}{picked.length > 0 && picked.join() !== on.join() ? <option value="picked">What I have chosen</option> : null}</select></Field>
      </div>}
      {now && <div className={result ? 'draw-verdict' : 'draw-verdict is-old'} role="status">
        {now.why ? <p>{now.why}</p> : <>
          <p className={enough ? undefined : 'is-over'}><strong>{enough ? `Takes about ${weightOf(round(now.most))}` : `Only takes about ${weightOf(round(now.most))}`}</strong>{now.worst && <>{label(now.worst.id)} works hardest, {Math.round(now.worst.use * 100)}%. Moves {shownIn(Math.round(now.sag * 10) / 10, unit)} {unit}.</>}{now.tips && ' It tips over.'}</p>
          <span className="draw-scale" aria-hidden="true"><i>0</i><i>All it should take</i></span>
          {!enough && <button type="button" className="primary-button" onClick={onFix}>Make it strong enough</button>}
        </>}
      </div>}
    </section>
  );
}
