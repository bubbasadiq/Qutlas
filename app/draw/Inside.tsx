import { coreFor, coreNames, finest, printable, type Core, type CoreKind } from '../lib/draw/core';
import type { FormItem } from '../lib/draw/models';
import type { Stuff } from '../lib/draw/stuff';
import { Field } from '../request/parts';
import Num from './Num';

// A lattice inside a solid piece, for 3D printing. material: what it is made of now.
export function Inside({ item, material, onChange }: { item: FormItem; material: Stuff; onChange: (change: Partial<FormItem>) => void }) {
  const { core } = item;
  const set = (change: Partial<Core>) => onChange({ core: { ...core!, ...change } });
  const pick = (kind: CoreKind | '') => {
    if (!kind) { onChange({ core: undefined }); return; }
    const m = printable.includes(material) ? material : 'printed';
    onChange({ core: coreFor([item.w, item.h, item.t], m, kind), ...(m === material ? {} : { m }) });
  };
  const least = finest(material);
  return <>
    <Field label="Lattice inside"><select value={core?.kind ?? ''} onChange={(event) => pick(event.target.value as CoreKind | '')}><option value="">None</option>{(Object.keys(coreNames) as CoreKind[]).map((kind) => <option key={kind} value={kind}>{coreNames[kind]}</option>)}</select></Field>
    {core && <>
      <Num label="Solid skin" value={core.wall} least={least.wall} most={50} onChange={(wall) => set({ wall })} />
      <Num label="Each cell" value={core.cell} least={least.cell} most={200} onChange={(cell) => set({ cell })} />
      <Num label="Strands" value={core.web} least={least.web} most={50} onChange={(web) => set({ web })} />
      <Field label="Holes to empty it"><select value={core.drain} onChange={(event) => set({ drain: Number(event.target.value) })}>{[...new Set([0, 3, 4, 6, 8, 10, core.drain])].sort((a, b) => a - b).map((d) => <option key={d} value={d}>{d ? `${d} mm` : 'None'}</option>)}</select></Field>
    </>}
  </>;
}
