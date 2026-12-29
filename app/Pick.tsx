'use client';

import { KeyboardEvent, useEffect, useId, useRef, useState } from 'react';

// One choice from a list. The list opens in our own look, the same on every phone and computer.
export default function Pick<T extends number>({ name, value, options, say = String, onPick }: { name: string; value: T; options: T[]; say?: (value: T) => string; onPick: (value: T) => void }) {
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState<number | null>(null); // the option the keyboard is on, while the list is open
  const open = at !== null;

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setAt(null); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  // Opens with the choice in the middle, and all of the list on the screen.
  useEffect(() => {
    const menu = list.current;
    const chosen = menu?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!open || !menu) return;
    if (chosen) menu.scrollTop = chosen.offsetTop - (menu.clientHeight - chosen.offsetHeight) / 2;
    menu.scrollIntoView({ block: 'nearest' });
  }, [open]);

  // After that, moving through it scrolls the list alone.
  useEffect(() => {
    const menu = list.current;
    const item = at === null ? null : (menu?.children[at] as HTMLElement | undefined);
    if (!menu || !item) return;
    if (item.offsetTop < menu.scrollTop) menu.scrollTop = item.offsetTop;
    else if (item.offsetTop + item.offsetHeight > menu.scrollTop + menu.clientHeight) menu.scrollTop = item.offsetTop + item.offsetHeight - menu.clientHeight;
  }, [at]);

  const pick = (index: number) => { onPick(options[index]); setAt(null); };
  const press = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8, Home: -Infinity, End: Infinity }[event.key];
    if (event.key === 'Tab') setAt(null);
    else if (event.key === 'Escape' && open) { event.preventDefault(); setAt(null); }
    else if ((event.key === 'Enter' || event.key === ' ') && open) { event.preventDefault(); pick(at); }
    else if (step !== undefined) {
      event.preventDefault();
      setAt(Math.min(options.length - 1, Math.max(0, open ? at + step : options.indexOf(value))));
    }
  };

  return (
    <span className="pick" ref={box}>
      <button type="button" role="combobox" aria-label={name} aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`} aria-activedescendant={open ? `${id}-${at}` : undefined}
        onClick={() => setAt(open ? null : Math.max(0, options.indexOf(value)))} onKeyDown={press}>{say(value)}</button>
      {open && (
        <ul id={`${id}-list`} ref={list} role="listbox" aria-label={name}>
          {options.map((option, index) => <li key={option} id={`${id}-${index}`} role="option" aria-selected={option === value} data-at={index === at || undefined} onPointerDown={(event) => event.preventDefault()} onClick={() => pick(index)}>{say(option)}</li>)}
        </ul>
      )}
    </span>
  );
}
