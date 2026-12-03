import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allProbotTools, toolSpec, toolsFor } from './registry';
import { PRO_ACTION_KINDS } from '@/lib/types/chat';

const names = (access: { signedIn: boolean; crmOwner: boolean }) => toolsFor(access).map((tool) => tool.function.name);

test('a guest gets only the directory: find pros and request an estimate', () => {
  assert.deepEqual(names({ signedIn: false, crmOwner: false }), ['list_categories', 'search_pros', 'get_pro', 'create_estimate']);
});

test('a signed-in homeowner adds their places and memory, never the books', () => {
  const list = names({ signedIn: true, crmOwner: false });
  assert.ok(list.includes('get_my_places'));
  assert.ok(list.includes('remember_fact'));
  assert.ok(!list.includes('get_open_invoices'));
  assert.ok(!list.includes('remind_invoice'));
});

test('the business owner gets the books and the actions, in skill order', () => {
  const list = names({ signedIn: true, crmOwner: true });
  const at = (name: string) => list.indexOf(name);
  assert.ok(at('search_pros') < at('get_my_places'));
  assert.ok(at('get_my_places') < at('get_open_invoices'));
  assert.ok(at('get_open_invoices') < at('remind_invoice'));
  assert.ok(at('remind_invoice') < at('remember_fact'));
});

test('look_at_photos only when the chat has photos, for guests too', () => {
  assert.ok(!names({ signedIn: true, crmOwner: true }).includes('look_at_photos'));
  assert.ok(toolsFor({ signedIn: false, crmOwner: false, hasPhotos: true }).some((tool) => tool.function.name === 'look_at_photos'));
  assert.equal(toolSpec('look_at_photos')?.effect, 'read');
});

test('the CRM owner flag alone does nothing without a session', () => {
  assert.deepEqual(names({ signedIn: false, crmOwner: true }), names({ signedIn: false, crmOwner: false }));
});

test('every tool name is listed once, and changes only prepare a Confirm card', () => {
  const all = allProbotTools();
  assert.equal(new Set(all.map((spec) => spec.name)).size, all.length);
  for (const name of ['create_estimate', 'approve_estimate', ...PRO_ACTION_KINDS]) {
    assert.equal(toolSpec(name)?.effect, 'confirm', name);
  }
  assert.equal(toolSpec('get_open_invoices')?.audience, 'crm_owner');
  assert.equal(toolSpec('nope'), null);
});

test('the business owner gets every action ProBot can prepare, and the model sees each one', () => {
  const list = names({ signedIn: true, crmOwner: true });
  for (const kind of PRO_ACTION_KINDS) assert.ok(list.includes(kind), kind);
  for (const kind of PRO_ACTION_KINDS) assert.ok(!names({ signedIn: true, crmOwner: false }).includes(kind), kind);
});
