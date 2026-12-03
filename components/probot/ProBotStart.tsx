'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { PROBOT_ASSETS } from '@/lib/constants/probot';

export type ProBotStartCrmButton = {
  id: string;
  label: string;
  onClick: () => void;
};

/**
 * A new ProBot chat: GIF, greeting and option boxes up top; Ask ProBot lower, as before.
 * The first message moves the input down.
 */
export function ProBotStart({
  firstName,
  crmButtons,
  children,
}: {
  firstName: string;
  /** Shortcuts under the greeting: CRM screens on a business profile, homeowner actions on a personal one. */
  crmButtons?: ProBotStartCrmButton[];
  /** The message input. */
  children: ReactNode;
}) {
  const name = firstName.trim();
  const [gifStep, setGifStep] = useState(0);
  const [showStatic, setShowStatic] = useState(false);

  useEffect(() => {
    if (showStatic) return;
    const timer = window.setTimeout(() => {
      if (gifStep < 3) setGifStep((step) => step + 1);
      else setShowStatic(true);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [gifStep, showStatic]);

  return (
    <div className="relative flex min-h-0 w-full flex-1 flex-col items-center overflow-hidden bg-[#f8f9fb] px-4 pb-10 pt-[130px]">
      {/* Every color across the top, under the header, moving like a windy day (styles in globals.css). */}
      <div aria-hidden className="probot-wind pointer-events-none absolute inset-x-0 top-0 z-0 h-[280px] overflow-hidden">
        <div className="probot-start-rainbow" />
        <div className="probot-wind-streak probot-wind-streak-1" />
        <div className="probot-wind-streak probot-wind-streak-2" />
        <div className="probot-wind-streak probot-wind-streak-3" />
      </div>

      {/* No z-index here or on the tile: a z-index would cut the GIF's blend off from the page behind it. Coming after the band in the page keeps this on top. */}
      <div className="relative flex w-full max-w-2xl shrink-0 flex-col items-center">
        <div className="relative mb-4 flex h-24 w-24 shrink-0 items-center justify-center">
          {showStatic ? (
            <img src="/pro-bot-solo.png" alt="ProBot" width={96} height={96} className="h-full w-full object-contain" />
          ) : (
            <img
              src={gifStep % 2 === 0 ? PROBOT_ASSETS.avatarWelcome : PROBOT_ASSETS.avatarWelcomeSecond}
              alt="ProBot"
              width={96}
              height={96}
              // The waving GIFs have an off-white background: multiply drops it, so only ProBot shows.
              className="h-full w-full object-contain mix-blend-multiply"
            />
          )}
        </div>

        <h2 className="mb-4 text-center text-2xl font-normal text-gray-900 sm:text-3xl">
          {name ? `Hi ${name}, where should we start?` : 'Where should we start?'}
        </h2>

        {crmButtons && crmButtons.length > 0 ? (
          <div className="mb-[100px] flex w-full max-w-xl flex-wrap justify-center gap-2">
            {crmButtons.map((button) => (
              <button
                key={button.id}
                type="button"
                onClick={button.onClick}
                className="probot-sky-btn cursor-pointer rounded-lg border-2 border-black bg-white px-4 py-2.5 text-sm font-medium text-gray-900 transition-colors hover:bg-gray-50"
              >
                {button.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="mb-[100px]" />
        )}

        {/* Ask ProBot: 100px under the option boxes. */}
        <div className="w-full rounded-lg shadow-[0_8px_40px_rgba(59,130,246,0.18)]">{children}</div>
      </div>
    </div>
  );
}
