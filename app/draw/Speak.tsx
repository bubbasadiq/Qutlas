'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

const never = () => () => {};
// Speaking instead of typing, on phones and browsers that offer it.
type Listener = { lang: string; interimResults: boolean; start: () => void; stop: () => void; onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void; onend: () => void; onerror: () => void };
const listenerOf = () => { const page = window as unknown as Record<string, (new () => Listener) | undefined>; return page.SpeechRecognition ?? page.webkitSpeechRecognition; };
export default function Speak({ onHeard }: { onHeard: (said: string, done: boolean) => void }) {
  const can = useSyncExternalStore(never, () => Boolean(listenerOf()), () => false);
  const [on, setOn] = useState(false);
  const ear = useRef<Listener | null>(null);
  const heard = useRef(onHeard);
  useEffect(() => { heard.current = onHeard; });
  useEffect(() => () => ear.current?.stop(), []);
  if (!can) return null;
  const toggle = () => {
    if (on) { ear.current?.stop(); return; }
    const listener = new (listenerOf()!)();
    listener.lang = 'en-NG';
    listener.interimResults = true;
    listener.onresult = (event) => { const last = event.results[event.results.length - 1]; heard.current(last[0].transcript, last.isFinal); };
    listener.onend = () => setOn(false);
    listener.onerror = () => setOn(false);
    ear.current = listener;
    try { listener.start(); setOn(true); } catch { setOn(false); }
  };
  return <button type="button" className={on ? 'draw-speak is-on' : 'draw-speak'} aria-pressed={on} aria-label={on ? 'Stop listening' : 'Speak instead'} onClick={toggle}><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></svg></button>;
}
