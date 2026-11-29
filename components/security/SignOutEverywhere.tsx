'use client';

import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { SimpleConfirmDialog } from '@/components/ui/SimpleConfirmDialog';
import { createClient } from '@/lib/supabase/client';
import { signOutSession } from '@/lib/auth/signOutSession';

/**
 * Settings > Privacy: end every sign-in on every phone and computer (lost phone, shared computer,
 * someone may know the password). This device signs out too and goes to the sign-in page.
 */
export function SignOutEverywhere() {
  const t = useTranslations('security.signOutEverywhere');
  const locale = useLocale();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      await signOutSession(createClient(), { everywhere: true });
    } finally {
      // A full page load drops anything the app still holds for this account.
      window.location.assign(`/${locale}/signin?session=signed_out_everywhere`);
    }
  };

  return (
    <div className="flex flex-col gap-2 rounded-lg px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="font-medium text-black">{t('title')}</p>
        <p className="text-xs text-gray-600">{t('body')}</p>
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border-2 border-black"
        onClick={() => setConfirming(true)}
        disabled={busy}
      >
        <LogOut className="h-4 w-4" aria-hidden />
        {t('button')}
      </Button>
      <SimpleConfirmDialog
        isOpen={confirming}
        title={t('confirmTitle')}
        message={t('confirmBody')}
        confirmLabel={t('button')}
        cancelLabel={t('cancel')}
        busy={busy}
        onConfirm={() => void run()}
        onClose={() => {
          if (!busy) setConfirming(false);
        }}
      />
    </div>
  );
}
