'use client';

import { useState } from 'react';
import { stuff, type Stuff } from '../lib/draw/stuff';
import { Field } from '../request/parts';
import { why } from './ask';

export type NewSheet = { material: Stuff; t: number; size: string; supplier: string; mark: string; got: number; n: number };
// What came in: said once, and every sheet gets its own number.
export default function SheetForm({ materials, start, onAdd }: { materials: Stuff[]; start?: { material: Stuff; t?: number }; onAdd: (sheet: NewSheet) => Promise<string[]> }) {
  const [now, setNow] = useState({ material: start?.material ?? materials[0], t: start?.t ? String(start.t) : '', size: '', supplier: '', mark: '', got: '', n: '1' });
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState('');
  const [wrong, setWrong] = useState('');
  const set = (change: Partial<typeof now>) => setNow({ ...now, ...change });
  const add = async () => {
    setBusy(true); setWrong(''); setSaid('');
    try { const ids = await onAdd({ ...now, t: Number(now.t), got: Number(now.got), n: Number(now.n) }); setSaid(ids.length > 1 ? `Write ${ids[0]} to ${ids[ids.length - 1].slice(-3)} on them.` : `Write ${ids[0]} on it.`); set({ got: '', mark: '', n: '1' }); } catch (error) { setWrong(why(error)); }
    setBusy(false);
  };
  return (
    <form className="record-form" onSubmit={(event) => { event.preventDefault(); void add(); }}>
      <div className="ask-row">
        <Field label="Material"><select value={now.material} onChange={(event) => set({ material: event.target.value as Stuff })}>{materials.map((id) => <option key={id} value={id}>{stuff[id].name}</option>)}</select></Field>
        <Field label="Sold as" unit="mm"><input inputMode="decimal" required value={now.t} onChange={(event) => set({ t: event.target.value })} /></Field>
        <Field label="Measures" unit="mm"><input inputMode="decimal" required value={now.got} onChange={(event) => set({ got: event.target.value })} /></Field>
        <Field label="How many"><input inputMode="numeric" required value={now.n} onChange={(event) => set({ n: event.target.value })} /></Field>
        <Field label="Size" optional><input value={now.size} placeholder="2440 x 1220" onChange={(event) => set({ size: event.target.value })} /></Field>
        <Field label="Bought from" optional><input value={now.supplier} onChange={(event) => set({ supplier: event.target.value })} /></Field>
        <Field label="Mark on it" optional><input value={now.mark} onChange={(event) => set({ mark: event.target.value })} /></Field>
      </div>
      <button type="submit" className="secondary-button" disabled={busy}>{busy ? 'Saving' : 'Add it'}</button>
      {said && <p className="record-said" role="status">{said}</p>}
      {wrong && <p className="ask-error" role="alert">{wrong}</p>}
    </form>
  );
}
