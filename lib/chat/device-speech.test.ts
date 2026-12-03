import { test } from 'node:test';
import assert from 'node:assert/strict';
import { speakableAnswer, speechChunks } from './device-speech';

test('the spoken words leave out links and markdown', () => {
  assert.equal(speakableAnswer('You have **4** projects.\n- One\nSee https://x.com/a here.'), 'You have 4 projects. One See here.');
});

test('long answers are said in short pieces, nothing lost', () => {
  const text = 'You have four projects in progress. '.repeat(12).trim();
  const chunks = speechChunks(text);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.length <= 200));
  assert.equal(chunks.join(' ').replace(/\s+/g, ' '), text);
  const long = 'word, '.repeat(80).trim();
  assert.ok(speechChunks(long).every((chunk) => chunk.length <= 200));
});
