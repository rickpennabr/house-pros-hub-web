'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Check, Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { createSignInUrl } from '@/lib/redirect';
import type { Locale } from '@/i18n';

interface PublicPlan {
  slug: string;
  name: string;
  tagline: string;
  monthlyPriceCents: number;
  yearlyPriceCents: number;
  includedUsers: number | null;
  storageGb: number;
  trialDays: number;
  features: string[];
  highlight: boolean;
  hasMonthly: boolean;
  hasYearly: boolean;
}

interface CurrentPlan {
  plan: string;
  interval: 'month' | 'year' | null;
  comped: boolean;
  hasStripe: boolean;
}

const money = (cents: number, locale: string) =>
  (cents / 100).toLocaleString(locale, { style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0 });

/**
 * The Hub plans inside a ProBot answer: the same plans, prices and checkout as /subscription, in a
 * compact list, with a link to the full page.
 */
export function ProBotPlansCard() {
  const t = useTranslations('subscription');
  const locale = useLocale() as Locale;
  const { isAuthenticated, isLoading } = useAuth();
  const [plans, setPlans] = useState<PublicPlan[] | null>(null);
  const [current, setCurrent] = useState<CurrentPlan | null>(null);
  const [interval, setBillingInterval] = useState<'month' | 'year'>('year');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/billing/plans', { credentials: 'include' })
      .then((response) => response.json())
      .then((data: { plans?: PublicPlan[]; current?: CurrentPlan | null; error?: string }) => {
        if (cancelled) return;
        if (!data.plans) throw new Error(data.error);
        setPlans(data.plans);
        setCurrent(data.current ?? null);
        if (data.current?.interval) setBillingInterval(data.current.interval);
      })
      .catch(() => {
        if (!cancelled) setError(t('loadFailed'));
      });
    return () => {
      cancelled = true;
    };
  }, [t]);

  const choose = async (slug: string) => {
    setBusy(slug);
    setError(null);
    try {
      const response = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ locale, plan: slug, interval }),
      });
      const data = (await response.json()) as { url?: string; error?: string; switched?: boolean };
      if (!response.ok) throw new Error(data.error || t('billingFailed'));
      if (data.url) {
        window.location.assign(data.url);
        return;
      }
      if (data.switched) setCurrent((prev) => (prev ? { ...prev, plan: slug, interval } : prev));
    } catch (chooseError) {
      setError(chooseError instanceof Error ? chooseError.message : t('billingFailed'));
    } finally {
      setBusy(null);
    }
  };

  if (!plans) {
    return (
      <div className="mt-2 flex w-full max-w-md items-center gap-2 rounded-lg border-2 border-black bg-white p-3 text-sm text-gray-600">
        {error ?? <Loader2 className="h-4 w-4 animate-spin" aria-label={t('title')} />}
      </div>
    );
  }

  const anyYearly = plans.some((plan) => plan.hasYearly);
  return (
    <div className="mt-2 w-full max-w-md space-y-2 rounded-lg border-2 border-black bg-white p-3 text-sm">
      {anyYearly ? (
        <div className="inline-flex rounded-lg border-2 border-black p-0.5">
          {(['month', 'year'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setBillingInterval(key)}
              className={`cursor-pointer rounded-md px-3 py-1 text-xs font-semibold ${interval === key ? 'bg-black text-white' : 'text-black'}`}
            >
              {key === 'month' ? t('monthly') : t('yearly')}
            </button>
          ))}
        </div>
      ) : null}
      <ul className="space-y-2">
        {plans.map((plan) => {
          const free = plan.monthlyPriceCents === 0 && plan.yearlyPriceCents === 0;
          const isCurrent = current?.plan === plan.slug && (free || current.interval === interval || current.comped);
          const canBuy = interval === 'year' ? plan.hasYearly : plan.hasMonthly;
          const price = interval === 'year' ? Math.round(plan.yearlyPriceCents / 12) : plan.monthlyPriceCents;
          return (
            <li key={plan.slug} className={`rounded-lg border-2 p-3 ${plan.highlight ? 'border-red-600' : 'border-gray-300'}`}>
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-bold">
                  {plan.name}
                  {plan.highlight ? <span className="ml-2 rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">{t('mostPopular')}</span> : null}
                </p>
                <p className="shrink-0 font-bold">
                  {money(price, locale)}
                  <span className="text-xs font-normal text-gray-600">{t('perMonth')}</span>
                </p>
              </div>
              {plan.tagline ? <p className="text-xs text-gray-600">{plan.tagline}</p> : null}
              <ul className="mt-1.5 space-y-0.5 text-xs text-gray-800">
                <li className="flex gap-1.5">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green-700" aria-hidden />
                  {plan.includedUsers ? t('users', { count: plan.includedUsers }) : t('unlimitedUsers')} · {t('storage', { gb: plan.storageGb })}
                </li>
                {plan.features.slice(0, 3).map((feature) => (
                  <li key={feature} className="flex gap-1.5">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green-700" aria-hidden />
                    {feature}
                  </li>
                ))}
              </ul>
              <div className="mt-2">
                {isCurrent ? (
                  <p className="text-xs font-semibold text-gray-600">{t('yourPlan')}</p>
                ) : free ? null : !isAuthenticated && !isLoading ? (
                  <a
                    href={createSignInUrl(locale, `/${locale}/subscription`)}
                    className="inline-flex h-9 items-center justify-center rounded-lg bg-black px-3 text-xs font-semibold text-white"
                  >
                    {t('signInToChoose')}
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => void choose(plan.slug)}
                    disabled={busy !== null || !canBuy || Boolean(current?.comped)}
                    className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-black px-3 text-xs font-semibold text-white hover:bg-gray-800 disabled:bg-gray-400"
                  >
                    {busy === plan.slug ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    {!canBuy
                      ? t('comingSoon')
                      : current && current.plan !== 'free' && current.hasStripe && !current.comped
                        ? t('switchTo', { plan: plan.name })
                        : plan.trialDays > 0
                          ? t('startTrial', { days: plan.trialDays })
                          : t('choose', { plan: plan.name })}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
      <Link href={`/${locale}/subscription`} className="inline-block text-xs font-semibold underline">
        {t('title')}
      </Link>
    </div>
  );
}
