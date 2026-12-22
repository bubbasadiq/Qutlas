'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import RequestForm from '../../request/RequestForm';
import { Choices, Field, FilePicker, size, useFiles } from '../../request/parts';

const boards = ['Plywood', 'Board', 'Panel', 'Beam', 'Not sure'] as const;
const works = ['Cut to size', 'Cut and edged', 'Cut and assembled'] as const;
const route = { name: 'Wood cut list', prefix: 'QW', button: 'Get my wood price', done: 'We have your wood cut list', next: 'We reply within one working day with a price for every piece and a date.' };
type Piece = { width: string; length: string; quantity: string };

export default function WoodForm() {
  const brief = useSearchParams().get('brief') ?? '';
  const picker = useFiles();
  const [board, setBoard] = useState<(typeof boards)[number]>('Not sure');
  const [thickness, setThickness] = useState('');
  const [pieces, setPieces] = useState<Piece[]>([{ width: '', length: '', quantity: '1' }]);
  const [work, setWork] = useState<(typeof works)[number]>('Cut to size');
  const [notes, setNotes] = useState(brief);

  const update = (index: number, patch: Partial<Piece>) => setPieces(pieces.map((piece, position) => (position === index ? { ...piece, ...patch } : piece)));
  const whole = (piece: Piece) => size(piece.width) > 0 && size(piece.length) > 0 && size(piece.quantity) > 0;
  const good = pieces.filter(whole);
  const blank = pieces.every((piece) => !piece.width && !piece.length);
  const problem = good.length === pieces.length || (blank && (picker.files.length > 0 || notes.trim())) ? '' : 'Add the width, length and quantity of each piece, or attach a drawing.';

  return (
    <RequestForm
      route={route}
      problem={problem}
      files={picker.files}
      fields={{
        Wood: board,
        Thickness: thickness ? `${thickness}mm` : 'not given',
        Pieces: good.map((piece) => `${piece.quantity} of ${piece.width} x ${piece.length}mm`).join('\n'),
        Work: work,
        Notes: notes,
      }}
      aside={<WoodPieces pieces={good.length ? good : [{ width: '600', length: '1200', quantity: '' }]} />}
    >
      <Choices label="What wood?" options={boards} value={board} onChange={setBoard} />
      <div className="ask-row"><Field label="Thickness" unit="mm"><input inputMode="decimal" placeholder="18" value={thickness} onChange={(event) => setThickness(event.target.value)} /></Field></div>
      <fieldset className="wood-pieces">
        <legend>Pieces</legend>
        {pieces.map((piece, index) => (
          <div className="wood-piece" key={index}>
            <Field label="Width" unit="mm"><input inputMode="numeric" placeholder="600" value={piece.width} onChange={(event) => update(index, { width: event.target.value })} /></Field>
            <Field label="Length" unit="mm"><input inputMode="numeric" placeholder="1200" value={piece.length} onChange={(event) => update(index, { length: event.target.value })} /></Field>
            <Field label="Quantity"><input inputMode="numeric" value={piece.quantity} onChange={(event) => update(index, { quantity: event.target.value })} /></Field>
            {pieces.length > 1 && <button type="button" className="text-button" onClick={() => setPieces(pieces.filter((_, position) => position !== index))} aria-label={`Remove piece ${index + 1}`}>Remove</button>}
          </div>
        ))}
        <button type="button" className="secondary-button" onClick={() => setPieces([...pieces, { width: '', length: '', quantity: '1' }])}>Add another size</button>
      </fieldset>
      <Choices label="Work" options={works} value={work} onChange={setWork} />
      <Field label="Anything else" optional><textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
      <FilePicker label="Add a drawing or photo" picker={picker} />
    </RequestForm>
  );
}

// Every different size, side by side at one scale.
function WoodPieces({ pieces }: { pieces: Piece[] }) {
  const shown = pieces.slice(0, 6).map((piece) => ({ w: size(piece.width), h: size(piece.length), q: piece.quantity }));
  if (!shown.length) return <div className="slab slab-wood" aria-hidden="true" />;
  const gap = Math.max(...shown.map((piece) => piece.h)) * 0.07;
  const across = shown.reduce((sum, piece) => sum + piece.w, 0) + gap * (shown.length - 1);
  const scale = Math.min(680 / across, 560 / Math.max(...shown.map((piece) => piece.h)));
  const base = Math.max(...shown.map((piece) => piece.h)) * scale;
  const left = shown.map((_, index) => shown.slice(0, index).reduce((sum, piece) => sum + piece.w + gap, 0) * scale);
  return (
    <svg className="plan" preserveAspectRatio="xMinYMin meet" viewBox={`0 0 720 ${base + 50}`} role="img" aria-label="Your pieces, drawn to scale">
      <defs><pattern id="wood" patternUnits="userSpaceOnUse" width="580" height="900"><image href="/images/wood.webp" width="900" height="580" preserveAspectRatio="none" transform="translate(580 0) rotate(90)" /></pattern></defs>
      {shown.map((piece, index) => (
        <g key={index}>
          <rect x={left[index]} y={base - piece.h * scale} width={piece.w * scale} height={piece.h * scale} rx="3" fill="url(#wood)" />
          <text className="plan-count" x={left[index] + (piece.w * scale) / 2} y={base + 34} textAnchor="middle">{piece.q && `${piece.q} ${piece.q === '1' ? 'piece' : 'pieces'}`}</text>
        </g>
      ))}
    </svg>
  );
}
