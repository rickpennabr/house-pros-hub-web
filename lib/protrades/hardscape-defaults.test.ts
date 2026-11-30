import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultDeliveryCents, defaultMaterialsFor, defaultPriceCents, defaultQty } from './hardscape-defaults';

test('pavers installation brings base, bedding sand, pavers and top sand choices', () => {
  const rows = defaultMaterialsFor(['Pavers installation']);
  assert.deepEqual(rows.map((r) => r.options[0].name).slice(0, 4), ['Type 2 base', 'Washed concrete sand', 'Pavers', 'Silica sand']);
  assert.ok(rows.find((r) => r.key === 'joint')!.options.some((o) => o.name === 'Regular base sand'));
});

test('turf brings white chat, nails and infill choices', () => {
  const names = defaultMaterialsFor(['Artificial turf installation']).map((r) => r.options[0].name);
  assert.ok(names.includes('White chat'));
  assert.ok(names.includes('Turf nails 5"'));
  assert.ok(names.includes('Silica sand infill'));
});

test('the same material is not listed twice across services', () => {
  const rows = defaultMaterialsFor(['Pavers installation', 'Base material']);
  assert.equal(rows.filter((r) => r.options[0].name === 'Type 2 base').length, 1);
});

test('quantities follow the size and round like a yard sells', () => {
  const [base] = defaultMaterialsFor(['Pavers installation']);
  assert.equal(defaultQty(base.options[0], 500), 8.65); // 500 sq ft at 4" = 6.17 cu yd x 1.4
  const joint = defaultMaterialsFor(['Pavers installation']).find((r) => r.key === 'joint')!;
  assert.equal(defaultQty(joint.options[0], 120), 2); // Silica sand, 1 bag per 75 sq ft: 1.6 bags -> 2
  assert.equal(defaultQty(joint.options[0], 0), 0);
});

test('services without defaults add nothing', () => {
  assert.deepEqual(defaultMaterialsFor(['Concrete removal']), []);
});

test('pavers installation splits into Base one, Base two and a main material from the database', () => {
  const rows = defaultMaterialsFor(['Pavers installation']);
  const section = (key: string) => rows.filter((r) => r.section === key).map((r) => r.options.map((o) => o.name));
  assert.deepEqual(section('base1'), [['Type 2 base', 'Crushed rock base 3/4']]);
  assert.deepEqual(section('base2'), [['Washed concrete sand', 'White chat']]);
  const main = rows.find((r) => r.section === 'main')!;
  assert.equal(main.catalogKind, 'paver');
});

test('every usual material has a starting price', () => {
  const services = ['Pavers installation', 'Artificial turf installation', 'Retaining wall installation', 'Base material', 'Pavers sealing'];
  for (const row of defaultMaterialsFor(services)) {
    for (const option of row.options) assert.ok(defaultPriceCents(option) > 0, `${option.name} has no price`);
  }
});

test('standard delivery: $150 for pavers, $100 for base materials, none for the rest', () => {
  const rows = defaultMaterialsFor(['Pavers installation']);
  const delivery = (key: string) => defaultDeliveryCents(rows.find((r) => r.key === key)!);
  assert.equal(delivery('pavers'), 15000);
  assert.equal(delivery('base'), 10000);
  assert.equal(delivery('bedding'), 10000);
  assert.equal(delivery('joint'), 0);
});
