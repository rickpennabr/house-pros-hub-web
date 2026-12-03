import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dictatedInvoice } from './pro-actions';

test('a dictated invoice: 300 sq ft at $9.50 with a 50% deposit', () => {
  const draft = dictatedInvoice({
    customer: 'Andrew Jobs',
    items: [{ service: 'Pavers installation', description: 'Backyard', quantity: 300, unit: 'sq ft', rate: 9.5 }],
    deposit_percent: 50,
  });
  assert.ok(!('error' in draft));
  assert.equal(draft.totalCents, 285_000);
  assert.equal(draft.depositCents, 142_500);
  assert.equal(draft.depositPercent, 50);
  assert.deepEqual(draft.lineItems[0], {
    product_or_service: 'Pavers installation',
    description: 'Backyard',
    unit: 'sq ft',
    qty: 300,
    rate_cents: 950,
    amount_cents: 285_000,
  });
});

test('a missing quantity or rate is asked for, never guessed', () => {
  assert.ok('error' in dictatedInvoice({ items: [{ service: 'Pavers', rate: 9.5 }] }));
  assert.ok('error' in dictatedInvoice({ items: [{ service: 'Pavers', quantity: 300 }] }));
  assert.ok('error' in dictatedInvoice({ items: [] }));
});

test('deposit in dollars, and a deposit over the total is refused', () => {
  const draft = dictatedInvoice({ items: [{ service: 'Cleanup', quantity: 1, rate: 400 }], deposit_amount: 100 });
  assert.ok(!('error' in draft));
  assert.equal(draft.depositCents, 10_000);
  assert.equal(draft.depositPercent, null);
  assert.ok('error' in dictatedInvoice({ items: [{ service: 'Cleanup', quantity: 1, rate: 400 }], deposit_amount: 500 }));
  assert.ok('error' in dictatedInvoice({ items: [{ service: 'Cleanup', quantity: 1, rate: 400 }], deposit_percent: 150 }));
});
