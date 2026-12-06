import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  durationText,
  finishRunningCard,
  logVisitCard,
  maintenanceDays,
  maintenanceRange,
  matchHouses,
  pastVisitTimes,
  type House,
  type VisitLite,
} from './pro-maintenance';
import { proActionOpenAiTools } from './pro-actions';
import { proOpenAiTools } from './pro-tools';
import { parseAgentPayload } from '@/lib/chat/proagent-policy';

const TODAY = '2026-12-06'; // a Sunday
const TZ = 'America/New_York';

const house = (planId: string, customer: string, name: string, next: string | null, extra: Partial<House> = {}): House => ({
  planId,
  customerId: `c-${planId}`,
  customer,
  name,
  frequency: 'weekly',
  next,
  end: null,
  active: true,
  work: null,
  ...extra,
});
const HOUSES: House[] = [
  house('lee', 'Mary Lee', 'Weekly lawn care', '2026-11-12', { work: 'Mow, edge and blow. Gate at 12 Oak St' }), // Thursdays
  house('smith', 'John Smith', 'Front yard', '2026-12-01'), // Tuesdays
  house('jones', 'Ann Jones', 'Garden beds', '2026-12-05'), // Saturdays
  house('old', 'Bob Old', 'Old plan', '2026-12-02', { active: false }),
];
const visit = (id: string, planId: string | null, customerId: string, day: string, status = 'completed'): VisitLite => ({
  id,
  planId,
  customerId,
  status,
  startedAt: `${day}T15:00:00Z`,
  day,
  notes: null,
  workerCount: 1,
});

test('which days: this week Monday to Sunday, next week, or from a day for up to 14 days', () => {
  const days = (args: Record<string, unknown>) => {
    const range = maintenanceRange(args, TODAY);
    if ('error' in range) throw new Error(range.error);
    return [range.days[0], range.days.at(-1), range.days.length];
  };
  assert.deepEqual(days({ week: 'this' }), ['2026-11-30', '2026-12-06', 7]);
  assert.deepEqual(days({ week: 'next' }), ['2026-12-07', '2026-12-13', 7]);
  assert.deepEqual(days({ day: 'monday', days: 3 }), ['2026-12-07', '2026-12-09', 3]);
  assert.deepEqual(days({}), [TODAY, TODAY, 1]);
  assert.deepEqual(days({ day: 'today', days: 30 }), [TODAY, '2026-12-19', 14]);
  assert.ok('error' in maintenanceRange({ day: 'someday' }, TODAY));
});

test('this week, house by house: done, in progress, not done, and a visit that was not due', () => {
  const visits = [
    visit('v1', 'lee', 'c-lee', '2026-12-03'),
    visit('v2', 'jones', 'c-jones', '2026-12-05', 'in_progress'),
    visit('v3', null, 'c-smith', '2026-12-04'),
  ];
  const week = Array.from({ length: 7 }, (_, index) => `2026-${index < 1 ? '11-30' : `12-0${index}`}`);
  const result = maintenanceDays(week, HOUSES, visits, TODAY);
  const byDay = Object.fromEntries(result.days.map((day) => [day.day, day.visits]));
  assert.deepEqual(byDay['2026-12-01'], [{ customer: 'John Smith', plan: 'Front yard', status: 'not done' }]);
  assert.deepEqual(byDay['2026-12-03'], [{ customer: 'Mary Lee', plan: 'Weekly lawn care', status: 'done' }]);
  assert.deepEqual(byDay['2026-12-04'], [{ customer: 'John Smith', plan: 'Front yard', status: 'done', notDueThatDay: true }]);
  assert.deepEqual(byDay['2026-12-05'], [{ customer: 'Ann Jones', plan: 'Garden beds', status: 'in progress' }]);
  assert.equal(byDay['2026-12-02'], undefined, 'a stopped plan is not due');
  assert.deepEqual(result.counts, { done: 1, 'in progress': 1, 'not done': 1, 'to do': 0 });
  assert.ok(result.daysWithNothing.includes('Monday, November 30'));
});

test('a house still to do shows its work, with no street address', () => {
  const result = maintenanceDays(['2026-12-10'], HOUSES, [], TODAY);
  const lee = result.days[0].visits[0] as { status: string; work?: string };
  assert.equal(lee.status, 'to do');
  assert.ok(lee.work?.startsWith('Mow, edge and blow'));
  assert.ok(!lee.work?.includes('Oak'));
});

test('which house: the customer or the plan, "Lee\'s" too; a stopped plan only when nothing active matches', () => {
  assert.deepEqual(matchHouses(HOUSES, "the Lee's").map((row) => row.planId), ['lee']);
  assert.deepEqual(matchHouses(HOUSES, 'smith front yard').map((row) => row.planId), ['smith']);
  assert.deepEqual(matchHouses(HOUSES, 'garden').map((row) => row.planId), ['jones']);
  assert.deepEqual(matchHouses(HOUSES, 'bob').map((row) => row.planId), ['old']);
  assert.deepEqual(matchHouses(HOUSES, 'visit'), []);
});

test('how long it took', () => {
  assert.equal(durationText(90 * 60), '1 h 30 min');
  assert.equal(durationText(45 * 60), '45 min');
  assert.equal(durationText(7200), '2 h');
  assert.equal(durationText(10), '1 min');
});

const NOW = Date.parse('2026-12-06T20:00:00Z'); // 3 PM in New York

test('a visit already done: ends now today, starts at 9 another day, or at the time they said', () => {
  const times = (args: Record<string, unknown>) => {
    const result = pastVisitTimes(args, TODAY, NOW, TZ);
    if ('error' in result) throw new Error(result.error);
    return result;
  };
  assert.deepEqual(times({ hours: 2 }), { day: TODAY, startedAt: '2026-12-06T18:00:00.000Z', endedAt: '2026-12-06T20:00:00.000Z', people: 1, note: '' });
  const yesterday = times({ hours: 1.5, day: 'yesterday', people: 3, note: 'Cleaned the gutters' });
  assert.deepEqual([yesterday.day, yesterday.startedAt, yesterday.endedAt, yesterday.people], ['2026-12-05', '2026-12-05T14:00:00.000Z', '2026-12-05T15:30:00.000Z', 3]);
  assert.equal(times({ hours: 2, day: 'thursday', start_time: '7:30' }).startedAt, '2026-12-03T12:30:00.000Z');
  const ask = (args: Record<string, unknown>) => {
    const result = pastVisitTimes(args, TODAY, NOW, TZ);
    assert.ok('error' in result);
    return result.error;
  };
  assert.match(ask({}), /Ask how long/);
  assert.match(ask({ hours: 20 }), /more than 16 hours/);
  assert.match(ask({ hours: 2, start_time: '14:00' }), /later than now/);
  assert.match(ask({ hours: 2, day: '2026-12-20' }), /has not come yet/);
});

test('the card for a visit already done', () => {
  const visitDone = pastVisitTimes({ hours: 2, day: 'yesterday', people: 3 }, TODAY, NOW, TZ);
  assert.ok(!('error' in visitDone));
  if ('error' in visitDone) return;
  const card = logVisitCard(HOUSES[0], visitDone, TODAY, TZ);
  assert.equal(card.title, 'Mark the visit at Mary Lee done?');
  assert.deepEqual(card.lines, ['Weekly lawn care', 'Yesterday, 9:00 AM – 11:00 AM · 2 h', '3 people · 6 h of work']);
  assert.equal(card.url, '/api/crm/maintenance/visits/log');
  assert.equal(card.method, undefined);
  assert.deepEqual(card.body, {
    customerId: 'c-lee',
    maintenancePlanId: 'lee',
    startedAt: '2026-12-05T14:00:00.000Z',
    endedAt: '2026-12-05T16:00:00.000Z',
    visitDate: '2026-12-05',
    workerCount: 3,
    notes: null,
  });
  assert.equal(card.openUrl, '/crm/maintenance/visits/{id}');
});

test('a visit running on the clock is finished like the Finish button, its notes kept', () => {
  const running = { ...visit('v9', 'lee', 'c-lee', TODAY, 'on_break'), startedAt: '2026-12-06T17:45:00Z', notes: 'Back gate stuck', workerCount: 2 };
  const card = finishRunningCard(HOUSES[0], running, { people: 3, note: 'Fixed the gate' }, NOW, TZ);
  assert.equal(card.method, 'PATCH');
  assert.equal(card.url, '/api/crm/maintenance/visits/v9');
  assert.deepEqual(card.body, { finish: true, workerCount: 3, notes: 'Back gate stuck\nFixed the gate' });
  assert.deepEqual(card.lines, ['Weekly lawn care', 'Started 12:45 PM (2 h 15 min ago) · on a break now', '3 people', 'Note: Fixed the gate']);
  const same = finishRunningCard(HOUSES[0], { ...running, status: 'in_progress' }, { people: 2 }, NOW, TZ);
  assert.deepEqual(same.body, { finish: true });
});

test('a stored visit card keeps PATCH only on a visit', () => {
  const kept = (url: string, method: string) => parseAgentPayload({ proAction: { kind: 'finish_visit', title: '', lines: [], url, method, body: {} } })?.proAction?.method;
  assert.equal(kept('/api/crm/maintenance/visits/v-1', 'PATCH'), 'PATCH');
  assert.equal(kept('/api/crm/maintenance/visits/log', 'POST'), undefined);
  assert.equal(kept('/api/crm/invoices/i-1', 'PATCH'), undefined);
  assert.equal(kept('/api/crm/maintenance/visits/v-1', 'DELETE'), undefined);
});

test('ProBot sees finish_visit and a week of maintenance', () => {
  assert.ok(proActionOpenAiTools().some((tool) => tool.function.name === 'finish_visit'));
  const maintenance = proOpenAiTools().find((tool) => tool.function.name === 'get_maintenance_on');
  const params = maintenance?.function.parameters as { properties: Record<string, unknown>; required?: string[] };
  assert.ok(params.properties.week && params.properties.days);
  assert.equal(params.required, undefined);
});
