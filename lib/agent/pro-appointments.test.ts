import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  appointmentCard,
  appointmentDay,
  calendarDay,
  calendarDays,
  freeWindows,
  matchAppointments,
  openRanges,
  type Appointment,
  type CalendarRows,
} from './pro-appointments';
import { proOpenAiTools, PRO_TOOL_NAMES } from './pro-tools';
import { proActionOpenAiTools } from './pro-actions';
import { DEFAULT_SCHEDULE, zonedLocalToUtc } from '@/lib/booking/businessHours';

const TZ = 'America/Los_Angeles';
/** A Sunday. */
const TODAY = '2026-12-06';
const at = (day: string, time: string) => zonedLocalToUtc(day, time, TZ).getTime();
const iso = (day: string, time: string) => zonedLocalToUtc(day, time, TZ).toISOString();
/** Some ICU versions put a narrow no-break space before AM/PM. */
const plain = (value: unknown) => JSON.parse(JSON.stringify(value).replace(/\\u202f| /g, ' '));

const MARIA_VISIT: Appointment = {
  source: 'booking',
  id: 'b1',
  businessId: 'biz',
  timeZone: TZ,
  name: 'Maria Lopez',
  what: 'Paver estimate',
  startAt: iso('2026-12-08', '09:00'),
  endAt: iso('2026-12-08', '10:30'),
};
const JOHN_MEETING: Appointment = {
  source: 'task',
  id: 't1',
  businessId: null,
  timeZone: TZ,
  name: 'John Smith',
  what: 'Meeting',
  startAt: iso('2026-12-08', '14:00'),
  endAt: iso('2026-12-08', '15:00'),
};
const MARIA_FOLLOW_UP: Appointment = {
  ...JOHN_MEETING,
  id: 't2',
  name: 'Maria Lopez',
  what: 'Follow-up',
  startAt: iso('2026-12-11', '10:00'),
  endAt: iso('2026-12-11', '11:00'),
};

test('free times: the hours minus what is busy, short gaps dropped', () => {
  const h = (hours: number) => hours * 3_600_000;
  const open = [{ start: h(8), end: h(17) }];
  const busy = [
    { start: h(9), end: h(10.5) },
    { start: h(12), end: h(13) },
    { start: h(12.25), end: h(12.5) },
  ];
  assert.deepEqual(freeWindows(open, busy), [
    { start: h(8), end: h(9) },
    { start: h(10.5), end: h(12) },
    { start: h(13), end: h(17) },
  ]);
  // From now on, today.
  assert.deepEqual(freeWindows(open, busy, h(11))[0], { start: h(11), end: h(12) });
  // A 10-minute gap is not a free time.
  assert.deepEqual(freeWindows([{ start: h(9), end: h(11) }], [{ start: h(9), end: h(10) }, { start: h(10) + 600_000, end: h(11) }]), []);
});

test('open hours: the day\x27s hours, closed days, and special available windows', () => {
  assert.deepEqual(openRanges(DEFAULT_SCHEDULE, TZ, '2026-12-07', []), [{ start: at('2026-12-07', '08:00'), end: at('2026-12-07', '17:00') }]);
  assert.deepEqual(openRanges(DEFAULT_SCHEDULE, TZ, '2026-12-06', []), []);
  const window = { start: at('2026-12-07', '13:00'), end: at('2026-12-07', '19:00') };
  assert.deepEqual(openRanges(DEFAULT_SCHEDULE, TZ, '2026-12-07', [window]), [{ start: at('2026-12-07', '13:00'), end: at('2026-12-07', '17:00') }]);
});

const ROWS: CalendarRows = {
  appointments: [MARIA_VISIT, JOHN_MEETING],
  timeOff: [{ start_at: iso('2026-12-09', '00:00'), end_at: iso('2026-12-10', '00:00'), note: 'Vacation, call 702 555 1234' }],
  available: [],
  repeating: [
    { id: 'r1', weekdays: [1], start_time: '16:00', end_time: '17:00', every_weeks: 1, starts_on: '2026-11-01', ends_on: null, note: 'Kids' },
  ],
};

test('"When am I free Tuesday?": busy in time order with who, and the free times between', () => {
  const day = plain(calendarDay('2026-12-08', ROWS, DEFAULT_SCHEDULE, TZ, new Date(at(TODAY, '12:00')), TODAY));
  assert.equal(day.day, 'Tuesday, Dec 8');
  assert.equal(day.hours, '8:00 AM – 5:00 PM');
  assert.deepEqual(day.busy, [
    { when: '9:00 AM – 10:30 AM', what: 'Paver estimate · Maria Lopez (booked online)' },
    { when: '2:00 PM – 3:00 PM', what: 'Meeting · John Smith' },
    { when: '4:00 PM – 5:00 PM', what: 'Busy (every week) · Kids' },
  ]);
  assert.deepEqual(day.free, ['8:00 AM – 9:00 AM', '10:30 AM – 2:00 PM', '3:00 PM – 4:00 PM']);
});

test('a day off is "all day", with no free time; a note goes to the AI without a phone in it', () => {
  const day = plain(calendarDay('2026-12-09', ROWS, DEFAULT_SCHEDULE, TZ, new Date(at(TODAY, '12:00')), TODAY));
  assert.deepEqual(day.busy, [{ when: 'all day', what: 'Time off · Vacation, call [private]' }]);
  assert.deepEqual(day.free, []);
});

test('today counts from now; past days and unset hours list only what is busy', () => {
  const now = new Date(at('2026-12-08', '11:07'));
  const today = plain(calendarDay('2026-12-08', ROWS, DEFAULT_SCHEDULE, TZ, now, '2026-12-08'));
  assert.deepEqual(today.free, ['11:15 AM – 2:00 PM', '3:00 PM – 4:00 PM']);
  const past = calendarDay('2026-12-08', ROWS, DEFAULT_SCHEDULE, TZ, new Date(at('2026-12-10', '09:00')), '2026-12-10');
  assert.equal(past.free, undefined);
  const noHours = calendarDay('2026-12-08', ROWS, null, TZ, new Date(at(TODAY, '12:00')), TODAY);
  assert.equal(noHours.hours, 'not set');
  assert.equal(noHours.free, undefined);
  assert.equal(noHours.busy.length, 3);
});

test('which days get_calendar reads', () => {
  const days = (args: Record<string, unknown>, today = TODAY) => {
    const result = calendarDays(args, today);
    if (!result.ok) throw new Error(result.error);
    return [result.days[0], result.days[result.days.length - 1], result.days.length];
  };
  assert.deepEqual(days({}), ['2026-12-06', '2026-12-12', 7]);
  assert.deepEqual(days({ week: 'next' }), ['2026-12-07', '2026-12-13', 7]);
  // On a Sunday "this week" is today and the week after it; on a Wednesday, to Sunday.
  assert.deepEqual(days({ week: 'this' }), ['2026-12-06', '2026-12-13', 8]);
  assert.deepEqual(days({ week: 'this' }, '2026-12-09'), ['2026-12-09', '2026-12-13', 5]);
  assert.deepEqual(days({ from_day: 'monday', to_day: 'friday' }), ['2026-12-07', '2026-12-11', 5]);
  assert.deepEqual(days({ from_day: 'yesterday' }), ['2026-12-05', '2026-12-05', 1]);
  const tooMany = calendarDays({ from_day: '2026-12-07', to_day: '2026-12-31' }, TODAY);
  assert.ok(!tooMany.ok && /14 days/.test(tooMany.error));
});

test('finding the appointment: by name as heard, by day, by time, or by what it is', () => {
  const list = [MARIA_VISIT, JOHN_MEETING, MARIA_FOLLOW_UP];
  const ids = (who: string, day: string | null = null, time: string | null = null) => matchAppointments(list, { who, day, time }, TZ).map((item) => item.id);
  assert.deepEqual(ids('Maria'), ['b1', 't2']);
  assert.deepEqual(ids('Marya Lopes'), ['b1', 't2']);
  assert.deepEqual(ids('Maria', '2026-12-08'), ['b1']);
  assert.deepEqual(ids('', null, '14:00'), ['t1']);
  assert.deepEqual(ids('the paver estimate'), ['b1']);
  assert.deepEqual(ids('meeting with John'), ['t1']);
  assert.deepEqual(ids('Peter'), []);
});

test('the day of the appointment: a day name means the last one for done or no-show', () => {
  assert.deepEqual(appointmentDay('monday', TODAY, true), { day: '2026-11-30' });
  assert.deepEqual(appointmentDay('last Friday', TODAY, true), { day: '2026-12-04' });
  assert.deepEqual(appointmentDay('tuesday', TODAY, false), { day: '2026-12-08' });
  assert.ok('error' in appointmentDay('tomorrow', TODAY, true));
  assert.ok('error' in appointmentDay('yesterday', TODAY, false));
});

test('moving a visit a customer booked: PATCH the booking, and the customer is emailed', () => {
  const card = plain(appointmentCard(MARIA_VISIT, 'move', { startAt: iso('2026-12-10', '10:00'), endAt: iso('2026-12-10', '11:30') }));
  assert.equal(card.kind, 'change_appointment');
  assert.equal(card.method, 'PATCH');
  assert.equal(card.url, '/api/crm/bookings/b1');
  assert.deepEqual(card.body, { slotStartAt: iso('2026-12-10', '10:00'), slotEndAt: iso('2026-12-10', '11:30') });
  assert.deepEqual(card.lines, [
    'Maria Lopez · Paver estimate',
    'From: Tue, Dec 8, 9:00 AM',
    'To: Thu, Dec 10, 10:00 AM',
    'Maria gets an email with the new time.',
  ]);
});

test('cancelling: a booking is cancelled (emailed), their own event is deleted (not emailed)', () => {
  const booking = appointmentCard(MARIA_VISIT, 'cancel');
  assert.deepEqual([booking.method, booking.url, booking.body], ['PATCH', '/api/crm/bookings/b1', { status: 'cancelled' }]);
  assert.match(booking.lines[2], /email that it is cancelled/);
  const event = appointmentCard(JOHN_MEETING, 'cancel');
  assert.deepEqual([event.method, event.url], ['DELETE', '/api/crm/tasks/t1']);
  assert.match(event.lines[2], /not emailed/);
});

test('moving their own event over something else says so; no-show marks the booking', () => {
  const card = plain(appointmentCard(JOHN_MEETING, 'move', { startAt: iso('2026-12-08', '09:00'), endAt: iso('2026-12-08', '10:00'), overlaps: [MARIA_VISIT] }));
  assert.deepEqual(card.body, { startAt: iso('2026-12-08', '09:00'), endAt: iso('2026-12-08', '10:00') });
  assert.equal(card.lines[3], 'Heads up: overlaps Maria Lopez · Paver estimate · Tue, Dec 8, 9:00 AM');
  // A booking moved over their own meeting: the email line, then the overlap.
  const booked = plain(appointmentCard(MARIA_VISIT, 'move', { startAt: iso('2026-12-08', '14:00'), endAt: iso('2026-12-08', '15:30'), overlaps: [JOHN_MEETING] }));
  assert.deepEqual(booked.lines.slice(3), ['Maria gets an email with the new time.', 'Heads up: overlaps John Smith · Meeting · Tue, Dec 8, 2:00 PM']);
  assert.deepEqual(appointmentCard(MARIA_VISIT, 'no_show').body, { status: 'no_show' });
  assert.deepEqual(appointmentCard(MARIA_VISIT, 'done').body, { status: 'completed' });
});

test('ProBot sees get_calendar and change_appointment', () => {
  assert.ok(PRO_TOOL_NAMES.includes('get_calendar'));
  assert.ok(proOpenAiTools().some((tool) => tool.function.name === 'get_calendar'));
  assert.ok(proActionOpenAiTools().some((tool) => tool.function.name === 'change_appointment'));
});
