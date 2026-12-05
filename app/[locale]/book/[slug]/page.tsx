'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useLocale } from 'next-intl';
import { useAuth } from '@/contexts/AuthContext';
import { createLocalePath } from '@/lib/redirect';
import { useTranslations } from 'next-intl';
import BusinessDetailsHeader from '@/components/businessdetails/BusinessDetailsHeader';
import ProEstimateBookingFlow from '@/components/probot/ProEstimateBookingFlow';
import type { CatalogService } from '@/lib/booking/catalogService';

interface BookBusiness {
  id: string;
  businessName: string;
  logo?: string;
  contractorType?: string;
}

/**
 * Header and frame of the booking page. Declared outside the page: a component made inside render
 * is a new type on every render, so React threw away and rebuilt the whole booking flow (and fetched
 * its services again) each time the page re-rendered, such as when sign-in finished loading.
 */
function BookPageLayout({
  business,
  subtitle,
  children,
}: {
  business: BookBusiness;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="w-full min-h-screen bg-white">
      <BusinessDetailsHeader logo={business.logo} businessName={business.businessName} contractorType={subtitle} />
      <div className="w-full border-b-2 border-black bg-white px-2 py-2 md:p-2">{children}</div>
    </div>
  );
}

/** Shown while the business and its services load: the frame of the page, not a blank screen. */
function BookPageSkeleton() {
  return (
    <div className="w-full min-h-screen bg-white" aria-busy="true" aria-label="Loading">
      <div className="flex items-center gap-3 border-b-2 border-black p-4">
        <div className="h-14 w-14 animate-pulse rounded-lg bg-gray-200" />
        <div className="flex-1 space-y-2">
          <div className="h-5 w-48 animate-pulse rounded-md bg-gray-200" />
          <div className="h-4 w-32 animate-pulse rounded-md bg-gray-100" />
        </div>
      </div>
      <div className="px-2 py-4">
        <div className="mb-4 h-3 w-full animate-pulse rounded-full bg-gray-100" />
        <div className="mb-3 h-5 w-56 animate-pulse rounded-md bg-gray-200" />
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="h-24 animate-pulse rounded-lg border-2 border-gray-200 bg-gray-50" />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function BookBySlugPage() {
  const params = useParams();
  const router = useRouter();
  const locale = useLocale();
  const slug = typeof params.slug === 'string' ? params.slug : '';
  const searchParams = useSearchParams();
  const initialServiceId = searchParams.get('service');
  const resumeConfirm = searchParams.get('step') === 'confirm';
  const { isAuthenticated, user } = useAuth();
  const t = useTranslations('probot.booking');
  const [business, setBusiness] = useState<BookBusiness | null>(null);
  const [services, setServices] = useState<CatalogService[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bookingEnabled, setBookingEnabled] = useState(false);
  const [ownerUserId, setOwnerUserId] = useState<string | null>(null);
  const [businessEmail, setBusinessEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) {
      setLoading(false);
      setError('Invalid link');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        // The business and its services load at the same time (the services route takes the slug too),
        // instead of the services waiting for the business and then for the booking flow to mount.
        const [res, servicesRes] = await Promise.all([
          fetch(`/api/businesses/${encodeURIComponent(slug)}`, { credentials: 'include' }),
          fetch(`/api/businesses/${encodeURIComponent(slug)}/services`, { credentials: 'include' }).catch(() => null),
        ]);
        const [data, servicesData] = await Promise.all([
          res.json().catch(() => ({})),
          servicesRes?.ok ? servicesRes.json().catch(() => null) : Promise.resolve(null),
        ]);
        if (cancelled) return;
        if (!res.ok) {
          setError(data.error || 'Business not found');
          setBusiness(null);
          return;
        }
        const payload = data as {
          business?: {
            id?: string;
            businessName?: string;
            logo?: string;
            contractorType?: string;
            userId?: string;
            email?: string;
          };
          bookingSettings?: { enabled?: boolean };
        };
        const b = payload.business;
        if (!b?.id || !b?.businessName) {
          setError('Business not found');
          setBusiness(null);
          return;
        }
        setBookingEnabled(payload.bookingSettings?.enabled === true);
        setOwnerUserId(b.userId ?? null);
        setBusinessEmail(b.email?.trim().toLowerCase() || null);
        const list = (servicesData as { services?: CatalogService[] } | null)?.services;
        // Customers only ever get shown services; the owner's copy marks hidden ones, which the flow drops.
        setServices(Array.isArray(list) ? list : null);
        setBusiness({
          id: b.id,
          businessName: b.businessName,
          logo: b.logo,
          contractorType: b.contractorType,
        });
        setError(null);
      } catch {
        if (!cancelled) {
          setError('Failed to load');
          setBusiness(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  // Sign-in is not waited for: customers can pick a service and a time while it loads. It matters only
  // for the owner notice below and on the confirm step, which reads it when the customer gets there.
  if (loading) return <BookPageSkeleton />;

  if (error && !business) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="text-center">
          <h1 className="text-xl font-semibold text-gray-900 mb-2">Booking unavailable</h1>
          <p className="text-gray-600">{error}</p>
        </div>
      </div>
    );
  }

  if (!business) return null;

  if (!bookingEnabled) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="max-w-md text-center">
          <h1 className="text-xl font-semibold text-gray-900 mb-2">{t('notAccepting')}</h1>
          <p className="text-gray-600 mb-4">{t('appointmentNote')}</p>
          <Link href={`/${locale}/estimate`} className="inline-flex rounded-lg border-2 border-black bg-black px-4 py-2 text-sm font-medium text-white">
            {t('freeEstimateLink')}
          </Link>
        </div>
      </div>
    );
  }

  const signedInEmail = user?.email?.trim().toLowerCase() || '';
  const ownsThisBusiness =
    !!user &&
    ((ownerUserId !== null && user.id === ownerUserId) ||
      (businessEmail !== null && signedInEmail === businessEmail));

  if (ownsThisBusiness) {
    return (
      <BookPageLayout business={business} subtitle={t('bookSubtitle')}>
        <p className="text-sm text-gray-800">{t('ownService')}</p>
      </BookPageLayout>
    );
  }

  const bookingReturnPath = createLocalePath(locale as 'en' | 'es' | 'pt', `/book/${slug}?step=confirm`);

  return (
    <BookPageLayout business={business} subtitle={t('bookSubtitle')}>
      <ProEstimateBookingFlow
        businessId={business.id}
        businessName={business.businessName}
        isAuthenticated={!!isAuthenticated}
        initialServiceId={initialServiceId}
        resumeConfirm={resumeConfirm}
        initialServices={services}
        bookingReturnPath={bookingReturnPath}
        onSuccess={() => router.push(createLocalePath(locale as 'en' | 'es' | 'pt', '/'))}
        onCancel={() => {
          router.push(createLocalePath(locale as 'en' | 'es' | 'pt', `/business/${slug}`));
        }}
      />
    </BookPageLayout>
  );
}
