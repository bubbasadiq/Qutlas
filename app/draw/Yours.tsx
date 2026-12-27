'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { pictureArt } from '../lib/draw/art';
import { fromQuery } from '../lib/draw/link';
import { draw, findModel } from '../lib/draw/models';
import { whenWas } from '../lib/draw/review';
import { all, drop, restore, type Saved } from '../lib/draw/shelf';
import Menu from './Menu';
import Picture from './Picture';

const box = { x: 0, y: 0, w: 100, h: 80 };
export default function Yours({ onOpen, onCopy, onFile, onSave }: { onOpen: (one: Saved) => void; onCopy: (one: Saved) => void; onFile: (file: File) => void; onSave: (one: Saved) => void }) {
  const [list, setList] = useState<Saved[]>(all);
  const [more, setMore] = useState(false);
  const [gone, setGone] = useState<Saved | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { const look = () => setList(all()); window.addEventListener('focus', look); window.addEventListener('storage', look); return () => { window.removeEventListener('focus', look); window.removeEventListener('storage', look); }; }, []);
  const cards = useMemo(() => list.slice(0, more ? undefined : 5).flatMap((one) => {
    try {
      const spec = fromQuery(new URLSearchParams(one.link));
      const model = spec && findModel(spec.model);
      return model ? [{ one, name: spec.name || model.name, art: pictureArt(draw(model, spec.sizes, 1, spec.holes, spec.edits), { x: 4, y: 4, w: 92, h: 72 }, 0.3) }] : [];
    } catch { return []; }
  }), [list, more]);
  const pick = <><input ref={input} type="file" hidden accept=".qutlas,.stl,application/json" onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; if (file) onFile(file); }} /><button type="button" className="text-button" onClick={() => input.current?.click()}>Open a file</button></>;
  if (!cards.length && !gone) return <p className="draw-open">{pick}</p>;
  return (
    <section className="draw-yours">
      <header><h2>Your drawings</h2>{pick}</header>
      <ul className="draw-starts">
        {cards.map(({ one, name, art }) => (
          <li key={one.id}>
            <button type="button" onClick={() => onOpen(one)}><span><Picture art={art} box={box} /></span><strong>{name}</strong><small>{one.sent ?? whenWas(one.at)}</small></button>
            <Menu label={`More about ${name}`} icon="more" bare><button type="button" onClick={() => { onCopy(one); }}>Make a copy</button><button type="button" onClick={() => onSave(one)}>Save as a file</button><button type="button" className="is-bad" onClick={() => { drop(one.id); setGone(one); setList(all()); }}>Delete</button></Menu>
          </li>
        ))}
      </ul>
      <p role="status">{gone && <>Deleted. <button type="button" className="text-button" onClick={() => { restore(gone); setGone(null); setList(all()); }}>Bring it back</button></>}{list.length > 5 && <button type="button" className="text-button" onClick={() => setMore(!more)}>{more ? 'Show fewer' : `See all ${list.length}`}</button>}</p>
    </section>
  );
}
