/** The admin notice for a message that came into the Hub inbox. Server only. */
import { brandedEmail, hubEmailBrand } from '@/lib/email/branded-layout';

/** Longest message text copied into the notice. */
const MAX_TEXT = 8000;

/** The sender's HTML as plain text: their markup, images and links never run inside a Hub-branded email. */
function textFromHtml(html: string): string {
  return html
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>(?!\n)/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface IncomingEmailNotificationData {
  fromEmail: string;
  fromName?: string;
  toEmail: string;
  subject?: string;
  textContent?: string;
  htmlContent?: string;
  receivedAt: string;
  hasAttachments: boolean;
  attachmentCount: number;
  emailId?: string;
}

/**
 * Generate HTML email template for incoming email notification to admin
 */
export function generateIncomingEmailNotification(
  emailData: IncomingEmailNotificationData
): string {
  const fromDisplay = emailData.fromName
    ? `${emailData.fromName} <${emailData.fromEmail}>`
    : emailData.fromEmail;

  const subject = emailData.subject || '(No Subject)';
  const text = (emailData.textContent?.trim() || (emailData.htmlContent ? textFromHtml(emailData.htmlContent) : '') || 'No content available');
  const shown = text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text;

  const receivedDate = new Date(emailData.receivedAt).toLocaleString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });

  return brandedEmail({
    brand: hubEmailBrand(),
    heading: 'New Email Received',
    subheading: subject,
    preheader: `${fromDisplay}: ${subject}`,
    details: [
      { label: 'From', value: fromDisplay, strong: true },
      { label: 'To', value: emailData.toEmail },
      { label: 'Subject', value: subject },
      { label: 'Received', value: receivedDate },
      ...(emailData.hasAttachments ? [{ label: 'Attachments', value: `${emailData.attachmentCount} file(s)` }] : []),
    ],
    paragraphs: [shown],
    finePrint: `This is an automated notification of an incoming email to ${emailData.toEmail}.${emailData.emailId ? ` Email ID: ${emailData.emailId}` : ''}`,
  });
}
