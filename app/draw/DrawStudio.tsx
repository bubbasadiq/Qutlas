'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { keepWaiting, roomForLinks, waiting, without } from '../lib/draw/basket';
import { pictureArt, viewArt, viewSize, type View } from '../lib/draw/art';
import { mixing, choices, stuff, thickOf, type Group } from '../lib/draw/stuff';
import { ownLane, swapped, changedFrame, doubled, hasEdits, itemOf, itemRect, nameOf, resize, stretch } from '../lib/draw/edit';
import { cuttingFile, cutListCsv, drawingPages, flatPieces, pdf } from '../lib/draw/files';
import { approved, designOf, fits, fromQuery, makeable, rounded, toQuery } from '../lib/draw/link';
import { flatten, type Flat } from '../lib/draw/flat';
import { crowded, draw, findModel, models, settle, startSizes, type Drawing, type Edits, type Item, type Model, type Param } from '../lib/draw/models';
import { readRequest, type Spec } from '../lib/draw/read';
import { mergeNotes, newKey, nowAt, printOf, whenWas, type Note } from '../lib/draw/review';
import { all, drop, find, fromFile, iAm, keep, keepVersion as keepHere, me, restore, toFile, type Saved } from '../lib/draw/shelf';
import { hasStep, stepFile } from '../lib/draw/step';
import { holds, strongEnough, type Holds } from '../lib/draw/strength';
import { routeBrief } from '../lib/route-brief';
import { formatDay, formatNaira, lineErrors, quoteOrder, type CutLine, type OrderOptions } from '../lib/steel';
import { canOrder } from '../lib/steel-order';
import RequestForm from '../request/RequestForm';
import { Field } from '../request/parts';
import { liveUrl, putOnline, refresh, specOf, titleOf, unsent, useAccount, type Listed } from './account';
import Comments, { type Pin } from './Comments';
import Crew from './Crew';
import Dialog from './Dialog';
import Editor, { type ToolName, type Underlay } from './Editor';
import { pngOf, stlOf } from './exports';
import { loadKernel, type Fit } from '../lib/draw/kernel';
import { askKernel } from './ask-kernel';
import CheckFile from './CheckFile';
import HoleEditor from './HoleEditor';
import Icon from './Icon';
import Inspect from './Inspect';
import { Live } from './live';
import Materials, { weightOf } from './Materials';
import Menu from './Menu';
import Model3D, { type Slice } from './Model3D';
import OwnShape from './OwnShape';
import Net from './Net';
import Picture from './Picture';
import Pieces from './Pieces';
import Plan from './Plan';
import { save } from './save';
import Share, { type Can } from './Share';
import Shortcuts from './Shortcuts';
import Versions from './Versions';
import Yours from './Yours';

const CUT_LIST = 'qutlas-steel-cut-list';
const tabs = ['3D', 'Edit', 'Drawing', 'Cut list'] as const;
const shelfOrder = ['table', 'gate', 'bed', 'cabinet', 'tank', 'bracket', 'rack', 'guard', 'solar', 'plate', 'railing', 'box', 'frame', 'channel'];
const never = () => () => {};

type State = { spec: Spec | null; notes: string[]; hint: string; asked: string; turn?: number; mark?: number }; // notes: asked for, but not in the drawing. hint: about the last change. asked: everything said, for the team. turn, mark: where this stands beside what others are doing, see Together
const empty: State = { spec: null, notes: [], hint: '', asked: '' };
const drawn = (reading: Extract<ReturnType<typeof readRequest>, { kind: 'drawn' }>, before: State, said: string): State => {
  const same = before.spec?.model === reading.spec.model;
  // Changing a drawing by words keeps what belongs to it. Something new starts clean.
  const own = same ? { id: before.spec!.id, name: before.spec!.name, notes: before.spec!.notes, locked: before.spec!.locked, ok: before.spec!.ok } : { id: newKey() };
  return { spec: { ...reading.spec, ...own }, hint: limitedTo(reading.limited), notes: [...new Set([...(same ? before.notes : []), ...reading.notes])], asked: same && before.asked ? `${before.asked}. ${said}` : said };
};

// What the address holds, met with what this device already has of the same drawing.
type Where = { room: string; key?: string; base: Flat | null }; // a drawing kept online
type Arrival = { state: State; can: Can; old?: { name: string; link: string }; where?: Where };
function whereOf(one: Saved | undefined, room: string, key?: string): Arrival {
  const spec = one ? specOf(one.link) : null;
  return { state: { ...empty, spec: spec && { ...spec, id: one!.id } }, can: one?.can === 'look' || one?.can === 'note' ? one.can : 'change', where: { room, key: key ?? one?.live?.key, base: spec && (one!.live?.base ?? flatten({ ...spec, id: one!.id })) } };
}
function arrive(text: string): Arrival {
  const query = new URLSearchParams(text);
  const [room, key] = (query.get('live') ?? '').split('.');
  if (liveUrl && /^[0-9a-f]{64}$/.test(room)) return whereOf(all().find((one) => one.live?.room === room), room, key || undefined);
  const spec = fromQuery(query);
  if (!spec) return { state: empty, can: 'change' };
  const from = (query.get('from') ?? '').replace(/[^\p{L}\p{N} .'-]/gu, '').slice(0, 40);
  const asked: Can = query.get('can') === 'look' ? 'look' : query.get('can') === 'note' ? 'note' : 'change';
  const entry = find(spec.id);
  const mine = entry && fromQuery(new URLSearchParams(entry.link));
  const whose = { ...spec, id: spec.id ?? newKey() };
  if (!entry || !mine) return { state: { ...empty, spec: whose }, can: asked };
  const can = entry.can ? asked : 'change';
  if (toQuery(mine) === toQuery(whose)) return { state: { ...empty, spec: mine }, can };
  const notes = mergeNotes(mine.notes, whose.notes);
  // Something this device has already seen is not a change, so an old link never undoes newer work.
  const seen = !entry.can && [entry.link, ...(entry.versions ?? []).map((one) => one.link)].some((link) => { const one = fromQuery(new URLSearchParams(link)); return one && designOf(one) === designOf(whose); });
  const next: Spec = { ...(seen ? mine : whose), notes: notes.length ? notes : undefined };
  next.ok = [whose.ok, mine.ok].find((ok) => ok && approved({ ...next, ok })) ?? next.ok;
  const news = (next.notes?.length ?? 0) > (mine.notes?.length ?? 0) || JSON.stringify(next.notes) !== JSON.stringify(mine.notes) || (approved(next) && !approved(mine));
  return {
    state: { ...empty, spec: next, hint: !seen && !entry.can ? `${from ? `Changes from ${from}` : 'The changes'} are in. What you had is under Versions.` : news && !entry.can ? `${from ? `Comments from ${from}` : 'The comments'} are in.` : '' },
    can, ...(!seen && !entry.can ? { old: { name: `Before ${from || 'it came back'}`, link: entry.link } } : {}),
  };
}
const addressNow = () => (typeof window === 'undefined' ? '' : (/part=|live=/.test(window.location.hash) ? window.location.hash : window.location.search).slice(1));

export default function DrawStudio() {
  const params = useSearchParams();
  const [brief] = useState(() => params.get('brief') ?? '');
  const [first] = useState(() => (brief ? readRequest(brief) : null));
  const [came] = useState<Arrival>(() => (first?.kind === 'drawn' ? { state: drawn(first, empty, brief), can: 'change' } : arrive(addressNow())));
  const [state, setState] = useState<State>(came.state);
  const [can, setCan] = useState<Can>(came.can);
  const [kept, setKept] = useState(Boolean(came.state.spec && first?.kind !== 'drawn')); // worth saving: opened from somewhere, or changed
  const [full, setFull] = useState(false); // this device has no room, or does not allow saving
  const [past, setPast] = useState<State[]>([]);
  const [ahead, setAhead] = useState<State[]>([]);
  const [text, setText] = useState(first && first.kind !== 'drawn' ? brief : '');
  const [lost, setLost] = useState(first?.kind === 'unknown' ? brief : '');
  const [own, setOwn] = useState(false);
  const [wrong, setWrong] = useState('');
  const [checking, setChecking] = useState<File | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const { spec, notes, hint, asked } = state;
  const account = useAccount();
  const [where, setWhere] = useState<Where | undefined>(came.where);
  const [live, setLive] = useState<Live | null>(null);
  const [named, setNamed] = useState(() => Boolean(me()));
  const nameless = Boolean(where?.key && !named && !account);
  const latestId = useRef<string | undefined>(undefined);
  useEffect(() => { latestId.current = spec?.id; });
  useEffect(() => { void refresh(); }, []);
  useEffect(() => {
    if (!where || nameless) return;
    ownLane();
    const one = new Live(where.room, where.key, me(), where.base, {
      change: (bring, turn, can) => { setState((now) => ({ ...now, spec: bring(now.spec), turn })); setCan(can); setKept(true); },
      // Shut out, or deleted: what is on screen stays, as this person's own.
      end: (why) => {
        const old = all().find((entry) => entry.live?.room === where.room);
        if (old) drop(old.id);
        setWhere(undefined);
        setCan('change');
        setState((now) => (now.spec ? { ...now, spec: { ...now.spec, id: newKey() } } : now));
        setWrong(latestId.current ? `${why === 'deleted' ? 'This drawing was deleted' : 'You are no longer on this drawing'}. What you see is your own copy.` : why === 'deleted' ? 'That drawing was deleted.' : 'That link does not work any more. Ask for a new one.');
      },
      refused: () => setState((now) => ({ ...now, hint: 'That change could not be saved.' })),
      card: (now) => `${titleOf(now)}\n${toQuery({ ...now, notes: undefined, locked: undefined })}`,
    });
    setLive(one);
    return () => { one.stop(); setLive(null); };
  }, [where, nameless]);
  useEffect(() => { if (live && spec) live.have(spec, state.turn ?? 0); }, [live, spec, state.turn]);
  useEffect(() => {
    if (!live) return;
    const touch = () => live.with.touched();
    window.addEventListener('pointerdown', touch, true);
    window.addEventListener('keydown', touch, true);
    return () => { window.removeEventListener('pointerdown', touch, true); window.removeEventListener('keydown', touch, true); };
  }, [live]);
  // Signed in, a drawing worth keeping goes online by itself.
  const going = useRef('');
  useEffect(() => {
    if (!account || where || !kept || can !== 'change' || !spec?.id || (spec.model === 'own' && !spec.edits?.items?.length)) return;
    const timer = window.setTimeout(() => {
      if (going.current === spec.id) return;
      going.current = spec.id!;
      const id = spec.id;
      putOnline(spec, toQuery(spec)).then(({ room, base }) => { if (latestId.current === id) setWhere({ room, base }); }, (error: Error) => { if (!error.message.startsWith('No connection')) setWrong(error.message); }).finally(() => { going.current = ''; });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [account, where, kept, can, spec]);

  useEffect(() => { if (came.old && came.state.spec?.id) keepHere(came.state.spec.id, came.old.name, came.old.link); }, [came]);
  // The address always describes what is on screen, so it can be copied, refreshed or sent. It sits after the #, which browsers keep to themselves however long it gets.
  const latest = useRef('');
  useEffect(() => {
    const save = () => {
      const link = spec ? toQuery(spec) : '';
      latest.current = where ? `live=${where.room}${where.key ? `.${where.key}` : ''}` : link ? `${link}${can === 'change' ? '' : `&can=${can}`}` : '';
      if (addressNow() !== latest.current) try { window.history.replaceState(window.history.state, '', latest.current ? `${window.location.pathname}#${latest.current}` : window.location.pathname); } catch { /* the page works without it */ }
      if (spec?.id && kept && (spec.model !== 'own' || spec.edits?.items?.length)) {
        const old = find(spec.id);
        if (where && old && old.live?.room !== where.room && old.link !== link) keepHere(spec.id, 'Before working together', old.link);
        const base = live?.with.base ?? where?.base;
        setFull(!keep(spec.id, link, can === 'change' ? undefined : can, where && { room: where.room, key: where.key, ...(base && unsent(spec, base) ? { base } : {}) }));
      }
    };
    const timer = setTimeout(save, 250);
    const leave = () => { live?.flush(); save(); };
    window.addEventListener('pagehide', leave);
    return () => { clearTimeout(timer); window.removeEventListener('pagehide', leave); };
  }, [spec, can, kept, where, live]);

  const land = (next: Arrival) => { live?.flush(); setWhere(next.where); if (next.old && next.state.spec?.id) keepHere(next.state.spec.id, next.old.name, next.old.link); setPast([]); setAhead([]); setState(next.state); setCan(next.can); setKept(Boolean(next.state.spec)); setText(''); setLost(''); setWrong(''); setOwn(false); };
  // Another drawing's link pasted into this same tab.
  const landing = useRef(land);
  useEffect(() => { landing.current = land; });
  useEffect(() => { const turn = () => { if (addressNow() && addressNow() !== latest.current) landing.current(arrive(addressNow())); }; window.addEventListener('hashchange', turn); return () => window.removeEventListener('hashchange', turn); }, []);
  // Works again later without the internet.
  useEffect(() => { if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost') && document.querySelector('link[rel="manifest"]')) { navigator.serviceWorker.register('/draw-offline.js', { scope: '/draw/' }).catch(() => { /* online only */ }); void import('three').catch(() => {}); } }, []);

  const fresh = (next: Spec): Spec => ({ ...next, id: newKey(), notes: undefined, ok: undefined });
  const openSaved = (one: Saved) => { if (one.live && liveUrl) { land(whereOf(one, one.live.room)); show(); return; } const got = fromQuery(new URLSearchParams(one.link)); if (got) { land({ state: { ...empty, spec: { ...got, id: one.id } }, can: one.can === 'look' || one.can === 'note' ? one.can : 'change' }); show(); } };
  const openOnline = (one: Listed) => { const here = all().find((entry) => entry.live?.room === one.room); const spec = specOf(one.link); land(whereOf(here ?? (spec?.id && one.link ? { id: spec.id, link: one.link, at: one.at, can: one.can === 'change' ? undefined : one.can } : undefined), one.room)); show(); };
  const copySpec = (one: Spec) => { land({ state: { ...empty, spec: fresh(one) }, can: 'change' }); show(); };
  const openFile = async (file: File) => {
    if (/\.stl$/i.test(file.name)) { setWrong(''); setChecking(file); return; }
    const got = file.size < 5e6 ? fromFile(await file.text().catch(() => '')) : null;
    const next = got && arrive(got.link);
    if (!got || !next?.state.spec) { setWrong('We can open Qutlas drawings and STL files here.'); return; }
    const id = next.state.spec.id!;
    if (!find(id) && got.versions.length) restore({ id, link: got.link, at: nowAt(), versions: got.versions });
    land(next);
    show();
  };

  const marked = (one: State): State => ({ ...one, mark: live?.with.mark() });
  const mark = () => { setPast((list) => [...list.slice(-80), marked(state)]); setAhead([]); };
  const change = (next: State, remember = true) => {
    const count = (one: State) => one.spec?.edits?.items?.length ?? 0;
    if (count(next) > count(state) && !fits(next.spec?.edits)) { setState((now) => ({ ...now, hint: 'That is as many pieces as one drawing can hold.' })); return; }
    if (!makeable(next.spec?.edits)) { setState((now) => ({ ...now, hint: 'That is bigger than we can make.' })); return; }
    setKept(true);
    if (remember) mark();
    const tidy = next.spec?.edits ? { ...next, spec: { ...next.spec, edits: rounded(next.spec.edits) } } : next;
    if (live && spec && tidy.spec && tidy.spec.id === spec.id) { const [from, to] = [spec, tidy.spec]; setState((now) => ({ ...tidy, turn: now.turn, spec: now.spec === from ? to : live.with.put(now.spec ?? from, from, to) })); return; }
    if (where) { live?.flush(); setWhere(undefined); }
    setState(tidy);
  };
  const goBack = (to: State) => {
    const next = carry(live && to.spec && spec && to.spec.id === spec.id ? { ...to, spec: live.with.caughtUp(to.spec, to.mark ?? 0) } : to);
    if (where && next.spec?.id !== spec?.id) { live?.flush(); setWhere(undefined); }
    setState((now) => ({ ...next, turn: now.turn, spec: live && next.spec && spec && now.spec && now.spec !== spec ? live.with.put(now.spec, spec, next.spec) : next.spec }));
  };
  // Going back changes the design. It never takes away what people have written.
  const carry = (to: State): State => (to.spec && spec && to.spec.id === spec.id ? { ...to, spec: { ...to.spec, notes: spec.notes, locked: spec.locked, ok: spec.ok } } : to);
  const undo = () => { if (!past.length || can !== 'change') return; setAhead([marked(state), ...ahead]); goBack(past[past.length - 1]); setPast(past.slice(0, -1)); };
  const redo = () => { if (!ahead.length || can !== 'change') return; setPast([...past, marked(state)]); goBack(ahead[0]); setAhead(ahead.slice(1)); };
  const steps = useRef({ undo, redo });
  useEffect(() => { steps.current = { undo, redo }; });
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || (event.target as Element).closest?.('input,textarea,select')) return;
      const key = event.key.toLowerCase();
      if (key === 'z') { event.preventDefault(); if (event.shiftKey) steps.current.redo(); else steps.current.undo(); } else if (key === 'y') { event.preventDefault(); steps.current.redo(); }
    };
    document.addEventListener('keydown', press);
    return () => document.removeEventListener('keydown', press);
  }, []);
  const blank = (called?: string) => { setCan('change'); change({ ...empty, spec: { id: newKey(), model: 'own', sizes: startSizes(findModel('own')!), units: 1, ...(called ? { name: called.slice(0, 60) } : {}) }, asked: called ?? '' }); setText(''); setLost(''); setOwn(false); show(); };
  const show = () => requestAnimationFrame(() => stage.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  const say = (said: string) => {
    if (!said) return;
    const reading = readRequest(said, spec);
    if (reading.kind === 'drawn') {
      change(drawn(reading, state, said));
      setOwn(false);
      setText('');
      setLost('');
      show();
    } else if (reading.kind === 'unclear') setState((now) => ({ ...now, hint: 'Say what to change, like 200mm taller, or 4 of them.' }));
    else setLost(said);
  };

  return (
    <div className="draw" onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); }} onDrop={(event) => { const file = [...event.dataTransfer.files].find((one) => /\.(qutlas|stl)$/i.test(one.name)); if (file) { event.preventDefault(); void openFile(file); } }}>
      {can !== 'change' && spec ? <div className="draw-ask draw-visitor"><p>{can === 'look' ? 'You are looking at someone\'s drawing.' : 'You can comment on this drawing.'}</p><button type="button" className="secondary-button" onClick={() => copySpec(spec)}>Make my own copy</button></div> : <form className="draw-ask" onSubmit={(event: FormEvent) => { event.preventDefault(); say(text.trim()); }}>
        <label htmlFor="draw-words" className="sr-only">{spec ? 'Say what to change' : 'Describe what you need'}</label>
        <span className="draw-words"><input id="draw-words" value={text} onChange={(event) => setText(event.target.value)} placeholder={spec ? '200mm taller' : 'Table for 200kg'} autoComplete="off" enterKeyHint="go" /><Speak onHeard={(said, done) => { setText(said); if (done) say(said.trim()); }} /></span>
        <button type="submit" className={spec ? 'secondary-button' : 'primary-button'}>{spec ? 'Change it' : 'Draw it'}</button>
        {spec && <button type="button" className="text-button draw-again" onClick={() => { change(empty); setText(''); setLost(''); setCan('change'); }}>Draw something else</button>}
      </form>}

      {lost && <p className="draw-lost" role="status">We cannot draw that from words yet. <button type="button" className="text-button" onClick={() => blank(lost)}>Draw it yourself</button> or <Link href={`${routeBrief(lost)}?brief=${encodeURIComponent(lost)}`}>send it to our team</Link></p>}

      {wrong && <p className="draw-lost" role="alert">{wrong}</p>}
      {checking && <CheckFile file={checking} onClose={() => setChecking(null)} />}

      <div ref={stage} className="draw-stage-top">
        {own ? <OwnShape onBack={() => setOwn(false)} /> : spec
          ? <Net onBack={() => { if (past.length) undo(); else setState(empty); }}><Studio key={spec.id} live={live} room={where?.room} onShare={() => setKept(true)} spec={spec} notes={notes} hint={hint} asked={asked} can={can} full={full}
              setSpec={(next, remember) => change({ ...state, spec: next, hint: '' }, remember)} mark={mark}
              undo={past.length ? undo : undefined} redo={ahead.length ? redo : undefined} /></Net>
          : where && !wrong ? <div className="draw-studio"><div className="draw-nothing" role="status">{nameless ? <Join onDone={(name) => { iAm(name); setNamed(true); }} /> : <p>Opening the drawing</p>}</div></div>
          : <><Yours account={account} onOnline={openOnline} onOpen={openSaved} onCopy={(one) => { const got = fromQuery(new URLSearchParams(one.link)); if (got) copySpec(got); }} onFile={openFile} onSave={(one) => { const got = fromQuery(new URLSearchParams(one.link)); save(fileName(got), toFile(one.link, one.versions), 'application/json'); }} /><Starts onBlank={() => { blank(); }} onPick={(model) => { setCan('change'); change({ ...empty, spec: { id: newKey(), model: model.id, sizes: startSizes(model), units: 1 } }); setKept(false); setText(''); setLost(''); show(); }} onOwn={() => { setOwn(true); setLost(''); show(); }} /></>}
      </div>
    </div>
  );
}

function Join({ onDone }: { onDone: (name: string) => void }) {
  const [name, setName] = useState('');
  return <form className="draw-join" onSubmit={(event) => { event.preventDefault(); if (name.trim()) onDone(name.trim()); }}><Field label="Your name"><input autoFocus maxLength={40} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /></Field><button type="submit" className="primary-button" disabled={!name.trim()}>Open the drawing</button></form>;
}

const fileName = (spec: Spec | null) => `Qutlas ${((spec?.name || (spec && findModel(spec.model)?.name)) ?? 'drawing').replace(/[^\p{L}\d ]/gu, '').trim() || 'drawing'}.qutlas`;
const limitedTo = (limited: string[]) => (limited.length ? `${limited.join(', ')} set to the nearest we can make.` : '');

// Speaking instead of typing, on phones and browsers that offer it.
type Listener = { lang: string; interimResults: boolean; start: () => void; stop: () => void; onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void; onend: () => void; onerror: () => void };
const listenerOf = () => { const page = window as unknown as Record<string, (new () => Listener) | undefined>; return page.SpeechRecognition ?? page.webkitSpeechRecognition; };
function Speak({ onHeard }: { onHeard: (said: string, done: boolean) => void }) {
  const can = useSyncExternalStore(never, () => Boolean(listenerOf()), () => false);
  const [on, setOn] = useState(false);
  const ear = useRef<Listener | null>(null);
  const heard = useRef(onHeard);
  useEffect(() => { heard.current = onHeard; });
  useEffect(() => () => ear.current?.stop(), []);
  if (!can) return null;
  const toggle = () => {
    if (on) { ear.current?.stop(); return; }
    const listener = new (listenerOf()!)();
    listener.lang = 'en-NG';
    listener.interimResults = true;
    listener.onresult = (event) => { const last = event.results[event.results.length - 1]; heard.current(last[0].transcript, last.isFinal); };
    listener.onend = () => setOn(false);
    listener.onerror = () => setOn(false);
    ear.current = listener;
    try { listener.start(); setOn(true); } catch { setOn(false); }
  };
  return <button type="button" className={on ? 'draw-speak is-on' : 'draw-speak'} aria-pressed={on} aria-label={on ? 'Stop listening' : 'Speak instead'} onClick={toggle}><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></svg></button>;
}

function Starts({ onBlank, onPick, onOwn }: { onBlank: () => void; onPick: (model: Model) => void; onOwn: () => void }) {
  const box = { x: 0, y: 0, w: 100, h: 80 };
  return (
    <ul className="draw-starts">
      <li className="is-blank"><button type="button" onClick={onBlank}><svg viewBox="0 0 220 96" aria-hidden="true"><path d="M14 80C15 56 13 36 16 19c30-3 62-1 92-2 1 20-1 42 1 64M16 48c30 2 60-1 91 1" /><path className="is-tidy" d="M136 82V18h70v64M136 49h70" /></svg><strong>Draw it yourself</strong></button></li>
      {shelfOrder.map((id) => {
        const model = findModel(id)!;
        return <li key={id}><button type="button" onClick={() => onPick(model)}><span><Picture art={pictureArt(draw(model, startSizes(model), 1), { x: 4, y: 4, w: 92, h: 72 }, 0.3)} box={box} /></span><strong>{model.name}</strong></button></li>;
      })}
      <li className="is-logo"><button type="button" onClick={onOwn}><span><svg viewBox="0 0 100 80" aria-hidden="true"><path d="M50 8c5 13 14 15 25 13-3 11 1 19 13 25-13 3-18 11-16 24-11-4-20 0-26 6-6-8-14-11-25-7 3-13-1-21-13-26 12-4 16-12 13-23 12 3 22 0 29-12Zm0 25a11 11 0 1 0 0 22 11 11 0 0 0 0-22Z" fill="#c3ccd5" stroke="#14152e" strokeWidth=".4" fillRule="evenodd" /></svg></span><strong>Your logo or shape</strong></button></li>
    </ul>
  );
}

type Side = 'sizes' | 'pieces' | 'comments';
type Alert = { words: string; ids?: string[] };
function Studio({ live, room, onShare, spec, setSpec: put, mark, undo, redo, notes, hint, asked, can, full: noRoom }: { live: Live | null; room?: string; onShare: () => void; spec: Spec; setSpec: (spec: Spec, remember?: boolean) => void; mark: () => void; undo?: () => void; redo?: () => void; notes: string[]; hint: string; asked: string; can: Can; full: boolean }) {
  // Someone who may only comment, or only look, changes nothing else.
  const setSpec = (next: Spec, remember?: boolean) => { if (can === 'change') put(next, remember); else if (can === 'note' && next.sizes === spec.sizes && next.edits === spec.edits && next.units === spec.units) put(next, false); };
  const keepVersion = (id: string, name: string, link: string, sent?: string) => { live?.keep(name, link); return keepHere(id, name, link, sent); };
  const router = useRouter();
  const model = findModel(spec.model) ?? models[0];
  const drawing = useMemo(() => draw(model, spec.sizes, spec.units, spec.holes, spec.edits), [model, spec]);
  const own = model.id === 'own';
  const nothing = !drawing.solids.length;
  const [tab, setTab] = useState<(typeof tabs)[number]>(own || can === 'note' ? 'Edit' : '3D');
  const [tool, setTool] = useState<ToolName>(can === 'note' ? 'comment' : can === 'look' ? 'select' : own && nothing ? 'draw' : 'select');
  const [underlay, setUnderlay] = useState<Underlay | null>(null);
  const [team, setTeam] = useState(false);
  const [apart, setApart] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [view, setView] = useState<View>(['table', 'plate'].includes(model.id) ? 'top' : 'front');
  const [full, setFull] = useState(false);
  const [side, setSide] = useState<Side>(can === 'note' ? 'comments' : 'sizes');
  const [pin, setPin] = useState<Pin | null>(null);
  const [openNote, setOpenNote] = useState<string | null>(null);
  const [window_, setWindow] = useState<'' | 'share' | 'versions' | 'keys' | 'order' | 'stuff'>('');
  const [slice, setSlice] = useState<Slice | null>(null);
  const [wide, setWide] = useState(false); // the numbers put away, for a bigger drawing
  const written = spec.notes ?? [];
  const waitingFor = written.filter((note) => !note.done).length;
  const locked = (spec.locked ?? []).filter((id) => drawing.parts.some((part) => part.id === id) || itemOf(spec.edits ?? {}, id));
  const signed = approved(spec);
  const pulled = useRef<{ edits: Edits; drawing: Drawing } | null>(null);
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  const lines = useMemo(() => drawing.pieces.flatMap((piece) => (piece.line ? [piece.line] : [])), [drawing]);
  const order = useMemo(() => quoteOrder(lines, { primer: false, delivery: 'collect', shared: true }), [lines]);
  const byHand = changedFrame(spec.edits);
  const cutCount = lines.reduce((sum, line) => sum + line.quantity, 0);
  const other = swapped(spec.edits);
  const strength = byHand || other ? null : holds(model, spec.sizes);
  const barred = ['guard', 'railing', 'gate'].includes(model.id);
  const measured = barred && hasEdits(spec.edits);
  const [opening, setOpening] = useState<{ d: number; x: number; y: number } | null>(null);
  useEffect(() => {
    if (!measured) return;
    let gone = false;
    const wait = window.setTimeout(() => { void askKernel('widest', drawing).then((found) => { if (!gone) setOpening(found); }); }, 60);
    return () => { gone = true; window.clearTimeout(wait); };
  }, [measured, drawing]);
  const widest = measured ? opening : null;
  // Pieces run into each other only when someone has changed the drawing, so the kernel is fetched then and not before.
  const handmade = Boolean(spec.edits?.items?.length || Object.keys(spec.edits?.moved ?? {}).length || own);
  const [checked, setChecked] = useState<{ drawing: Drawing; fit: Fit | null } | null>(null);
  useEffect(() => { // once the hand has stopped, so it never slows a drag
    if (!handmade) return;
    let gone = false;
    const wait = window.setTimeout(() => { void askKernel('fit', drawing).then((fit) => { if (!gone) setChecked({ drawing, fit }); }); }, 200);
    return () => { gone = true; window.clearTimeout(wait); };
  }, [handmade, drawing]);
  const fit = handmade && checked?.drawing === drawing ? checked.fit : null;
  const weak = Boolean(strength && spec.load && strength.kg < spec.load);
  const hasBoard = drawing.pieces.some((piece) => piece.material === 'wood');
  const used = useMemo(() => [...new Set(drawing.pieces.map((piece) => piece.material))], [drawing]);
  const weight = drawing.pieces.reduce((sum, piece) => sum + piece.kg * piece.quantity, 0) / spec.units;
  // Which parts of this design have a material to choose.
  const groups = useMemo(() => { const plain = draw(model, spec.sizes, 1, spec.holes, { ...spec.edits, made: undefined }).pieces.map((piece) => piece.material); return (['steel', 'wood'] as Group[]).filter((group) => plain.includes(group)); }, [model, spec]);
  const use = (group: Group, id: string) => { const made = { ...spec.edits?.made, [group]: id === group ? undefined : id, ...(group === 'wood' || model.id === 'plate' ? { thick: undefined } : {}) }; setEdits({ ...spec.edits, made: Object.fromEntries(Object.entries(made).filter(([, value]) => value !== undefined)) }); };
  const called = (param: { key: string; label: string }) => (param.key === 'tube' && spec.edits?.made?.steel === 'hardwood' ? 'Timber' : param.label);
  const boardOf = model.id === 'plate' ? (spec.edits?.made?.steel && !stuff[spec.edits.made.steel].bends ? spec.edits.made.steel : null) : spec.edits?.made?.wood ?? null; // boards in something with thicknesses of its own
  const boardNow = boardOf && (drawing.pieces.filter((piece) => piece.material === boardOf && piece.thickness && piece.thickness > 6).map((piece) => piece.thickness!)[0] ?? thickOf(boardOf, 18));
  const crammed = drawing.pieces.some((piece) => (piece.flat?.holes.length ?? 0) + (piece.flat?.loops?.length ?? 0) > 200); // more piercing than the price allows for
  // A bar or shape across both leaves would weld a double gate shut.
  const shut = model.id === 'gate' && spec.sizes.leaves === 2 ? [...new Set((spec.edits?.items ?? []).filter((item) => { const rect = itemRect(item, 'front'); return rect.x < spec.sizes.width / 2 - 10 && rect.x + rect.w > spec.sizes.width / 2 + 10; }).map((item) => `${nameOf(item)} joins the two leaves, so the gate will not open.`))] : [];
  // The steel page only knows square and 45 degree ends, and lists of up to 60 lines. Anything else is priced by the team from the drawing.
  const odd = drawing.parts.some((part) => part.kind === 'slant' && part.lean?.some((lean) => Math.abs(lean) > 0.01 && Math.abs(Math.abs(lean) - 1) > 0.03));
  const twice = doubled(drawing);
  const long = drawing.parts.filter((part) => part.kind !== 'board' && (part.run ?? (part.kind === 'tube' ? part.length : part.kind === 'form' ? 0 : Math.hypot(...part.to.map((n, i) => n - part.from[i])))) > 6000).map((part) => part.id);
  const tooLong = long.length > 0;
  const payable = !tooLong && !crammed && used.every((id) => id === 'steel' || id === 'wood') && lines.length > 0 && drawing.pieces.every((piece) => piece.material !== 'steel' || piece.line) && lines.length <= 60 && !odd && !twice.length && !shut.length && !drawing.engineer && !weak && canOrder(order, lines.length) && toQuery({ ...spec, notes: undefined, locked: undefined }).length < 1700; // a longer drawing goes to the team with its files
  const whole = drawing.pieces.length === 1; // one cut part, nothing to weld
  const loose = [...new Set(drawing.loose.map((id) => drawing.parts.find((part) => part.id === id)?.label ?? ''))].filter(Boolean);
  const gapping = Boolean(widest && widest.d > 100 && model.id !== 'gate');
  // Things to act on come first and look different from plain facts.
  const alerts: Alert[] = [...new Set([...notes, ...shut])].map((words): Alert => ({ words })).concat(
    twice.length ? [{ words: 'Two pieces are in exactly the same place. Move or remove one.', ids: twice }] : [],
    fit && !twice.length ? [...new Map(fit.clashes.map((one) => { const names = [...one.labels].sort(); return [names.join(), names[0] === names[1] ? `Two pieces called ${names[0]} run into each other.` : `${names[0]} and ${names[1]} run into each other.`] as const; }))].slice(0, 3).map(([key, words]) => ({ words, ids: [...new Set(fit.clashes.filter((one) => [...one.labels].sort().join() === key).flatMap((one) => one.ids))] })) : [],
    fit?.apart.length ? [{ words: 'A cut goes right across a piece, so it falls in two.', ids: fit.apart.map((one) => one.id) }] : [],
    fit?.gone.length ? [{ words: 'A cut takes a whole piece away. Move the cut or remove the piece.', ids: fit.gone.map((one) => one.id) }] : [],
    drawing.missed.length ? [{ words: 'A cut-out has nothing under it.', ids: drawing.missed }] : [],
    long.length ? [{ words: 'A bar here is over 6m, the longest we cut in one piece. Make it shorter, or ask us.', ids: long }] : [],
    loose.map((label) => ({ words: `${label}: something here is not joined to the rest.`, ids: drawing.loose.filter((id) => drawing.parts.find((part) => part.id === id)?.label === label) })),
    gapping ? [{ words: `Widest opening: ${widest!.d}mm. A small child can get through more than 100mm.` }] : [],
    weak ? [{ words: `Too weak for ${spec.load}kg. Make it shorter, or ask us.` }] : [],
    noRoom ? [{ words: 'This device has no room to save it. Save it as a file.' }] : []);
  const facts = [hint, ...(nothing ? [] : [`About ${weightOf(weight)}${spec.units > 1 ? ' each' : ''}.`]), ...(nothing ? [] : mixing(used)), ...(own && !nothing ? ['Strength not checked. Ask us if people or heavy things depend on it.'] : []), ...(widest && !gapping ? [`Widest opening: ${widest.d}mm.`] : []), ...((byHand || other) && holds(model, spec.sizes) ? [other ? 'Strength is only estimated in plain steel and board.' : 'Changed by hand, so its strength is not estimated.'] : []), ...drawing.checks.filter((check) => !(widest && check.startsWith('Clear gap')))].filter(Boolean);
  const here = picked.filter((id) => drawing.parts.some((part) => part.id === id) || itemOf(spec.edits ?? {}, id));
  const pieceId = drawing.solids.find((solid) => solid.part === here[0])?.piece;
  const chosen = here.length === 1 ? drawing.pieces.find((piece) => piece.key === pieceId) : undefined;
  const folded = drawing.solids.some((solid) => solid.seam);
  const flat = folded ? drawing.pieces[0].flat : undefined;
  const teamWords = drawing.engineer ? 'Get it checked and priced' : notes.length || weak ? 'Ask us to check it' : payable ? 'Have it built' : 'Get my price';
  const setEdits = (edits: Edits, remember = true) => setSpec({ ...spec, edits: hasEdits(edits) ? edits : undefined }, remember);
  const title = own ? spec.name || model.name : model.name;
  const whole3 = drawing.span.map(Math.round);
  const name = own ? `${spec.units > 1 ? `${spec.units} of ` : ''}${title}, ${(spec.sizes.deep ? [whole3[0], whole3[2], whole3[1]] : [whole3[0], whole3[1]]).join(' x ')}mm` : `${spec.units > 1 ? `${spec.units} ${model.many}` : model.name}, ${model.order.map((key) => spec.sizes[key]).join(' x ')}mm`;
  const file = own ? `Qutlas ${title.replace(/[^\p{L}\d ]/gu, '')} ${whole3[0]}x${whole3[1]}` : `Qutlas ${model.name.toLowerCase()} ${model.order.map((key) => spec.sizes[key]).join('x')}`;

  // Holes placed by hand stay where they are for as long as the new size has room for them.
  const everything = (spec.edits?.items ?? []).filter((item) => item.view === 'front').map((item) => item.id);
  const change = (key: string, value: number, remember = true) => {
    if (own && key === 'tube') { // every bar drawn in the old size follows
      const [old, to] = [spec.sizes.tube, settle(model, { ...spec.sizes, tube: value }).tube];
      setSpec({ ...spec, sizes: settle(model, { ...spec.sizes, tube: to }), edits: spec.edits && { ...spec.edits, items: spec.edits.items?.map((item) => (item.type === 'bar' && item.size === old ? { ...item, size: to, z: item.z === old / 2 ? to / 2 : item.z } : item)) } }, remember);
      return;
    }
    if (key === '@w' || key === '@h') {
      const from = pulled.current ?? { edits: spec.edits ?? {}, drawing };
      setSpec({ ...spec, edits: resize(from.edits, from.drawing, everything, 'front', key === '@w' ? { w: Math.max(60, value) } : { h: Math.max(60, value) }) }, remember);
      return;
    }
    let sizes = settle(model, { ...spec.sizes, [key]: value });
    if (spec.load && !['tube', 'thickness'].includes(key)) sizes = strongEnough(model.id, sizes, spec.load);
    const edits = spec.edits && stretch(spec.edits, draw(model, spec.sizes, 1), draw(model, sizes, 1));
    const moved = key === 'holes' ? undefined : spec.holes?.map((hole) => (key === 'hole' ? { ...hole, d: sizes.hole } : hole));
    const cut = moved && draw(model, sizes, 1, moved).pieces[0];
    setSpec({ ...spec, sizes, edits, holes: cut?.flat && !crowded(cut.flat, sizes.thickness) ? moved : undefined }, remember);
  };
  // A plate's own holes become ones you can move, copy and remove like anything else.
  const startEdit = () => {
    if (model.id !== 'plate' || !drawing.pieces[0]?.flat?.holes.length || (!spec.sizes.holes && !spec.holes)) return;
    const base = draw(model, spec.sizes, 1, spec.holes).pieces[0].flat!.holes;
    // Numbered the same way on every screen, so two people opening the editor at once do not double them.
    const from = (spec.edits?.items ?? []).reduce((most, item) => Math.max(most, Number(item.id.slice(1))), 0);
    const holes = base.map((hole, i): Item => ({ id: `+${from + i + 1}`, type: 'shape', shape: 'circle', view: 'top', x: hole.y, y: hole.x, z: spec.sizes.thickness / 2, w: hole.d, h: hole.d, t: 5, cut: true }));
    setSpec({ ...spec, sizes: { ...spec.sizes, holes: 0 }, holes: undefined, edits: { ...spec.edits, items: [...(spec.edits?.items ?? []), ...holes] } });
  };
  const mustHold = (value: number) => setSpec({ ...spec, load: value || undefined, sizes: value ? strongEnough(model.id, spec.sizes, value) : spec.sizes });
  const makePdf = () => pdf(drawingPages({ ...drawing, checks: [...[...alerts.map((one) => one.words), ...facts.slice(hint ? 1 : 0), ...(signed ? [`Approved by ${spec.ok!.who}, ${whenWas(spec.ok!.at)}.`] : [])], ...(strength ? [strengthWords(strength)] : [])] }, { title: name, about: model.params.filter((param) => !model.order.includes(param.key) && !(spec.holes && param.key === 'holes')).map((param) => `${called(param)} ${shown(param, spec.sizes[param.key])}`).join(', '), date: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date()), places: hasEdits(spec.edits) }));

  // The page that opens the drawing, on this site or wherever it is running.
  const linkOf = (one: Spec, more: Record<string, string> = {}) => `${window.location.origin}${window.location.pathname}#${toQuery(one)}${Object.entries(more).filter(([, value]) => value).map(([key, value]) => `&${key}=${encodeURIComponent(value)}`).join('')}`;
  const setNotes = (list: Note[]) => setSpec({ ...spec, notes: list.length ? list : undefined }, false);
  const approve = (who: string | null) => setSpec({ ...spec, ok: who ? { who, at: nowAt(), key: printOf(designOf(spec)) } : undefined }, false);
  const saveFile = () => save(fileName(spec), toFile(toQuery(spec), find(spec.id)?.versions), 'application/json');
  const showIds = (ids: string[]) => { setSide('sizes'); setPicked(ids); setTool('select'); setTab('Edit'); };
  const pick = (ids: string[]) => { setPicked(ids); if (ids.length) setSide('sizes'); };
  const orderThis = () => {
    setWindow('');
    keepVersion(spec.id!, 'Ordered', toQuery(spec), 'In your steel order');
    try {
      const saved = JSON.parse(window.localStorage.getItem(CUT_LIST) || 'null') as { lines?: CutLine[]; options?: Partial<OrderOptions> } | null;
      let kept = (saved?.lines ?? []).filter((line) => lineErrors(line).length === 0);
      // Ordering the same thing again after a change replaces it.
      const list = waiting().filter((item) => without(kept, item.lines));
      const old = list.find((item) => item.model === model.id);
      if (old) kept = without(kept, old.lines) ?? kept;
      const next = [...list.filter((item) => item !== old), { model: model.id, url: linkOf({ ...spec, notes: undefined, locked: undefined }), lines }];
      if (next.reduce((sum, item) => sum + item.url.length + 1, 0) > roomForLinks) { setTeam(true); return; }
      keepWaiting(next);
      window.localStorage.setItem(CUT_LIST, JSON.stringify({ lines: [...kept, ...lines], options: { primer: false, delivery: 'collect', ...saved?.options, shared: true } }));
    } catch {
      setTeam(true); // storage blocked: the drawing goes to the team instead of getting lost
      return;
    }
    router.push('/materials/steel/');
  };
  return (
    <>
      <div className={full ? 'draw-studio is-full' : wide ? 'draw-studio is-wide' : 'draw-studio'}>
        <div className="draw-top">
          <div className="draw-tabs">
            {tabs.map((item) => <button key={item} type="button" aria-pressed={tab === item} onClick={() => { if (item === 'Edit') startEdit(); setTab(item); if (item !== 'Edit') setFull(false); }}>{item}</button>)}
          </div>
          <div className="draw-steps">
            {live && <Crew live={live} />}
            {can === 'change' && <><button type="button" onClick={undo} disabled={!undo} aria-label="Undo" title="Undo, Ctrl Z"><Icon name="undo" /></button>
            <button type="button" onClick={redo} disabled={!redo} aria-label="Redo" title="Redo, Ctrl Shift Z"><Icon name="redo" /></button></>}
            {!nothing && !full && <button type="button" className="draw-wide" aria-pressed={wide} aria-label={wide ? 'Show the numbers' : 'Hide the numbers'} title={wide ? 'Show the numbers' : 'Hide the numbers'} onClick={() => setWide(!wide)}><Icon name="panel" /></button>}
            {!nothing && <Menu label="File" icon="file">
              <button type="button" onClick={saveFile}>Save as a file<i>Qutlas</i></button>
              <button type="button" onClick={() => setWindow('versions')}>Versions</button>
              <hr />
              <button type="button" onClick={() => save(`${file}.pdf`, makePdf(), 'application/pdf')}>Drawing<i>PDF</i></button>
              <button type="button" onClick={() => { const png = pngOf(pictureArt(drawing, { x: 0, y: 0, w: 100, h: 72 }, 0.13), title, name.replace(`${title}, `, '')); if (png) save(`${file}.png`, png, 'image/png'); }}>Picture<i>PNG</i></button>
              {flatPieces(drawing.pieces).length > 0 && <button type="button" onClick={() => save(`${file}.dxf`, cuttingFile(drawing.pieces), 'application/dxf')}>Cutting file<i>DXF</i></button>}
              {hasStep(drawing) && <button type="button" onClick={async () => { if (await loadKernel()) save(`${file}.step`, stepFile(drawing, name, new Date()), 'model/step'); }}>3D file<i>STEP</i></button>}
              <button type="button" onClick={async () => { const stl = await stlOf(drawing); if (stl) save(`${file}.stl`, stl, 'model/stl'); }}>3D print<i>STL</i></button>
              <button type="button" onClick={() => save(`${file} cut list.csv`, cutListCsv(drawing.pieces), 'text/csv')}>Cut list<i>CSV</i></button>
            </Menu>}
            {!nothing && can !== 'look' && !(live && can === 'note') && <button type="button" className="draw-share" onClick={() => { onShare(); setWindow('share'); }} aria-label={can === 'note' ? 'Send it back' : 'Share'} title={can === 'note' ? 'Send it back' : 'Share'}><Icon name="share" /><span>{can === 'note' ? 'Send back' : 'Share'}</span></button>}
          </div>
        </div>
        <div className="draw-stage">
          {nothing && tab !== 'Edit' && <div className="draw-nothing"><p>Nothing drawn yet.</p><button type="button" className="secondary-button" onClick={() => setTab('Edit')}>Start drawing</button></div>}
          {tab === '3D' && !nothing && (
            <div className="draw-3d-wrap">
              <Model3D drawing={drawing} name={name} shape={model.id} picked={here} apart={apart} slice={slice} onPick={(id) => pick(id && !folded && !locked.includes(id) ? [id] : [])}
                handles={can !== 'change' ? [] : own ? [{ key: '@w', label: 'Width', value: whole3[0] }, { key: '@h', label: 'Height', value: whole3[1] }, { key: 'deep', label: 'Front to back', value: spec.sizes.deep, words: spec.sizes.deep ? undefined : 'Pull deep' }] : model.pull.map((key) => (key ? { key, label: model.params.find((param) => param.key === key)!.label, value: spec.sizes[key] } : null))}
                onPull={(key, value) => { if (!pulled.current) { mark(); pulled.current = { edits: spec.edits ?? {}, drawing }; } change(key, value, false); }} onPulled={() => { pulled.current = null; }}>
                <Picture art={pictureArt(drawing, { x: 8, y: 8, w: 84, h: 64 })} box={{ x: 0, y: 0, w: 100, h: 80 }} />
              </Model3D>
              {chosen && <p className="draw-chosen" role="status"><strong>{drawing.parts.find((part) => part.id === here[0])?.label}</strong>{chosen.size}</p>}
              {!chosen && <div className="draw-3d-tools">
                {drawing.solids.length > 1 && !folded && !slice && <button type="button" className="draw-apart" aria-pressed={apart} onClick={() => setApart(!apart)}>{apart ? 'Put together' : 'Take apart'}</button>}
                {!apart && <button type="button" className="draw-apart" aria-pressed={Boolean(slice)} onClick={() => setSlice(slice ? null : { axis: 0, at: 0.5 })}>{slice ? 'Whole again' : 'Cut through'}</button>}
                {slice && <div className="draw-knife"><div className="draw-switch" role="group" aria-label="Cut from">{(['Side', 'Top', 'Front'] as const).map((words, axis) => <button key={words} type="button" aria-pressed={slice.axis === axis} onClick={() => setSlice({ ...slice, axis: axis as Slice['axis'] })}>{words}</button>)}</div><input type="range" min="2" max="100" value={Math.round(slice.at * 100)} aria-label="How far through" onChange={(event) => setSlice({ ...slice, at: Number(event.target.value) / 100 })} /></div>}
              </div>}
            </div>
          )}
          {tab === 'Edit' && (flat
            ? <HoleEditor flat={flat} thickness={spec.sizes.thickness} size={spec.sizes.hole ?? 10} onChange={(holes) => setSpec({ ...spec, holes: holes.map((hole) => ({ ...hole, x: Math.round(hole.x), y: Math.round(hole.y) })) })} />
            : <Editor live={live} drawing={drawing} edits={spec.edits ?? {}} view={view} setView={setView} chosen={here} setChosen={pick} locked={locked} setLocked={(ids) => setSpec({ ...spec, locked: ids.length ? ids : undefined }, false)} can={can} notes={written} openNote={openNote} onNote={(id) => { setOpenNote(id); setSide('comments'); }} pin={pin} onPin={(spot) => { setPin(spot); setOpenNote(null); setSide('comments'); }} onKeys={() => setWindow('keys')} onChange={setEdits} mark={mark} full={full} onFull={() => setFull(!full)} widest={widest}
                tube={own ? spec.sizes.tube : Math.min(40, ...drawing.parts.flatMap((part) => (part.kind === 'tube' ? [part.size] : [])))} tool={tool} setTool={setTool} underlay={underlay} setUnderlay={setUnderlay} />)}
          {tab === 'Drawing' && !nothing && <div className="draw-views">{(['front', 'side', 'top'] as View[]).map((view) => <Sheet key={view} drawing={drawing} view={view} />)}</div>}
          {tab === 'Cut list' && !nothing && (
            <div className="draw-list"><table>
              <thead><tr><th>Part</th><th>Size</th><th>How many</th></tr></thead>
              <tbody>{drawing.pieces.map((piece) => <tr key={piece.key}><td>{piece.label}</td><td>{piece.size}</td><td>{piece.quantity}</td></tr>)}</tbody>
            </table><Plan pieces={drawing.pieces} /></div>
          )}
        </div>

        <div className="draw-side">
          <div className="draw-panel">
            {!nothing && <div className="draw-switch" role="group" aria-label="Show">{([['sizes', 'Sizes'], ...(folded ? [] : [['pieces', 'Pieces']]), ['comments', waitingFor ? `Comments ${waitingFor}` : 'Comments']] as [Side, string][]).map(([key, words]) => <button key={key} type="button" aria-pressed={side === key} onClick={() => setSide(key)}>{words}</button>)}</div>}
            {side === 'comments' && !nothing ? <Comments notes={written} setNotes={setNotes} pin={pin} setPin={setPin} open={openNote} setOpen={setOpenNote} show={(note) => { if (note.view) { setView(note.view); setTab('Edit'); } }} ok={spec.ok} valid={signed} approve={approve} can={can !== 'look'} />
              : side === 'pieces' && !nothing && !folded ? <Pieces drawing={drawing} edits={spec.edits ?? {}} chosen={here} setChosen={(ids) => { setPicked(ids); if (tab !== '3D') setTab('Edit'); }} locked={locked} setLocked={(ids) => setSpec({ ...spec, locked: ids.length ? ids : undefined }, false)} can={can === 'change'} />
                : <fieldset className="draw-fields" disabled={can !== 'change'}>{here.length > 0 && !folded && (tab === 'Edit' || tab === '3D') ? <Inspect key={here.join()} model={model.id} drawing={drawing} edits={spec.edits ?? {}} ids={here} view={view} deep={own && spec.sizes.deep > 0} onChange={setEdits} setChosen={setPicked} onLock={() => { setSpec({ ...spec, locked: [...new Set([...locked, ...here])] }, false); setPicked([]); }} /> : <>
              {own ? <input className="draw-name" aria-label="What is it" placeholder="What is it?" maxLength={60} value={spec.name ?? ''} onChange={(event) => setSpec({ ...spec, name: event.target.value || undefined }, false)} /> : <h2>{model.name}</h2>}
              <div className="draw-rows">
            {own && !nothing && <><Size param={{ key: '@w', label: 'Width', min: 60, max: 12000, step: 10, start: 0, unit: 'mm' }} value={whole3[0]} onChange={(value) => change('@w', value)} /><Size param={{ key: '@h', label: 'Height', min: 60, max: 12000, step: 10, start: 0, unit: 'mm' }} value={whole3[1]} onChange={(value) => change('@h', value)} /></>}
            {model.params.filter((param) => !(own && nothing && param.key === 'deep')).filter((param) => !(boardOf && param.key === 'thickness')).filter((param) => !(param.key === 'hole' && !spec.sizes.holes && !spec.holes)).filter((param) => !(param.key === 'holes' && (spec.holes || (!spec.sizes.holes && spec.edits?.items?.some((item) => item.type === 'shape' && item.cut)))) && !(spec.sizes.shape === 1 && ['width', 'corner'].includes(param.key))).map((param) => <Size key={param.key} param={['top', 'deck'].includes(param.key) && param.names ? { ...param, names: param.names.map((words) => (words === 'Board' ? stuff[spec.edits?.made?.wood ?? 'wood'].name : words)) } : param.key === 'length' && spec.sizes.shape === 1 ? { ...param, label: 'Across' } : { ...param, label: called(param) }} value={spec.sizes[param.key]} onChange={(value) => change(param.key, value)} />)}
            {!nothing && groups.map((group) => { const now = spec.edits?.made?.[group] ?? group; return <Field key={group} label={groups.length > 1 ? (group === 'steel' ? 'Frame' : 'Boards') : 'Made of'}><select value={now} onChange={(event) => use(group, event.target.value)}>{choices(model.id, group).map((id) => <option key={id} value={id}>{stuff[id].name}</option>)}</select></Field>; })}
            {!nothing && boardOf && boardNow && <Field label="Board thickness"><select value={boardNow} onChange={(event) => setEdits({ ...spec.edits, made: { ...spec.edits?.made, thick: Number(event.target.value) } })}>{stuff[boardOf].sheet.map((t) => <option key={t} value={t}>{t} mm</option>)}</select></Field>}
            {!nothing && <Size param={{ key: 'units', label: 'How many', min: 1, max: 500, step: 1, start: 1 }} value={spec.units} onChange={(value) => setSpec({ ...spec, units: Math.min(500, Math.max(1, Math.round(value))) })} />}
            {strength && <Size param={{ key: 'load', label: 'Must hold', min: 0, max: 100000, step: 10, start: 0 }} unit="kg" value={spec.load ?? 0} blank onChange={(value) => mustHold(Math.min(100000, Math.max(0, Math.round(value))))} />}
              </div>
              {!nothing && <button type="button" className="text-button draw-compare" onClick={() => setWindow('stuff')}>Compare materials</button>}
            </>}</fieldset>}
            {alerts.length > 0 && <ul className="draw-notes is-alert" role="status">{alerts.map(({ words, ids }) => <li key={words}>{words}{ids?.length && !folded ? <> <button type="button" className="text-button" onClick={() => showIds(ids)}>Show me</button></> : null}</li>)}</ul>}
            {drawing.engineer && <p className="draw-engineer">{drawing.engineer}</p>}
            {strength && !weak && <p className="draw-strong"><strong>{strengthWords(strength).split('. ')[0]}.</strong> Our estimate, not an engineer&apos;s check.</p>}
            {facts.length > 0 && <ul className="draw-notes">{[...new Set(facts)].map((note) => <li key={note}>{note}</li>)}</ul>}
          </div>

          {!nothing && can === 'change' && <div className="draw-price">
            <div className="draw-pay">
              {payable && <p className={order.total >= 1e7 ? 'draw-total is-long' : 'draw-total'} aria-live="polite">{formatNaira(order.total)}</p>}
              {payable ? <button type="button" className={notes.length ? 'secondary-button' : 'primary-button draw-go'} onClick={() => setWindow('order')}>{whole ? 'Order this' : 'Order the steel'}</button>
                : !team && <button type="button" className="primary-button draw-go" onClick={() => setTeam(true)}>{teamWords}</button>}
            </div>
            {payable && <p className="draw-terms">{whole ? 'Made to this drawing.' : 'Steel cut to size, ready to weld.'}{hasBoard && ' Board not included.'} {inBrowser && (order.weightKg > 1000 ? 'Over a tonne, so we confirm the date.' : `Ready to send by ${formatDay(order.arrivalDate)}.`)} VAT included, plus delivery.</p>}
            {payable && !team && !(whole && model.id !== 'box' && !notes.length) && <button type="button" className={notes.length ? 'primary-button draw-go draw-build' : 'secondary-button draw-build'} onClick={() => setTeam(true)}>{teamWords}</button>}
          </div>}
        </div>
      </div>

      {window_ === 'share' && <Share live={live} room={room} title={title} back={can === 'note'} linkFor={(allow, from) => linkOf(spec, { can: allow === 'change' ? '' : allow, from })} onSent={() => keepVersion(spec.id!, 'Shared', toQuery(spec))} onFile={saveFile} onClose={() => setWindow('')} />}
      {window_ === 'versions' && <Versions live={live} id={spec.id!} now={toQuery(spec)} can={can === 'change'} onUse={(link) => { const got = fromQuery(new URLSearchParams(link)); if (!got) return; keepVersion(spec.id!, 'Before going back', toQuery(spec)); setPicked([]); setSpec({ ...got, id: spec.id, notes: spec.notes, locked: spec.locked, ok: got.ok ?? spec.ok }); setWindow(''); }} onClose={() => setWindow('')} />}
      {window_ === 'stuff' && <Materials model={model} sizes={spec.sizes} edits={spec.edits ?? {}} groups={groups} onUse={use} onClose={() => setWindow('')} />}
      {window_ === 'keys' && <Shortcuts onClose={() => setWindow('')} />}
      {window_ === 'order' && <Dialog title="Before we cut" onClose={() => setWindow('')}>
        <div className="draw-last"><Picture art={pictureArt(drawing, { x: 4, y: 4, w: 92, h: 72 }, 0.3)} box={{ x: 0, y: 0, w: 100, h: 80 }} /></div>
        <p><strong>{name}</strong><br />{cutCount} {cutCount === 1 ? 'piece' : 'pieces'} of steel, {formatNaira(order.total)}.{signed && <><br />Approved by {spec.ok!.who}.</>}</p>
        {(alerts.length > 0 || waitingFor > 0) && <ul className="draw-notes is-alert">{waitingFor > 0 && <li>{waitingFor === 1 ? 'One comment is' : `${waitingFor} comments are`} not settled yet. <button type="button" className="text-button" onClick={() => { setWindow(''); setSide('comments'); }}>Read</button></li>}{alerts.map(({ words }) => <li key={words}>{words}</li>)}</ul>}
        <p>Steel is cut to this drawing and cannot be put back. Check the sizes.</p>
        <div className="draw-dialog-acts"><button type="button" className="primary-button draw-go" onClick={orderThis}>Yes, order it</button><button type="button" className="secondary-button" onClick={() => setWindow('')}>Change something</button></div>
      </Dialog>}
      {team && <TeamForm link={linkOf({ ...spec, locked: undefined })} said={written.map((note) => `${note.done ? 'Settled. ' : ''}${note.who}: ${note.text}${(note.re ?? []).map((re) => ` / ${re.who}: ${re.text}`).join('')}`).join('\n')} signed={signed ? `${spec.ok!.who}, ${whenWas(spec.ok!.at)}` : ''} onSent={(reference) => keepVersion(spec.id!, `Sent ${reference}`, toQuery(spec), `Sent, ${reference}`)} model={model} name={name} drawing={drawing} load={spec.load} makeFiles={() => [new File([makePdf() as BlobPart], `${file}.pdf`, { type: 'application/pdf' })]} asked={asked} />}
    </>
  );
}

const strengthWords = ({ kg, where }: Holds) => `Holds about ${kg.toLocaleString('en-GB')}kg${where}${where.includes('arm') ? '' : ', spread evenly'}. Our estimate, not an engineer's check.`;

// The drawing goes to the team with the request, so nobody has to describe it twice.
function TeamForm({ link, said, signed, onSent, model, name, drawing, load, makeFiles, asked }: { link: string; said: string; signed: string; onSent: (reference: string) => void; model: Model; name: string; drawing: Drawing; load?: number; makeFiles: () => File[]; asked: string }) {
  const [extra, setExtra] = useState('');
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the files follow the drawing
  const files = useMemo(makeFiles, [drawing, name, load]);
  const route = { name: `${model.id === 'own' ? 'Own design' : model.name} to make`, prefix: 'QD', button: drawing.engineer ? 'Send for checking' : 'Get my price', done: 'Drawing received. The price comes next.', next: 'We check it can be made, then reply within one working day with a price and a date.' };
  return (
    <section className="draw-team" ref={top}>
      <h2>We build it from this drawing.</h2>
      <RequestForm route={route} problem="" files={files} fields={{ Drawing: name, 'What they asked for': asked, 'Must hold': load ? `${load}kg` : '', 'Cut list': drawing.pieces.map((piece) => `${piece.quantity} x ${piece.label}: ${piece.size}`).join('\n'), Notes: extra, Comments: said, 'Approved by': signed, 'Open the drawing': link }} onSent={onSent}>
        <Field label="Anything else? Colour, load, fixing" optional><textarea rows={3} value={extra} onChange={(event) => setExtra(event.target.value)} /></Field>
      </RequestForm>
    </section>
  );
}

const viewNames: Record<View, string> = { front: 'Front', side: 'Side', top: 'From above' };
function Sheet({ drawing, view }: { drawing: Drawing; view: View }) {
  const [w, h] = viewSize(drawing, view);
  const box = { x: 0, y: 0, w: 100, h: Math.min(100, Math.max(26, (h / w) * 76 + 14)) };
  return <figure className={view === 'front' ? 'is-front' : undefined}><Picture art={viewArt(drawing, view, box, view === 'front' ? 3.6 : 5)} box={box} label={`${viewNames[view]}, ${Math.round(w)} by ${Math.round(h)} millimetres`} /><figcaption>{viewNames[view]}</figcaption></figure>;
}

const shown = (param: Param, value: number) => (param.names ? param.names[param.choices!.indexOf(value)] : `${value}${param.unit ?? ''}`).toLowerCase();

function Size({ param, value, unit = param.unit, blank = false, onChange }: { param: Param; value: number; unit?: string; blank?: boolean; onChange: (value: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  if (param.choices) return <Field label={param.label}><select value={value} onChange={(event) => onChange(Number(event.target.value))}>{param.choices.map((choice, index) => <option key={choice} value={choice}>{param.names ? param.names[index] : `${choice} mm`}</option>)}</select></Field>;
  const done = () => { if (typed !== null && (Number(typed) > 0 || typed === '0' || (blank && typed === ''))) onChange(Number(typed)); setTyped(null); };
  return (
    <Field label={param.label} unit={unit}>
      <input inputMode="numeric" value={typed ?? (blank && !value ? '' : String(value))} onChange={(event) => setTyped(event.target.value.replace(/[^\d.]/g, ''))} onFocus={(event) => event.target.select()} onBlur={done}
        onKeyDown={(event) => {
          if (event.key === 'Enter') { event.preventDefault(); done(); }
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); setTyped(null); onChange(value + (event.key === 'ArrowUp' ? param.step : -param.step)); }
        }} />
    </Field>
  );
}
