import { NextResponse } from 'next/server';
import { parseQuoteTemplate } from '../../../lib/quote-template';
import { authorizeStaff } from '../../../lib/supabase-server';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const access = await authorizeStaff(request, ['pricing_manager']);
  if (!access.ok) return access.response;
  const { data, error } = await access.context.admin.from('qutlas_quote_drafts')
    .select('id, template, created_by, created_at').order('created_at', { ascending: false }).limit(50);
  if (error) {
    console.error('Could not load quotation drafts:', error);
    return NextResponse.json({ error: 'Could not load quotation drafts.' }, { status: 503 });
  }
  return NextResponse.json({ drafts: data }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  const access = await authorizeStaff(request, ['pricing_manager']);
  if (!access.ok) return access.response;
  const length = request.headers.get('content-length');
  if (length && (!/^\d+$/.test(length) || Number(length) > 16_384)) {
    return NextResponse.json({ error: 'Template request is too large.' }, { status: 413 });
  }
  let template;
  try {
    if (!request.body) return NextResponse.json({ error: 'A template is required.' }, { status: 400 });
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 16_384) {
          await reader.cancel();
          return NextResponse.json({ error: 'Template request is too large.' }, { status: 413 });
        }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    template = parseQuoteTemplate(JSON.parse(new TextDecoder().decode(bytes)));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid template.' }, { status: 400 });
  }
  const { data, error } = await access.context.admin.from('qutlas_quote_drafts')
    .insert({ template, created_by: access.context.userId }).select('id, template, created_by, created_at').single();
  if (error) {
    console.error('Could not save quotation draft:', error);
    return NextResponse.json({ error: 'Could not save the quotation draft.' }, { status: 503 });
  }
  return NextResponse.json(data, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}
