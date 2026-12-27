'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { pictureArt, viewArt, viewSize, type View } from '../lib/draw/art';
import { cuttingFile, cutListCsv, drawingPages, flatPieces, pdf } from '../lib/draw/files';
import { draw, findModel, models, settle, startSizes, type Drawing, type Model, type Param } from '../lib/draw/models';
import { readRequest, type Spec } from '../lib/draw/read';
import { routeBrief } from '../lib/route-brief';
import { formatDay, formatNaira, lineErrors, quoteOrder, type CutLine, type OrderOptions } from '../lib/steel';
import { canOrder } from '../lib/steel-order';
import RequestForm from '../request/RequestForm';
import { Field } from '../request/parts';
import Model3D from './Model3D';
import Picture from './Picture';

const CUT_LIST = 'qutlas-steel-cut-list';
const DRAWN = 'qutlas-drawn-lines'; // what this page last put in the cut list, so ordering again replaces it
const tabs = ['3D', 'Drawing', 'Cut list'] as const;
const startText: Record<string, string> = { table: 'Table', gate: 'Gate', guard: 'Window guard', railing: 'Railing', rack: 'Rack', cabinet: 'Cabinet', bracket: 'Bracket', box: 'Box', plate: 'Plate' };
const shelfOrder = ['table', 'gate', 'cabinet', 'bracket', 'rack', 'guard', 'railing', 'box', 'plate'];
const never = () => () => {};

export default function DrawStudio() {
  const brief = useSearchParams().get('brief') ?? '';
  const [first] = useState(() => (brief ? readRequest(brief) : null));
  const [spec, setSpec] = useState<Spec | null>(first?.kind === 'drawn' ? first.spec : null);
  const [asked, setAsked] = useState(brief); // everything said so far, for the team
  const [text, setText] = useState(first && first.kind !== 'drawn' ? brief : '');
  const [notes, setNotes] = useState<string[]>(first?.kind === 'drawn' ? first.notes : []); // asked for, but not in the drawing
  const [hint, setHint] = useState(first?.kind === 'drawn' ? limitedTo(first.limited) : ''); // about the last change only
  const [lost, setLost] = useState(first?.kind === 'unknown' ? brief : '');
  const stage = useRef<HTMLDivElement>(null);

  const open = (next: Spec) => { setSpec(next); setLost(''); requestAnimationFrame(() => stage.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })); };
  const send = (event: FormEvent) => {
    event.preventDefault();
    const said = text.trim();
    if (!said) return;
    const reading = readRequest(said, spec);
    if (reading.kind === 'drawn') {
      const same = spec?.model === reading.spec.model;
      setHint(limitedTo(reading.limited));
      setNotes([...new Set([...(same ? notes : []), ...reading.notes])]);
      setAsked(same && asked ? `${asked}. ${said}` : said);
      setText('');
      open(reading.spec);
    } else if (reading.kind === 'unclear') setHint('Say what to change, like 200mm taller, or 4 of them.');
    else setLost(said);
  };

  return (
    <div className="draw">
      <form className="draw-ask" onSubmit={send}>
        <label htmlFor="draw-words" className="sr-only">{spec ? 'Say what to change' : 'Describe what you need'}</label>
        <input id="draw-words" value={text} onChange={(event) => setText(event.target.value)} placeholder={spec ? 'Make it 200mm taller' : 'Table, 1.2m by 600mm, 750 high'} autoComplete="off" enterKeyHint="go" />
        <button type="submit" className={spec ? 'secondary-button' : 'primary-button'}>{spec ? 'Change it' : 'Draw it'}</button>
      </form>

      {lost && <p className="draw-lost" role="status">That one needs a person. <Link href={`${routeBrief(lost)}?brief=${encodeURIComponent(lost)}`}>Send it to our team</Link></p>}

      <div ref={stage} className="draw-stage-top">
        {spec
          ? <Studio key={spec.model} spec={spec} setSpec={(next) => { setSpec(next); setHint(''); }} notes={notes} hint={hint} asked={asked} startAgain={() => { setSpec(null); setNotes([]); setHint(''); setAsked(''); setText(''); }} />
          : <Starts onPick={(model) => { setNotes([]); setHint(''); setAsked(''); setText(''); open({ model: model.id, sizes: startSizes(model), units: 1 }); }} />}
      </div>
    </div>
  );
}

const limitedTo = (limited: string[]) => (limited.length ? `${limited.join(', ')} set to the nearest we can make.` : '');

function Starts({ onPick }: { onPick: (model: Model) => void }) {
  const box = { x: 0, y: 0, w: 100, h: 80 };
  return (
    <ul className="draw-starts">
      {shelfOrder.map((id) => {
        const model = findModel(id)!;
        return <li key={id}><button type="button" onClick={() => onPick(model)}><Picture art={pictureArt(draw(model, startSizes(model), 1), { x: 4, y: 4, w: 92, h: 72 }, 0.3)} box={box} /><strong>{startText[id]}</strong></button></li>;
      })}
    </ul>
  );
}

function Studio({ spec, setSpec, notes, hint, asked, startAgain }: { spec: Spec; setSpec: (spec: Spec) => void; notes: string[]; hint: string; asked: string; startAgain: () => void }) {
  const router = useRouter();
  const model = findModel(spec.model) ?? models[0];
  const drawing = useMemo(() => draw(model, spec.sizes, spec.units), [model, spec]);
  const [tab, setTab] = useState<(typeof tabs)[number]>('3D');
  const [team, setTeam] = useState(false);
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  const lines = useMemo(() => drawing.pieces.flatMap((piece) => (piece.line ? [piece.line] : [])), [drawing]);
  const order = useMemo(() => quoteOrder(lines, { primer: false, delivery: 'collect', shared: true }), [lines]);
  const hasBoard = drawing.pieces.some((piece) => piece.material === 'wood');
  const payable = lines.length > 0 && !drawing.engineer && canOrder(order, lines.length);
  const whole = drawing.pieces.length === 1; // one cut part, nothing to weld
  const remarks = [hint, ...notes, ...drawing.checks].filter(Boolean);
  const name = `${spec.units > 1 ? `${spec.units} ${model.many}` : model.name}, ${model.order.map((key) => spec.sizes[key]).join(' x ')}mm`;
  const file = `Qutlas ${model.name.toLowerCase()} ${model.order.map((key) => spec.sizes[key]).join('x')}`;

  const change = (key: string, value: number) => setSpec({ ...spec, sizes: settle(model, { ...spec.sizes, [key]: value }) });
  const makePdf = () => pdf(drawingPages({ ...drawing, checks: [...notes, ...drawing.checks] }, { title: name, about: model.params.filter((param) => !model.order.includes(param.key)).map((param) => `${param.label} ${shown(param, spec.sizes[param.key])}`).join(', '), date: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date()) }));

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

  return (
    <>
      <div className="draw-studio">
        <div className="draw-stage">
          <div className="draw-tabs">{tabs.map((item) => <button key={item} type="button" aria-pressed={tab === item} onClick={() => setTab(item)}>{item}</button>)}</div>
          {tab === '3D' && <Model3D drawing={drawing} name={name} shape={model.id}><Picture art={pictureArt(drawing, { x: 8, y: 8, w: 84, h: 64 })} box={{ x: 0, y: 0, w: 100, h: 80 }} /></Model3D>}
          {tab === 'Drawing' && <div className="draw-views">{(['front', 'side', 'top'] as View[]).map((view) => <Sheet key={view} drawing={drawing} view={view} />)}</div>}
          {tab === 'Cut list' && (
            <div className="draw-list"><table>
              <thead><tr><th>Part</th><th>Size</th><th>How many</th></tr></thead>
              <tbody>{drawing.pieces.map((piece) => <tr key={piece.label + piece.size}><td>{piece.label}</td><td>{piece.size}</td><td>{piece.quantity}</td></tr>)}</tbody>
            </table></div>
          )}
          <div className="draw-files">
            <button type="button" className="text-button" onClick={() => save(`${file}.pdf`, makePdf(), 'application/pdf')}>Drawing, PDF</button>
            {flatPieces(drawing.pieces).length > 0 && <button type="button" className="text-button" onClick={() => save(`${file}.dxf`, cuttingFile(drawing.pieces), 'application/dxf')}>Cutting file, DXF</button>}
            <button type="button" className="text-button" onClick={() => save(`${file} cut list.csv`, cutListCsv(drawing.pieces), 'text/csv')}>Cut list, CSV</button>
          </div>
        </div>

        <div className="draw-side">
          <h2>{model.name}</h2>
          <div className="draw-sizes">
            {model.params.map((param) => <Size key={param.key} param={param} value={spec.sizes[param.key]} onChange={(value) => change(param.key, value)} />)}
            <Size param={{ key: 'units', label: 'How many', min: 1, max: 500, step: 1, start: 1 }} value={spec.units} onChange={(value) => setSpec({ ...spec, units: Math.min(500, Math.max(1, Math.round(value))) })} />
          </div>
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
            {!team && !(payable && whole && model.id !== 'box' && !notes.length) && <button type="button" className={payable && !notes.length ? 'secondary-button' : 'primary-button draw-go'} onClick={() => setTeam(true)}>{drawing.engineer ? 'Get it checked and priced' : notes.length ? 'Ask us to check it' : payable ? 'Have it built' : 'Get my price'}</button>}
          </div>
          <button type="button" className="text-button" onClick={startAgain}>Draw something else</button>
        </div>
      </div>

      {team && <TeamForm model={model} name={name} drawing={drawing} makeFiles={() => [new File([makePdf() as BlobPart], `${file}.pdf`, { type: 'application/pdf' })]} asked={asked} />}
    </>
  );
}

// The drawing goes to the team with the request, so nobody has to describe it twice.
function TeamForm({ model, name, drawing, makeFiles, asked }: { model: Model; name: string; drawing: Drawing; makeFiles: () => File[]; asked: string }) {
  const [extra, setExtra] = useState('');
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the files follow the drawing
  const files = useMemo(makeFiles, [drawing, name]);
  const route = { name: `${model.name} to make`, prefix: 'QD', button: drawing.engineer ? 'Send for checking' : 'Get my price', done: 'Drawing received. The price comes next.', next: 'We check it can be made, then reply within one working day with a price and a date.' };
  return (
    <section className="draw-team" ref={top}>
      <h2>We build it from this drawing.</h2>
      <RequestForm route={route} problem="" files={files} fields={{ Drawing: name, 'What they asked for': asked, 'Cut list': drawing.pieces.map((piece) => `${piece.quantity} x ${piece.label}: ${piece.size}`).join('\n'), Notes: extra }}>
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

function Size({ param, value, onChange }: { param: Param; value: number; onChange: (value: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  if (param.choices) return <Field label={param.label}><select value={value} onChange={(event) => onChange(Number(event.target.value))}>{param.choices.map((choice, index) => <option key={choice} value={choice}>{param.names ? param.names[index] : `${choice} mm`}</option>)}</select></Field>;
  const done = () => { if (typed !== null && (Number(typed) > 0 || typed === '0')) onChange(Number(typed)); setTyped(null); };
  return (
    <Field label={param.label} unit={param.unit}>
      <input inputMode="numeric" value={typed ?? String(value)} onChange={(event) => setTyped(event.target.value.replace(/[^\d.]/g, ''))} onFocus={(event) => event.target.select()} onBlur={done}
        onKeyDown={(event) => {
          if (event.key === 'Enter') { event.preventDefault(); done(); }
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); setTyped(null); onChange(value + (event.key === 'ArrowUp' ? param.step : -param.step)); }
        }} />
    </Field>
  );
}

function save(name: string, data: string | Uint8Array, type: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
