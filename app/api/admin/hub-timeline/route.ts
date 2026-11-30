import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/blog/admin';
import { loadHubTimeline } from '@/lib/admin/hub-timeline';

/**
 * GET /api/admin/hub-timeline?days=7
 * Every important event on the Hub (customers, pros, admin), newest first. Admin only.
 */
export async function GET(request: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;
  const days = Number(request.nextUrl.searchParams.get('days') ?? 7);
  try {
    const events = await loadHubTimeline({ days: Number.isFinite(days) ? days : 7, limit: 600 });
    return NextResponse.json({ events });
  } catch (err) {
    console.error('GET /api/admin/hub-timeline', err);
    return NextResponse.json({ error: 'Could not load the Hub timeline' }, { status: 500 });
  }
}
