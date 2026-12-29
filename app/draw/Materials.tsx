'use client';

import { useMemo } from 'react';
import { draw, madeLike, type Edits, type Model, type Sizes } from '../lib/draw/models';
import { choices, stuff, type Group, type Stuff } from '../lib/draw/stuff';
import { passportLink } from '../lib/draw/passport';
import Dialog from './Dialog';
import { MaterialRules } from './Ready';

export const weightOf = (kg: number) => (kg >= 1000 ? `${Number((kg / 1000).toFixed(1))} ${kg < 1050 ? 'tonne' : 'tonnes'}` : kg >= 20 ? `${Math.round(kg)}kg` : kg >= 1 ? `${kg.toFixed(1)}kg` : `${Math.round(kg * 1000)}g`);

// The same design in every material it could be made of, side by side.
export default function Materials({ model, sizes, edits, groups, onUse, onClose }: { model: Model; sizes: Sizes; edits: Edits; groups: Group[]; onUse: (group: Group, id: Stuff) => void; onClose: () => void }) {
  const rows = useMemo(() => groups.map((group) => ({ group, list: choices(madeLike(model.id, edits), group).map((id) => {
    const pieces = draw(model, sizes, 1, undefined, { ...edits, made: { ...edits.made, [group]: id, ...(group === 'wood' ? { thick: undefined } : {}) } }).pieces;
    return { id, kg: pieces.reduce((sum, piece) => sum + piece.kg * piece.quantity, 0) };
  }) })), [model, sizes, edits, groups]);
  return (
    <Dialog title="What is it made of?" onClose={onClose}>
      {rows.map(({ group, list }) => (
        <section key={group} className="draw-stuff">
          {rows.length > 1 && <h3>{group === 'steel' ? 'Frame' : 'Boards'}</h3>}
          <ul>{list.map(({ id, kg }) => {
            const facts = stuff[id];
            const on = (edits.made?.[group] ?? group) === id;
            return (
              <li key={id}><button type="button" aria-pressed={on} onClick={() => onUse(group, id)}>
                <span className="draw-swatch" style={{ background: `linear-gradient(135deg, ${facts.tones[0]} 0 38%, ${facts.tones[1]} 38% 68%, ${facts.tones[2]} 68%)` }} aria-hidden="true" />
                <span><strong>{facts.name}</strong>{facts.use}<i>{facts.can.join(', ')}</i></span>
                <b>{weightOf(kg)}</b>
              </button>{on && <><MaterialRules id={id} /><a href={passportLink(id)} target="_blank" rel="noreferrer">Material passport</a></>}</li>
            );
          })}</ul>
        </section>
      ))}
      <p>{groups.length ? 'Weights are for the whole design, one of them, and are close rather than exact.' : 'Every piece here has a material of its own. Choose a piece to change it.'}</p>
    </Dialog>
  );
}
