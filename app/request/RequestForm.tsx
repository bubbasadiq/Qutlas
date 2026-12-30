'use client';

import Link from 'next/link';
import { FormEvent, ReactNode, useRef, useState } from 'react';
import { makeReference, maxAttachmentBytes, sendEmailForm } from '../lib/email-form';
import type { CutLine } from '../lib/steel';
import { Field } from './parts';

export type RequestRoute = {
  name: string; // what the team sees in the subject line
  prefix: string; // two letters at the start of the reference
  button: string;
  done: string;
  next: string;
};

// The last part of every request: who to reply to. Each page brings its own questions as children.
export default function RequestForm({ route, problem, fields, files, lines, company = false, place = 'Delivery address', children, aside, onSent }: {
  route: RequestRoute;
  problem: string;
  fields: Record<string, string>;
  files: File[];
  lines?: CutLine[]; // steel in it that can be cut from a list
  company?: boolean;
  place?: string;
  children: ReactNode;
  aside?: ReactNode;
  onSent?: (reference: string) => void;
}) {
  const [person, setPerson] = useState({ name: '', email: '', phone: '', company: '', place: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<{ reference: string; filesLeft: boolean } | null>(null);
  const last = useRef({ same: '', reference: '' });
  const top = useRef<HTMLDivElement>(null);
  const set = (key: keyof typeof person) => (event: { target: { value: string } }) => setPerson({ ...person, [key]: event.target.value });

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (problem) return setError(problem);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(person.email.trim())) return setError('Check your email address.');
    if (person.phone.replace(/\D/g, '').length < 10) return setError('Check your phone number.');
    setError('');
    setBusy(true);
    // Pressing again with nothing changed is the same request, not a second one.
    const same = JSON.stringify([person, fields, files.map((file) => [file.name, file.size])]);
    if (last.current.same !== same) last.current = { same, reference: makeReference(route.prefix) };
    const { reference } = last.current;
    const attach = files.reduce((sum, file) => sum + file.size, 0) <= maxAttachmentBytes;
    try {
      await sendEmailForm({
        kind: 'project',
        reference,
        subject: `${route.name} ${reference}, ${person.company || person.name}`,
        replyTo: person.email.trim(),
        fields: {
          Request: route.name,
          Reference: reference,
          ...fields,
          Files: files.length ? `${files.map((file) => file.name).join(', ')}${attach ? '' : ' (too large to attach, the customer has been asked to email them)'}` : '',
          Name: person.name,
          Company: person.company,
          Email: person.email,
          Phone: person.phone,
          [place]: person.place,
        },
        files: attach ? files : [],
        lines,
      });
      onSent?.(reference);
      setSent({ reference, filesLeft: files.length > 0 && !attach });
      top.current?.scrollIntoView({ block: 'center' });
    } catch (problemSending) {
      setError(problemSending instanceof Error ? problemSending.message : 'That did not send. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <div className="ask-done" ref={top} role="status">
        <h2>{route.done}</h2>
        <p>{route.next}</p>
        <p>We are emailing a confirmation to {person.email.trim()}.</p>
        {sent.filesLeft && <p><strong>Your files were too large to send here.</strong> Reply to our email with them attached.</p>}
        <p>Reference {sent.reference}</p>
        <Link className="secondary-button" href="/">Back to the homepage</Link>
      </div>
    );
  }

  return (
    <div className={aside ? 'ask has-aside' : 'ask'} ref={top}>
      <form onSubmit={send}>
        {children}
        <div className="ask-person">
          <h2>Where do we reply?</h2>
          <div className="ask-row">
            <Field label="Name"><input autoComplete="name" value={person.name} onChange={set('name')} required /></Field>
            {company && <Field label="Company"><input autoComplete="organization" value={person.company} onChange={set('company')} required /></Field>}
            <Field label="Phone"><input type="tel" autoComplete="tel" value={person.phone} onChange={set('phone')} required /></Field>
            <Field label="Email"><input type="email" autoComplete="email" value={person.email} onChange={set('email')} required /></Field>
            <Field label={place}><input autoComplete="street-address" value={person.place} onChange={set('place')} required /></Field>
          </div>
        </div>
        {error && <p className="ask-error" role="alert">{error}</p>}
        <button type="submit" className="primary-button ask-send" disabled={busy}>{busy ? 'Sending' : route.button}</button>
        <p className="ask-privacy">Used only to reply to you. <Link href="/privacy">Privacy</Link></p>
      </form>
      {aside && <aside className="ask-aside">{aside}</aside>}
    </div>
  );
}
