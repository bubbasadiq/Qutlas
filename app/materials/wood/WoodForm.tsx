'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import RequestForm from '../../request/RequestForm';
import { Choices, Field, FilePicker, size, useFiles } from '../../request/parts';

const boards = ['Plywood', 'Board', 'Panel', 'Beam', 'Not sure'] as const;
const works = ['Cut to size', 'Cut and edged', 'Cut and assembled'] as const;
const route = { name: 'Wood cut list', prefix: 'QW', button: 'Get my wood price', done: 'Your cuts are in.', next: 'We reply within one working day with a price for every piece and a date.' };
type Board = (typeof boards)[number];
type Wood = Exclude<Board, 'Not sure'>;
type Piece = { width: string; length: string; quantity: string };

export default function WoodForm() {
  const brief = useSearchParams().get('brief') ?? '';
  const picker = useFiles();
  const [board, setBoard] = useState<Board>('Not sure');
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
      aside={good.length ? <WoodPieces board={board} thickness={size(thickness)} pieces={good} /> : <WoodSample board={board} onPick={setBoard} />}
    >
      <Choices label="What wood?" options={boards} value={board} onChange={setBoard} />
      <div className="ask-row"><Field label="Thickness" unit="mm"><input inputMode="decimal" placeholder={String(looks[board].thickness)} value={thickness} onChange={(event) => setThickness(event.target.value)} /></Field></div>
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

// How each wood looks: its own grain, and the thickness drawn when none is given yet (mm).
const looks: Record<Board, { image: string; thickness: number }> = {
  Plywood: { image: '/images/wood-plywood.webp', thickness: 18 },
  Board: { image: '/images/wood-board.webp', thickness: 25 },
  Panel: { image: '/images/wood-panel.webp', thickness: 18 },
  Beam: { image: '/images/wood-beam.webp', thickness: 100 },
  'Not sure': { image: '/images/wood.webp', thickness: 18 },
};
const woods = boards.filter((item): item is Wood => item !== 'Not sure');

// The cut edge below a face: glued layers on plywood, the same timber in shade on the rest.
function Edge({ board, x, y, width, height }: { board: Board; x: number; y: number; width: number; height: number }) {
  if (board !== 'Plywood') return <rect x={x} y={y} width={width} height={height} fill="#4b2c17" fillOpacity={board === 'Beam' ? 0.42 : 0.34} />;
  const layers = height >= 14 ? 7 : height >= 6 ? 5 : 3;
  return <>{Array.from({ length: layers }, (_, index) => <rect key={index} x={x} y={y + (index * height) / layers} width={width} height={height / layers + 0.3} fill={index % 2 ? '#8f6338' : '#dcb983'} />)}</>;
}

// Before any size is given: a close look at the wood picked, or one of each to pick from.
function WoodSample({ board, onPick }: { board: Board; onPick: (board: Wood) => void }) {
  if (board === 'Not sure') {
    return (
      <div className="wood-samples">
        {woods.map((wood) => <button key={wood} type="button" onClick={() => onPick(wood)}><span style={{ backgroundImage: `url(${looks[wood].image})` }} aria-hidden="true" />{wood}</button>)}
      </div>
    );
  }
  const edge = { Plywood: 34, Board: 28, Panel: 22, Beam: 120 }[board];
  return (
    <svg className="plan wood-sample" key={board} viewBox="0 0 720 620" preserveAspectRatio="xMinYMin meet" role="img" aria-label={`The grain of ${board.toLowerCase()}`}>
      <image href={looks[board].image} width="720" height="620" preserveAspectRatio="xMidYMin slice" />
      <Edge board={board} x={0} y={620 - edge} width={720} height={edge} />
    </svg>
  );
}

// Every different size, side by side at one scale, in the wood picked.
function WoodPieces({ board, thickness, pieces }: { board: Board; thickness: number; pieces: Piece[] }) {
  const shown = pieces.slice(0, 6).map((piece) => ({ w: size(piece.width), h: size(piece.length), q: piece.quantity }));
  const gap = Math.max(...shown.map((piece) => piece.h)) * 0.07;
  const across = shown.reduce((sum, piece) => sum + piece.w, 0) + gap * (shown.length - 1);
  const scale = Math.min(680 / across, 560 / Math.max(...shown.map((piece) => piece.h)));
  const base = Math.max(...shown.map((piece) => piece.h)) * scale;
  const edge = Math.min(140, Math.max(4, (thickness > 0 ? thickness : looks[board].thickness) * scale));
  const left = shown.map((_, index) => shown.slice(0, index).reduce((sum, piece) => sum + piece.w + gap, 0) * scale);
  return (
    <svg className="plan" preserveAspectRatio="xMinYMin meet" viewBox={`0 0 720 ${base + edge + 50}`} role="img" aria-label={`Your pieces${board === 'Not sure' ? '' : ` in ${board.toLowerCase()}`}, drawn to scale`}>
      <defs>
        <pattern id="wood" patternUnits="userSpaceOnUse" width="720" height="720">
          {board === 'Not sure'
            ? <image href={looks[board].image} width="720" height="720" preserveAspectRatio="none" transform="translate(720 0) rotate(90)" />
            : <image href={looks[board].image} width="720" height="720" preserveAspectRatio="xMidYMin slice" />}
        </pattern>
      </defs>
      {shown.map((piece, index) => (
        <g key={index}>
          <rect x={left[index]} y={base - piece.h * scale} width={piece.w * scale} height={piece.h * scale + edge} fill="url(#wood)" />
          <Edge board={board} x={left[index]} y={base} width={piece.w * scale} height={edge} />
          <text className="plan-count" x={left[index] + (piece.w * scale) / 2} y={base + edge + 34} textAnchor="middle">{`${piece.q} ${piece.q === '1' ? 'piece' : 'pieces'}`}</text>
        </g>
      ))}
    </svg>
  );
}
