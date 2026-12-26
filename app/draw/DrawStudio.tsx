'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { pictureArt, viewArt, viewSize, type View } from '../lib/draw/art';
import { cuttingFile, cutListCsv, drawingPages, flatPieces, pdf } from '../lib/draw/files';
import { fromQuery, toQuery } from '../lib/draw/link';
import { crowded, draw, findModel, models, settle, startSizes, type Drawing, type Model, type Param } from '../lib/draw/models';
import { readRequest, type Spec } from '../lib/draw/read';
import { hasStep, stepFile } from '../lib/draw/step';
import { holds, strongEnough, type Holds } from '../lib/draw/strength';
import { routeBrief } from '../lib/route-brief';
import { formatDay, formatNaira, lineErrors, quoteOrder, type CutLine, type OrderOptions } from '../lib/steel';
import { canOrder } from '../lib/steel-order';
import RequestForm from '../request/RequestForm';
import { Field } from '../request/parts';
import HoleEditor from './HoleEditor';
import Model3D from './Model3D';
import OwnShape from './OwnShape';
import Picture from './Picture';
import Plan from './Plan';
import { save } from './save';

const CUT_LIST = 'qutlas-steel-cut-list';
const DRAWN = 'qutlas-drawn-lines'; // what this page last put in the cut list, so ordering again replaces it
const tabs = ['3D', 'Drawing', 'Cut list'] as const;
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

  const change = (next: State, remember = true) => { if (remember) setPast((list) => [...list.slice(-40), state]); setState(next); };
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
        <span className="draw-words"><input id="draw-words" value={text} onChange={(event) => setText(event.target.value)} placeholder={spec ? 'Make it 200mm taller' : 'Table to hold 200kg'} autoComplete="off" enterKeyHint="go" /><Speak onHeard={(said, done) => { setText(said); if (done) say(said.trim()); }} /></span>
        <button type="submit" className={spec ? 'secondary-button' : 'primary-button'}>{spec ? 'Change it' : 'Draw it'}</button>
      </form>

      {lost && <p className="draw-lost" role="status">That one needs a person. <Link href={`${routeBrief(lost)}?brief=${encodeURIComponent(lost)}`}>Send it to our team</Link></p>}

      <div ref={stage} className="draw-stage-top">
        {own ? <OwnShape onBack={() => setOwn(false)} /> : spec
          ? <Studio key={spec.model} spec={spec} notes={notes} hint={hint} asked={asked}
              setSpec={(next, remember) => change({ ...state, spec: next, hint: '' }, remember)} mark={() => setPast((list) => [...list.slice(-40), state])}
              undo={past.length ? () => { setState(past[past.length - 1]); setPast(past.slice(0, -1)); } : undefined}
              startAgain={() => { change(empty); setText(''); }} />
          : <Starts onPick={(model) => { change({ ...empty, spec: { model: model.id, sizes: startSizes(model), units: 1 } }); setText(''); setLost(''); show(); }} onOwn={() => { setOwn(true); setLost(''); show(); }} />}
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

function Starts({ onPick, onOwn }: { onPick: (model: Model) => void; onOwn: () => void }) {
  const box = { x: 0, y: 0, w: 100, h: 80 };
  return (
    <ul className="draw-starts">
      {shelfOrder.map((id) => {
        const model = findModel(id)!;
        return <li key={id}><button type="button" onClick={() => onPick(model)}><Picture art={pictureArt(draw(model, startSizes(model), 1), { x: 4, y: 4, w: 92, h: 72 }, 0.3)} box={box} /><strong>{model.name}</strong></button></li>;
      })}
      <li><button type="button" onClick={onOwn}><svg viewBox="0 0 100 80" aria-hidden="true"><path d="M50 8c5 13 14 15 25 13-3 11 1 19 13 25-13 3-18 11-16 24-11-4-20 0-26 6-6-8-14-11-25-7 3-13-1-21-13-26 12-4 16-12 13-23 12 3 22 0 29-12Zm0 25a11 11 0 1 0 0 22 11 11 0 0 0 0-22Z" fill="#c3ccd5" stroke="#14152e" strokeWidth=".4" fillRule="evenodd" /></svg><strong>Your logo or shape</strong></button></li>
    </ul>
  );
}

function Studio({ spec, setSpec, mark, undo, notes, hint, asked, startAgain }: { spec: Spec; setSpec: (spec: Spec, remember?: boolean) => void; mark: () => void; undo?: () => void; notes: string[]; hint: string; asked: string; startAgain: () => void }) {
  const router = useRouter();
  const model = findModel(spec.model) ?? models[0];
  const drawing = useMemo(() => draw(model, spec.sizes, spec.units, spec.holes), [model, spec]);
  const [tab, setTab] = useState<(typeof tabs)[number]>('3D');
  const [team, setTeam] = useState(false);
  const [apart, setApart] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const pulled = useRef(false);
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  const lines = useMemo(() => drawing.pieces.flatMap((piece) => (piece.line ? [piece.line] : [])), [drawing]);
  const order = useMemo(() => quoteOrder(lines, { primer: false, delivery: 'collect', shared: true }), [lines]);
  const strength = holds(model, spec.sizes);
  const weak = Boolean(strength && spec.load && strength.kg < spec.load);
  const hasBoard = drawing.pieces.some((piece) => piece.material === 'wood');
  const payable = lines.length > 0 && !drawing.engineer && !weak && canOrder(order, lines.length);
  const whole = drawing.pieces.length === 1; // one cut part, nothing to weld
  const remarks = [hint, ...notes, ...(weak ? [`Too weak for ${spec.load}kg. Make it shorter, or ask us.`] : []), ...drawing.checks].filter(Boolean);
  const chosen = drawing.pieces.find((piece) => piece.key === picked);
  const flat = model.id === 'plate' ? drawing.pieces[0].flat : undefined;
  const name = `${spec.units > 1 ? `${spec.units} ${model.many}` : model.name}, ${model.order.map((key) => spec.sizes[key]).join(' x ')}mm`;
  const file = `Qutlas ${model.name.toLowerCase()} ${model.order.map((key) => spec.sizes[key]).join('x')}`;

  // Holes placed by hand stay where they are for as long as the new size has room for them.
  const change = (key: string, value: number, remember = true) => {
    let sizes = settle(model, { ...spec.sizes, [key]: value });
    if (spec.load && !['tube', 'thickness'].includes(key)) sizes = strongEnough(model.id, sizes, spec.load);
    const moved = key === 'holes' ? undefined : spec.holes?.map((hole) => (key === 'hole' ? { ...hole, d: sizes.hole } : hole));
    const cut = moved && draw(model, sizes, 1, moved).pieces[0];
    setSpec({ ...spec, sizes, holes: cut?.flat && !crowded(cut.flat, sizes.thickness) ? moved : undefined }, remember);
  };
  const mustHold = (value: number) => setSpec({ ...spec, load: value || undefined, sizes: value ? strongEnough(model.id, spec.sizes, value) : spec.sizes });
  const makePdf = () => pdf(drawingPages({ ...drawing, checks: [...remarks.slice(hint ? 1 : 0), ...(strength ? [strengthWords(strength)] : [])] }, { title: name, about: model.params.filter((param) => !model.order.includes(param.key) && !(spec.holes && param.key === 'holes')).map((param) => `${param.label} ${shown(param, spec.sizes[param.key])}`).join(', '), date: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date()) }));

  const orderThis = () => {
    try {
      const read = <T,>(key: string) => JSON.parse(window.localStorage.getItem(key) || 'null') as T | null;
      const saved = read<{ lines?: CutLine[]; options?: Partial<OrderOptions> }>(CUT_LIST);
      const before = (read<CutLine[]>(DRAWN) ?? []).map((line) => JSON.stringify(line));
      const kept = (saved?.lines ?? []).filter((line) => {
        const at = before.indexOf(JSON.stringify(line));
        if (at >= 0) before.splice(at, 1);
        return at < 0 && lineErrors(line).length === 0;
      });
      window.localStorage.setItem(CUT_LIST, JSON.stringify({ lines: [...kept, ...lines], options: { primer: false, delivery: 'collect', ...saved?.options, shared: true } }));
      window.localStorage.setItem(DRAWN, JSON.stringify(lines));
    } catch {
      // storage blocked: the steel page opens empty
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
      <div className="draw-studio">
        <div className="draw-stage">
          <div className="draw-tabs">
            {tabs.map((item) => <button key={item} type="button" aria-pressed={tab === item} onClick={() => setTab(item)}>{item}</button>)}
            <button type="button" className="draw-undo" onClick={undo} disabled={!undo} aria-label="Undo"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 5 3.5 9.5 8 14M4 9.5h10a5.5 5.5 0 0 1 0 11h-3" /></svg></button>
          </div>
          {tab === '3D' && (
            <div className="draw-3d-wrap">
              <Model3D drawing={drawing} name={name} shape={model.id} picked={picked} apart={apart} onPick={setPicked}
                handles={model.pull.map((key) => (key ? { key, label: model.params.find((param) => param.key === key)!.label, value: spec.sizes[key] } : null))}
                onPull={(key, value) => { if (!pulled.current) { mark(); pulled.current = true; } change(key, value, false); }} onPulled={() => { pulled.current = false; }}>
                <Picture art={pictureArt(drawing, { x: 8, y: 8, w: 84, h: 64 })} box={{ x: 0, y: 0, w: 100, h: 80 }} />
              </Model3D>
              {chosen && <p className="draw-chosen" role="status"><strong>{chosen.label}</strong>{chosen.size}, {chosen.quantity} needed</p>}
              {drawing.solids.length > 1 && !drawing.solids.some((solid) => solid.seam) && !chosen && <button type="button" className="draw-apart" aria-pressed={apart} onClick={() => setApart(!apart)}>{apart ? 'Put together' : 'Take apart'}</button>}
            </div>
          )}
          {tab === 'Drawing' && (flat
            ? <HoleEditor flat={flat} thickness={spec.sizes.thickness} size={spec.sizes.hole} onChange={(holes) => setSpec({ ...spec, holes: holes.map((hole) => ({ ...hole, x: Math.round(hole.x), y: Math.round(hole.y) })) })} />
            : <div className="draw-views">{(['front', 'side', 'top'] as View[]).map((view) => <Sheet key={view} drawing={drawing} view={view} />)}</div>)}
          {tab === 'Cut list' && (
            <div className="draw-list"><table>
              <thead><tr><th>Part</th><th>Size</th><th>How many</th></tr></thead>
              <tbody>{drawing.pieces.map((piece) => <tr key={piece.key}><td>{piece.label}</td><td>{piece.size}</td><td>{piece.quantity}</td></tr>)}</tbody>
            </table><Plan pieces={drawing.pieces} /></div>
          )}
          <div className="draw-files">
            <button type="button" className="text-button" onClick={() => save(`${file}.pdf`, makePdf(), 'application/pdf')}>Drawing, PDF</button>
            {flatPieces(drawing.pieces).length > 0 && <button type="button" className="text-button" onClick={() => save(`${file}.dxf`, cuttingFile(drawing.pieces), 'application/dxf')}>Cutting file, DXF</button>}
            {hasStep(drawing) && <button type="button" className="text-button" onClick={() => save(`${file}.step`, stepFile(drawing, name, new Date()), 'model/step')}>3D file, STEP</button>}
            <button type="button" className="text-button" onClick={() => save(`${file} cut list.csv`, cutListCsv(drawing.pieces), 'text/csv')}>Cut list, CSV</button>
            <button type="button" className="text-button" onClick={share}>{copied ? 'Link copied' : 'Send a link'}</button>
          </div>
        </div>

        <div className="draw-side">
          <h2>{model.name}</h2>
          <div className="draw-sizes">
            {model.params.filter((param) => !(param.key === 'holes' && spec.holes) && !(spec.sizes.shape === 1 && ['width', 'corner'].includes(param.key))).map((param) => <Size key={param.key} param={param.key === 'length' && spec.sizes.shape === 1 ? { ...param, label: 'Across' } : param} value={spec.sizes[param.key]} onChange={(value) => change(param.key, value)} />)}
            <Size param={{ key: 'units', label: 'How many', min: 1, max: 500, step: 1, start: 1 }} value={spec.units} onChange={(value) => setSpec({ ...spec, units: Math.min(500, Math.max(1, Math.round(value))) })} />
            {strength && <Size param={{ key: 'load', label: 'Must hold', min: 0, max: 100000, step: 10, start: 0 }} unit="kg" value={spec.load ?? 0} blank onChange={(value) => mustHold(Math.min(100000, Math.max(0, Math.round(value))))} />}
          </div>
          {strength && !weak && <p className="draw-strong"><strong>{strengthWords(strength).split('. ')[0]}.</strong> Our estimate, not an engineer&apos;s check.</p>}
          {remarks.length > 0 && <ul className="draw-notes">{remarks.map((note) => <li key={note}>{note}</li>)}</ul>}
          {drawing.engineer && <p className="draw-engineer">{drawing.engineer}</p>}

          <div className="draw-price" aria-live="polite">
            {payable && (
              <>
                <p className={order.total >= 1e7 ? 'plate-total is-long' : 'plate-total'}>{formatNaira(order.total)}</p>
                <p>{whole ? 'Made to this drawing.' : 'Steel cut to size, ready to weld.'}{hasBoard && ' Board not included.'}<br />{inBrowser && <>{order.weightKg > 1000 ? 'Over a tonne, so we confirm the date.' : `Ready to send by ${formatDay(order.arrivalDate)}.`}<br /></>}VAT included, plus delivery.</p>
                <button type="button" className={notes.length ? 'secondary-button' : 'primary-button draw-go'} onClick={orderThis}>{whole ? 'Order this' : 'Order the steel'}</button>
              </>
            )}
            {!team && !(payable && whole && model.id !== 'box' && !notes.length) && <button type="button" className={payable && !notes.length ? 'secondary-button' : 'primary-button draw-go'} onClick={() => setTeam(true)}>{drawing.engineer ? 'Get it checked and priced' : notes.length || weak ? 'Ask us to check it' : payable ? 'Have it built' : 'Get my price'}</button>}
          </div>
          <button type="button" className="text-button" onClick={startAgain}>Draw something else</button>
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
  const route = { name: `${model.name} to make`, prefix: 'QD', button: drawing.engineer ? 'Send for checking' : 'Get my price', done: 'Drawing received. The price comes next.', next: 'We check it can be made, then reply within one working day with a price and a date.' };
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
