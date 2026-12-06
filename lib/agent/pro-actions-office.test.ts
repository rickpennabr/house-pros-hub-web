import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanEmail, cleanPhone, expenseCategory, officeActionOpenAiTools, OFFICE_ACTION_NAMES } from './pro-actions-office';
import { proActionOpenAiTools } from './pro-actions';
import { resolveOpenUrl } from '@/lib/chat/pro-action-url';
import { parseAgentPayload } from '@/lib/chat/proagent-policy';
import { PRO_ACTION_KINDS } from '@/lib/types/chat';

test('every office action is offered to the model, once, with the other actions', () => {
  const names = proActionOpenAiTools().map((tool) => tool.function.name);
  assert.equal(new Set(names).size, names.length);
  assert.deepEqual([...names].sort(), [...PRO_ACTION_KINDS].sort());
  assert.deepEqual(officeActionOpenAiTools().map((tool) => tool.function.name), [...OFFICE_ACTION_NAMES]);
});

test('a phone said in a voice note becomes a US number; a short one is asked again', () => {
  assert.equal(cleanPhone('702 555 1234'), '(702) 555-1234');
  assert.equal(cleanPhone('1-702-555-1234'), '(702) 555-1234');
  assert.equal(cleanPhone('555 1234'), 'bad');
  assert.equal(cleanPhone(''), null);
});

test('an email spelled out loud is put together; a broken one is asked again', () => {
  assert.equal(cleanEmail('maria at gmail dot com'), 'maria@gmail.com');
  assert.equal(cleanEmail('Maria.Lopez@Gmail.com'), 'maria.lopez@gmail.com');
  assert.equal(cleanEmail('maria gmail'), 'bad');
  assert.equal(cleanEmail(undefined), null);
});

test('expense categories match the Expenses page, loosely', () => {
  assert.equal(expenseCategory('materials'), 'Materials');
  assert.equal(expenseCategory('Material'), 'Materials');
  assert.equal(expenseCategory('fuel'), 'Fuel');
  assert.equal(expenseCategory('gas'), 'Fuel');
  assert.equal(expenseCategory('something odd'), 'Other');
  assert.equal(expenseCategory(undefined), 'Other');
});

test('the card opens the new record, or the list before there is one', () => {
  assert.equal(resolveOpenUrl('/crm/customers?open={id}', 'abc'), '/crm/customers?open=abc');
  assert.equal(resolveOpenUrl('/crm/customers?open={id}', null), '/crm/customers');
  assert.equal(resolveOpenUrl('/crm/invoices/{id}', null), '/crm/invoices');
  assert.equal(resolveOpenUrl('/crm/estimates?id={id}', 'x1'), '/crm/estimates?id=x1');
  assert.equal(resolveOpenUrl('/crm/expenses', null), '/crm/expenses');
});

test('a stored action card keeps its kind and method; odd methods and non-CRM urls are dropped', () => {
  const put = parseAgentPayload({ proAction: { kind: 'update_project', title: 'Update project?', lines: ['Patio'], url: '/api/crm/projects/p1', method: 'PUT', body: { status: 'completed' } } });
  assert.equal(put?.proAction?.kind, 'update_project');
  assert.equal(put?.proAction?.method, 'PUT');
  const odd = parseAgentPayload({ proAction: { kind: 'add_expense', title: '', lines: [], url: '/api/crm/expenses', method: 'DELETE', body: {} } });
  assert.equal(odd?.proAction?.method, undefined);
  // An appointment card keeps PATCH and DELETE, only on its own booking or calendar event.
  const card = (url: string, method: string) => parseAgentPayload({ proAction: { kind: 'change_appointment', title: '', lines: [], url, method, body: {} } })?.proAction?.method;
  assert.equal(card('/api/crm/bookings/b-1', 'PATCH'), 'PATCH');
  assert.equal(card('/api/crm/tasks/t-1', 'DELETE'), 'DELETE');
  assert.equal(card('/api/crm/bookings/b-1', 'DELETE'), undefined);
  assert.equal(card('/api/crm/customers/c-1', 'PATCH'), undefined);
  assert.equal(parseAgentPayload({ proAction: { kind: 'add_customer', url: 'https://evil.example/api', body: {} } }), null);
  assert.equal(parseAgentPayload({ proAction: { kind: 'delete_everything', url: '/api/crm/customers', body: {} } }), null);
});
