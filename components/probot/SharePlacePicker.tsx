'use client';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Home as HomeIcon, Loader2 } from 'lucide-react';
import Modal from '@/components/ui/Modal';

/** One of the customer's My Places, as /api/places lists it. */
export type SharePlaceOption = {
  id: string;
  name: string;
  street: string | null;
  city: string | null;
  state: string | null;
  zipCode: string | null;
  photoUrl: string | null;
};

export const sharePlaceAddress = (place: SharePlaceOption) =>
  [place.street, [place.city, place.state].filter(Boolean).join(', '), place.zipCode].filter(Boolean).join(' ');

/** A customer chatting with a pro picks one of their My Places to send. The caller loads the list. */
export function SharePlacePicker({
  isOpen,
  onClose,
  places,
  error,
  disabled,
  onPick,
}: {
  isOpen: boolean;
  onClose: () => void;
  /** Null while loading. */
  places: SharePlaceOption[] | null;
  error: string | null;
  disabled: boolean;
  onPick: (place: SharePlaceOption) => void;
}) {
  const t = useTranslations('probot');
  const locale = useLocale();
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('sharePlaceTitle')}
      showHeader
      maxWidth="md"
      contentClassName="max-h-[70vh] overflow-y-auto p-3"
    >
      {error ? (
        <p className="p-2 text-sm text-red-600">{error}</p>
      ) : places === null ? (
        <div className="flex justify-center p-6">
          <Loader2 className="h-6 w-6 animate-spin text-gray-400" aria-label={t('sharePlaceLoading')} />
        </div>
      ) : places.length === 0 ? (
        <div className="p-3 text-center">
          <p className="text-sm text-gray-600">{t('sharePlaceEmpty')}</p>
          <Link
            href={`/${locale}/myplaces`}
            className="mt-3 inline-flex h-10 items-center justify-center rounded-lg bg-black px-4 text-sm font-medium text-white"
          >
            {t('sharePlaceAdd')}
          </Link>
        </div>
      ) : (
        <ul className="space-y-2">
          {places.map((place) => (
            <li key={place.id}>
              <button
                type="button"
                onClick={() => onPick(place)}
                disabled={disabled}
                className="flex w-full items-center gap-3 rounded-lg border-2 border-black p-2 text-left hover:bg-gray-50 disabled:opacity-60"
              >
                <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-100">
                  {place.photoUrl ? (
                    <img src={place.photoUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <HomeIcon className="h-6 w-6 text-gray-400" aria-hidden />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-gray-900">{place.name}</span>
                  <span className="block truncate text-xs text-gray-500">{sharePlaceAddress(place)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
