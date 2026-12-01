'use client';

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { CalendarDays, ChartColumn, List, Map, Plus, Table2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { LuIdCard } from 'react-icons/lu';
import { useBackgroundMode } from '@/contexts/BackgroundModeContext';
import { DAY_CYCLE_SKY_ENABLED } from '@/lib/constants/probot';
import { RepairCameraMark } from '@/components/pageslayout/PagesMenu';
import { useCRMChrome } from '@/components/crm/CRMChromeContext';
import { HouseMark } from '@/components/icons/HouseMark';
import { HomeShortcutButton, useHomeShortcut } from '@/components/pageslayout/HomeShortcutButton';
import { BarNotch, NotchedBarBg } from '@/components/pageslayout/BusinessListMobileBottomBar';
import { NotificationCount } from '@/components/ui/NotificationCount';

export type ViewType = 'card' | 'list' | 'schedule' | 'table' | 'map' | 'chart';

interface ViewToggleProps {
  currentView: ViewType;
  onViewChange: (view: ViewType) => void;
  /** Defaults to card and list. Pass map on pages whose rows have an address. */
  views?: ViewType[];
  /** When true, render only the toggle content (no fixed position, no portal). For use inside a bottom bar. */
  embedded?: boolean;
  /** Hug the buttons instead of stretching across half the bar. */
  fitContent?: boolean;
  /** Embedded only: drop the wrapper box so each button is a direct item of the parent row. */
  flatten?: boolean;
  /** When true, hide the background (sky/dynamic) toggle button. Useful for CRM and other non-home pages. */
  hideBackgroundToggle?: boolean;
  /** Rightmost button in the bar, used for create actions. */
  onAdd?: () => void;
  addLabel?: string;
  /** Plus turns into an X while the add chooser is open. */
  addOpen?: boolean;
  /** CRM list pages keep Add on the phone only. The directory shows it on desktop too. */
  showAddOnDesktop?: boolean;
  /** Desktop Jobsite camera. Add sits to its right. */
  onJobCamera?: () => void;
  jobCameraLabel?: string;
  /** Signed-in users: Account Management sits to the right of Add. */
  showAccount?: boolean;
  /** Pros on a business profile: a CRM button next to Add. */
  showCrm?: boolean;
  /**
   * Portal to document.body. Pages inside the transformed card need this.
   * The directory shell renders outside that card and paints the bar in the first HTML.
   */
  portaled?: boolean;
}

interface ViewOption {
  type: ViewType;
  icon: React.ComponentType<{ className?: string }>;
  labelKey: string;
}

const VIEW_OPTIONS: ViewOption[] = [
  { type: 'card', icon: LuIdCard, labelKey: 'view.card' },
  { type: 'list', icon: List, labelKey: 'view.list' },
  { type: 'schedule', icon: CalendarDays, labelKey: 'view.schedule' },
  { type: 'table', icon: Table2, labelKey: 'view.table' },
  { type: 'map', icon: Map, labelKey: 'view.map' },
  { type: 'chart', icon: ChartColumn, labelKey: 'view.chart' },
];

export default function ViewToggle({
  currentView,
  onViewChange,
  views: enabledViews = ['card', 'list'],
  embedded = false,
  fitContent = false,
  flatten = false,
  hideBackgroundToggle = false,
  onAdd,
  addLabel = 'Add',
  addOpen = false,
  showAddOnDesktop: showAddOnDesktopProp = false,
  onJobCamera: onJobCameraProp,
  jobCameraLabel = 'JOB',
  showAccount: showAccountProp = false,
  showCrm: showCrmProp = false,
  portaled = true,
}: ViewToggleProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('common');
  const { mode, setMode } = useBackgroundMode();
  // In the CRM the 256px sidebar (md and up) takes the left side: center on the content beside it.
  const inCrm = useCRMChrome() !== null;
  const showCrm = showCrmProp;
  const showAccount = showAccountProp;
  const showAddOnDesktop = showAddOnDesktopProp;
  // Every CRM user is a pro: on PC the bar's right side gets CRM, Accounts and Add on every CRM page.
  // The phone bar keeps what the page asks for.
  const deskShowCrm = showCrm || inCrm;
  const deskShowAccount = showAccount || inCrm;
  const deskShowAdd = showAddOnDesktop || inCrm;
  const home = useHomeShortcut();
  // The job camera is for work: only on a business profile, not the personal one.
  const onJobCamera = home.business ? onJobCameraProp : undefined;
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const views = VIEW_OPTIONS.filter((view) => enabledViews.includes(view.type));

  const isDynamic = mode === 'dynamic';
  const isHidden = false;
  /** Same box for every control. Labels only widen the desktop buttons. */
  const controlSize = embedded
    ? 'h-10 w-10 min-h-10 min-w-10'
    : 'h-9 w-9 min-h-9 min-w-9 p-0 md:h-10 md:min-h-10';
  const iconSize = embedded ? 'h-5 w-5' : 'h-4 w-4 md:h-5 md:w-5';

  const toggleContent = (
    <div className={embedded && flatten ? 'contents font-bold text-[11px]' : `
      ${embedded ? 'py-1 md:py-2' : 'p-2 md:py-[0.525rem] md:px-2 border-2 border-black'}
      bg-black text-white
      rounded-lg
      font-bold text-[11px] md:text-[13px]
      flex items-center ${embedded ? (fitContent ? 'w-max justify-center gap-3' : 'w-full justify-evenly') : 'justify-center gap-2'}
      cursor-pointer ${embedded ? 'overflow-visible' : 'overflow-hidden'}
      shadow-lg
    `}>
      {views.map((view) => {
        const Icon = view.icon;
        const isActive = currentView === view.type;

        return (
          <button
            key={view.type}
            onClick={() => onViewChange(view.type)}
            className={`
              flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer active:scale-95 shrink-0
              rounded-lg border-2 box-border ${controlSize}
              ${isActive ? 'border-black bg-white text-black' : 'border-white text-white hover:bg-gray-800'}
              ${embedded ? '' : 'md:w-auto md:min-w-10 md:px-3'}
            `}
            aria-label={t(view.labelKey)}
          >
            <Icon className={iconSize} />
            <span className="hidden md:inline whitespace-nowrap tracking-wider">
              {t(view.labelKey)}
            </span>
          </button>
        );
      })}
      {DAY_CYCLE_SKY_ENABLED && !hideBackgroundToggle && (
        <button
          type="button"
          onClick={() => setMode(isDynamic ? 'regular' : 'dynamic')}
          data-bg-toggle={isDynamic ? 'dynamic' : 'sky'}
          className={`
            flex items-center justify-center rounded-lg border-2 border-white box-border
            transition-[transform] duration-200 cursor-pointer active:scale-95 shrink-0
            ${controlSize}
            ${embedded ? '' : 'md:w-10 md:min-w-10'}
            ${isDynamic
              ? 'bg-white'
              : 'bg-toggle-sky-preview'
            }
          `}
          aria-label={isDynamic ? t('view.bgToggleDynamic') : t('view.bgToggleRegular')}
          title={isDynamic ? t('view.bgToggleDynamic') : t('view.bgToggleRegular')}
        />
      )}
      {onJobCamera && views.length > 0 && (
        <div className="mx-0.5 hidden h-10 w-px shrink-0 bg-white opacity-90 md:block" aria-hidden />
      )}
      {onJobCamera && (
        <div className="relative hidden shrink-0 md:flex">
          <span
            className="beta-badge-dynamic absolute -top-[10px] -right-2 z-10 rounded border border-black px-0.5 text-[9px] font-bold text-black shadow"
            aria-hidden
          >
            Beta
          </span>
          <button
            type="button"
            onClick={onJobCamera}
            className="flex h-10 w-[3.25rem] shrink-0 items-center justify-center rounded-lg text-white hover:bg-gray-800"
            aria-label={jobCameraLabel}
          >
            <span className="relative block h-8 w-[2.6rem] overflow-hidden">
              {/* No white tile: the camera is drawn in white on the black bar, with its animated red border. */}
              <RepairCameraMark label="JOB" line="white" />
            </span>
          </button>
        </div>
      )}
      {/* Phones: Customer portal or My Places before CRM. PC: after CRM, so it sits in the middle. */}
      {showAccount && (
        <span className={showCrm ? 'contents md:hidden' : 'contents'}>
          <HomeShortcutButton withLabel={!embedded} />
        </span>
      )}
      {showCrm && (
        <button
          type="button"
          onClick={() => router.push(`/${locale}/crm`)}
          className={`
            flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer active:scale-95 shrink-0
            rounded-lg border-2 border-white box-border text-white hover:bg-gray-800
            ${controlSize}
            ${!embedded ? 'md:w-auto md:min-w-10 md:px-3' : ''}
          `}
          aria-label="CRM"
        >
          <HouseMark variant="business" tone="light" className="h-7 w-7 shrink-0" />
          {!embedded && <span className="hidden md:inline whitespace-nowrap tracking-wider">CRM</span>}
        </button>
      )}
      {showAccount && showCrm && (
        <span className="hidden md:contents">
          <HomeShortcutButton withLabel={!embedded} />
        </span>
      )}
      {showAccount && (
        <button
          type="button"
          onClick={() => router.push(`/${locale}/account-management`)}
          className={`
            flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer active:scale-95 shrink-0
            rounded-lg border-2 border-white box-border text-white hover:bg-gray-800
            ${controlSize}
            ${!embedded ? 'md:w-auto md:min-w-10 md:px-3' : ''}
          `}
          aria-label={t('account.manageAccounts')}
        >
          {/* PC: house with a gear, same size as the CRM and Customer portal houses */}
          <HouseMark variant="gear" tone="light" className="h-7 w-7 shrink-0" />
          {!embedded && (
            <span className="hidden md:inline whitespace-nowrap tracking-wider">
              {t('account.manageAccounts')}
            </span>
          )}
        </button>
      )}
      {/* Add on the right. */}
      {onAdd && (
        <button
          type="button"
          onClick={onAdd}
          className={`
            ${showAddOnDesktop ? 'flex' : 'flex md:hidden'} items-center justify-center gap-2 transition-all duration-200 cursor-pointer active:scale-95 shrink-0
            rounded-lg border-2 border-white box-border text-white hover:bg-gray-800
            ${controlSize}
            ${!embedded && showAddOnDesktop ? 'md:w-auto md:min-w-10 md:px-3' : ''}
          `}
          aria-label={addLabel}
          aria-expanded={addOpen}
        >
          {addOpen ? (
            <Plus className={`${iconSize} rotate-45 transition-transform duration-200`} />
          ) : (
            <HouseMark variant="plus" tone="light" className="h-7 w-7 shrink-0" />
          )}
          {!embedded && showAddOnDesktop && (
            <span className="hidden md:inline whitespace-nowrap tracking-wider">{addLabel}</span>
          )}
        </button>
      )}
    </div>
  );

  if (embedded) {
    return toggleContent;
  }

  /* PC: the same look as the phone bar. Each item is an icon in a square with its label under it,
     the house raised in the center (My Places, or Customer portal on a business profile) in a
     notch, views on the left, account actions on the right. ProBot stays the floating bot on PC. */
  const homeTarget = home.signedIn
    ? home.url
    : `/signup?role=customer&returnUrl=${encodeURIComponent(`/${locale}/myplaces`)}`;
  /** Shared look of a bar item; the width is added per item so the center can be wider. */
  const deskItemBase =
    'relative flex shrink-0 flex-col items-center justify-center gap-1 py-1 text-[11px] font-semibold leading-none text-white cursor-pointer active:scale-95 transition-transform';
  const deskItem = `${deskItemBase} w-[4rem]`;
  const deskBox = (children: React.ReactNode, active = false) => (
    <span
      className={`flex h-9 w-9 items-center justify-center rounded-lg border-2 border-white transition-colors ${
        active ? 'bg-white text-black' : 'text-white hover:bg-gray-800'
      }`}
    >
      {children}
    </span>
  );
  const deskLabel = (text: string) => <span className="max-w-full truncate whitespace-nowrap">{text}</span>;

  const deskLeft = (
    <>
      {views.map((view) => {
        const Icon = view.icon;
        const isActive = currentView === view.type;
        return (
          <button key={view.type} type="button" onClick={() => onViewChange(view.type)} className={deskItem} aria-label={t(view.labelKey)} aria-pressed={isActive}>
            {deskBox(<Icon className="h-5 w-5" />, isActive)}
            {deskLabel(t(view.labelKey))}
          </button>
        );
      })}
      {DAY_CYCLE_SKY_ENABLED && !hideBackgroundToggle && (
        <button
          type="button"
          onClick={() => setMode(isDynamic ? 'regular' : 'dynamic')}
          className={deskItem}
          aria-label={isDynamic ? t('view.bgToggleDynamic') : t('view.bgToggleRegular')}
        >
          <span className={`h-9 w-9 rounded-lg border-2 border-white ${isDynamic ? 'bg-white' : 'bg-toggle-sky-preview'}`} />
          {deskLabel('Sky')}
        </button>
      )}
      {onJobCamera && (
        <button type="button" onClick={onJobCamera} className={deskItem} aria-label={jobCameraLabel}>
          <span className="beta-badge-dynamic absolute -top-2 right-1 z-10 rounded border border-black px-0.5 text-[8px] font-bold text-black" aria-hidden>
            Beta
          </span>
          <span className="relative block h-9 w-[3rem] overflow-hidden">
            <RepairCameraMark label="JOB" line="white" />
          </span>
          {deskLabel(jobCameraLabel)}
        </button>
      )}
    </>
  );

  const deskRight = (
    <>
      {deskShowCrm && (
        <button type="button" onClick={() => router.push(`/${locale}/crm`)} className={deskItem} aria-label="CRM">
          {deskBox(<HouseMark variant="business" tone="light" className="h-[26px] w-[26px]" />)}
          {deskLabel('CRM')}
        </button>
      )}
      {deskShowAccount && (
        <button type="button" onClick={() => router.push(`/${locale}/account-management`)} className={deskItem} aria-label={t('account.manageAccounts')}>
          {deskBox(<HouseMark variant="gear" tone="light" className="h-[26px] w-[26px]" />)}
          {deskLabel(t('account.accountsShort'))}
        </button>
      )}
      {onAdd && deskShowAdd && (
        <button type="button" onClick={onAdd} className={deskItem} aria-label={addLabel} aria-expanded={addOpen}>
          {deskBox(
            addOpen ? (
              <Plus className="h-5 w-5 rotate-45 transition-transform duration-200" />
            ) : (
              <HouseMark variant="plus" tone="light" className="h-6 w-6" />
            )
          )}
          {deskLabel(addLabel)}
        </button>
      )}
    </>
  );

  const deskBar = (
    <nav
      aria-label="Main menu"
      // The bar hugs its buttons: views on the left, the house, actions on the right. The notch is
      // drawn on the house column so it stays under the house when the two sides differ in length.
      className="relative grid grid-cols-[auto_5.5rem_auto] items-end gap-0.5 rounded-lg px-2 pb-1 pt-1.5 shadow-lg"
    >
      <NotchedBarBg rounded notch={false} />
      <div className="flex items-end justify-end gap-1">{deskLeft}</div>
      <div className="relative flex items-end justify-center self-stretch">
        <BarNotch className="absolute -top-1.5 left-1/2 -z-10 -translate-x-1/2" />
      <button type="button" onClick={() => router.push(homeTarget)} className={`${deskItemBase} w-[5.5rem]`} aria-label={home.signedIn ? home.label : t('account.myPlaces')}>
        <span className="relative z-10 -mt-[46px] -translate-y-[9px] flex h-[53px] w-[53px] items-center justify-center rounded-lg bg-black">
          <HouseMark variant="plain" tone="light" className="h-10 w-10" />
          {home.signedIn ? <NotificationCount count={home.count} className="pointer-events-none absolute -right-3 -top-3 z-10" /> : null}
        </span>
        <span className="max-w-full -translate-y-0.5 truncate whitespace-nowrap">{home.signedIn ? home.label : t('account.myPlaces')}</span>
      </button>
      </div>
      <div className="flex items-end justify-start gap-1">{deskRight}</div>
    </nav>
  );

  /* Phones: the same notched bar with the raised house in the center. Only the buttons the page
     asks for on the right (CRM, Accounts, Add). When there are many views, the row scrolls
     sideways instead of squeezing the labels. The job camera stays PC-only. */
  const phoneItem = `${deskItemBase} w-12`;
  const phoneBar = (
    <div className="fixed bottom-[35px] left-0 right-0 z-50 overflow-x-auto overscroll-x-contain px-2 md:hidden [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <nav
        aria-label="Main menu"
        className="relative mx-auto flex w-max min-w-full items-end justify-center gap-0.5 rounded-lg px-1.5 pb-1 pt-1.5 shadow-lg"
      >
        <NotchedBarBg rounded notch={false} />
        <div className="flex shrink-0 items-end justify-end gap-0.5">
          {views.map((view) => {
            const Icon = view.icon;
            const isActive = currentView === view.type;
            return (
              <button key={view.type} type="button" onClick={() => onViewChange(view.type)} className={phoneItem} aria-label={t(view.labelKey)} aria-pressed={isActive}>
                {deskBox(<Icon className="h-5 w-5" />, isActive)}
                {deskLabel(t(view.labelKey))}
              </button>
            );
          })}
        </div>
        <div className="relative flex w-[4.5rem] shrink-0 items-end justify-center self-stretch">
          <BarNotch className="absolute -top-1.5 left-1/2 -z-10 -translate-x-1/2" />
          <button type="button" onClick={() => router.push(homeTarget)} className={`${deskItemBase} w-[4.5rem]`} aria-label={home.signedIn ? home.label : t('account.myPlaces')}>
            <span className="relative z-10 -mt-[46px] -translate-y-[9px] flex h-[53px] w-[53px] items-center justify-center rounded-lg bg-black">
              <HouseMark variant="plain" tone="light" className="h-10 w-10" />
              {home.signedIn ? <NotificationCount count={home.count} className="pointer-events-none absolute -right-3 -top-3 z-10" /> : null}
            </span>
            <span className="max-w-full -translate-y-0.5 truncate whitespace-nowrap">{home.signedIn ? home.label : t('account.myPlaces')}</span>
          </button>
        </div>
        <div className="flex shrink-0 items-end justify-start gap-0.5">
          {showCrm && (
            <button type="button" onClick={() => router.push(`/${locale}/crm`)} className={phoneItem} aria-label="CRM">
              {deskBox(<HouseMark variant="business" tone="light" className="h-[26px] w-[26px]" />)}
              {deskLabel('CRM')}
            </button>
          )}
          {showAccount && (
            <button type="button" onClick={() => router.push(`/${locale}/account-management`)} className={phoneItem} aria-label={t('account.manageAccounts')}>
              {deskBox(<HouseMark variant="gear" tone="light" className="h-[26px] w-[26px]" />)}
              {deskLabel(t('account.accountsShort'))}
            </button>
          )}
          {onAdd && (
            <button type="button" onClick={onAdd} className={phoneItem} aria-label={addLabel} aria-expanded={addOpen}>
              {deskBox(
                addOpen ? (
                  <Plus className="h-5 w-5 rotate-45 transition-transform duration-200" />
                ) : (
                  <HouseMark variant="plus" tone="light" className="h-6 w-6" />
                )
              )}
              {deskLabel(t('view.add'))}
            </button>
          )}
        </div>
      </nav>
    </div>
  );

  const toggleEl = (
    <>
      <div
        className={`transition-all duration-300 ease-out ${
          isHidden
            ? 'opacity-0 translate-y-4 pointer-events-none'
            : 'opacity-100 translate-y-0 pointer-events-auto'
        }`}
      >
        {phoneBar}
      </div>
      <div
        className={`fixed left-1/2 ${inCrm ? 'md:left-[calc(50%+8rem)]' : ''} -translate-x-1/2 z-50 bottom-[75px] hidden transition-all duration-300 ease-out md:block ${
          isHidden
            ? 'opacity-0 translate-y-4 pointer-events-none'
            : 'opacity-100 translate-y-0 pointer-events-auto'
        }`}
      >
        {deskBar}
      </div>
    </>
  );

  if (!portaled) return toggleEl;
  if (typeof document === 'undefined' || !mounted) return null;
  return createPortal(toggleEl, document.body);
}
