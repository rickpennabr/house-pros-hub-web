/** Invoice emails: the invoice, payment reminder, receipt and statement. Server only. */
import { emailMoney, emailTint, escapeEmailHtml, safeEmailColor } from './shared';

export interface InvoiceEmailData {
  businessName: string;
  invoiceNumber: string;
  amountCents: number;
  viewUrl: string;
  message?: string;
  /** Branding (optional; without it the email is plain black and white). */
  logoUrl?: string | null;
  /** Brand color for the panel tint, the button and the contact links. */
  themeColor?: string | null;
  businessAddress?: string | null;
  businessEmail?: string | null;
  businessPhone?: string | null;
  businessWebsite?: string | null;
  /** Unpaid part; defaults to the total. */
  balanceCents?: number;
  /** Invoice settings footer (payment instructions, terms). */
  footerText?: string | null;
}

/**
 * Branded "your invoice is ready" email (customer), laid out like QuickBooks: logo, a tinted panel
 * with the total and balance due, the pro's message, a pay button, then the business details.
 */
export function generateInvoiceEmail(data: InvoiceEmailData): string {
  const color = safeEmailColor(data.themeColor);
  const tint = color === '#000000' ? '#f3f4f6' : emailTint(color);
  const business = escapeEmailHtml(data.businessName);
  const number = escapeEmailHtml(data.invoiceNumber);
  const total = emailMoney(data.amountCents);
  const balanceCents = Math.max(0, data.balanceCents ?? data.amountCents);
  const balance = emailMoney(balanceCents);
  // A paid invoice sent again (a copy or a correction) says so instead of asking to pay.
  const paid = balanceCents === 0 && data.amountCents > 0;
  const url = escapeEmailHtml(data.viewUrl);
  const header = data.logoUrl
    ? '<img src="' + escapeEmailHtml(data.logoUrl) + '" alt="' + business + '" height="64" style="display:block;margin:0 auto;max-height:64px;max-width:240px;border-radius:8px;" />'
    : '<p style="margin:0;font-size:22px;font-weight:bold;color:' + color + ';">' + business + '</p>';
  const message = data.message?.trim()
    ? '<p style="margin:0 0 24px 0;font-size:15px;line-height:1.5;color:#111827;white-space:pre-line;">' + escapeEmailHtml(data.message.trim()) + '</p>'
    : '';
  const address = data.businessAddress?.trim()
    ? '<p style="margin:4px 0 0 0;font-size:14px;line-height:1.5;color:#111827;white-space:pre-line;">' + escapeEmailHtml(data.businessAddress.trim()) + '</p>'
    : '';
  const website = data.businessWebsite?.trim() || '';
  const websiteHref = website && !/^https?:\/\//i.test(website) ? 'https://' + website : website;
  const contacts = [
    data.businessEmail?.trim() ? '<a href="mailto:' + escapeEmailHtml(data.businessEmail.trim()) + '" style="color:' + color + ';text-decoration:none;">' + escapeEmailHtml(data.businessEmail.trim()) + '</a>' : '',
    data.businessPhone?.trim() ? '<a href="tel:' + escapeEmailHtml(data.businessPhone.replace(/[^\d+]/g, '')) + '" style="color:' + color + ';text-decoration:none;">' + escapeEmailHtml(data.businessPhone.trim()) + '</a>' : '',
    website ? '<a href="' + escapeEmailHtml(websiteHref) + '" style="color:' + color + ';text-decoration:none;">' + escapeEmailHtml(website) + '</a>' : '',
  ].filter(Boolean);
  const footer = data.footerText?.trim()
    ? '<p style="margin:16px 0 0 0;font-size:12px;line-height:1.5;color:#6b7280;white-space:pre-line;">' + escapeEmailHtml(data.footerText.trim()) + '</p>'
    : '';
  return [
    '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>',
    '<body style="margin:0;padding:24px 0;font-family:Arial,Helvetica,sans-serif;background-color:#f3f4f6;">',
    '<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background-color:#ffffff;">',
    '<tr><td align="center" style="padding:24px 24px 20px 24px;">' + header + '</td></tr>',
    '<tr><td align="center" style="background-color:' + tint + ';padding:28px 24px;">',
    '<p style="margin:0 0 6px 0;font-size:22px;font-weight:bold;color:#111827;">' + (paid ? 'Paid in full. Thank you!' : 'Your invoice is ready!') + '</p>',
    '<p style="margin:0;font-size:14px;color:#111827;">Invoice #' + number + ' · Total ' + total + '</p>',
    '<p style="margin:24px 0 4px 0;font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#374151;">Balance due</p>',
    '<p style="margin:0;font-size:34px;color:' + (paid ? '#15803d' : '#111827') + ';">' + balance + (paid ? ' · Paid' : '') + '</p>',
    '</td></tr>',
    '<tr><td align="center" style="padding:32px 24px 8px 24px;">',
    message,
    '<a href="' + url + '" style="display:inline-block;padding:14px 40px;background-color:' + color + ';color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none;border-radius:8px;">' + (paid ? 'View invoice' : 'View and pay') + '</a>',
    '</td></tr>',
    '<tr><td align="center" style="padding:24px 24px 28px 24px;">',
    '<table cellpadding="0" cellspacing="0" style="margin:0 auto 16px auto;"><tr><td style="width:160px;border-top:1px solid #d1d5db;font-size:0;line-height:0;">&nbsp;</td></tr></table>',
    '<p style="margin:0;font-size:14px;font-weight:bold;color:#111827;">' + business + '</p>',
    address,
    contacts.length ? '<p style="margin:14px 0 0 0;font-size:14px;line-height:1.6;">' + contacts.join('<br>') + '</p>' : '',
    footer,
    '</td></tr></table>',
    '<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;">',
    '<tr><td align="center" style="padding:16px 24px;font-size:11px;line-height:1.5;color:#6b7280;">',
    'If an email about a payment looks wrong, check with ' + business + ' before paying.<br>',
    'Button not working? Open: <a href="' + url + '" style="color:#2563eb;word-break:break-all;">' + url + '</a>',
    '<p style="margin:12px 0 0 0;color:#9ca3af;">Sent with House Pros Hub</p>',
    '</td></tr></table>',
    '</body></html>',
  ].join('\n');
}

export interface InvoiceReminderEmailData {
  businessName: string;
  logoUrl?: string | null;
  /** Brand color for the header bar and button. */
  themeColor?: string | null;
  businessPhone?: string | null;
  businessEmail?: string | null;
  businessAddress?: string | null;
  businessWebsite?: string | null;
  customerName?: string | null;
  invoiceNumber: string;
  balanceCents: number;
  /** Already formatted, e.g. "Nov 21, 2026". */
  dueDateLabel: string;
  /** 0 when due today. */
  daysOverdue: number;
  viewUrl: string;
  /** The pro connected Stripe: the button says Pay now; otherwise View invoice. */
  canPayByCard?: boolean;
  /** e.g. "Zelle: name@example.com". Line breaks kept. */
  paymentInstructions?: string | null;
  message?: string | null;
  footerText?: string | null;
}

/**
 * Reminder email in the same layout as the invoice email (logo, panel, message, button, business
 * details), in red: a red band, a red-tinted panel, the balance and the button in red.
 */
export function generateInvoiceReminderEmail(data: InvoiceReminderEmailData): string {
  const red = '#dc2626';
  const business = escapeEmailHtml(data.businessName);
  const number = escapeEmailHtml(data.invoiceNumber);
  const amount = emailMoney(data.balanceCents);
  const late = data.daysOverdue > 0;
  const url = escapeEmailHtml(data.viewUrl);
  const headline = late ? 'Your invoice is past due' : 'Your invoice is due today';
  const dueLine = late
    ? 'Due ' + escapeEmailHtml(data.dueDateLabel) + ' · ' + data.daysOverdue + ' ' + (data.daysOverdue === 1 ? 'day' : 'days') + ' overdue'
    : 'Due today';
  const greeting = data.customerName?.trim() ? 'Hi ' + escapeEmailHtml(data.customerName.trim()) + ',' : 'Hello,';
  const header = data.logoUrl
    ? '<img src="' + escapeEmailHtml(data.logoUrl) + '" alt="' + business + '" height="64" style="display:block;margin:0 auto;max-height:64px;max-width:240px;border-radius:8px;" />'
    : '<p style="margin:0;font-size:22px;font-weight:bold;color:' + red + ';">' + business + '</p>';
  const message = data.message?.trim()
    ? '<p style="margin:0 0 24px 0;font-size:15px;line-height:1.5;color:#111827;white-space:pre-line;">' + escapeEmailHtml(data.message.trim()) + '</p>'
    : '';
  const otherWays = data.paymentInstructions?.trim()
    ? '<tr><td style="padding:8px 24px 0 24px;"><div style="border:2px solid ' + red + ';border-radius:8px;padding:14px 16px;text-align:left;">' +
      '<p style="margin:0 0 6px 0;font-size:13px;font-weight:bold;color:' + red + ';">Other ways to pay</p>' +
      '<p style="margin:0;font-size:14px;line-height:1.5;color:#111827;white-space:pre-line;">' + escapeEmailHtml(data.paymentInstructions.trim()) + '</p>' +
      '<p style="margin:8px 0 0 0;font-size:12px;color:#6b7280;">Please include invoice #' + number + ' in the payment note.</p>' +
      '</div></td></tr>'
    : '';
  const address = data.businessAddress?.trim()
    ? '<p style="margin:4px 0 0 0;font-size:14px;line-height:1.5;color:#111827;white-space:pre-line;">' + escapeEmailHtml(data.businessAddress.trim()) + '</p>'
    : '';
  const website = data.businessWebsite?.trim() || '';
  const websiteHref = website && !/^https?:\/\//i.test(website) ? 'https://' + website : website;
  const link = (href: string, text: string) =>
    '<a href="' + escapeEmailHtml(href) + '" style="color:' + red + ';text-decoration:none;">' + escapeEmailHtml(text) + '</a>';
  const contacts = [
    data.businessEmail?.trim() ? link('mailto:' + data.businessEmail.trim(), data.businessEmail.trim()) : '',
    data.businessPhone?.trim() ? link('tel:' + data.businessPhone.replace(/[^\d+]/g, ''), data.businessPhone.trim()) : '',
    website ? link(websiteHref, website) : '',
  ].filter(Boolean);
  const footer = data.footerText?.trim()
    ? '<p style="margin:16px 0 0 0;font-size:12px;line-height:1.5;color:#6b7280;white-space:pre-line;">' + escapeEmailHtml(data.footerText.trim()) + '</p>'
    : '';
  return [
    '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>',
    '<body style="margin:0;padding:24px 0;font-family:Arial,Helvetica,sans-serif;background-color:#f3f4f6;">',
    '<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background-color:#ffffff;">',
    '<tr><td style="background-color:' + red + ';height:6px;font-size:0;line-height:0;">&nbsp;</td></tr>',
    '<tr><td align="center" style="padding:24px 24px 20px 24px;">' + header + '</td></tr>',
    '<tr><td align="center" style="background-color:#fecaca;border-top:2px solid ' + red + ';border-bottom:2px solid ' + red + ';padding:28px 24px;">',
    '<p style="margin:0 0 6px 0;font-size:22px;font-weight:bold;color:#7f1d1d;">' + headline + '</p>',
    '<p style="margin:0;font-size:14px;color:#7f1d1d;">Invoice #' + number + ' · ' + dueLine + '</p>',
    '<p style="margin:24px 0 4px 0;font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#7f1d1d;">Balance due</p>',
    '<p style="margin:0;font-size:34px;font-weight:bold;color:' + red + ';">' + amount + '</p>',
    '</td></tr>',
    '<tr><td align="center" style="padding:32px 24px 8px 24px;">',
    '<p style="margin:0 0 12px 0;font-size:15px;line-height:1.5;color:#111827;">' + greeting + '</p>',
    '<p style="margin:0 0 20px 0;font-size:15px;line-height:1.5;color:#374151;">This is a friendly reminder about invoice #' + number + ' from ' + business + '. If you already paid, thank you, and please disregard this email.</p>',
    message,
    '<a href="' + url + '" style="display:inline-block;padding:14px 40px;background-color:' + red + ';color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none;border-radius:8px;">' + (data.canPayByCard === false ? 'View invoice' : 'Pay now') + '</a>',
    '</td></tr>',
    otherWays,
    '<tr><td align="center" style="padding:24px 24px 28px 24px;">',
    '<table cellpadding="0" cellspacing="0" style="margin:0 auto 16px auto;"><tr><td style="width:160px;border-top:1px solid #d1d5db;font-size:0;line-height:0;">&nbsp;</td></tr></table>',
    '<p style="margin:0 0 8px 0;font-size:14px;color:#374151;">Thank you for your business!</p>',
    '<p style="margin:0;font-size:14px;font-weight:bold;color:#111827;">' + business + '</p>',
    address,
    contacts.length ? '<p style="margin:14px 0 0 0;font-size:14px;line-height:1.6;">' + contacts.join('<br>') + '</p>' : '',
    footer,
    '</td></tr></table>',
    '<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;">',
    '<tr><td align="center" style="padding:16px 24px;font-size:11px;line-height:1.5;color:#6b7280;">',
    'If an email about a payment looks wrong, check with ' + business + ' before paying.<br>',
    'Button not working? Open: <a href="' + url + '" style="color:#2563eb;word-break:break-all;">' + url + '</a>',
    '<p style="margin:12px 0 0 0;color:#9ca3af;">Sent with House Pros Hub</p>',
    '</td></tr></table>',
    '</body></html>',
  ].join('\n');
}

/** Subject line for a reminder. */
export function invoiceReminderSubject(data: Pick<InvoiceReminderEmailData, 'invoiceNumber' | 'businessName' | 'daysOverdue'>): string {
  return data.daysOverdue > 0
    ? 'Reminder: invoice #' + data.invoiceNumber + ' from ' + data.businessName + ' is past due'
    : 'Reminder: invoice #' + data.invoiceNumber + ' from ' + data.businessName + ' is due today';
}

export interface PaymentReceiptEmailData {
  businessName: string;
  invoiceNumber: string;
  paidCents: number;
  balanceCents: number;
  method: string;
  viewUrl?: string | null;
  /** Invoice total, shown in the details. */
  totalCents?: number | null;
  /** YYYY-MM-DD payment date. */
  paymentDate?: string | null;
  /** "What happens next" lines (plain text), from receiptNextSteps. */
  nextSteps?: string[] | null;
  logoUrl?: string | null;
  themeColor?: string | null;
  businessAddress?: string | null;
  businessEmail?: string | null;
  businessPhone?: string | null;
  businessWebsite?: string | null;
  footerText?: string | null;
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'Cash',
  check: 'Check',
  card: 'Card',
  credit_card: 'Card',
  stripe: 'Card',
  zelle: 'Zelle',
  venmo: 'Venmo',
  ach: 'Bank transfer',
  bank_transfer: 'Bank transfer',
  other: 'Other',
};

function paymentMethodLabel(method: string): string {
  const key = (method || '').toLowerCase();
  if (PAYMENT_METHOD_LABELS[key]) return PAYMENT_METHOD_LABELS[key];
  return method ? method.charAt(0).toUpperCase() + method.slice(1) : 'Payment';
}

/** Customer receipt after a payment is recorded, in the same branded layout as the invoice email. */
export function generatePaymentReceiptEmail(data: PaymentReceiptEmailData): string {
  const color = safeEmailColor(data.themeColor);
  const tint = color === '#000000' ? '#f3f4f6' : emailTint(color);
  const business = escapeEmailHtml(data.businessName);
  const number = escapeEmailHtml(data.invoiceNumber);
  const method = escapeEmailHtml(paymentMethodLabel(data.method));
  const balanceCents = Math.max(0, data.balanceCents);
  const paidInFull = balanceCents === 0;
  const url = data.viewUrl ? escapeEmailHtml(data.viewUrl) : '';
  const header = data.logoUrl
    ? '<img src="' + escapeEmailHtml(data.logoUrl) + '" alt="' + business + '" height="64" style="display:block;margin:0 auto;max-height:64px;max-width:240px;border-radius:8px;" />'
    : '<p style="margin:0;font-size:22px;font-weight:bold;color:' + color + ';">' + business + '</p>';
  const address = data.businessAddress?.trim()
    ? '<p style="margin:4px 0 0 0;font-size:14px;line-height:1.5;color:#111827;white-space:pre-line;">' + escapeEmailHtml(data.businessAddress.trim()) + '</p>'
    : '';
  const website = data.businessWebsite?.trim() || '';
  const websiteHref = website && !/^https?:\/\//i.test(website) ? 'https://' + website : website;
  const contacts = [
    data.businessEmail?.trim() ? '<a href="mailto:' + escapeEmailHtml(data.businessEmail.trim()) + '" style="color:' + color + ';text-decoration:none;">' + escapeEmailHtml(data.businessEmail.trim()) + '</a>' : '',
    data.businessPhone?.trim() ? '<a href="tel:' + escapeEmailHtml(data.businessPhone.replace(/[^\d+]/g, '')) + '" style="color:' + color + ';text-decoration:none;">' + escapeEmailHtml(data.businessPhone.trim()) + '</a>' : '',
    website ? '<a href="' + escapeEmailHtml(websiteHref) + '" style="color:' + color + ';text-decoration:none;">' + escapeEmailHtml(website) + '</a>' : '',
  ].filter(Boolean);
  const footer = data.footerText?.trim()
    ? '<p style="margin:16px 0 0 0;font-size:12px;line-height:1.5;color:#6b7280;white-space:pre-line;">' + escapeEmailHtml(data.footerText.trim()) + '</p>'
    : '';
  const row = (label: string, value: string, strong = false, valueColor = '#111827') =>
    '<tr><td style="padding:10px 0;border-bottom:1px solid #e5e7eb;font-size:14px;color:#374151;">' + label + '</td>' +
    '<td align="right" style="padding:10px 0;border-bottom:1px solid #e5e7eb;font-size:14px;color:' + valueColor + ';' + (strong ? 'font-weight:bold;' : '') + 'white-space:nowrap;">' + value + '</td></tr>';
  const details = [
    row('Invoice', '#' + number),
    data.paymentDate ? row('Payment date', escapeEmailHtml(statementDate(data.paymentDate))) : '',
    row('Paid by', method),
    row('Amount paid', emailMoney(data.paidCents), true),
    data.totalCents != null ? row('Invoice total', emailMoney(data.totalCents)) : '',
    row('Balance remaining', emailMoney(balanceCents), true, paidInFull ? '#15803d' : '#111827'),
  ].join('');
  return [
    '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>',
    '<body style="margin:0;padding:24px 0;font-family:Arial,Helvetica,sans-serif;background-color:#f3f4f6;">',
    '<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background-color:#ffffff;">',
    '<tr><td align="center" style="padding:24px 24px 20px 24px;">' + header + '</td></tr>',
    '<tr><td align="center" style="background-color:' + tint + ';padding:28px 24px;">',
    '<p style="margin:0 0 6px 0;font-size:22px;font-weight:bold;color:#111827;">' + (paidInFull ? 'Paid in full. Thank you!' : 'Payment received. Thank you!') + '</p>',
    '<p style="margin:0;font-size:14px;color:#111827;">Invoice #' + number + ' · ' + method + '</p>',
    '<p style="margin:24px 0 4px 0;font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#374151;">Amount paid</p>',
    '<p style="margin:0;font-size:34px;color:#15803d;">' + emailMoney(data.paidCents) + '</p>',
    '</td></tr>',
    '<tr><td style="padding:24px 24px 8px 24px;">',
    '<table width="100%" cellpadding="0" cellspacing="0">' + details + '</table>',
    '</td></tr>',
    data.nextSteps?.length
      ? '<tr><td style="padding:20px 24px 0 24px;"><table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb;border-radius:8px;"><tr><td style="padding:16px 18px;">' +
        '<p style="margin:0 0 10px 0;font-size:15px;font-weight:bold;color:#111827;">What happens next</p>' +
        data.nextSteps
          .map((step, index) => '<p style="margin:0 0 8px 0;font-size:14px;line-height:1.5;color:#374151;"><span style="display:inline-block;width:22px;height:22px;line-height:22px;margin-right:8px;text-align:center;border-radius:6px;background-color:' + color + ';color:#ffffff;font-size:12px;font-weight:bold;">' + (index + 1) + '</span>' + escapeEmailHtml(step) + '</p>')
          .join('') +
        '</td></tr></table></td></tr>'
      : '',
    url
      ? '<tr><td align="center" style="padding:24px 24px 8px 24px;"><a href="' + url + '" style="display:inline-block;padding:14px 40px;background-color:' + color + ';color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none;border-radius:8px;">' + (paidInFull ? 'View invoice' : 'View and pay the balance') + '</a></td></tr>'
      : '',
    '<tr><td align="center" style="padding:24px 24px 28px 24px;">',
    '<table cellpadding="0" cellspacing="0" style="margin:0 auto 16px auto;"><tr><td style="width:160px;border-top:1px solid #d1d5db;font-size:0;line-height:0;">&nbsp;</td></tr></table>',
    '<p style="margin:0;font-size:14px;font-weight:bold;color:#111827;">' + business + '</p>',
    address,
    contacts.length ? '<p style="margin:14px 0 0 0;font-size:14px;line-height:1.6;">' + contacts.join('<br>') + '</p>' : '',
    footer,
    '</td></tr></table>',
    '<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;">',
    '<tr><td align="center" style="padding:16px 24px;font-size:11px;line-height:1.5;color:#6b7280;">',
    'Keep this email as your receipt. If it looks wrong, contact ' + business + '.',
    url ? '<br>Button not working? Open: <a href="' + url + '" style="color:#2563eb;word-break:break-all;">' + url + '</a>' : '',
    '<p style="margin:12px 0 0 0;color:#9ca3af;">Sent with House Pros Hub</p>',
    '</td></tr></table>',
    '</body></html>',
  ].join('\n');
}

export interface StatementEmailLine {
  invoiceNumber: string;
  dueDate: string | null;
  balanceCents: number;
  /** Link to open and pay this invoice. */
  viewUrl?: string | null;
}

export interface StatementEmailData {
  businessName: string;
  customerName: string;
  lines: StatementEmailLine[];
  totalCents: number;
  logoUrl?: string | null;
  themeColor?: string | null;
  businessAddress?: string | null;
  businessEmail?: string | null;
  businessPhone?: string | null;
  businessWebsite?: string | null;
  footerText?: string | null;
  /** YYYY-MM-DD, to mark late invoices. */
  today?: string;
}

function statementDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

/**
 * Branded statement of a customer's open invoices: same layout as the invoice email, a tinted
 * panel with the total due, one row per invoice with its own Pay link, then the business details.
 */
export function generateStatementEmail(data: StatementEmailData): string {
  const color = safeEmailColor(data.themeColor);
  const tint = color === '#000000' ? '#f3f4f6' : emailTint(color);
  const business = escapeEmailHtml(data.businessName);
  const today = data.today ?? new Date().toISOString().slice(0, 10);
  const isLate = (line: StatementEmailLine) => Boolean(line.dueDate && line.dueDate.slice(0, 10) < today);
  const lateCount = data.lines.filter(isLate).length;
  const header = data.logoUrl
    ? '<img src="' + escapeEmailHtml(data.logoUrl) + '" alt="' + business + '" height="64" style="display:block;margin:0 auto;max-height:64px;max-width:240px;border-radius:8px;" />'
    : '<p style="margin:0;font-size:22px;font-weight:bold;color:' + color + ';">' + business + '</p>';
  const rows = data.lines
    .map((line) => {
      const late = isLate(line);
      const due = line.dueDate ? escapeEmailHtml(statementDate(line.dueDate)) + (late ? ' · Late' : '') : '—';
      const url = line.viewUrl ? escapeEmailHtml(line.viewUrl) : '';
      const number = url
        ? '<a href="' + url + '" style="color:' + color + ';font-weight:bold;text-decoration:none;">#' + escapeEmailHtml(line.invoiceNumber) + '</a>'
        : '#' + escapeEmailHtml(line.invoiceNumber);
      const pay = url
        ? '<a href="' + url + '" style="display:inline-block;padding:6px 14px;background-color:' + color + ';color:#ffffff;font-size:13px;font-weight:bold;text-decoration:none;border-radius:6px;">Pay</a>'
        : '';
      return [
        '<tr>',
        '<td style="padding:12px 0;border-bottom:1px solid #e5e7eb;font-size:14px;color:#111827;">' + number + '</td>',
        '<td style="padding:12px 8px;border-bottom:1px solid #e5e7eb;font-size:14px;color:' + (late ? '#dc2626' : '#374151') + ';">' + due + '</td>',
        '<td align="right" style="padding:12px 8px;border-bottom:1px solid #e5e7eb;font-size:14px;font-weight:bold;color:#111827;white-space:nowrap;">' + emailMoney(line.balanceCents) + '</td>',
        '<td align="right" style="padding:12px 0;border-bottom:1px solid #e5e7eb;">' + pay + '</td>',
        '</tr>',
      ].join('');
    })
    .join('\n');
  const address = data.businessAddress?.trim()
    ? '<p style="margin:4px 0 0 0;font-size:14px;line-height:1.5;color:#111827;white-space:pre-line;">' + escapeEmailHtml(data.businessAddress.trim()) + '</p>'
    : '';
  const website = data.businessWebsite?.trim() || '';
  const websiteHref = website && !/^https?:\/\//i.test(website) ? 'https://' + website : website;
  const contacts = [
    data.businessEmail?.trim() ? '<a href="mailto:' + escapeEmailHtml(data.businessEmail.trim()) + '" style="color:' + color + ';text-decoration:none;">' + escapeEmailHtml(data.businessEmail.trim()) + '</a>' : '',
    data.businessPhone?.trim() ? '<a href="tel:' + escapeEmailHtml(data.businessPhone.replace(/[^\d+]/g, '')) + '" style="color:' + color + ';text-decoration:none;">' + escapeEmailHtml(data.businessPhone.trim()) + '</a>' : '',
    website ? '<a href="' + escapeEmailHtml(websiteHref) + '" style="color:' + color + ';text-decoration:none;">' + escapeEmailHtml(website) + '</a>' : '',
  ].filter(Boolean);
  const footer = data.footerText?.trim()
    ? '<p style="margin:16px 0 0 0;font-size:12px;line-height:1.5;color:#6b7280;white-space:pre-line;">' + escapeEmailHtml(data.footerText.trim()) + '</p>'
    : '';
  const count = data.lines.length;
  const th = 'font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#374151;border-bottom:2px solid #111827;';
  return [
    '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>',
    '<body style="margin:0;padding:24px 0;font-family:Arial,Helvetica,sans-serif;background-color:#f3f4f6;">',
    '<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background-color:#ffffff;">',
    '<tr><td align="center" style="padding:24px 24px 20px 24px;">' + header + '</td></tr>',
    '<tr><td align="center" style="background-color:' + tint + ';padding:28px 24px;">',
    '<p style="margin:0 0 6px 0;font-size:22px;font-weight:bold;color:#111827;">Your statement</p>',
    '<p style="margin:0;font-size:14px;color:#111827;">' + escapeEmailHtml(data.customerName) + ' · ' + count + ' open invoice' + (count === 1 ? '' : 's') + (lateCount ? ' · ' + lateCount + ' late' : '') + '</p>',
    '<p style="margin:24px 0 4px 0;font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#374151;">Total due</p>',
    '<p style="margin:0;font-size:34px;color:' + (lateCount ? '#dc2626' : '#111827') + ';">' + emailMoney(data.totalCents) + '</p>',
    '</td></tr>',
    '<tr><td style="padding:24px 24px 8px 24px;">',
    '<table width="100%" cellpadding="0" cellspacing="0">',
    '<tr>',
    '<th align="left" style="padding:0 0 8px 0;' + th + '">Invoice</th>',
    '<th align="left" style="padding:0 8px 8px 8px;' + th + '">Due</th>',
    '<th align="right" style="padding:0 8px 8px 8px;' + th + '">Balance</th>',
    '<th style="padding:0 0 8px 0;border-bottom:2px solid #111827;"></th>',
    '</tr>',
    rows,
    '<tr>',
    '<td colspan="2" style="padding:14px 0 0 0;font-size:15px;font-weight:bold;color:#111827;">Total due</td>',
    '<td align="right" style="padding:14px 8px 0 8px;font-size:15px;font-weight:bold;color:#111827;white-space:nowrap;">' + emailMoney(data.totalCents) + '</td>',
    '<td></td>',
    '</tr>',
    '</table>',
    '<p style="margin:20px 0 0 0;font-size:13px;line-height:1.5;color:#374151;">Tap Pay next to an invoice to open it and pay by card. Already paid? Thank you, and please disregard it.</p>',
    '</td></tr>',
    '<tr><td align="center" style="padding:24px 24px 28px 24px;">',
    '<table cellpadding="0" cellspacing="0" style="margin:0 auto 16px auto;"><tr><td style="width:160px;border-top:1px solid #d1d5db;font-size:0;line-height:0;">&nbsp;</td></tr></table>',
    '<p style="margin:0;font-size:14px;font-weight:bold;color:#111827;">' + business + '</p>',
    address,
    contacts.length ? '<p style="margin:14px 0 0 0;font-size:14px;line-height:1.6;">' + contacts.join('<br>') + '</p>' : '',
    footer,
    '</td></tr></table>',
    '<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;">',
    '<tr><td align="center" style="padding:16px 24px;font-size:11px;line-height:1.5;color:#6b7280;">',
    'If an email about a payment looks wrong, check with ' + business + ' before paying.',
    '<p style="margin:12px 0 0 0;color:#9ca3af;">Sent with House Pros Hub</p>',
    '</td></tr></table>',
    '</body></html>',
  ].join('\n');
}
