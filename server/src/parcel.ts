// One request from a form, with its files.
import { Buffer } from 'node:buffer';
import { json } from './app.ts';
import { bookOf, sendMail, type Env, type Mail, type Sent } from './env.ts';
import { kinds } from './ledger.ts';
import { guideFor, parseLines } from '../../app/lib/steel-order.ts';

type Value = string | number | ArrayBuffer | null;
export type Shelf = { all: (query: string, ...values: Value[]) => Record<string, Value>[]; atomic: <T>(work: () => T) => T; id: string };

const allowed = new Set(['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'dxf', 'dwg', 'step', 'stp', 'csv', 'xlsx', 'stl', 'svg', 'qutlas']);
const mostFiles = 8;
const mostBytes = 20 * 1024 * 1024;
const piece = 1000000; // the store takes files in pieces
const referencePattern = /^[A-Z]{2}-\d{6}-[0-9A-Z]{4,8}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const no = (error: string) => json({ error }, 400);

export async function takeIn(shelf: Shelf, env: Env, request: Request): Promise<Response> {
  const form = await request.formData().catch(() => null);
  if (!form) return no('The form could not be read. Please try again.');
  if (String(form.get('website') || '').trim()) return json({ ok: true }); // only a bot fills this in

  const kind = String(form.get('kind') || '');
  const reference = String(form.get('reference') || '');
  const subject = String(form.get('subject') || '').slice(0, 200);
  const replyTo = String(form.get('replyTo') || '').trim();
  if (!kinds.includes(kind) || !referencePattern.test(reference) || !subject) return no('The form is missing details. Please try again.');
  if (replyTo && !emailPattern.test(replyTo)) return no('Please enter a valid email address.');

  let fields: [string, string][];
  try {
    fields = Object.entries(JSON.parse(String(form.get('fields') || '{}')) as Record<string, unknown>).slice(0, 40).map(([key, value]) => [key.slice(0, 80), String(value ?? '').slice(0, 5000)]);
  } catch { return no('The form could not be read. Please try again.'); }

  const files = form.getAll('file').filter((item): item is File => typeof item === 'object' && item !== null && 'arrayBuffer' in item);
  if (files.length > mostFiles) return no(`Please attach up to ${mostFiles} files.`);
  const wrong = files.find((file) => !allowed.has(file.name.split('.').pop()?.toLowerCase() || ''));
  if (wrong) return no(`${wrong.name} is not a supported file type.`);
  if (files.reduce((sum, file) => sum + file.size, 0) > mostBytes) return no('Your files are larger than 20 MB in total. Please send fewer or smaller files.');

  let lines = null;
  try { lines = parseLines(JSON.parse(String(form.get('lines') || 'null').slice(0, 60000))); } catch { /* the list is in words as well */ }

  if (files.length) {
    const bytes = await Promise.all(files.map((file) => file.arrayBuffer()));
    shelf.atomic(() => {
      shelf.all('CREATE TABLE IF NOT EXISTS files (n INTEGER, name TEXT, i INTEGER, data BLOB, PRIMARY KEY (n, i))');
      files.forEach((file, n) => { for (let i = 0; i * piece < Math.max(1, file.size); i += 1) shelf.all('INSERT OR REPLACE INTO files VALUES (?, ?, ?, ?)', n, file.name.slice(0, 120), i, bytes[n].slice(i * piece, (i + 1) * piece)); });
    });
  }
  const text = fields.filter(([, value]) => value.trim()).map(([key, value]) => `${key}:\n${value}`).join('\n\n');
  // The customer's email goes to whatever address was typed, so nothing written freely in the form is repeated in it.
  const said = (key: string) => fields.find(([one]) => one === key)?.[1] ?? '';
  const plain = (words: string) => (/^[\p{L}\p{M}\d ,.'’()&-]{1,80}$/u.test(words.trim()) && !/\.\p{L}/u.test(words) ? words.trim() : '');
  const open = said('Open the drawing');
  const link = /^https:\/\/qutlas\.(com|bubbasadiq\.workers\.dev)\/draw\/[^\s]{0,1500}$/.test(open) ? open : '';
  const what = plain(said('Drawing')) || plain(said('Request'));
  const about: [string, string][] = [];
  if (what) about.push(['Request', what]);
  if (files.length) about.push(['Files', String(files.length)]);
  await bookOf(env).addRequest({ reference, kind, subject, replyTo, about, link, hello: plain(said('Name')), name: said('Name'), text, files: files.map((file) => file.name.slice(0, 120)), parcel: files.length ? shelf.id : '', lines: lines ? JSON.stringify(lines) : '', cost: lines ? guideFor(lines) : '' });
  return json({ ok: true, reference });
}

export function fileOf(shelf: Shelf, n: number): { name: string; bytes: Uint8Array } | null {
  if (!shelf.all("SELECT 1 FROM sqlite_master WHERE name = 'files'").length) return null;
  const rows = shelf.all('SELECT name, data FROM files WHERE n = ? ORDER BY i', n);
  if (!rows.length) return null;
  const parts = rows.map((row) => new Uint8Array(row.data as ArrayBuffer));
  const bytes = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  parts.reduce((at, part) => { bytes.set(part, at); return at + part.length; }, 0);
  return { name: String(rows[0].name), bytes };
}

export async function sendOn(shelf: Shelf, env: Env, mail: Mail): Promise<Sent> {
  const attachments = [];
  for (let n = 0; ; n += 1) { const file = fileOf(shelf, n); if (!file) break; attachments.push({ filename: file.name, content: Buffer.from(file.bytes.buffer as ArrayBuffer).toString('base64') }); }
  return sendMail(env, `parcel-${shelf.id}`, mail, attachments);
}
