import { atCorners, fitsCorners, bitsOf, edgeWords, nameOfBit, newBit, sideNames, sideSize, type Bit, type Fit6, type Side6 } from '../lib/draw/block';
import type { FormItem } from '../lib/draw/models';
import { Field } from '../request/parts';
import Icon, { type IconName } from './Icon';
import Num from './Num';

// Working on a solid block: what can go on the side that was touched, and the sizes of what is already there.
export type Spot6 = { on: Side6; at: [number, number] };
type Change = (change: Partial<FormItem>, did: string) => void;
const cap = (words: string) => words[0].toUpperCase() + words.slice(1);

// sizes: here too, where the panel with them is not on screen.
export function BlockBar({ item, spot, bit, sizes, onBit, onChange }: { sizes: boolean; item: FormItem; spot: Spot6 | null; bit: Bit | null; onBit: (id: string | null) => void; onChange: Change }) {
  if (bit) return (
    <div className="draw-options draw-block">
      <strong>{nameOfBit(bit)}</strong>
      {sizes && <BitSizes item={item} bit={bit} onChange={onChange} />}
      <div className="draw-block-acts">
        {fitsCorners(item, bit) && <button type="button" className="text-button" onClick={() => onChange({ cuts: atCorners(item, bit.id) }, 'Put one at each corner')}>All four corners</button>}
        <button type="button" className="text-button" onClick={() => { onChange({ cuts: bitsOf(item).filter((one) => one.id !== bit.id) }, `Took the ${nameOfBit(bit).toLowerCase()} away`); onBit(null); }}>Remove</button>
        <button type="button" className="secondary-button" onClick={() => onBit(null)}>Done</button>
      </div>
    </div>
  );
  if (!spot) return <div className="draw-options draw-block"><p>Tap the side you want to work on.</p></div>;
  const add = (kind: 'hole' | 'pocket' | 'slot' | 'boss') => { const one = newBit(item, spot.on, kind, spot.at); onChange({ cuts: [...bitsOf(item), one] }, `Added a ${nameOfBit(one).toLowerCase()}`); onBit(one.id); };
  return (
    <div className="draw-options draw-block">
      <strong>{sideNames[spot.on]}</strong>
      <div className="draw-block-add">{([['hole', 'hole', 'Hole'], ['slot', 'slot', 'Slot'], ['pocket', 'pocket', 'Pocket'], ['boss', 'raised', 'Raise']] as ['hole' | 'slot' | 'pocket' | 'boss', IconName, string][]).map(([kind, icon, words]) => <button key={kind} type="button" onClick={() => add(kind)}><Icon name={icon} /><span>{words}</span></button>)}</div>
    </div>
  );
}

// where: with how far it is from two edges, for the panel.
export function BitSizes({ item, bit, where = false, onChange }: { item: FormItem; bit: Bit; where?: boolean; onChange: Change }) {
  const { w, h, deep } = sideSize(item.p, bit.on);
  const set = (change: Partial<Bit>) => onChange({ cuts: bitsOf(item).map((one) => (one.id === bit.id ? { ...one, ...change } : one)) }, `Changed the ${nameOfBit(bit).toLowerCase()}`);
  const [across, up] = edgeWords[bit.on];
  const most = Math.max(w, h) * 2;
  return (
    <div className="draw-rows">
      {bit.kind !== 'hole' && bit.shape !== 'slot' && <Field label="Shape"><select value={bit.shape} onChange={(event) => set({ shape: event.target.value as Bit['shape'], ...(event.target.value === 'round' ? { h: bit.w } : {}) })}><option value="square">Square</option><option value="round">Round</option></select></Field>}
      {bit.shape === 'round' ? <Num label="Across" value={bit.w} least={1} most={most} onChange={(n) => set({ w: n, h: n })} /> : <><Num label="Wide" value={bit.w} least={1} most={most} onChange={(n) => set({ w: n })} /><Num label={bit.on === 'top' || bit.on === 'bottom' ? 'Front to back' : 'Tall'} value={bit.h} least={1} most={most} onChange={(n) => set({ h: n })} /></>}
      {bit.kind !== 'boss' && <Field label="Goes"><select value={bit.d ? 'part' : 'through'} onChange={(event) => set({ d: event.target.value === 'part' ? Math.max(1, Math.round(deep / 2)) : 0 })}><option value="through">Right through</option><option value="part">Part way</option></select></Field>}
      {(bit.kind === 'boss' || bit.d > 0) && <Num label={bit.kind === 'boss' ? 'High' : 'Deep'} value={bit.d} least={0.5} most={bit.kind === 'boss' ? 2000 : deep} onChange={(n) => set({ d: n })} />}
      {bit.kind === 'hole' && <Field label="Kind"><select value={bit.fit ?? ''} onChange={(event) => set({ fit: (event.target.value || undefined) as Fit6 | undefined })}><option value="">Plain</option><option value="tapped">Tapped</option><option value="countersunk">Countersunk</option><option value="bored">For a cap screw</option></select></Field>}
      {bit.shape === 'square' && <Num label={bit.kind === 'boss' ? 'Rounded corners' : 'Inside corners'} value={bit.r ?? 0} least={0} most={Math.min(bit.w, bit.h) / 2} onChange={(n) => set({ r: n })} />}
      {where && <><Num label={`From ${across.replace(' as seen from the front', '').replace('the ', '')}`} value={w / 2 + bit.x} least={-w} most={w * 2} onChange={(n) => set({ x: n - w / 2 })} /><Num label={`From ${up.replace('the ', '')}`} value={h / 2 + bit.y} least={-h} most={h * 2} onChange={(n) => set({ y: n - h / 2 })} /></>}
      {where && bit.shape !== 'round' && <Num label="Turn" unit="°" value={bit.turn ?? 0} least={-180} most={180} onChange={(n) => set({ turn: n || undefined })} />}
    </div>
  );
}

// The block in the panel: its own sizes, and a list of everything on it.
export function BlockSizes({ item, bit, onBit, onChange, resize }: { item: FormItem; bit: Bit | null; onBit: (id: string | null) => void; onChange: Change; resize: (to: Record<string, number>) => void }) {
  const { p } = item;
  const bits = bitsOf(item);
  return <>
    {p.round ? <><Num label="Across" value={p.w} least={2} most={2000} onChange={(n) => resize({ w: n })} /><Num label="Length" value={p.h} least={1} most={3000} onChange={(n) => resize({ h: n })} /></>
      : <><Num label="Width" value={p.w} least={1} most={3000} onChange={(n) => resize({ w: n })} /><Num label="Height" value={p.h} least={1} most={3000} onChange={(n) => resize({ h: n })} /><Num label="Front to back" value={p.deep} least={1} most={3000} onChange={(n) => resize({ deep: n })} /></>}
    <Num label="Rounded edges" value={p.r} least={0} most={Math.floor(Math.min(p.w, p.h, p.round ? p.w : p.deep) / 2.2)} onChange={(n) => onChange({ p: { ...p, r: n } }, 'Rounded the edges')} />
    {bits.length > 0 && <ul className="draw-bits">{bits.map((one) => <li key={one.id}><button type="button" aria-pressed={bit?.id === one.id} onClick={() => onBit(bit?.id === one.id ? null : one.id)}><span>{nameOfBit(one)}, {one.shape === 'round' ? Math.round(one.w * 10) / 10 : `${Math.round(one.w * 10) / 10} x ${Math.round(one.h * 10) / 10}`}</span><small>{cap(sideNames[one.on])}</small></button>{bit?.id === one.id && <BitSizes item={item} bit={one} where onChange={onChange} />}</li>)}</ul>}
  </>;
}
