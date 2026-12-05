import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_BOOKING_RULES,
  beyondHorizon,
  earliestStart,
  readBookingRules,
  readServiceBookingMinutes,
  visitMinutesFor,
} from './bookingRules';

describe('booking rules', () => {
  it('reads saved rules and falls back to the defaults', () => {
    assert.deepEqual(readBookingRules(null), DEFAULT_BOOKING_RULES);
    assert.deepEqual(
      readBookingRules({ booking_min_notice_minutes: 1440, booking_max_days_ahead: 14, booking_max_open_per_customer: 1 }),
      { minNoticeMinutes: 1440, maxDaysAhead: 14, maxOpenPerCustomer: 1 }
    );
    assert.deepEqual(
      readBookingRules({ booking_min_notice_minutes: 7, booking_max_days_ahead: 'x', booking_max_open_per_customer: 99 }),
      DEFAULT_BOOKING_RULES
    );
  });

  it('reads a service visit length', () => {
    assert.equal(readServiceBookingMinutes(60), 60);
    assert.equal(readServiceBookingMinutes(null), null);
    assert.equal(readServiceBookingMinutes(37), null);
  });

  it('adds up the services of a visit in whole slots', () => {
    assert.equal(visitMinutesFor(30, []), 30); // general estimate alone
    assert.equal(visitMinutesFor(30, [null]), 30); // service with no length: one slot
    assert.equal(visitMinutesFor(30, [60]), 60);
    assert.equal(visitMinutesFor(30, [45]), 60); // rounded up to whole slots
    assert.equal(visitMinutesFor(30, [60, null, 90]), 180);
    assert.equal(visitMinutesFor(90, [30]), 90); // never shorter than one slot
    assert.equal(visitMinutesFor(60, [240, 240, 240]), 480); // at most a working day
  });

  it('keeps the minimum notice', () => {
    const now = new Date('2026-12-05T15:00:00Z');
    assert.equal(earliestStart(now, { ...DEFAULT_BOOKING_RULES, minNoticeMinutes: 120 }).toISOString(), '2026-12-05T17:00:00.000Z');
    assert.equal(earliestStart(now, { ...DEFAULT_BOOKING_RULES, minNoticeMinutes: 0 }).toISOString(), now.toISOString());
  });

  it('stops at how far ahead the pro books', () => {
    const rules = { ...DEFAULT_BOOKING_RULES, maxDaysAhead: 7 };
    assert.equal(beyondHorizon('2026-12-12', '2026-12-05', rules), false);
    assert.equal(beyondHorizon('2026-12-13', '2026-12-05', rules), true);
    assert.equal(beyondHorizon('2027-01-01', '2026-12-31', { ...rules, maxDaysAhead: 1 }), false);
  });
});
