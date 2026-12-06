'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import type { ClashingBooking } from '@/lib/booking/timeOffClash';

/**
 * Shown when new time off covers appointments customers already booked (the API answered 409
 * bookings_in_time_off). Time off only stops new bookings, so the pro sees who keeps a visit there
 * and chooses to block anyway or go back.
 */
export function TimeOffClashNotice({
  bookings,
  busy = false,
  onConfirm,
  onCancel,
}: {
  bookings: ClashingBooking[];
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations('proCalendar');
  const locale = useLocale();
  return (
    <div className="space-y-3 text-sm">
      <p>{t('clashHelp')}</p>
      <ul className="space-y-1">
        {bookings.map((booking) => (
          <li key={booking.id} className="rounded-lg border-2 border-emerald-700 bg-emerald-50 px-3 py-2">
            <span className="block font-medium">{booking.name}</span>
            <span className="block text-xs text-gray-700">
              {new Date(booking.startAt).toLocaleString(locale, {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
                timeZone: booking.timezone,
              })}
              {booking.serviceName ? ` · ${booking.serviceName}` : ''}
            </span>
          </li>
        ))}
      </ul>
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="secondary" onClick={onCancel} disabled={busy}>
          {t('clashGoBack')}
        </Button>
        <Button type="button" size="sm" variant="primary" onClick={onConfirm} disabled={busy}>
          {t('clashBlockAnyway')}
        </Button>
      </div>
    </div>
  );
}
