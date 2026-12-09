'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/contexts/AuthContext';
import { CustomerAddModal, isHubPro, ProAddModal } from '@/components/pageslayout/ProAddChooser';
import { useBusinessProfileActive } from '@/components/pageslayout/HomeShortcutButton';
import BusinessListMobileBottomBar from '@/components/pageslayout/BusinessListMobileBottomBar';
import { JobSiteCamera } from '@/components/media/JobSiteCamera';
import ViewToggle from '@/components/pageslayout/ViewToggle';

/**
 * The home page's bottom bar on Account management, with Home where Accounts would be (this page is
 * the Accounts target). Phones: the full-width bar. PC: the same floating bar as the home page.
 * Add and Job cam open the same menu and camera as on the home page.
 */
export function AccountBottomBar() {
  const tCommon = useTranslations('common');
  const tJob = useTranslations('jobsite');
  const { isAuthenticated, roles, isLoading } = useAuth();
  const isPro = isAuthenticated && isHubPro(roles as readonly string[]);
  const businessActive = useBusinessProfileActive();
  const [addOpen, setAddOpen] = useState(false);
  const [jobCamOpen, setJobCamOpen] = useState(false);

  return (
    <>
      <div className="md:hidden">
        <BusinessListMobileBottomBar
          showProAdd={isPro}
          signedIn={isAuthenticated}
          authPending={isLoading && !isAuthenticated}
          addOpen={addOpen}
          onAdd={() => setAddOpen(true)}
          addLabel={tCommon('view.add')}
          onJobCamera={isPro ? () => setJobCamOpen(true) : undefined}
          jobCameraLabel={tJob('title')}
          fourthHome
        />
      </div>
      {isAuthenticated ? (
        <div className="hidden md:block">
          <ViewToggle
            portaled={false}
            currentView="card"
            onViewChange={() => undefined}
            views={[]}
            hideBackgroundToggle
            onAdd={() => setAddOpen(true)}
            addLabel={tCommon('view.add')}
            addOpen={addOpen}
            showAddOnDesktop
            onJobCamera={isPro ? () => setJobCamOpen(true) : undefined}
            jobCameraLabel={tJob('title')}
            showAccount
            accountHome
            showCrm={isPro && businessActive}
          />
        </div>
      ) : null}
      {isPro && businessActive && <ProAddModal isOpen={addOpen} onClose={() => setAddOpen(false)} />}
      {isAuthenticated && !(isPro && businessActive) && (
        <CustomerAddModal isOpen={addOpen} onClose={() => setAddOpen(false)} />
      )}
      {isPro && <JobSiteCamera open={jobCamOpen} onClose={() => setJobCamOpen(false)} />}
    </>
  );
}
