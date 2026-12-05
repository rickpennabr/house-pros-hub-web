'use client';

import Link from 'next/link';
import { Calendar } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useOpenProBooking } from '@/components/businessdetails/ProBookingContext';

interface MakeAppointmentCardProps {
  href: string;
}

const CLASS_NAME =
  'inline-flex h-10 items-center gap-2 rounded-lg border-2 border-black bg-black px-3 text-sm font-semibold text-white transition-colors hover:bg-gray-900';

/**
 * Compact action at the bottom right of Contact, Hours, Links, and About.
 * On the business profile it opens the ProBooking tab; elsewhere it links to the booking page.
 */
export default function MakeAppointmentCard({ href }: MakeAppointmentCardProps) {
  const t = useTranslations('businessServices');
  const openBooking = useOpenProBooking();
  const content = (
    <>
      <Calendar className="h-4 w-4" />
      {t('makeAppointment')}
    </>
  );

  if (openBooking) {
    return (
      <button type="button" onClick={() => openBooking()} className={CLASS_NAME}>
        {content}
      </button>
    );
  }
  return (
    <Link href={href} className={CLASS_NAME}>
      {content}
    </Link>
  );
}
