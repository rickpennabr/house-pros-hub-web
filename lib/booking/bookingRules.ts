/**
 * Booking rules a pro sets in ProsCRM > Calendar > Hours (migration 207), and the length of a visit.
 * Pure functions: the slots API, the booking API and the settings screen share them.
 */

export interface BookingRules {
  /** The earliest a customer can book, in minutes from now. */
  minNoticeMinutes: number;
  /** How far ahead customers can book, in days (today counts as day 0). */
  maxDaysAhead: number;
  /** Upcoming appointments one customer may hold with the business at once. */
  maxOpenPerCustomer: number;
}

export const DEFAULT_BOOKING_RULES: BookingRules = {
  minNoticeMinutes: 120,
  maxDaysAhead: 60,
  maxOpenPerCustomer: 2,
};

export const MIN_NOTICE_OPTIONS = [0, 60, 120, 240, 720, 1440, 2880] as const;
export const MAX_DAYS_AHEAD_OPTIONS = [7, 14, 30, 60, 90, 180] as const;
export const MAX_OPEN_PER_CUSTOMER_OPTIONS = [1, 2, 3, 5] as const;
/** Visit lengths a service can have; null means one appointment slot. */
export const SERVICE_BOOKING_MINUTE_OPTIONS = [30, 45, 60, 90, 120, 180, 240] as const;
/** Longest visit: a full working day. */
export const MAX_VISIT_MINUTES = 480;

function pick(value: unknown, allowed: readonly number[], fallback: number): number {
  const number = Number(value);
  return allowed.includes(number) ? number : fallback;
}

/** Rules from a businesses row (or a request body); anything unknown falls back to the default. */
export function readBookingRules(row: {
  booking_min_notice_minutes?: unknown;
  booking_max_days_ahead?: unknown;
  booking_max_open_per_customer?: unknown;
} | null | undefined): BookingRules {
  return {
    minNoticeMinutes: pick(row?.booking_min_notice_minutes, MIN_NOTICE_OPTIONS, DEFAULT_BOOKING_RULES.minNoticeMinutes),
    maxDaysAhead: pick(row?.booking_max_days_ahead, MAX_DAYS_AHEAD_OPTIONS, DEFAULT_BOOKING_RULES.maxDaysAhead),
    maxOpenPerCustomer: pick(
      row?.booking_max_open_per_customer,
      MAX_OPEN_PER_CUSTOMER_OPTIONS,
      DEFAULT_BOOKING_RULES.maxOpenPerCustomer
    ),
  };
}

/** A service's visit length from the database: one of the options, else null (one slot). */
export function readServiceBookingMinutes(value: unknown): number | null {
  if (value == null) return null;
  const number = Number(value);
  return (SERVICE_BOOKING_MINUTE_OPTIONS as readonly number[]).includes(number) ? number : null;
}

/**
 * How long a visit takes: the picked services' lengths added up (a service without one counts as one
 * slot), rounded up to whole slots, at least one slot and at most a working day. A general estimate
 * or follow-up alone is one slot.
 */
export function visitMinutesFor(slotMinutes: number, serviceMinutes: Array<number | null>): number {
  const slot = Math.max(1, Math.round(slotMinutes));
  const total = serviceMinutes.reduce<number>((sum, minutes) => sum + (minutes ?? slot), 0);
  const slots = Math.max(1, Math.ceil(total / slot));
  return Math.min(slots * slot, Math.max(slot, Math.floor(MAX_VISIT_MINUTES / slot) * slot));
}

/** The earliest start a customer may book now. */
export function earliestStart(now: Date, rules: BookingRules): Date {
  return new Date(now.getTime() + rules.minNoticeMinutes * 60_000);
}

/** True when a date (YYYY-MM-DD) is past how far ahead the pro takes bookings. */
export function beyondHorizon(dateKey: string, todayKey: string, rules: BookingRules): boolean {
  const day = Date.UTC(Number(dateKey.slice(0, 4)), Number(dateKey.slice(5, 7)) - 1, Number(dateKey.slice(8, 10)));
  const today = Date.UTC(Number(todayKey.slice(0, 4)), Number(todayKey.slice(5, 7)) - 1, Number(todayKey.slice(8, 10)));
  if (!Number.isFinite(day) || !Number.isFinite(today)) return true;
  return Math.round((day - today) / 86_400_000) > rules.maxDaysAhead;
}
