'use client';

import { useState } from 'react';
import type { Drawing, Edits } from '../lib/draw/models';
import { putAll } from '../lib/draw/more';
import { does, fitFor, plain, pullOf, rangeOf, reach, steelOf, usual, type Does, type Told } from '../lib/draw/program';
import { Field } from '../request/parts';
import Dialog from './Dialog';
import HardChart from './HardChart';

const times = (a: number, b: number) => { const [p, q] = [a, b].map((n) => Math.round(n * 2) / 2); return p === q ? `${p} times` : `${p} to ${q} times`; };
// Tell a piece what it has to do, and see the steel and the heat that make it do that.
export default function Program({ drawing, edits, title, ids, change, onClose }: { drawing: Drawing; edits: Edits; title: string; ids: string[]; change: (edits: Edits, did: string) => void; onClose: () => void }) {
  const before = ids.map((id) => edits.more?.told?.[id]).find(Boolean);
  const [what, setWhat] = useState<Does>(before?.does ?? 'wear');
  const [mine, setMine] = useState<Partial<Record<Does, Told>>>(before ? { [before.does]: before } : {});
  const found = ids.map((id) => ({ id, ...fitFor(drawing, id, what, edits.more, title) }));
  const able = found.filter((one) => one.steels.length);
  // One steel for all of them, so it has to suit the thickest.
  const list = able.length ? able.reduce((all, one) => all.filter((steel) => one.steels.includes(steel)), able[0].steels) : [];
  const own = mine[what];
  const steel = list.find((one) => one.id === own?.steel) ?? list[0];
  const main = what === 'wear' || what === 'strong' ? what : null;
  const told: Told | null = steel && main ? { ...usual(main, steel), ...(own?.heat ? { heat: own.heat } : {}) } : null;
  const team = !told && found.some((one) => one.why === 'team');
  const why = found.find((one) => one.why && one.why !== 'team')?.why;
  const [low, high] = told ? rangeOf(steel, told.heat!) : [0, 0];
  const use = (to: Told | undefined) => { change(putAll(edits, 'told', (told ? able : found.filter((one) => one.why === 'team')).map(({ id }) => [id, to])), to ? `Made to ${does[what].name.toLowerCase()}` : 'Back to plain steel'); onClose(); };
  const off = () => { change(putAll(edits, 'told', ids.map((id) => [id, undefined])), 'Back to plain steel'); onClose(); };
  return (
    <Dialog title="What must it do?" onClose={onClose}>
      <div className="draw-does" role="group" aria-label="What it must do">{(Object.keys(does) as Does[]).map((one) => <button key={one} type="button" aria-pressed={what === one} onClick={() => setWhat(one)}>{does[one].name}</button>)}</div>
      {told && main ? <>
        <p className="draw-does-said" aria-live="polite"><strong>{what === 'wear' ? `${low} to ${high} HB` : `${pullOf(low)} to ${pullOf(high)} MPa`}</strong><span>{what === 'wear' ? `About ${times(low / plain, high / plain)} as hard as mild steel` : `About ${times(pullOf(low) / 400, pullOf(high) / 400)} the pull mild steel takes`}</span></p>
        <HardChart steel={steel} at={told.heat} />
        <p className="hard-key"><span className="is-said">We predict</span><span className="is-got">Published tests</span></p>
        <div className="draw-dialog-form">
          <label className="draw-heat"><span>Tougher</span><input type="range" aria-label="From harder to tougher" aria-valuetext={`Tempered at ${told.heat}°C`} dir="rtl" min={reach[main][0]} max={reach[main][1]} step={5} value={told.heat} onChange={(event) => setMine({ ...mine, [what]: { ...told, heat: Number(event.target.value) } })} /><span>Harder</span></label>
          {list.length > 1 && <Field label="Steel"><select value={steel.id} onChange={(event) => setMine({ ...mine, [what]: { ...told, steel: event.target.value } })}>{list.map((one) => <option key={one.id} value={one.id}>{one.id}{one.name !== one.id ? `, sold as ${one.name}` : ''}</option>)}</select></Field>}
          <dl className="draw-facts"><dt>Harden</dt><dd>{steelOf(steel.id)!.from}°C, then into {steel.into}</dd><dt>Temper</dt><dd>{told.heat}°C for an hour</dd></dl>
        </div>
        {able.length < found.length && <p>{able.length} of {found.length} pieces. {why ?? 'The rest go to our team.'}</p>}
        <div className="draw-dialog-acts"><button type="button" className="primary-button" onClick={() => use(told)}>Make it so</button>{before && <button type="button" className="secondary-button" onClick={off}>Plain steel</button>}</div>
        <a className="draw-does-link" href="/materials/programmed" target="_blank" rel="noreferrer">See every prediction beside its test</a>
      </> : team ? <>
        <p>Our team works this one out with you, and sends it with the price.</p>
        <div className="draw-dialog-acts"><button type="button" className="primary-button" onClick={() => use({ does: what })}>Ask for it</button>{before && <button type="button" className="secondary-button" onClick={off}>Plain steel</button>}</div>
      </> : <p>{why ?? 'Choose a steel piece first.'}</p>}
    </Dialog>
  );
}
