import { test } from 'node:test';
import assert from 'node:assert/strict';
import { receiptNextSteps } from './receipt-next-steps';

const base = { businessName: 'The Paver Pro', invoiceBalanceCents: 0, estimateTotalCents: 1_000_00, estimateBilledCents: 500_00, firstInvoiceOfJob: true, hasProject: false };

test('balance left on the invoice: how to pay the rest', () => {
  const steps = receiptNextSteps({ ...base, invoiceBalanceCents: 200_00 });
  assert.match(steps[0], /\$200\.00 is left on this invoice/);
});

test('deposit paid: spot held, start date next, rest billed later', () => {
  const steps = receiptNextSteps(base);
  assert.match(steps[0], /deposit is in/);
  assert.match(steps[1], /set the start date/);
  assert.match(steps[2], /\$500\.00/);
});

test('progress payment with more to bill', () => {
  const steps = receiptNextSteps({ ...base, firstInvoiceOfJob: false, estimateBilledCents: 800_00 });
  assert.match(steps[1], /\$200\.00 is left on the job/);
});

test('job fully billed and paid: done, records, review', () => {
  const steps = receiptNextSteps({ ...base, estimateBilledCents: 1_000_00, firstInvoiceOfJob: false });
  assert.match(steps[0], /paid in full/);
  assert.match(steps[2], /review/);
});

test('invoice without an estimate, paid: treated as done', () => {
  const steps = receiptNextSteps({ ...base, estimateTotalCents: null, estimateBilledCents: 0 });
  assert.match(steps[0], /paid in full/);
});
