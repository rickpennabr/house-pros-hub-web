import assert from 'node:assert/strict';
import test from 'node:test';
import {
  dedupeMessagesById,
  filterMessagesForContact,
  getContactForConversation,
  mergeConversationIdsIntoContacts,
  type RoutedContact,
  type RoutedMessage,
} from './thread-routing';

const PAVER = 'biz-paver';
const SANTOS = 'biz-santos';

const messages: RoutedMessage[] = [
  { id: 'm1', sender: 'visitor' }, // to ProBot
  { id: 'm2', sender: 'admin', admin_sent_as: 'probot' }, // ProBot answer
  { id: 'm3', sender: 'visitor', business_id: PAVER }, // to The Paver Pro
  { id: 'm4', sender: 'admin', business_id: PAVER }, // The Paver Pro replies
  { id: 'm5', sender: 'visitor', business_id: SANTOS }, // to Santos
  { id: 'm6', sender: 'admin' }, // old untagged pro reply, after writing to Santos
];

const ids = (list: { id: string }[]) => list.map((m) => m.id);

test('ProBot shows only untagged hub messages', () => {
  assert.deepEqual(ids(filterMessagesForContact(messages, { isProBot: true })), ['m1', 'm2']);
});

test('a business shows only its own chat', () => {
  assert.deepEqual(ids(filterMessagesForContact(messages, { isProBot: false, businessId: PAVER })), ['m3', 'm4']);
});

test('an untagged pro reply goes to the business the customer last wrote to, and is tagged', () => {
  const santos = filterMessagesForContact(messages, { isProBot: false, businessId: SANTOS });
  assert.deepEqual(ids(santos), ['m5', 'm6']);
  assert.equal(santos[1]?.business_id, SANTOS);
});

test('duplicate messages are dropped', () => {
  assert.deepEqual(ids(dedupeMessagesById([{ id: 'a' }, { id: 'b' }, { id: 'a' }])), ['a', 'b']);
});

const contacts: RoutedContact[] = [
  { id: 'probot', isProBot: true },
  { id: PAVER, isProBot: false, businessId: PAVER },
  { id: 'customer-rick', isProBot: false, conversationId: 'conv-rick' },
];

test("a customer's chat with a business opens the customer, not the business", () => {
  const contact = getContactForConversation({ id: 'conv-rick', business_id: PAVER, user_id: 'rick' }, contacts);
  assert.equal(contact?.id, 'customer-rick');
});

test('a pro writing as a customer (no customer contact) falls back to the business', () => {
  const contact = getContactForConversation({ id: 'conv-pro', business_id: PAVER, user_id: 'someone' }, contacts);
  assert.equal(contact?.id, PAVER);
});

test("the admin's own chat with a business is not put on the business contact", () => {
  const merged = mergeConversationIdsIntoContacts(
    contacts,
    [{ id: 'conv-admin', business_id: PAVER, user_id: 'admin', participant_type: 'contractor' }],
    'admin'
  );
  assert.equal(merged.find((c) => c.id === PAVER)?.conversationId, undefined);
});

test("a customer's chat is not put on the business contact either", () => {
  const merged = mergeConversationIdsIntoContacts(
    contacts,
    [{ id: 'conv-rick', business_id: PAVER, user_id: 'rick', participant_type: 'customer' }],
    'admin'
  );
  assert.equal(merged.find((c) => c.id === PAVER)?.conversationId, undefined);
});
