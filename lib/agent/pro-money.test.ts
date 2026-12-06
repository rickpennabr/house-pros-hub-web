import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expenseSummary, filterExpenses, matchJobs, monthSaid, pastDay, resolvePeriod, type ExpenseRow, type JobRow } from './pro-money';
import { pagesForTools, proOpenAiTools, PRO_TOOL_NAMES } from './pro-tools';
import { nextSteps } from '@/lib/chat/probot-suggestions';

const TODAY = '2026-12-06'; // a Sunday
const period = (args: Record<string, unknown>, today = TODAY) => {
  const result = resolvePeriod(args, today);
  if ('error' in result) throw new Error(result.error);
  return result;
};

test('named periods: this month so far by default, last month, the weeks Monday to Sunday', () => {
  assert.deepEqual(period({}), { from: '2026-12-01', to: '2026-12-06', label: 'December 2026 so far (Dec 1 – Dec 6, 2026)' });
  assert.deepEqual(period({ period: 'last_month' }), { from: '2026-11-01', to: '2026-11-30', label: 'November 2026' });
  assert.deepEqual(period({ period: 'this_week' }), { from: '2026-11-30', to: '2026-12-06', label: 'This week so far (Nov 30 – Dec 6, 2026)' });
  assert.deepEqual(period({ period: 'last_week' }), { from: '2026-11-23', to: '2026-11-29', label: 'Last week (Nov 23 – Nov 29, 2026)' });
  assert.deepEqual(period({ period: 'this_quarter' }), { from: '2026-10-01', to: '2026-12-06', label: 'Q4 2026 so far (Oct 1 – Dec 6, 2026)' });
  assert.deepEqual(period({ period: 'last_quarter' }), { from: '2026-07-01', to: '2026-09-30', label: 'Q3 2026' });
  assert.deepEqual(period({ period: 'this_year' }), { from: '2026-01-01', to: '2026-12-06', label: '2026 so far (Jan 1 – Dec 6, 2026)' });
  assert.deepEqual(period({ period: 'last_year' }), { from: '2025-01-01', to: '2025-12-31', label: '2025' });
});

test('in January, last month and last quarter are in last year', () => {
  assert.deepEqual(period({ period: 'last_month' }, '2027-01-10'), { from: '2026-12-01', to: '2026-12-31', label: 'December 2026' });
  assert.deepEqual(period({ period: 'last_quarter' }, '2027-01-10'), { from: '2026-10-01', to: '2026-12-31', label: 'Q4 2026' });
  assert.equal(period({ period: 'this_week' }, '2027-01-01').from, '2026-12-28');
});

test('a month they name is the latest one that started, in English, Spanish or Portuguese', () => {
  assert.deepEqual(monthSaid('november', TODAY), { year: 2026, month: 11 });
  assert.deepEqual(monthSaid('noviembre', TODAY), { year: 2026, month: 11 });
  assert.deepEqual(monthSaid('março', TODAY), { year: 2026, month: 3 });
  assert.deepEqual(monthSaid('march 2025', TODAY), { year: 2025, month: 3 });
  assert.deepEqual(monthSaid('2025-11', TODAY), { year: 2025, month: 11 });
  assert.deepEqual(monthSaid('11/2025', TODAY), { year: 2025, month: 11 });
  assert.deepEqual(monthSaid('last december', TODAY), { year: 2025, month: 12 });
  assert.deepEqual(monthSaid('january', '2027-01-10'), { year: 2027, month: 1 });
  assert.deepEqual(monthSaid('december', '2027-01-10'), { year: 2026, month: 12 });
  assert.equal(monthSaid('soon', TODAY), null);
  assert.deepEqual(period({ month: 'december' }), { from: '2026-12-01', to: '2026-12-06', label: 'December 2026 so far (Dec 1 – Dec 6, 2026)' });
  assert.deepEqual(period({ month: 'feb' }), { from: '2026-02-01', to: '2026-02-28', label: 'February 2026' });
  const future = resolvePeriod({ month: 'march 2027' }, TODAY);
  assert.ok('error' in future && /has not started yet/.test(future.error));
});

test('days they say are in the past: "since monday", "from the 15th", "march 3 to march 10"', () => {
  assert.equal(pastDay('monday', TODAY), '2026-11-30');
  assert.equal(pastDay('last friday', TODAY), '2026-12-04');
  assert.equal(pastDay('the 15th', TODAY), '2026-11-15');
  assert.equal(pastDay('the 3rd', TODAY), '2026-12-03');
  assert.equal(pastDay('the 6th', TODAY), TODAY);
  assert.equal(pastDay('yesterday', TODAY), '2026-12-05');
  assert.equal(pastDay('march 3', TODAY), '2026-03-03');
  assert.equal(pastDay('december 20', TODAY), '2025-12-20');
  assert.deepEqual(period({ from_day: 'monday' }), { from: '2026-11-30', to: TODAY, label: 'Nov 30 – Dec 6, 2026' });
  assert.deepEqual(period({ from_day: 'march 3', to_day: 'march 10' }), { from: '2026-03-03', to: '2026-03-10', label: 'Mar 3 – Mar 10, 2026' });
  const backwards = resolvePeriod({ from_day: 'yesterday', to_day: 'the 1st' }, TODAY);
  assert.ok('error' in backwards && /after the last one/.test(backwards.error));
  const noStart = resolvePeriod({ to_day: 'yesterday' }, TODAY);
  assert.ok('error' in noStart && /from which day/.test(noStart.error));
  const unclear = resolvePeriod({ from_day: 'whenever' }, TODAY);
  assert.ok('error' in unclear && /"whenever"/.test(unclear.error));
});

const JOBS: JobRow[] = [
  { key: 'project:1', name: 'Backyard patio', customer: 'Mary Lee', status: 'in_progress' },
  { key: 'project:2', name: 'Front patio', customer: 'John Smith', status: 'completed' },
  { key: 'plan:3', name: 'Weekly lawn care', customer: 'Mary Lee', status: 'active' },
];

test('which job: words of its name and the customer together', () => {
  const keys = (said: string) => matchJobs(JOBS, said).map((job) => job.key);
  assert.deepEqual(keys('the Lee patio'), ['project:1']);
  assert.deepEqual(keys('patio job'), ['project:1', 'project:2']);
  assert.deepEqual(keys('lawn'), ['plan:3']);
  assert.deepEqual(keys('smith'), ['project:2']);
  assert.deepEqual(keys('roof'), []);
});

const row = (id: string, cents: number, category: string, date: string, description: string | null, project: string | null = null, supplier: string | null = null): ExpenseRow => ({
  id,
  amount_cents: cents,
  category,
  expense_date: date,
  description,
  note: null,
  project,
  supplier,
});
const EXPENSES: ExpenseRow[] = [
  row('x1', 12_000, 'Materials', '2026-12-02', 'Gravel and sand', 'Backyard patio', 'Home Depot'),
  row('x2', 4_500, 'Fuel', '2026-12-03', 'Shell'),
  row('x3', 8_000, 'Materials', '2026-12-04', 'Pavers', 'Front patio', 'Home Depot'),
  row('x4', 2_500, 'Meals', '2026-12-05', 'Lunch for the crew'),
];

test('"what did I spend at Home Depot", "on gas", "gravel for the patio": words, category, or both', () => {
  const ids = (search: string, category = '') => filterExpenses(EXPENSES, search, category).map((item) => item.id);
  assert.deepEqual(ids('at home depot'), ['x1', 'x3']);
  assert.deepEqual(ids('', 'gas'), ['x2']);
  assert.deepEqual(ids('gravel', 'materials'), ['x1']);
  assert.deepEqual(ids('patio'), ['x1', 'x3']);
  assert.deepEqual(ids(''), ['x1', 'x2', 'x3', 'x4']);
  assert.deepEqual(ids('lumber'), []);
});

test('the expense summary: total, by category, newest first, the store once, no street address', () => {
  const summary = expenseSummary(filterExpenses(EXPENSES, 'home depot', ''));
  assert.equal(summary.count, 2);
  assert.equal(summary.total, '200.00 USD');
  assert.deepEqual(summary.byCategory, { Materials: '200.00 USD' });
  assert.deepEqual(summary.expenses[0], { date: '2026-12-04', what: 'Pavers · Home Depot', category: 'Materials', amount: '80.00 USD', job: 'Front patio' });
  const delivery = expenseSummary([row('x9', 5_000, 'Delivery', '2026-12-01', 'Delivery to 12 Oak St')]);
  assert.ok(!delivery.expenses[0].what.includes('Oak'));
  const many = expenseSummary(Array.from({ length: 25 }, (_, i) => row(`m${i}`, 100, 'Tools', '2026-12-01', 'Bits')));
  assert.equal(many.expenses.length, 20);
  assert.equal(many.notListed, 5);
  assert.equal(many.total, '25.00 USD');
});

test('ProBot sees the money tools, with page buttons and follow-ups', () => {
  for (const name of ['get_money', 'get_job_profit', 'get_expenses'] as const) {
    assert.ok(PRO_TOOL_NAMES.includes(name), name);
    assert.ok(proOpenAiTools().some((tool) => tool.function.name === name), name);
  }
  const tax = proOpenAiTools().find((tool) => tool.function.name === 'get_tax_summary');
  assert.ok(tax && !/how much did I make/.test(tax.function.description ?? ''));
  assert.deepEqual(pagesForTools(['get_money'], 'en').links, [{ label: 'Profit and loss', href: '/crm/reports?tab=pl' }]);
  assert.deepEqual(nextSteps(['get_money'], 'en'), ['Who owes me money?', 'What did I spend this month?']);
  assert.deepEqual(nextSteps(['get_expenses'], 'es'), ['¿Cuánto gané este mes?', '¿Quién me debe dinero?']);
});
