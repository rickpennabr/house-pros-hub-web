import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isProTool, pagesForTools, planVisitDates, proOpenAiTools, PRO_TOOL_NAMES, resolveDay, todayIn, closeNameMatches, nameSound } from './pro-tools';

const TODAY = '2026-11-25'; // a Wednesday

describe('resolveDay', () => {
  it('reads today, tomorrow and yesterday in three languages', () => {
    assert.equal(resolveDay('today', TODAY), '2026-11-25');
    assert.equal(resolveDay('Tomorrow', TODAY), '2026-11-26');
    assert.equal(resolveDay('mañana', TODAY), '2026-11-26');
    assert.equal(resolveDay('amanhã', TODAY), '2026-11-26');
    assert.equal(resolveDay('yesterday', TODAY), '2026-11-24');
  });

  it('puts a bare day of the month in this month, or next month once it has passed', () => {
    assert.equal(resolveDay('the 26th', TODAY), '2026-11-26');
    assert.equal(resolveDay('26', TODAY), '2026-11-26');
    assert.equal(resolveDay('25th', TODAY), '2026-11-25');
    assert.equal(resolveDay('the 3rd', TODAY), '2026-12-03');
    assert.equal(resolveDay('el 3', '2026-12-20'), '2027-01-03');
  });

  it('reads month names, slashes and ISO dates', () => {
    assert.equal(resolveDay('Nov 26', TODAY), '2026-11-26');
    assert.equal(resolveDay('December 1st', TODAY), '2026-12-01');
    assert.equal(resolveDay('12/5', TODAY), '2026-12-05');
    assert.equal(resolveDay('2027-01-15', TODAY), '2027-01-15');
  });

  it('takes the next weekday, never today', () => {
    assert.equal(resolveDay('friday', TODAY), '2026-11-27');
    assert.equal(resolveDay('next monday', TODAY), '2026-11-30');
    assert.equal(resolveDay('wednesday', TODAY), '2026-12-02');
    assert.equal(resolveDay('viernes', TODAY), '2026-11-27');
  });

  it('gives up on nonsense and impossible dates', () => {
    assert.equal(resolveDay('someday', TODAY), null);
    assert.equal(resolveDay('the 31st', '2026-11-25'), '2026-12-31');
    assert.equal(resolveDay('2026-02-30', TODAY), null);
  });
});

describe('planVisitDates', () => {
  it('steps weekly and biweekly from the next visit', () => {
    assert.deepEqual(planVisitDates('2026-11-12', 'weekly', '2026-11-26', null), ['2026-11-12', '2026-11-19', '2026-11-26']);
    assert.deepEqual(planVisitDates('2026-11-12', 'biweekly', '2026-11-26', null), ['2026-11-12', '2026-11-26']);
  });

  it('keeps the day of the month for monthly plans, clamped to short months', () => {
    assert.deepEqual(planVisitDates('2026-10-31', 'monthly', '2027-01-31', null), ['2026-10-31', '2026-11-30', '2026-12-31', '2027-01-31']);
  });

  it('stops at the plan end date', () => {
    assert.deepEqual(planVisitDates('2026-11-12', 'weekly', '2026-12-31', '2026-11-20'), ['2026-11-12', '2026-11-19']);
  });
});

describe('pro tools', () => {
  it('offers every pro tool and only reads', () => {
    const names = proOpenAiTools().map((tool) => tool.function.name);
    assert.deepEqual(names, [...PRO_TOOL_NAMES]);
    assert.ok(names.every((name) => isProTool(name)));
    assert.ok(names.every((name) => /^get_/.test(name)));
    assert.equal(isProTool('approve_estimate'), false);
  });

  it('opens the list page for the question, not one chip per record', () => {
    const pages = pagesForTools(['get_customers', 'get_open_invoices'], 'en');
    assert.deepEqual(pages.links, [
      { label: 'Contacts', href: '/crm/customers' },
      { label: 'Invoices', href: '/crm/invoices' },
    ]);
    assert.deepEqual(pages.lines, ['You can see all your contacts and invoices here.']);
  });

  it('puts the lists in one line, and keeps other pages on their own line', () => {
    assert.deepEqual(pagesForTools(['get_open_invoices'], 'en').lines, ['You can see all your invoices here.']);
    assert.deepEqual(pagesForTools(['get_open_invoices', 'get_estimates_waiting', 'get_projects'], 'en').lines, [
      'You can see all your invoices, estimates and projects here.',
    ]);
    assert.deepEqual(pagesForTools(['get_open_invoices', 'get_projects', 'get_maintenance_on'], 'en').lines, [
      'You can see all your invoices, projects and maintenance here.',
    ]);
    assert.deepEqual(pagesForTools(['get_open_invoices', 'get_estimates_waiting'], 'es').lines, ['Puedes ver tus facturas y estimados aquí.']);
    assert.deepEqual(pagesForTools(['get_open_invoices', 'get_estimates_waiting'], 'pt').lines, ['Você pode ver suas faturas e seus orçamentos aqui.']);
    assert.deepEqual(pagesForTools(['get_day_schedule', 'get_open_invoices', 'get_projects'], 'en').lines, [
      'You can see your schedule here.',
      'You can see all your invoices and projects here.',
    ]);
  });

  it('works out today in the pro time zone', () => {
    // 2026-11-26 05:00 UTC is still the 25th in Las Vegas.
    assert.equal(todayIn('America/Los_Angeles', new Date('2026-11-26T05:00:00Z')), '2026-11-25');
  });
});

describe('customer names heard a little wrong', () => {
  const row = (id: string, first: string, last: string) => ({ id, first_name: first, last_name: last, display_name: null, company_name: null });
  const rows = [row('1', 'Rick', 'Penna'), row('2', 'Andrew', 'Jobs'), row('3', 'Denise', 'Gray'), row('4', 'Ricardo', 'Pena')];

  it('finds Rick Penna for "Rick Pena", and an exact sound wins', () => {
    assert.deepEqual(closeNameMatches(['Rick', 'Pena'], rows).map((r) => r.id), ['1']);
    assert.deepEqual(closeNameMatches(['Andrew', 'Jobes'], rows).map((r) => r.id), ['2']);
    assert.deepEqual(closeNameMatches(['Denise', 'Grey'], rows).map((r) => r.id), ['3']);
  });

  it('does not match a different name', () => {
    assert.deepEqual(closeNameMatches(['Bruce', 'Gardiner'], rows), []);
    assert.deepEqual(closeNameMatches(['Ron'], rows), []);
  });

  it('a name sound ignores double letters, accents and ph', () => {
    assert.equal(nameSound('Penna'), nameSound('Pena'));
    assert.equal(nameSound('José'), nameSound('Jose'));
    assert.equal(nameSound('Stephen'), nameSound('Stefen'));
  });
});
