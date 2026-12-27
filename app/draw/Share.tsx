'use client';

import { useState } from 'react';
import { iAm, me } from '../lib/draw/shelf';
import { Field } from '../request/parts';
import Dialog from './Dialog';

export type Can = 'change' | 'note' | 'look';
const allowed: [Can, string][] = [['note', 'Comment'], ['change', 'Change it'], ['look', 'Only look']];

export default function Share({ title, linkFor, back, onSent, onFile, onClose }: { title: string; linkFor: (can: Can, from: string) => string; back: boolean; onSent: () => void; onFile: () => void; onClose: () => void }) {
  const [can, setCan] = useState<Can>('note');
  const [from, setFrom] = useState(me);
  const [said, setSaid] = useState('');
  const url = linkFor(back ? 'change' : can, from.trim());
  const words = `${title}: ${url}`;
  const long = url.length > 6000; // some chat apps cut links this long
  const done = () => { if (from.trim()) iAm(from.trim()); onSent(); };
  const copy = async () => { done(); try { await navigator.clipboard.writeText(url); setSaid('Link copied'); } catch { setSaid('Your browser would not copy it. Select the link and copy it.'); } };
  const native = typeof navigator !== 'undefined' && Boolean(navigator.share) && window.matchMedia('(pointer: coarse)').matches;
  return (
    <Dialog title={back ? 'Send it back' : 'Share'} onClose={onClose}>
      <div className="draw-rows"><Field label="Your name"><input value={from} maxLength={40} autoComplete="name" onChange={(event) => setFrom(event.target.value)} /></Field></div>
      {!back && <div className="draw-switch" role="group" aria-label="What they can do">{allowed.map(([key, name]) => <button key={key} type="button" aria-pressed={can === key} onClick={() => { setCan(key); setSaid(''); }}>{name}</button>)}</div>}
      <input className="draw-link" readOnly value={url} aria-label="Link" onFocus={(event) => event.target.select()} />
      <div className="draw-dialog-acts">
        <button type="button" className="primary-button" onClick={copy}>Copy link</button>
        <a className="secondary-button" href={`https://wa.me/?text=${encodeURIComponent(words)}`} target="_blank" rel="noopener noreferrer" onClick={done}>WhatsApp</a>
        {native && <button type="button" className="secondary-button" onClick={() => { done(); navigator.share({ title, url }).catch(() => { /* closed without sending */ }); }}>More</button>}
      </div>
      <p role="status">{said || (back ? 'When they open it, your changes and comments join theirs.' : can === 'look' ? 'They see it, and nothing they press changes yours.' : 'They get their own copy. When they send it back, open the link and it joins yours.')}</p>
      {long && <p className="draw-notes is-alert"><span>This drawing is large, and some chat apps cut long links.</span> <button type="button" className="text-button" onClick={() => { done(); onFile(); }}>Send a file instead</button></p>}
    </Dialog>
  );
}
