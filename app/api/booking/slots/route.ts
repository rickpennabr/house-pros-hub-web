import { NextRequest, NextResponse } from 'next/server';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { openSlotCountsForDays, openSlotsForDay } from '@/lib/booking/openSlots';

/**
 * GET /api/booking/slots?businessId=UUID&date=YYYY-MM-DD
 * Open appointment times for one civil date in the business timezone.
 * With ?from=YYYY-MM-DD&days=N instead: the number of open times on each of those days (up to 35).
 * Hours come from the pro's weekly schedule. Time off and existing bookings are removed.
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const businessId = searchParams.get('businessId');
    const dateStr = searchParams.get('date');
    // ?services=id,id: the visit takes those services' lengths (a long visit needs free slots in a row).
    const serviceIds = (searchParams.get('services') ?? '').split(',').map((id) => id.trim()).filter(Boolean);

    // ?from=YYYY-MM-DD&days=N: how many open times each day has ({ counts: { date: n } }).
    const fromStr = searchParams.get('from');
    if (fromStr !== null) {
      const days = Number(searchParams.get('days') ?? '7');
      if (!businessId || !/^\d{4}-\d{2}-\d{2}$/.test(fromStr) || !Number.isFinite(days)) {
        return NextResponse.json({ error: 'businessId, from (YYYY-MM-DD) and days are required' }, { status: 400 });
      }
      const counts = await openSlotCountsForDays(createServiceRoleClient(), businessId, fromStr, days, new Date(), { serviceIds });
      if (!counts) return NextResponse.json({ error: 'Business not found' }, { status: 404 });
      return NextResponse.json(counts);
    }

    if (!businessId || !dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return NextResponse.json({ error: 'businessId and date (YYYY-MM-DD) are required' }, { status: 400 });
    }

    const service = createServiceRoleClient();
    const result = await openSlotsForDay(service, businessId, dateStr, new Date(), undefined, { serviceIds });
    if (!result) return NextResponse.json({ error: 'Business not found' }, { status: 404 });
    return NextResponse.json(result);
  } catch (err) {
    console.error('GET /api/booking/slots', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
