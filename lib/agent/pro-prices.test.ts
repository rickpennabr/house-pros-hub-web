import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applySavedPrices, savedPriceLabel, savedPriceMatches, type SavedPrice } from './pro-prices';
import { proOpenAiTools, PRO_TOOL_NAMES } from './pro-tools';

const LIST: SavedPrice[] = [
  { name: 'Pavers installation', kind: 'service', priceCents: 1200, unit: 'sq ft', range: null },
  { name: 'Paver sealing', kind: 'service', priceCents: 200, unit: 'sq ft', range: null },
  { name: 'Retaining wall', kind: 'service', priceCents: 0, unit: 'linear ft', range: { minCents: 4500, maxCents: 6000 } },
  { name: 'Haul away', kind: 'service', priceCents: 30000, unit: 'each', range: null },
];

test('saved prices read the way the pro says them', () => {
  assert.equal(savedPriceLabel(LIST[0]), 'Pavers installation: $12.00 per sq ft');
  assert.equal(savedPriceLabel(LIST[2]), 'Retaining wall: $45.00 – $60.00 per linear ft');
  assert.equal(savedPriceLabel(LIST[3]), 'Haul away: $300.00 each');
  assert.deepEqual(savedPriceMatches(LIST, 'sealing').map((item) => item.name), ['Paver sealing']);
  assert.deepEqual(savedPriceMatches(LIST, 'my usual pavers').map((item) => item.name), ['Pavers installation', 'Paver sealing']);
  assert.deepEqual(savedPriceMatches(LIST, 'pavers installation').map((item) => item.name), ['Pavers installation']);
});

test('"400 square feet of sealing at my usual price": the saved price, name and unit fill the line', () => {
  const result = applySavedPrices([{ service: 'sealing', quantity: 400, saved_price: true }], LIST);
  assert.deepEqual(result, { items: [{ service: 'Paver sealing', quantity: 400, saved_price: true, rate: 2, unit: 'sq ft' }] });
  // A flat "each" price leaves the unit empty, like a dictated flat price.
  const haul = applySavedPrices([{ service: 'haul away', quantity: 1, saved_price: true }], LIST);
  assert.ok('items' in haul && haul.items[0].unit === '' && haul.items[0].rate === 300);
});

test('a rate they said wins; no rate and no "usual price" is a question that offers the saved one', () => {
  assert.deepEqual(applySavedPrices([{ service: 'sealing', quantity: 400, rate: 2.5 }], LIST), { items: [{ service: 'sealing', quantity: 400, rate: 2.5 }] });
  const ask = applySavedPrices([{ service: 'sealing', quantity: 400 }], LIST);
  assert.ok('error' in ask && /Ask the rate for "sealing", or if they want their saved price \(Paver sealing: \$2\.00 per sq ft\)/.test(ask.error));
});

test('a saved price that is a range, missing, or matches several is asked about', () => {
  const range = applySavedPrices([{ service: 'retaining wall', quantity: 30, saved_price: true }], LIST);
  assert.ok('error' in range && /range/.test(range.error));
  const none = applySavedPrices([{ service: 'roofing', quantity: 1, saved_price: true }], LIST);
  assert.ok('error' in none && /no saved price for "roofing"/.test(none.error));
  const several = applySavedPrices([{ service: 'pavers', quantity: 10, saved_price: true }], LIST);
  assert.ok('error' in several && /Several saved prices match/.test(several.error));
});

test('ProBot sees get_saved_prices', () => {
  assert.ok(PRO_TOOL_NAMES.includes('get_saved_prices'));
  assert.ok(proOpenAiTools().some((tool) => tool.function.name === 'get_saved_prices'));
});
