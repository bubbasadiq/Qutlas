'use client';

import { useRouter } from 'next/navigation';
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import type { DesignReply, Turn } from '../../server/src/design.ts';
import { apiUrl, businessEmail } from '../lib/email-form';
import { formatNaira } from '../lib/steel';
import DesignDrawing from './DesignDrawing';

type Priced = Extract<DesignReply, { kind: 'design' }>;
type Message = { role: 'user' | 'assistant'; text: string; options?: string[]; refer?: boolean; photo?: string };
type Photo = { mediaType: string; data: string; preview: string };

const SAVED_CUT_LIST = 'qutlas-steel-cut-list';

// Shrinks a phone photo to at most 1600px on its longest side, as JPEG, before it is sent.
function readPhoto(file: File): Promise<Photo> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
      const preview = canvas.toDataURL('image/jpeg', 0.85);
      URL.revokeObjectURL(url);
      resolve({ mediaType: 'image/jpeg', data: preview.split(',')[1], preview });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That photo could not be opened. Try a JPG or PNG.'));
    };
    image.src = url;
  });
}

// What Claude said last time, as data, so it can change its own design when asked.
const remember = (reply: DesignReply) => JSON.stringify(reply.kind === 'design'
  ? { title: reply.design.title, units: reply.design.units, assumptions: reply.design.assumptions, members: reply.design.members, plates: reply.design.plates }
  : reply);

export default function DesignStudio({ brief }: { brief: string }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [current, setCurrent] = useState<Priced | null>(null);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [highlight, setHighlight] = useState<string | null>(null);
  const started = useRef(false);
  const photoInput = useRef<HTMLInputElement>(null);

  const toRequirementForm = (description: string) => router.replace(`/project?${new URLSearchParams({ startMode: 'description', ...(description ? { brief: description } : {}) }).toString()}`);

  const send = async (message: string, attached: Photo | null = photo) => {
    const said = message.trim();
    if ((!said && !attached) || busy) return;
    const nextTurns: Turn[] = [...turns, { role: 'user', text: said || 'Here is a photo of what I want.' }];
    setMessages((list) => [...list, { role: 'user', text: said, photo: attached?.preview }]);
    setText('');
    setPhoto(null);
    setError('');
    setBusy(true);
    const response = await fetch(`${apiUrl}/api/design`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ turns: nextTurns, image: attached ? { mediaType: attached.mediaType, data: attached.data } : undefined }),
    }).catch(() => null);
    const reply = (await response?.json().catch(() => null)) as (DesignReply & { error?: string }) | null;
    setBusy(false);
    if (!response?.ok || !reply?.kind) {
      setMessages((list) => list.slice(0, -1));
      setText(said);
      setError(reply?.error || `We could not reach the designer just now. Please try again, or email ${businessEmail}.`);
      return;
    }
    setTurns([...nextTurns, { role: 'assistant', text: remember(reply) }]);
    if (reply.kind === 'design') {
      setCurrent(reply);
      setMessages((list) => [...list, { role: 'assistant', text: reply.design.summary }]);
    } else if (reply.kind === 'question') {
      setMessages((list) => [...list, { role: 'assistant', text: reply.question, options: reply.options }]);
    } else {
      setMessages((list) => [...list, { role: 'assistant', text: reply.message, refer: true }]);
    }
  };

  // The assistant only runs when the order server says it is switched on. Otherwise the request goes to the team.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!apiUrl) {
      toRequirementForm(brief);
      return;
    }
    fetch(`${apiUrl}/api/health`).then((response) => response.json()).then((health: { design?: boolean }) => {
      if (!health.design) return toRequirementForm(brief);
      setReady(true);
      if (brief) void send(brief, null);
    }).catch(() => toRequirementForm(brief));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    try {
      setPhoto(await readPhoto(file));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'That photo could not be opened.');
    }
  };

  const orderSteel = () => {
    if (!current) return;
    try {
      window.localStorage.setItem(SAVED_CUT_LIST, JSON.stringify({ lines: current.lines, options: { primer: false, delivery: 'abuja' } }));
    } catch {
      // storage blocked: the steel page will start empty
    }
    router.push('/materials/steel/');
  };

  const requirementText = () => {
    if (!current) return turns.filter((turn) => turn.role === 'user').map((turn) => turn.text).join('\n');
    return [
      current.design.title,
      current.design.summary,
      `Units: ${current.design.units}`,
      ...current.parts.map((part) => `${part.label}: ${part.detail}`),
      current.design.needsEngineer ? `Needs engineer review: ${current.design.engineerReason}` : '',
    ].filter(Boolean).join('\n');
  };

  if (!ready) return null;

  return (
    <div className="design-studio">
      <section className="design-main" aria-live="polite">
        {current ? (
          <>
            <div className="design-head">
              <h2>{current.design.title}</h2>
              {current.design.units > 1 && <p>{current.design.units} units</p>}
            </div>
            <DesignDrawing design={current.design} highlight={highlight} />
            {current.design.needsEngineer && (
              <p className="design-engineer"><strong>This needs an engineer to check it before it is made.</strong> {current.design.engineerReason} Send it to our team and we will arrange the review with your price.</p>
            )}
            <div className="design-price">
              <div>
                <p className="design-total">{formatNaira(current.total)}</p>
                <p>Ready to send by {current.deliveredBy}. {current.note}</p>
                <p>{current.weightKg}kg of steel, cut and drilled. You or your welder assemble it.</p>
              </div>
              <div className="design-actions">
                {current.design.needsEngineer
                  ? <button type="button" className="primary-button" onClick={() => router.push(`/project?${new URLSearchParams({ startMode: 'description', brief: requirementText() }).toString()}`)}>Send for engineer review</button>
                  : <button type="button" className="primary-button" onClick={orderSteel}>Order this steel</button>}
                {!current.design.needsEngineer && <button type="button" className="secondary-button" onClick={() => router.push(`/project?${new URLSearchParams({ startMode: 'description', brief: requirementText() }).toString()}`)}>Have us weld it</button>}
              </div>
            </div>
            <table className="design-parts">
              <caption>Parts</caption>
              <thead><tr><th scope="col">Part</th><th scope="col">Cut</th><th scope="col">Qty</th><th scope="col">Price</th></tr></thead>
              <tbody>
                {current.parts.map((part, index) => (
                  <tr key={index} onMouseEnter={() => setHighlight(part.label)} onMouseLeave={() => setHighlight(null)} onFocus={() => setHighlight(part.label)} onBlur={() => setHighlight(null)} tabIndex={0}>
                    <td>{part.label}</td><td>{part.detail}</td><td>{part.quantity}</td><td>{formatNaira(part.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {current.design.assumptions.length > 0 && (
              <div className="design-assumptions">
                <h3>What we assumed</h3>
                <ul>{current.design.assumptions.map((item, index) => <li key={index}>{item}</li>)}</ul>
                <p>Change anything by telling us below.</p>
              </div>
            )}
          </>
        ) : (
          <div className="design-empty">
            {busy ? <p>Drawing your design. This takes about half a minute.</p> : <p>Describe what you want made. We draw it with steel we stock, then price it.</p>}
          </div>
        )}
      </section>

      <aside className="design-chat" aria-label="Conversation">
        <ol className="design-messages">
          {messages.map((message, index) => (
            <li key={index} className={message.role === 'user' ? 'from-customer' : 'from-qutlas'}>
              {message.photo && <img src={message.photo} alt="Your photo" />}
              {message.text && <p>{message.text}</p>}
              {message.options && index === messages.length - 1 && (
                <div className="design-options">{message.options.map((option) => <button key={option} type="button" onClick={() => void send(option, null)} disabled={busy}>{option}</button>)}</div>
              )}
              {message.refer && <button type="button" className="primary-button" onClick={() => router.push(`/project?${new URLSearchParams({ startMode: 'description', brief: requirementText() }).toString()}`)}>Send it to our team</button>}
            </li>
          ))}
          {busy && current && <li className="from-qutlas"><p>Updating the design.</p></li>}
        </ol>
        {error && <p className="design-error" role="alert">{error}</p>}
        <form className="design-input" onSubmit={(event: FormEvent) => { event.preventDefault(); void send(text); }}>
          <label htmlFor="design-text" className="sr-only">{current ? 'Ask for a change' : 'Describe what you need'}</label>
          <textarea id="design-text" rows={3} value={text} onChange={(event) => setText(event.target.value)} placeholder={current ? 'For example: make it 4m wide, add a pedestrian door.' : 'For example: a steel gate, 3m wide, with a sliding track.'} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void send(text); } }} />
          {photo && <p className="design-photo">Photo attached <button type="button" onClick={() => setPhoto(null)}>Remove</button></p>}
          <div className="design-input-actions">
            <input ref={photoInput} type="file" accept="image/*" hidden onChange={pickPhoto} />
            <button type="button" className="secondary-button" onClick={() => photoInput.current?.click()} disabled={busy}>Add a photo</button>
            <button type="submit" className="primary-button" disabled={busy || (!text.trim() && !photo)}>{busy ? 'Working' : current ? 'Update' : 'Draw it'}</button>
          </div>
        </form>
      </aside>
    </div>
  );
}
