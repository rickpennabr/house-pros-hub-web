/** Estimate appointment emails (booked, reminder, changed, cancelled). Server only. */
import { calendarEmailButtons, icsUrlFromManageUrl, visitCalendarDescription, visitCalendarTitle } from '@/lib/booking/calendarLinks';
import { escapeHtml, getFooterContactCta } from './shared';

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
  const withLabel = isPro ? `${translations.withLabel} ${data.customerName} (${data.customerEmail}${data.customerPhone ? `, ${data.customerPhone}` : ''})` : `${translations.withLabel} ${data.businessName}`;

  return `
<!DOCTYPE html>
<html lang="${translations.lang ?? 'en'}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
</head>
<body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f5f5f5;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f5f5; padding: 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border: 2px solid #000000; border-radius: 8px; overflow: hidden;">
          <tr>
            <td style="padding: 20px; background-color: #ffffff; border-bottom: 2px solid #000000; text-align: center;">
              <img src="https://houseproshub.com/hph-logo-2.3.png" alt="House Pros Hub" height="56" style="display:block;margin:0 auto;max-height:56px;max-width:240px;" />
            </td>
          </tr>
          <tr>
            <td style="padding: 24px 30px;">
              <p style="margin: 0 0 16px 0; font-size: 16px; color: #333;">${greeting}</p>
              <p style="margin: 0 0 16px 0; font-size: 16px; color: #333;">${body}</p>
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-top: 20px; font-size: 15px; color: #333; border: 1px solid #e5e7eb; border-radius: 6px;">
                <tr>
                  <td style="padding: 16px; background-color: #f9fafb;">
                    <strong>${translations.detailsLabel}</strong>
                  </td>
                </tr>
                ${data.serviceName ? `<tr>
                  <td style="padding: 12px 16px;">${translations.serviceLabel ?? 'Service'}: ${data.serviceName}</td>
                </tr>` : ''}
                <tr>
                  <td style="padding: 12px 16px;">${translations.dateTimeLabel}: ${escapeHtml(data.slotDisplay)}</td>
                </tr>
                ${data.locationAddress ? `<tr>
                  <td style="padding: 12px 16px;">${escapeHtml(translations.locationLabel ?? 'Address')}: ${escapeHtml(data.locationAddress)}</td>
                </tr>` : ''}
                ${data.visitNote ? `<tr>
                  <td style="padding: 12px 16px;">${escapeHtml(translations.noteLabel ?? 'Note')}: ${escapeHtml(data.visitNote)}</td>
                </tr>` : ''}
                <tr>
                  <td style="padding: 12px 16px;">${translations.withLabel}: ${withLabel}</td>
                </tr>
              </table>
              ${calendarEmailButtons({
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
              })}
              ${!isPro && data.manageUrl ? `<p style="margin: 20px 0 0 0;"><a href="${escapeHtml(data.manageUrl)}" style="display: inline-block; padding: 12px 24px; background-color: #000000; color: #ffffff; font-size: 14px; font-weight: bold; text-decoration: none; border-radius: 6px;">${escapeHtml(translations.manageLabel ?? 'Manage appointment')}</a></p>` : ''}
              ${!isPro && translations.policyNote ? `<p style="margin: 12px 0 0 0; font-size: 13px; color: #666;">${escapeHtml(translations.policyNote)}</p>` : ''}
            </td>
          </tr>
          <tr>
            <td style="padding: 20px; background-color: #f9fafb; border-top: 2px solid #000000; text-align: center;">
              <p style="margin: 0 0 10px 0; font-size: 14px; color: #666;">${translations.footer.companyName}</p>
              <p style="margin: 0 0 10px 0; font-size: 12px; color: #666;">${translations.footer.contactInfo}</p>
              ${getFooterContactCta()}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}
