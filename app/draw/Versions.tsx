'use client';

import { useState } from 'react';
import { pictureArt } from '../lib/draw/art';
import { fromQuery } from '../lib/draw/link';
import { draw, findModel } from '../lib/draw/models';
import { whenWas } from '../lib/draw/review';
import { find, keepVersion } from '../lib/draw/shelf';
import Dialog from './Dialog';
import Picture from './Picture';

const box = { x: 0, y: 0, w: 100, h: 80 };
export default function Versions({ id, now, can, onUse, onClose }: { id: string; now: string; can: boolean; onUse: (link: string) => void; onClose: () => void }) {
  const [list, setList] = useState(() => find(id)?.versions ?? []);
  const [name, setName] = useState('');
  const [full, setFull] = useState(false);
  return (
    <Dialog title="Versions" onClose={onClose}>
      {can && <form className="draw-letters" onSubmit={(event) => { event.preventDefault(); setFull(!keepVersion(id, name.trim() || 'Saved', now)); setList(find(id)?.versions ?? []); setName(''); }}>
        <input value={name} maxLength={40} aria-label="Name this version" placeholder="With wider legs" onChange={(event) => setName(event.target.value)} /><button type="submit" className="primary-button">Keep this one</button>
      </form>}
      {full && <p className="ask-error" role="alert">This device has no room for it. Save it as a file.</p>}
      {list.length ? <ul className="draw-versions">{[...list].reverse().map((one) => {
        const spec = fromQuery(new URLSearchParams(one.link));
        const model = spec && findModel(spec.model);
        return (
          <li key={`${one.at}${one.link.length}${one.name}`}>
            <span>{model && <Picture art={pictureArt(draw(model, spec.sizes, 1, spec.holes, spec.edits), { x: 4, y: 4, w: 92, h: 72 }, 0.3)} box={box} />}</span>
            <p><strong>{one.name}</strong><br />{whenWas(one.at)}</p>
            {can && <button type="button" className="secondary-button" disabled={one.link === now} onClick={() => onUse(one.link)}>{one.link === now ? 'This one' : 'Go back to it'}</button>}
          </li>
        );
      })}</ul> : <p>None yet. One is kept each time you share or order.</p>}
    </Dialog>
  );
}
