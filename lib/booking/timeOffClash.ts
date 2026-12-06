import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/types/supabase';
import { DEFAULT_TIMEZONE, addDaysToDateKey, dateKeyInZone } from '@/lib/booking/businessHours';
import { recurringOccurrences, type RecurringBlock } from '@/lib/booking/recurringBlocks';

/**
 * Time off that lands on appointments customers already booked. Blocking time only stops NEW
 * bookings; the ones inside it stay, so the pro is shown them before saving (CRM calendar,
 * repeating busy times, ProBot's block_time card) and can move or cancel them.
 */

type ServiceClient = SupabaseClient<Database>;

export interface TimeRange {
  start: string;
  end: string;
}

export interface ClashingBooking {
  id: string;
  name: string;
  serviceName: string | null;
  startAt: string;
  endAt: string;
  timezone: string;
}

/** The answer the time-off APIs give when bookings are inside it and allowOverlap was not sent. */
export const TIME_OFF_CLASH_CODE = 'bookings_in_time_off';

/** How far ahead a repeating block is checked: the longest "book up to" window (bookingRules). */
const RECURRING_CHECK_DAYS = 180;

export function rangesOverlap(a: TimeRange, b: TimeRange): boolean {
  return new Date(a.start).getTime() < new Date(b.end).getTime() && new Date(b.start).getTime() < new Date(a.end).getTime();
}

type BookingRow = {
  id: string;
  business_id: string;
  customer_user_id: string | null;
  guest_first_name: string | null;
  guest_last_name: string | null;
  service_name: string | null;
  slot_start_at: string;
  slot_end_at: string;
};

/** Confirmed upcoming bookings on the pro's businesses between two instants, with each business's time zone. */
async function upcomingBookings(
  service: ServiceClient,
  ownerId: string,
  from: Date,
  to: Date
): Promise<{ rows: BookingRow[]; zones: Map<string, string> }> {
  const { data: businesses } = await service.from('businesses').select('id, timezone').eq('owner_id', ownerId);
  const zones = new Map((businesses ?? []).map((row) => [row.id, row.timezone || DEFAULT_TIMEZONE]));
  if (zones.size === 0) return { rows: [], zones };
  const now = new Date();
  const { data } = await service
    .from('pro_estimate_bookings')
    .select('id, business_id, customer_user_id, guest_first_name, guest_last_name, service_name, slot_start_at, slot_end_at')
    .in('business_id', [...zones.keys()])
    .eq('status', 'confirmed')
    .gt('slot_end_at', (from > now ? from : now).toISOString())
    .lt('slot_start_at', to.toISOString())
    .order('slot_start_at', { ascending: true });
  return { rows: (data ?? []) as BookingRow[], zones };
}

type NamedRow = Pick<BookingRow, 'customer_user_id' | 'guest_first_name' | 'guest_last_name'>;

/** Names of signed-in customers who booked (their profile), by user id. */
export async function bookingProfileNames(service: ServiceClient, rows: NamedRow[]): Promise<Map<string, string>> {
  const userIds = [...new Set(rows.map((row) => row.customer_user_id).filter((id): id is string => !!id))];
  const names = new Map<string, string>();
  if (userIds.length === 0) return names;
  const { data: profiles } = await service.from('profiles').select('id, first_name, last_name').in('id', userIds);
  for (const profile of profiles ?? []) {
    const name = [profile.first_name, profile.last_name].filter(Boolean).join(' ').trim();
    if (name) names.set(profile.id, name);
  }
  return names;
}

/** Who booked: the guest's name, else the signed-in customer's profile name, else null. */
export function bookingPersonName(row: NamedRow, profileNames: Map<string, string>): string | null {
  return (
    [row.guest_first_name, row.guest_last_name].filter(Boolean).join(' ').trim() ||
    (row.customer_user_id ? profileNames.get(row.customer_user_id) : undefined) ||
    null
  );
}

async function named(service: ServiceClient, rows: BookingRow[], zones: Map<string, string>): Promise<ClashingBooking[]> {
  const names = await bookingProfileNames(service, rows);
  return rows.map((row) => ({
    id: row.id,
    name: bookingPersonName(row, names) ?? 'Customer',
    serviceName: row.service_name,
    startAt: row.slot_start_at,
    endAt: row.slot_end_at,
    timezone: zones.get(row.business_id) ?? DEFAULT_TIMEZONE,
  }));
}

/** Confirmed, not yet finished bookings that fall inside any of these ranges. */
export async function bookingsInRanges(service: ServiceClient, ownerId: string, ranges: TimeRange[]): Promise<ClashingBooking[]> {
  if (ranges.length === 0) return [];
  const from = new Date(Math.min(...ranges.map((range) => new Date(range.start).getTime())));
  const to = new Date(Math.max(...ranges.map((range) => new Date(range.end).getTime())));
  const { rows, zones } = await upcomingBookings(service, ownerId, from, to);
  const hits = rows.filter((row) => ranges.some((range) => rangesOverlap(range, { start: row.slot_start_at, end: row.slot_end_at })));
  return named(service, hits, zones);
}

/** Confirmed bookings in the next 180 days that a new repeating block would cover, in each business's time zone. */
export async function bookingsInRecurringBlock(
  service: ServiceClient,
  ownerId: string,
  block: Omit<RecurringBlock, 'id'>
): Promise<ClashingBooking[]> {
  const now = new Date();
  const to = new Date(now.getTime() + RECURRING_CHECK_DAYS * 86_400_000);
  const { rows, zones } = await upcomingBookings(service, ownerId, now, to);
  if (rows.length === 0) return [];
  const withId: RecurringBlock = { ...block, id: 'new' };
  const hits = rows.filter((row) => {
    const zone = zones.get(row.business_id) ?? DEFAULT_TIMEZONE;
    // Only the booking's own day (and the day before, for a block that runs past midnight in another zone).
    const dayKey = dateKeyInZone(new Date(row.slot_start_at), zone);
    return recurringOccurrences([withId], addDaysToDateKey(dayKey, -1), dayKey, zone).some((item) =>
      rangesOverlap(item, { start: row.slot_start_at, end: row.slot_end_at })
    );
  });
  return named(service, hits, zones);
}
