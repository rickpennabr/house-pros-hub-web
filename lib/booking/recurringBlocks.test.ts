import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SCHEDULE, cloneSchedule } from './businessHours';
import { blockOnDate, dayOutsideHours, hoursForDays, isOneWeekBlock, oneWeekEndsOn, type RecurringBlock } from './recurringBlocks';

const LA = 'America/Los_Angeles';

// Monday 7–15, Tuesday 9–17, the rest of the weekdays 8–17, closed weekends.
const schedule = cloneSchedule(DEFAULT_SCHEDULE);
schedule.monday = { open: true, start: '07:00', end: '15:00' };
schedule.tuesday = { open: true, start: '09:00', end: '17:00' };

test('one week only ends 6 days after it starts', () => {
  assert.equal(oneWeekEndsOn('2026-12-14'), '2026-12-20');
  assert.equal(oneWeekEndsOn('2026-12-28'), '2027-01-03');
});

test('a block that stops within a week is "one week only"; longer or open-ended ones repeat', () => {
  assert.equal(isOneWeekBlock({ starts_on: '2026-12-14', ends_on: '2026-12-20' }), true);
  assert.equal(isOneWeekBlock({ starts_on: '2026-12-14', ends_on: '2026-12-21' }), false);
  assert.equal(isOneWeekBlock({ starts_on: '2026-12-14', ends_on: null }), false);
});

test('a one-week block applies only on its days in those 7 days', () => {
  const block: RecurringBlock = {
    id: 'b',
    weekdays: [0, 2],
    start_time: '09:00',
    end_time: '12:00',
    every_weeks: 1,
    starts_on: '2026-12-14',
    ends_on: oneWeekEndsOn('2026-12-14'),
    note: null,
  };
  assert.equal(blockOnDate(block, '2026-12-14', LA), true); // Monday
  assert.equal(blockOnDate(block, '2026-12-15', LA), false); // Tuesday, not picked
  assert.equal(blockOnDate(block, '2026-12-16', LA), true); // Wednesday
  assert.equal(blockOnDate(block, '2026-12-21', LA), false); // next Monday: stopped
});

test('From/To follow the picked days\x27 hours: earliest open to latest close', () => {
  assert.deepEqual(hoursForDays(schedule, [0]), { start: '07:00', end: '15:00' });
  assert.deepEqual(hoursForDays(schedule, [0, 1]), { start: '07:00', end: '17:00' });
  // Nothing picked yet: all open days.
  assert.deepEqual(hoursForDays(schedule, []), { start: '07:00', end: '17:00' });
  // Only closed days, or no hours: nothing to fill in.
  assert.equal(hoursForDays(schedule, [5, 6]), null);
  assert.equal(hoursForDays(null, [0]), null);
});

test('a busy time must fit inside each picked day\x27s hours', () => {
  assert.equal(dayOutsideHours(schedule, [0], '07:00', '15:00'), null);
  // Monday closes at 15:00.
  assert.equal(dayOutsideHours(schedule, [1, 0], '09:00', '16:00'), 0);
  // Tuesday opens at 9.
  assert.equal(dayOutsideHours(schedule, [1], '08:00', '10:00'), 1);
  // Saturday is closed.
  assert.equal(dayOutsideHours(schedule, [5], '10:00', '11:00'), 5);
  assert.equal(dayOutsideHours(null, [5], '10:00', '11:00'), null);
});
