'use client';

import { useEffect, useState } from 'react';
import { pictureArt } from '../lib/draw/art';
import { fromQuery } from '../lib/draw/link';
import { draw, findModel } from '../lib/draw/models';
import { whenWas } from '../lib/draw/review';
import { find, keepVersion, type Version } from '../lib/draw/shelf';
import Dialog from './Dialog';
import type { Live } from './live';
import Picture from './Picture';

const box = { x: 0, y: 0, w: 100, h: 80 };
export default function Versions({ live, id, now, can, onUse, onClose }: { live: Live | null; id: string; now: string; can: boolean; onUse: (link: string) => void; onClose: () => void }) {
  const [list, setList] = useState<Version[]>(() => find(id)?.versions ?? []);
  // Everyone on the drawing sees the same versions.
  useEffect(() => { let gone = false; void live?.versions().then((all) => { if (all && !gone) setList(all); }); return () => { gone = true; }; }, [live]);
  const [name, setName] = useState('');
  const [full, setFull] = useState(false);
  return (
    <Dialog title="Versions" onClose={onClose}>
      {can && <form className="draw-letters" onSubmit={(event) => { event.preventDefault(); const called = name.trim() || 'Saved'; const kept = keepVersion(id, called, now); live?.keep(called, now); setFull(!kept && !live); setList(live ? [...list, { at: Math.floor(Date.now() / 1000), name: called, link: now }] : find(id)?.versions ?? []); setName(''); }}>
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
