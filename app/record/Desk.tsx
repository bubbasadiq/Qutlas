'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Desk as Record_ } from '../../server/src/parts';
import { handPlan, plansIn } from '../lib/draw/parts';
import { stuff, type Stuff } from '../lib/draw/stuff';
import { checkName, outBy, pressTo, thinBy, unitOf, type Part, type Plan, type Sheet } from '../lib/record';
import { makeReference } from '../lib/reference';
import type { CutLine } from '../lib/steel';
import { Field } from '../request/parts';
import { ask, day, nameHere, nameIs, Refused, spaced, useHash, why } from './ask';
import SheetForm from './SheetForm';

type Waiting = { ref: string; kind: string; name: string; at: number; about: string };
type All = Record_ & { orders: Waiting[] };
type Order = { ref: string; state: string; name: string; email: string; text: string; lines: CutLine[] | null; summary: string };
const tabs = { jobs: 'Jobs', sheets: 'Sheets', known: 'What we know' } as const;
const states: Record<Part['state'], string> = { todo: 'To make', made: 'Check it', passed: 'Passed', again: 'Being made again' };
const sheetStates: Record<Sheet['state'], string> = { waiting: 'Check it', passed: 'Ready to use', failed: 'Do not use', gone: 'Used up' };
const everyStuff = Object.keys(stuff) as Stuff[];

// Ours: what is being made, what it is made from, and what has been learned.
export default function Desk() {
  const hash = useHash();
  const [all, setAll] = useState<All | null>(null);
  const [out, setOut] = useState(false); // not signed in
  const [wrong, setWrong] = useState('');
  const [tab, setTab] = useState<keyof typeof tabs>('jobs');
  const [who, setWho] = useState('');
  const load = useCallback(async () => {
    try { setAll(await ask<All>(`/record?who=${encodeURIComponent(nameHere())}`)); setOut(false); setWrong(''); } catch (error) { if (error instanceof Refused && error.status === 401) setOut(true); else setWrong(why(error)); }
  }, []);
  useEffect(() => { void Promise.resolve().then(() => { setWho(nameHere()); return load(); }); }, [load]);
  // Everything that changes the record is done under a name, then read back.
  const act = async (path: string, body: Record<string, unknown> = {}) => { setWrong(''); try { const said = await ask<Record<string, unknown>>(path, { ...body, by: who }); await load(); return said; } catch (error) { setWrong(why(error)); return null; } };

  if (out) return <SignIn onIn={load} />;
  if (!all) return <main className="page record"><h1>Parts and sheets</h1><p role={wrong ? 'alert' : 'status'}>{wrong || 'Opening it'}</p></main>;
  const checks = { jobs: all.jobs.flatMap((job) => job.parts).filter((part) => part.state === 'made').length, sheets: all.sheets.filter((one) => one.state === 'waiting').length, known: 0 };
  return (
    <main className="page record">
      <h1>Parts and sheets</h1>
      <div className="record-bar">
        <div className="record-tabs" role="group" aria-label="Show">{(Object.keys(tabs) as (keyof typeof tabs)[]).map((key) => <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>{tabs[key]}{checks[key] ? <i>{checks[key]}</i> : null}</button>)}</div>
        <Field label="Your name"><input autoComplete="name" value={who} maxLength={40} onChange={(event) => { setWho(event.target.value); nameIs(event.target.value.trim()); }} /></Field>
      </div>
      {wrong && <p className="ask-error" role="alert">{wrong}</p>}
      {tab === 'jobs' && <Jobs all={all} act={act} asked={hash ?? ''} />}
      {tab === 'sheets' && <Sheets all={all} act={act} who={who} onAdded={load} />}
      {tab === 'known' && <Known all={all} who={who} />}
    </main>
  );
}
type Act = (path: string, body?: Record<string, unknown>) => Promise<Record<string, unknown> | null>;

function SignIn({ onIn }: { onIn: () => void }) {
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState('');
  const go = async (path: string, body: object, then: () => void) => { setWrong(''); try { await ask(path, body); then(); } catch (error) { setWrong(why(error)); if (path.endsWith('code')) setSent(true); } };
  return (
    <main className="page record">
      <h1>Parts and sheets</h1>
      {sent
        ? <form className="record-form record-find" onSubmit={(event) => { event.preventDefault(); void go('/record/in', { code }, onIn); }}><Field label="Code from the orders inbox"><input inputMode="numeric" autoComplete="one-time-code" autoFocus value={code} onChange={(event) => setCode(event.target.value)} required /></Field><button type="submit" className="primary-button">Open</button></form>
        : <button type="button" className="primary-button" onClick={() => void go('/record/code', {}, () => setSent(true))}>Send a code to the orders inbox</button>}
      {wrong && <p className="ask-error" role="alert">{wrong}</p>}
    </main>
  );
}

function Jobs({ all, act, asked }: { all: All; act: Act; asked: string }) {
  const [making, setMaking] = useState<string | null>(() => (all.orders.some((one) => one.ref === asked) ? asked : null));
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState<string | null>(() => (all.jobs.some((job) => job.ref === asked) ? asked : all.jobs.find((job) => job.parts.some((part) => part.state === 'made'))?.ref ?? null));
  return <>
    {all.orders.length > 0 && <section><h2>Ready to make</h2><ul className="record-list">{all.orders.map((one) => (
      <li key={one.ref}><button type="button" className="record-line" aria-expanded={making === one.ref} onClick={() => setMaking(making === one.ref ? null : one.ref)}><strong>{one.name || one.ref}</strong><span>{one.about}</span><b>{one.kind === 'order' ? 'Paid' : 'Request'}</b></button>
        {making === one.ref && <Start order={one.ref} act={act} onDone={() => { setMaking(null); setOpen(one.ref); }} />}</li>
    ))}</ul></section>}
    <section><h2>Being made</h2>
      {all.jobs.length === 0 && <p>Nothing yet.</p>}
      <ul className="record-list">{all.jobs.map((job) => { const passed = job.parts.filter((part) => part.state === 'passed').length; const look = job.parts.some((part) => part.state === 'made'); return (
        <li key={job.ref} className={job.state === 'closed' ? 'is-passed' : look ? 'is-made' : ''}><button type="button" className="record-line" aria-expanded={open === job.ref} onClick={() => setOpen(open === job.ref ? null : job.ref)}><strong>{job.title}</strong><span>{[job.name, job.ref].filter(Boolean).join(', ')}</span><b>{job.state === 'closed' ? 'Finished' : `${passed} of ${job.parts.length} passed`}</b></button>
          {open === job.ref && <Job job={job} act={act} done={passed === job.parts.length} />}</li>
      ); })}</ul>
    </section>
    {more ? <section><h2>Something else to make</h2><Start act={act} onDone={() => setMore(false)} /></section> : <button type="button" className="secondary-button" onClick={() => setMore(true)}>Make something else</button>}
  </>;
}

// An order's parts, worked out from its drawing and its cut list, looked over before they are kept.
function Start({ order, act, onDone }: { order?: string; act: Act; onDone: () => void }) {
  const [from, setFrom] = useState<Order | null>(null);
  const [link, setLink] = useState('');
  const [person, setPerson] = useState({ name: '', email: '' });
  const [byHand, setByHand] = useState<Plan[]>([]);
  const [wrong, setWrong] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!order) return; let gone = false; ask<Order>(`/record/orders/${order}`).then((got) => { if (!gone) setFrom(got); }, (error) => { if (!gone) setWrong(why(error)); }); return () => { gone = true; }; }, [order]);
  if (order && !from) return <div className="record-body"><p role="status">{wrong || 'Reading it'}</p></div>;
  const read = plansIn(`${from?.text ?? ''}\n${link}`, from?.lines ?? null);
  const { design } = read;
  const plans = [...read.plans, ...byHand];
  const title = read.plans.length ? read.title : byHand.map((one) => one.name).slice(0, 3).join(', ');
  const start = async () => { setBusy(true); const done = await act('/record/jobs', { ref: order ?? makeReference('QJ'), title, design, plans, name: person.name, email: person.email }); setBusy(false); if (done) { setLink(''); setByHand([]); setPerson({ name: '', email: '' }); onDone(); } };
  return (
    <form className="record-form record-body" onSubmit={(event) => { event.preventDefault(); void start(); }}>
      {from && !read.plans.length && <pre className="record-words">{from.summary}</pre>}
      {(!read.plans.length || link || !order) && <Field label="Link to the drawing"><input value={link} onChange={(event) => setLink(event.target.value)} /></Field>}
      {!order && <div className="ask-row"><Field label="Who it is for" optional><input value={person.name} onChange={(event) => setPerson({ ...person, name: event.target.value })} /></Field><Field label="Their email" optional><input type="email" value={person.email} onChange={(event) => setPerson({ ...person, email: event.target.value })} /></Field></div>}
      {link && !read.plans.length && <p className="ask-error">That link does not hold a drawing.</p>}
      {(!read.plans.length || byHand.length > 0) && <ByHand onAdd={(plan) => setByHand([...byHand, plan])} />}
      {plans.length > 0 && <><Plans plans={plans} /><button type="submit" className="primary-button" disabled={busy}>{busy ? 'Starting' : 'Start the job'}</button></>}
    </form>
  );
}
// A part nobody drew: a worktop, a board cut to size, anything sent as words or a photo.
function ByHand({ onAdd }: { onAdd: (plan: Plan) => void }) {
  const none = { name: '', material: 'hardwood' as Stuff, n: '1', width: '', height: '', t: '' };
  const [now, setNow] = useState(none);
  const set = (change: Partial<typeof now>) => setNow({ ...now, ...change });
  const [w, h, t, n] = [now.width, now.height, now.t, now.n].map(Number);
  const good = now.name.trim() && w > 0 && h > 0 && t > 0 && n >= 1;
  return (
    <fieldset className="record-form"><legend className="sr-only">A part with no drawing</legend>
      <div className="ask-row">
        <Field label="Part"><input value={now.name} maxLength={80} placeholder="Worktop" onChange={(event) => set({ name: event.target.value })} /></Field>
        <Field label="Material"><select value={now.material} onChange={(event) => set({ material: event.target.value as Stuff })}>{everyStuff.map((id) => <option key={id} value={id}>{stuff[id].name}</option>)}</select></Field>
        <Field label="Width" unit="mm"><input inputMode="decimal" value={now.width} onChange={(event) => set({ width: event.target.value })} /></Field>
        <Field label="Height" unit="mm"><input inputMode="decimal" value={now.height} onChange={(event) => set({ height: event.target.value })} /></Field>
        <Field label="Thickness" unit="mm"><input inputMode="decimal" value={now.t} onChange={(event) => set({ t: event.target.value })} /></Field>
        <Field label="How many"><input inputMode="numeric" value={now.n} onChange={(event) => set({ n: event.target.value })} /></Field>
      </div>
      <button type="button" className="secondary-button" disabled={!good} onClick={() => { onAdd(handPlan(now.name.trim(), now.material, w, h, t, Math.round(n))); setNow({ ...none, material: now.material }); }}>Add this part</button>
    </fieldset>
  );
}
const Plans = ({ plans }: { plans: Plan[] }) => <ul className="record-plans">{plans.map((plan, i) => <li key={i}><strong>{plan.n} x {plan.name}</strong><span>{plan.size}</span></li>)}</ul>;

function Job({ job, act, done }: { job: All['jobs'][number]; act: Act; done: boolean }) {
  const [said, setSaid] = useState('');
  const link = (path: string) => `${window.location.origin}/${path}`;
  const copy = async (text: string, words: string) => { try { await navigator.clipboard.writeText(text); setSaid(words); } catch { setSaid(text); } };
  const workshop = link(`job/#${job.key}`);
  return (
    <div className="record-body">
      <div className="record-acts">
        {job.state === 'open' && <><button type="button" className="secondary-button" onClick={() => void copy(workshop, 'Copied. Send it to the workshop.')}>Copy the workshop link</button>
          <a className="secondary-button" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${job.title}, ${job.ref}\n${workshop}`)}`}>Send it on WhatsApp</a></>}
        <button type="button" className="text-button" onClick={() => void copy(link(`part/#${job.view}`), 'Copied. Send it to the customer.')}>Copy the customer’s link</button>
        {job.design && <a className="text-button" href={`/draw/#${job.design}&can=look`} target="_blank" rel="noreferrer">Open the drawing</a>}
        {job.state === 'open' && <button type="button" className="text-button" onClick={() => void act(`/record/jobs/${job.ref}/link`).then((ok) => ok && setSaid('The old link has stopped. Copy the new one.'))}>Stop the old link</button>}
      </div>
      {said && <p className="record-said" role="status">{said}</p>}
      <ul className="record-parts">{job.parts.map((part) => <PartRow key={part.code + part.state + part.tries} part={part} act={act} />)}</ul>
      {done && job.state === 'open' && <button type="button" className="primary-button" onClick={() => void act(`/record/jobs/${job.ref}/close`)}>{job.email ? 'Finish, and tell the customer' : 'Finish'}</button>}
    </div>
  );
}
function PartRow({ part, act }: { part: Part; act: Act }) {
  const [back, setBack] = useState<string | null>(null);
  const made = part.state === 'made' || part.state === 'passed';
  return (
    <li className={`is-${part.state}`}>
      <div className="record-line"><strong>{part.n > 1 ? `${part.n} x ` : ''}{part.name}</strong><span>{part.size}</span><b>{states[part.state]}</b></div>
      {made && <p className="record-got">{part.checks.map((one) => { const out = outBy(one, part.got); return <span key={one.key} className={out ? 'is-out' : ''}>{checkName(one.key, part.checks)} {part.got[one.key]}{unitOf(one.key)}{out ? `, should be ${one.want}` : ''}</span>; })}{part.set !== null && <span>Press at {part.set}°</span>}<span>From {part.sheets.join(', ')}</span><span>{part.maker}, {day(part.made)}</span><span className="record-code">{spaced(part.code)}</span></p>}
      {part.note && part.state !== 'passed' && <p className="record-note">{part.note}</p>}
      {part.state === 'made' && (back === null
        ? <div className="record-acts"><button type="button" className="secondary-button" onClick={() => void act(`/record/parts/${part.code}`, { passed: true })}>Pass it</button><button type="button" className="text-button" onClick={() => setBack('')}>Make it again</button></div>
        : <form className="record-form" onSubmit={(event) => { event.preventDefault(); void act(`/record/parts/${part.code}`, { passed: false, note: back }); }}><Field label="What is wrong with it"><input autoFocus value={back} maxLength={200} onChange={(event) => setBack(event.target.value)} required /></Field><div className="record-acts"><button type="submit" className="secondary-button">Send it back</button><button type="button" className="text-button" onClick={() => setBack(null)}>Leave it</button></div></form>)}
    </li>
  );
}

function Sheets({ all, act, who, onAdded }: { all: All; act: Act; who: string; onAdded: () => Promise<void> }) {
  return <>
    <section><h2>Something came in</h2><SheetForm materials={everyStuff} onAdd={async (sheet) => { const { ids } = await ask<{ ids: string[] }>('/record/sheets', { ...sheet, by: who }); await onAdded(); return ids; }} /></section>
    <section><h2>Here now</h2>
      {all.sheets.length === 0 && <p>Nothing yet.</p>}
      <ul className="record-list">{[...all.sheets].sort((a, b) => Number(b.state === 'waiting') - Number(a.state === 'waiting') || Number(a.state === 'gone') - Number(b.state === 'gone')).map((one) => (
        <li key={one.id} className={`is-${one.state === 'waiting' ? 'made' : one.state}`}>
          <div className="record-line"><strong className="record-code">{one.id}</strong><span>{stuff[one.material].name}, sold as {one.t}mm, measures {one.got}mm{one.size && `, ${one.size}`}{one.supplier && `, from ${one.supplier}`}{one.mark && `, marked ${one.mark}`}. {one.by}, {day(one.at)}</span><b>{sheetStates[one.state]}</b></div>
          {thinBy(one) > 0 && <p className="record-note">{thinBy(one)}mm thinner than it was sold as. Parts from it will be weaker.</p>}
          {one.state === 'waiting' && <div className="record-acts"><button type="button" className="secondary-button" onClick={() => void act(`/record/sheets/${one.id}`, { state: 'passed' })}>Pass it</button><button type="button" className="text-button" onClick={() => void act(`/record/sheets/${one.id}`, { state: 'failed' })}>Turn it away</button></div>}
          {one.state === 'passed' && <div className="record-acts"><button type="button" className="text-button" onClick={() => void act(`/record/sheets/${one.id}`, { state: 'gone' })}>Used up</button></div>}
        </li>
      ))}</ul></section>
  </>;
}

function Known({ all, who }: { all: All; who: string }) {
  const { totals, learned } = all;
  const [wrong, setWrong] = useState('');
  const bends = Object.entries(learned.bends).map(([key, { n }]) => { const [material, t] = key.split('|') as [Stuff, string]; return { key, name: `${stuff[material].name}, ${t}mm`, n, set: pressTo(material, Number(t), 90, learned)!.set }; }).sort((a, b) => b.n - a.n);
  const curves = Object.entries(learned.curves ?? {}).map(([key, { n, sum }]) => { const [material, t] = key.split('|') as [Stuff, string]; return { key, name: `${stuff[material].name}, ${t}mm`, n, by: Math.round((sum / n) * 100) }; }).sort((a, b) => b.n - a.n);
  const hards = Object.entries(learned.hards ?? {}).map(([id, { n, sum }]) => ({ id, n, by: Math.round((sum / n) * 100) })).sort((a, b) => b.n - a.n);
  const cuts = Object.entries(learned.sizes).map(([key, { n, sum }]) => { const [material, what] = key.split('|') as [Stuff, string]; return { key, name: `${stuff[material].name}, ${what === 'hole' ? 'holes' : 'sizes'}`, n, by: Math.round((sum / n) * 10) / 10 }; }).sort((a, b) => b.n - a.n);
  const download = async () => {
    try {
      const { rows } = await ask<{ rows: (string | number)[][] }>(`/record/everything?who=${encodeURIComponent(who)}`);
      const cell = (value: string | number) => { const text = String(value); return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`; };
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([`\ufeff${rows.map((row) => row.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv' }));
      link.download = 'Qutlas part record.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    } catch (error) { setWrong(why(error)); }
  };
  return <>
    <section><h2>So far</h2><dl className="record-facts">
      <div><dt>Jobs finished</dt><dd>{totals.whole} of {totals.jobs}</dd></div><div><dt>Parts measured</dt><dd>{totals.measured} of {totals.parts}</dd></div><div><dt>Made again</dt><dd>{totals.again}</dd></div>
      {totals.first !== null && totals.latest !== null && <div><dt>Our bend advice, out by</dt><dd>{totals.first}° at first, {totals.latest}° now</dd></div>}
    </dl></section>
    <section><h2>Bending to 90°</h2>{bends.length ? <ul className="record-plans">{bends.map((one) => <li key={one.key}><strong>{one.name}</strong><span>Set the press to {one.set}°, from {one.n} {one.n === 1 ? 'bend' : 'bends'}</span></li>)}</ul> : <p>Nothing has been bent and measured yet.</p>}</section>
    <section><h2>Curved boards</h2>{curves.length ? <ul className="record-plans">{curves.map((one) => <li key={one.key}><strong>{one.name}</strong><span>Reached {one.by}% of the size we said, from {one.n} measured</span></li>)}</ul> : <p>None has been bent and measured yet.</p>}</section>
    <section><h2>Programmed steel</h2>{hards.length ? <ul className="record-plans">{hards.map((one) => <li key={one.id}><strong>{one.id}</strong><span>Reached {one.by}% of the hardness we said, from {one.n} measured</span></li>)}</ul> : <p>None has been hardened and measured yet.</p>}</section>
    <section><h2>Cutting</h2>{cuts.length ? <ul className="record-plans">{cuts.map((one) => <li key={one.key}><strong>{one.name}</strong><span>{one.by ? `${Math.abs(one.by)}mm ${one.by > 0 ? 'over' : 'under'} on average` : 'True on average'}, from {one.n} measured</span></li>)}</ul> : <p>Nothing has been cut and measured yet.</p>}</section>
    <section><h2>Who looked, and what was done</h2><ul className="record-plans">{all.log.map((one, i) => <li key={i}><strong>{one.who}</strong><span>{one.what}{one.id && ` ${one.id}`}, {day(one.at)}</span></li>)}</ul></section>
    <button type="button" className="secondary-button" onClick={() => void download()}>Download everything</button>{wrong && <p className="ask-error" role="alert">{wrong}</p>}
  </>;
}
