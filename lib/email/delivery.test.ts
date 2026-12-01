import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDeliveryEvent, nextStatus } from './delivery';

test('only delivery events are handled here (inbound mail keeps its own path)', () => {
  assert.equal(isDeliveryEvent('email.delivered'), true);
  assert.equal(isDeliveryEvent('email.bounced'), true);
  assert.equal(isDeliveryEvent('email.complained'), true);
  assert.equal(isDeliveryEvent('email.delivery_delayed'), true);
  assert.equal(isDeliveryEvent('email.failed'), true);
  assert.equal(isDeliveryEvent('email.clicked'), false);
  assert.equal(isDeliveryEvent('email.received'), false);
  assert.equal(isDeliveryEvent('email.opened'), false);
  assert.equal(isDeliveryEvent(undefined), false);
});

test('a later event never takes back a final one', () => {
  assert.equal(nextStatus('sent', 'delayed'), 'delayed');
  assert.equal(nextStatus('delayed', 'delivered'), 'delivered');
  assert.equal(nextStatus('delivered', 'delayed'), 'delivered');
  assert.equal(nextStatus('bounced', 'delivered'), 'bounced');
  assert.equal(nextStatus('delivered', 'complained'), 'complained');
});
