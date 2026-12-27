'use client';

import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import Icon from './Icon';
import { widths, within, type Side } from './panels';

// A side panel: tabs on top, what they show below, and an edge to drag. While it is dragged only a number in the style changes, so the drawing keeps up.
export default function Panel({ side, label, wide, onWide, tabs, onClose, children }: { side: Side; label: string; wide: number; onWide: (wide: number) => void; tabs: ReactNode; onClose?: () => void; children: ReactNode }) {
  const held = useRef<{ x: number; wide: number; now: number } | null>(null);
  const put = (grip: HTMLElement, to: number) => grip.closest<HTMLElement>('.draw-studio')?.style.setProperty(`--ws-${side}`, `${to}px`);
  const down = (event: PointerEvent<HTMLDivElement>) => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); event.currentTarget.classList.add('is-held'); held.current = { x: event.clientX, wide, now: wide }; };
  const move = (event: PointerEvent<HTMLDivElement>) => { const one = held.current; if (!one) return; one.now = within(side, one.wide + (event.clientX - one.x) * (side === 'left' ? 1 : -1)); put(event.currentTarget, one.now); };
  const up = (event: PointerEvent<HTMLDivElement>) => { const one = held.current; held.current = null; event.currentTarget.classList.remove('is-held'); if (one && one.now !== one.wide) onWide(one.now); };
  const keys = (event: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (by) { event.preventDefault(); event.stopPropagation(); onWide(within(side, wide + by * (side === 'left' ? 1 : -1) * (event.shiftKey ? 40 : 8))); }
    if (event.key === 'Home') { event.preventDefault(); onWide(widths[side].start); }
  };
  return (
    <aside className={`ws-panel is-${side}`} aria-label={label}>
      <div className="ws-panel-tabs">{tabs}{onClose && <button type="button" className="ws-icon" aria-label="Close" onClick={onClose}><Icon name="down" /></button>}</div>
      {children}
      <div className="ws-grip" role="separator" aria-orientation="vertical" aria-label={`Width of ${label.toLowerCase()}`} aria-valuenow={wide} aria-valuemin={widths[side].least} aria-valuemax={widths[side].most} tabIndex={0} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDoubleClick={() => onWide(widths[side].start)} onKeyDown={keys} />
    </aside>
  );
}
export const Tabs = <T extends string>({ label, now, list, onPick }: { label: string; now: T; list: [T, string][]; onPick: (one: T) => void }) => <div role="group" aria-label={label} style={{ display: 'contents' }}>{list.map(([key, words]) => <button key={key} type="button" aria-pressed={now === key} onClick={() => onPick(key)}>{words}</button>)}</div>;
