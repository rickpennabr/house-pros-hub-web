'use client';
/** Quick FIX page parts: the contact fields and their masks, the photo and video tiles, and the thank-you card. */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Play, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import AddressAutocomplete, { type AddressData } from '@/components/AddressAutocomplete';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { formatPhoneNumber } from '@/lib/utils/phoneFormat';

export const CONTACT_FIELDS = ['firstName', 'lastName', 'email', 'phone', 'streetAddress', 'city', 'state', 'zipCode'] as const;

export type ContactField = (typeof CONTACT_FIELDS)[number];

/** ZIP is 5 digits, or 5 plus 4. Letters and extra digits are dropped. */
export function maskZip(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 9);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

/** State is a 2-letter code. */
export function maskState(value: string): string {
  return value.replace(/[^a-zA-Z]/g, '').slice(0, 2).toUpperCase();
}

export interface LocalPhoto {
  key: string;
  name: string;
  file: File | null;
  driveId: string | null;
  previewUrl: string | null;
}

export function RepairSentThanks({ name, thanks, soon }: { name: string; thanks: string; soon: string }) {
  const [src, setSrc] = useState('/pro-bot-solo.gif');
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-3 py-8 text-center" role="status">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        width={176}
        height={176}
        className="h-40 w-40 object-contain md:h-44 md:w-44"
        onError={() => setSrc('/pro-bot-solo.png')}
      />
      <p className="mt-4 text-xl font-medium leading-snug text-black md:text-2xl">{thanks}</p>
      {name ? <p className="mt-1 text-3xl font-bold leading-tight text-black md:text-4xl">{name}</p> : null}
      <p className="mt-5 max-w-xs text-lg font-black uppercase leading-tight tracking-wide text-black md:max-w-sm md:text-xl">
        {soon}
      </p>
    </div>
  );
}

export function isRepairVideo(photo: LocalPhoto): boolean {
  if (photo.file?.type.startsWith('video/')) return true;
  return /\.(mp4|webm|mov|m4v|3gp)$/i.test(photo.name);
}

/** A recorded file often has a blank first frame, so the tile stays white until we seek. */
export function frameTime(duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return 0.1;
  return Math.min(0.5, Math.max(0.1, duration * 0.1));
}

export function RepairVideoTile({ url, name }: { url: string; name: string }) {
  const t = useTranslations('procam');
  const videoRef = useRef<HTMLVideoElement>(null);
  const [poster, setPoster] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [unplayable, setUnplayable] = useState(false);

  const showFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) return;
    try {
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      setPoster(canvas.toDataURL('image/jpeg', 0.85));
    } catch {
      // A cross-origin clip can refuse a still. The video element still shows the frame.
    }
  };

  const seekToFrame = () => {
    const video = videoRef.current;
    if (!video) return;
    const target = frameTime(video.duration);
    if (Math.abs(video.currentTime - target) < 0.05 && video.videoWidth) {
      showFrame();
      return;
    }
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked);
      showFrame();
    };
    video.addEventListener('seeked', onSeeked);
    try {
      video.currentTime = target;
    } catch {
      showFrame();
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <video
        ref={videoRef}
        src={url}
        muted
        playsInline
        preload="auto"
        className="absolute inset-0 h-full w-full object-cover"
        onLoadedData={seekToFrame}
        onError={() => setUnplayable(true)}
      />
      {poster ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={poster} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
      ) : null}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="absolute inset-0 flex items-center justify-center"
        aria-label={t('playVideo', { name })}
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-black/75 text-white">
          <Play className="h-5 w-5 fill-white" />
        </span>
      </button>
      {open
        ? createPortal(
            <div
              className="fixed inset-0 z-[400] flex items-center justify-center bg-black/90 p-4"
              onClick={() => setOpen(false)}
            >
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-lg bg-white text-black"
                aria-label={t('closeVideo')}
              >
                <X className="h-5 w-5" />
              </button>
              {unplayable ? (
                <p className="max-w-sm text-center text-base text-white">{t('videoUnsupported')}</p>
              ) : (
                <video
                  src={url}
                  controls
                  autoPlay
                  playsInline
                  className="max-h-[85vh] max-w-full"
                  onClick={(event) => event.stopPropagation()}
                  onError={() => setUnplayable(true)}
                />
              )}
            </div>,
            document.body
          )
        : null}
    </>
  );
}

export function PhotoGrid({ photos, onRemove, removeLabel }: { photos: LocalPhoto[]; onRemove: (key: string) => void; removeLabel: string }) {
  if (photos.length === 0) return null;
  return (
    <div className={photos.length === 1 ? 'w-48 max-w-full' : 'grid grid-cols-3 gap-3'}>
      {photos.map((photo) => (
        <div key={photo.key} className="min-w-0">
          <div className="relative aspect-square overflow-hidden rounded-lg border-2 border-black bg-black">
            {photo.previewUrl && isRepairVideo(photo) ? (
              <RepairVideoTile url={photo.previewUrl} name={photo.name} />
            ) : photo.previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo.previewUrl} alt={photo.name} className="absolute inset-0 h-full w-full object-cover" />
            ) : null}
          </div>
          <button type="button" className="mt-1 cursor-pointer text-xs underline" onClick={() => onRemove(photo.key)}>
            {removeLabel}
          </button>
        </div>
      ))}
    </div>
  );
}

export interface ContactFieldsProps {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  streetAddress: string;
  apartment: string;
  city: string;
  state: string;
  zipCode: string;
  errors: Partial<Record<ContactField, string>>;
  onClear: (field: ContactField) => void;
  onFirstName: (value: string) => void;
  onLastName: (value: string) => void;
  onEmail: (value: string) => void;
  onPhone: (value: string) => void;
  onStreet: (value: string) => void;
  onApartment: (value: string) => void;
  onCity: (value: string) => void;
  onState: (value: string) => void;
  onZip: (value: string) => void;
}

export function ContactFields(props: ContactFieldsProps) {
  const tFields = useTranslations('estimate.fields');
  const invalid = (field: ContactField) => (props.errors[field] ? true : undefined);

  return (
    <div className="grid grid-cols-2 gap-3">
      <FormField label={tFields('firstNameLabel')} required error={props.errors.firstName}>
        <Input
          value={props.firstName}
          onChange={(event) => {
            props.onFirstName(event.target.value);
            props.onClear('firstName');
          }}
          placeholder={tFields('firstNamePlaceholder')}
          autoComplete="given-name"
          error={props.errors.firstName}
          aria-invalid={invalid('firstName')}
        />
      </FormField>
      <FormField label={tFields('lastNameLabel')} required error={props.errors.lastName}>
        <Input
          value={props.lastName}
          onChange={(event) => {
            props.onLastName(event.target.value);
            props.onClear('lastName');
          }}
          placeholder={tFields('lastNamePlaceholder')}
          autoComplete="family-name"
          error={props.errors.lastName}
          aria-invalid={invalid('lastName')}
        />
      </FormField>
      <FormField label={tFields('emailLabel')} required error={props.errors.email}>
        <Input
          value={props.email}
          onChange={(event) => {
            props.onEmail(event.target.value.replace(/\s/g, ''));
            props.onClear('email');
          }}
          type="email"
          inputMode="email"
          placeholder={tFields('emailPlaceholder')}
          autoComplete="email"
          error={props.errors.email}
          aria-invalid={invalid('email')}
        />
      </FormField>
      <FormField label={tFields('phoneLabel')} required error={props.errors.phone}>
        <Input
          value={formatPhoneNumber(props.phone)}
          onChange={(event) => {
            props.onPhone(formatPhoneNumber(event.target.value));
            props.onClear('phone');
          }}
          type="tel"
          inputMode="tel"
          maxLength={14}
          placeholder={tFields('phonePlaceholder')}
          autoComplete="tel"
          error={props.errors.phone}
          aria-invalid={invalid('phone')}
        />
      </FormField>
      <FormField className="col-span-2" label={tFields('streetAddressLabel')} required error={props.errors.streetAddress}>
        <AddressAutocomplete
          id="quick-repair-street"
          value={props.streetAddress}
          onChange={(value) => {
            props.onStreet(value);
            props.onClear('streetAddress');
          }}
          onAddressSelect={(addr: AddressData) => {
            props.onStreet(addr.streetAddress);
            props.onClear('streetAddress');
            if (addr.apartment) props.onApartment(addr.apartment);
            if (addr.city) {
              props.onCity(addr.city);
              props.onClear('city');
            }
            if (addr.state) {
              props.onState(maskState(addr.state));
              props.onClear('state');
            }
            if (addr.zipCode) {
              props.onZip(maskZip(addr.zipCode));
              props.onClear('zipCode');
            }
          }}
          placeholder={tFields('streetAddressPlaceholder')}
          error={props.errors.streetAddress}
          required
        />
      </FormField>
      <FormField className="col-span-2" label={tFields('apartmentLabel')}>
        <Input
          value={props.apartment}
          onChange={(event) => props.onApartment(event.target.value)}
          placeholder={tFields('apartmentPlaceholder')}
          autoComplete="address-line2"
        />
      </FormField>
      <div className="col-span-2 grid grid-cols-2 gap-3 md:grid-cols-3">
        <FormField label={tFields('cityLabel')} required error={props.errors.city}>
          <Input
            value={props.city}
            onChange={(event) => {
              props.onCity(event.target.value);
              props.onClear('city');
            }}
            placeholder={tFields('cityPlaceholder')}
            autoComplete="address-level2"
            error={props.errors.city}
            aria-invalid={invalid('city')}
          />
        </FormField>
        <FormField label={tFields('stateLabel')} required error={props.errors.state}>
          <Input
            value={props.state}
          onChange={(event) => {
            props.onState(maskState(event.target.value));
            props.onClear('state');
          }}
            placeholder={tFields('statePlaceholder')}
            autoComplete="address-level1"
            maxLength={2}
            error={props.errors.state}
            aria-invalid={invalid('state')}
          />
        </FormField>
        <FormField label={tFields('zipCodeLabel')} required error={props.errors.zipCode}>
          <Input
            value={props.zipCode}
          onChange={(event) => {
            props.onZip(maskZip(event.target.value));
            props.onClear('zipCode');
          }}
          placeholder={tFields('zipCodePlaceholder')}
          autoComplete="postal-code"
          inputMode="numeric"
          maxLength={10}
            error={props.errors.zipCode}
            aria-invalid={invalid('zipCode')}
          />
        </FormField>
      </div>
    </div>
  );
}
