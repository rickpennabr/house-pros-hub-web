'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Mic, MessageSquare, Sparkles } from 'lucide-react';
import Modal from '@/components/ui/Modal';

interface Usage {
  plan: string;
  unlimited: boolean;
  signedIn: boolean;
  answers: { used: number; limit: number };
  voice: { used: number; limit: number };
  resetsAt: string;
}

/**
 * Next to ProBot's name: answers and voice replies left today, and Subscribe when they run out
 * (or always on the Free plan, smaller). Refreshes after each message (`refreshKey`).
 */
export function ProBotUsageIndicator({
  conversationId,
  locale,
  refreshKey,
  onShowPlans,
}: {
  conversationId: string | null;
  locale: string;
  refreshKey: number;
  /** Show the plans in the chat instead of opening the plans page. */
  onShowPlans?: () => void;
}) {
  const [usage, setUsage] = useState<Usage | null>(null);
  /** Phones: the details window behind the icon. */
  const [detailsOpen, setDetailsOpen] = useState(false);

  const load = useCallback(async () => {
    const query = conversationId ? `?conversationId=${encodeURIComponent(conversationId)}` : '';
    const response = await fetch(`/api/probot/usage${query}`, { credentials: 'include' }).catch(() => null);
    if (!response?.ok) return;
    setUsage((await response.json()) as Usage);
  }, [conversationId]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load, refreshKey]);

  if (!usage || usage.unlimited) return null;
  const answersLeft = Math.max(0, usage.answers.limit - usage.answers.used);
  const voiceLeft = Math.max(0, usage.voice.limit - usage.voice.used);
  const out = answersLeft === 0 || voiceLeft === 0;
  const low = (n: number, limit: number) => n === 0 ? 'text-red-600' : n <= Math.max(2, Math.round(limit * 0.2)) ? 'text-amber-600' : 'text-gray-700';
  const subscribeHref = usage.signedIn ? `/${locale}/subscription` : `/${locale}/signup`;
  const showSubscribe = out || usage.plan === 'free';
  const subscribeClass = `flex items-center gap-1 rounded-md px-2 py-1 font-semibold ${out ? 'bg-red-600 text-white hover:bg-red-700' : 'border border-black bg-white text-black hover:bg-gray-50'}`;
  const resets = new Date(usage.resetsAt);
  const resetsText = Number.isNaN(resets.getTime())
    ? 'Resets every day.'
    : `Resets ${resets.toLocaleString(locale, { weekday: 'long', hour: 'numeric', minute: '2-digit' })}.`;
  const rows = [
    {
      key: 'answers',
      icon: MessageSquare,
      title: 'Answers',
      explain: 'Each message ProBot answers for you (questions, CRM lookups, invoices, photos).',
      left: answersLeft,
      used: usage.answers.used,
      limit: usage.answers.limit,
    },
    {
      key: 'voice',
      icon: Mic,
      title: 'Voice replies',
      explain: 'Each time you send a voice note and ProBot answers out loud in its own voice.',
      left: voiceLeft,
      used: usage.voice.used,
      limit: usage.voice.limit,
    },
  ];

  return (
    <>
      {/* Phones: one icon; the details and Subscribe open in a window. */}
      <button
        type="button"
        onClick={() => setDetailsOpen(true)}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md md:hidden ${out ? 'bg-red-600 text-white' : 'border border-black bg-white text-black'}`}
        aria-label={`ProBot today: ${answersLeft} answers and ${voiceLeft} voice replies left`}
      >
        <Sparkles className="h-4 w-4" aria-hidden />
      </button>
      <Modal isOpen={detailsOpen} onClose={() => setDetailsOpen(false)} title="ProBot today" showHeader maxWidth="sm">
        <div className="space-y-3 p-4 text-sm">
          <p className="text-gray-600">
            {usage.plan === 'free' ? 'On the Free plan ProBot is free every day, up to these limits.' : 'What your plan includes each day.'} {resetsText}
          </p>
          {rows.map((row) => {
            const Icon = row.icon;
            const percent = row.limit > 0 ? Math.min(100, Math.round((row.used / row.limit) * 100)) : 0;
            return (
              <div key={row.key} className="rounded-lg border-2 border-black p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <Icon className="h-4 w-4" aria-hidden />
                    {row.title}
                  </p>
                  <p className={`font-semibold ${low(row.left, row.limit)}`}>
                    {row.left} of {row.limit} left
                  </p>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-gray-200" aria-hidden>
                  <div className={`h-full rounded-full ${row.left === 0 ? 'bg-red-600' : 'bg-black'}`} style={{ width: `${percent}%` }} />
                </div>
                <p className="mt-1 text-xs text-gray-600">
                  {row.used} used today, {row.limit} free a day. {row.explain}
                </p>
              </div>
            );
          })}
          {showSubscribe ? (
            onShowPlans ? (
              <button
                type="button"
                onClick={() => {
                  setDetailsOpen(false);
                  onShowPlans();
                }}
                className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-black font-semibold text-white hover:bg-gray-800"
              >
                <Sparkles className="h-4 w-4" aria-hidden />
                {out ? 'Get more' : 'Subscribe'}
              </button>
            ) : (
              <Link href={subscribeHref} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-black font-semibold text-white hover:bg-gray-800">
                <Sparkles className="h-4 w-4" aria-hidden />
                {out ? 'Get more' : 'Subscribe'}
              </Link>
            )
          ) : null}
        </div>
      </Modal>

      <div className="hidden shrink-0 items-center gap-2 text-xs md:flex">
        <span
          className="flex items-center gap-2 rounded-md border border-gray-300 bg-white px-2 py-1"
          title={`Today: ${answersLeft} of ${usage.answers.limit} answers and ${voiceLeft} of ${usage.voice.limit} voice replies left. Resets at midnight UTC.`}
        >
          <span className={`flex items-center gap-1 font-semibold ${low(answersLeft, usage.answers.limit)}`}>
            <MessageSquare className="h-3.5 w-3.5" aria-hidden />
            {answersLeft}
            <span className="sr-only"> answers left today</span>
          </span>
          <span className={`flex items-center gap-1 font-semibold ${low(voiceLeft, usage.voice.limit)}`}>
            <Mic className="h-3.5 w-3.5" aria-hidden />
            {voiceLeft}
            <span className="sr-only"> voice replies left today</span>
          </span>
        </span>
        {showSubscribe && onShowPlans ? (
          <button type="button" onClick={onShowPlans} className={`cursor-pointer ${subscribeClass}`}>
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            {out ? 'Get more' : 'Subscribe'}
          </button>
        ) : showSubscribe ? (
          <Link href={subscribeHref} className={subscribeClass}>
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            {out ? 'Get more' : 'Subscribe'}
          </Link>
        ) : null}
      </div>
    </>
  );
}
