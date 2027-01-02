'use client';

import { useState } from 'react';
import { iAm, me } from '../lib/draw/shelf';
import type { Can } from '../lib/draw/together';
import { Field } from '../request/parts';
import { callMe, liveUrl, newLinks, useAccount } from './account';
import Dialog from './Dialog';
import { useSeen, type Live } from './live';
import SignIn from './SignIn';

export type { Can };
const allowed: [Can, string][] = [['note', 'Comment'], ['change', 'Change it'], ['look', 'Only look']];

export default function Share({ live, room, title, linkFor, back, parts, onSent, onFile, onClose }: { parts: boolean; live: Live | null; room?: string; title: string; linkFor: (can: Can, from: string) => string; back: boolean; onSent: () => void; onFile: () => void; onClose: () => void }) {
  const account = useAccount();
  const { links, mine, on } = useSeen(live);
  const [together, setTogether] = useState(Boolean(liveUrl) && !back);
  const [picked, setCan] = useState<Can>(liveUrl && !back ? 'change' : 'note');
  const [from, setFrom] = useState(me);
  const [said, setSaid] = useState('');
  const may = together ? allowed.filter(([key]) => links[key]) : allowed;
  const can = may.some(([key]) => key === picked) ? picked : may[0]?.[0] ?? picked;
  const url = together ? (room && links[can] ? `${window.location.origin}${window.location.pathname}#live=${room}.${links[can]}` : '') : linkFor(back ? 'change' : can, from.trim());
  const words = `${title}: ${url}`;
  const long = url.length > 6000; // some chat apps cut links this long
  const done = () => { const name = from.trim(); if (name) { iAm(name); live?.callMe(name); callMe(name); } onSent(); };
  const copy = async () => { done(); try { await navigator.clipboard.writeText(url); setSaid('Link copied'); } catch { setSaid('Your browser would not copy it. Select the link and copy it.'); } };
  const stop = async () => { try { live?.relinked(await newLinks(room!)); setSaid('The old links have stopped.'); } catch (error) { setSaid((error as Error).message); } };
  const native = typeof navigator !== 'undefined' && Boolean(navigator.share) && window.matchMedia('(pointer: coarse)').matches;
  const pick = (yes: boolean) => { setTogether(yes); setSaid(''); };
  return (
    <Dialog title={back ? 'Send it back' : 'Share'} onClose={onClose}>
      {liveUrl && !back && <div className="draw-switch" role="group" aria-label="How to share"><button type="button" aria-pressed={together} onClick={() => pick(true)}>Work together</button><button type="button" aria-pressed={!together} onClick={() => pick(false)}>Send a copy</button></div>}
      {together && !url ? (!account && !room ? <SignIn onDone={() => {}} /> : <p role="status">{live && !on ? 'No connection. The link shows when you are back online.' : 'Getting the link'}</p>) : <>
        <div className="draw-rows"><Field label="Your name"><input value={from} maxLength={40} autoComplete="name" onChange={(event) => setFrom(event.target.value)} /></Field></div>
        {!back && may.length > 1 && <div className="draw-switch" role="group" aria-label="What they can do">{may.map(([key, name]) => <button key={key} type="button" aria-pressed={can === key} onClick={() => { setCan(key); setSaid(''); }}>{name}</button>)}</div>}
        <input className="draw-link" readOnly value={url} aria-label="Link" onFocus={(event) => event.target.select()} />
        <div className="draw-dialog-acts">
          <button type="button" className="primary-button" onClick={copy}>Copy link</button>
          <a className="secondary-button" href={`https://wa.me/?text=${encodeURIComponent(words)}`} target="_blank" rel="noopener noreferrer" onClick={done}>WhatsApp</a>
          {native && <button type="button" className="secondary-button" onClick={() => { done(); navigator.share({ title, url }).catch(() => { /* closed without sending */ }); }}>More</button>}
        </div>
        <p role="status">{said || (back ? 'When they open it, your changes and comments join theirs.' : together ? 'Anyone with the link is on this same drawing.' : can === 'look' ? 'They see it, and nothing they press changes yours.' : 'They get their own copy. When they send it back, open the link and it joins yours.')}</p>
        {together && mine && <p><button type="button" className="text-button is-bad" onClick={stop}>Stop these links</button></p>}
        {parts && <p className="draw-notes is-alert"><span>A link cannot carry the parts from your file. They show as boxes.</span> <button type="button" className="text-button" onClick={() => { done(); onFile(); }}>Send a file instead</button></p>}
        {!parts && long && <p className="draw-notes is-alert"><span>This drawing is large, and some chat apps cut long links.</span> <button type="button" className="text-button" onClick={() => { done(); onFile(); }}>Send a file instead</button></p>}
      </>}
    </Dialog>
  );
}
