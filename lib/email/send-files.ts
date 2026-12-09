/**
 * Send files by email (CRM > Client portal > Send files): message templates, placeholders, whether
 * the files go as attachments or as download links, and the branded email itself.
 * Pure: no database, no network (the route in app/api/crm/send-files does the rest).
 */
import { brandedEmail, escapeEmail, type EmailBrand } from '@/lib/email/branded-layout';

/** Up to this many bytes in total, the files ride along as real attachments; above, as download links. */
export const ATTACH_LIMIT_BYTES = 10 * 1024 * 1024;
/** Download links in the email work this long. */
export const LINK_DAYS = 30;
export const MAX_FILES = 10;

export interface EmailTemplate {
  id: string;
  name: string;
  subject: string;
  body: string;
  /** Built into the Hub (cannot be deleted). */
  builtIn?: boolean;
}

export const BUILT_IN_TEMPLATES: EmailTemplate[] = [
  {
    id: 'builtin-files',
    name: 'Files for you',
    subject: 'Files from {business}',
    body: 'Hi {first_name},\n\nHere are the files for {address}. Let me know if you have any questions.\n\nThank you,\n{business}',
    builtIn: true,
  },
  {
    id: 'builtin-hoa',
    name: 'HOA submission',
    subject: 'HOA submission for {address}',
    body: 'Hi {first_name},\n\nAttached is the drawing for your HOA submission for {address}. Please review it and send it to your HOA, or let me know if you would like any changes first.\n\nThank you,\n{business}',
    builtIn: true,
  },
  {
    id: 'builtin-approval',
    name: 'Drawings for approval',
    subject: 'Drawings for your approval: {project}',
    body: 'Hi {first_name},\n\nHere are the drawings for {project}. Please look them over and reply to approve, or tell me what you would like changed.\n\nThank you,\n{business}',
    builtIn: true,
  },
  {
    id: 'builtin-permit',
    name: 'Permit copy',
    subject: 'Permit for {address}',
    body: 'Hi {first_name},\n\nAttached is a copy of the permit for {address}. Please keep it for your records.\n\nThank you,\n{business}',
    builtIn: true,
  },
];

export interface TemplateValues {
  client?: string | null;
  firstName?: string | null;
  address?: string | null;
  project?: string | null;
  business?: string | null;
}

/**
 * Fill {client}, {first_name}, {address}, {project} and {business}. A missing value becomes a
 * plain word ("your property", "your project", "there") so a template never shows a placeholder.
 */
export function fillTemplate(text: string, values: TemplateValues): string {
  const clean = (value: string | null | undefined) => value?.replace(/\s+/g, ' ').trim() || '';
  const firstName = clean(values.firstName) || clean(values.client).split(' ')[0] || 'there';
  const map: Record<string, string> = {
    client: clean(values.client) || 'there',
    first_name: firstName,
    address: clean(values.address) || 'your property',
    project: clean(values.project) || 'your project',
    business: clean(values.business) || 'our team',
  };
  return text.replace(/\{(client|first_name|address|project|business)\}/g, (_match, key: string) => map[key]);
}

/** Attach the files when they are small enough in total; otherwise send download links. */
export function deliveryMode(sizesBytes: number[]): 'attach' | 'links' {
  const total = sizesBytes.reduce((sum, size) => sum + Math.max(0, size || 0), 0);
  return total <= ATTACH_LIMIT_BYTES ? 'attach' : 'links';
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface EmailedFile {
  name: string;
  sizeBytes: number;
  /** Download link (links mode); absent when the file is attached. */
  url?: string | null;
}

/** The branded email: the pro's message, then the list of files (attached, or links that expire). */
export function generateFilesEmail(brand: EmailBrand, input: { subject: string; message: string; files: EmailedFile[] }): string {
  const linked = input.files.some((file) => file.url);
  const rows = input.files
    .map((file) => {
      const size = formatFileSize(file.sizeBytes);
      const name = escapeEmail(file.name);
      const label = file.url
        ? '<a href="' + escapeEmail(file.url) + '" style="color:#111827;font-weight:bold;text-decoration:underline;">' + name + '</a>'
        : '<span style="color:#111827;font-weight:bold;">' + name + '</span>';
      return (
        '<tr><td style="padding:10px 0;border-bottom:1px solid #e5e7eb;font-size:14px;">' + label + '</td>' +
        '<td align="right" style="padding:10px 0;border-bottom:1px solid #e5e7eb;font-size:13px;color:#6b7280;white-space:nowrap;">' +
        escapeEmail(size) + '</td></tr>'
      );
    })
    .join('');
  const count = input.files.length;
  const listTitle = linked
    ? `${count === 1 ? 'Your file' : `Your ${count} files`} (tap to download)`
    : `${count === 1 ? 'The file is' : `The ${count} files are`} attached to this email`;
  const bodyHtml =
    '<p style="margin:8px 0 4px 0;font-size:13px;font-weight:bold;color:#374151;">' + escapeEmail(listTitle) + '</p>' +
    '<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 8px 0;">' + rows + '</table>';
  return brandedEmail({
    brand,
    heading: input.subject,
    paragraphs: [input.message],
    bodyHtml,
    finePrint: linked ? `Download links work for ${LINK_DAYS} days. Reply to this email if you need the files again.` : null,
    preheader: input.message.replace(/\s+/g, ' ').slice(0, 120),
  });
}
