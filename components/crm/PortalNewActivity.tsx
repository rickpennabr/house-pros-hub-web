'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale } from 'next-intl';
import { Bell, ChevronRight } from 'lucide-react';

export type PortalActivityTab = 'estimates' | 'invoices' | 'timeline';

type RecentItem = {
  id: string;
  title: string;
  detail: string | null;
  at: string;
  href: string;
  who: 'pro' | 'customer';
  customerId?: string | null;
  customerName?: string | null;
  tab?: PortalActivityTab;
  isNew?: boolean;
};

/**
 * Top of the Customer portal: everything customers did in the last 30 days (estimates or invoices
 * opened, estimates signed, online payments, bookings), newest first, the new ones marked. Tapping
 * one opens that customer in the portal on the tab it belongs to (Estimates, Invoices, Timeline).
 * Opening the portal marks the count on the house button as seen.
 */
export function PortalNewActivity({ onOpen }: { onOpen: (customerId: string, tab: PortalActivityTab) => void }) {
  const locale = useLocale();
  const [data, setData] = useState<{ total: number; recent: RecentItem[] } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetch('/api/activity/unread?recent=1', { credentials: 'include', cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled || !json) return;
        const total = json.crmTotal ?? 0;
        const recent = ((json.recent ?? []) as RecentItem[]).filter((item) => item.who === 'customer');
        setData({ total, recent });
        if (total > 0) {
          void fetch('/api/activity/seen', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ scopes: ['feed:crm'] }),
            keepalive: true,
          }).catch(() => undefined);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  if (!data) return null;
  const isNew = data.total > 0;

  const row = (item: RecentItem) => (
    <>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="font-medium">{item.title}</span>
          {item.isNew ? (
            <span className="rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none text-white">New</span>
          ) : null}
        </span>
        <span className="block truncate text-xs text-gray-600">
          {[item.customerName, item.detail].filter(Boolean).join(' · ')}
        </span>
      </span>
      <time className="shrink-0 text-xs text-gray-500" dateTime={item.at}>
        {new Date(item.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
      </time>
      <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
    </>
  );
  const rowClass = 'flex w-full items-center gap-3 px-1 py-2 text-left text-sm hover:bg-gray-50';

  return (
    <section className="rounded-lg border-2 border-black bg-white p-3">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Bell className="h-4 w-4 text-red-600" /> {isNew ? `New activity (${data.total})` : 'Recent activity'}
        <span className="font-normal text-gray-500">· last 30 days</span>
      </h2>
      {data.recent.length === 0 ? (
        <p className="py-2 text-sm text-gray-500">Nothing from your customers in the last 30 days.</p>
      ) : (
        <ul className="max-h-[60vh] divide-y divide-gray-200 overflow-y-auto">
          {data.recent.map((item) => (
            <li key={item.id}>
              {item.customerId ? (
                // Opens the customer in the portal, on the tab this activity belongs to.
                <button type="button" onClick={() => onOpen(item.customerId!, item.tab ?? 'timeline')} className={rowClass}>
                  {row(item)}
                </button>
              ) : (
                // No CRM contact (a booking from a guest): its own page.
                <Link href={`/${locale}${item.href}`} className={rowClass}>
                  {row(item)}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
