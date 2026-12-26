'use client';

import { ChangeEvent, useMemo, useRef, useState } from 'react';
import { trace, traceFile } from '../lib/draw/trace';
import { sheetGauges } from '../lib/steel';
import RequestForm from '../request/RequestForm';
import { Choices, Field } from '../request/parts';
import { save } from './save';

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
        <div className="draw-studio">
          <div className="draw-stage">
            <div className="draw-own">{traced.loops.length > 0 && <svg viewBox={`${-traced.width * 0.05} ${-traced.height * 0.05} ${traced.width * 1.1} ${traced.height * 1.1}`} role="img" aria-label="Your shape, cut from steel"><path d={path} fillRule="evenodd" /></svg>}</div>
            <div className="draw-files">
              {traced.loops.length > 0 && <button type="button" className="text-button" onClick={() => save('Qutlas shape.dxf', dxf(), 'application/dxf')}>Cutting file, DXF</button>}
              <button type="button" className="text-button" onClick={() => setSwap(!swap)}>Swap steel and space</button>
              <button type="button" className="text-button" onClick={() => input.current?.click()}>Another picture</button>
            </div>
          </div>
          <div className="draw-side">
            <h2>Your shape</h2>
            <div className="draw-sizes">
              <Field label="Width" unit="mm"><input inputMode="numeric" value={wide} onChange={(event) => setWide(event.target.value.replace(/\D/g, ''))} onBlur={() => setWide(String(width))} /></Field>
              <Field label="Thickness"><select value={thickness} onChange={(event) => setThickness(Number(event.target.value))}>{sheetGauges.map((gauge) => <option key={gauge.thickness} value={gauge.thickness}>{gauge.thickness} mm</option>)}</select></Field>
              <Field label="How many"><input inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value.replace(/\D/g, ''))} /></Field>
            </div>
            <ul className="draw-notes">
              {traced.loops.length === 0 && <li>We cannot see a shape in that picture. Try one with more contrast.</li>}
              {traced.parts > 1 && <li>It comes out as {traced.parts} loose pieces. Join them, or mount them on a backing plate.</li>}
              {tooBig && <li>Bigger than a full sheet of steel, 2440 x 1220mm. Make it smaller.</li>}
            </ul>
            {!team && traced.loops.length > 0 && !tooBig && <button type="button" className="primary-button draw-go" onClick={() => setTeam(true)}>Get my price</button>}
            <button type="button" className="text-button" onClick={onBack}>Draw something else</button>
          </div>
        </div>
      )}
      {team && traced && picture && <Send name={name} quantity={quantity} files={[new File([dxf()], 'shape.dxf', { type: 'application/dxf' }), picture.file]} />}
    </>
  );
}

const finishes = ['Bare steel', 'Primed', 'Painted', 'Not sure'] as const;
function Send({ name, quantity, files }: { name: string; quantity: string; files: File[] }) {
  const [finish, setFinish] = useState<(typeof finishes)[number]>('Not sure');
  return (
    <section className="draw-team" ref={(element) => { if (element && !element.dataset.seen) { element.dataset.seen = '1'; element.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }}>
      <h2>We cut it from this outline.</h2>
      <RequestForm route={route} problem={Number(quantity) >= 1 ? '' : 'Add how many you need.'} files={files} fields={{ Drawing: name, Quantity: quantity, Finish: finish }}>
        <Choices label="Finish" options={finishes} value={finish} onChange={setFinish} />
      </RequestForm>
    </section>
  );
}
