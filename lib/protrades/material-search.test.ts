import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchMaterialVariants, materialDescription, normalizeSearch } from './material-search';

const spec = (thickness: string, color: string) => [
  { name: 'Thickness', value: thickness },
  { name: 'Color', value: color },
];
const items = [
  { id: '1', name: 'Holland Stone', brand: 'Belgard', category: 'Paver', specs: spec('45mm, 60mm', 'Sahara, Mirage') },
  { id: '2', name: 'Holland Stone', brand: 'Pavestone', category: 'Paver', specs: spec('60mm, 80mm', 'Sahara, Charcoal') },
  { id: '3', name: 'Mega Arbel', brand: 'Belgard', category: 'Paver', specs: spec('80mm', 'Sahara') },
];

test('a thickness typed after the name finds that variation from every brand that has it', () => {
  const hits = matchMaterialVariants(items, 'holland 45mm');
  assert.deepEqual(hits.map((h) => [h.item.brand, h.thickness, h.color]), [['Belgard', '45mm', null]]);
});

test('60mm matches both Holland brands; color narrows it', () => {
  assert.equal(matchMaterialVariants(items, 'holl 60mm').length, 2);
  const hits = matchMaterialVariants(items, 'holland 60 mm charcoal');
  assert.deepEqual(hits.map((h) => [h.item.brand, h.thickness, h.color]), [['Pavestone', '60mm', 'Charcoal']]);
});

test('name only lists each product once, leaving thickness and color to pick (one choice is filled in)', () => {
  const hits = matchMaterialVariants(items, 'holl');
  assert.deepEqual(hits.map((h) => [h.item.id, h.thickness, h.color]), [['1', null, null], ['2', null, null]]);
  assert.deepEqual(matchMaterialVariants(items, 'mega').map((h) => [h.thickness, h.color]), [['80mm', 'Sahara']]);
});

test('a word nothing has finds nothing', () => {
  assert.deepEqual(matchMaterialVariants(items, 'holland 100mm'), []);
});

test('typed sizes compare with or without a space', () => {
  assert.equal(normalizeSearch('Holland 45 MM'), 'holland 45mm');
});

test('the estimate description is written from the variation', () => {
  assert.equal(
    materialDescription({ name: 'Holland Stone', brand: 'Belgard', options: 'Thickness: 45mm · Color: Sahara' }, 'Driveway (House Front)'),
    'Holland Stone by Belgard, 45mm thick, Sahara color. Material for Driveway (House Front).'
  );
  assert.equal(materialDescription({ name: 'Type 2 base' }), 'Type 2 base.');
});
