import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRADE_BOOKS, tradesIn } from './library';
import { jobPlaybookFor } from '@/lib/chat/probot-ai';

const ids = (text: string) => tradesIn(text).map((book) => book.id);

test('each trade is found from everyday words, in three languages', () => {
  assert.deepEqual(ids('my water heater is leaking'), ['plumbing']);
  assert.deepEqual(ids('the breaker keeps tripping'), ['electrical']);
  assert.deepEqual(ids('AC is not cooling and it is 112 outside'), ['hvac']);
  assert.deepEqual(ids('tiles slipped on my roof after the storm'), ['roofing']);
  assert.deepEqual(ids('cracks in the stucco, need paint'), ['painting']);
  assert.deepEqual(ids('pool is green with algae'), ['pool']);
  assert.deepEqual(ids('mi aire acondicionado no enfría'), ['hvac']);
  assert.deepEqual(ids('vazamento no cano da cozinha'), ['plumbing']);
});

test('a pool deck is hardscape, not pool service', () => {
  assert.ok(!ids('new travertine pool deck').includes('pool'));
  assert.match(jobPlaybookFor('new travertine pool deck', []), /Travertine/);
});

test('chat and business questions get no trade notes', () => {
  for (const text of ['hi', 'who owes me money?', 'thanks ProBot', 'send the invoice to Bruce']) {
    assert.equal(jobPlaybookFor(text, []), '', text);
  }
});

test('a trade answer carries the shared rules once, at most two trades', () => {
  const notes = jobPlaybookFor('water heater leak and the breaker trips and the AC is not cooling', []);
  assert.equal(notes.match(/## Your rules/g)?.length, 1);
  assert.equal(notes.match(/^## (Plumbing|Electrical|Heating)/gm)?.length, 2);
});

test('a follow-up without trade words keeps the trade from earlier messages', () => {
  assert.match(jobPlaybookFor('how long does that take?', [{ sender: 'visitor', body: 'my AC is blowing warm air' }]), /## Heating and air/);
});

test('every trade stays small for the free quota', () => {
  for (const book of TRADE_BOOKS) assert.ok(book.notes.length < 2600, `${book.id} is ${book.notes.length} characters`);
});
