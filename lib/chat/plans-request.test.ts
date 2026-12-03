import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPlansRequest, SHOW_PLANS_MESSAGE } from './plans-request';

test('questions about the Hub plans show the plan cards', () => {
  for (const ask of [
    SHOW_PLANS_MESSAGE.en,
    SHOW_PLANS_MESSAGE.es,
    SHOW_PLANS_MESSAGE.pt,
    'plans',
    'What are the plans?',
    'how much is the subscription',
    'I want to subscribe',
    'upgrade my plan',
    'ProBot pricing',
    '¿Cuáles son los planes?',
    'quero assinar',
  ]) {
    assert.equal(isPlansRequest(ask), true, ask);
  }
});

test('other kinds of plans and ordinary questions do not', () => {
  for (const ask of [
    'show me the maintenance plans',
    'what is the payment plan for Andrew',
    'floor plans for the backyard',
    'make me an invoice for Andrew Jobs',
    'what jobs do I have tomorrow?',
    'hi',
    'planes de mantenimiento',
  ]) {
    assert.equal(isPlansRequest(ask), false, ask);
  }
});
