import { test } from 'node:test';
import assert from 'node:assert/strict';
import { busyForDay, type BusyRows } from './openSlots';
import { DEFAULT_SCHEDULE, pruneSlots, slotsForDateKey, zonedDayRange, zonedLocalToUtc } from './businessHours';
import { DEFAULT_BOOKING_RULES } from './bookingRules';
import type { BusinessBookingWindow } from './loadBookingWindow';

const TZ = 'America/Los_Angeles';
const DAY = '2026-12-08';
const iso = (time: string) => zonedLocalToUtc(DAY, time, TZ).toISOString();

const WINDOW: BusinessBookingWindow = {
  id: 'biz',
  ownerId: 'pro',
  businessName: 'Pavers',
  email: null,
  slug: 'pavers',
  timezone: TZ,
  bookingEnabled: true,
  slotMinutes: 60,
  bufferMinutes: 30,
  schedule: DEFAULT_SCHEDULE,
  hoursConfigured: true,
  rules: { ...DEFAULT_BOOKING_RULES },
};

const ROWS: BusyRows = {
  blocks: [],
  bookings: [],
  recurring: [],
  events: [
    // An estimate visit the pro put on the calendar: out at a customer's, travel time on both sides.
    { start_at: iso('10:00'), end_at: iso('11:00'), task_type: 'estimate_appointment' },
    // A meeting: only its own hour.
    { start_at: iso('14:00'), end_at: iso('15:00'), task_type: 'business_meeting' },
  ],
};

test('the pro\x27s own visits and meetings take booking times away from customers', () => {
  const busy = busyForDay(ROWS, WINDOW, zonedDayRange(DAY, TZ), DAY);
  const slots = slotsForDateKey({ dateKey: DAY, schedule: DEFAULT_SCHEDULE, timeZone: TZ, slotMinutes: 60 });
  const open = pruneSlots(slots, busy).map((slot) => slot.start.toISOString());
  // 8-5 in hour slots. The visit takes 9 and 11 too (30 minutes of travel each side); the meeting only 2.
  assert.deepEqual(open, [iso('08:00'), iso('12:00'), iso('13:00'), iso('15:00'), iso('16:00')]);
});

test('with no events loaded (the pro moving a visit), those times stay open', () => {
  const busy = busyForDay({ ...ROWS, events: [] }, WINDOW, zonedDayRange(DAY, TZ), DAY);
  const slots = slotsForDateKey({ dateKey: DAY, schedule: DEFAULT_SCHEDULE, timeZone: TZ, slotMinutes: 60 });
  assert.equal(pruneSlots(slots, busy).length, 9);
});
