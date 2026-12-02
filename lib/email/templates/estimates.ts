/** Estimate emails: the request confirmation, the estimate to review, and the approved notices. Server only. */
import { EstimateSchema } from '@/lib/schemas/estimate';
import { brandedEmail, emailMoneyText, escapeEmail, hubEmailBrand, type EmailBrand } from '@/lib/email/branded-layout';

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
    return translations.admin.viaAgent.replace('%%APP%%', estimate.agentAppName);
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

  // Everything the visitor typed is escaped: this form is public.
  const row = (label: string, value: string) =>
    '<tr><td style="padding:10px 12px 10px 0;border-bottom:1px solid #e5e7eb;font-size:14px;color:#374151;width:40%;vertical-align:top;">' + escapeEmail(label) + '</td>' +
    '<td style="padding:10px 0;border-bottom:1px solid #e5e7eb;font-size:14px;color:#111827;white-space:pre-line;">' + value + '</td></tr>';
  const text = (value: string) => escapeEmail(value);
  const section = (title: string, rows: string) =>
    '<p style="margin:22px 0 4px 0;font-size:15px;font-weight:bold;color:#111827;">' + escapeEmail(title) + '</p>' +
    '<table width="100%" cellpadding="0" cellspacing="0">' + rows + '</table>';

  const images = (estimate.projectImages ?? []).filter((url) => /^https?:\/\//i.test(url));
  const imagesHtml = images.length
    ? images.map((url, index) => '<a href="' + escapeEmail(url) + '" style="color:#dc2626;text-decoration:underline;">Image ' + (index + 1) + '</a>').join('<br>')
    : '<span style="color:#6b7280;">' + escapeEmail(translations.noImagesProvided) + '</span>';

  const customerRows =
    row('Name', text(`${estimate.firstName} ${estimate.lastName}`)) +
    row('Email', text(estimate.email)) +
    row('Phone', text(estimate.phone));
  const projectRows =
    row(translations.sections.projectType, text(projectTypeDisplay)) +
    row(translations.sections.trades, text(tradesDisplay)) +
    row(translations.sections.description, text(estimate.projectDescription ?? '')) +
    row(translations.sections.images, imagesHtml) +
    row(translations.sections.budget, text(budgetDisplay)) +
    row(translations.sections.timeline, text(timelineDisplay)) +
    row(translations.sections.contactPreference, text(contactDisplay)) +
    row(translations.sections.hoaApproval, text(formatValue(estimate.requiresHoaApproval, translations))) +
    row(translations.sections.wants3D, text(formatValue(estimate.wants3D, translations))) +
    (estimate.additionalNotes ? row(translations.sections.additionalNotes, text(estimate.additionalNotes)) : '');
  const adminRows = isAdmin
    ? row(translations.admin.estimateId, text(estimate.estimateId || 'N/A')) +
      row(translations.admin.submittedAt, text(estimate.submittedAt || 'N/A')) +
      row(translations.admin.userId, text(estimate.userId || translations.admin.anonymous)) +
      row(translations.admin.source, text(estimateSourceLabel(estimate, translations)))
    : '';

  return brandedEmail({
    brand: hubEmailBrand(),
    heading: subject,
    subheading: projectTypeDisplay || null,
    preheader: thankYou,
    paragraphs: [
      `${translations.greeting},`,
      thankYou,
      !isAdmin && estimate.agentAppName ? translations.agentNotice.replace('%%APP%%', estimate.agentAppName) : null,
      !isAdmin ? translations.proWillContact : null,
      !isAdmin ? translations.copyBelow : null,
    ],
    bodyHtml:
      section(translations.sections.customerInfo, customerRows) +
      section(translations.sections.projectAddress, row(translations.sections.projectAddress, text(fullAddress))) +
      section(translations.sections.projectDetails, projectRows) +
      (adminRows ? section('Admin', adminRows) : ''),
    finePrint: [translations.footer.contactInfo, translations.footer.unsubscribe].filter(Boolean).join(' '),
  });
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
