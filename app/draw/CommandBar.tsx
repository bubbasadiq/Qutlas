'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { sum, units, type Unit } from '../lib/draw/sums';
import { typed } from '../lib/draw/typed';
import type { Order } from '../lib/draw/typed';
import { groups, type Command } from './commands';
import Speak from './Speak';

// Keys as they are printed on this machine.
const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const sayKey = (key: string) => (mac ? key.replace('Ctrl', '⌘').replace('Alt', '⌥').replace('Shift', '⇧') : key);
export function Key({ of }: { of?: string }) { return of ? <span className="draw-kbd">{sayKey(of).split(' ').map((one, i) => <kbd key={i}>{one}</kbd>)}</span> : null; }

const RECENT = 'qutlas-recent';
const recent = (): string[] => { try { const list = JSON.parse(window.localStorage.getItem(RECENT) ?? '[]'); return Array.isArray(list) ? list : []; } catch { return []; } };
export const remember = (id: string) => { try { window.localStorage.setItem(RECENT, JSON.stringify([id, ...recent().filter((one) => one !== id)].slice(0, 6))); } catch { /* only for convenience */ } };

type Row = { key: string; words: string; hint?: string; colour?: string; keys?: string; bad?: boolean; more?: boolean; go: () => void };

// One place to find and do anything. Type part of its name, or the whole order with its sizes: pipe 48 long 1200.
export default function CommandBar({ all, start, unit, onOrder, onSay, onRun, onClose }: { all: Command[]; start?: Command; unit: Unit; onOrder: (order: Order, words: string) => void; onSay?: (words: string) => void; onRun: (command: Command, value?: string) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const [step, setStep] = useState<Command | null>(start ?? null);
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { const one = box.current; if (one && !one.open) one.showModal(); return () => one?.close(); }, []);
  const done = (work: () => void) => { onClose(); work(); };
  const choose = (command: Command) => { if (command.run) done(() => { onRun(command); command.run!(); }); else { setStep(command); setText(''); setAt(0); } };

  const rows = useMemo((): Row[] => {
    const wanted = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const score = (words: string) => { const low = words.toLowerCase(); if (!wanted.every((one) => low.includes(one))) return 0; return wanted.reduce((n, one) => n + (low.startsWith(one) ? 3 : low.includes(` ${one}`) ? 2 : 1), 1); };
    if (step?.pick) return step.pick().map((one, i) => ({ one, i, n: score(`${one.words} ${one.hint ?? ''}`) })).filter(({ n }) => n).sort((a, b) => (wanted.length ? b.n - a.n : 0) || a.i - b.i).map(({ one, i }) => ({ key: String(i), words: one.words, hint: one.hint, colour: one.colour, go: () => done(() => { onRun(step, one.words); one.run(); }) }));
    if (step) return [];
    const row = (command: Command): Row => ({ key: command.id, words: command.words, keys: command.key, bad: command.bad, more: !command.run, go: () => choose(command) });
    if (!wanted.length) { const mine = recent().flatMap((id) => all.find((one) => one.id === id) ?? []); return [...mine, ...groups.flatMap((group) => all.filter((one) => one.group === group && !mine.includes(one)))].map(row); }
    const order = typed(text, unit);
    const found = all.map((command, i) => ({ command, i, n: Math.max(score(command.words) * 2, score(`${command.words} ${command.group} ${command.also ?? ''}`)) })).filter(({ n }) => n).sort((a, b) => b.n - a.n || a.i - b.i).map(({ command }) => row(command));
    return [...(order ? [{ key: 'typed', words: order.words, go: () => done(() => onOrder(order.order, order.words)) }] : []), ...found, ...(onSay && !order && wanted.length > 1 ? [{ key: 'say', words: `Say it: ${text.trim()}`, go: () => done(() => onSay(text.trim())) }] : [])];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, step, all, unit]);

  const ask = step?.ask ?? step?.text;
  const [value, setValue] = useState<string | null>(null);
  const now = value ?? ask?.start ?? '';
  const n = step?.ask ? (step.ask.plain ? sum(now, 'mm') : sum(now, unit)) : null;
  const send = () => { if (!step) return; if (step.ask) { if (n === null) return; done(() => { onRun(step, now); step.ask!.go(n); }); } else done(() => { onRun(step, now); step.text!.go(now); }); };
  const safe = Math.min(at, Math.max(0, rows.length - 1));
  useEffect(() => { list.current?.children[safe]?.scrollIntoView({ block: 'nearest' }); }, [safe]);

  return (
    <dialog ref={box} className="draw-command" aria-label="Commands" onCancel={(event) => { event.preventDefault(); if (step && !start) { setStep(null); setValue(null); setText(''); } else onClose(); }} onClick={(event) => { if (event.target === box.current) onClose(); }}>
      <div onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') { event.preventDefault(); if (ask) send(); else rows[safe]?.go(); }
        else if (!ask && event.key === 'ArrowDown') { event.preventDefault(); setAt(Math.min(rows.length - 1, safe + 1)); }
        else if (!ask && event.key === 'ArrowUp') { event.preventDefault(); setAt(Math.max(0, safe - 1)); }
        else if (event.key === 'Backspace' && step && !start && !(ask ? now : text)) { event.preventDefault(); setStep(null); setValue(null); }
      }}>
        {ask ? (
          <label className="draw-command-ask"><span>{step!.words}<i>{ask.label}</i></span><input autoFocus value={now} onChange={(event) => setValue(event.target.value)} onFocus={(event) => event.target.select()} inputMode={step?.ask ? 'text' : undefined} aria-invalid={step?.ask ? n === null : undefined} />{step?.ask && !step.ask.plain && <b>{units[unit].name.toLowerCase()}</b>}<button type="button" className="primary-button" disabled={Boolean(step?.ask) && n === null} onClick={send}>Do it</button></label>
        ) : <>
          <div className="draw-command-top"><input autoFocus className="draw-command-find" value={text} onChange={(event) => { setText(event.target.value); setAt(0); }} placeholder={step ? step.words : 'Pipe 48 long 1200'} aria-label={step ? step.words : 'Find a command, or type one'} role="combobox" aria-expanded="true" aria-controls="draw-commands" />{onSay && !step && <Speak onHeard={(said, over) => { setText(said); setAt(0); if (over && said.trim()) done(() => onSay(said.trim())); }} />}</div>
          <ul id="draw-commands" ref={list} role="listbox">
            {rows.map((row, i) => <li key={row.key} role="option" aria-selected={i === safe} className={row.bad ? 'is-bad' : undefined} onPointerMove={() => { if (i !== safe) setAt(i); }} onClick={row.go}>{row.colour && <span className="draw-dot" style={{ background: row.colour }} />}<span>{row.words}</span>{row.hint && <i>{row.hint}</i>}<Key of={row.keys} /></li>)}
          </ul>
          {!rows.length && <p>Nothing called that.</p>}
        </>}
      </div>
    </dialog>
  );
}

// The short list that opens where you right click, or hold a finger.
export function RightMenu({ x, y, title, list, onPick, onMore, onClose }: { x: number; y: number; title: string; list: Command[]; onPick: (command: Command) => void; onMore: () => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const pressed = useRef(false); // the finger that opened it is still coming up, and must not choose what it lands on
  useEffect(() => { const { offsetWidth: w, offsetHeight: h } = box.current!; setPlace({ left: Math.max(8, Math.min(x, window.innerWidth - w - 8)), top: Math.max(8, Math.min(y, window.innerHeight - h - 8)) }); }, [x, y, list.length]);
  useEffect(() => { if (place) box.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true }); }, [place]);
  useEffect(() => {
    const away = (event: Event) => { if (!box.current?.contains(event.target as Node)) onClose(); };
    document.addEventListener('pointerdown', away, true);
    window.addEventListener('resize', onClose);
    document.addEventListener('scroll', onClose, true);
    return () => { document.removeEventListener('pointerdown', away, true); window.removeEventListener('resize', onClose); document.removeEventListener('scroll', onClose, true); };
  }, [onClose]);
  return (
    <div ref={box} className="draw-menu-list draw-context" role="menu" aria-label={title} style={place ?? { left: 0, top: 0, visibility: 'hidden' }} onContextMenu={(event) => event.preventDefault()} onPointerDownCapture={() => { pressed.current = true; }} onClickCapture={(event) => { if (!pressed.current && event.detail > 0) { event.preventDefault(); event.stopPropagation(); } }}
      onKeyDown={(event) => {
        event.stopPropagation();
        const all = [...box.current!.querySelectorAll<HTMLButtonElement>('button')];
        const at = all.indexOf(document.activeElement as HTMLButtonElement);
        if (event.key === 'Escape') onClose();
        else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); all[(at + (event.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus(); }
      }}>
      {title && <strong>{title}</strong>}
      {list.map((one) => <button key={one.id} type="button" role="menuitem" className={one.bad ? 'is-bad' : undefined} onClick={() => onPick(one)}>{one.words}<Key of={one.key} /></button>)}
      <button type="button" role="menuitem" className="draw-context-all" onClick={onMore}>Everything<Key of="Ctrl K" /></button>
    </div>
  );
}

// After the first of two letters, what the second can be.
export function NextKey({ first, all }: { first: string; all: Command[] }) {
  return <ul className="draw-next" role="status">{all.filter((one) => one.key?.startsWith(`${first} `)).map((one) => <li key={one.id}><kbd>{one.key!.slice(2)}</kbd>{one.words}</li>)}</ul>;
}

// Which command a key press means. first: a letter already pressed, waiting for its second.
export function keyOf(event: KeyboardEvent | React.KeyboardEvent): string {
  const command = event.ctrlKey || event.metaKey;
  const letter = event.key.length === 1 ? (event.altKey && 'code' in event && /^Key[A-Z]$/.test(event.code) ? event.code.slice(3) : event.key.toUpperCase()) : event.key;
  if (event.shiftKey && 'code' in event && /^Digit[12]$/.test(event.code)) return `Shift ${event.code.slice(5)}`;
  if (letter === 'Backspace') return 'Delete';
  if (letter === '=') return '+';
  return [command ? 'Ctrl' : '', event.altKey ? 'Alt' : '', event.shiftKey && (command || event.altKey || letter.length > 1) ? 'Shift' : '', letter].filter(Boolean).join(' ');
}
