'use client';

import { useRouter } from 'next/navigation';
import { ChangeEvent, useRef, useState } from 'react';
import { apiUrl } from './lib/email-form';
import { setPendingFiles } from './lib/pending-files';

const examples = [
  ['Steel gate', 'A steel gate, 3m wide and 2m high, with a sliding track and a lock.'],
  ['Robot chassis plate', 'A 3mm steel base plate, 300 x 200mm, with mounting holes for four motors.'],
  ['Granite countertop', 'A granite kitchen countertop, 2.4m long and 600mm deep, with a cut-out for a sink.'],
  ['Hotel bar frame', 'A steel frame for a hotel bar counter, 4m long, powder coated black.'],
  ['Clinic trolley', 'A steel trolley for a clinic, two shelves, with wheels.'],
  ['Farm feed trough', 'Galvanised steel feed troughs for goats, 2m long, set of 10.'],
];

// The homepage requirement box. With the order server set up, the text opens the designer, which draws and prices it.
// Drawings and photos picked here, or the text when the designer is off, go to the project form.
export default function HomeRequirement() {
  const router = useRouter();
  const [text, setText] = useState('');
  const drawingInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const go = (startMode: 'description' | 'drawing' | 'idea') => {
    const params = new URLSearchParams({ startMode });
    if (text.trim()) params.set('brief', text.trim());
    router.push(`/project?${params.toString()}`);
  };
  // Each button opens its own file picker, then carries the files and the text to the project form.
  const picked = (startMode: 'drawing' | 'idea') => (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (!files.length) return;
    setPendingFiles(files);
    go(startMode);
  };

  return (
    <>
      <form className="home-ask" onSubmit={(event) => {
        event.preventDefault();
        if (apiUrl) router.push(`/design${text.trim() ? `?${new URLSearchParams({ brief: text.trim() }).toString()}` : ''}`);
        else go('description');
      }}>
        <label htmlFor="requirement" className="sr-only">Describe what you need</label>
        <textarea id="requirement" rows={4} value={text} onChange={(event) => setText(event.target.value)} placeholder="Describe it in your own words. For example: a steel gate, 3m wide, with a sliding track." />
        <div className="home-ask-actions">
          <input ref={drawingInput} type="file" multiple hidden accept=".pdf,.dxf,.dwg,.step,.stp,.png,.jpg,.jpeg,.csv,.xlsx" onChange={picked('drawing')} />
          <input ref={photoInput} type="file" multiple hidden accept="image/*" onChange={picked('idea')} />
          <button type="button" className="home-ask-attach" onClick={() => drawingInput.current?.click()}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6" /></svg>
            Attach a drawing
          </button>
          <button type="button" className="home-ask-attach" onClick={() => photoInput.current?.click()}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><rect x="3" y="6" width="18" height="14" rx="2" /><circle cx="12" cy="13" r="3.5" /><path d="M8 6l1.5-2h5L16 6" /></svg>
            Add a photo
          </button>
          <button type="submit" className="home-ask-send">{apiUrl ? 'Design and price it' : 'Send my requirement'}</button>
        </div>
      </form>
      <div className="home-examples" aria-label="Examples">
        {examples.map(([label, example]) => <button key={label} type="button" onClick={() => setText(example)}>{label}</button>)}
      </div>
    </>
  );
}
