/** Estimate appointment emails (booked, reminder, changed, cancelled). Server only. */
import { calendarEmailButtons, icsUrlFromManageUrl, visitCalendarDescription, visitCalendarTitle } from '@/lib/booking/calendarLinks';
import { brandedEmail, hubEmailBrand } from '@/lib/email/branded-layout';

/** ProEstimate booking confirmation email data */
export interface ProEstimateBookingEmailData {
  businessName: string;
  /** Customer display name (first + last or "Guest") */
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  /** Formatted date and time, e.g. "Friday, March 13, 2026 at 2:00 PM" */
  slotDisplay: string;
  slotStartAt: string;
  slotEndAt: string;
  /** Catalog service chosen for this visit, when the customer picked one. */
  serviceName?: string | null;
  /** Customer manage page. Shown on the customer email only. */
  manageUrl?: string | null;
  locationAddress?: string | null;
  visitNote?: string | null;
  /** When set, the email includes a calendar file for this visit. */
  bookingId?: string | null;
  calendarMethod?: 'PUBLISH' | 'CANCEL';
  calendarSequence?: number;
}

/** Translations for ProEstimate booking emails */
export interface ProEstimateBookingEmailTranslations {
  subjectCustomer: string;
  subjectPro: string;
  greetingCustomer: string;
  greetingPro: string;
  bodyCustomer: string;
  bodyPro: string;
  detailsLabel: string;
  dateTimeLabel: string;
  withLabel: string;
  serviceLabel?: string;
  locationLabel?: string;
  noteLabel?: string;
  manageLabel?: string;
  policyNote?: string;
  addToCalendar?: string;
  googleCalendar?: string;
  outlookCalendar?: string;
  otherCalendar?: string;
  lang?: string;
  footer: { companyName: string; contactInfo: string };
}

/**
 * Generate HTML for ProEstimate booking confirmation (customer or pro).
 */
export function generateProEstimateBookingEmail(
  data: ProEstimateBookingEmailData,
  translations: ProEstimateBookingEmailTranslations,
  recipient: 'customer' | 'pro'
): string {
  const isPro = recipient === 'pro';
  const subject = isPro ? translations.subjectPro : translations.subjectCustomer;
  const greeting = isPro ? translations.greetingPro : translations.greetingCustomer;
  const body = isPro ? translations.bodyPro : translations.bodyCustomer;
  const withWho = isPro
    ? `${data.customerName} (${data.customerEmail}${data.customerPhone ? `, ${data.customerPhone}` : ''})`
    : data.businessName;

  // Calendar buttons are built (and escaped) by calendarEmailButtons.
  const calendar = calendarEmailButtons({
    title: visitCalendarTitle(data.businessName, data.serviceName),
    description: visitCalendarDescription([
      isPro ? data.customerName : data.businessName,
      data.visitNote,
      data.manageUrl,
    ]),
    location: data.locationAddress ?? '',
    startAt: data.slotStartAt,
    endAt: data.slotEndAt,
    icsUrl: icsUrlFromManageUrl(data.manageUrl),
    cancelled: data.calendarMethod === 'CANCEL',
    labels: {
      addToCalendar: translations.addToCalendar ?? 'Add it to your calendar',
      googleCalendar: translations.googleCalendar ?? 'Google Calendar',
      outlookCalendar: translations.outlookCalendar ?? 'Outlook',
      otherCalendar: translations.otherCalendar ?? 'Apple and other calendars',
    },
  });

  return brandedEmail({
    brand: hubEmailBrand(),
    heading: subject,
    subheading: data.slotDisplay,
    preheader: `${data.slotDisplay} · ${withWho}`,
    paragraphs: [greeting, body],
    details: [
      ...(data.serviceName ? [{ label: translations.serviceLabel ?? 'Service', value: data.serviceName }] : []),
      { label: translations.dateTimeLabel, value: data.slotDisplay, strong: true },
      ...(data.locationAddress ? [{ label: translations.locationLabel ?? 'Address', value: data.locationAddress }] : []),
      ...(data.visitNote ? [{ label: translations.noteLabel ?? 'Note', value: data.visitNote }] : []),
      { label: translations.withLabel, value: withWho },
    ],
    bodyHtml: calendar,
    button: !isPro && data.manageUrl ? { label: translations.manageLabel ?? 'Manage appointment', url: data.manageUrl } : null,
    finePrint: [!isPro ? translations.policyNote : null, translations.footer.contactInfo].filter(Boolean).join(' '),
  });
}
