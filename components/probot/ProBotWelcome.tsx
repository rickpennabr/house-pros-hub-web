'use client';
import { useTranslations } from 'next-intl';
import { PROBOT_ASSETS } from '@/lib/constants/probot';
import type { ProBotCrmViewType } from './ProBotCrmViews';

/** A welcome button that starts a flow in the chat. */
export type ProBotWelcomeFlow = 'create_account' | 'free_estimate' | 'add_customer';

/**
 * ProBot's welcome greeting: the avatar (animated, then still), "Hi {name}" typing out, the tagline,
 * and "How do you want to start?". The animation state comes from useWelcomeAnimation.
 */
export function ProBotWelcomeGreeting({
  isContractor,
  showAdminInitialWelcome,
  welcomeShowStaticImage,
  welcomeGifStep,
  hiText,
  hiTypedLength,
  howDoYouWantToStartText,
  whereStartTypedLength,
}: {
  isContractor: boolean | undefined;
  showAdminInitialWelcome: boolean | undefined;
  welcomeShowStaticImage: boolean;
  welcomeGifStep: number;
  hiText: string;
  hiTypedLength: number;
  howDoYouWantToStartText: string;
  whereStartTypedLength: number;
}) {
  const t = useTranslations('probot');
  return (
    <>
      {!isContractor && (
        <div className="flex items-center justify-center w-24 h-24 rounded-lg bg-white shadow-sm overflow-hidden shrink-0 mb-4">
          {welcomeShowStaticImage || showAdminInitialWelcome ? (
            <img
              src="/pro-bot-solo.png"
              alt="ProBot"
              width={96}
              height={96}
              className="w-full h-full object-contain"
            />
          ) : (
            <img
              src={welcomeGifStep % 2 === 0 ? PROBOT_ASSETS.avatarWelcome : PROBOT_ASSETS.avatarWelcomeSecond}
              alt="ProBot"
              width={96}
              height={96}
              className="w-full h-full object-contain"
            />
          )}
        </div>
      )}
      <p className="text-lg text-gray-800 font-medium min-h-[1.75rem] shrink-0">
        {showAdminInitialWelcome ? hiText : hiText.slice(0, hiTypedLength)}
        {!showAdminInitialWelcome && hiTypedLength < hiText.length && (
          <span className="animate-pulse">|</span>
        )}
      </p>
      {!isContractor && (
        <>
          <p className="text-[1.95rem] md:text-[2.7rem] text-gray-700 mt-1 whitespace-nowrap">{t('welcomeToMyPage')}</p>
          {showAdminInitialWelcome ? (
            <>
              <p className="text-[1.95rem] md:text-[2.7rem] font-medium text-gray-800 mt-0.5">{t('letsConnect')}</p>
              <p className="text-[1.95rem] md:text-[2.7rem] font-medium text-gray-800 mt-0.5">{t('customerWithPros')}</p>
            </>
          ) : (
            <p className="text-[1.95rem] md:text-[2.7rem] font-medium text-gray-800 mt-0.5">{t('letsGetItDone')}</p>
          )}
        </>
      )}
      {!showAdminInitialWelcome && (
      <div className="flex justify-center w-full mt-4 mb-4 min-h-[1.5em] shrink-0">
        <div className="flex items-center justify-center gap-2">
          <div className="shrink-0 w-12 h-12 rounded-lg bg-white shadow-sm flex items-center justify-center overflow-hidden" aria-hidden>
            <img
              src={whereStartTypedLength < howDoYouWantToStartText.length ? PROBOT_ASSETS.avatarAnimated : PROBOT_ASSETS.avatar}
              alt=""
              width={48}
              height={48}
              className="w-full h-full object-contain"
            />
          </div>
          <p className="text-xl md:text-2xl font-bold text-gray-900 text-center whitespace-nowrap">
            {howDoYouWantToStartText.slice(0, whereStartTypedLength)}
            {whereStartTypedLength < howDoYouWantToStartText.length && (
              <span className="animate-pulse">|</span>
            )}
          </p>
        </div>
      </div>
      )}
    </>
  );
}

/**
 * The welcome choices: CRM shortcuts and Add customer for a pro; Get a free estimate for a signed-in
 * customer; Create account, Get a free estimate and (phones) Chat with a pro for a guest.
 */
export function ProBotWelcomeChoices({
  isContractor,
  isAuthenticated,
  showAdminInitialWelcome,
  onCrmView,
  onChoose,
  onChatWithPro,
}: {
  isContractor: boolean | undefined;
  isAuthenticated: boolean;
  showAdminInitialWelcome: boolean | undefined;
  onCrmView: (view: ProBotCrmViewType) => void;
  onChoose: (flow: ProBotWelcomeFlow) => void;
  /** Phones: open the contact list. Absent when there is no sidebar to open. */
  onChatWithPro?: () => void;
}) {
  const tBot = useTranslations('bot');
  return (
    <>
      {!showAdminInitialWelcome && (
      <div className={isContractor ? 'flex-1 min-h-0 overflow-y-auto overflow-x-hidden w-full flex flex-col items-center' : 'flex flex-wrap justify-center gap-2 mb-4'}>
        {isContractor ? (
          <div className="flex flex-wrap justify-center gap-2 mb-4 py-2 w-full" style={{ WebkitOverflowScrolling: 'touch' }}>
            <button
              type="button"
              onClick={() => onCrmView('calendar')}
              className="probot-sky-btn px-4 py-2.5 rounded-lg bg-white border-2 border-black text-sm font-medium text-gray-900 hover:bg-gray-50 transition-colors cursor-pointer"
            >
              {tBot('crmCalendar')}
            </button>
            <button
              type="button"
              onClick={() => onCrmView('customers')}
              className="probot-sky-btn px-4 py-2.5 rounded-lg bg-white border-2 border-black text-sm font-medium text-gray-900 hover:bg-gray-50 transition-colors cursor-pointer"
            >
              {tBot('crmCustomers')}
            </button>
            <button
              type="button"
              onClick={() => onCrmView('estimates')}
              className="probot-sky-btn px-4 py-2.5 rounded-lg bg-white border-2 border-black text-sm font-medium text-gray-900 hover:bg-gray-50 transition-colors cursor-pointer"
            >
              {tBot('crmEstimates')}
            </button>
            <button
              type="button"
              onClick={() => onCrmView('invoices')}
              className="probot-sky-btn px-4 py-2.5 rounded-lg bg-white border-2 border-black text-sm font-medium text-gray-900 hover:bg-gray-50 transition-colors cursor-pointer"
            >
              {tBot('crmInvoices')}
            </button>
            <button
              type="button"
              onClick={() => onCrmView('projects')}
              className="probot-sky-btn px-4 py-2.5 rounded-lg bg-white border-2 border-black text-sm font-medium text-gray-900 hover:bg-gray-50 transition-colors cursor-pointer"
            >
              {tBot('crmProjects')}
            </button>
            <button
              type="button"
              onClick={() => onCrmView('expenses')}
              className="probot-sky-btn px-4 py-2.5 rounded-lg bg-white border-2 border-black text-sm font-medium text-gray-900 hover:bg-gray-50 transition-colors cursor-pointer"
            >
              {tBot('crmExpenses')}
            </button>
            <button
              type="button"
              onClick={() => onCrmView('add_task')}
              className="probot-sky-btn px-4 py-2.5 rounded-lg bg-white border-2 border-black text-sm font-medium text-gray-900 hover:bg-gray-50 transition-colors cursor-pointer"
            >
              {tBot('addTask')}
            </button>
            <button
              type="button"
              onClick={() => onChoose('add_customer')}
              className="probot-sky-btn px-4 py-2.5 rounded-lg bg-white border-2 border-black text-sm font-medium text-gray-900 hover:bg-gray-50 transition-colors cursor-pointer"
            >
              {tBot('addCustomer')}
            </button>
          </div>
        ) : isAuthenticated ? (
          <button
            type="button"
            onClick={() => onChoose('free_estimate')}
            className="probot-sky-btn px-4 py-2.5 rounded-lg bg-white border-2 border-black text-sm font-medium text-gray-900 hover:bg-gray-50 transition-colors cursor-pointer"
          >
            {tBot('getFreeEstimate')}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onChoose('create_account')}
              className="probot-sky-btn px-4 py-2.5 rounded-lg bg-white border-2 border-black text-sm font-medium text-gray-900 hover:bg-gray-50 transition-colors cursor-pointer"
            >
              {tBot('createAccount')}
            </button>
            <button
              type="button"
              onClick={() => onChoose('free_estimate')}
              className="probot-sky-btn px-4 py-2.5 rounded-lg bg-white border-2 border-black text-sm font-medium text-gray-900 hover:bg-gray-50 transition-colors cursor-pointer"
            >
              {tBot('getFreeEstimate')}
            </button>
            {onChatWithPro && (
              <button
                type="button"
                onClick={onChatWithPro}
                className="probot-sky-btn md:hidden px-4 py-2.5 rounded-lg bg-white border-2 border-black text-sm font-medium text-black hover:bg-gray-50 transition-colors cursor-pointer"
              >
                {tBot('chatWithAPro')}
              </button>
            )}
          </>
        )}
      </div>
      )}
    </>
  );
}
