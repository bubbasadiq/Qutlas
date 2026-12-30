'use client';

import Link from 'next/link';
import type { Drawing } from '../lib/draw/models';
import { rulesOf } from '../lib/draw/shop';
import { stuff, type Stuff } from '../lib/draw/stuff';
import { Fragment, useState } from 'react';
import { stepsFor } from '../lib/draw/pack';
import { Field } from '../request/parts';
import Icon from './Icon';
import Num, { useUnit } from './Num';
import { sayVar } from '../lib/draw/kits';
import { put, putAll } from '../lib/draw/more';
import { fromRow, rowOf } from '../lib/draw/book/recipe';
import type { Edits } from '../lib/draw/models';
import { valueOf } from '../lib/draw/rules';
import { extrasIn, recipeIn } from '../lib/draw/book/make';
import { shownIn } from '../lib/draw/sums';

export type Alert = { words: string; ids?: string[]; fix?: { words: string; go: () => void } };

// What to put right before it is made, each with the way to do it, or a quiet word that there is nothing.
const few = 3;
export function ToFix({ alerts, checked, onShow, onAll }: { alerts: Alert[]; checked: boolean; onShow?: (ids: string[]) => void; onAll?: () => void }) {
  const [all, setAll] = useState(false);
  if (!alerts.length) return checked ? <p className="draw-ready"><Icon name="tick" />Ready to make</p> : null;
  const many = alerts.filter((one) => one.fix).length;
  return (
    <ul className="draw-notes is-alert" role="status">
      {many > 1 && onAll && <li className="is-all"><button type="button" className="secondary-button" onClick={onAll}>Put {many === alerts.length ? 'all of these' : `${many} of these`} right</button></li>}
      {(all ? alerts : alerts.slice(0, few)).map(({ words, ids, fix }) => <li key={words}>{words}{(fix || (ids?.length && onShow)) && <span>{fix && <button type="button" className="text-button" onClick={fix.go}>{fix.words}</button>}{ids?.length && onShow ? <button type="button" className="text-button" onClick={() => onShow(ids)}>Show me</button> : null}</span>}</li>)}
      {alerts.length > few && <li className="is-all"><button type="button" className="text-button" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `${alerts.length - few} more`}</button></li>}
    </ul>
  );
}

// The named sizes of a design, to change like any other.
export function Sizes({ edits, sizes, onChange }: { edits: Edits; sizes: Record<string, number>; onChange: (edits: Edits, did: string) => void }) {
  const vars = edits.more?.vars ?? {};
  const unit = useUnit();
  const made = edits.made?.steel ?? 'steel';
  const recipe = recipeIn(edits);
  const [mine, setMine] = useState(false); // sizes of its own, not one it is sold in
  const now = !mine && recipe?.series && rowOf(recipe, Object.fromEntries(recipe.series.keys.map((key) => [key, valueOf(vars, key, sizes) ?? 0])));
  return <>{recipe?.series && <Field label={recipe.series.label}><select value={now ? now[0] : ''} onChange={(event) => { setMine(!event.target.value); const row = recipe.series!.rows.find((one) => one[0] === event.target.value); if (row) onChange(putAll(edits, 'vars', Object.entries(fromRow(recipe.series!, row)).map(([key, n]) => [key, String(n)])), `Changed to ${row[0]}`); }}>{recipe.series.rows.map(([name]) => <option key={name}>{name}</option>)}<option value="">Your own</option></select></Field>}{Object.keys(vars).filter((key) => !now || !recipe!.series!.keys.includes(key)).map((key) => { const value = valueOf(vars, key, sizes); if (key === 'thickness' && value !== null) return <Field key={key} label="Thickness"><select value={value} onChange={(event) => onChange(put(edits, 'vars', key, event.target.value), 'Changed thickness')}>{[...new Set([value, ...stuff[made].sheet])].sort((a, b) => a - b).map((t) => <option key={t} value={t}>{shownIn(t, unit)} {unit}</option>)}</select></Field>; const size = recipe?.sizes[key]; if (value !== null && size?.names) return <Field key={key} label={sayVar(key)}><select value={value} onChange={(event) => onChange(put(edits, 'vars', key, event.target.value), `Changed ${sayVar(key).toLowerCase()}`)}>{size.names.map((name, i) => <option key={name} value={i}>{name}</option>)}</select></Field>; if (value !== null && size) return <Num key={key} label={sayVar(key)} value={value} least={size.min} most={size.max} whole={size.count} unit={size.count ? '' : undefined} onChange={(to) => onChange(put(edits, 'vars', key, String(to)), `Changed ${sayVar(key).toLowerCase()}`)} />; return value === null ? null : <Num key={key} label={sayVar(key)} value={value} least={value > 0 ? 0.5 : -6000} most={12000} onChange={(to) => onChange(put(edits, 'vars', key, String(to)), `Changed ${sayVar(key).toLowerCase()}`)} />; })}{recipe?.can?.map((one) => { const have = extrasIn(edits); const on = have.includes(one); return <label key={one} className="draw-with"><input type="checkbox" checked={on} onChange={() => onChange(put(edits, 'from', 'with', (on ? have.filter((each) => each !== one) : [...have, one]).join()), `${on ? 'Took off' : 'Added'} ${extraWords[one].toLowerCase()}`)} />{extraWords[one]}</label>; })}</>;
}
const extraWords: Record<string, string> = { wheels: 'Wheels', shelf: 'Lower shelf', drawers: 'Drawers', doors: 'Doors', back: 'Tool board', vice: 'Vice', steeltop: 'Steel top', sink: 'Sink cut-out', norail: 'No rails' };

// What to look for in the shop: "Butt hinge" finds more than "Butt hinge 2".
const shopWord = (label: string) => /\b(hinge|castor|bolt|padlock|lock|foot|handle|screw|rivet|nut|washer)s?\b/i.exec(label)?.[1].toLowerCase() ?? label.replace(/\s*\d+$/, '');

// The cut list, with what is done to each piece.
export function CutList({ drawing }: { drawing: Drawing }) {
  return (
    <table>
      <thead><tr><th>Part</th><th>Size</th><th>How it is made</th><th>How many</th></tr></thead>
      <tbody>{drawing.pieces.map((piece) => { const item = drawing.parts.find((part) => part.id === drawing.solids.find((solid) => solid.piece === piece.key)?.part)?.item; return <tr key={piece.key}><td>{piece.label}</td><td>{piece.size}</td><td>{piece.bought ? <Link href={`/shop/search?q=${encodeURIComponent(shopWord(piece.label))}`} target="_blank">Find it in the shop</Link> : stepsFor(piece, item?.type === 'form' ? item : undefined).join(', ')}</td><td>{piece.quantity}</td></tr>; })}</tbody>
    </table>
  );
}

// What a material allows, in numbers a designer can use.
export function MaterialRules({ id }: { id: Stuff }) {
  const unit = useUnit();
  const { sheet, bends, bars } = stuff[id];
  const rules = rulesOf(id);
  const t = sheet[Math.min(3, sheet.length - 1)];
  const mm = (n: number) => `${shownIn(Math.round(n * 10) / 10, unit)}${unit}`;
  const rows: [string, string][] = [['Usual grade', rules.grade], ['Thicknesses', sheet.map((n) => shownIn(n, unit)).join(', ') + unit], ['Full sheet', `${shownIn(rules.sheet[0], unit)} x ${mm(rules.sheet[1])}`], [`Smallest hole in ${mm(t)}`, mm(rules.hole(t))], ['From a hole to the edge', mm(rules.edge(t))], ...(bends ? [['Shortest side when folded', mm(6 * t)] as [string, string]] : []), ...(rules.inside ? [['Inside corners', `${mm(rules.inside)} round`] as [string, string]] : []), ['Threads', rules.thread ? 'Yes' : 'No, use a bolt and nut'], ['Comes as', bars ? 'Bars and sheet' : 'Sheet']];
  return <dl className="draw-facts">{rows.map(([name, value]) => <Fragment key={name}><dt>{name}</dt><dd>{value}</dd></Fragment>)}</dl>;
}
