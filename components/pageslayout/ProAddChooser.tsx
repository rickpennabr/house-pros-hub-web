'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  CalendarDays,
  Camera,
  FileCheck,
  FileText,
  FolderKanban,
  Package,
  Receipt,
  Car,
  Users,
  Shovel,
  Wrench,
  Home,
  Search,
} from 'lucide-react';
import { MobileGridActionsModal, type MobileGridActionItem } from '@/components/crm/MobileGridActionsModal';
import { ProQuoteIcon } from '@/components/icons/hub';
import { TRADES, TRADE_SLUGS } from '@/lib/protrades/trades';

/** Contractor, realtor, and installer accounts. Customers keep the public contact buttons. */
export function isHubPro(roles: readonly string[]): boolean {
  return roles.includes('contractor') || roles.includes('realtor') || roles.includes('installer') || roles.includes('handyman');
}

interface ProAddModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/** One grid of CRM creates and the rest of the CRM sections. */
export function ProAddModal({ isOpen, onClose }: ProAddModalProps) {
  const locale = useLocale();
  const t = useTranslations('bot');
  // Trades turned on in ProTrades: each one with a ProQuote is offered under New estimate.
  const [activeTrades, setActiveTrades] = useState<string[]>([]);
  const [estimateChooserOpen, setEstimateChooserOpen] = useState(false);
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    fetch('/api/crm/protrades', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { active?: string[] } | null) => {
        if (!cancelled) setActiveTrades(Array.isArray(data?.active) ? data.active : []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const crm = `/${locale}/crm`;
  const regularEstimateHref = `${crm}/estimates?new=1`;

  /** Every ProQuote from the pro's active trades, then the regular estimate. */
  const estimateItems = useMemo((): MobileGridActionItem[] => {
    const quotes = TRADE_SLUGS.flatMap((slug): MobileGridActionItem[] => {
      const quotePath = TRADES[slug].quotePath;
      if (!quotePath || !activeTrades.includes(slug)) return [];
      return [
        {
          id: `quote-${slug}`,
          href: `${crm}${quotePath}`,
          label: t(`proAdd.quote_${slug}`),
          icon: ProQuoteIcon,
          iconClass: TRADES[slug].color.text,
        },
      ];
    });
    return [...quotes, { id: 'estimate-regular', href: regularEstimateHref, label: t('proAdd.estimateRegular'), icon: FileText }];
  }, [activeTrades, crm, regularEstimateHref, t]);
  const hasProQuotes = estimateItems.length > 1;

  const items = useMemo((): MobileGridActionItem[] => {
    return [
      { id: 'customer', href: `${crm}/customers?new=1`, label: t('proAdd.customer'), icon: Users },
      { id: 'invoice', href: `${crm}/invoices/new`, label: t('proAdd.invoice'), icon: FileCheck },
      { id: 'project', href: `${crm}/projects?new=1`, label: t('proAdd.project'), icon: FolderKanban },
      { id: 'expense', href: `${crm}/expenses?new=1`, label: t('proAdd.expense'), icon: Receipt },
      { id: 'trip', href: `${crm}/mileage?tab=trips&track=1`, label: 'ProTrips', icon: Car },
      // With a ProQuote on, New estimate asks which one; otherwise it opens the regular estimate.
      hasProQuotes
        ? { id: 'estimate', onClick: () => setEstimateChooserOpen(true), label: t('proAdd.estimate'), icon: FileText }
        : { id: 'estimate', href: regularEstimateHref, label: t('proAdd.estimate'), icon: FileText },
      { id: 'task', href: `${crm}/calendar?new=task`, label: t('proAdd.task'), icon: CalendarDays },
      { id: 'service', href: `${crm}/services?new=1`, label: t('proAdd.service'), icon: Shovel },
      { id: 'product', href: `${crm}/products?new=1`, label: t('proAdd.product'), icon: Package },
      { id: 'jobsite', href: `${crm}/jobsite`, label: t('crmJobsite'), icon: Camera },
      { id: 'maintenance', href: `${crm}/maintenance?new=1`, label: t('proAdd.maintenance'), icon: Wrench },
    ];
  }, [crm, t, hasProQuotes, regularEstimateHref]);

  return (
    <>
      <MobileGridActionsModal isOpen={isOpen} onClose={onClose} title={t('proAdd.title')} items={items} />
      <MobileGridActionsModal
        isOpen={estimateChooserOpen}
        onClose={() => setEstimateChooserOpen(false)}
        title={t('proAdd.estimateChooserTitle')}
        items={estimateItems}
      />
    </>
  );
}

/** Add on the personal (customer) profile: a place, an estimate request, or finding a pro. */
export function CustomerAddModal({ isOpen, onClose }: ProAddModalProps) {
  const locale = useLocale();
  const t = useTranslations('bot');

  const items = useMemo(
    (): MobileGridActionItem[] => [
      { id: 'place', href: `/${locale}/myplaces?add=1`, label: t('proAdd.addPlace'), icon: Home },
      { id: 'estimate', href: `/${locale}/estimate`, label: t('proAdd.requestEstimate'), icon: FileText },
      { id: 'pro', href: `/${locale}/businesslist`, label: t('proAdd.findPro'), icon: Search },
    ],
    [locale, t]
  );

  return <MobileGridActionsModal isOpen={isOpen} onClose={onClose} title={t('proAdd.title')} items={items} />;
}
