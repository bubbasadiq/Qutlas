'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import RequestForm from '../../request/RequestForm';
import { Field } from '../../request/parts';
import { SteelProfile } from '../../SteelProfiles';
import { whatsappLink } from '../../lib/site-config';
import { describe, lineErrors, listed, maxBendThickness, sections, sheetGauges, weightOf, type CutLine, type LengthLine, type SectionKind, type SheetLine, type StockKind } from '../../lib/steel';

const kinds: StockKind[] = ['sheet', 'angle', 'flat', 'tube', 'pipe'];
const shortNames: Record<StockKind, string> = { sheet: 'Sheet', angle: 'Angle', flat: 'Flat bar', tube: 'Tube', pipe: 'Pipe' };
const firstSection = (kind: SectionKind) => sections.find((section) => section.kind === kind)!.id;
const newSheet = (): SheetLine => ({ type: 'sheet', thickness: 2, shape: 'rectangle', width: 500, length: 1000, holes: 0, holeDiameter: 10, bends: 0, quantity: 1 });
const newLength = (kind: SectionKind): LengthLine => ({ type: 'length', sectionId: firstSection(kind), length: 1000, ends: 'square', holes: 0, quantity: 1 });
const toNumber = (value: string) => (value.trim() === '' ? NaN : Number(value));
const mostLines = 60;

const route = { name: 'Steel cut to size', prefix: 'QC', button: 'Send for price', done: 'We have your cut list.', next: 'We reply within one working day with a price and a date.' };
const SAVED = 'qutlas-steel-cut-list';

// Parts go into a list, and the list goes to the team for a price.
export default function SteelList() {
  const [kind, setKind] = useState<StockKind>('sheet');
  const [draft, setDraft] = useState<CutLine>(newSheet());
  const [lines, setLines] = useState<CutLine[]>([]);
  const [primer, setPrimer] = useState(false);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false); // the second step: who it is for
  const [sent, setSent] = useState(false);

  // The list is still here after a reload, or when someone comes back later.
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    void Promise.resolve().then(() => {
      let kept: CutLine[] = [];
      try {
        const saved = JSON.parse(window.localStorage.getItem(SAVED) || 'null') as { lines?: CutLine[]; options?: { primer?: boolean } } | null;
        if (saved?.lines?.length && saved.lines.every((line) => lineErrors(line).length === 0)) kept = saved.lines.slice(0, mostLines);
        setPrimer(Boolean(saved?.options?.primer));
      } catch {
        // ignore a damaged or blocked store
      }
      setLines(kept);
      const asked = new URLSearchParams(window.location.search).get('kind');
      if (asked === 'angle' || asked === 'flat' || asked === 'tube' || asked === 'pipe') { setKind(asked); setDraft(newLength(asked)); }
      if (window.location.hash === '#send' && kept.length) setSending(true);
      setRestored(true);
    });
  }, []);
  useEffect(() => {
    if (!restored) return;
    try { window.localStorage.setItem(SAVED, JSON.stringify({ lines: sent ? [] : lines, options: { primer } })); } catch { /* storage blocked: the list just will not survive a reload */ }
  }, [lines, primer, restored, sent]);

  const errors = lineErrors(draft);
  const kg = useMemo(() => lines.reduce((sum, line) => sum + weightOf(line), 0), [lines]);
  const chooseKind = (next: StockKind) => { setKind(next); setDraft(next === 'sheet' ? newSheet() : newLength(next)); };
  const update = (patch: Partial<SheetLine> | Partial<LengthLine>) => setDraft((current) => ({ ...current, ...patch } as CutLine));
  const add = () => {
    if (errors.length || lines.length >= mostLines) return;
    setLines([...lines, draft]);
    setDraft(kind === 'sheet' ? { ...newSheet(), thickness: (draft as SheetLine).thickness } : { ...newLength(kind as SectionKind), sectionId: (draft as LengthLine).sectionId });
  };
  const drop = (index: number) => setLines((current) => { const left = current.filter((_, position) => position !== index); return left.some((line) => line.type !== 'joining') ? left : []; }); // joining goes with the steel it joins
  const turn = (next: boolean) => { setSending(next); document.querySelector('.steel-list')?.scrollIntoView({ block: 'start' }); };

  const words = `${listed(lines)}\n${primer ? 'Red oxide primer' : 'No primer'}`;
  const ask = whatsappLink(lines.length ? `Hello Qutlas, I would like a price for this steel:\n\n${words}` : 'Hello Qutlas, I have a question about steel cut to size.');
  const sheet = draft.type === 'sheet' ? draft : null;
  const length = draft.type === 'length' ? draft : null;
  const step2 = sending && lines.length > 0;

  return (
    <div className={sent ? 'steel-list is-sent' : 'steel-list'}>
      {step2 ? (
        <div className="steel-main">
          {!sent && <button type="button" className="text-button" onClick={() => turn(false)}>Back to my parts</button>}
          <RequestForm route={route} problem="" files={[]} lines={lines} fields={{ 'Cut list': words, Notes: note }} onSent={() => setSent(true)}>
            <Field label="Note for the workshop" optional><textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} /></Field>
          </RequestForm>
        </div>
      ) : (
        <div className="steel-main">
          <div className="steel-kinds" role="group" aria-label="What do you need">
            {kinds.map((item) => <button key={item} type="button" aria-pressed={kind === item} onClick={() => chooseKind(item)}><SteelProfile kind={item} />{shortNames[item]}</button>)}
            <Link href="/materials/steel/made"><svg className="profile" viewBox="0 0 60 48" width="60" height="48" aria-hidden="true"><path d="M14 2h23l9 9v36H14zM19 7v35h22V15h-8V7z" fillRule="evenodd" /></svg>My drawing</Link>
          </div>

          {sheet && (
            <div className="ask-row">
              <Field label="Thickness"><select value={sheet.thickness} onChange={(event) => update({ thickness: Number(event.target.value) })}>{sheetGauges.map((gauge) => <option key={gauge.thickness} value={gauge.thickness}>{gauge.label}</option>)}</select></Field>
              <Field label="Shape"><select value={sheet.shape} onChange={(event) => update({ shape: event.target.value as SheetLine['shape'], bends: 0 })}><option value="rectangle">Rectangle</option><option value="disc">Disc</option></select></Field>
              {sheet.shape === 'rectangle' ? <>
                <NumberField label="Width" unit="mm" value={sheet.width} onChange={(width) => update({ width })} />
                <NumberField label="Length" unit="mm" value={sheet.length} onChange={(long) => update({ length: long })} />
              </> : <NumberField label="Diameter" unit="mm" value={sheet.width} onChange={(width) => update({ width })} />}
              <NumberField label="Holes in each" value={sheet.holes} onChange={(holes) => update({ holes })} />
              {sheet.holes > 0 && <NumberField label="Hole diameter" unit="mm" value={sheet.holeDiameter} onChange={(holeDiameter) => update({ holeDiameter })} />}
              {sheet.shape === 'rectangle' && sheet.thickness <= maxBendThickness && <NumberField label="Bends in each" value={sheet.bends} onChange={(bends) => update({ bends })} />}
              <NumberField label="Quantity" value={sheet.quantity} onChange={(quantity) => update({ quantity })} />
            </div>
          )}

          {length && (
            <div className="ask-row">
              <Field label="Size"><select value={length.sectionId} onChange={(event) => update({ sectionId: event.target.value })}>{sections.filter((section) => section.kind === kind).map((section) => <option key={section.id} value={section.id}>{section.label}</option>)}</select></Field>
              <NumberField label="Length" unit="mm" value={length.length} onChange={(long) => update({ length: long })} />
              <NumberField label="Quantity" value={length.quantity} onChange={(quantity) => update({ quantity })} />
              <Field label="Ends"><select value={length.ends} onChange={(event) => update({ ends: event.target.value as LengthLine['ends'] })}><option value="square">Square</option><option value="mitre-one">One end at 45°</option><option value="mitre-both">Both ends at 45°</option></select></Field>
              <NumberField label="Holes in each" value={length.holes} onChange={(holes) => update({ holes })} />
            </div>
          )}

          <div className="steel-add-row" aria-live="polite">
            <button type="button" className={lines.length ? 'secondary-button' : 'primary-button'} onClick={add} disabled={errors.length > 0 || lines.length >= mostLines}>{lines.length ? 'Add this too' : 'Add to cut list'}</button>
            {errors.length > 0 ? <p className="ask-error">{errors[0]}</p> : lines.length >= mostLines && <p className="ask-error">That is as many as one list takes. Send this one first.</p>}
          </div>
        </div>
      )}

      {!sent && <aside className="steel-summary" aria-labelledby="steel-total">
        <h2 id="steel-total">Your cut list</h2>
        {lines.length === 0 ? <p>Nothing in it yet.</p> : <>
          <ul className="steel-lines">
            {lines.map((line, index) => { const { title, detail } = describe(line); return (
              <li key={index}>
                <div><h3>{title}</h3><p>{detail}</p></div>
                {!step2 && <button type="button" className="text-button" onClick={() => drop(index)} aria-label={`Remove ${title}`}>Remove</button>}
              </li>
            ); })}
          </ul>
          {step2 ? <p>{primer ? 'Red oxide primer' : 'No primer'}</p> : <label className="steel-primer"><input type="checkbox" checked={primer} onChange={(event) => setPrimer(event.target.checked)} />Red oxide primer</label>}
          <p>About {kg < 10 ? kg.toFixed(1) : Math.round(kg).toLocaleString('en-GB')}kg</p>
          {!step2 && <button type="button" className="primary-button" onClick={() => turn(true)}>Send for price</button>}
        </>}
        {ask && <a className="steel-ask" href={ask} target="_blank" rel="noreferrer">Ask on WhatsApp</a>}
      </aside>}
    </div>
  );
}

function NumberField({ label, unit, value, onChange }: { label: string; unit?: string; value: number; onChange: (value: number) => void }) {
  const [text, setText] = useState(Number.isFinite(value) ? String(value) : '');
  const [shown, setShown] = useState(value);
  // Follow the value when the part is reset from outside, without fighting the visitor's typing.
  if (value !== shown && !(Number.isNaN(value) && Number.isNaN(shown))) {
    setShown(value);
    if (toNumber(text) !== value) setText(Number.isFinite(value) ? String(value) : '');
  }
  return <Field label={label} unit={unit}><input inputMode="decimal" value={text} onChange={(event) => { setText(event.target.value); onChange(toNumber(event.target.value)); }} /></Field>;
}
