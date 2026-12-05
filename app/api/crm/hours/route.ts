import { NextRequest, NextResponse } from 'next/server';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { requirePro } from '@/lib/crm/require-pro';
import type { Json } from '@/lib/types/supabase';
import {
  BUSINESS_TIMEZONES,
  DEFAULT_SLOT_MINUTES,
  DEFAULT_TIMEZONE,
  isSlotMinutes,
  readBufferMinutes,
  parseWeekSchedule,
  scheduleIsValid,
  type WeekSchedule,
} from '@/lib/booking/businessHours';
import { DEFAULT_BOOKING_RULES, readBookingRules, type BookingRules } from '@/lib/booking/bookingRules';

function missingSlotColumn(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const message = error.message ?? '';
  return error.code === '42703' || error.code === 'PGRST204' || message.includes('appointment_slot_minutes');
}

function readSchedule(raw: unknown): WeekSchedule | null {
  const parsed = parseWeekSchedule(raw);
  if (!parsed.configured || !scheduleIsValid(parsed.schedule)) return null;
  return parsed.schedule;
}

/**
 * GET /api/crm/hours
 * Weekly hours, timezone, slot length, and the public booking switch for the pro's businesses.
 */
export async function GET() {
  try {
    const { error: authError, user, supabase } = await requirePro();
    if (authError || !user) return authError!;

    const baseColumns = 'id, slug, business_name, operating_hours, timezone, show_calendar_on_procard';
    const fullColumns = `${baseColumns}, appointment_slot_minutes`;
    const first = await supabase
      .from('businesses')
      .select(fullColumns)
      .eq('owner_id', user.id)
      .eq('is_active', true)
      .order('created_at', { ascending: true });
    const result = missingSlotColumn(first.error)
      ? await supabase
          .from('businesses')
          .select(baseColumns)
          .eq('owner_id', user.id)
          .eq('is_active', true)
          .order('created_at', { ascending: true })
      : first;
    if (result.error) {
      return NextResponse.json({ error: result.error.message || 'Failed to load hours' }, { status: 500 });
    }

    // Travel time lives in its own column (migration 164); read it separately so older databases still load.
    const ids = (result.data ?? []).map((row) => row.id);
    const buffers = new Map<string, number>();
    // Booking rules (migration 207) are read on their own too: without them the defaults show.
    const rulesById = new Map<string, BookingRules>();
    if (ids.length > 0) {
      const [bufferResult, rulesResult] = await Promise.all([
        supabase.from('businesses').select('id, appointment_buffer_minutes' as never).in('id', ids),
        supabase
          .from('businesses')
          .select('id, booking_min_notice_minutes, booking_max_days_ahead, booking_max_open_per_customer' as never)
          .in('id', ids),
      ]);
      if (!bufferResult.error) {
        for (const row of (bufferResult.data ?? []) as unknown as Array<{ id: string; appointment_buffer_minutes?: unknown }>) {
          buffers.set(row.id, readBufferMinutes(row.appointment_buffer_minutes));
        }
      }
      if (!rulesResult.error) {
        for (const row of (rulesResult.data ?? []) as unknown as Array<{ id: string; booking_min_notice_minutes?: unknown; booking_max_days_ahead?: unknown; booking_max_open_per_customer?: unknown }>) {
          rulesById.set(row.id, readBookingRules(row));
        }
      }
    }

    const businesses = (result.data ?? []).map((row) => {
      const parsed = parseWeekSchedule(row.operating_hours);
      const slot = Number((row as { appointment_slot_minutes?: number }).appointment_slot_minutes);
      return {
        id: row.id,
        slug: row.slug || row.id,
        businessName: row.business_name,
        timezone: row.timezone || DEFAULT_TIMEZONE,
        slotMinutes: isSlotMinutes(slot) ? slot : DEFAULT_SLOT_MINUTES,
        bufferMinutes: buffers.get(row.id) ?? 0,
        rules: rulesById.get(row.id) ?? { ...DEFAULT_BOOKING_RULES },
        bookingEnabled: row.show_calendar_on_procard === true,
        schedule: parsed.schedule,
        hoursConfigured: parsed.configured,
      };
    });
    return NextResponse.json({ businesses });
  } catch (err) {
    console.error('GET /api/crm/hours', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * PUT /api/crm/hours
 * Save weekly hours and whether customers can book an appointment.
 */
export async function PUT(request: NextRequest) {
  try {
    const { error: authError, user, supabase } = await requirePro();
    if (authError || !user) return authError!;

    const body = await request.json().catch(() => ({}));
    const businessId = typeof body.businessId === 'string' ? body.businessId : '';
    const timezone = typeof body.timezone === 'string' ? body.timezone : '';
    const slotMinutes = Number(body.slotMinutes);
    const bookingEnabled = body.bookingEnabled === true;
    const bufferMinutes = readBufferMinutes(body.bufferMinutes);
    const rules = readBookingRules({
      booking_min_notice_minutes: body.minNoticeMinutes,
      booking_max_days_ahead: body.maxDaysAhead,
      booking_max_open_per_customer: body.maxOpenPerCustomer,
    });
    const schedule = readSchedule(body.schedule);

    if (!businessId || !schedule) {
      return NextResponse.json({ error: 'A valid weekly schedule is required' }, { status: 400 });
    }
    if (!(BUSINESS_TIMEZONES as readonly string[]).includes(timezone)) {
      return NextResponse.json({ error: 'Choose a timezone' }, { status: 400 });
    }
    if (!isSlotMinutes(slotMinutes)) {
      return NextResponse.json({ error: 'Choose an appointment length' }, { status: 400 });
    }

    const { data: owned } = await supabase
      .from('businesses')
      .select('id')
      .eq('id', businessId)
      .eq('owner_id', user.id)
      .maybeSingle();
    if (!owned) return NextResponse.json({ error: 'Business not found' }, { status: 404 });

    const service = createServiceRoleClient();
    const update = {
      operating_hours: schedule as unknown as Json,
      timezone,
      show_calendar_on_procard: bookingEnabled,
      appointment_slot_minutes: slotMinutes,
    };
    let { error } = await service.from('businesses').update(update).eq('id', businessId);
    let slotColumnMissing = false;
    if (missingSlotColumn(error)) {
      slotColumnMissing = true;
      const fallback = await service
        .from('businesses')
        .update({
          operating_hours: schedule as unknown as Json,
          timezone,
          show_calendar_on_procard: bookingEnabled,
        })
        .eq('id', businessId);
      error = fallback.error;
    }
    if (error) return NextResponse.json({ error: error.message || 'Failed to save hours' }, { status: 500 });
    const bufferSave = await service
      .from('businesses')
      .update({ appointment_buffer_minutes: bufferMinutes } as never)
      .eq('id', businessId);
    const rulesSave = await service
      .from('businesses')
      .update({
        booking_min_notice_minutes: rules.minNoticeMinutes,
        booking_max_days_ahead: rules.maxDaysAhead,
        booking_max_open_per_customer: rules.maxOpenPerCustomer,
      } as never)
      .eq('id', businessId);
    return NextResponse.json({
      ok: true,
      warning: slotColumnMissing
        ? 'Hours saved. Apply migration 093_business_hours_booking.sql to store appointment length.'
        : bufferSave.error
          ? 'Hours saved. Apply migration 164_business_appointment_buffer.sql to store travel time.'
          : rulesSave.error
            ? 'Hours saved. Apply migration 207_booking_rules.sql to store the booking rules.'
            : undefined,
    });
  } catch (err) {
    console.error('PUT /api/crm/hours', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
