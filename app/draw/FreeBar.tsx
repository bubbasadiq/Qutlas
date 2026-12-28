import { bodyOf } from '../lib/draw/body';
import { bestWay, freeShape, ribsOf, sectionLoop, withRib, type Rib } from '../lib/draw/free';
import { worldAt, type FormItem } from '../lib/draw/job';
import { stuff, type Stuff } from '../lib/draw/stuff';
import { minus, plus, scaled, size, type Vec } from '../lib/draw/vec';
import { Field } from '../request/parts';
import type { Mark } from './Model3D';
import Num from './Num';

// Working on a freeform piece: its sections, and how it is made.
export type RibChange = (ribs: Rib[], did: string, p?: FormItem['p']) => void;
const wayNames = ['Wide', 'Tall', 'Front to back'];
const wayOf = (way: Vec) => wayNames[[0, 1, 2].reduce((best, k) => (Math.abs(way[k]) > Math.abs(way[best]) ? k : best), 0)];
const framesOf = (item: FormItem) => freeShape(item.ribs!, { ...item.p, layer: 0 }).frames;
const isRound = (rib: Rib) => Math.abs(rib.w - rib.h) < 0.05;

// What is drawn over it: a dot in each section, and on the one in hand its outline and a dot to pull each way.
export function freeMarks(item: FormItem, rib: Rib | null): Mark {
  const { middle } = bodyOf(item);
  const place = (p: Vec) => worldAt(item, p[0] - middle[0], p[1] - middle[1], p[2] - middle[2]);
  const o = worldAt(item, 0, 0, 0);
  const ribs = ribsOf(item);
  const frames = framesOf(item);
  const ring = (i: number) => { const { at, U, V, w, h, k } = frames[i]; return sectionLoop(w, h, k).map(([x, y]) => place(plus(at, plus(scaled(U, x), scaled(V, y))))); };
  const now = rib ? ribs.findIndex((one) => one.id === rib.id) : -1;
  const grip = (key: 'w' | 'h') => { const { at, U, V } = frames[now]; const way = key === 'w' ? U : V; return { key: `#${key}`, label: isRound(ribs[now]) ? 'Pull it bigger or smaller' : `Pull it ${wayOf(way).toLowerCase()}`, at: place(plus(at, scaled(way, ribs[now][key] / 2))), way: minus(worldAt(item, ...way), o), from: place(at) }; };
  return {
    loops: now >= 0 ? [ring(now)] : ribs.map((_, i) => ring(i)),
    points: [...ribs.map((one, i) => ({ key: one.id, label: `Section ${i + 1}`, at: place(one.at), on: i === now })), ...(now >= 0 ? [grip('w'), ...(isRound(ribs[now]) ? [] : [grip('h')])] : [])],
  };
}
// A dot dragged by so much, in the drawing. Things round stay round, and sections fall into line with their neighbours.
export function draggedRib(item: FormItem, key: string, by: Vec, id: string | null): Rib[] {
  const ribs = item.ribs!;
  const o = worldAt(item, 0, 0, 0);
  if (key[0] === '#') {
    const i = ribs.findIndex((one) => one.id === id);
    const [frame, rib] = [framesOf(item)[i], ribs[i]];
    if (!rib) return ribs;
    const way = minus(worldAt(item, ...(key === '#w' ? frame.U : frame.V)), o);
    const to = Math.max(2, Math.min(3000, Math.round(rib[key[1] as 'w' | 'h'] + 2 * (by[0] * way[0] + by[1] * way[1] + by[2] * way[2]))));
    return ribs.map((one) => (one !== rib ? one : isRound(rib) ? { ...one, w: to, h: to } : { ...one, [key[1]]: to }));
  }
  const i = ribs.findIndex((one) => one.id === key);
  const local = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vec[]).map((way) => { const w = minus(worldAt(item, ...way), o); return by[0] * w[0] + by[1] * w[1] + by[2] * w[2]; });
  const near = [ribs[i - 1], ribs[i + 1]].filter(Boolean);
  const pull = Math.max(1.5, size([item.w, item.h, item.t]) * 0.012);
  const at = ribs[i].at.map((n, k) => { if (Math.abs(local[k]) < 0.01) return n; const to = n + local[k]; const line = near.find((one) => Math.abs(one.at[k] - to) < pull); return line ? line.at[k] : Math.round(to); }) as Vec;
  // Two sections in one place would leave nothing between them.
  return near.some((one) => size(minus(one.at, at)) < 2) ? ribs : ribs.map((one, j) => (j === i ? { ...one, at } : one));
}

export function FreeBar({ item, rib, sizes, onRib, onChange }: { item: FormItem; rib: Rib | null; sizes: boolean; onRib: (id: string | null) => void; onChange: RibChange }) {
  const ribs = item.ribs!;
  if (!rib) return <div className="draw-options draw-block"><p>Tap a dot to shape that part.</p></div>;
  const i = ribs.indexOf(rib);
  return (
    <div className="draw-options draw-block">
      <strong>Section {i + 1} of {ribs.length}</strong>
      <RibSizes item={item} rib={rib} few={!sizes} onChange={onChange} />
      <div className="draw-block-acts">
        {ribs.length < 24 && <button type="button" className="text-button" onClick={() => { const made = withRib(ribs, rib.id, Boolean(item.p.sharp)); onChange(made.ribs, 'Added a section'); onRib(made.id); }}>Add one next to it</button>}
        {ribs.length > 2 && <button type="button" className="text-button" onClick={() => { onChange(ribs.filter((one) => one !== rib), 'Took a section out'); onRib(null); }}>Remove</button>}
        <button type="button" className="secondary-button" onClick={() => onRib(null)}>Done</button>
      </div>
    </div>
  );
}

// few: only what is best done by eye, where the sizes are in the panel already.
export function RibSizes({ item, rib, few = false, panel = false, onChange }: { item: FormItem; rib: Rib; few?: boolean; panel?: boolean; onChange: RibChange }) {
  const ribs = item.ribs!;
  const i = ribs.indexOf(rib);
  const { U, V } = framesOf(item)[i];
  const set = (change: Partial<Rib>, did = 'Changed a section') => onChange(ribs.map((one) => (one === rib ? { ...one, ...change } : one)), did);
  const end = i === 0 || i === ribs.length - 1;
  const solid = !item.p.t;
  return (
    <div className="draw-rows">
      {!few && <><Num label={wayOf(U)} value={rib.w} least={2} most={3000} onChange={(w) => set({ w })} /><Num label={wayOf(V)} value={rib.h} least={2} most={3000} onChange={(h) => set({ h })} /></>}
      {!few && <><Num label="Turn" unit="°" value={rib.turn ?? 0} least={-360} most={360} onChange={(turn) => set({ turn: turn || undefined }, 'Turned a section')} />
        {end && solid && <Num label="Rounded end" value={rib.r ?? 0} least={0} most={Math.floor(Math.min(rib.w, rib.h) / 2)} onChange={(r) => set({ r: r || undefined }, 'Rounded the end')} />}</>}
      {!panel && <label className="ask-field draw-corners"><span className="draw-slide"><i aria-hidden="true">Round corners</i><input type="range" min={0} max={100} step={5} value={Math.round(rib.k * 100)} aria-label="Corners, round to square" aria-valuetext={`${Math.round(rib.k * 100)}% square`} onChange={(event) => set({ k: Number(event.target.value) / 100 }, 'Changed its corners')} /><i aria-hidden="true">Square</i></span></label>}
    </div>
  );
}

// The piece in the panel: whether it is hollow, how it is made, and the section in hand.
export function FreeSizes({ item, rib, material, onChange, onRib }: { item: FormItem; rib: Rib | null; material: Stuff; onChange: RibChange; onRib: (id: string) => void }) {
  const { p } = item;
  const ribs = item.ribs!;
  const set = (change: Record<string, number>, did: string) => onChange(ribs, did, { ...p, ...change });
  const metal = ['steel', 'stainless', 'aluminium', 'brass', 'copper'].includes(material);
  const sheet = stuff[material].sheet;
  const usual = sheet.reduce((best, t) => (Math.abs(t - (metal ? 6 : 18)) < Math.abs(best - (metal ? 6 : 18)) ? t : best), sheet[0] ?? 18);
  const ring = metal ? 8 : 20;
  const stack = p.layer ? bodyOf(item).stack : undefined;
  return <>
    <Field label="Made"><select value={p.layer ? 'layers' : 'one'} onChange={(event) => { const on = event.target.value === 'layers'; const t = p.t && on ? Math.max(p.t, ring) : p.t; set(on ? { t, layer: usual, way: bestWay(ribs, { ...p, t }, usual), rod: p.t ? 0 : metal ? 8 : 12 } : { layer: 0 }, on ? 'Cut it in layers' : 'Made it in one piece'); }}><option value="one">In one piece</option><option value="layers">In layers of sheet</option></select></Field>
    {p.layer > 0 && <>
      <Field label="Each layer"><select value={p.layer} onChange={(event) => set({ layer: Number(event.target.value) }, 'Changed the layers')}>{[...new Set([p.layer, ...sheet])].sort((a, b) => a - b).map((t) => <option key={t} value={t}>{t} mm</option>)}</select></Field>
      <Field label="Stacked"><select value={p.way} onChange={(event) => set({ way: Number(event.target.value) }, 'Stacked it another way')}><option value={1}>Up</option><option value={0}>Side to side</option><option value={2}>Front to back</option></select></Field>
      <Field label="Rods through it"><select value={p.rod} onChange={(event) => set({ rod: Number(event.target.value) }, 'Changed the rods')}>{[...new Set([p.rod, 0, 6, 8, 10, 12, 16])].sort((a, b) => a - b).map((d) => <option key={d} value={d}>{d ? `${d} mm` : 'None'}</option>)}</select></Field>
      {stack && <p className="draw-count">{stack.layers.length} pieces to cut{p.rod && !stack.rods.length ? '. No straight way through for a rod' : ''}</p>}
    </>}
    <Field label="Inside"><select value={p.t ? 'hollow' : 'solid'} onChange={(event) => set({ t: event.target.value === 'hollow' ? (p.layer ? ring : metal ? 2 : 4) : 0 }, event.target.value === 'hollow' ? 'Made it hollow' : 'Made it solid')}><option value="solid">Solid</option><option value="hollow">Hollow</option></select></Field>
    {p.t > 0 && <><Num label="Wall" value={p.t} least={0.5} most={200} onChange={(t) => set({ t }, 'Changed the wall')} /><Field label="First end"><select value={p.base ? 1 : 0} onChange={(event) => set({ base: Number(event.target.value) }, 'Changed the end')}><option value={1}>Closed</option><option value={0}>Open</option></select></Field></>}
    <Field label="Between sections"><select value={p.sharp ? 1 : 0} onChange={(event) => set({ sharp: Number(event.target.value) }, 'Changed how it flows')}><option value={0}>Smooth</option><option value={1}>Straight</option></select></Field>
    <ul className="draw-bits">{ribs.map((one, i) => <li key={one.id}><button type="button" aria-pressed={rib === one} onClick={() => onRib(one.id)}><span>Section {i + 1}</span><small>{isRound(one) ? Math.round(one.w * 10) / 10 : `${Math.round(one.w * 10) / 10} x ${Math.round(one.h * 10) / 10}`}</small></button>{rib === one && <RibSizes panel item={item} rib={one} onChange={onChange} />}</li>)}</ul>
  </>;
}
