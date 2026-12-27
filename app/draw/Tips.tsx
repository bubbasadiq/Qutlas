'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sayKey } from './CommandBar';

type Tip = { words: string; keys: string[]; box: DOMRect };
const read = (element: Element): Tip | null => { const said = element.getAttribute('data-tip'); if (!said) return null; const at = /, (((Ctrl|Shift|Alt) )*(\S|Delete|Enter|Esc|F\d+)|[A-Z] [A-Z])$/.exec(said)?.index ?? 0; return { words: at > 0 ? said.slice(0, at) : said, keys: at > 0 ? sayKey(said.slice(at + 2)).split(' ') : [], box: element.getBoundingClientRect() }; };
// One small label for every icon. An icon says what it is with data-tip="Undo, Ctrl Z": the words, a comma, and its key if it has one.
export default function Tips() {
  const [tip, setTip] = useState<Tip | null>(null);
  const label = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let timer = 0;
    let shut = 0; // when the last one closed: moving along a row of icons shows the next at once
    let on: Element | null = null;
    const close = () => { window.clearTimeout(timer); if (on) { on = null; shut = Date.now(); setTip(null); } };
    const over = (event: Event) => {
      if (event instanceof PointerEvent && event.pointerType !== 'mouse') return;
      const element = (event.target as Element).closest?.('[data-tip]');
      if (element === on) return;
      close();
      if (!element || (event.type === 'focusin' && !element.matches(':focus-visible'))) return;
      on = element;
      timer = window.setTimeout(() => { if (on?.isConnected) setTip(read(on)); }, Date.now() - shut < 300 ? 0 : 450);
    };
    const events: [string, (event: Event) => void][] = [['pointerover', over], ['focusin', over], ['pointerdown', close], ['keydown', close], ['wheel', close], ['blur', close]];
    for (const [name, work] of events) window.addEventListener(name, work, true);
    return () => { window.clearTimeout(timer); for (const [name, work] of events) window.removeEventListener(name, work, true); };
  }, []);
  useLayoutEffect(() => {
    const element = label.current;
    if (!element || !tip) return;
    const { width, height } = element.getBoundingClientRect();
    const below = tip.box.bottom + 7 + height < window.innerHeight;
    element.style.transform = `translate(${Math.round(Math.min(window.innerWidth - width - 6, Math.max(6, tip.box.left + tip.box.width / 2 - width / 2)))}px, ${Math.round(below ? tip.box.bottom + 7 : tip.box.top - height - 7)}px)`;
  }, [tip]);
  return tip && <span ref={label} className="ws-tip" role="tooltip">{tip.words}{tip.keys.map((key, i) => <kbd key={i}>{key}</kbd>)}</span>;
}
