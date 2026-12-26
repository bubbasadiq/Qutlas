'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { keepWaiting, roomForLinks, waiting, without } from '../lib/draw/basket';
import { pictureArt, viewArt, viewSize, type View } from '../lib/draw/art';
import { changedFrame, doubled, hasEdits, itemOf, itemRect, nameOf, resize, stretch } from '../lib/draw/edit';
import { cuttingFile, cutListCsv, drawingPages, flatPieces, pdf } from '../lib/draw/files';
import { fits, fromQuery, makeable, rounded, toQuery } from '../lib/draw/link';
import { crowded, draw, findModel, models, settle, startSizes, type Drawing, type Edits, type Item, type Model, type Param } from '../lib/draw/models';
import { widestOpening } from '../lib/draw/openings';
import { readRequest, type Spec } from '../lib/draw/read';
import { hasStep, stepFile } from '../lib/draw/step';
import { holds, strongEnough, type Holds } from '../lib/draw/strength';
import { routeBrief } from '../lib/route-brief';
import { formatDay, formatNaira, lineErrors, quoteOrder, type CutLine, type OrderOptions } from '../lib/steel';
import { canOrder } from '../lib/steel-order';
import RequestForm from '../request/RequestForm';
import { Field } from '../request/parts';
import Editor, { type Underlay } from './Editor';
import HoleEditor from './HoleEditor';
import Icon from './Icon';
import Inspect from './Inspect';
import Menu from './Menu';
import Model3D from './Model3D';
import OwnShape from './OwnShape';
import Net from './Net';
import Picture from './Picture';
import Plan from './Plan';
import { save } from './save';

const CUT_LIST = 'qutlas-steel-cut-list';
const tabs = ['3D', 'Edit', 'Drawing', 'Cut list'] as const;
const shelfOrder = ['table', 'gate', 'bed', 'cabinet', 'tank', 'bracket', 'rack', 'guard', 'solar', 'plate', 'railing', 'box', 'frame', 'channel'];
const never = () => () => {};

type State = { spec: Spec | null; notes: string[]; hint: string; asked: string }; // notes: asked for, but not in the drawing. hint: about the last change. asked: everything said, for the team
const empty: State = { spec: null, notes: [], hint: '', asked: '' };
const drawn = (reading: Extract<ReturnType<typeof readRequest>, { kind: 'drawn' }>, before: State, said: string): State => {
  const same = before.spec?.model === reading.spec.model;
  return { spec: reading.spec, hint: limitedTo(reading.limited), notes: [...new Set([...(same ? before.notes : []), ...reading.notes])], asked: same && before.asked ? `${before.asked}. ${said}` : said };
};

export default function DrawStudio() {
  const params = useSearchParams();
  const [brief] = useState(() => params.get('brief') ?? '');
  const [first] = useState(() => (brief ? readRequest(brief) : null));
  const [state, setState] = useState<State>(() => (first?.kind === 'drawn' ? drawn(first, empty, brief) : { ...empty, spec: fromQuery(new URLSearchParams(params.toString())) }));
  const [past, setPast] = useState<State[]>([]);
  const [ahead, setAhead] = useState<State[]>([]);
  const [text, setText] = useState(first && first.kind !== 'drawn' ? brief : '');
  const [lost, setLost] = useState(first?.kind === 'unknown' ? brief : '');
  const [own, setOwn] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const { spec, notes, hint, asked } = state;

  // The address always describes what is on screen, so it can be copied, refreshed or sent.
  useEffect(() => {
    const timer = setTimeout(() => { try { window.history.replaceState(window.history.state, '', spec ? `?${toQuery(spec)}` : window.location.pathname); } catch { /* the page works without it */ } }, 250);
    return () => clearTimeout(timer);
  }, [spec]);

  const mark = () => { setPast((list) => [...list.slice(-80), state]); setAhead([]); };
  const change = (next: State, remember = true) => {
    const count = (one: State) => one.spec?.edits?.items?.length ?? 0;
    if (count(next) > count(state) && !fits(next.spec?.edits)) { setState({ ...state, hint: 'That is as many pieces as one drawing can hold.' }); return; }
    if (!makeable(next.spec?.edits)) { setState({ ...state, hint: 'That is bigger than we can make.' }); return; }
    if (remember) mark(); setState(next.spec?.edits ? { ...next, spec: { ...next.spec, edits: rounded(next.spec.edits) } } : next);
  };
  const undo = () => { if (!past.length) return; setAhead([state, ...ahead]); setState(past[past.length - 1]); setPast(past.slice(0, -1)); };
  const redo = () => { if (!ahead.length) return; setPast([...past, state]); setState(ahead[0]); setAhead(ahead.slice(1)); };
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
  const blank = (called?: string) => { change({ ...empty, spec: { model: 'own', sizes: startSizes(findModel('own')!), units: 1, ...(called ? { name: called.slice(0, 60) } : {}) }, asked: called ?? '' }); setText(''); setLost(''); setOwn(false); show(); };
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
    } else if (reading.kind === 'unclear') setState({ ...state, hint: 'Say what to change, like 200mm taller, or 4 of them.' });
    else setLost(said);
  };

  return (
    <div className="draw">
      <form className="draw-ask" onSubmit={(event: FormEvent) => { event.preventDefault(); say(text.trim()); }}>
        <label htmlFor="draw-words" className="sr-only">{spec ? 'Say what to change' : 'Describe what you need'}</label>
        <span className="draw-words"><input id="draw-words" value={text} onChange={(event) => setText(event.target.value)} placeholder={spec ? '200mm taller' : 'Table for 200kg'} autoComplete="off" enterKeyHint="go" /><Speak onHeard={(said, done) => { setText(said); if (done) say(said.trim()); }} /></span>
        <button type="submit" className={spec ? 'secondary-button' : 'primary-button'}>{spec ? 'Change it' : 'Draw it'}</button>
        {spec && <button type="button" className="text-button draw-again" onClick={() => { change(empty); setText(''); setLost(''); }}>Draw something else</button>}
      </form>

      {lost && <p className="draw-lost" role="status">We cannot draw that from words yet. <button type="button" className="text-button" onClick={() => blank(lost)}>Draw it yourself</button> or <Link href={`${routeBrief(lost)}?brief=${encodeURIComponent(lost)}`}>send it to our team</Link></p>}

      <div ref={stage} className="draw-stage-top">
        {own ? <OwnShape onBack={() => setOwn(false)} /> : spec
          ? <Net onBack={() => { if (past.length) undo(); else setState(empty); }}><Studio key={spec.model} spec={spec} notes={notes} hint={hint} asked={asked}
              setSpec={(next, remember) => change({ ...state, spec: next, hint: '' }, remember)} mark={mark}
              undo={past.length ? undo : undefined} redo={ahead.length ? redo : undefined} /></Net>
          : <Starts onBlank={() => { blank(); }} onPick={(model) => { change({ ...empty, spec: { model: model.id, sizes: startSizes(model), units: 1 } }); setText(''); setLost(''); show(); }} onOwn={() => { setOwn(true); setLost(''); show(); }} />}
      </div>
    </div>
  );
}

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

function Studio({ spec, setSpec, mark, undo, redo, notes, hint, asked }: { spec: Spec; setSpec: (spec: Spec, remember?: boolean) => void; mark: () => void; undo?: () => void; redo?: () => void; notes: string[]; hint: string; asked: string }) {
  const router = useRouter();
  const model = findModel(spec.model) ?? models[0];
  const drawing = useMemo(() => draw(model, spec.sizes, spec.units, spec.holes, spec.edits), [model, spec]);
  const own = model.id === 'own';
  const nothing = !drawing.solids.length;
  const [tab, setTab] = useState<(typeof tabs)[number]>(own ? 'Edit' : '3D');
  const [tool, setTool] = useState<'select' | 'draw'>(own ? 'draw' : 'select');
  const [underlay, setUnderlay] = useState<Underlay | null>(null);
  const [team, setTeam] = useState(false);
  const [apart, setApart] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [view, setView] = useState<View>(['table', 'plate'].includes(model.id) ? 'top' : 'front');
  const [full, setFull] = useState(false);
  const [copied, setCopied] = useState(false);
  const pulled = useRef<{ edits: Edits; drawing: Drawing } | null>(null);
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  const lines = useMemo(() => drawing.pieces.flatMap((piece) => (piece.line ? [piece.line] : [])), [drawing]);
  const order = useMemo(() => quoteOrder(lines, { primer: false, delivery: 'collect', shared: true }), [lines]);
  const byHand = changedFrame(spec.edits);
  const strength = byHand ? null : holds(model, spec.sizes);
  const slow = useDeferredValue(drawing);
  const barred = ['guard', 'railing', 'gate'].includes(model.id);
  const widest = useMemo(() => (barred && hasEdits(spec.edits) ? widestOpening(slow) : null), [barred, slow, spec.edits]);
  const weak = Boolean(strength && spec.load && strength.kg < spec.load);
  const hasBoard = drawing.pieces.some((piece) => piece.material === 'wood');
  // A bar or shape across both leaves would weld a double gate shut.
  const shut = model.id === 'gate' && spec.sizes.leaves === 2 ? [...new Set((spec.edits?.items ?? []).filter((item) => { const rect = itemRect(item, 'front'); return rect.x < spec.sizes.width / 2 - 10 && rect.x + rect.w > spec.sizes.width / 2 + 10; }).map((item) => `${nameOf(item)} joins the two leaves, so the gate will not open.`))] : [];
  // The steel page only knows square and 45 degree ends, and lists of up to 60 lines. Anything else is priced by the team from the drawing.
  const odd = drawing.parts.some((part) => part.kind === 'slant' && part.lean?.some((lean) => Math.abs(lean) > 0.01 && Math.abs(Math.abs(lean) - 1) > 0.03));
  const twice = doubled(drawing);
  const tooLong = drawing.parts.some((part) => part.kind !== 'board' && (part.run ?? (part.kind === 'tube' ? part.length : Math.hypot(...part.to.map((n, i) => n - part.from[i])))) > 6000);
  const payable = !tooLong && lines.length > 0 && lines.length <= 60 && !odd && !twice.length && !shut.length && !drawing.engineer && !weak && canOrder(order, lines.length) && toQuery(spec).length < 1700; // a longer drawing goes to the team with its files
  const whole = drawing.pieces.length === 1; // one cut part, nothing to weld
  const loose = [...new Set(drawing.loose.map((id) => drawing.parts.find((part) => part.id === id)?.label ?? ''))].filter(Boolean);
  const gapping = Boolean(widest && widest.d > 100 && model.id !== 'gate');
  // Things to act on come first and look different from plain facts.
  const alerts = [...new Set([...notes, ...shut, ...(twice.length ? ['Two pieces are in exactly the same place. Move or remove one.'] : []), ...(tooLong ? ['A bar here is over 6m, the longest we cut in one piece. Make it shorter, or ask us.'] : []), ...loose.map((label) => `${label}: something here is not joined to the rest.`), ...(gapping ? [`Widest opening: ${widest!.d}mm. A small child can get through more than 100mm.`] : []), ...(weak ? [`Too weak for ${spec.load}kg. Make it shorter, or ask us.`] : [])])];
  const facts = [hint, ...(own && !nothing ? ['Strength not checked. Ask us if people or heavy things depend on it.'] : []), ...(widest && !gapping ? [`Widest opening: ${widest.d}mm.`] : []), ...(byHand && holds(model, spec.sizes) ? ['Changed by hand, so its strength is not estimated.'] : []), ...drawing.checks.filter((check) => !(widest && check.startsWith('Clear gap')))].filter(Boolean);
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
    const from = (spec.edits?.items ?? []).reduce((most, item) => Math.max(most, Number(item.id.slice(1))), 0);
    const holes = base.map((hole, i): Item => ({ id: `+${from + i + 1}`, type: 'shape', shape: 'circle', view: 'top', x: hole.y, y: hole.x, z: spec.sizes.thickness / 2, w: hole.d, h: hole.d, t: 5, cut: true }));
    setSpec({ ...spec, sizes: { ...spec.sizes, holes: 0 }, holes: undefined, edits: { ...spec.edits, items: [...(spec.edits?.items ?? []), ...holes] } });
  };
  const mustHold = (value: number) => setSpec({ ...spec, load: value || undefined, sizes: value ? strongEnough(model.id, spec.sizes, value) : spec.sizes });
  const makePdf = () => pdf(drawingPages({ ...drawing, checks: [...[...alerts, ...facts.slice(hint ? 1 : 0)], ...(strength ? [strengthWords(strength)] : [])] }, { title: name, about: model.params.filter((param) => !model.order.includes(param.key) && !(spec.holes && param.key === 'holes')).map((param) => `${param.label} ${shown(param, spec.sizes[param.key])}`).join(', '), date: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date()), places: hasEdits(spec.edits) }));

  const orderThis = () => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(CUT_LIST) || 'null') as { lines?: CutLine[]; options?: Partial<OrderOptions> } | null;
      let kept = (saved?.lines ?? []).filter((line) => lineErrors(line).length === 0);
      // Ordering the same thing again after a change replaces it.
      const list = waiting().filter((item) => without(kept, item.lines));
      const old = list.find((item) => item.model === model.id);
      if (old) kept = without(kept, old.lines) ?? kept;
      const next = [...list.filter((item) => item !== old), { model: model.id, url: `${window.location.origin}${window.location.pathname}?${toQuery(spec)}`, lines }];
      if (next.reduce((sum, item) => sum + item.url.length + 1, 0) > roomForLinks) { setTeam(true); return; }
      keepWaiting(next);
      window.localStorage.setItem(CUT_LIST, JSON.stringify({ lines: [...kept, ...lines], options: { primer: false, delivery: 'collect', ...saved?.options, shared: true } }));
    } catch {
      setTeam(true); // storage blocked: the drawing goes to the team instead of getting lost
      return;
    }
    router.push('/materials/steel/');
  };
  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}?${toQuery(spec)}`;
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) await navigator.share({ title: name, url });
      else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    } catch { /* closed without sending */ }
  };

  return (
    <>
      <div className={full ? 'draw-studio is-full' : 'draw-studio'}>
        <div className="draw-top">
          <div className="draw-tabs">
            {tabs.map((item) => <button key={item} type="button" aria-pressed={tab === item} onClick={() => { if (item === 'Edit') startEdit(); setTab(item); if (item !== 'Edit') setFull(false); }}>{item}</button>)}
          </div>
          <div className="draw-steps">
            <button type="button" onClick={undo} disabled={!undo} aria-label="Undo" title="Undo, Ctrl Z"><Icon name="undo" /></button>
            <button type="button" onClick={redo} disabled={!redo} aria-label="Redo" title="Redo, Ctrl Shift Z"><Icon name="redo" /></button>
            {!nothing && <Menu label="Download" icon="download">
              <button type="button" onClick={() => save(`${file}.pdf`, makePdf(), 'application/pdf')}>Drawing<i>PDF</i></button>
              {flatPieces(drawing.pieces).length > 0 && <button type="button" onClick={() => save(`${file}.dxf`, cuttingFile(drawing.pieces), 'application/dxf')}>Cutting file<i>DXF</i></button>}
              {hasStep(drawing) && <button type="button" onClick={() => save(`${file}.step`, stepFile(drawing, name, new Date()), 'model/step')}>3D file<i>STEP</i></button>}
              <button type="button" onClick={() => save(`${file} cut list.csv`, cutListCsv(drawing.pieces), 'text/csv')}>Cut list<i>CSV</i></button>
            </Menu>}
            {!nothing && <button type="button" className="draw-share" onClick={share} aria-label="Send a link" title="Send a link"><Icon name="share" /><span role="status">{copied ? 'Link copied' : 'Share'}</span></button>}
          </div>
        </div>
        <div className="draw-stage">
          {nothing && tab !== 'Edit' && <div className="draw-nothing"><p>Nothing drawn yet.</p><button type="button" className="secondary-button" onClick={() => setTab('Edit')}>Start drawing</button></div>}
          {tab === '3D' && !nothing && (
            <div className="draw-3d-wrap">
              <Model3D drawing={drawing} name={name} shape={model.id} picked={here} apart={apart} onPick={(id) => setPicked(id && !folded ? [id] : [])}
                handles={own ? [{ key: '@w', label: 'Width', value: whole3[0] }, { key: '@h', label: 'Height', value: whole3[1] }, { key: 'deep', label: 'Front to back', value: spec.sizes.deep, words: spec.sizes.deep ? undefined : 'Pull deep' }] : model.pull.map((key) => (key ? { key, label: model.params.find((param) => param.key === key)!.label, value: spec.sizes[key] } : null))}
                onPull={(key, value) => { if (!pulled.current) { mark(); pulled.current = { edits: spec.edits ?? {}, drawing }; } change(key, value, false); }} onPulled={() => { pulled.current = null; }}>
                <Picture art={pictureArt(drawing, { x: 8, y: 8, w: 84, h: 64 })} box={{ x: 0, y: 0, w: 100, h: 80 }} />
              </Model3D>
              {chosen && <p className="draw-chosen" role="status"><strong>{drawing.parts.find((part) => part.id === here[0])?.label}</strong>{chosen.size}</p>}
              {drawing.solids.length > 1 && !folded && !chosen && <button type="button" className="draw-apart" aria-pressed={apart} onClick={() => setApart(!apart)}>{apart ? 'Put together' : 'Take apart'}</button>}
            </div>
          )}
          {tab === 'Edit' && (flat
            ? <HoleEditor flat={flat} thickness={spec.sizes.thickness} size={spec.sizes.hole ?? 10} onChange={(holes) => setSpec({ ...spec, holes: holes.map((hole) => ({ ...hole, x: Math.round(hole.x), y: Math.round(hole.y) })) })} />
            : <Editor drawing={drawing} edits={spec.edits ?? {}} view={view} setView={setView} chosen={here} setChosen={setPicked} onChange={setEdits} mark={mark} full={full} onFull={() => setFull(!full)} widest={widest}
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
            {here.length > 0 && !folded && (tab === 'Edit' || tab === '3D') ? <Inspect key={here.join()} drawing={drawing} edits={spec.edits ?? {}} ids={here} view={view} deep={own && spec.sizes.deep > 0} onChange={setEdits} setChosen={setPicked} /> : <>
              {own ? <input className="draw-name" aria-label="What is it" placeholder="What is it?" maxLength={60} value={spec.name ?? ''} onChange={(event) => setSpec({ ...spec, name: event.target.value || undefined }, false)} /> : <h2>{model.name}</h2>}
              <div className="draw-rows">
            {own && !nothing && <><Size param={{ key: '@w', label: 'Width', min: 60, max: 12000, step: 10, start: 0, unit: 'mm' }} value={whole3[0]} onChange={(value) => change('@w', value)} /><Size param={{ key: '@h', label: 'Height', min: 60, max: 12000, step: 10, start: 0, unit: 'mm' }} value={whole3[1]} onChange={(value) => change('@h', value)} /></>}
            {model.params.filter((param) => !(own && nothing && param.key === 'deep')).filter((param) => !(param.key === 'hole' && !spec.sizes.holes && !spec.holes)).filter((param) => !(param.key === 'holes' && spec.holes) && !(spec.sizes.shape === 1 && ['width', 'corner'].includes(param.key))).map((param) => <Size key={param.key} param={param.key === 'length' && spec.sizes.shape === 1 ? { ...param, label: 'Across' } : param} value={spec.sizes[param.key]} onChange={(value) => change(param.key, value)} />)}
            {!nothing && <Size param={{ key: 'units', label: 'How many', min: 1, max: 500, step: 1, start: 1 }} value={spec.units} onChange={(value) => setSpec({ ...spec, units: Math.min(500, Math.max(1, Math.round(value))) })} />}
            {strength && <Size param={{ key: 'load', label: 'Must hold', min: 0, max: 100000, step: 10, start: 0 }} unit="kg" value={spec.load ?? 0} blank onChange={(value) => mustHold(Math.min(100000, Math.max(0, Math.round(value))))} />}
              </div>
            </>}
            {alerts.length > 0 && <ul className="draw-notes is-alert" role="status">{alerts.map((note) => <li key={note}>{note}</li>)}</ul>}
            {drawing.engineer && <p className="draw-engineer">{drawing.engineer}</p>}
            {strength && !weak && <p className="draw-strong"><strong>{strengthWords(strength).split('. ')[0]}.</strong> Our estimate, not an engineer&apos;s check.</p>}
            {facts.length > 0 && <ul className="draw-notes">{[...new Set(facts)].map((note) => <li key={note}>{note}</li>)}</ul>}
          </div>

          {!nothing && <div className="draw-price">
            <div className="draw-pay">
              {payable && <p className={order.total >= 1e7 ? 'draw-total is-long' : 'draw-total'} aria-live="polite">{formatNaira(order.total)}</p>}
              {payable ? <button type="button" className={notes.length ? 'secondary-button' : 'primary-button draw-go'} onClick={orderThis}>{whole ? 'Order this' : 'Order the steel'}</button>
                : !team && <button type="button" className="primary-button draw-go" onClick={() => setTeam(true)}>{teamWords}</button>}
            </div>
            {payable && <p className="draw-terms">{whole ? 'Made to this drawing.' : 'Steel cut to size, ready to weld.'}{hasBoard && ' Board not included.'} {inBrowser && (order.weightKg > 1000 ? 'Over a tonne, so we confirm the date.' : `Ready to send by ${formatDay(order.arrivalDate)}.`)} VAT included, plus delivery.</p>}
            {payable && !team && !(whole && model.id !== 'box' && !notes.length) && <button type="button" className={notes.length ? 'primary-button draw-go draw-build' : 'secondary-button draw-build'} onClick={() => setTeam(true)}>{teamWords}</button>}
          </div>}
        </div>
      </div>

      {team && <TeamForm model={model} name={name} drawing={drawing} load={spec.load} makeFiles={() => [new File([makePdf() as BlobPart], `${file}.pdf`, { type: 'application/pdf' })]} asked={asked} />}
    </>
  );
}

const strengthWords = ({ kg, where }: Holds) => `Holds about ${kg.toLocaleString('en-GB')}kg${where}${where.includes('arm') ? '' : ', spread evenly'}. Our estimate, not an engineer's check.`;

// The drawing goes to the team with the request, so nobody has to describe it twice.
function TeamForm({ model, name, drawing, load, makeFiles, asked }: { model: Model; name: string; drawing: Drawing; load?: number; makeFiles: () => File[]; asked: string }) {
  const [extra, setExtra] = useState('');
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the files follow the drawing
  const files = useMemo(makeFiles, [drawing, name, load]);
  const route = { name: `${model.id === 'own' ? 'Own design' : model.name} to make`, prefix: 'QD', button: drawing.engineer ? 'Send for checking' : 'Get my price', done: 'Drawing received. The price comes next.', next: 'We check it can be made, then reply within one working day with a price and a date.' };
  return (
    <section className="draw-team" ref={top}>
      <h2>We build it from this drawing.</h2>
      <RequestForm route={route} problem="" files={files} fields={{ Drawing: name, 'What they asked for': asked, 'Must hold': load ? `${load}kg` : '', 'Cut list': drawing.pieces.map((piece) => `${piece.quantity} x ${piece.label}: ${piece.size}`).join('\n'), Notes: extra }}>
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

export function Size({ param, value, unit = param.unit, blank = false, onChange }: { param: Param; value: number; unit?: string; blank?: boolean; onChange: (value: number) => void }) {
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
