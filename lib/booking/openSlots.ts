import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/types/supabase';
import {
  addDaysToDateKey,
  dateKeyInZone,
  dayKeyForDateKey,
  padBusy,
  pruneSlots,
  slotsForDateKey,
  zonedDayRange,
  type BusyRange,
  type SlotInterval,
} from '@/lib/booking/businessHours';
import { loadBusinessBookingWindow, type BusinessBookingWindow } from '@/lib/booking/loadBookingWindow';
import {
  MAX_VISIT_MINUTES,
  beyondHorizon,
  earliestStart,
  readServiceBookingMinutes,
  visitMinutesFor,
} from '@/lib/booking/bookingRules';
import { recurringBusyForDate, type RecurringBlock } from '@/lib/booking/recurringBlocks';

type ServiceClient = SupabaseClient<Database>;

export interface OpenSlot {
  start: string;
  end: string;
}

export type BusyRows = {
  blocks: Array<{ start_at: string; end_at: string; type: string }>;
  bookings: Array<{ id: string; slot_start_at: string; slot_end_at: string }>;
  /** The pro's own calendar events (estimate visits, meetings, follow-ups); empty when they do not block. */
  events: Array<{ start_at: string; end_at: string; task_type: string }>;
  /** null when the repeating-blocks table is not there yet. */
  recurring: RecurringBlock[] | null;
};

/**
 * Time off, available windows, bookings, repeating blocks and (when ownEvents) the pro's own calendar
 * events that touch the range (one or more days).
 */
async function loadBusyRows(
  service: ServiceClient,
  window: BusinessBookingWindow,
  range: { start: Date; end: Date },
  ownEvents = true
): Promise<BusyRows> {
  const [blocks, bookings, recurring, events] = await Promise.all([
    service
      .from('pro_crm_availability')
      .select('start_at, end_at, type')
      .eq('owner_id', window.ownerId)
      .lt('start_at', range.end.toISOString())
      .gt('end_at', range.start.toISOString()),
    service
      .from('pro_estimate_bookings')
      .select('id, slot_start_at, slot_end_at')
      .eq('business_id', window.id)
      .eq('status', 'confirmed')
      .lt('slot_start_at', range.end.toISOString())
      .gt('slot_end_at', range.start.toISOString()),
    // Repeating busy times (every Monday 2:30-4:30, every other Friday...). If the table is not there yet, skip it.
    service
      .from('pro_recurring_blocks' as never)
      .select('id, weekdays, start_time, end_time, every_weeks, starts_on, ends_on, note')
      .eq('owner_id', window.ownerId),
    // A visit or meeting the pro put on their calendar (CRM or ProBot) is busy time too.
    ownEvents
      ? service
          .from('pro_crm_tasks')
          .select('start_at, end_at, task_type')
          .eq('owner_id', window.ownerId)
          .lt('start_at', range.end.toISOString())
          .gt('end_at', range.start.toISOString())
      : Promise.resolve({ data: [] }),
  ]);
  return {
    blocks: blocks.data ?? [],
    bookings: bookings.data ?? [],
    events: events.data ?? [],
    recurring: recurring.error ? null : ((recurring.data ?? []) as unknown as RecurringBlock[]),
  };
}

/** What blocks one day, from rows loaded for that day or a longer range. */
export function busyForDay(
  rows: BusyRows,
  window: BusinessBookingWindow,
  dayRange: { start: Date; end: Date },
  dateKey: string,
  ignoreBookingId?: string
): { unavailable: BusyRange[]; available: BusyRange[]; bookings: BusyRange[] } {
  const unavailable: BusyRange[] = rows.recurring ? recurringBusyForDate(rows.recurring, dateKey, window.timezone) : [];
  const available: BusyRange[] = [];
  const dayStart = dayRange.start.getTime();
  const dayEnd = dayRange.end.getTime();
  for (const row of rows.blocks) {
    // Only this day's blocks: one available window anywhere in the day limits the day to its windows.
    if (new Date(row.start_at).getTime() >= dayEnd || new Date(row.end_at).getTime() <= dayStart) continue;
    const rangeRow = { start: row.start_at, end: row.end_at };
    if (row.type === 'unavailable') unavailable.push(rangeRow);
    if (row.type === 'available') available.push(rangeRow);
  }
  // The pro's own estimate visits are out at a customer's like a booking (travel time on both sides);
  // meetings and follow-ups only take their own time.
  const visits: BusyRange[] = [];
  for (const event of rows.events) {
    const rangeRow = { start: event.start_at, end: event.end_at };
    if (event.task_type === 'estimate_appointment') visits.push(rangeRow);
    else unavailable.push(rangeRow);
  }
  return {
    unavailable,
    available,
    // Booked appointments keep the travel time free on both sides.
    bookings: padBusy(
      [
        ...rows.bookings.filter((row) => row.id !== ignoreBookingId).map((row) => ({ start: row.slot_start_at, end: row.slot_end_at })),
        ...visits,
      ],
      window.bufferMinutes
    ),
  };
}

async function loadBusy(
  service: ServiceClient,
  window: BusinessBookingWindow,
  range: { start: Date; end: Date },
  dateKey: string,
  ignoreBookingId?: string,
  ownEvents = true
): Promise<{ unavailable: BusyRange[]; available: BusyRange[]; bookings: BusyRange[] }> {
  return busyForDay(await loadBusyRows(service, window, range, ownEvents), window, range, dateKey, ignoreBookingId);
}

/**
 * Whether the pro's own calendar events block the time: yes for customers; no when the pro moves an
 * appointment (applyRules false), who sees the overlap and decides.
 */
function ownEventsBlock(options: Pick<SlotOptions, 'applyRules' | 'ownEvents'>): boolean {
  return options.ownEvents ?? options.applyRules !== false;
}

/** Longest range the day counts answer for (a month and a bit). */
export const MAX_OPEN_COUNT_DAYS = 35;

export interface SlotOptions {
  /** How long the visit takes (whole slots); default one slot. */
  visitMinutes?: number;
  /** The services picked: the visit takes their lengths (read here, from the database). */
  serviceIds?: string[];
  /**
   * Minimum notice and how far ahead (migration 207). On for customers; off when the pro moves an
   * appointment from ProsCRM.
   */
  applyRules?: boolean;
  /** The pro's own calendar events block the time. Default: the same as applyRules. */
  ownEvents?: boolean;
}

/** The visit length for the picked services (migration 207); one slot without them or the column. */
async function resolveVisitMinutes(
  service: ServiceClient,
  window: BusinessBookingWindow,
  options: SlotOptions
): Promise<SlotOptions> {
  const ids = (options.serviceIds ?? []).filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 20);
  if (options.visitMinutes || ids.length === 0) return options;
  const lengths = await service
    .from('pro_crm_services')
    .select('id, booking_minutes' as never)
    .eq('owner_id', window.ownerId)
    .in('id', ids);
  const byId = new Map<string, number | null>();
  if (!lengths.error) {
    for (const row of (lengths.data ?? []) as unknown as Array<{ id: string; booking_minutes?: unknown }>) {
      byId.set(row.id, readServiceBookingMinutes(row.booking_minutes));
    }
  }
  return { ...options, visitMinutes: visitMinutesFor(window.slotMinutes, ids.map((id) => byId.get(id) ?? null)) };
}

/** One visit length in whole slots, between one slot and a working day. */
function visitLength(window: BusinessBookingWindow, visitMinutes: number | undefined): number {
  const slot = window.slotMinutes;
  const wanted = visitMinutes && Number.isFinite(visitMinutes) ? visitMinutes : slot;
  return Math.min(Math.max(slot, Math.ceil(wanted / slot) * slot), Math.max(slot, Math.floor(MAX_VISIT_MINUTES / slot) * slot));
}

/**
 * Start times of a day for a visit of `visitMinutes`: every slot start whose visit still ends by
 * closing, after the minimum notice, and none past how far ahead the pro books.
 */
function candidateVisits(
  window: BusinessBookingWindow,
  dateKey: string,
  now: Date | undefined,
  options: SlotOptions
): SlotInterval[] {
  if (options.applyRules !== false && now && beyondHorizon(dateKey, dateKeyInZone(now, window.timezone), window.rules)) {
    return [];
  }
  const generated = slotsForDateKey({
    dateKey,
    schedule: window.schedule,
    timeZone: window.timezone,
    slotMinutes: window.slotMinutes,
    now,
  });
  if (generated.length === 0) return [];
  const closeMs = Math.max(...generated.map((slot) => slot.end.getTime()));
  const lengthMs = visitLength(window, options.visitMinutes) * 60_000;
  const earliestMs = options.applyRules !== false && now ? earliestStart(now, window.rules).getTime() : -Infinity;
  return generated
    .map((slot) => ({ start: slot.start, end: new Date(slot.start.getTime() + lengthMs) }))
    .filter((visit) => visit.end.getTime() <= closeMs && visit.start.getTime() >= earliestMs);
}

/**
 * How many open times each day has, from `fromKey` for `days` days: one set of queries for the
 * whole range. The Day view uses it to start on the next day with times and to grey out the rest.
 */
export async function openSlotCountsForDays(
  service: ServiceClient,
  businessId: string,
  fromKey: string,
  days: number,
  now = new Date(),
  options: SlotOptions = {}
): Promise<{ counts: Record<string, number>; bookingEnabled: boolean; timezone: string } | null> {
  const window = await loadBusinessBookingWindow(service, businessId);
  if (!window) return null;
  if (!window.bookingEnabled) return { counts: {}, bookingEnabled: false, timezone: window.timezone };
  options = await resolveVisitMinutes(service, window, options);
  const total = Math.min(Math.max(1, Math.floor(days)), MAX_OPEN_COUNT_DAYS);
  const keys = Array.from({ length: total }, (_, index) => addDaysToDateKey(fromKey, index));
  const range = {
    start: zonedDayRange(keys[0], window.timezone).start,
    end: zonedDayRange(keys[keys.length - 1], window.timezone).end,
  };
  const rows = await loadBusyRows(service, window, range, ownEventsBlock(options));
  const counts: Record<string, number> = {};
  for (const dateKey of keys) {
    const visits = candidateVisits(window, dateKey, now, options);
    counts[dateKey] = visits.length
      ? pruneSlots(visits, busyForDay(rows, window, zonedDayRange(dateKey, window.timezone), dateKey)).length
      : 0;
  }
  return { counts, bookingEnabled: true, timezone: window.timezone };
}

export async function openSlotsForDay(
  service: ServiceClient,
  businessId: string,
  dateKey: string,
  now = new Date(),
  ignoreBookingId?: string,
  options: SlotOptions = {}
): Promise<{ slots: OpenSlot[]; bookingEnabled: boolean; closed: boolean; timezone: string } | null> {
  const window = await loadBusinessBookingWindow(service, businessId);
  if (!window) return null;
  if (!window.bookingEnabled) {
    return { slots: [], bookingEnabled: false, closed: false, timezone: window.timezone };
  }
  const closed = !window.schedule[dayKeyForDateKey(dateKey, window.timezone)]?.open;
  const range = zonedDayRange(dateKey, window.timezone);
  const [busy, resolved] = await Promise.all([
    loadBusy(service, window, range, dateKey, ignoreBookingId, ownEventsBlock(options)),
    resolveVisitMinutes(service, window, options),
  ]);
  options = resolved;
  const slots = pruneSlots(candidateVisits(window, dateKey, now, options), busy).map((slot) => ({
    start: slot.start.toISOString(),
    end: slot.end.toISOString(),
  }));
  return { slots, bookingEnabled: true, closed, timezone: window.timezone };
}

/**
 * Whether this exact visit can still be booked: it starts on a slot, lasts whole slots and ends by
 * closing, keeps the pro's rules (unless applyRules is false), and nothing is booked or blocked then.
 */
export async function slotIsOpen(
  service: ServiceClient,
  businessId: string,
  start: Date,
  end: Date,
  ignoreBookingId?: string,
  options: Pick<SlotOptions, 'applyRules' | 'ownEvents'> = {}
): Promise<'missing' | 'disabled' | 'invalid' | 'too_soon' | 'too_far' | 'taken' | 'ok'> {
  const window = await loadBusinessBookingWindow(service, businessId);
  if (!window) return 'missing';
  if (!window.bookingEnabled) return 'disabled';
  const lengthMinutes = (end.getTime() - start.getTime()) / 60_000;
  if (!Number.isFinite(lengthMinutes) || lengthMinutes <= 0 || lengthMinutes % window.slotMinutes !== 0) return 'invalid';
  if (lengthMinutes > Math.max(window.slotMinutes, MAX_VISIT_MINUTES)) return 'invalid';
  const dateKey = dateKeyInZone(start, window.timezone);
  const visits = candidateVisits(window, dateKey, undefined, { visitMinutes: lengthMinutes, applyRules: false });
  const matches = visits.some((visit) => visit.start.getTime() === start.getTime() && visit.end.getTime() === end.getTime());
  if (!matches) return 'invalid';
  if (start.getTime() < Date.now() - 60 * 1000) return 'taken';
  if (options.applyRules !== false) {
    const now = new Date();
    if (start.getTime() < earliestStart(now, window.rules).getTime()) return 'too_soon';
    if (beyondHorizon(dateKey, dateKeyInZone(now, window.timezone), window.rules)) return 'too_far';
  }

  const range = zonedDayRange(dateKey, window.timezone);
  const busy = await loadBusy(service, window, range, dateKey, ignoreBookingId, ownEventsBlock(options));
  const still = pruneSlots([{ start, end }], busy).length > 0;
  return still ? 'ok' : 'taken';
}
