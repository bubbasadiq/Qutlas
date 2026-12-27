'use client';

import { createContext, useContext, useRef, useState, type PointerEvent } from 'react';
import { shownIn, sum, type Unit } from '../lib/draw/sums';
import { Field } from '../request/parts';

// The unit people have chosen to work in. The drawing itself always keeps millimetres.
export const UnitContext = createContext<Unit>('mm');
export const useUnit = () => useContext(UnitContext);

// A box for a size. Takes sums and other units: 1200/2, 4ft 2in. unit: what the number is when it is not a length.
export default function Num({ label, value, unit, least, most, whole = false, blank = false, at, step = 1, rule, onRule, onChange }: { label: string; value: number; unit?: string; least: number; most: number; whole?: boolean; blank?: boolean; at?: string; step?: number; rule?: string; onRule?: (rule: string | undefined) => void; onChange: (value: number) => void }) {
  const chosen = useUnit();
  const long = unit === undefined;
  const [typed, setTyped] = useState<string | null>(null);
  const held = useRef<{ x: number; to: number } | null>(null);
  const shown = blank && !value ? '' : long ? shownIn(Math.round(value * 10) / 10, chosen) : String(Math.round(value * 10) / 10);
  const put = (to: number) => onChange(Math.min(most, Math.max(least, whole ? Math.round(to) : to)));
  const done = () => {
    const text = typed?.trim();
    if (text !== undefined && text !== shown && !(rule && text === `=${rule}`)) {
      if (text.startsWith('=') && onRule) onRule(text.slice(1).trim() || undefined); // =width/2 keeps following
      else if (text === '' && blank) onChange(0);
      else { const to = sum(text, long ? chosen : 'mm'); if (to !== null) { if (rule) onRule?.(String(Math.round(to * 100) / 100)); put(to); } }
    }
    setTyped(null);
  };
  const field = (
    <Field label={label} unit={at ? undefined : long ? chosen : unit}>
      <input inputMode="text" autoComplete="off" value={typed ?? shown} className={rule ? 'is-ruled' : undefined} title={rule ? `=${rule}` : undefined} onChange={(event) => setTyped(event.target.value.slice(0, 80))} onFocus={(event) => { if (rule) setTyped(`=${rule}`); event.target.select(); }} onBlur={done}
        onKeyDown={(event) => {
          if (event.key === 'Enter') { event.preventDefault(); done(); }
          if (event.key === 'Escape') { event.preventDefault(); setTyped(null); }
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); setTyped(null); put(Math.round((value + (event.key === 'ArrowUp' ? 1 : -1) * step * (event.shiftKey ? 10 : 1)) * 10) / 10); }
        }} />
    </Field>
  );
  // Drag the name of a size sideways to change it. It counts as one step to undo.
  const drag = {
    onPointerDown: (event: PointerEvent<HTMLElement>) => { const name = (event.target as Element).closest('.ask-field > span:first-child'); if (!name || name.querySelector('input') || event.button || event.pointerType === 'touch') return; event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); held.current = { x: event.clientX, to: value }; },
    onPointerMove: (event: PointerEvent<HTMLElement>) => { const one = held.current; if (!one) return; const by = Math.round((event.clientX - one.x) / 2) * step * (event.shiftKey ? 10 : 1); if (!by && one.to === value) return; one.to = Math.min(most, Math.max(least, Math.round((value + by) * 10) / 10)); setTyped(long ? shownIn(one.to, chosen) : String(one.to)); },
    onPointerUp: () => { const one = held.current; held.current = null; if (!one) return; setTyped(null); if (one.to !== value) { if (rule) onRule?.(undefined); put(one.to); } },
    onPointerCancel: () => { held.current = null; setTyped(null); },
  };
  return at ? <div className={`is-${at}`}>{field}</div> : <div className="ws-scrub" {...drag}>{field}</div>;
}
