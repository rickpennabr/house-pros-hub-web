import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockTimeAction, planTimeOff, rangesFor, unblockTimeAction } from './pro-actions-calendar';
import { rangesOverlap, type ClashingBooking } from '@/lib/booking/timeOffClash';
import type { RecurringBlock } from '@/lib/booking/recurringBlocks';
import { parseAgentPayload } from '@/lib/chat/proagent-policy';

// A Wednesday.
const TODAY = '2026-12-09';
const LA = 'America/Los_Angeles';

function plan(args: Record<string, unknown>) {
  const result = planTimeOff(args, TODAY);
  if (!result.ok) throw new Error(result.error);
  return result;
}

test('"close next week Monday to Wednesday 7am to 1pm, next week only" is three days, those hours, once', () => {
  const result = plan({ from_day: 'monday', to_day: 'wednesday', week: 'next', start_time: '07:00', end_time: '13:00' });
  assert.deepEqual(result.days, ['2026-12-14', '2026-12-15', '2026-12-16']);
  assert.deepEqual(result.hours, { start: '07:00', end: '13:00' });
  assert.equal(result.everyWeek, false);
});

test('no hours and no "all day": ProBot asks which, instead of guessing', () => {
  const result = planTimeOff({ from_day: 'monday', to_day: 'wednesday', week: 'next' }, TODAY);
  assert.equal(result.ok, false);
  assert.match(!result.ok ? result.error : '', /whole day/);
});

test('only one time said: ask for the other one', () => {
  const missingEnd = planTimeOff({ from_day: 'friday', start_time: '7:00' }, TODAY);
  assert.match(!missingEnd.ok ? missingEnd.error : '', /until what time/);
  const missingStart = planTimeOff({ from_day: 'friday', end_time: '13:00' }, TODAY);
  assert.match(!missingStart.ok ? missingStart.error : '', /from what time/);
});

test('a day already gone, days backwards and backwards hours are asked again', () => {
  const gone = planTimeOff({ from_day: 'monday', week: 'this', all_day: true }, TODAY);
  assert.match(!gone.ok ? gone.error : '', /already passed/);
  const backwards = planTimeOff({ from_day: 'friday', to_day: 'monday', week: 'next', all_day: true }, TODAY);
  assert.match(!backwards.ok ? backwards.error : '', /before the first/);
  const hours = planTimeOff({ from_day: 'friday', start_time: '13:00', end_time: '07:00' }, TODAY);
  assert.match(!hours.ok ? hours.error : '', /before the start/);
});

test('"take Friday off" is the coming Friday, all day', () => {
  const result = plan({ from_day: 'friday', all_day: true });
  assert.deepEqual(result.days, ['2026-12-11']);
  assert.equal(result.hours, null);
});

test('on a Sunday, "next week" asks which week, with both dates', () => {
  const sunday = '2026-12-06';
  const result = planTimeOff({ from_day: 'monday', to_day: 'wednesday', week: 'next', start_time: '07:00', end_time: '13:00' }, sunday);
  assert.equal(result.ok, false);
  const error = !result.ok ? result.error : '';
  assert.match(error, /tomorrow \(Mon, Dec 7\)/);
  assert.match(error, /week after \(Mon, Dec 14\)/);
  // The answer comes back as an exact date; the last day name counts from it.
  const answered = planTimeOff({ from_day: '2026-12-14', to_day: 'wednesday', start_time: '07:00', end_time: '13:00' }, sunday);
  assert.deepEqual(answered.ok ? answered.days : [], ['2026-12-14', '2026-12-15', '2026-12-16']);
  // No week said: a plain day name is the coming one, no question.
  assert.deepEqual(planTimeOff({ from_day: 'friday', all_day: true }, sunday).ok, true);
});

test('more than a month at once is refused', () => {
  const result = planTimeOff({ from_day: '2026-12-10', to_day: '2027-01-20', all_day: true }, TODAY);
  assert.match(!result.ok ? result.error : '', /month or less/);
});

test('hours are the pro\x27s own clock; a whole day runs midnight to midnight', () => {
  assert.deepEqual(rangesFor(['2026-12-14'], { start: '07:00', end: '13:00' }, LA), [
    { start: '2026-12-14T15:00:00.000Z', end: '2026-12-14T21:00:00.000Z' },
  ]);
  assert.deepEqual(rangesFor(['2026-12-14'], null, LA), [{ start: '2026-12-14T08:00:00.000Z', end: '2026-12-15T08:00:00.000Z' }]);
});

test('the card shows the dates and hours and sends one range per day', () => {
  const action = blockTimeAction(plan({ from_day: 'monday', to_day: 'wednesday', week: 'next', start_time: '07:00', end_time: '13:00' }), [], LA);
  assert.equal(action.kind, 'block_time');
  assert.equal(action.url, '/api/crm/availability');
  assert.equal(action.lines[0], 'Mon, Dec 14 – Wed, Dec 16 (3 days)');
  assert.equal(action.lines[1], '7:00 AM – 1:00 PM each day');
  assert.equal((action.body.ranges as unknown[]).length, 3);
  assert.equal(action.body.type, 'unavailable');
  assert.ok(!action.lines.some((line) => line.startsWith('Already booked')));
});

test('customers booked inside are named on the card and in what ProBot says', () => {
  const booked: ClashingBooking = {
    id: 'b1',
    name: 'Maria Lopez',
    serviceName: 'Pavers',
    startAt: '2026-12-15T17:00:00.000Z',
    endAt: '2026-12-15T18:30:00.000Z',
    timezone: LA,
  };
  const action = blockTimeAction(plan({ from_day: 'monday', to_day: 'wednesday', week: 'next', start_time: '07:00', end_time: '13:00' }), [booked], LA);
  assert.ok(action.lines.includes('Maria Lopez · Tue, Dec 15, 9:00 AM'));
  assert.match(action.say ?? '', /Maria Lopez is already booked/);
  assert.equal(action.body.allowOverlap, true);
});

test('"every Tuesday 2 to 4" becomes a repeating busy time', () => {
  const action = blockTimeAction(plan({ from_day: 'tuesday', start_time: '14:00', end_time: '16:00', every_week: true }), [], LA);
  assert.equal(action.url, '/api/crm/recurring-blocks');
  assert.deepEqual(action.body.weekdays, [1]);
  assert.equal(action.body.startTime, '14:00');
  assert.equal(action.body.startsOn, '2026-12-15');
  assert.match(action.lines[0], /^Every Tuesday/);
});

test('time ranges that only touch do not overlap', () => {
  const a = { start: '2026-12-14T15:00:00Z', end: '2026-12-14T21:00:00Z' };
  assert.equal(rangesOverlap(a, { start: '2026-12-14T21:00:00Z', end: '2026-12-14T22:00:00Z' }), false);
  assert.equal(rangesOverlap(a, { start: '2026-12-14T20:30:00Z', end: '2026-12-14T22:00:00Z' }), true);
});

const MARIA: ClashingBooking = {
  id: 'b1',
  name: 'Maria Lopez',
  serviceName: 'Pavers',
  startAt: '2026-12-15T17:00:00.000Z',
  endAt: '2026-12-15T18:30:00.000Z',
  timezone: LA,
};

test('a card never runs past 5 lines (stored cards keep only 5): a note and 4 bookings still fit', () => {
  const many = ['Maria Lopez', 'Ann Lee', 'Bo Diaz', 'Cy Park'].map((name, index) => ({ ...MARIA, id: `b${index}`, name }));
  const action = blockTimeAction(
    plan({ from_day: 'monday', to_day: 'wednesday', week: 'next', start_time: '07:00', end_time: '13:00', note: 'Vacation' }),
    many,
    LA
  );
  assert.equal(action.lines.length, 5);
  assert.equal(action.lines[1], '7:00 AM – 1:00 PM each day · Vacation');
  assert.equal(action.lines[3], 'Maria Lopez · Tue, Dec 15, 9:00 AM');
  assert.equal(action.lines[4], '+ 3 more booked');
});

test('block_time cards carry an Undo that removes what was just made', () => {
  const once = blockTimeAction(plan({ from_day: 'friday', all_day: true }), [], LA);
  assert.deepEqual(once.undo, { url: '/api/crm/availability/remove', key: 'ids' });
  const weekly = blockTimeAction(plan({ from_day: 'tuesday', start_time: '14:00', end_time: '16:00', every_week: true }), [], LA);
  assert.deepEqual(weekly.undo, { url: '/api/crm/availability/remove', key: 'recurringIds' });
});

const TUESDAYS: RecurringBlock = {
  id: '00000000-0000-4000-8000-000000000001',
  weekdays: [1],
  start_time: '14:00',
  end_time: '16:00',
  every_weeks: 1,
  starts_on: '2026-11-01',
  ends_on: null,
  note: null,
};
const SAT_ALL_DAY = { id: 'a1', start_at: '2026-12-12T08:00:00.000Z', end_at: '2026-12-13T08:00:00.000Z', note: null };
const MON_MORNING = { id: 'a2', start_at: '2026-12-14T15:00:00.000Z', end_at: '2026-12-14T21:00:00.000Z', note: 'Dentist' };

test('unblock: nothing blocked on those days is said, not carded', () => {
  const result = unblockTimeAction({ oneOff: [], repeating: [] }, false, LA);
  assert.match('error' in result ? result.error : '', /already open/);
});

test('unblock: time off is listed with its day and hours, and removed by id', () => {
  const result = unblockTimeAction({ oneOff: [SAT_ALL_DAY, MON_MORNING], repeating: [] }, false, LA);
  assert.ok('action' in result);
  if (!('action' in result)) return;
  assert.equal(result.action.kind, 'unblock_time');
  assert.equal(result.action.url, '/api/crm/availability/remove');
  assert.deepEqual(result.action.lines, ['Sat, Dec 12 · All day', 'Mon, Dec 14 · 7:00 AM – 1:00 PM · Dentist', 'Customers can book these times again.']);
  assert.deepEqual(result.action.body, { ids: ['a1', 'a2'], recurringIds: [] });
});

test('unblock: a repeating busy time is never removed unless they say so', () => {
  const asks = unblockTimeAction({ oneOff: [], repeating: [TUESDAYS] }, false, LA);
  assert.match('error' in asks ? asks.error : '', /Every Tuesday · 2:00 PM – 4:00 PM.*remove_repeating/);
  // With other time off on those days, that is removed and the repeating one stays, said on the card.
  const keeps = unblockTimeAction({ oneOff: [MON_MORNING], repeating: [TUESDAYS] }, false, LA);
  assert.ok('action' in keeps && keeps.action.lines.includes('Stays (repeats every week): Every Tuesday · 2:00 PM – 4:00 PM'));
  const removes = unblockTimeAction({ oneOff: [], repeating: [TUESDAYS] }, true, LA);
  assert.ok('action' in removes);
  if ('action' in removes) assert.deepEqual(removes.action.body.recurringIds, [TUESDAYS.id]);
});

test('unblock: many blocks still make a 5-line card', () => {
  const rows = Array.from({ length: 6 }, (_, index) => ({ ...SAT_ALL_DAY, id: `a${index}` }));
  const result = unblockTimeAction({ oneOff: rows, repeating: [TUESDAYS] }, true, LA);
  assert.ok('action' in result);
  if ('action' in result) {
    assert.ok(result.action.lines.length <= 5);
    assert.equal(result.action.lines[2], '+ 5 more');
    assert.equal(result.action.title, 'Remove 7 time-off blocks?');
  }
});

test('a stored card keeps a safe Undo and drops any other', () => {
  const base = { kind: 'block_time', title: 'Block this time?', lines: ['a'], url: '/api/crm/availability', body: {} };
  const kept = parseAgentPayload({ proAction: { ...base, undo: { url: '/api/crm/availability/remove', key: 'ids' } } });
  assert.deepEqual(kept?.proAction?.undo, { url: '/api/crm/availability/remove', key: 'ids' });
  const outside = parseAgentPayload({ proAction: { ...base, undo: { url: 'https://evil.example/x', key: 'ids' } } });
  assert.equal(outside?.proAction?.undo, undefined);
  const badKey = parseAgentPayload({ proAction: { ...base, undo: { url: '/api/crm/availability/remove', key: 'all' } } });
  assert.equal(badKey?.proAction?.undo, undefined);
});
