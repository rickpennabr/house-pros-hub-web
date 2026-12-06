import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPrivateVault, fillPrivate, fillPrivateArgs, redactForModel, redactWithTokens } from './probot-redact';
import { parseAgentPayload } from './proagent-policy';

test('what the pro says reaches the AI as numbered placeholders; the same value keeps its number', () => {
  const vault = createPrivateVault();
  const earlier = redactWithTokens('Maria is at 702 555 1234', vault);
  const now = redactWithTokens('Her new number is 702-555-2222, not 702 555 1234. Email maria@gmail.com, she moved to 45 Pine Street', vault);
  assert.equal(earlier, 'Maria is at [phone 1]');
  assert.equal(now, 'Her new number is [phone 2], not [phone 1]. Email [email 1], she moved to [address 1]');
  assert.doesNotMatch(now, /555|gmail|Pine/);
});

test('placeholders become the real values again for the pro: in tool arguments and in the reply', () => {
  const vault = createPrivateVault();
  redactWithTokens('new number 702-555-2222, moved to 45 Pine Street', vault);
  assert.deepEqual(fillPrivateArgs({ customer: 'Maria', phone: '[phone 1]', street: '[address 1]', items: [{ note: 'at [address 1]' }] }, vault), {
    customer: 'Maria',
    phone: '702-555-2222',
    street: '45 Pine Street',
    items: [{ note: 'at 45 Pine Street' }],
  });
  assert.equal(fillPrivate('Saved [phone 1]. [phone 9] is unknown.', vault), 'Saved 702-555-2222. [phone 9] is unknown.');
});

test('the old one-way cleaning still hides everything', () => {
  assert.equal(redactForModel('702 555 1234 or a@b.co, 12 Oak St'), '[private] or [private], [private]');
});

test('a stored contact card is kept, cleaned and capped; one without an id or name is dropped', () => {
  const kept = parseAgentPayload({
    customerCard: {
      customerId: 'c1',
      name: 'Maria Lopez',
      phone: '(702) 555-1111',
      email: 'maria@x.com',
      addresses: [{ label: 'Home', address: '12 Oak St' }, { label: 'Bad' }, ...Array.from({ length: 8 }, (_, i) => ({ label: `P${i}`, address: `${i} Elm` }))],
      extra: 'dropped',
    },
  });
  assert.equal(kept?.customerCard?.phone, '(702) 555-1111');
  assert.equal(kept?.customerCard?.addresses.length, 6);
  assert.equal(kept?.customerCard?.addresses[0].address, '12 Oak St');
  assert.ok(kept?.customerCard && !('extra' in kept.customerCard));
  assert.equal(parseAgentPayload({ customerCard: { name: 'No id', addresses: [] } }), null);
});
