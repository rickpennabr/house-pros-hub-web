'use client';

import { preload } from 'react-dom';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/contexts/AuthContext';
import { useDirectoryChrome } from '@/contexts/DirectoryChromeContext';
import { isHubPro } from '@/components/pageslayout/ProAddChooser';
import { useBusinessProfileActive } from '@/components/pageslayout/HomeShortcutButton';
import BusinessListMobileBottomBar from '@/components/pageslayout/BusinessListMobileBottomBar';
import ViewToggle from '@/components/pageslayout/ViewToggle';
import BotFloatingButton from '@/components/pageslayout/BotFloatingButton';

/**
 * Directory navigation, rendered by the main shell (outside the page card).
 * The business list page waits on the directory query, then used to portal this bar
 * in after hydration, so ProBot appeared after the header and the cards.
 * Sitting here, the bar is in the first HTML with the header.
 */
export default function DirectoryBottomChrome() {
  preload('/hph-pro-bot-icon.webp', { as: 'image', fetchPriority: 'high' });
  preload('/pro-bot-solo.png', { as: 'image', fetchPriority: 'high' });
  const tCommon = useTranslations('common');
  const tJob = useTranslations('jobsite');
  const { isAuthenticated, roles, isLoading: authLoading } = useAuth();
  const isPro = isAuthenticated && isHubPro(roles as readonly string[]);
  const businessActive = useBusinessProfileActive();
  const { view, setView, addOpen, setAddOpen, setJobCamOpen } = useDirectoryChrome();
  const authPending = authLoading && !isAuthenticated;

  return (
    <>
      <div className="md:hidden">
        <BusinessListMobileBottomBar
          showProAdd={isPro}
          signedIn={isAuthenticated}
          authPending={authPending}
          addOpen={addOpen}
          onAdd={() => setAddOpen(true)}
          addLabel={tCommon('view.add')}
          onJobCamera={isPro ? () => setJobCamOpen(true) : undefined}
          jobCameraLabel={tJob('title')}
        />
      </div>
      <div className="hidden md:block">
        {isAuthenticated ? (
          <ViewToggle
            portaled={false}
            currentView={view}
            onViewChange={(next) => {
              if (next === 'card' || next === 'list') setView(next);
            }}
            onAdd={() => setAddOpen(true)}
            addLabel={tCommon('view.add')}
            addOpen={addOpen}
            showAddOnDesktop
            onJobCamera={isPro ? () => setJobCamOpen(true) : undefined}
            jobCameraLabel={tJob('title')}
            showAccount
            showCrm={isPro && businessActive}
          />
        ) : (
          <BusinessListMobileBottomBar desktop signedIn={false} authPending={authPending} />
        )}
      </div>
      <BotFloatingButton />
    </>
  );
}
