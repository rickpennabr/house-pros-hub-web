'use client';

import { useEffect, useCallback, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Calendar, FileText, Home, LogIn, Phone } from 'lucide-react';
import { RepairCameraMark } from '@/components/pageslayout/PagesMenu';
import { useProBotTransition } from '@/contexts/ProBotTransitionContext';
import { HUB_WHATSAPP_URL } from '@/lib/constants/company';
import { useHomeShortcut } from '@/components/pageslayout/HomeShortcutButton';
import { HouseMark } from '@/components/icons/HouseMark';
import { NotificationCount } from '@/components/ui/NotificationCount';
import { useChatOptional } from '@/contexts/ChatContext';
import { createSignUpUrl } from '@/lib/redirect';

/** Admin pages are not under a locale. */

const PHONE_NUMBER = '702-232-0411';
const PROBOT_BLACKOUT_MS = 500;

interface BusinessListMobileBottomBarProps {
  /** The session is still loading: spots 4 and 5 stay blank instead of flashing Sign in / Estimate. */
  authPending?: boolean;
  /** Signed-in contractor, realtor, installer or handyman: Job cam on the far left. */
  showProAdd?: boolean;
  signedIn?: boolean;
  /** PC: the same bar, floating and centered over the page instead of across the screen bottom. */
  desktop?: boolean;
  addOpen?: boolean;
  /** Opens the Add menu (CRM creates on a business profile, places and requests on a personal one). */
  onAdd?: () => void;
  addLabel?: string;
  onJobCamera?: () => void;
  jobCameraLabel?: string;
  /** Spot 4 is Home (the Hub home page) instead of Accounts, on the Account management page itself. CRM stays on a business profile. */
  fourthHome?: boolean;
}

/**
 * The standard mobile bottom bar: black, five even spots (like Venmo), the raised house in the center.
 *
 *              | 1            | 2      | center (house)      | right side
 *   Pro        | Job cam      | ProBot | Client portal*      | CRM* / Accounts, Calendar, Add
 *   Customer   | Help (chat)  | ProBot | My Places           | Accounts, Add
 *   Guest      | Help (chat)  | ProBot | My Places → sign up | Sign in, Estimate
 *   (* business profile active; on the personal profile the pro gets Accounts.
 *    The calendar sits on the right, between that button and Add, and opens their calendar.)
 *
 * Mobile is card view only, so there are no view buttons. Settings is in the profile menu.
 */
/** The notch, in CSS pixels: 63px opening (53px house + 5px each side), 44px deep (5px under the house).
 *  Corners follow the house (8px + 5px gap = 13px) and the top edges curve in smoothly.
 *  Drawn 1:1 with the viewBox. A stretched width sits on a half pixel and one side rounds a pixel wider. */
const NOTCH_PATH = 'M0 0H75A6 6 0 0 0 69 6V31A13 13 0 0 1 56 44H19A13 13 0 0 1 6 31V6A6 6 0 0 0 0 0Z';

/**
 * Solid black bar with a white notch painted on top.
 * No mask cutout: a hole always leaves a see-through fringe where the curve meets the page.
 */
/** The white notch the raised house sits in. Place it at the top edge of the bar, centered on the house. */
export function BarNotch({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 75 44" aria-hidden className={`pointer-events-none h-[44px] w-[75px] ${className}`}>
      <path fill="#ffffff" d={NOTCH_PATH} />
    </svg>
  );
}

/** Black bar background. notch=false when the house is not in the middle and draws its own BarNotch. */
export function NotchedBarBg({ rounded = false, notch = true }: { rounded?: boolean; notch?: boolean }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 -z-10 bg-black ${rounded ? 'rounded-lg' : ''}`}
    >
      {notch ? <BarNotch className="absolute left-1/2 top-0 -translate-x-1/2" /> : null}
    </div>
  );
}

export default function BusinessListMobileBottomBar({
  showProAdd = false,
  signedIn = false,
  desktop = false,
  authPending = false,
  addOpen = false,
  onAdd,
  addLabel = 'Add',
  onJobCamera,
  jobCameraLabel = 'JOB',
  fourthHome = false,
}: BusinessListMobileBottomBarProps) {
  const router = useRouter();
  const locale = useLocale();
  const tAccount = useTranslations('common.account');
  const tBot = useTranslations('bot');
  const tView = useTranslations('common.view');
  const { setTransitioningToProbot } = useProBotTransition();
  const home = useHomeShortcut();
  const probotUnread = useChatOptional()?.chatUnreadCount ?? 0;

  const handleProBotClick = useCallback(() => {
    setTransitioningToProbot(true);
    setTimeout(() => {
      router.push(`/${locale}/probot`);
    }, PROBOT_BLACKOUT_MS);
  }, [locale, router, setTransitioningToProbot]);

  const go = (path: string) => router.push(`/${locale}${path}`);

  // Load the next pages in the background once the screen is idle, so a tap opens them right away.
  const estimateUrl = `${createSignUpUrl(locale as 'en' | 'es', 'estimate')}&role=customer`;
  useEffect(() => {
    const calendarUrl = '/' + locale + '/crm/calendar';
    const targets = signedIn
      ? [home.url, ...(showProAdd && !home.admin ? [calendarUrl] : []), '/' + locale + '/account-management', '/' + locale + '/probot']
      : ['/' + locale + '/signin', '/' + locale + '/probot', estimateUrl];
    const run = () => targets.forEach((url) => url && router.prefetch(url));
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number; cancelIdleCallback?: (id: number) => void };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(run);
      return () => w.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(run, 1500);
    return () => window.clearTimeout(id);
  }, [signedIn, showProAdd, home.admin, home.url, locale, router, estimateUrl]);

  const item =
    'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold leading-none text-white outline-none transition-[transform,opacity] active:scale-95 hover:opacity-80 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black rounded-lg';
  const beta = (
    <span className="beta-badge-dynamic absolute -top-1 left-1/2 z-10 ml-1 rounded border border-black px-0.5 text-[8px] font-bold text-black" aria-hidden>
      Beta
    </span>
  );
  /** The thin white square the side icons sit in (the center house sits on the black tab). */
  const box = (children: ReactNode, extra = '') => (
    <span className={`flex h-9 w-9 items-center justify-center rounded-lg border-2 border-white ${extra}`}>{children}</span>
  );

  // Spot 1: pros get the job camera; everyone else gets Help (WhatsApp, or a call when it is not set).
  const first = showProAdd ? (
    <button type="button" onClick={onJobCamera} className={item} aria-label={jobCameraLabel}>
      {beta}
      <span className="relative block h-9 w-11 overflow-hidden">
        <RepairCameraMark label="JOB" line="white" />
      </span>
      <span>Job cam</span>
    </button>
  ) : HUB_WHATSAPP_URL ? (
    <a href={HUB_WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className={item} aria-label="WhatsApp">
      {box(
        <svg className="h-5 w-5 text-[#25D366]" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
        </svg>
      )}
      <span>{tAccount('helpShort')}</span>
    </a>
  ) : (
    <a href={`tel:${PHONE_NUMBER.replace(/-/g, '')}`} className={item} aria-label={`Call ${PHONE_NUMBER}`}>
      {box(<Phone className="h-5 w-5 text-white" />)}
      <span>{tAccount('helpShort')}</span>
    </a>
  );

  const probot = (
    <button type="button" onClick={handleProBotClick} className={item} aria-label={probotUnread > 0 ? `Open ProBot, ${probotUnread} new messages` : 'Open ProBot (online)'}>
      {beta}
      <span className="relative block h-9 w-9">
        <img
          src="/hph-pro-bot-icon.webp"
          alt=""
          width={36}
          height={36}
          fetchPriority="high"
          decoding="sync"
          className="h-9 w-9 rounded-md bg-black object-contain"
        />
        <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-black bg-green-500" aria-hidden />
        <NotificationCount count={probotUnread} className="pointer-events-none absolute -left-2 -top-2 z-10" />
      </span>
      <span>ProBot</span>
    </button>
  );

  // Center: the house follows the active profile. Guests are sent to sign up, then land on My Places.
  // The admin's house opens the Hub Portal: every important event on the site.
  const adminHome = signedIn && home.admin;
  const proCalendar = showProAdd && signedIn && !adminHome;
  const calendarUrl = `/${locale}/crm/calendar`;
  const homeLabel = adminHome ? home.label : !signedIn ? tAccount('myPlaces') : home.business ? tAccount('clientPortal') : home.label;
  // Guests: sign up first, then land on My Places.
  const homeTarget = `/signup?role=customer&returnUrl=${encodeURIComponent(`/${locale}/myplaces`)}`;
  const center = (
    <button
      type="button"
      onClick={() => (signedIn ? router.push(home.url) : go(homeTarget))}
      className={item.replace('relative ', '')}
      aria-label={homeLabel}
    >
      {/* Raised above the other icons' line, on the black tab. */}
      <span className="relative z-10 -mt-[46px] -translate-y-3 flex h-[53px] w-[53px] items-center justify-center rounded-lg bg-black">
        <HouseMark variant="plain" tone="light" className="h-10 w-10" />
        {signedIn && !adminHome ? <NotificationCount count={home.count} className="pointer-events-none absolute -right-3 -top-3 z-10" /> : null}
      </span>
      <span className="max-w-full -translate-y-1 truncate">{homeLabel}</span>
    </button>
  );

  // Spot 4: CRM on a business profile, Account management when signed in otherwise, Sign in for guests.
  const fourth = !signedIn ? (
    <button type="button" onClick={() => go('/signin')} className={item} aria-label={tAccount('signIn')}>
      {box(<LogIn className="h-[22px] w-[22px] text-white" />)}
      <span className="max-w-full truncate">{tAccount('signIn')}</span>
    </button>
  ) : showProAdd && home.business ? (
    <button type="button" onClick={() => go('/crm')} className={item} aria-label="CRM">
      {box(<HouseMark variant="business" tone="light" className="h-[26px] w-[26px]" />)}
      <span>CRM</span>
    </button>
  ) : fourthHome ? (
    <button type="button" onClick={() => router.push(`/${locale}`)} className={item} aria-label={tView('home')}>
      {box(<Home className="h-[22px] w-[22px] text-white" />)}
      <span className="max-w-full truncate">{tView('home')}</span>
    </button>
  ) : (
    <button type="button" onClick={() => go('/account-management')} className={item} aria-label={tAccount('manageAccounts')}>
      {box(<HouseMark variant="gear" tone="light" className="h-[26px] w-[26px]" />)}
      <span className="max-w-full truncate">{tAccount('accountsShort')}</span>
    </button>
  );

  // On the right, between CRM/Accounts and Add. Opens the pro's own calendar.
  const calendar = proCalendar ? (
    <button type="button" onClick={() => router.push(calendarUrl)} className={item} aria-label={tAccount('calendarShort')}>
      {box(<Calendar className="h-[22px] w-[22px] text-white" />)}
      <span className="max-w-full truncate">{tAccount('calendarShort')}</span>
    </button>
  ) : null;

  // Spot 5: Add when signed in (the menu follows the profile); guests can request an estimate.
  const fifth = signedIn ? (
    <button type="button" onClick={onAdd} className={item} aria-label={addLabel} aria-expanded={addOpen}>
      {box(<HouseMark variant="plus" tone="light" className="h-6 w-6" />, `transition-transform duration-200 ${addOpen ? 'scale-90' : ''}`)}
      <span>{addLabel}</span>
    </button>
  ) : (
    <button
      type="button"
      // Same link as the header's Estimate button: customer sign-up, then the estimate form.
      onClick={() => router.push(estimateUrl)}
      className={item} aria-label={tBot('proAdd.requestEstimate')}>
      {box(<FileText className="h-[22px] w-[22px] text-white" />)}
      <span className="max-w-full truncate">{tAccount('estimateShort')}</span>
    </button>
  );

  /** Same size as a spot, nothing in it, while we find out who is signed in. */
  const placeholder = (
    <span className={item} aria-hidden>
      {box(null, 'opacity-30')}
      <span className="invisible">.</span>
    </span>
  );

  const bar = (
    <nav
      className={
        desktop
          ? 'fixed bottom-[75px] left-1/2 z-[100] grid w-[440px] -translate-x-1/2 grid-cols-5 items-end rounded-lg px-1 pt-1.5 shadow-lg'
          : 'fixed bottom-0 left-0 right-0 z-[100] grid grid-cols-5 items-end px-1 pt-1.5'
      }
      aria-label="Main menu"
      style={{ paddingBottom: 'max(0.375rem, env(safe-area-inset-bottom, 0px))' }}
    >
      {/* Black bar. The notch is white behind the house so the page does not show through the gap. */}
      <NotchedBarBg rounded={desktop} />
      {first}
      {probot}
      {center}
      {proCalendar ? (
        <div className="col-span-2 flex min-w-0 items-end">
          {fourth}
          {calendar}
          {fifth}
        </div>
      ) : (
        <>
          {authPending ? placeholder : fourth}
          {authPending ? placeholder : fifth}
        </>
      )}
    </nav>
  );

  return bar;
}
