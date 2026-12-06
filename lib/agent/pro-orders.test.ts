import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  itemText,
  lastPrice,
  matchOrders,
  orderCard,
  orderItems,
  orderSummary,
  pickSupplier,
  planArrival,
  receiveCard,
  sendOrderCard,
  type PoFound,
  type Supplier,
} from './pro-orders';
import { parsePoLine, type PoLine } from '@/lib/crm/purchase-orders';
import type { PoRow } from '@/lib/crm/purchase-orders-db';
import { proActionOpenAiTools } from './pro-actions';
import { pagesForTools, proOpenAiTools, PRO_TOOL_NAMES } from './pro-tools';

const DEPOT: Supplier = { id: 's1', name: 'Home Depot', hasEmail: true };
const SITEONE: Supplier = { id: 's2', name: 'SiteOne Landscape', hasEmail: false };

test('an item reads the way it is said; "Each" is left out', () => {
  assert.equal(itemText(10, 'bags', 'Mulch'), '10 bags Mulch');
  assert.equal(itemText(3, 'Each', 'Shovel'), '3 Shovel');
  assert.equal(itemText(2.5, 'tons', 'Gravel'), '2.5 tons Gravel');
});

test('"my supplier" is their only one; with several, or none, ProBot asks', () => {
  assert.equal(pickSupplier([DEPOT], ''), DEPOT);
  assert.equal(pickSupplier([DEPOT], 'my supplier'), DEPOT);
  assert.equal(pickSupplier([DEPOT, SITEONE], 'siteone'), SITEONE);
  assert.equal(pickSupplier([DEPOT, SITEONE], 'home depot'), DEPOT);
  const several = pickSupplier([DEPOT, SITEONE], 'my supplier');
  assert.ok('error' in several && /several suppliers: Home Depot; SiteOne Landscape/.test(several.error));
  const none = pickSupplier([DEPOT, SITEONE], 'lowes');
  assert.ok('error' in none && /No supplier matches "lowes"/.test(none.error));
  const empty = pickSupplier([], '');
  assert.ok('error' in empty && /Supplier role/.test(empty.error));
});

const HISTORY = [
  { description: 'Pavers 12x12 gray', unitPriceCents: 300 },
  { description: 'Mulch', unitPriceCents: 450 },
  { description: 'Mulch, brown, 2 cu ft bag', unitPriceCents: 500 },
];

test('with no price said, the last price paid for the item', () => {
  assert.equal(lastPrice(HISTORY, 'mulch'), 450);
  assert.equal(lastPrice(HISTORY, 'brown mulch'), 500);
  assert.equal(lastPrice(HISTORY, 'paver'), 300);
  assert.equal(lastPrice(HISTORY, 'gravel'), null);
});

test('items: a price said, the last order\'s, or none yet', () => {
  const result = orderItems(
    [
      { item: 'Mulch', quantity: 10, unit: 'bags' },
      { item: 'Edging', quantity: 2 },
      { item: 'Pavers', quantity: 100, price: 2.75 },
    ],
    HISTORY
  );
  assert.ok('items' in result);
  if (!('items' in result)) return;
  assert.deepEqual(
    result.items.map((item) => [item.description, item.unit, item.unitPriceCents, item.priced]),
    [
      ['Mulch', 'bags', 450, 'last order'],
      ['Edging', 'Each', 0, 'none'],
      ['Pavers', 'Each', 275, 'said'],
    ]
  );
  assert.match((orderItems([{ item: 'Mulch' }], HISTORY) as { error: string }).error, /how much Mulch/);
  assert.match((orderItems([], HISTORY) as { error: string }).error, /what to order/);
});

test('the draft order card: the PO screen\'s own lines, the total, nothing sent yet', () => {
  const items = orderItems([{ item: 'Mulch', quantity: 10, unit: 'bags' }, { item: 'Edging', quantity: 2 }], HISTORY);
  if (!('items' in items)) throw new Error(items.error);
  const card = orderCard(DEPOT, { id: 'p1', name: 'Lee patio' }, items.items, '2026-12-11', '');
  assert.equal(card.title, 'Draft a purchase order for Home Depot?');
  assert.deepEqual(card.lines, [
    'For Lee patio · Needed by Fri, Dec 11',
    '10 bags Mulch × $4.50 (last order) = $45.00',
    '2 Edging (no price yet)',
    'Total $45.00 (some items have no price yet)',
    'Saved as a draft: nothing goes to the supplier until it is sent.',
  ]);
  assert.equal(card.url, '/api/crm/purchase-orders');
  assert.equal(card.openUrl, '/crm/purchase-orders?po={id}');
  const body = card.body as { supplierId: string; projectId: string; neededBy: string; lines: unknown[] };
  assert.deepEqual([body.supplierId, body.projectId, body.neededBy], ['s1', 'p1', '2026-12-11']);
  for (const line of body.lines) assert.ok(parsePoLine(line).ok);
});

const poRow = (id: string, number: string, status: PoRow['status'], extra: Partial<PoRow> = {}): PoRow => ({
  id,
  po_number: number,
  supplier_id: 's1',
  project_id: 'p1',
  status,
  order_date: '2026-12-01',
  needed_by: null,
  delivery_address: '12 Oak St, Springfield',
  notes: null,
  tax_cents: 0,
  shipping_cents: 0,
  subtotal_cents: 6_000,
  total_cents: 6_000,
  share_token: null,
  sent_at: null,
  confirmed_at: null,
  created_at: '2026-12-01T10:00:00Z',
  ...extra,
});
const poLine = (id: string, description: string, quantity: number, unit: string, priceCents: number, received = 0): PoLine => ({
  id,
  description,
  quantity,
  unit,
  unitPriceCents: priceCents,
  materialId: null,
  receivedQty: received,
});
const SENT: PoFound = {
  row: poRow('po1', 'PO-0012', 'partial'),
  lines: [poLine('l1', 'Mulch', 10, 'bags', 450, 4), poLine('l2', 'Edging', 5, 'Each', 300)],
  supplier: DEPOT,
  job: 'Lee patio',
};
const DRAFT: PoFound = { row: poRow('po2', 'PO-0013', 'draft', { supplier_id: 's2', project_id: null }), lines: [poLine('l3', 'Pavers', 100, 'Each', 275)], supplier: SITEONE, job: null };

test('which order: its number, the supplier, the job or an item', () => {
  const numbers = (number: string, words: string) => matchOrders([SENT, DRAFT], number, words).map((order) => order.row.po_number);
  assert.deepEqual(numbers('12', ''), ['PO-0012']);
  assert.deepEqual(numbers('PO-0013', ''), ['PO-0013']);
  assert.deepEqual(numbers('', 'the mulch'), ['PO-0012']);
  assert.deepEqual(numbers('', 'siteone'), ['PO-0013']);
  assert.deepEqual(numbers('', 'lee'), ['PO-0012']);
  assert.deepEqual(numbers('', ''), ['PO-0012', 'PO-0013']);
  assert.deepEqual(numbers('99', ''), []);
});

test('what ProBot reads of an order: still to come, prices in "USD" form, no delivery address', () => {
  const summary = orderSummary(SENT);
  assert.equal(summary.status, 'part of it came in');
  assert.deepEqual(summary.items[0], { item: 'Mulch', ordered: '10 bags', received: '4', stillToCome: '6', price: '4.50 USD' });
  assert.equal(summary.stillToComeValue, '42.00 USD');
  assert.ok(!JSON.stringify(summary).includes('Oak'));
});

test('sending: by email needs the supplier\'s email; by phone just marks a draft ordered', () => {
  const email = sendOrderCard({ ...DRAFT, supplier: DEPOT }, 'email');
  assert.ok('action' in email);
  if (!('action' in email)) return;
  assert.equal(email.action.title, 'Email PO-0013 to Home Depot?');
  assert.deepEqual([email.action.url, email.action.body], ['/api/crm/purchase-orders/po2/send', { emailIt: true }]);
  assert.equal(email.action.lines.at(-1), 'Emails Home Depot the order, with a link to confirm it.');
  const noEmail = sendOrderCard(DRAFT, 'email');
  assert.ok('error' in noEmail && /no email for SiteOne Landscape/.test(noEmail.error));
  const phone = sendOrderCard(DRAFT, 'phone');
  assert.ok('action' in phone && phone.action.title === 'Mark PO-0013 ordered?' && (phone.action.body as { emailIt: boolean }).emailIt === false);
  const again = sendOrderCard(SENT, 'phone');
  assert.ok('error' in again && /already part of it came in/.test(again.error));
  const empty = sendOrderCard({ ...DRAFT, lines: [] }, 'phone');
  assert.ok('error' in empty && /no items/.test(empty.error));
});

test('a delivery: everything still to come by default, or the items and amounts said', () => {
  const all = planArrival(SENT, undefined);
  assert.ok('receipt' in all);
  if (!('receipt' in all)) return;
  assert.deepEqual(all.receipt.map((row) => [row.lineId, row.quantity]), [['l1', 6], ['l2', 5]]);
  const part = planArrival(SENT, [{ item: 'mulch', quantity: 3 }]);
  assert.ok('receipt' in part && part.receipt[0].lineId === 'l1' && part.receipt[0].quantity === 3);
  const unknown = planArrival(SENT, [{ item: 'gravel', quantity: 3 }]);
  assert.ok('error' in unknown && /Still to come: Mulch; Edging/.test(unknown.error));
  const done = planArrival({ ...SENT, lines: [poLine('l1', 'Mulch', 10, 'bags', 450, 10)] }, undefined);
  assert.ok('error' in done && /already in/.test(done.error));
});

test('the delivery card: what came, the Materials expense it adds, what is still to come', () => {
  const part = planArrival(SENT, [{ item: 'mulch', quantity: 6 }]);
  if (!('receipt' in part)) throw new Error(part.error);
  const card = receiveCard(SENT, part.receipt, '2026-12-05', '2026-12-06');
  assert.equal(card.title, 'Mark PO-0012 received?');
  assert.deepEqual(card.lines, [
    'Home Depot · Lee patio · came 2026-12-05',
    '6 bags Mulch',
    'Adds a $27.00 Materials expense to Lee patio.',
    'Still to come after this: Edging',
  ]);
  assert.deepEqual(card.body, { receivedOn: '2026-12-05', lines: [{ lineId: 'l1', quantity: 6 }] });
  assert.equal(card.url, '/api/crm/purchase-orders/po1/receive');
});

test('ProBot sees the order tools, with a Purchase orders button', () => {
  assert.ok(PRO_TOOL_NAMES.includes('get_purchase_orders'));
  assert.ok(proOpenAiTools().some((tool) => tool.function.name === 'get_purchase_orders'));
  const actions = proActionOpenAiTools().map((tool) => tool.function.name);
  for (const name of ['order_materials', 'send_purchase_order', 'receive_order']) assert.ok(actions.includes(name), name);
  assert.deepEqual(pagesForTools(['get_purchase_orders'], 'en').links, [{ label: 'Purchase orders', href: '/crm/purchase-orders' }]);
});
