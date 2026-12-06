import { NextRequest, NextResponse } from 'next/server';
import { createClient, createServiceRoleClient } from '@/lib/supabase/server';
import { requirePro } from '@/lib/crm/require-pro';
import { TIME_OFF_CLASH_CODE, bookingsInRanges, type TimeRange } from '@/lib/booking/timeOffClash';

/** Most days one request may block (a month). */
const MAX_RANGES = 31;

async function requireCalendarPro() {
  const result = await requirePro();
  return { error: result.error, user: result.user };
}

/**
 * GET /api/crm/availability?from=ISO&to=ISO
 * List availability/calendar events for the authenticated contractor in the given range. ProBot can use this for scheduling.
 */
export async function GET(request: NextRequest) {
  try {
    const { error: authError, user } = await requireCalendarPro();
    if (authError || !user) return authError!;

    const { searchParams } = new URL(request.url);
    const fromParam = searchParams.get('from');
    const toParam = searchParams.get('to');
    const from = fromParam ? new Date(fromParam) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const to = toParam ? new Date(toParam) : new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0, 23, 59, 59);

    const supabase = await createClient();
    const { data: rows, error } = await supabase
      .from('pro_crm_availability')
      .select('*')
      .eq('owner_id', user.id)
      .gte('end_at', from.toISOString())
      .lte('start_at', to.toISOString())
      .order('start_at', { ascending: true });

    if (error) return NextResponse.json({ error: error.message || 'Failed to fetch availability' }, { status: 500 });

    return NextResponse.json({ availability: rows ?? [] });
  } catch (err) {
    console.error('GET /api/crm/availability', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * POST /api/crm/availability
 * Create an availability block (available, unavailable, or appointment): { type, startAt, endAt, note }
 * or several at once with ranges: [{ startAt, endAt }] (ProBot's "close Monday to Wednesday").
 * Time off that covers confirmed bookings answers 409 with code bookings_in_time_off and the
 * bookings, unless allowOverlap is true (the pro saw them and chose to block anyway).
 */
export async function POST(request: NextRequest) {
  try {
    const { error: authError, user } = await requireCalendarPro();
    if (authError || !user) return authError!;

    const body = await request.json();
    const type = ['available', 'unavailable', 'appointment'].includes(body.type) ? body.type : 'available';
    const rawRanges: unknown[] = Array.isArray(body.ranges) ? body.ranges : [{ startAt: body.startAt ?? body.start_at, endAt: body.endAt ?? body.end_at }];
    if (rawRanges.length === 0 || rawRanges.length > MAX_RANGES) {
      return NextResponse.json({ error: `Send 1 to ${MAX_RANGES} time ranges` }, { status: 400 });
    }
    const ranges: TimeRange[] = [];
    for (const raw of rawRanges) {
      const item = (raw ?? {}) as Record<string, unknown>;
      const startAt = item.startAt ?? item.start_at;
      const endAt = item.endAt ?? item.end_at;
      if (!startAt || !endAt) return NextResponse.json({ error: 'startAt and endAt are required' }, { status: 400 });
      const start = new Date(String(startAt));
      const end = new Date(String(endAt));
      if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
        return NextResponse.json({ error: 'Valid start and end times required; end must be after start' }, { status: 400 });
      }
      ranges.push({ start: start.toISOString(), end: end.toISOString() });
    }

    const note = typeof body.note === 'string' ? body.note.trim() || null : null;

    if (type === 'unavailable' && body.allowOverlap !== true) {
      const bookings = await bookingsInRanges(createServiceRoleClient(), user.id, ranges);
      if (bookings.length > 0) {
        return NextResponse.json(
          { error: 'Customers are already booked in this time', code: TIME_OFF_CLASH_CODE, bookings },
          { status: 409 }
        );
      }
    }

    const supabase = await createClient();
    const { data: rows, error } = await supabase
      .from('pro_crm_availability')
      .insert(ranges.map((range) => ({ owner_id: user.id, type, start_at: range.start, end_at: range.end, note })))
      .select('id, start_at, end_at, type, note');

    if (error || !rows?.length) return NextResponse.json({ error: error?.message || 'Failed to create availability' }, { status: 500 });
    return NextResponse.json(Array.isArray(body.ranges) ? { id: rows[0].id, blocks: rows } : rows[0], { status: 201 });
  } catch (err) {
    console.error('POST /api/crm/availability', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
