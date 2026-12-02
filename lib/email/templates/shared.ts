/** Shared pieces for the Hub emails: the contact footer and small HTML helpers. Server only. */
import { COMPANY_INFO, COMPANY_WHATSAPP_URL } from '@/lib/constants/company';

/**
 * Footer CTA block: phone, WhatsApp, and email contact buttons for customer-facing emails.
 */
export function getFooterContactCta(): string {
  const tel = COMPANY_INFO.phone ? COMPANY_INFO.phone.replace(/\D/g, '') : '';
  const telHref = tel ? `tel:+${tel}` : '';
  const mailHref = `mailto:${COMPANY_INFO.email.contact}`;
  const whatsappHref = COMPANY_WHATSAPP_URL;

  return `
  <table cellpadding="0" cellspacing="0" align="center" style="margin: 16px 0 20px 0; border-collapse: collapse;">
    <tr>
      ${telHref ? `
      <td style="padding: 0 8px;">
        <a href="${telHref}" style="display: inline-block; padding: 10px 18px; background-color: #000000; color: #ffffff; font-size: 14px; font-weight: bold; text-decoration: none; border-radius: 6px;">&#9742; Call</a>
      </td>
      ` : ''}
      ${whatsappHref ? `
      <td style="padding: 0 8px;">
        <a href="${whatsappHref}" style="display: inline-block; padding: 10px 18px; background-color: #25D366; color: #ffffff; font-size: 14px; font-weight: bold; text-decoration: none; border-radius: 6px;">&#128172; WhatsApp</a>
      </td>
      ` : ''}
      <td style="padding: 0 8px;">
        <a href="${mailHref}" style="display: inline-block; padding: 10px 18px; background-color: #000000; color: #ffffff; font-size: 14px; font-weight: bold; text-decoration: none; border-radius: 6px;">&#9993; Email</a>
      </td>
    </tr>
  </table>`;
}

/** Brand color mixed with white, for a light panel behind the totals (email-safe hex). */
export function emailTint(color: string, strength = 0.1): string {
  const hex = color.replace('#', '');
  const mix = (offset: number) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16);
    return Math.round(255 - (255 - channel) * strength)
      .toString(16)
      .padStart(2, '0');
  };
  return '#' + mix(0) + mix(2) + mix(4);
}

export function escapeEmailHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function emailMoney(cents: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}

export function safeEmailColor(value: string | null | undefined): string {
  return value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : '#000000';
}

export function escapeHtml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
