'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import type { View } from '../lib/draw/models';
import { mostNotes, newKey, nowAt, whenWas, type Approval, type Note } from '../lib/draw/review';
import { iAm, me } from '../lib/draw/shelf';
import Icon from './Icon';

export type Pin = { view: View; x: number; y: number };

export default function Comments({ notes, setNotes, pin, setPin, open, setOpen, show, ok, valid, approve, can }: {
  notes: Note[]; setNotes: (notes: Note[]) => void; pin: Pin | null; setPin: (pin: Pin | null) => void; open: string | null; setOpen: (id: string | null) => void;
  show: (note: Note) => void; ok?: Approval; valid: boolean; approve: (who: string | null) => void; can: boolean;
}) {
  const [who, setWho] = useState(me);
  const [asked] = useState(() => !me());
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState('');
  const [missing, setMissing] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { if (pin) box.current?.focus(); }, [pin]);
  useEffect(() => { if (open) list.current?.querySelector(`[data-note="${open}"]`)?.scrollIntoView({ block: 'nearest' }); }, [open]);
  const named = () => { const name = who.trim(); setMissing(!name); if (name) iAm(name); return name; };
  const add = (event: FormEvent) => {
    event.preventDefault();
    const name = named();
    if (!name || !text.trim()) return;
    setNotes([...notes, { id: newKey(), who: name, at: nowAt(), text: text.trim().slice(0, 500), ...(pin ? { view: pin.view, x: Math.round(pin.x), y: Math.round(pin.y) } : {}) }]);
    setText('');
    setPin(null);
  };
  const change = (id: string, part: Partial<Note>) => setNotes(notes.map((note) => (note.id === id ? { ...note, ...part } : note)));
  const reply = (event: FormEvent, note: Note) => { event.preventDefault(); const name = named(); if (!name || !answer.trim()) return; change(note.id, { done: undefined, re: [...(note.re ?? []), { who: name, at: nowAt(), text: answer.trim().slice(0, 500) }].slice(-50) }); setAnswer(''); };
  const waiting = notes.filter((note) => !note.done);
  const settled = notes.filter((note) => note.done);
  const one = (note: Note) => (
    <li key={note.id} data-note={note.id} className={open === note.id ? 'is-open' : note.done ? 'is-done' : undefined}>
      <button type="button" className="draw-note" aria-expanded={open === note.id} onClick={() => { if (open === note.id) setOpen(null); else { setOpen(note.id); show(note); } setAnswer(''); }}>
        <b aria-hidden="true">{notes.indexOf(note) + 1}</b><span><strong>{note.who}</strong> <i>{whenWas(note.at)}</i><br />{note.text}</span>
      </button>
      {(note.re ?? []).map((re) => <p key={`${re.at}${re.text}`}><strong>{re.who}</strong> <i>{whenWas(re.at)}</i><br />{re.text}</p>)}
      {open === note.id && can && <form onSubmit={(event) => reply(event, note)}>
        <input value={answer} maxLength={500} aria-label="Reply" placeholder="Reply" onChange={(event) => setAnswer(event.target.value)} />
        <button type="submit" className="secondary-button">Reply</button>
        <button type="button" className="text-button" onClick={() => { change(note.id, { done: note.done ? undefined : true }); setOpen(null); }}>{note.done ? 'Open again' : 'Settled'}</button>
        <button type="button" className="text-button is-bad" onClick={() => { setNotes(notes.filter((other) => other.id !== note.id)); setOpen(null); }}>Delete</button>
      </form>}
    </li>
  );
  return (
    <div className="draw-comments">
      {can && notes.length < mostNotes && <form onSubmit={add}>
        {(asked || missing) && <input value={who} maxLength={40} aria-label="Your name" aria-invalid={missing} placeholder="Your name" autoComplete="name" onChange={(event) => { setWho(event.target.value); setMissing(false); }} />}
        <textarea ref={box} rows={2} maxLength={500} value={text} aria-label="Comment" placeholder={pin ? 'What about this spot?' : 'Say something about the drawing'} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) event.currentTarget.form?.requestSubmit(); }} />
        {missing && <p className="ask-error" role="alert">Add your name.</p>}
        <div><button type="submit" className="primary-button" disabled={!text.trim()}>Comment</button>{pin && <button type="button" className="text-button" onClick={() => setPin(null)}>Cancel</button>}</div>
      </form>}
      <ul ref={list}>{waiting.map(one)}{settled.map(one)}</ul>
      <div className={valid ? 'draw-approve is-approved' : 'draw-approve'}>
        {valid ? <><p><strong>Approved by {ok!.who}</strong><br />{whenWas(ok!.at)}. Any change to the design ends it.</p>{can && <button type="button" className="text-button" onClick={() => approve(null)}>Take back</button>}</>
          : <>{ok && <p>Changed since {ok.who} approved it.</p>}{can && <button type="button" className="secondary-button" onClick={() => { const name = named(); if (name) approve(name); }}><Icon name="check" />Approve this design</button>}</>}
      </div>
    </div>
  );
}
