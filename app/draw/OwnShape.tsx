'use client';

import { ChangeEvent, CSSProperties, useMemo, useRef, useState } from 'react';
import { trace, traceFile } from '../lib/draw/trace';
import { sheetGauges } from '../lib/steel';
import RequestForm from '../request/RequestForm';
import { Choices, Field } from '../request/parts';
import Dialog from './Dialog';
import Icon from './Icon';
import Panel, { Tabs } from './Panel';
import { useLayout, useNarrow } from './panels';
import { save } from './save';
import Tips from './Tips';

type Picture = { pixels: Uint8ClampedArray; w: number; h: number; file: File };
const route = { name: 'Own shape to cut', prefix: 'QS', button: 'Get my price', done: 'Shape received. The price comes next.', next: 'We check it can be cut, then reply within one working day with a price and a date.' };

// A logo or shape from a picture, turned into a cutting file.
export default function OwnShape({ onBack }: { onBack: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [picture, setPicture] = useState<Picture | null>(null);
  const [problem, setProblem] = useState('');
  const [swap, setSwap] = useState(false);
  const [wide, setWide] = useState('400');
  const [thickness, setThickness] = useState(3);
  const [quantity, setQuantity] = useState('1');
  const [team, setTeam] = useState(false);
  const [layout, setLayout] = useLayout();
  const [sheet, setSheet] = useState(false);
  const narrow = useNarrow();
  const traced = useMemo(() => (picture ? trace(picture.pixels, picture.w, picture.h, swap) : null), [picture, swap]);
  const width = Math.min(2400, Math.max(20, Number(wide) || 400));
  const tall = traced?.width ? Math.round((traced.height / traced.width) * width) : 0;
  const tooBig = Math.min(width, tall) > 1220 || Math.max(width, tall) > 2440;

  const open = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d', { willReadFrequently: true })!;
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      setPicture({ pixels: context.getImageData(0, 0, canvas.width, canvas.height).data, w: canvas.width, h: canvas.height, file });
      setProblem('');
      setSwap(false);
    } catch {
      setProblem('That picture would not open. Use a PNG or JPG.');
    }
  };

  const seen = Boolean(traced?.loops.length);
  const dxf = () => traceFile(traced!, width);
  const path = traced?.loops.map((loop) => `M${loop.map(([x, y]) => `${x.toFixed(1)} ${(traced.height - y).toFixed(1)}`).join('L')}Z`).join('') ?? '';
  const name = `${width} x ${tall}mm, ${thickness}mm steel`;

  return (
    <>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={open} />
      {!traced ? (
        <div className="draw-own-start">
          <h2>Show us the shape.</h2>
          <button type="button" className="primary-button draw-go" onClick={() => input.current?.click()}>Choose a picture</button>
          <p>Dark on a plain background works best.</p>
          {problem && <p className="ask-error" role="alert">{problem}</p>}
          <button type="button" className="text-button" onClick={onBack}>Draw something else</button>
        </div>
      ) : (
        <div className="draw-studio" style={{ '--ws-right': `${layout.right}px` } as CSSProperties}>
          <header className="ws-bar">
            <div>
              <button type="button" className="ws-icon ws-home" aria-label="All drawings" data-tip="All drawings" onClick={onBack}>{narrow ? <Icon name="back" /> : <img src="/icon_logo.png" alt="" height="15" />}</button>
              <strong className="ws-title">Your shape</strong>
            </div>
            <div className="draw-steps">
              {seen && <button type="button" className="ws-icon" onClick={() => save('Qutlas shape.dxf', dxf(), 'application/dxf')} aria-label="Download the cutting file, DXF" data-tip="Cutting file, DXF"><Icon name="download" /></button>}
              {narrow && <button type="button" className="ws-icon" aria-label="Sizes" aria-pressed={sheet} onClick={() => setSheet(!sheet)}><Icon name="sliders" /></button>}
            </div>
          </header>
          <main className="draw-stage">
            <div className="draw-own">{seen && <svg viewBox={`${-traced.width * 0.05} ${-traced.height * 0.05} ${traced.width * 1.1} ${traced.height * 1.1}`} role="img" aria-label="Your shape, cut from steel"><path d={path} fillRule="evenodd" /></svg>}</div>
            <div className="draw-dock"><div className="draw-tools" role="toolbar" aria-label="Tools">
              <button type="button" aria-label="Swap steel and space" data-tip="Swap steel and space" aria-pressed={swap} onClick={() => setSwap(!swap)}><Icon name="cut" /><span>Swap</span></button>
              <button type="button" aria-label="Another picture" data-tip="Another picture" onClick={() => input.current?.click()}><Icon name="trace" /><span>Picture</span></button>
            </div></div>
          </main>
          {(!narrow || sheet) && <Panel side="right" label="Sizes" wide={layout.right} onWide={(right) => setLayout({ right })} onClose={narrow ? () => setSheet(false) : undefined} tabs={<Tabs label="On the right" now="sizes" list={[['sizes', 'Design']]} onPick={() => {}} />}>
            <div className="draw-panel">
              <div className="draw-rows">
                <Field label="Width" unit="mm"><input inputMode="numeric" value={wide} maxLength={5} onChange={(event) => setWide(event.target.value.replace(/\D/g, ''))} onBlur={() => setWide(String(width))} /></Field>
                {seen && <p className="draw-row"><span>Height</span><b>{tall} mm</b></p>}
                <Field label="Thickness"><select value={thickness} onChange={(event) => setThickness(Number(event.target.value))}>{sheetGauges.map((gauge) => <option key={gauge.thickness} value={gauge.thickness}>{gauge.thickness} mm</option>)}</select></Field>
                <Field label="How many"><input inputMode="numeric" value={quantity} maxLength={4} onChange={(event) => setQuantity(event.target.value.replace(/\D/g, ''))} onBlur={() => setQuantity(String(Math.max(1, Number(quantity) || 1)))} /></Field>
              </div>
            </div>
          </Panel>}
          <div className="draw-price">
            <ul className="draw-notes is-alert" role="status">
              {!seen && <li>We cannot see a shape in that picture. Try one with more contrast.</li>}
              {traced.parts > 1 && <li>It comes out as {traced.parts} loose pieces. Join them, or mount them on a backing plate.</li>}
              {tooBig && <li>Bigger than a full sheet of steel, 2440 x 1220mm. Make it smaller.</li>}
              {problem && <li>{problem}</li>}
            </ul>
            {seen && !tooBig && <div className="draw-pay"><button type="button" className="primary-button draw-go" onClick={() => setTeam(true)}>Get my price</button></div>}
          </div>
          <Tips />
        </div>
      )}
      {team && traced && picture && <Dialog wide title="We cut it from this outline." onClose={() => setTeam(false)}><Send name={name} quantity={quantity} files={[new File([dxf()], 'shape.dxf', { type: 'application/dxf' }), picture.file]} /></Dialog>}
    </>
  );
}

const finishes = ['Bare steel', 'Primed', 'Painted', 'Not sure'] as const;
function Send({ name, quantity, files }: { name: string; quantity: string; files: File[] }) {
  const [finish, setFinish] = useState<(typeof finishes)[number]>('Not sure');
  return (
    <section className="draw-team">
      <RequestForm route={route} problem={Number(quantity) >= 1 ? '' : 'Add how many you need.'} files={files} fields={{ Drawing: name, Quantity: quantity, Finish: finish }}>
        <Choices label="Finish" options={finishes} value={finish} onChange={setFinish} />
      </RequestForm>
    </section>
  );
}
