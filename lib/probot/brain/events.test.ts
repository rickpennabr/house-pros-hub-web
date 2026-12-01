import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatBusinessEvents, type BusinessEvent } from './events';

const today = '2026-12-01';

test('nothing happened: no note', () => {
  assert.equal(formatBusinessEvents([], today), '');
});

test('newest first, with the day and what is next on an open card', () => {
  const events: BusinessEvent[] = [
    { type: 'viewed', at: '2026-11-28T15:00:00Z', customer: 'Ana Lima', label: 'estimate #12' },
    { type: 'card', kind: 'deposit_paid', status: 'open', at: '2026-11-30T18:00:00Z', customer: 'Bruce Wayne', label: '#1042' },
    { type: 'payment', at: '2026-12-01T09:00:00Z', customer: 'Bruce Wayne', label: '#1042', amountCents: 250000 },
  ];
  const note = formatBusinessEvents(events, today);
  const lines = note.split('\n').filter((line) => line.startsWith('- '));
  assert.match(lines[0], /^- today: Bruce Wayne paid \$2,500(\.00)? on invoice #1042\.$/);
  assert.match(lines[1], /^- yesterday: Bruce Wayne paid the deposit on invoice #1042\. Card still open, next: set the start date/);
  assert.match(lines[2], /^- 3 days ago: Ana Lima opened estimate #12\.$/);
});

test('a handled card says so and gives no next step', () => {
  const note = formatBusinessEvents([{ type: 'card', kind: 'estimate_accepted', status: 'done', at: '2026-11-29T10:00:00Z', customer: 'Ana', label: '#12' }], today);
  assert.match(note, /Ana approved estimate #12\. Handled\./);
  assert.doesNotMatch(note, /next:/);
});

test('a bounced email tells the pro what to do', () => {
  const note = formatBusinessEvents([{ type: 'email_problem', at: '2026-12-01T08:00:00Z', customer: 'Ana Lima', label: 'estimate #12', spam: false }], today);
  assert.match(note, /- today: the email for estimate #12 to Ana Lima bounced \(not delivered\)\. Next: check their email address/);
});

test('at most 8 lines', () => {
  const many: BusinessEvent[] = Array.from({ length: 12 }, (_, index) => ({ type: 'viewed', at: `2026-11-${String(20 + (index % 9)).padStart(2, '0')}T10:00:00Z`, customer: `C${index}`, label: 'invoice #1' }));
  assert.equal(formatBusinessEvents(many, today).split('\n').filter((line) => line.startsWith('- ')).length, 8);
});
