import { test } from 'node:test';
import assert from 'node:assert/strict';
import { directorySearchTerms, wordStem } from './directorySearch';

test('trade words meet at one stem', () => {
  assert.equal(wordStem('plumber'), 'plumb');
  assert.equal(wordStem('plumbing'), 'plumb');
  assert.equal(wordStem('plumbers'), 'plumb');
  assert.equal(wordStem('painter'), 'paint');
  assert.equal(wordStem('painting'), 'paint');
  assert.equal(wordStem('roofer'), 'roof');
  assert.equal(wordStem('landscaping'), 'landscap');
  assert.equal(wordStem('landscaper'), 'landscap');
  assert.ok('electrician'.startsWith(wordStem('electrical')));
  assert.ok('electrical'.startsWith(wordStem('electrician')));
  assert.ok('paver'.startsWith(wordStem('pavers')) && 'pavement'.startsWith(wordStem('pavers')));
  assert.ok('water'.startsWith(wordStem('water')));
});

test('filler and generic words are dropped, short trade words kept whole', () => {
  const terms = directorySearchTerms('I need a good plumber for my water heater repair');
  assert.deepEqual(terms.prefix, ['plumb', 'wate', 'heat']);
  assert.deepEqual(terms.exact, []);
  assert.deepEqual(directorySearchTerms('AC repair').exact, ['ac']);
});

test('a search of only generic words still searches them', () => {
  const terms = directorySearchTerms('repair');
  assert.deepEqual(terms.prefix, ['repair']);
});

test('accents are removed and terms are plain letters', () => {
  const terms = directorySearchTerms('plomería eléctrica');
  for (const term of [...terms.prefix, ...terms.exact]) assert.match(term, /^[a-z0-9]+$/);
});

test('the name phrase has no LIKE wildcards', () => {
  assert.equal(directorySearchTerms('100% Pools_Spa').phrase, '100 Pools Spa');
});
