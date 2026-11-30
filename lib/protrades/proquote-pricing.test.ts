import { test } from 'node:test';
import assert from 'node:assert/strict';
import { customerServiceLines, spreadCents } from './proquote-pricing';

test('spreading keeps every cent, in proportion', () => {
  assert.deepEqual(spreadCents(1000, [1, 1, 2]), [250, 250, 500]);
  const odd = spreadCents(1001, [1, 1, 1]);
  assert.equal(odd.reduce((a, b) => a + b, 0), 1001);
  assert.deepEqual(spreadCents(300, [0, 0]), [150, 150]);
});

test('customer sees only services, and their amounts add up to work + materials + equipment', () => {
  const lines = customerServiceLines(
    [
      {
        where: 'Steps (House Front)',
        services: [
          { name: 'Concrete removal', unit: 'sq ft', qty: 350, rateCents: 250 },
          { name: 'Pavers installation', unit: 'sq ft', qty: 300, rateCents: 350 },
          { name: 'Pavers Steps Building', unit: 'LF', qty: 76, rateCents: 1500 },
        ],
        workCents: 306_600,
        costCents: 208_400,
      },
    ],
    53_000
  );
  assert.deepEqual(lines.map((line) => line.product_or_service), ['Concrete removal', 'Pavers installation', 'Pavers Steps Building']);
  assert.equal(lines.reduce((sum, line) => sum + line.amount_cents, 0), 306_600 + 208_400 + 53_000);
  // Pavers installation's own value (300 x $3.50) is the biggest share of the three.
  assert.ok(lines[1].amount_cents > lines[0].amount_cents);
  assert.equal(lines[0].unit, 'sq ft');
  assert.equal(lines[0].qty, 350);
});
