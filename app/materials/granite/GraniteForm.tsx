'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import RequestForm from '../../request/RequestForm';
import { Choices, Field, FilePicker, size, useFiles } from '../../request/parts';

const uses = ['Worktop', 'Steps', 'Floor or wall', 'Something else'] as const;
const finishes = ['Polished', 'Honed', 'Not sure'] as const;
const fittings = ['Supply only', 'Supply and fit'] as const;
const route = { name: 'Granite', prefix: 'QG', button: 'Get my granite price', done: 'We have your granite sizes', next: 'We reply within one working day with a price and a date.' };

export default function GraniteForm() {
  const brief = useSearchParams().get('brief') ?? '';
  const picker = useFiles();
  const [use, setUse] = useState<(typeof uses)[number]>(brief ? 'Something else' : 'Worktop');
  const [length, setLength] = useState('');
  const [depth, setDepth] = useState('');
  const [steps, setSteps] = useState('');
  const [area, setArea] = useState('');
  const [sink, setSink] = useState(false);
  const [hob, setHob] = useState(false);
  const [finish, setFinish] = useState<(typeof finishes)[number]>('Not sure');
  const [fitting, setFitting] = useState<(typeof fittings)[number]>('Supply only');
  const [notes, setNotes] = useState(brief);

  const chooseUse = (next: (typeof uses)[number]) => {
    setUse(next);
    setLength('');
    setDepth('');
  };

  // The drawing starts from an example, shown as a hint in each box. Only typed sizes are ever sent.
  const hint = use === 'Steps' ? { length: '1200', depth: '300', steps: '5' } : { length: '2400', depth: '600', steps: '' };
  const drawn = { length: size(length || hint.length), depth: size(depth || hint.depth), steps: size(steps || hint.steps) };
  const sized = use === 'Worktop' || use === 'Steps';
  const problem = sized && !(size(length) && size(depth)) ? 'Add the length and depth in millimetres.'
    : use === 'Steps' && !size(steps) ? 'Add how many steps you need.'
      : use === 'Floor or wall' && !size(area) ? 'Add the area in square metres.'
        : use === 'Something else' && !notes.trim() && !picker.files.length ? 'Tell us what it is, or add a photo.' : '';

  return (
    <RequestForm
      route={route}
      problem={problem}
      files={picker.files}
      place="Delivery address"
      fields={{
        For: use,
        Size: sized ? `${length} x ${depth}mm` : use === 'Floor or wall' ? `${area} square metres` : '',
        Steps: use === 'Steps' ? steps : '',
        'Cut-outs': use === 'Worktop' ? [sink && 'sink', hob && 'hob'].filter(Boolean).join(', ') || 'none' : '',
        Finish: finish,
        Fitting: fitting,
        Notes: notes,
      }}
      aside={sized && drawn.length > 0 && drawn.depth > 0 ? <GranitePlan steps={use === 'Steps' ? Math.min(12, Math.round(drawn.steps)) : 0} length={drawn.length} depth={drawn.depth} sink={sink} hob={hob} /> : <div className="slab slab-granite" aria-hidden="true" />}
    >
      <Choices label="What is it for?" options={uses} value={use} onChange={chooseUse} />
      {sized && (
        <div className="ask-row">
          {use === 'Steps' && <Field label="How many steps"><input inputMode="numeric" placeholder={hint.steps} value={steps} onChange={(event) => setSteps(event.target.value)} /></Field>}
          <Field label={use === 'Steps' ? 'Width of each' : 'Length'} unit="mm"><input inputMode="numeric" placeholder={hint.length} value={length} onChange={(event) => setLength(event.target.value)} /></Field>
          <Field label="Depth" unit="mm"><input inputMode="numeric" placeholder={hint.depth} value={depth} onChange={(event) => setDepth(event.target.value)} /></Field>
        </div>
      )}
      {use === 'Floor or wall' && <div className="ask-row"><Field label="Area to cover" unit="m²"><input inputMode="decimal" value={area} onChange={(event) => setArea(event.target.value)} /></Field></div>}
      {use === 'Worktop' && (
        <fieldset className="ask-choices">
          <legend>Cut-outs</legend>
          <div>
            <button type="button" aria-pressed={sink} onClick={() => setSink(!sink)}>Sink</button>
            <button type="button" aria-pressed={hob} onClick={() => setHob(!hob)}>Hob</button>
          </div>
        </fieldset>
      )}
      <Choices label="Finish" options={finishes} value={finish} onChange={setFinish} />
      <Choices label="Fitting" options={fittings} value={fitting} onChange={setFitting} />
      <Field label="Colour, or anything else" optional={use !== 'Something else'}><textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
      <FilePicker label="Add a photo or plan" picker={picker} />
    </RequestForm>
  );
}

function GranitePlan({ length, depth, sink, hob, steps }: { length: number; depth: number; sink: boolean; hob: boolean; steps: number }) {
  const rows = Math.max(1, steps);
  const gap = steps ? depth * 0.12 : 0;
  const tall = rows * depth + (rows - 1) * gap;
  const scale = Math.min(620 / length, 560 / tall);
  const w = length * scale;
  const h = depth * scale;
  const total = tall * scale;
  const cut = Math.min(h * 0.66, 400 * scale);
  return (
    <svg className="plan" preserveAspectRatio="xMinYMin meet" viewBox={`0 0 720 ${total + 90}`} role="img" aria-label={steps ? `${steps} granite steps, each ${length} by ${depth} millimetres, drawn to scale` : `Granite worktop, ${length} by ${depth} millimetres, drawn to scale`}>
      <defs><pattern id="granite" patternUnits="userSpaceOnUse" width="900" height="580"><image href="/images/granite.webp" width="900" height="580" preserveAspectRatio="none" /></pattern></defs>
      <g transform="translate(2 56)">
        {Array.from({ length: rows }, (_, index) => <rect key={index} y={index * (h + gap * scale)} width={w} height={h} rx="4" fill="url(#granite)" />)}
        {sink && <rect x={w * 0.14} y={(h - cut) / 2} width={Math.min(w * 0.3, cut * 1.35)} height={cut} rx="14" className="plan-hole" />}
        {hob && <rect x={w - w * 0.1 - Math.min(w * 0.3, cut * 1.3)} y={(h - cut) / 2} width={Math.min(w * 0.3, cut * 1.3)} height={cut} rx="3" className="plan-hole" />}
        <g className="plate-dims">
          <path d={`M0 -22H${w}M0 -30v16M${w} -30v16M${w + 24} 0V${h}M${w + 16} 0h16M${w + 16} ${h}h16`} />
          <text x={w / 2} y="-32" textAnchor="middle">{length} mm</text>
          <text transform={`translate(${w + 42} ${h / 2}) rotate(90)`} textAnchor="middle">{depth} mm</text>
        </g>
      </g>
    </svg>
  );
}
