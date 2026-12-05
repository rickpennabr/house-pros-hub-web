'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { HouseMark } from '@/components/icons/HouseMark';
import { useAuth } from '@/contexts/AuthContext';
import { useAccountSwitch } from '@/contexts/AccountSwitchContext';
import { NotificationCount } from '@/components/ui/NotificationCount';
import {
  cachedActivityUnread,
  loadActivityUnread,
  subscribeActivityUnread,
  type ActivityUnread,
} from '@/lib/activity/unreadClient';

/** The admin's house: every important event on the site (no locale prefix). */
export const ADMIN_HUB_PORTAL = '/admin/timeline';

/**
 * Where the house goes, following the active profile (the account switcher in the profile menu):
 * a business profile opens the Customer portal with new customer activity; the personal profile
 * opens My Places with new updates from pros. Counts refresh when the app comes back and every minute.
 */
export function useHomeShortcut(): {
  signedIn: boolean;
  business: boolean;
  /** The hub admin: the house opens the Hub Portal, never My Places. */
  admin: boolean;
  label: string;
  href: string;
  /** Full path to open (href with the locale, or the admin page, which has no locale). */
  url: string;
  count: number;
} {
  const t = useTranslations('common.account');
  const locale = useLocale();
  const { user, isAdmin } = useAuth();
  const { activeAccount, activeAccountId } = useAccountSwitch();
  const business =
    !isAdmin && (activeAccount?.type === 'business' || (!!user?.id && !!activeAccountId && activeAccountId !== user.id));

  const [counts, setCounts] = useState({ crm: 0, places: 0 });
  useEffect(() => {
    const userId = user?.id;
    if (!userId) return;
    // This hook runs in several places at once (bottom bar, view toggle): they share one request.
    const apply = (data: ActivityUnread | null) => {
      if (data) setCounts({ crm: data.crmTotal, places: data.placesTotal });
    };
    apply(cachedActivityUnread(userId));
    const unsubscribe = subscribeActivityUnread(apply);
    const load = () => void loadActivityUnread(userId);
    load();
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    const timer = window.setInterval(onVisible, 60_000);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.clearInterval(timer);
    };
  }, [user?.id]);

  const signedIn = Boolean(user?.id);
  if (signedIn && isAdmin) {
    return { signedIn, business: false, admin: true, label: 'Hub Portal', href: ADMIN_HUB_PORTAL, url: ADMIN_HUB_PORTAL, count: 0 };
  }
  const href = business ? '/crm/portal' : '/myplaces';
  return {
    signedIn,
    business,
    admin: false,
    label: business ? t('customerPortal') : t('myPlaces'),
    href,
    url: `/${locale}${href}`,
    count: business ? counts.crm : counts.places,
  };
}

/** True when the active profile is a business (pro) profile, false on the personal (customer) profile. */
export function useBusinessProfileActive(): boolean {
  const { user, isAdmin } = useAuth();
  const { activeAccount, activeAccountId } = useAccountSwitch();
  return !isAdmin && (activeAccount?.type === 'business' || (!!user?.id && !!activeAccountId && activeAccountId !== user.id));
}

/** The house on the bottom bars (white square, red house icon). */
export function HomeShortcutButton({ withLabel = false }: { withLabel?: boolean }) {
  const router = useRouter();
  const { signedIn, label, url, count } = useHomeShortcut();
  if (!signedIn) return null;

  return (
    <div className="relative flex shrink-0 items-center justify-center">
      <button
        type="button"
        onClick={() => router.push(url)}
        className={`flex h-10 min-h-10 min-w-10 shrink-0 items-center justify-center gap-2 rounded-lg border-2 border-white bg-white p-0 text-red-600 transition-all hover:bg-gray-100 active:scale-95 ${
          withLabel ? 'w-10 md:w-auto md:px-3' : 'w-10'
        }`}
        aria-label={label}
        title={label}
      >
        {/* Same house as the mobile bar (person inside), dark walls on the white button */}
        <HouseMark variant="plain" className="h-7 w-7 shrink-0" />
        {withLabel ? (
          <span className="hidden whitespace-nowrap text-sm font-bold tracking-wider text-black md:inline">{label}</span>
        ) : null}
      </button>
      <NotificationCount count={count} className="pointer-events-none absolute -right-2 -top-2 z-10" />
    </div>
  );
}
