'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { nameOf, type Drawing, type Edits } from '../lib/draw/models';
import { put, putAll, together } from '../lib/draw/more';
import Icon, { type IconName } from './Icon';

type Row = { id: string; label: string; icon: IconName; group?: string };
// Every piece by name: find it, name it, hide it, lock it, put it in order. Groups sit together.
export default function Pieces({ drawing, edits, chosen, setChosen, locked, setLocked, onEdits, onMenu, onPoint, can, find }: { drawing: Drawing; edits: Edits; chosen: string[]; setChosen: (ids: string[]) => void; locked: string[]; setLocked: (ids: string[]) => void; onEdits: (edits: Edits, did?: string) => void; onMenu: (x: number, y: number, id: string) => void; onPoint: (id: string | null) => void; can: boolean; find: React.RefObject<HTMLInputElement | null> }) {
  const [text, setText] = useState('');
  const [sort, setSort] = useState<'made' | 'name' | 'stuff'>('made');
  const [naming, setNaming] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const held = useRef<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const more = edits.more;
  const rows = useMemo(() => {
    const cuts = (edits.items ?? []).filter((item) => item.type === 'shape' && item.cut).map((item) => ({ id: item.id, label: more?.names?.[item.id] ?? `${nameOf(item)}, cut out`, icon: 'hole' as IconName }));
    const all = [...drawing.parts.map(({ id, label, kind }) => ({ id, label, icon: (kind === 'board' ? 'board' : kind === 'form' ? 'shape' : 'bar') as IconName })), ...cuts];
    const [seen, many]: Record<string, number>[] = [{}, {}];
    for (const { label } of all) many[label] = (many[label] ?? 0) + 1;
    const material = new Map(drawing.solids.map((solid) => [solid.part, solid.material]));
    const named = all.map(({ id, label, icon }, i): Row & { at: number; stuff: string } => { seen[label] = (seen[label] ?? 0) + 1; return { id, icon, label: many[label] > 1 ? `${label} ${seen[label]}` : label, group: more?.groups?.[id], at: more?.order?.[id] ?? i, stuff: material.get(id) ?? '' }; });
    const wanted = text.trim().toLowerCase();
    return named.filter((one) => !wanted || one.label.toLowerCase().includes(wanted) || (one.group && (more?.called?.[one.group] ?? '').toLowerCase().includes(wanted))).sort((a, b) => (sort === 'name' ? a.label.localeCompare(b.label, 'en', { numeric: true }) : sort === 'stuff' ? a.stuff.localeCompare(b.stuff) || a.at - b.at : a.at - b.at));
  }, [drawing, edits.items, more, text, sort]);
  const groups = [...new Set(rows.flatMap((one) => one.group ?? []))];
  const drop = (to: string) => {
    const from = held.current;
    held.current = null;
    setOver(null);
    if (!from || from === to) return;
    const ids = rows.map((one) => one.id).filter((id) => id !== from);
    ids.splice(ids.indexOf(to), 0, from);
    setSort('made');
    onEdits(putAll(edits, 'order', ids.map((id, i) => [id, i])), 'Put the pieces in order');
  };
  // Up and down go through the list, as they would in any list of layers.
  const walk = (event: KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    const now = (event.target as Element).closest('li');
    if (!by || !now || naming) return;
    event.preventDefault();
    event.stopPropagation();
    const all = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('.draw-pieces li > button:first-child:not(:disabled)')];
    const next = all[all.findIndex((one) => one.parentElement === now) + by];
    if (next) { next.focus(); setChosen([next.parentElement!.dataset.id!]); }
  };
  // What is chosen in the drawing comes into view here.
  const [first] = chosen;
  useEffect(() => { if (first) panel.current?.querySelector(`[data-id="${CSS.escape(first)}"]`)?.scrollIntoView({ block: 'nearest' }); }, [first]);
  const line = ({ id, label, icon }: Row) => {
    const fixed = locked.includes(id);
    const hidden = Boolean(more?.hidden?.[id]);
    return (
      <li key={id} data-id={id} className={[chosen.includes(id) ? 'is-chosen' : '', hidden ? 'is-hidden' : '', over === id ? 'is-over' : ''].filter(Boolean).join(' ') || undefined} onPointerEnter={() => onPoint(id)} onPointerLeave={() => onPoint(null)} draggable={can && naming !== id} onDragStart={(event) => { held.current = id; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', label); }} onDragOver={(event) => { if (held.current) { event.preventDefault(); setOver(id); } }} onDragLeave={() => setOver(null)} onDrop={(event) => { event.preventDefault(); drop(id); }}
        onContextMenu={(event) => { event.preventDefault(); if (!chosen.includes(id) && !fixed) setChosen([id]); onMenu(event.clientX, event.clientY, id); }}>
        {naming === id ? <input autoFocus aria-label={`Name for ${label}`} maxLength={60} defaultValue={more?.names?.[id] ?? label} onFocus={(event) => event.target.select()} onBlur={(event) => { const words = event.target.value.trim(); if (words !== label) onEdits(put(edits, 'names', id, words || undefined), 'Named it'); setNaming(null); }} onKeyDown={(event) => { event.stopPropagation(); if (event.key === 'Enter') event.currentTarget.blur(); if (event.key === 'Escape') setNaming(null); }} />
          : <button type="button" aria-pressed={chosen.includes(id)} disabled={fixed} onDoubleClick={() => { if (can) setNaming(id); }} onClick={(event) => setChosen(event.shiftKey || event.ctrlKey || event.metaKey ? (chosen.includes(id) ? chosen.filter((one) => one !== id) : [...chosen, id]) : [id])}><Icon name={icon} /><span>{label}</span></button>}
        {can && <><button type="button" aria-label={`${hidden ? 'Show' : 'Hide'} ${label}`} data-tip={hidden ? 'Show' : 'Hide'} aria-pressed={hidden} onClick={() => onEdits(put(edits, 'hidden', id, hidden ? undefined : 1), hidden ? 'Showed it' : 'Hid it')}><Icon name={hidden ? 'hidden' : 'eye'} /></button>
          <button type="button" aria-label={`${fixed ? 'Unlock' : 'Lock'} ${label}`} data-tip={fixed ? 'Unlock' : 'Lock'} aria-pressed={fixed} onClick={() => { setLocked(fixed ? locked.filter((one) => one !== id) : [...locked, id]); if (!fixed) setChosen(chosen.filter((one) => one !== id)); }}><Icon name={fixed ? 'lock' : 'unlock'} /></button></>}
      </li>
    );
  };
  return (
    <div ref={panel} className="ws-panel-body" onKeyDown={walk}>
      <div className="ws-search"><input ref={find} type="search" value={text} placeholder="Find a piece" aria-label="Find a piece" onChange={(event) => setText(event.target.value)} /><select aria-label="In order of" value={sort} onChange={(event) => setSort(event.target.value as 'made')}><option value="made">Placed</option><option value="name">Name</option><option value="stuff">Material</option></select></div>
      {groups.map((group) => { const inside = rows.filter((one) => one.group === group); return <details key={group} open className="draw-piece-group"><summary><button type="button" onClick={(event) => { event.preventDefault(); setChosen(together(more, [inside[0].id])); }} onContextMenu={(event) => { event.preventDefault(); setChosen(together(more, [inside[0].id])); onMenu(event.clientX, event.clientY, inside[0].id); }}>{more?.called?.[group] ?? 'Group'}</button></summary><ul className="draw-pieces">{inside.map(line)}</ul></details>; })}
      <ul className="draw-pieces">{rows.filter((one) => !one.group).map(line)}</ul>
      {!rows.length && <p className="ws-quiet">Nothing called that.</p>}
    </div>
  );
}
