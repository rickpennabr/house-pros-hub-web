import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addressLine, customerCardFor, customerSummary, planCustomerEdit, type CustomerContactRow, type CustomerFacts } from './pro-customers';
import { proOpenAiTools, PRO_TOOL_NAMES } from './pro-tools';
import { proActionOpenAiTools } from './pro-actions';

const TODAY = '2026-12-06';

const MARIA: CustomerContactRow = {
  id: 'c1',
  first_name: 'Maria',
  last_name: 'Lopez',
  display_name: null,
  company_name: null,
  email: 'maria@old.com',
  phone: '(702) 555-1111',
  mobile_number: null,
  street_address: '12 Oak St',
  apartment: 'Apt 3',
  city: 'Henderson',
  state: 'NV',
  zip_code: '89012',
  notes: 'Dog in the yard',
  payment_terms: 'Net 15',
};

function edit(args: Record<string, unknown>) {
  const result = planCustomerEdit(MARIA, { customer: 'Maria', ...args }, TODAY);
  if ('error' in result) throw new Error(result.error);
  return result;
}

test('"Maria\x27s new number is 702 555 2222": only the phone changes, shown old → new', () => {
  const result = edit({ phone: '702 555 2222' });
  assert.deepEqual(result.body, { phone: '(702) 555-2222' });
  assert.deepEqual(result.lines, ['Phone: (702) 555-1111 → (702) 555-2222']);
});

test('an email said out loud is put together', () => {
  assert.deepEqual(edit({ email: 'maria at gmail dot com' }).body, { email: 'maria@gmail.com' });
});

test('a half-heard phone or email is asked again, not saved', () => {
  assert.match(String((planCustomerEdit(MARIA, { phone: '555 22' }, TODAY) as { error: string }).error), /ten digits/);
  assert.match(String((planCustomerEdit(MARIA, { email: 'maria gmail' }, TODAY) as { error: string }).error), /spell/);
});

test('a new street is a move: the rest of the address stays, the old apartment does not', () => {
  const result = edit({ street: '45 Pine Street' });
  assert.deepEqual(result.body, { street_address: '45 Pine Street', apartment: '', city: 'Henderson', state: 'NV', zip_code: '89012' });
  assert.deepEqual(result.lines, ['Address: 12 Oak St Apt 3, Henderson, NV 89012 → 45 Pine Street, Henderson, NV 89012']);
  // Only a new ZIP: the street and apartment stay.
  assert.equal(edit({ zip: '89014' }).body.apartment, 'Apt 3');
  assert.equal(edit({ state: 'az' }).body.state, 'AZ');
});

test('a note is added with the date, old notes stay', () => {
  const result = edit({ add_note: 'Gate code 4411' });
  assert.equal(result.body.notes, 'Dog in the yard\n2026-12-06: Gate code 4411');
  assert.deepEqual(result.lines, ['Add note: Gate code 4411']);
});

test('nothing said, or the same value: nothing to confirm, ProBot says so or asks', () => {
  assert.match(String((planCustomerEdit(MARIA, { customer: 'Maria' }, TODAY) as { error: string }).error), /Ask what to change/);
  assert.match(String((planCustomerEdit(MARIA, { phone: '702-555-1111' }, TODAY) as { error: string }).error), /already has exactly that/);
});

test('a name correction keeps the other half', () => {
  const result = edit({ last_name: 'Lopes' });
  assert.deepEqual(result.body, { last_name: 'Lopes' });
  assert.deepEqual(result.lines, ['Name: Maria Lopez → Maria Lopes']);
});

test('many changes still fit a 5-line card', () => {
  const result = edit({ phone: '702 555 2222', mobile: '702 555 3333', email: 'm@x.com', street: '1 A St', company: 'Lopez LLC', add_note: 'VIP' });
  assert.equal(result.lines.length, 5);
  assert.equal(result.lines[4], '+ 2 more changes');
  assert.equal(Object.keys(result.body).length, 10);
});

test('the summary ProBot reads: contact, money owed and paid, recent work', () => {
  const facts: CustomerFacts = {
    contact: MARIA,
    roles: ['Customer'],
    properties: [
      { name: 'Home', address: addressLine({ street: '12 Oak St', apartment: 'Apt 3', city: 'Henderson', state: 'NV', zip: '89012' }), isDefault: true },
      { name: 'Rental', address: '9 Elm Ave, Las Vegas, NV 89101', isDefault: false },
    ],
    invoices: [
      { id: 'i2', number: 'INV-2', status: 'overdue', amountCents: 50_000, paidCents: 10_000, date: '2026-11-20', dueDate: '2026-12-01' },
      { id: 'i1', number: 'INV-1', status: 'paid', amountCents: 120_000, paidCents: 120_000, date: '2026-10-01', dueDate: '2026-10-15' },
    ],
    estimates: [{ id: 'e1', number: 'EST-1', status: 'accepted', amountCents: 300_000, date: '2026-09-01T10:00:00Z' }],
    payments: [
      { id: 'p1', invoiceId: 'i1', amountCents: 120_000, date: '2026-10-10', method: 'check' },
      { id: 'p2', invoiceId: 'i2', amountCents: 10_000, date: '2026-11-25', method: 'cash' },
    ],
    projects: [{ name: 'Backyard pavers', status: 'in_progress', startDate: '2026-11-15', endDate: '2026-12-20' }],
    nextAppointment: { type: 'follow_up', startAt: '2026-12-08T17:00:00Z' },
    maintenance: [],
  };
  const summary = customerSummary(facts, 'America/Los_Angeles');
  assert.equal(summary.name, 'Maria Lopez');
  // No phone, email or street goes to the AI: only that they are on file, the area, and property names.
  assert.deepEqual({ ...summary.contactDetails, shownTo: '' }, { phone: 'on file', mobile: 'none', email: 'on file', address: 'on file', shownTo: '' });
  assert.equal(summary.area, 'Henderson, NV');
  assert.deepEqual(summary.otherProperties, ['Rental']);
  assert.doesNotMatch(JSON.stringify(summary), /555-1111|maria@old|Oak St|Elm Ave/);
  // The pro gets them on the card.
  const card = customerCardFor(facts);
  assert.equal(card.phone, '(702) 555-1111');
  assert.equal(card.email, 'maria@old.com');
  assert.deepEqual(card.addresses, [
    { label: 'Address', address: '12 Oak St Apt 3, Henderson, NV 89012' },
    { label: 'Rental', address: '9 Elm Ave, Las Vegas, NV 89101' },
  ]);
  assert.equal(summary.owes, '400.00 USD');
  assert.equal(summary.overdue, '400.00 USD');
  assert.equal(summary.paidSoFar, '1300.00 USD');
  assert.equal(summary.lastPaymentDate, '2026-11-25');
  assert.equal(summary.recentEstimates[0].total, '3000.00 USD');
  assert.equal(summary.nextAppointment?.what, 'follow up');
  assert.match(summary.nextAppointment?.when ?? '', /Tuesday, Dec 8.*9:00 AM/);
});

test('ProBot sees get_customer and edit_customer', () => {
  assert.ok(PRO_TOOL_NAMES.includes('get_customer'));
  assert.ok(proOpenAiTools().some((tool) => tool.function.name === 'get_customer'));
  assert.ok(proActionOpenAiTools().some((tool) => tool.function.name === 'edit_customer'));
});

test('notes go to the AI without phones, emails or streets in them', () => {
  const facts = {
    contact: { ...MARIA, notes: 'Call her husband at 702 555 9999, gate on 12 Oak Street' },
    roles: [],
    properties: [],
    invoices: [],
    estimates: [],
    payments: [],
    projects: [],
    nextAppointment: null,
    maintenance: [],
  };
  const summary = customerSummary(facts, 'America/Los_Angeles');
  assert.equal(summary.notes, 'Call her husband at [private], gate on [private]');
});
