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
  History,
  ListChecks,
  Home,
  Mail,
  Receipt,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import { BsGrid3X3Gap } from 'react-icons/bs';
import { TypingSearchInput } from '@/components/common/TypingSearchInput';
import { MobileGridActionsModal } from '@/components/crm/MobileGridActionsModal';
import Accordion from '@/components/ui/Accordion';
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
/** The filter buttons name the group: Customers, Pros, Admins. */
const ACTOR_FILTER_LABEL: Record<HubActor, string> = { customer: 'Customers', pro: 'Pros', admin: 'Admins', system: 'Automatic' };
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
const RANGES = [
  { value: '1', label: '24 hours' },
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
] as const;

/** One tab per kind of event, like the Customer portal: the whole timeline first, the reference list last. */
type HubTab = 'all' | HubEventGroup | 'types';
const TABS: Array<{ id: HubTab; label: string; icon: LucideIcon }> = [
  { id: 'all', label: 'Timeline', icon: History },
  ...GROUPS.map((key) => ({ id: key as HubTab, label: HUB_GROUP_LABEL[key], icon: GROUP_ICON[key] })),
  { id: 'types', label: 'Event types', icon: ListChecks },
];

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
  const [tab, setTab] = useState<HubTab>('all');
  const [tabMenuOpen, setTabMenuOpen] = useState(false);
  const [days, setDays] = useState('7');
  const [events, setEvents] = useState<HubEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [actor, setActor] = useState<HubActor | 'all'>('all');
  const [importantOnly, setImportantOnly] = useState(false);
  /** Days opened or closed by hand; otherwise only the newest day starts open. */
  const [dayOpen, setDayOpen] = useState<Record<string, boolean>>({});
  /** Event types tab: each group folds; all start closed. */
  const [typeOpen, setTypeOpen] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/hub-timeline?days=${days}`, { credentials: 'include', cache: 'no-store' });
      const data = (await res.json().catch(() => ({}))) as { events?: HubEvent[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not load the Hub timeline');
      setEvents(data.events ?? []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the Hub timeline');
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
      if (tab !== 'all' && tab !== 'types' && type.group !== tab) return false;
      if (actor !== 'all' && type.actor !== actor) return false;
      if (importantOnly && !type.important) return false;
      if (!words) return true;
      return [event.title, event.who, event.detail, HUB_GROUP_LABEL[type.group]].filter(Boolean).join(' ').toLowerCase().includes(words);
    });
  }, [events, query, tab, actor, importantOnly]);

  /** Events per tab in the picked time range (the Done by / Important filters do not change them). */
  const tabCounts = useMemo(() => {
    const byTab: Partial<Record<HubTab, number>> = { all: events?.length ?? 0, types: HUB_EVENT_TYPES.length };
    for (const event of events ?? []) {
      const type = HUB_EVENT_TYPE_BY_KEY.get(event.key);
      if (type) byTab[type.group] = (byTab[type.group] ?? 0) + 1;
    }
    return byTab;
  }, [events]);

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
    <div className="w-full space-y-2">
      {/* Phones: no title; the search bar comes first. */}
      <div className="hidden md:block">
        <h1 className="mb-1 text-3xl font-semibold text-black">Hub Portal</h1>
        <p className="text-gray-600">
          Everything important on the Hub in one list: customers, pros and admin. Updates every minute.
        </p>
      </div>

      {/* The search bar has its own row, with space between it and the menu above. */}
      {tab !== 'types' ? (
        <section aria-label="Search the Hub timeline" className="pt-2 md:pt-0">
          <TypingSearchInput value={query} onChange={setQuery} placeholder="Search events, pros, customers…" clearLabel="Clear search" />
        </section>
      ) : null}

      {/* Tabs: same bar as the Customer portal. On the phone the nine-dot menu sits on the right. */}
      <div className="flex items-start gap-2">
        <MobileGridActionsModal
          isOpen={tabMenuOpen}
          onClose={() => setTabMenuOpen(false)}
          title="Hub Portal"
          items={TABS.map((item) => ({
            id: item.id,
            label: item.label,
            icon: item.icon,
            isActive: tab === item.id,
            onClick: () => setTab(item.id),
          }))}
        />
        <div className="min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]" role="tablist">
          <div className="flex h-10 w-max items-center gap-2">
            {TABS.map((item) => {
              const selected = tab === item.id;
              const Icon = item.icon;
              const count = tabCounts[item.id] ?? 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setTab(item.id)}
                  className={`flex h-10 shrink-0 items-center justify-center gap-1 rounded-lg border-2 px-2.5 text-sm font-medium transition-all duration-300 md:gap-2 md:px-3 ${
                    selected ? 'border-black bg-black text-white' : 'border-transparent bg-transparent text-black hover:border-gray-400'
                  }`}
                >
                  <Icon className="h-[1.125rem] w-[1.125rem] text-red-500" aria-hidden />
                  <span className="whitespace-nowrap">{item.label}</span>
                  {events && count > 0 ? (
                    <span className={`rounded-md px-1.5 text-xs font-semibold ${selected ? 'bg-white text-black' : 'bg-gray-100 text-gray-700'}`}>
                      {count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setTabMenuOpen(true)}
          aria-label="All sections"
          title="All sections"
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-black transition-all hover:bg-gray-800 md:hidden"
        >
          <BsGrid3X3Gap className="h-5 w-5 text-white" />
        </button>
      </div>

      {tab !== 'types' ? (
        <section className="space-y-2" role="tabpanel">
          {/* Time range: one row of buttons that scrolls sideways on phones. The list refreshes itself every minute. */}
          <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] max-md:flex-nowrap md:flex-wrap md:overflow-visible [&>*]:shrink-0 [&>*]:whitespace-nowrap" role="group" aria-label="Time range">
            {RANGES.map((range) => (
              <button key={range.value} type="button" aria-pressed={days === range.value} className={chip(days === range.value)} onClick={() => setDays(range.value)}>
                {range.label}
              </button>
            ))}
          </div>

          <div className="items-center flex gap-2 overflow-x-auto [scrollbar-width:none] max-md:flex-nowrap md:flex-wrap md:overflow-visible [&>*]:shrink-0 [&>*]:whitespace-nowrap">
            {(['all', 'customer', 'pro', 'admin', 'system'] as const).map((key) => (
              <button key={key} type="button" className={chip(actor === key)} onClick={() => setActor(key)}>
                {key === 'all' ? 'Everyone' : ACTOR_FILTER_LABEL[key]}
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

          <div className="space-y-2">
            {byDay.map((day, index) => {
              const open = dayOpen[day.label] ?? index === 0;
              return (
              <Accordion
                key={day.label}
                compact
                title={day.label}
                subtitle={`${day.events.length} ${day.events.length === 1 ? 'event' : 'events'}`}
                isOpen={open}
                onToggle={() => setDayOpen((current) => ({ ...current, [day.label]: !open }))}
              >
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
              </Accordion>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="space-y-2" role="tabpanel">
          <p className="text-sm text-gray-600">
            Every event the Hub keeps, who makes it happen, and where it shows. Counts are for the time range picked on
            the other tabs (last {days === '1' ? '24 hours' : `${days} days`}). Red = important.
          </p>
          {GROUPS.map((key) => {
            const Icon = GROUP_ICON[key];
            const types = HUB_EVENT_TYPES.filter((type) => type.group === key);
            return (
              <Accordion
                key={key}
                compact
                icon={<Icon className="h-4 w-4 text-red-500" aria-hidden />}
                title={HUB_GROUP_LABEL[key]}
                subtitle={`${types.length} event types`}
                isOpen={typeOpen[key] ?? false}
                onToggle={() => setTypeOpen((current) => ({ ...current, [key]: !(current[key] ?? false) }))}
              >
                <div className="overflow-x-auto">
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
              </Accordion>
            );
          })}
        </section>
      )}
    </div>
  );
}
