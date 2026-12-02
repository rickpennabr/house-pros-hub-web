import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askModel } from './ask';
import type { ChatEndpoint } from './models';

const gemini: ChatEndpoint = { name: 'gemini', baseUrl: 'https://example.test/v1', apiKey: 'k', model: 'm' };
const groq: ChatEndpoint = { ...gemini, name: 'groq' };

function withFetch(reply: () => Response, run: (bodies: Array<Record<string, unknown>>) => Promise<void>) {
  return async () => {
    const original = globalThis.fetch;
    const bodies: Array<Record<string, unknown>> = [];
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      return reply();
    }) as typeof fetch;
    try {
      await run(bodies);
    } finally {
      globalThis.fetch = original;
    }
  };
}

const ok = (content: unknown) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
const base = { system: 's', user: 'u', temperature: 0.2, maxTokens: 100, timeoutMs: 1000 };

test('returns the text and sends the system and user messages', withFetch(() => ok('hello'), async (bodies) => {
  assert.deepEqual(await askModel(gemini, base), { ok: true, text: 'hello' });
  assert.deepEqual(bodies[0].messages, [{ role: 'system', content: 's' }, { role: 'user', content: 'u' }]);
  assert.equal(bodies[0].max_tokens, 100);
  assert.equal('reasoning_effort' in bodies[0], false);
}));

test('light thinking goes to Gemini only', withFetch(() => ok('x'), async (bodies) => {
  await askModel(gemini, { ...base, lowThinking: true });
  await askModel(groq, { ...base, lowThinking: true });
  assert.equal(bodies[0].reasoning_effort, 'low');
  assert.equal('reasoning_effort' in bodies[1], false);
}));

test('an empty reply or an HTTP error is a named failure, never a throw', async () => {
  await withFetch(() => ok('  '), async () => {
    assert.deepEqual(await askModel(gemini, base), { ok: false, error: 'gemini:m empty reply' });
  })();
  await withFetch(() => new Response('busy', { status: 429 }), async () => {
    assert.deepEqual(await askModel(gemini, base), { ok: false, error: 'gemini:m 429 busy' });
  })();
  await withFetch(() => { throw new Error('offline'); }, async () => {
    assert.deepEqual(await askModel(gemini, base), { ok: false, error: 'gemini:m offline' });
  })();
});
