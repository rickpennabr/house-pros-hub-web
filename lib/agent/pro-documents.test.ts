import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  documentEditCard,
  documentSummary,
  estimateLines,
  findLine,
  markEstimateCard,
  planDocumentEdit,
  type DocLine,
  type LoadedDoc,
} from './pro-documents';
import { dictatedInvoice } from './pro-actions';
import { proActionOpenAiTools } from './pro-actions';
import { proOpenAiTools, PRO_TOOL_NAMES } from './pro-tools';
import { crmEstimateCreateSchema, crmEstimateUpdateSchema } from '@/lib/schemas/crmEstimate';
import { parseAgentPayload } from '@/lib/chat/proagent-policy';

const line = (name: string, qty: number, rate: number, unit: string | null, description: string | null = null): DocLine => ({
  product_or_service: name,
  description,
  unit,
  qty,
  rate_cents: rate * 100,
  amount_cents: Math.round(qty * rate * 100),
});

const ESTIMATE: LoadedDoc = {
  kind: 'estimate',
  id: 'e1',
  label: 'EST-1007',
  status: 'draft',
  customer: 'John Smith',
  lines: [line('Pavers installation', 400, 12, 'sq ft', 'Backyard, 12 Oak St'), line('Haul away', 1, 300, null)],
  totalCents: 510_000,
  depositCents: 0,
  paidCents: 0,
  discount: null,
  date: '2026-12-01',
  dueDate: '2026-12-31',
  note: null,
};
const INVOICE: LoadedDoc = {
  ...ESTIMATE,
  kind: 'invoice',
  id: 'i1',
  label: 'INV-1042',
  status: 'partial',
  lines: [{ ...line('Pavers installation', 400, 12, 'sq ft'), expense_id: null, cost_cents: 800 }],
  totalCents: 480_000,
  paidCents: 200_000,
};

const plan = (doc: LoadedDoc, args: Record<string, unknown>, adds: Record<string, unknown>[] = []) => {
  const result = planDocumentEdit(doc, args, adds);
  if (!result.ok) throw new Error(result.error);
  return result;
};

test('which line: by number, by "second" or "last", or by words of its name', () => {
  assert.deepEqual(findLine(ESTIMATE.lines, '2'), { index: 1 });
  assert.deepEqual(findLine(ESTIMATE.lines, 'line 1'), { index: 0 });
  assert.deepEqual(findLine(ESTIMATE.lines, 'the second one'), { index: 1 });
  assert.deepEqual(findLine(ESTIMATE.lines, 'last'), { index: 1 });
  assert.deepEqual(findLine(ESTIMATE.lines, 'the pavers'), { index: 0 });
  assert.deepEqual(findLine(ESTIMATE.lines, 'backyard'), { index: 0 });
  const none = findLine(ESTIMATE.lines, 'sealing');
  assert.ok('error' in none && /The lines: 1\. Pavers installation; 2\. Haul away/.test(none.error));
  assert.ok('error' in findLine(ESTIMATE.lines, '5'));
});

test('"make the pavers 11 a foot": only the rate changes, the total follows', () => {
  const edit = plan(ESTIMATE, { changes: [{ line: 'pavers', rate: 11 }] });
  assert.deepEqual(edit.changes, ['Pavers installation: $12.00 → $11.00 per sq ft']);
  assert.equal(edit.lines[0].amount_cents, 440_000);
  assert.equal(edit.totalCents, 470_000);
  assert.equal(edit.lines[0].description, 'Backyard, 12 Oak St');
});

test('a quantity change, a line taken off and one added, all on one card', () => {
  const adds = [{ service: 'Paver sealing', quantity: 450, unit: 'sq ft', rate: 2 }];
  const edit = plan(ESTIMATE, { changes: [{ line: '1', quantity: 450 }], remove: ['haul away'] }, adds);
  assert.deepEqual(edit.changes, [
    'Pavers installation: 400 → 450 sq ft',
    '− Haul away ($300.00)',
    '+ Paver sealing, 450 sq ft × $2.00 = $900.00',
  ]);
  assert.equal(edit.totalCents, 450 * 1200 + 450 * 200);
  const card = documentEditCard(ESTIMATE, edit);
  assert.equal(card.title, 'Change estimate EST-1007?');
  assert.deepEqual(card.lines, ['John Smith · Draft', 'Pavers installation: 400 → 450 sq ft', '+ 2 more changes', 'Total $5,100.00 → $6,300.00']);
  assert.equal(card.method, 'PUT');
  assert.equal(card.url, '/api/crm/estimates/e1');
});

test('the estimate the card saves passes the estimate API (no empty text on a line)', () => {
  const edit = plan(ESTIMATE, {}, [{ service: 'Paver sealing', quantity: 450, rate: 2 }]);
  const body = documentEditCard(ESTIMATE, edit).body as { lineItems: unknown };
  assert.ok(crmEstimateUpdateSchema.safeParse({ lineItems: body.lineItems }).success);
  // The same fix for a new estimate ProBot drafts: "400 square feet of pavers at 12", no details.
  const draft = dictatedInvoice({ items: [{ service: 'Pavers', quantity: 400, rate: 12 }] });
  assert.ok(!('error' in draft));
  if ('error' in draft) return;
  assert.ok(!crmEstimateCreateSchema.safeParse({ customerId: '3f1c2d9e-1b2a-4c3d-8e9f-0a1b2c3d4e5f', lineItems: draft.lineItems }).success);
  assert.ok(crmEstimateCreateSchema.safeParse({ customerId: '3f1c2d9e-1b2a-4c3d-8e9f-0a1b2c3d4e5f', lineItems: estimateLines(draft.lineItems) }).success);
});

test('an estimate deposit: a new percent, or kept and said on the card; never above the total', () => {
  const withDeposit = { ...ESTIMATE, depositCents: 150_000 };
  const edit = plan(withDeposit, { deposit_percent: 50 });
  assert.equal(edit.depositCents, 255_000);
  assert.deepEqual((documentEditCard(withDeposit, edit).body as { depositCents: number }).depositCents, 255_000);
  const kept = plan(withDeposit, { changes: [{ line: 'pavers', rate: 11 }] });
  assert.equal(documentEditCard(withDeposit, kept).lines.at(-1), 'Deposit stays $1,500.00');
  const tooLow = planDocumentEdit(withDeposit, { remove: ['pavers'] }, []);
  assert.ok(!tooLow.ok && /less than the deposit/.test(tooLow.error));
});

test('an invoice already part paid: PATCH with the new lines, extra fields kept, never below what was paid', () => {
  const edit = plan(INVOICE, { changes: [{ line: 'pavers', quantity: 420 }] });
  const card = documentEditCard(INVOICE, edit);
  assert.equal(card.method, 'PATCH');
  assert.equal(card.url, '/api/crm/invoices/i1');
  const body = card.body as { lineItems: DocLine[]; amountCents: number };
  assert.equal(body.amountCents, 420 * 1200);
  assert.equal(body.lineItems[0].cost_cents, 800);
  assert.equal(card.lines.at(-1), 'The customer sees the new total; send it again to email it.');
  const below = planDocumentEdit(INVOICE, { changes: [{ line: 'pavers', quantity: 100 }] }, []);
  assert.ok(!below.ok && /already paid/.test(below.error));
  const deposit = planDocumentEdit(INVOICE, { deposit_percent: 30 }, []);
  assert.ok(!deposit.ok && /no deposit/.test(deposit.error));
});

test('a discount stays: the new total is the lines minus it', () => {
  const discounted = { ...INVOICE, status: 'draft', paidCents: 0, discount: { kind: 'percent' as const, value: 10 } };
  assert.equal(plan(discounted, { changes: [{ line: 'pavers', rate: 10 }] }).totalCents, 360_000);
});

test('nothing to change, every line gone, or a line named twice: a question, not a card', () => {
  const nothing = planDocumentEdit(ESTIMATE, {}, []);
  assert.ok(!nothing.ok && /Ask what to change/.test(nothing.error));
  const empty = planDocumentEdit(ESTIMATE, { remove: ['1', '2'] }, []);
  assert.ok(!empty.ok && /every line/.test(empty.error));
  const twice = planDocumentEdit(ESTIMATE, { changes: [{ line: 'pavers', rate: 11 }], remove: ['pavers'] }, []);
  assert.ok(!twice.ok && /named twice/.test(twice.error));
  const same = planDocumentEdit(ESTIMATE, { changes: [{ line: 'pavers', rate: 12 }] }, []);
  assert.ok(!same.ok && /already has that/.test(same.error));
});

test('a sent estimate can change, and the card says to send it again', () => {
  const sent = { ...ESTIMATE, status: 'sent' };
  const card = documentEditCard(sent, plan(sent, { changes: [{ line: 'pavers', rate: 11 }] }));
  assert.equal(card.lines.at(-1), 'The customer has the old version: send it again after.');
});

test('marking an estimate: accepted makes the deposit invoice; a draft cannot be declined', () => {
  const accepted = markEstimateCard({ ...ESTIMATE, status: 'sent', depositCents: 150_000 }, 'accepted');
  assert.ok('action' in accepted);
  if (!('action' in accepted)) return;
  assert.deepEqual([accepted.action.method, accepted.action.url, accepted.action.body], ['PUT', '/api/crm/estimates/e1', { status: 'accepted' }]);
  assert.equal(accepted.action.lines[2], 'Creates the deposit invoice for $1,500.00.');
  const draftDeclined = markEstimateCard(ESTIMATE, 'declined');
  assert.ok('error' in draftDeclined && /never sent/.test(draftDeclined.error));
  const again = markEstimateCard({ ...ESTIMATE, status: 'accepted' }, 'accepted');
  assert.ok('error' in again && /already accepted/.test(again.error));
});

test('what ProBot reads: lines and money in "USD" form, no street in a description, the balance', () => {
  const summary = documentSummary(ESTIMATE);
  assert.equal(summary.lines[0].description, 'Backyard, [private]');
  assert.equal(summary.lines[0].rate, '12.00 USD');
  assert.equal(summary.total, '5100.00 USD');
  const invoice = documentSummary(INVOICE);
  assert.equal(invoice.balance, '2800.00 USD');
});

test('a stored invoice change keeps PATCH only on its own invoice', () => {
  const kept = (url: string, method: string) => parseAgentPayload({ proAction: { kind: 'edit_document', title: '', lines: [], url, method, body: {} } })?.proAction?.method;
  assert.equal(kept('/api/crm/invoices/i-1', 'PATCH'), 'PATCH');
  assert.equal(kept('/api/crm/estimates/e-1', 'PUT'), 'PUT');
  assert.equal(kept('/api/crm/estimates/e-1', 'PATCH'), undefined);
  assert.equal(kept('/api/crm/invoices/i-1', 'DELETE'), undefined);
});

test('ProBot sees get_document, edit_document and mark_estimate', () => {
  assert.ok(PRO_TOOL_NAMES.includes('get_document'));
  assert.ok(proOpenAiTools().some((tool) => tool.function.name === 'get_document'));
  const actions = proActionOpenAiTools().map((tool) => tool.function.name);
  assert.ok(actions.includes('edit_document') && actions.includes('mark_estimate'));
});
