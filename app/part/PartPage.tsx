'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { ForCustomer } from '../../server/src/parts';
import { pictureArt } from '../lib/draw/art';
import { drawingOf } from '../lib/draw/parts';
import { stuff } from '../lib/draw/stuff';
import { checkWords } from '../lib/record';
import Picture from '../draw/Picture';
import { Field } from '../request/parts';
import { ask, day, spaced, useHash, why } from '../record/ask';

const said = (all: string[]) => { const words = all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}` : all[0]; return words[0].toUpperCase() + words.slice(1); };
const states = { waiting: 'Not made yet', made: 'Made, being checked', passed: 'Made and checked' };

// A customer's own order or part: what it is, and what was checked.
export default function PartPage() {
  const hash = useHash();
  const code = (hash ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  const [found, setFound] = useState<{ code: string; order: ForCustomer | null; wrong: string } | null>(null);
  const [typed, setTyped] = useState('');
  useEffect(() => { if (!code) return; let gone = false; ask<ForCustomer>(`/part/${code}`).then((order) => { if (!gone) setFound({ code, order, wrong: '' }); }, (error) => { if (!gone) setFound({ code, order: null, wrong: why(error) }); }); return () => { gone = true; }; }, [code]);
  const now = found?.code === code ? found : null;
  const art = useMemo(() => { const got = now?.order?.design ? drawingOf(now.order.design) : null; return got && pictureArt(got.drawing, { x: 4, y: 4, w: 92, h: 72 }, 0.3); }, [now]);

  if (!code || now?.wrong) return (
    <main className="page record">
      <h1>Follow your parts</h1>
      <form className="record-form record-find" onSubmit={(event) => { event.preventDefault(); window.location.hash = typed.toUpperCase().replace(/[^0-9A-Z]/g, ''); }}>
        <Field label="The code on your part"><input value={typed} autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={(event) => setTyped(event.target.value)} required /></Field>
        <button type="submit" className="primary-button">Look it up</button>
        {now?.wrong && <p className="ask-error" role="alert">{now.wrong}</p>}
      </form>
    </main>
  );
  if (!now?.order) return <main className="page record"><h1>Follow your parts</h1><p role="status">Looking it up</p></main>;
  const { title, parts, design } = now.order;
  const ready = parts.filter((part) => part.state === 'passed').length;
  return (
    <main className="page record">
      <div className={art ? 'record-top' : ''}>
        <div><h1>{title}</h1>
          <p className="record-about">{ready === parts.length ? (parts.length > 1 ? 'Every part is made and checked.' : states.passed) + (parts.length > 1 ? '' : `, ${day(parts[0].made)}.`) : parts.length > 1 ? `${ready} of ${parts.length} made and checked.` : `${states[parts[0].state]}.`}</p>
          {design && <p><Link href={`/draw/#${design}`}>Open the drawing</Link></p>}</div>
        {art && <div className="record-picture"><Picture art={art} box={{ x: 0, y: 0, w: 100, h: 80 }} /></div>}
      </div>
      <ul className="record-list">
        {parts.map((part) => (
          <li key={part.code} className={`is-${part.state}`}>
            <div className="record-line"><strong>{part.n > 1 ? `${part.n} x ` : ''}{part.name}</strong><span>{stuff[part.material].name}. {part.size}</span><b>{states[part.state]}</b></div>
            {part.state === 'passed' && <div className="record-body"><p>Made {day(part.made)}.{part.checked.length ? ` ${said(part.checked.map((key) => checkWords[key].toLowerCase()))} measured and passed.` : ' Looked over and passed.'} Code <span className="record-code">{spaced(part.code)}</span></p></div>}
          </li>
        ))}
      </ul>
    </main>
  );
}
