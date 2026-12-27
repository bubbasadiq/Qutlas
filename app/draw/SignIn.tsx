'use client';

import { FormEvent, useState } from 'react';
import { Field } from '../request/parts';
import { sendCode, signIn } from './account';

// An email and a code. No password to forget.
export default function SignIn({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState('');
  const go = async (work: () => Promise<unknown>, then: () => void) => { setBusy(true); setWrong(''); try { await work(); then(); } catch (error) { setWrong((error as Error).message); } finally { setBusy(false); } };
  const send = () => go(() => sendCode(email), () => { setSent(true); setCode(''); });
  const submit = (event: FormEvent) => { event.preventDefault(); if (sent) void go(() => signIn(email, code), onDone); else void send(); };
  return (
    <form className="draw-sign" onSubmit={submit}>
      {sent ? <Field label={`Code sent to ${email}`}><input key="code" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(event) => setCode(event.target.value)} /></Field>
        : <Field label="Your email"><input key="email" autoFocus type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value.trim())} /></Field>}
      {wrong && <p className="ask-error" role="alert">{wrong}</p>}
      <div className="draw-dialog-acts"><button type="submit" className="primary-button" disabled={busy || (sent ? code.replace(/\D/g, '').length !== 6 : !email)}>{busy ? 'One moment' : sent ? 'Sign in' : 'Send me a code'}</button></div>
      {sent && <p><button type="button" className="text-button" disabled={busy} onClick={send}>Send it again</button> or <button type="button" className="text-button" onClick={() => { setSent(false); setWrong(''); }}>use another email</button></p>}
    </form>
  );
}
