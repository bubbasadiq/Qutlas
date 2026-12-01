import { NextResponse } from 'next/server';
import { authorizeStaff } from '../../../lib/supabase-server';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const access = await authorizeStaff(request, ['customer_support']);
  if (!access.ok) return access.response;
  const params = new URL(request.url).searchParams;
  const id = params.get('id') ?? '';
  const indexText = params.get('index') ?? '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || !/^[0-7]$/.test(indexText)) {
    return NextResponse.json({ error: 'Invalid file request.' }, { status: 400 });
  }
  const { data, error } = await access.context.admin.from('enquiries')
    .select('files, uploads_completed').eq('id', id).maybeSingle();
  if (error) {
    console.error('Could not load enquiry files:', error);
    return NextResponse.json({ error: 'Could not load the file.' }, { status: 503 });
  }
  if (!data) return NextResponse.json({ error: 'Enquiry not found.' }, { status: 404 });
  if (!data.uploads_completed) return NextResponse.json({ error: 'The customer has not completed all uploads.' }, { status: 409 });
  const file: unknown = Array.isArray(data.files) ? data.files[Number(indexText)] : null;
  if (typeof file !== 'object' || file === null || !('path' in file) || typeof file.path !== 'string' ||
      !file.path.startsWith(`enquiries/${id}/`) || file.path.split('/').length !== 3) {
    return NextResponse.json({ error: 'File not found.' }, { status: 404 });
  }
  const { data: signed, error: signingError } = await access.context.admin.storage.from('qutlas-project-files')
    .createSignedUrl(file.path, 300, { download: true });
  if (signingError || !signed?.signedUrl) {
    console.error('Could not prepare enquiry file download:', signingError);
    return NextResponse.json({ error: 'Could not prepare the file download.' }, { status: 503 });
  }
  return NextResponse.json({ url: signed.signedUrl }, { headers: { 'Cache-Control': 'no-store' } });
}
