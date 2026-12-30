// Sends a form to the Qutlas inbox. With the order server set up (NEXT_PUBLIC_API_URL), forms, files and
// customer receipts go through it. Without it, forms fall back to FormSubmit (formsubmit.co), which cannot
// send receipts from this site and whose first submission triggers a one-time activation email.
import { makeReference } from './reference.ts';
import type { CutLine } from './steel.ts';

export { makeReference };
export const businessEmail = process.env.NEXT_PUBLIC_BUSINESS_EMAIL || 'hello@qutlas.com';
export const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/+$/, '');
export const maxAttachmentBytes = (apiUrl ? 20 : 5) * 1024 * 1024;

export type FormKind = 'project' | 'lab';

const failure = () => new Error(`We could not send your details just now. Please try again, or email ${businessEmail}.`);

export async function sendEmailForm({ kind, reference, subject, replyTo, fields, files = [], lines = [] }: { kind: FormKind; reference: string; subject: string; replyTo?: string; fields: Record<string, string>; files?: File[]; lines?: CutLine[] }) {
  if (apiUrl) {
    const body = new FormData();
    body.set('kind', kind);
    body.set('reference', reference);
    body.set('subject', subject);
    if (replyTo) body.set('replyTo', replyTo);
    body.set('fields', JSON.stringify(Object.fromEntries(Object.entries(fields).filter(([, value]) => value.trim()))));
    if (lines.length) body.set('lines', JSON.stringify(lines)); // the same list the team reads, as numbers
    files.forEach((file) => body.append('file', file, file.name));
    // A line that drops may have dropped after it arrived. The same reference sent again is taken once, so it is safe to ask twice.
    const post = () => fetch(`${apiUrl}/api/forms`, { method: 'POST', body }).catch(() => null);
    const response = (await post()) ?? (await new Promise((done) => setTimeout(done, 1500)).then(post));
    const result = (await response?.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!response?.ok || !result?.ok) throw result?.error ? new Error(result.error) : failure();
    return;
  }

  const body = new FormData();
  body.set('_subject', subject);
  body.set('_template', 'table');
  body.set('_captcha', 'false');
  if (replyTo) body.set('_replyto', replyTo);
  for (const [key, value] of Object.entries(fields)) if (value.trim()) body.set(key, value);
  files.forEach((file, index) => body.append(index === 0 ? 'attachment' : `attachment${index + 1}`, file, file.name));

  const response = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(businessEmail)}`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body,
  }).catch(() => null);
  const result = (await response?.json().catch(() => null)) as { success?: string | boolean; message?: string } | null;
  if (!response?.ok || !result || String(result.success) !== 'true') throw failure();
}
