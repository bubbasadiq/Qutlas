import { NextResponse } from 'next/server';

export function POST() {
  return NextResponse.json(
    { error: 'Online ordering is unavailable. Please submit a request for a reviewed quotation.' },
    { status: 410 },
  );
}
