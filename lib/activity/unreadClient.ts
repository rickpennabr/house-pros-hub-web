/**
 * One shared GET /api/activity/unread for the whole page.
 *
 * The house button (mounted several times: bottom bar, view toggle), the feed banner and My Places
 * all want the same counts. They used to fetch on their own, so one screen sent the same slow request
 * 3-5 times at once. Here callers share the request in flight, reuse an answer under 10 seconds old,
 * and every subscriber gets new counts as soon as any caller loads them.
 *
 * The Customer portal list (?recent=1) is a different answer and still fetches on its own.
 */

export type ActivityRecentItem = {
  id: string;
  title: string;
  detail: string | null;
  at: string;
  href: string;
  who: 'pro' | 'customer';
  customerId?: string | null;
  customerName?: string | null;
  tab?: 'estimates' | 'invoices' | 'timeline';
  isNew?: boolean;
};

export type ActivityUnread = {
  places: Record<string, number>;
  placesTotal: number;
  crmTotal: number;
  recent: ActivityRecentItem[];
};

const FRESH_MS = 10_000;

let last: { userId: string; at: number; data: ActivityUnread } | null = null;
let inflight: { userId: string; promise: Promise<ActivityUnread | null> } | null = null;
const listeners = new Set<(data: ActivityUnread) => void>();

function normalize(json: Partial<ActivityUnread>): ActivityUnread {
  return {
    places: json.places ?? {},
    placesTotal: json.placesTotal ?? 0,
    crmTotal: json.crmTotal ?? 0,
    recent: json.recent ?? [],
  };
}

function request(userId: string): Promise<ActivityUnread | null> {
  const promise = fetch('/api/activity/unread', { credentials: 'include', cache: 'no-store' })
    .then((res) => (res.ok ? res.json() : null))
    .then((json: Partial<ActivityUnread> | null) => {
      if (!json) return null;
      const data = normalize(json);
      last = { userId, at: Date.now(), data };
      for (const listener of listeners) listener(data);
      return data;
    })
    .catch(() => null)
    .finally(() => {
      if (inflight?.promise === promise) inflight = null;
    });
  inflight = { userId, promise };
  return promise;
}

/**
 * The signed-in user's activity counts. Shares a request already on its way and reuses an answer
 * under 10 seconds old; force skips that answer (after marking something seen), waiting for a request
 * already on its way first, since it may have started before the change.
 */
export function loadActivityUnread(userId: string, options: { force?: boolean } = {}): Promise<ActivityUnread | null> {
  if (!options.force && last?.userId === userId && Date.now() - last.at < FRESH_MS) {
    return Promise.resolve(last.data);
  }
  if (inflight?.userId === userId) {
    return options.force ? inflight.promise.then(() => request(userId)) : inflight.promise;
  }
  return request(userId);
}

/** The last answer for this user, to show at once while a fresh one loads. */
export function cachedActivityUnread(userId: string): ActivityUnread | null {
  return last?.userId === userId ? last.data : null;
}

/** Called with every new answer, whoever asked for it. Returns the unsubscribe function. */
export function subscribeActivityUnread(listener: (data: ActivityUnread) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Scopes the counts above depend on: the pro's feed banner and each place's timeline. */
function changesCounts(scope: string): boolean {
  return scope === 'feed:crm' || (scope.startsWith('place:') && scope.endsWith(':timeline'));
}

/**
 * Mark scopes seen (e.g. feed:crm, place:<id>:timeline). When that changes the counts and someone on
 * the page has loaded them, they refresh, so the house button clears without waiting a minute.
 */
export function markActivitySeen(scopes: string[], options: { keepalive?: boolean } = {}): void {
  void fetch('/api/activity/seen', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scopes }),
    keepalive: options.keepalive,
  })
    .then((res) => {
      const userId = last?.userId ?? inflight?.userId;
      if (res.ok && userId && scopes.some(changesCounts)) return loadActivityUnread(userId, { force: true });
      return null;
    })
    .catch(() => undefined);
}
