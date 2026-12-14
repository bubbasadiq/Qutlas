// Sends a form to the Qutlas inbox by email through FormSubmit (formsubmit.co).
// The very first submission to a new address triggers a one-time activation email to that inbox.

export const businessEmail = process.env.NEXT_PUBLIC_BUSINESS_EMAIL || 'hello@qutlas.com';
export const maxAttachmentBytes = 5 * 1024 * 1024;

export function makeReference(prefix: string) {
  const now = new Date();
  const date = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const random = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${date}-${random}`;
}

export async function sendEmailForm({ subject, replyTo, fields, files = [], autoresponse }: { subject: string; replyTo?: string; fields: Record<string, string>; files?: File[]; autoresponse?: string }) {
  const body = new FormData();
  body.set('_subject', subject);
  body.set('_template', 'table');
  body.set('_captcha', 'false');
  if (replyTo) body.set('_replyto', replyTo);
  // FormSubmit sends this text to the address in the 'email' field as a receipt.
  if (replyTo && autoresponse) {
    body.set('email', replyTo);
    body.set('_autoresponse', autoresponse);
  }
  for (const [key, value] of Object.entries(fields)) if (value.trim()) body.set(key, value);
  files.forEach((file, index) => body.append(index === 0 ? 'attachment' : `attachment${index + 1}`, file, file.name));

  const response = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(businessEmail)}`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body,
  }).catch(() => null);
  const result = (await response?.json().catch(() => null)) as { success?: string | boolean; message?: string } | null;
  if (!response?.ok || !result || String(result.success) !== 'true') {
    throw new Error(`We could not send your details just now. Please try again, or email ${businessEmail}.`);
  }
}
