import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient, createServiceRoleClient } from '@/lib/supabase/server';
import { requirePro } from '@/lib/crm/require-pro';
import { parseRecurringBlockInput } from '@/lib/booking/recurringBlocks';
import { TIME_OFF_CLASH_CODE, bookingsInRecurringBlock } from '@/lib/booking/timeOffClash';

const COLUMNS = 'id, weekdays, start_time, end_time, every_weeks, starts_on, ends_on, note';

/**
 * PATCH /api/crm/recurring-blocks/[id]: change a repeating busy time. Same body and checks as POST
 * (days, times, repeat, dates, note); answers 409 bookings_in_time_off unless allowOverlap is true.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { error: authError, user } = await requirePro();
    if (authError || !user) return authError!;
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const parsed = parseRecurringBlockInput(body);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    if (body.allowOverlap !== true) {
      const bookings = await bookingsInRecurringBlock(createServiceRoleClient(), user.id, parsed.row);
      if (bookings.length > 0) {
        return NextResponse.json(
          { error: 'Customers are already booked in this time', code: TIME_OFF_CLASH_CODE, bookings },
          { status: 409 }
        );
      }
    }
    const supabase = (await createClient()) as unknown as SupabaseClient;
    const { data, error } = await supabase
      .from('pro_recurring_blocks')
      .update(parsed.row)
      .eq('id', id)
      .eq('owner_id', user.id)
      .select(COLUMNS)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data) return NextResponse.json({ error: 'Busy time not found' }, { status: 404 });
    return NextResponse.json(data);
  } catch (err) {
    console.error('PATCH /api/crm/recurring-blocks/[id]', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/** DELETE /api/crm/recurring-blocks/[id]: stop a repeating busy time. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { error: authError, user } = await requirePro();
    if (authError || !user) return authError!;
    const { id } = await params;
    const supabase = (await createClient()) as unknown as SupabaseClient;
    const { error } = await supabase.from('pro_recurring_blocks').delete().eq('id', id).eq('owner_id', user.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/crm/recurring-blocks/[id]', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
