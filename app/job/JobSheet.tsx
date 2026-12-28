'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ForWorkshop } from '../../server/src/parts';
import { stuff } from '../lib/draw/stuff';
import { checkName, outBy, unitOf } from '../lib/record';
import { Field } from '../request/parts';
import { ask, nameHere, nameIs, spaced, useHash, why } from '../record/ask';
import SheetForm from '../record/SheetForm';

type Part = ForWorkshop['parts'][number];
type Draft = { sheets: string[]; set: string; got: Record<string, string>; note: string };
const done = (part: Part) => part.state === 'made' || part.state === 'passed';
const state = { todo: '', made: 'Made, we are checking it', passed: 'Passed', again: 'Make it again' };

// What the workshop has in its hand: one job, one part after another, and a box for each measurement.
export default function JobSheet() {
  const key = useHash();
  const [job, setJob] = useState<ForWorkshop | null>(null);
  const [wrong, setWrong] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [name, setName] = useState('');
  const load = useCallback(async () => {
    if (!key) { if (key === '') setWrong('Open this page from the link we sent you.'); return; }
    try { const got = await ask<ForWorkshop>(`/job/${encodeURIComponent(key)}`); setJob(got); setWrong(''); return got; } catch (error) { setWrong(why(error)); return null; }
  }, [key]);
  useEffect(() => { void Promise.resolve().then(async () => { setName(nameHere()); const got = await load(); if (got) setOpen(got.parts.find((part) => !done(part))?.code ?? null); }); }, [load]);

  if (!job) return <main className="page record"><h1>Job sheet</h1><p role={wrong ? 'alert' : 'status'}>{wrong || 'Opening it'}</p>{wrong && key && <button type="button" className="secondary-button" onClick={() => void load()}>Try again</button>}</main>;
  const left = job.parts.filter((part) => !done(part)).length;
  return (
    <main className="page record">
      <h1>{job.title}</h1>
      <p className="record-about">{job.ref}, {left ? `${left} of ${job.parts.length} to make` : 'all made. Thank you.'}</p>
      {job.design && <p><a href={`/draw/#${job.design}&can=look`} target="_blank" rel="noreferrer">Open the drawing</a></p>}
      <div className="record-who"><Field label="Your name"><input autoComplete="name" value={name} maxLength={40} onChange={(event) => { setName(event.target.value); nameIs(event.target.value.trim()); }} /></Field></div>
      <ul className="record-list">
        {job.parts.map((part) => (
          <li key={part.code} className={`is-${part.state}`}>
            <button type="button" className="record-line" aria-expanded={open === part.code} onClick={() => setOpen(open === part.code ? null : part.code)}><strong>{part.n > 1 ? `${part.n} x ` : ''}{part.name}</strong><span>{part.size}</span><b>{state[part.state]}</b></button>
            {open === part.code && <Make key={part.code + part.state} job={job} part={part} name={name} link={key!} onDone={async () => { const got = await load(); if (got) setOpen(got.parts.find((one) => !done(one))?.code ?? null); }} onSheet={load} />}
          </li>
        ))}
      </ul>
    </main>
  );
}

function Make({ job, part, name, link, onDone, onSheet }: { job: ForWorkshop; part: Part; name: string; link: string; onDone: () => Promise<void>; onSheet: () => Promise<unknown> }) {
  const store = `qutlas-job-${part.code}`;
  const [draft, setDraft] = useState<Draft>(() => {
    const start: Draft = { sheets: part.sheets, set: part.set === null ? '' : String(part.set), got: Object.fromEntries(Object.entries(part.got).map(([key, n]) => [key, String(n)])), note: '' };
    try { return { ...start, ...(JSON.parse(window.localStorage.getItem(store) ?? 'null') as Draft | null) }; } catch { return start; }
  });
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState('');
  const [adding, setAdding] = useState(false);
  // Kept on this phone until it is sent, so a dropped line loses nothing.
  const set = (change: Partial<Draft>) => { const next = { ...draft, ...change }; setDraft(next); try { window.localStorage.setItem(store, JSON.stringify(next)); } catch { /* it is still on the screen */ } };
  const sheets = job.sheets.filter((one) => one.material === part.material && (!part.t || Math.abs(one.t - part.t) < 0.26 || part.t > 60));
  const rest = part.checks.length ? [] : job.parts.filter((one) => one !== part && !done(one) && !one.checks.length && one.material === part.material && one.t === part.t);
  const got = Object.fromEntries(part.checks.map((one) => [one.key, draft.got[one.key]?.trim() ? Number(draft.got[one.key]) : NaN]));
  const send = async (codes: string[]) => {
    setBusy(true); setWrong('');
    try {
      for (const code of codes) await ask(`/job/${link}/parts/${code}`, { by: name, sheets: draft.sheets, set: draft.set.trim() ? Number(draft.set) : null, got, note: draft.note });
      try { window.localStorage.removeItem(store); } catch { /* nothing to clear */ }
      await onDone();
    } catch (error) { setWrong(why(error)); setBusy(false); }
  };
  if (part.state === 'passed') return <div className="record-body"><p>Write <strong className="record-code">{spaced(part.code)}</strong> on it.</p></div>;
  return (
    <div className="record-body">
      {part.state === 'again' && <p className="ask-error">{part.note || 'It did not pass. Make it again.'}</p>}
      {part.steps.length > 0 && <p>{part.steps.join(', then ').replace(/, then (\w)/g, (_, letter: string) => `, then ${letter.toLowerCase()}`)}.</p>}
      {part.press && <p className="record-press"><strong>Set the press to {part.press.set}°</strong><span>{part.press.from ? `Learned from ${part.press.from} ${part.press.from === 1 ? 'bend' : 'bends'} in this sheet` : 'A first guess, until this sheet has been bent and measured'}</span></p>}
      <fieldset className="record-pick"><legend>Which {stuff[part.material].name.toLowerCase()} did it come from?</legend>
        <div>{sheets.map((one) => <button key={one.id} type="button" aria-pressed={draft.sheets.includes(one.id)} onClick={() => set({ sheets: draft.sheets.includes(one.id) ? draft.sheets.filter((id) => id !== one.id) : [...draft.sheets, one.id] })}>{one.id}</button>)}
          <button type="button" className="is-new" aria-expanded={adding} onClick={() => setAdding(!adding)}>One not listed</button></div>
      </fieldset>
      {adding && <SheetForm materials={[part.material]} start={part} onAdd={async (sheet) => { const { ids } = await ask<{ ids: string[] }>(`/job/${link}/sheets`, { ...sheet, by: name }); set({ sheets: [...draft.sheets, ids[0]] }); await onSheet(); return ids; }} />}
      <form className="record-form" onSubmit={(event) => { event.preventDefault(); void send([part.code]); }}>
        {(part.checks.length > 0 || part.press) && <div className="ask-row">
          {part.press && <Field label="Press was set to" unit="°"><input inputMode="decimal" value={draft.set} placeholder={String(part.press.set)} onChange={(event) => set({ set: event.target.value })} required /></Field>}
          {part.checks.map((one) => { const out = Number.isFinite(got[one.key]) ? outBy(one, got) : null; return (
            <div key={one.key}><Field label={`${checkName(one.key, part.checks)}, should be ${one.want}${one.key === 'curve' ? ' or less' : ''}`} unit={unitOf(one.key)}><input inputMode="decimal" value={draft.got[one.key] ?? ''} onChange={(event) => set({ got: { ...draft.got, [one.key]: event.target.value } })} required /></Field>
              {out ? <p className="ask-error">{Math.abs(out)}{unitOf(one.key)} {out > 0 ? 'over' : 'under'}</p> : null}</div>
          ); })}
        </div>}
        <Field label="Anything we should know" optional><input value={draft.note} maxLength={200} onChange={(event) => set({ note: event.target.value })} /></Field>
        <p>Write <strong className="record-code">{spaced(part.code)}</strong> on it.</p>
        <div className="record-acts">
          <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Sending' : part.n > 1 ? `All ${part.n} made` : 'Made'}</button>
          {rest.length > 0 && <button type="button" className="secondary-button" disabled={busy} onClick={() => void send([part.code, ...rest.map((one) => one.code)])}>This and {rest.length} more like it</button>}
        </div>
        {wrong && <p className="ask-error" role="alert">{wrong}</p>}
      </form>
    </div>
  );
}
