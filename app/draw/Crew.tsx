'use client';

import type { View } from '../lib/draw/models';
import { colourOf, useSeen, type Live } from './live';

const called = (name: string) => name || 'Guest';
const short = (name: string) => called(name).split(/\s+/).slice(0, 2).map((word) => [...word][0]?.toUpperCase() ?? '').join('');

// Who else is on this drawing.
export default function Crew({ live }: { live: Live }) {
  const { on, people, seat } = useSeen(live);
  if (!on) return <p className="draw-offline" role="status">Offline</p>;
  const others = people.filter((one) => one.seat !== seat);
  if (!others.length) return null;
  const names = others.map((one) => called(one.name)).join(', ');
  return <p className="draw-crew" role="img" aria-label={`Also here: ${names}`} title={names}>{others.slice(0, 4).map((one) => <span key={one.seat} style={{ background: colourOf(people, one.seat) }}>{short(one.name)}</span>)}{others.length > 4 && <span>+{others.length - 4}</span>}</p>;
}

// Their pointers and what they have picked, on the drawing itself.
export function Hands({ live, view, X, Y, rectFor }: { live: Live; view: View; X: (x: number) => number; Y: (y: number) => number; rectFor: (id: string) => { x: number; y: number; w: number; h: number } | null }) {
  const { people, hands } = useSeen(live);
  return (
    <g className="draw-hands" aria-hidden="true">{Object.entries(hands).filter(([, hand]) => hand.view === view).map(([seat, hand]) => {
      const name = called(people.find((one) => one.seat === seat)?.name ?? '').slice(0, 16);
      const colour = colourOf(people, seat);
      return <g key={seat}>
        {hand.ids.map((id) => { const rect = rectFor(id); return rect && <rect key={id} x={X(rect.x) - 3} y={Y(rect.y + rect.h) - 3} width={X(rect.x + rect.w) - X(rect.x) + 6} height={Y(rect.y) - Y(rect.y + rect.h) + 6} rx="3" stroke={colour} />; })}
        <g className="draw-hand" style={{ transform: `translate(${X(hand.x)}px, ${Y(hand.y)}px)` }}><path d="M0 0V17L4.6 12.6 11.6 12Z" fill={colour} /><text x="13" y="26" stroke={colour}>{name}</text></g>
      </g>;
    })}</g>
  );
}
