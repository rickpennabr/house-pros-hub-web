'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BellRing,
  CalendarDays,
  Check,
  ClipboardList,
  FileText,
  Hammer,
  Home,
  Mail,
  Receipt,
  RefreshCw,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import { TypingSearchInput } from '@/components/common/TypingSearchInput';
import { Select } from '@/components/ui/Select';
import {
  HUB_EVENT_TYPE_BY_KEY,
  HUB_EVENT_TYPES,
  HUB_GROUP_LABEL,
  type HubActor,
  type HubAudience,
  type HubEvent,
  type HubEventGroup,
} from '@/lib/admin/hub-events';

const GROUP_ICON: Record<HubEventGroup, LucideIcon> = {
  accounts: UserPlus,
  requests: ClipboardList,
  appointments: CalendarDays,
  estimates: FileText,
  invoices: Receipt,
  projects: Hammer,
  places: Home,
  email: Mail,
};

const ACTOR_LABEL: Record<HubActor, string> = { customer: 'Customer', pro: 'Pro', admin: 'Admin', system: 'Automatic' };
const ACTOR_TONE: Record<HubActor, string> = {
  customer: 'border-blue-700 text-blue-800 bg-blue-50',
  pro: 'border-black text-black bg-white',
  admin: 'border-red-600 text-red-700 bg-red-50',
  system: 'border-gray-400 text-gray-700 bg-gray-50',
};
const AUDIENCE_LABEL: Record<HubAudience, string> = {
  customer: 'Customer timeline',
  pro: 'Pro timeline',
  adminBell: 'Admin bell',
  hub: 'Hub timeline',
};
const GROUPS = Object.keys(HUB_GROUP_LABEL) as HubEventGroup[];
const REFRESH_MS = 60_000;

const money = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const dayLabel = (iso: string) => {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
};
const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

const chip = (active: boolean) =>
  `inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-2 px-3 py-1 text-sm font-medium ${
    active ? 'border-black bg-black text-white' : 'border-black bg-white text-black hover:bg-gray-50'
  }`;

export default function AdminHubTimelinePage() {
  const [tab, setTab] = useState<'timeline' | 'types'>('timeline');
  const [days, setDays] = useState('7');
  const [events, setEvents] = useState<HubEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<HubEventGroup | 'all'>('all');
  const [actor, setActor] = useState<HubActor | 'all'>('all');
  const [importantOnly, setImportantOnly] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/hub-timeline?days=${days}`, { credentials: 'include', cache: 'no-store' });
      const data = (await res.json().catch(() => ({}))) as { events?: HubEvent[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not load the Hub timeline');
      setEvents(data.events ?? []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the Hub timeline');
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    // First load right after mount, then every minute.
    const first = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [load]);

  const counts = useMemo(() => {
    const byKey = new Map<string, number>();
    for (const event of events ?? []) byKey.set(event.key, (byKey.get(event.key) ?? 0) + 1);
    return byKey;
  }, [events]);

  const shown = useMemo(() => {
    const words = query.trim().toLowerCase();
    return (events ?? []).filter((event) => {
      const type = HUB_EVENT_TYPE_BY_KEY.get(event.key);
      if (!type) return false;
      if (group !== 'all' && type.group !== group) return false;
      if (actor !== 'all' && type.actor !== actor) return false;
      if (importantOnly && !type.important) return false;
      if (!words) return true;
      return [event.title, event.who, event.detail, HUB_GROUP_LABEL[type.group]].filter(Boolean).join(' ').toLowerCase().includes(words);
    });
  }, [events, query, group, actor, importantOnly]);

  const byDay = useMemo(() => {
    const days: Array<{ label: string; events: HubEvent[] }> = [];
    for (const event of shown) {
      const label = dayLabel(event.at);
      const last = days[days.length - 1];
      if (last && last.label === label) last.events.push(event);
      else days.push({ label, events: [event] });
    }
    return days;
  }, [shown]);

  return (
    <div className="w-full space-y-4">
      <div>
        <h1 className="mb-1 text-3xl font-semibold text-black">Hub Portal</h1>
        <p className="text-gray-600">
          Everything important on the Hub in one list: customers, pros and admin. Updates every minute.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'timeline'} className={chip(tab === 'timeline')} onClick={() => setTab('timeline')}>
          Timeline{events ? ` (${events.length})` : ''}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'types'} className={chip(tab === 'types')} onClick={() => setTab('types')}>
          All event types ({HUB_EVENT_TYPES.length})
        </button>
      </div>

      {tab === 'timeline' ? (
        <section className="space-y-3" role="tabpanel">
          <TypingSearchInput value={query} onChange={setQuery} placeholder="Search events, pros, customers…" clearLabel="Clear search" />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <div className="w-40">
              <Select value={days} onChange={(event) => setDays(event.target.value)} aria-label="Time range">
                <option value="1">Last 24 hours</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
                <option value="90">Last 90 days</option>
              </Select>
            </div>
            <button type="button" className={chip(false)} onClick={() => void load()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
              Refresh
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" className={chip(group === 'all')} onClick={() => setGroup('all')}>All</button>
            {GROUPS.map((key) => {
              const Icon = GROUP_ICON[key];
              return (
                <button key={key} type="button" className={chip(group === key)} onClick={() => setGroup(key)}>
                  <Icon className="h-4 w-4" aria-hidden />
                  {HUB_GROUP_LABEL[key]}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-gray-600">Done by:</span>
            {(['all', 'customer', 'pro', 'admin', 'system'] as const).map((key) => (
              <button key={key} type="button" className={chip(actor === key)} onClick={() => setActor(key)}>
                {key === 'all' ? 'Everyone' : ACTOR_LABEL[key]}
              </button>
            ))}
            <button type="button" className={chip(importantOnly)} onClick={() => setImportantOnly((value) => !value)}>
              <BellRing className="h-4 w-4" aria-hidden />
              Important only
            </button>
          </div>

          {error ? <p className="text-sm text-red-600" role="alert">{error}</p> : null}
          {!events && !error ? <p className="text-gray-500">Loading…</p> : null}
          {events && shown.length === 0 ? <p className="text-gray-500">Nothing here for these filters.</p> : null}

          <div className="space-y-5">
            {byDay.map((day) => (
              <div key={day.label}>
                <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-gray-600">
                  {day.label} · {day.events.length}
                </h2>
                <ol className="space-y-2">
                  {day.events.map((event) => {
                    const type = HUB_EVENT_TYPE_BY_KEY.get(event.key)!;
                    const Icon = GROUP_ICON[type.group];
                    const row = (
                      <div
                        className={`flex gap-3 rounded-lg border-2 bg-white p-3 ${type.important ? 'border-red-600' : 'border-black'}`}
                      >
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 ${type.important ? 'border-red-600 text-red-600' : 'border-black text-black'}`}>
                          <Icon className="h-4 w-4" aria-hidden />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                            <p className="font-semibold text-black">{event.title}</p>
                            <p className="shrink-0 text-xs text-gray-600">{timeLabel(event.at)}</p>
                          </div>
                          {event.who ? <p className="text-sm text-black">{event.who}</p> : null}
                          {event.detail ? <p className="break-words text-sm text-gray-600">{event.detail}</p> : null}
                          <div className="mt-1 flex flex-wrap items-center gap-2">
                            <span className={`rounded-md border px-1.5 py-0.5 text-xs ${ACTOR_TONE[type.actor]}`}>{ACTOR_LABEL[type.actor]}</span>
                            <span className="text-xs text-gray-500">{HUB_GROUP_LABEL[type.group]}</span>
                            {typeof event.amountCents === 'number' ? (
                              <span className="text-sm font-semibold text-black">{money(event.amountCents)}</span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                    return (
                      <li key={event.id}>
                        {event.href ? (
                          <Link href={event.href} className="block hover:opacity-90">
                            {row}
                          </Link>
                        ) : (
                          row
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="space-y-5" role="tabpanel">
          <p className="text-sm text-gray-600">
            Every event the Hub keeps, who makes it happen, and where it shows. Counts are for the time range picked on
            the Timeline tab (last {days === '1' ? '24 hours' : `${days} days`}). Red = important.
          </p>
          {GROUPS.map((key) => {
            const Icon = GROUP_ICON[key];
            const types = HUB_EVENT_TYPES.filter((type) => type.group === key);
            return (
              <div key={key} className="overflow-x-auto rounded-lg border-2 border-black">
                <h2 className="flex items-center gap-2 border-b-2 border-black bg-gray-50 px-3 py-2 font-semibold">
                  <Icon className="h-4 w-4" aria-hidden />
                  {HUB_GROUP_LABEL[key]}
                </h2>
                <table className="w-full min-w-[720px] text-sm">
                  <thead>
                    <tr className="border-b border-gray-300 text-left text-xs uppercase text-gray-600">
                      <th className="px-3 py-2">Event</th>
                      <th className="px-3 py-2">Done by</th>
                      {(Object.keys(AUDIENCE_LABEL) as HubAudience[]).map((audience) => (
                        <th key={audience} className="px-2 py-2 text-center">{AUDIENCE_LABEL[audience]}</th>
                      ))}
                      <th className="px-3 py-2">Stored in</th>
                      <th className="px-3 py-2 text-right">Count</th>
                    </tr>
                  </thead>
                  <tbody>
                    {types.map((type) => (
                      <tr key={type.key} className="border-b border-gray-200 last:border-0">
                        <td className={`px-3 py-2 font-medium ${type.important ? 'text-red-700' : 'text-black'}`}>{type.label}</td>
                        <td className="px-3 py-2">
                          <span className={`rounded-md border px-1.5 py-0.5 text-xs ${ACTOR_TONE[type.actor]}`}>{ACTOR_LABEL[type.actor]}</span>
                        </td>
                        {(Object.keys(AUDIENCE_LABEL) as HubAudience[]).map((audience) => (
                          <td key={audience} className="px-2 py-2 text-center">
                            {type.seenBy.includes(audience) ? (
                              <Check className="mx-auto h-4 w-4 text-green-700" aria-label="Yes" />
                            ) : (
                              <span className="text-gray-300" aria-label="No">—</span>
                            )}
                          </td>
                        ))}
                        <td className="px-3 py-2 font-mono text-xs text-gray-600">{type.source}</td>
                        <td className="px-3 py-2 text-right">{events ? counts.get(type.key) ?? 0 : '…'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
