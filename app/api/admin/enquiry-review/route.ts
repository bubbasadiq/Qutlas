import { NextResponse } from 'next/server';
import { isEnquiryStatus } from '../../../lib/enquiry-review';
import { authorizeStaff } from '../../../lib/supabase-server';

export const runtime = 'nodejs';

const fields = 'id, reference, status, material, start_mode, need_type, item_name, description, specifications, quantity, quantity_unit, customer_name, company, email, phone, location, delivery_preference, contact_method, instructions, files, uploads_completed, created_at';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const access = await authorizeStaff(request, ['customer_support']);
  if (!access.ok) return access.response;

  const page = Number(new URL(request.url).searchParams.get('page') ?? '0');
  if (!Number.isSafeInteger(page) || page < 0 || page > 10000) {
    return NextResponse.json({ error: 'Invalid page.' }, { status: 400 });
  }
  const { data, error } = await access.context.admin.from('enquiries').select(fields)
    .order('created_at', { ascending: false }).order('id', { ascending: false }).range(page * 25, page * 25 + 25);
  if (error) {
    console.error('Could not load enquiries:', error);
    return NextResponse.json({ error: 'Could not load enquiries.' }, { status: 503 });
  }
  return NextResponse.json({ enquiries: data.slice(0, 25), hasMore: data.length > 25 }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(request: Request) {
  const access = await authorizeStaff(request, ['customer_support']);
  if (!access.ok) return access.response;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body) ||
      !('id' in body) || typeof body.id !== 'string' || !uuid.test(body.id) ||
      !('status' in body) || !isEnquiryStatus(body.status) || Object.keys(body).length !== 2) {
    return NextResponse.json({ error: 'A valid enquiry and status are required.' }, { status: 400 });
  }
  const { data, error } = await access.context.admin.from('enquiries')
    .update({ status: body.status, updated_at: new Date().toISOString() }).eq('id', body.id).select('id').maybeSingle();
  if (error) {
    console.error('Could not update enquiry status:', error);
    return NextResponse.json({ error: 'Could not update the enquiry status.' }, { status: 503 });
  }
  if (!data) return NextResponse.json({ error: 'Enquiry not found.' }, { status: 404 });
  return NextResponse.json({ updated: true }, { headers: { 'Cache-Control': 'no-store' } });
}
