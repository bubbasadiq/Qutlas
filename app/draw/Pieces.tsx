'use client';

import { nameOf, type Drawing, type Edits } from '../lib/draw/models';
import Icon from './Icon';

// Every piece by name, for picking the ones that are hard to touch, and for locking what must not move.
export default function Pieces({ drawing, edits, chosen, setChosen, locked, setLocked, can }: { drawing: Drawing; edits: Edits; chosen: string[]; setChosen: (ids: string[]) => void; locked: string[]; setLocked: (ids: string[]) => void; can: boolean }) {
  const cuts = (edits.items ?? []).filter((item) => item.type === 'shape' && item.cut).map((item) => ({ id: item.id, label: `${nameOf(item)}, cut out` }));
  const all = [...drawing.parts.map(({ id, label }) => ({ id, label })), ...cuts];
  const seen: Record<string, number> = {};
  const many: Record<string, number> = {};
  for (const { label } of all) many[label] = (many[label] ?? 0) + 1;
  return (
    <ul className="draw-pieces">
      {all.map(({ id, label }) => {
        seen[label] = (seen[label] ?? 0) + 1;
        const fixed = locked.includes(id);
        const name = many[label] > 1 ? `${label} ${seen[label]}` : label;
        return (
          <li key={id} className={chosen.includes(id) ? 'is-chosen' : undefined}>
            <button type="button" aria-pressed={chosen.includes(id)} disabled={fixed} onClick={(event) => setChosen(event.shiftKey || event.ctrlKey || event.metaKey ? (chosen.includes(id) ? chosen.filter((one) => one !== id) : [...chosen, id]) : [id])}>{name}</button>
            {can && <button type="button" aria-label={`${fixed ? 'Unlock' : 'Lock'} ${name}`} title={fixed ? 'Unlock' : 'Lock'} aria-pressed={fixed} onClick={() => { setLocked(fixed ? locked.filter((one) => one !== id) : [...locked, id]); if (!fixed) setChosen(chosen.filter((one) => one !== id)); }}><Icon name={fixed ? 'lock' : 'unlock'} /></button>}
          </li>
        );
      })}
    </ul>
  );
}
