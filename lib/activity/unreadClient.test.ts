import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { loadActivityUnread, markActivitySeen, subscribeActivityUnread, cachedActivityUnread } from './unreadClient';

let unreadCalls = 0;
let seenCalls = 0;
let crmTotal = 3;

beforeEach(() => {
  unreadCalls = 0;
  seenCalls = 0;
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.startsWith('/api/activity/seen')) {
      seenCalls += 1;
      crmTotal = 0;
      return new Response('{}', { status: 200 });
    }
    unreadCalls += 1;
    await new Promise((resolve) => setTimeout(resolve, 5));
    return new Response(JSON.stringify({ places: { a: 1 }, placesTotal: 1, crmTotal }), { status: 200 });
  }) as typeof fetch;
});

test('callers at the same time share one request', async () => {
  const user = 'user-share';
  const [a, b, c] = await Promise.all([loadActivityUnread(user), loadActivityUnread(user), loadActivityUnread(user)]);
  assert.equal(unreadCalls, 1);
  assert.deepEqual(a, b);
  assert.deepEqual(b, c);
  assert.equal(a?.placesTotal, 1);
  assert.deepEqual(a?.recent, []);
});

test('a fresh answer is reused; force asks again', async () => {
  const user = 'user-fresh';
  await loadActivityUnread(user);
  await loadActivityUnread(user);
  assert.equal(unreadCalls, 1);
  await loadActivityUnread(user, { force: true });
  assert.equal(unreadCalls, 2);
});

test('another user never gets the cached answer', async () => {
  await loadActivityUnread('user-one');
  assert.equal(cachedActivityUnread('user-two'), null);
  await loadActivityUnread('user-two');
  assert.equal(unreadCalls, 2);
});

test('subscribers get every new answer, whoever asked', async () => {
  const user = 'user-sub';
  const seen: number[] = [];
  const unsubscribe = subscribeActivityUnread((data) => seen.push(data.placesTotal));
  await loadActivityUnread(user);
  unsubscribe();
  await loadActivityUnread(user, { force: true });
  assert.deepEqual(seen, [1]);
});

test('marking feed:crm seen refreshes the counts; other scopes do not', async () => {
  const user = 'user-seen';
  crmTotal = 3;
  const first = await loadActivityUnread(user);
  assert.equal(first?.crmTotal, 3);

  const refreshed = new Promise<number>((resolve) => {
    const unsubscribe = subscribeActivityUnread((data) => {
      unsubscribe();
      resolve(data.crmTotal);
    });
  });
  markActivitySeen(['feed:crm']);
  assert.equal(await refreshed, 0);
  assert.equal(seenCalls, 1);
  assert.equal(unreadCalls, 2);

  markActivitySeen(['crm:c1:p1:estimates']);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(seenCalls, 2);
  assert.equal(unreadCalls, 2);
});
