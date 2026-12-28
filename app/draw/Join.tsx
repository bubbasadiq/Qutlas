'use client';

import { useMemo, useState } from 'react';
import { shift } from '../lib/draw/edit';
import { fixings, processes, runs, waysToJoin, whyNot, type FixingId, type Kind, type Run } from '../lib/draw/fixings';
import { calledIn, fitted, strainOf } from '../lib/draw/holding';
import type { Result } from '../lib/draw/load';
import { manyFor, pairsIn, planJoints, sizeFor } from '../lib/draw/joinery';
import type { Drawing, Edits } from '../lib/draw/models';
import { newKeyIn, put, type Fix } from '../lib/draw/more';
import { formatNaira, joiningCharge } from '../lib/steel';
import { Field } from '../request/parts';
import Dialog from './Dialog';
import JointPicture from './JointPicture';
import Num from './Num';

type Work = { drawing: Drawing; edits: Edits; change: (edits: Edits, did?: string) => void; onClose: () => void };
const labelIn = calledIn;
const joinedIn = (drawing: Drawing, key: string) => drawing.joined?.find((one) => one.key === key);
const near = (n: number) => `${Math.round(n * 10) / 10}mm`;

// Joining what is chosen: what holds it, how big and how many. Only what suits the two materials is offered.
export default function Join({ drawing, edits, ids, start, pulls, change, onClose }: Work & { ids: string[]; start?: string; pulls?: Result['pulls'] }) {
  const joints = edits.more?.joints;
  const from = start ? joints?.[start] : undefined;
  const pairs = useMemo(() => pairsIn(drawing, from ? [from.a, from.b] : ids), [drawing, ids, from]);
  const meets = pairs.flatMap((pair) => pair.meets);
  const apart = pairs.length === 1 && meets[0].how === 'apart';
  // What suits the first two may not suit the rest, so everything that suits any two of them is offered.
  const ways = useMemo(() => {
    const all = new Map<Kind, Map<FixingId, string>>();
    for (const pair of pairs) for (const { kind, ways: list } of waysToJoin(pair.meets[0].a.m, pair.meets[0].b.m, apart ? [] : pair.meets)) { const now = all.get(kind) ?? new Map<FixingId, string>(); for (const { id, why } of list) if (!now.has(id) || !why) now.set(id, why); all.set(kind, now); }
    return [...all].map(([kind, list]) => ({ kind, list: [...list].sort((a, b) => Number(Boolean(a[1])) - Number(Boolean(b[1]))) }));
  }, [pairs, apart]);
  const [how, setHow] = useState<FixingId | null>(from?.how ?? null);
  const [tab, setTab] = useState<Kind | null>(from ? fixings[from.how].kind : null);
  const kind = ways.some((one) => one.kind === tab) ? tab : ways[0]?.kind;
  const [set, setSet] = useState<Partial<Fix>>(from ?? {});
  const shown = ways.find((one) => one.kind === kind);
  const why = how ? shown?.list.find(([id]) => id === how)?.[1] ?? '' : '';
  const fixing = how ? fixings[how] : null;
  const fit = how && !why && !apart ? pairs.map((pair) => ({ ...pair, meets: pair.meets.filter((meet) => !whyNot(how, meet)) })).filter((pair) => pair.meets.length) : [];
  const first = fit[0]?.meets[0];
  const here = Object.entries(joints ?? {}).filter(([, one]) => pairs.some((pair) => [one.a, one.b].every((id) => id === pair.a || id === pair.b)));
  const pick = (id: FixingId) => { setHow(id); setSet(id === from?.how ? from : { run: set.run, by: set.by }); };
  const move = () => { const { shift: by } = meets[0]; change(shift(edits, [pairs[0].b], 'front', ...(by.map((n) => Math.round(n * 100) / 100) as [number, number, number])), apart ? 'Brought them together' : 'Let one into the other'); };
  // The drawing with these joints in it, and what they add to the price.
  const made = (): Edits | null => {
    if (!how || !fixing || !first) return null;
    return fit.reduce((next, pair) => {
      const { m: one } = pair.meets[0].a;
      const { m: two } = pair.meets[0].b;
      const can = processes(one, two);
      const by = fixing.kind === 'Weld' && !['spot', 'seam', 'stud'].includes(how) ? (set.by && can.includes(set.by) ? set.by : can[0]) : undefined;
      const fix: Fix = { a: pair.a, b: pair.b, how, ...(fixing.sizes ? { size: set.size ?? sizeFor(how, pair.meets[0]) } : {}), ...(fixing.many && set.n ? { n: set.n } : {}), ...(fixing.many && set.edge ? { edge: set.edge } : {}), ...(fixing.run ? { run: set.run && fixing.run.includes(set.run) ? set.run : fixing.run[0] } : {}), ...(by ? { by } : {}), ...(set.flip ? { flip: 1 as const } : {}), ...(set.flush ? { flush: 1 as const } : {}) };
      const same = start ?? Object.entries(next.more?.joints ?? {}).find(([, each]) => each.how === how && [each.a, each.b].every((id) => id === pair.a || id === pair.b))?.[0];
      return put(next, 'joints', same ?? newKeyIn(next.more?.joints, 'j'), fix);
    }, edits);
  };
  const ready = made();
  const charge = ready && planJoints(drawing, Object.fromEntries(Object.entries(ready.more?.joints ?? {}).filter(([key, one]) => one !== joints?.[key]))).charge;
  const price = charge && !charge.other ? joiningCharge(charge) : 0;
  // With a load on, how hard the joint would work, and what would hold if this does not.
  const chosen = ready && pulls ? Object.values(ready.more?.joints ?? {}).filter((one) => one.how === how && fit.some((pair) => [one.a, one.b].every((id) => id === pair.a || id === pair.b))) : [];
  const works = chosen.map((one) => ({ one, use: strainOf(drawing, one, pulls) })).filter((each): each is { one: Fix; use: number } => each.use !== null).sort((a, b) => b.use - a.use)[0];
  const better = works && works.use > 1 ? fitted(drawing, works.one, pulls) : null;
  const join = () => { if (!ready || !fixing) return; change(ready, `${fixing.name} joint`); onClose(); };
  const sides = first && (['through', 'tapped', 'into'].includes(fixing!.makes) ? (first.how === 'face' ? ['Goes in from', first.over.label, first.under.label] : null) : fixing!.makes === 'halving' ? ['Cut from the front of', first.a.label, first.b.label] : fixing!.makes === 'tongue' ? ['Tongue on', first.edge.label, first.face.label] : null);
  const title = from ? 'Change the joint' : ids.length > 2 ? `Join ${ids.length} pieces` : 'Join';

  return (
    <Dialog title={title} onClose={onClose}>
      <div className="joint">
        <p className="joint-where">{pairs.length === 1 ? `${labelIn(drawing, pairs[0].a)} to ${labelIn(drawing, pairs[0].b).toLowerCase()}` : `${pairs.length} places where they touch`}</p>
        {apart && <div className="joint-gap"><span>They are {near(meets[0].gap)} apart.</span><button type="button" className="secondary-button" onClick={move}>Bring them together</button></div>}
        {!from && here.length > 0 && <Joints drawing={drawing} edits={edits} change={change} list={here} />}
        <div className="draw-switch joint-kinds" role="group" aria-label="Kind of joint">{ways.map((one) => <button key={one.kind} type="button" aria-pressed={one.kind === kind} onClick={() => { setTab(one.kind); setHow(null); }}>{one.kind}</button>)}</div>
        <ul className="joint-ways">{shown?.list.map(([id, no]) => <li key={id}><button type="button" aria-pressed={how === id} className={no ? 'is-out' : undefined} onClick={() => pick(id)}><JointPicture of={id} /><span>{fixings[id].name}</span></button></li>)}</ul>
        {fixing && how && (
          <div className="joint-set">
            <p role="status">{why === 'cross' ? 'Half of each is cut away, so the two have to overlap first.' : why || fixing.tip}</p>
            {why === 'cross' && !apart && meets[0].how !== 'cross' && meets[0].how !== 'loose' && <button type="button" className="secondary-button" onClick={move}>Let one into the other</button>}
            {first && <div className="draw-rows">
              {fixing.sizes && <Field label={fixing.size === 'M' ? 'Thread' : fixing.size ?? 'Size'}><select value={set.size ?? sizeFor(how, first)} onChange={(event) => setSet({ ...set, size: Number(event.target.value) })}>{[...new Set([...fixing.sizes, ...(set.size === undefined ? [] : [set.size])])].sort((a, b) => a - b).map((size) => <option key={size} value={size}>{fixing.size === 'M' ? `M${size}` : fixing.size === 'Number' ? size : `${size} mm`}</option>)}</select></Field>}
              {fixing.many && <Num label="How many" unit="" value={set.n ?? manyFor(how, first)} least={1} most={60} whole onChange={(n) => setSet({ ...set, n })} />}
              {fixing.many && ['through', 'tapped', 'into', 'dots', 'dowel', 'slip'].includes(fixing.makes) && <Num label="From the ends" blank value={set.edge ?? 0} least={0} most={400} onChange={(edge) => setSet({ ...set, edge: edge || undefined })} />}
              {fixing.run && fixing.run.length > 1 && <Field label="Where"><select value={set.run && fixing.run.includes(set.run) ? set.run : fixing.run[0]} onChange={(event) => setSet({ ...set, run: event.target.value as Run })}>{fixing.run.map((one) => <option key={one} value={one}>{runs[one]}</option>)}</select></Field>}
              {fixing.kind === 'Weld' && !['spot', 'seam', 'stud'].includes(how) && <Field label="Made with"><select value={set.by ?? ''} onChange={(event) => setSet({ ...set, by: event.target.value })}>{processes(first.a.m, first.b.m).map((one, i) => <option key={one} value={i || set.by === one ? one : ''}>{one}</option>)}</select></Field>}
              {fixing.kind === 'Weld' && fixing.makes === 'bead' && <Field label="Finish"><select value={set.flush ? '1' : ''} onChange={(event) => setSet({ ...set, flush: event.target.value ? 1 : undefined })}><option value="">As welded</option><option value="1">Ground flush</option></select></Field>}
              {sides && <Field label={sides[0]}><select value={set.flip ? '1' : ''} onChange={(event) => setSet({ ...set, flip: event.target.value ? 1 : undefined })}><option value="">{sides[1]}</option><option value="1">{sides[2] === sides[1] ? 'The other one' : sides[2]}</option></select></Field>}
            </div>}
            {first && pairs.length > 1 && fit.length < pairs.length && <p>Suits {fit.length} of the {pairs.length} places. The rest are left as they are.</p>}
            {works && <div className="joint-gap"><span role="status">{works.use > 1 ? 'Too weak for the load' : 'Holds the load'}, {works.use > 9.99 ? 'far over' : `${Math.round(works.use * 100)}% used`}.</span>{better && <button type="button" className="secondary-button" onClick={() => setSet({ ...set, size: better.size, n: better.n, run: better.run })}>Use {[fixing.size === 'M' ? `M${better.size}` : better.size ? `${better.size}mm` : '', fixing.many ? `${better.n} of them` : better.run && better.run !== works.one.run ? runs[better.run].toLowerCase() : ''].filter(Boolean).join(', ')}</button>}</div>}
            {first && <p className="joint-price">{price ? `${formatNaira(price)}, VAT included.` : 'We price this one.'}</p>}
            <button type="button" className="primary-button" disabled={!first} onClick={join}>{from ? 'Change it' : fit.length > 1 ? `Join ${fit.length} places` : 'Join them'}</button>
          </div>
        )}
      </div>
    </Dialog>
  );
}

// The joints there are, each with a way to change it or take it off.
export function Joints({ drawing, edits, change, list, onOpen }: Omit<Work, 'onClose'> & { list: [string, Fix][]; onOpen?: (key: string) => void }) {
  return <ul className="draw-rules joint-list">{list.map(([key, one]) => { const made = joinedIn(drawing, key); return <li key={key}><span><strong>{labelIn(drawing, one.a)} to {labelIn(drawing, one.b).toLowerCase()}</strong> {made?.words ?? fixings[one.how].name}{made?.trouble && <em> {made.trouble}.</em>}</span><span className="joint-acts">{onOpen && <button type="button" className="text-button" onClick={() => onOpen(key)}>Change</button>}<button type="button" className="text-button" onClick={() => change(put(edits, 'joints', key, undefined), 'Took a joint off')}>Remove</button></span></li>; })}</ul>;
}
export function AllJoints({ drawing, edits, change, onOpen, onClose }: Work & { onOpen: (key: string) => void }) {
  const list = Object.entries(edits.more?.joints ?? {});
  return <Dialog title="Joints" onClose={onClose}>{list.length ? <Joints drawing={drawing} edits={edits} change={change} list={list} onOpen={onOpen} /> : <p>No joints yet. Choose two pieces, then press J W.</p>}</Dialog>;
}
