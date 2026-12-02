/** Estimate emails: the request confirmation, the estimate to review, and the approved notices. Server only. */
import { EstimateSchema } from '@/lib/schemas/estimate';
import { brandedEmail, emailMoneyText, hubEmailBrand, type EmailBrand } from '@/lib/email/branded-layout';
import { escapeHtml, getFooterContactCta } from './shared';

export interface EmailTranslations {
  subject: string;
  subjectAdmin: string;
  greeting: string;
  thankYou: string;
  thankYouAdmin: string;
  proWillContact: string;
  copyBelow: string;
  /** Customer sentence when an agent app opened the request. Contains %%APP%%. */
  agentNotice: string;
  sections: {
    customerInfo: string;
    projectAddress: string;
    projectDetails: string;
    projectType: string;
    trades: string;
    description: string;
    images: string;
    budget: string;
    timeline: string;
    contactPreference: string;
    additionalNotes: string;
    hoaApproval: string;
    wants3D: string;
  };
  footer: {
    companyName: string;
    contactInfo: string;
    unsubscribe: string;
  };
  admin: {
    estimateId: string;
    submittedAt: string;
    userId: string;
    anonymous: string;
    source: string;
    /** Contains %%APP%%. */
    viaAgent: string;
    viaWebsite: string;
    viaQuickRepair: string;
  };
  yes: string;
  no: string;
  noneSelected: string;
  noImagesProvided: string;
}

export interface EstimateEmailData extends EstimateSchema {
  estimateId?: string;
  submittedAt?: string;
  userId?: string | null;
  /** Set when an agent app opened the request. Shown to the homeowner and the admin. */
  agentAppName?: string | null;
}

/**
 * Format a value for display in email
 */
function formatValue(value: string | boolean | undefined | null, translations: EmailTranslations): string {
  if (value === undefined || value === null) {
    return 'N/A';
  }
  if (typeof value === 'boolean') {
    return value ? translations.yes : translations.no;
  }
  return String(value);
}

function estimateSourceLabel(estimate: EstimateEmailData, translations: EmailTranslations): string {
  if (estimate.source === 'quick_repair') return translations.admin.viaQuickRepair;
  if (estimate.agentAppName) {
    return translations.admin.viaAgent.replace('%%APP%%', escapeHtml(estimate.agentAppName));
  }
  return translations.admin.viaWebsite;
}

/**
 * Generate HTML email template for estimate confirmation
 */
export function generateEstimateConfirmationEmail(
  estimate: EstimateEmailData,
  translations: EmailTranslations,
  recipientType: 'customer' | 'admin' = 'customer'
): string {
  const isAdmin = recipientType === 'admin';
  const subject = isAdmin ? translations.subjectAdmin : translations.subject;
  const thankYou = isAdmin ? translations.thankYouAdmin : translations.thankYou;

  // Format project type
  const projectTypeMap: Record<string, string> = {
    new_construction: 'New Construction',
    renovation: 'Renovation',
    repair: 'Repair',
    remodel: 'Remodel',
    addition_extension: 'Addition/Extension',
    maintenance: 'Maintenance',
    other: 'Other',
  };
  const projectTypeDisplay = estimate.projectType === 'other' && estimate.projectTypeOther
    ? `${(estimate.projectType != null && projectTypeMap[estimate.projectType]) || estimate.projectType}: ${estimate.projectTypeOther}`
    : (estimate.projectType != null ? projectTypeMap[estimate.projectType] || estimate.projectType : '');

  // Format budget range
  const budgetMap: Record<string, string> = {
    under_5k: 'Under $5k',
    '5k_10k': '$5k - $10k',
    '10k_25k': '$10k - $25k',
    '25k_50k': '$25k - $50k',
    '50k_100k': '$50k - $100k',
    over_100k: 'Over $100k',
    not_sure: 'Not sure',
  };
  const budgetDisplay = estimate.budgetRange != null ? budgetMap[estimate.budgetRange] || estimate.budgetRange : '';

  // Format timeline
  const timelineMap: Record<string, string> = {
    asap: 'ASAP',
    within_month: 'Within a month',
    '1_3_months': '1-3 months',
    '3_6_months': '3-6 months',
    '6_plus_months': '6+ months',
    flexible: 'Flexible',
  };
  const timelineDisplay = estimate.timeline != null ? timelineMap[estimate.timeline] || estimate.timeline : '';

  // Format contact method
  const contactMap: Record<string, string> = {
    phone: 'Phone',
    email: 'Email',
    text: 'Text',
    either: 'Either',
  };
  const contactDisplay = estimate.preferredContactMethod != null ? contactMap[estimate.preferredContactMethod] || estimate.preferredContactMethod : '';

  // Format address
  const addressParts = [
    estimate.streetAddress,
    estimate.apartment,
    `${estimate.city}, ${estimate.state} ${estimate.zipCode}`,
  ].filter(Boolean);
  const fullAddress = addressParts.join(', ');

  // Format trades
  const tradesDisplay = estimate.trades.length > 0
    ? estimate.trades.join(', ')
    : translations.noneSelected;

  // Format images
  const imagesHtml = estimate.projectImages && estimate.projectImages.length > 0
    ? estimate.projectImages.map((url, index) => `
        <div style="margin-bottom: 10px;">
          <a href="${url}" style="color: #dc2626; text-decoration: underline;">Image ${index + 1}</a>
        </div>
      `).join('')
    : `<p style="color: #666; margin: 0;">${translations.noImagesProvided}</p>`;

  // Admin metadata
  const adminMetadata = isAdmin ? `
    <tr>
      <td colspan="2" style="padding: 15px; background-color: #f9fafb; border-top: 2px solid #000;">
        <h3 style="margin: 0 0 10px 0; font-size: 16px; font-weight: bold; color: #000;">${translations.admin.estimateId}</h3>
        <p style="margin: 0 0 10px 0; color: #333;">${estimate.estimateId || 'N/A'}</p>
        <h3 style="margin: 0 0 10px 0; font-size: 16px; font-weight: bold; color: #000;">${translations.admin.submittedAt}</h3>
        <p style="margin: 0 0 10px 0; color: #333;">${estimate.submittedAt || 'N/A'}</p>
        <h3 style="margin: 0 0 10px 0; font-size: 16px; font-weight: bold; color: #000;">${translations.admin.userId}</h3>
        <p style="margin: 0 0 10px 0; color: #333;">${estimate.userId || translations.admin.anonymous}</p>
        <h3 style="margin: 0 0 10px 0; font-size: 16px; font-weight: bold; color: #000;">${translations.admin.source}</h3>
        <p style="margin: 0; color: #333;">${estimateSourceLabel(estimate, translations)}</p>
      </td>
    </tr>
  ` : '';

  return `
<!DOCTYPE html>
<html lang="en">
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
          <!-- Header -->
          <tr>
            <td style="padding: 20px; background-color: #ffffff; border-bottom: 2px solid #000000; text-align: center;">
              <img src="https://houseproshub.com/hph-logo-2.3.png" alt="House Pros Hub" height="56" style="display:block;margin:0 auto;max-height:56px;max-width:240px;" />
            </td>
          </tr>
          
          <!-- Content -->
          <tr>
            <td style="padding: 30px;">
              <p style="margin: 0 0 20px 0; font-size: 16px; color: #333;">${translations.greeting},</p>
              <p style="margin: 0 0 20px 0; font-size: 16px; color: #333;">${thankYou}</p>
              ${!isAdmin && estimate.agentAppName ? `<p style="margin: 0 0 20px 0; font-size: 16px; color: #333;">${translations.agentNotice.replace('%%APP%%', escapeHtml(estimate.agentAppName))}</p>` : ''}
              ${!isAdmin ? `<p style="margin: 0 0 20px 0; font-size: 16px; color: #333;">${translations.proWillContact}</p>
              <p style="margin: 0 0 30px 0; font-size: 16px; color: #333;">${translations.copyBelow}</p>` : ''}
              
              <!-- Estimate Details Table -->
              <table width="100%" cellpadding="0" cellspacing="0" style="border: 2px solid #000000; border-radius: 4px; overflow: hidden;">
                <!-- Customer Information -->
                <tr>
                  <td colspan="2" style="padding: 15px; background-color: #000000; color: #ffffff;">
                    <h2 style="margin: 0; font-size: 18px; font-weight: bold;">${translations.sections.customerInfo}</h2>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; width: 40%; font-weight: bold; color: #000;">Name:</td>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; color: #333;">${estimate.firstName} ${estimate.lastName}</td>
                </tr>
                <tr>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; font-weight: bold; color: #000;">Email:</td>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; color: #333;">${estimate.email}</td>
                </tr>
                <tr>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; font-weight: bold; color: #000;">Phone:</td>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; color: #333;">${estimate.phone}</td>
                </tr>
                
                <!-- Project Address -->
                <tr>
                  <td colspan="2" style="padding: 15px; background-color: #f9fafb; border-top: 2px solid #000000;">
                    <h2 style="margin: 0 0 10px 0; font-size: 18px; font-weight: bold; color: #000;">${translations.sections.projectAddress}</h2>
                    <p style="margin: 0; color: #333;">${fullAddress}</p>
                  </td>
                </tr>
                
                <!-- Project Details -->
                <tr>
                  <td colspan="2" style="padding: 15px; background-color: #000000; color: #ffffff;">
                    <h2 style="margin: 0; font-size: 18px; font-weight: bold;">${translations.sections.projectDetails}</h2>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; font-weight: bold; color: #000;">${translations.sections.projectType}:</td>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; color: #333;">${projectTypeDisplay}</td>
                </tr>
                <tr>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; font-weight: bold; color: #000;">${translations.sections.trades}:</td>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; color: #333;">${tradesDisplay}</td>
                </tr>
                <tr>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; font-weight: bold; color: #000;">${translations.sections.description}:</td>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; color: #333;">${estimate.projectDescription}</td>
                </tr>
                <tr>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; font-weight: bold; color: #000;">${translations.sections.images}:</td>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; color: #333;">${imagesHtml}</td>
                </tr>
                <tr>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; font-weight: bold; color: #000;">${translations.sections.budget}:</td>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; color: #333;">${budgetDisplay}</td>
                </tr>
                <tr>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; font-weight: bold; color: #000;">${translations.sections.timeline}:</td>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; color: #333;">${timelineDisplay}</td>
                </tr>
                <tr>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; font-weight: bold; color: #000;">${translations.sections.contactPreference}:</td>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; color: #333;">${contactDisplay}</td>
                </tr>
                <tr>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; font-weight: bold; color: #000;">${translations.sections.hoaApproval}:</td>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; color: #333;">${formatValue(estimate.requiresHoaApproval, translations)}</td>
                </tr>
                <tr>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; font-weight: bold; color: #000;">${translations.sections.wants3D}:</td>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; color: #333;">${formatValue(estimate.wants3D, translations)}</td>
                </tr>
                ${estimate.additionalNotes ? `
                <tr>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; font-weight: bold; color: #000;">${translations.sections.additionalNotes}:</td>
                  <td style="padding: 15px; border-bottom: 1px solid #e5e5e5; color: #333;">${estimate.additionalNotes}</td>
                </tr>
                ` : ''}
                ${adminMetadata}
              </table>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td style="padding: 20px; background-color: #f9fafb; border-top: 2px solid #000000; text-align: center;">
              <p style="margin: 0 0 10px 0; font-size: 14px; color: #666;">${translations.footer.companyName}</p>
              <p style="margin: 0 0 10px 0; font-size: 12px; color: #666;">${translations.footer.contactInfo}</p>
              ${getFooterContactCta()}
              <p style="margin: 0; font-size: 11px; color: #999;">${translations.footer.unsubscribe}</p>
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

export interface EstimateReviewEmailData {
  businessName: string;
  estimateNumber: string;
  amountCents: number;
  validUntilDate?: string | null;
  reviewUrl: string;
  message?: string;
  /** The pro's logo, color and contact details (same as their invoice emails). */
  brand?: EmailBrand | null;
}

/**
 * Generate HTML for "Review and approve estimate" email (customer).
 */
export function generateEstimateReviewEmail(data: EstimateReviewEmailData): string {
  const validUntil = data.validUntilDate
    ? new Date(data.validUntilDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })
    : null;
  return brandedEmail({
    brand: data.brand ?? { businessName: data.businessName },
    heading: 'Your estimate is ready!',
    subheading: 'Estimate #' + data.estimateNumber + (validUntil ? ' · Valid until ' + validUntil : ''),
    highlight: { label: 'Estimate total', value: emailMoneyText(data.amountCents) },
    paragraphs: [data.message],
    button: { label: 'Review and approve', url: data.reviewUrl },
    finePrint: 'Questions about this estimate? Reply to this email to reach ' + data.businessName + '.',
    preheader: 'Estimate #' + data.estimateNumber + ' from ' + data.businessName + ': ' + emailMoneyText(data.amountCents),
  });
}

export interface EstimateApprovedEmailCommon {
  businessName: string;
  estimateNumber: string;
  amountCents: number;
  customerName: string;
  /** The pro's brand, for the customer's copy. */
  brand?: EmailBrand | null;
  /** Link for the pro to open the estimate in ProsCRM. */
  crmUrl?: string | null;
  /** Pro's email: opens the estimate with the project dialog (Convert to project). */
  projectUrl?: string | null;
  /** Pro's email: opens the estimate with the invoice dialog at 50% (left out when a deposit was billed). */
  depositUrl?: string | null;
  /** The deposit invoice already sent to the customer on approval (0 = none). */
  depositBilledCents?: number;
}

/**
 * Customer confirmation after they approve an estimate online.
 */
export function generateEstimateApprovedCustomerEmail(data: EstimateApprovedEmailCommon): string {
  return brandedEmail({
    brand: data.brand ?? { businessName: data.businessName },
    heading: 'Estimate approved. Thank you!',
    subheading: 'Estimate #' + data.estimateNumber,
    highlight: { label: 'Approved total', value: emailMoneyText(data.amountCents), color: '#15803d' },
    paragraphs: [
      'Hi ' + data.customerName + ',',
      'Your approval is confirmed. ' + data.businessName + ' has been notified.',
    ],
    nextSteps: {
      title: 'What happens next',
      steps: [
        data.depositBilledCents
          ? 'Pay the deposit of ' + emailMoneyText(data.depositBilledCents) + ': the invoice with a Pay button is in a separate email. It holds your spot on the schedule.'
          : data.businessName + ' will send any deposit invoice, if one is needed, to hold your spot on the schedule.',
        data.businessName + ' will contact you to set the start date and confirm access to the property.',
        'You will see the project, updates and every invoice in one place, and pay the rest as the work is done.',
      ],
    },
    finePrint: 'Keep this email for your records.',
  });
}

/**
 * Contractor / business owner: customer approved the estimate.
 */
export function generateEstimateApprovedContractorEmail(data: EstimateApprovedEmailCommon): string {
  return brandedEmail({
    brand: hubEmailBrand(),
    heading: 'Estimate approved',
    subheading: data.customerName + ' approved estimate #' + data.estimateNumber,
    highlight: { label: 'Approved total', value: emailMoneyText(data.amountCents), color: '#15803d' },
    paragraphs: [
      data.depositBilledCents
        ? 'The deposit invoice for ' + emailMoneyText(data.depositBilledCents) + ' was sent to the customer automatically. Next: turn the estimate into a project to schedule the work.'
        : 'Next steps: turn it into a project to schedule the work, and bill a deposit to hold the date.',
    ],
    details: [
      { label: 'Customer', value: data.customerName },
      { label: 'Estimate', value: '#' + data.estimateNumber },
      { label: 'Business', value: data.businessName },
    ],
    button: data.projectUrl ? { label: 'Convert to project', url: data.projectUrl } : data.crmUrl ? { label: 'Open in ProsCRM', url: data.crmUrl } : null,
    extraButtons: [
      ...(data.depositUrl ? [{ label: 'Invoice 50% deposit', url: data.depositUrl }] : []),
      ...(data.projectUrl && data.crmUrl ? [{ label: 'Open estimate', url: data.crmUrl }] : []),
    ],
  });
}

export interface EstimateApprovedAdminEmailData extends EstimateApprovedEmailCommon {
  customerEmail: string;
}

/**
 * Platform admin notification when an estimate is accepted online.
 */
export function generateEstimateApprovedAdminEmail(data: EstimateApprovedAdminEmailData): string {
  return brandedEmail({
    brand: hubEmailBrand(),
    heading: 'Estimate accepted',
    subheading: 'Estimate #' + data.estimateNumber + ' · ' + data.businessName,
    highlight: { label: 'Amount', value: emailMoneyText(data.amountCents) },
    details: [
      { label: 'Customer', value: data.customerName },
      { label: 'Customer email', value: data.customerEmail },
      { label: 'Business', value: data.businessName },
    ],
  });
}
