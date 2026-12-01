import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isHubHowTo } from './hub-howto';

test('how-to questions about the Hub get the guide', () => {
  for (const text of [
    'How do I send an invoice?',
    'where is the calendar',
    'How to add a customer to the CRM',
    'Cómo creo un estimado?',
    'Como faço para mandar uma fatura?',
    'onde fica a agenda',
    'walk me through setting up ProQuote',
    'what does the Hub Portal tab do',
    'open /docs',
  ]) {
    assert.equal(isHubHowTo(text), true, text);
  }
});

test('business questions, job questions and chat go without it', () => {
  for (const text of [
    'who owes me money?',
    'any invoices open',
    'what jobs start tomorrow',
    'my pavers are sinking near the pool',
    'hi ProBot',
    'find me a plumber in Henderson',
    'thanks!',
  ]) {
    assert.equal(isHubHowTo(text), false, text);
  }
});

test('a short follow-up to a how-to question keeps the guide', () => {
  assert.equal(isHubHowTo('and then?', 'How do I send an estimate?'), true);
  assert.equal(isHubHowTo('and then?', 'who owes me?'), false);
});
