import { escapeEmail } from '@/lib/email/branded-layout';
import { PRODUCTION_SITE_URL } from '@/lib/utils/publicSiteUrl';

/**
 * The House Pros Hub block at the bottom of every document a pro emails a customer (estimate,
 * invoice, reminder, receipt, statement). Customers already on the Hub are asked to open it there;
 * the rest are invited to sign up, with a QR code for their phone (like the printed flyer).
 */
export interface HubInvite {
  /** The customer already has a Hub account linked to this pro's contact. */
  member: boolean;
  /** Where the button and QR code go. */
  url: string;
  /** PNG of the QR code (a hosted image: inboxes block data: images). */
  qrImageUrl: string | null;
  /** The pro's name, for "…with Santos General Services". */
  businessName: string;
}

export type HubInviteKind = 'join' | 'places';

/** Where a kind of invite leads (production site, so a printed or forwarded QR always works). */
export function hubInviteTarget(kind: HubInviteKind, locale: string, site = PRODUCTION_SITE_URL): string {
  const lang = /^[a-z]{2}$/.test(locale) ? locale : 'en';
  return kind === 'places'
    ? `${site}/${lang}/myplaces`
    : `${site}/${lang}/signup?role=customer&returnUrl=${encodeURIComponent(`/${lang}/myplaces`)}`;
}

/** Build the invite for a customer: `portalUserId` set means they are on the Hub. */
export function hubInviteFor(options: {
  portalUserId: string | null | undefined;
  businessName: string;
  locale: string;
  /** Base of this site for the QR image (the email's own links). */
  baseUrl: string;
}): HubInvite {
  const kind: HubInviteKind = options.portalUserId ? 'places' : 'join';
  const lang = /^[a-z]{2}$/.test(options.locale) ? options.locale : 'en';
  return {
    member: kind === 'places',
    url: hubInviteTarget(kind, lang),
    qrImageUrl: `${options.baseUrl}/api/email/hub-qr?kind=${kind}&locale=${lang}`,
    businessName: options.businessName,
  };
}

const FEATURES: [string, string][] = [
  ['My Places', 'your house, its activity and timeline'],
  ['Estimates', 'request and approve estimates'],
  ['Invoices', 'receive invoices and pay online'],
  ['Images', 'photos and videos of the work on your house'],
  ['Book a visit', 'book an appointment with your pro'],
  ['Chat', 'message your pro or ask ProBot'],
];

/** The block's HTML (a 600px table, same width as the email card). */
export function hubInviteHtml(invite: HubInvite, site = PRODUCTION_SITE_URL): string {
  const url = escapeEmail(invite.url);
  const business = escapeEmail(invite.businessName);
  const logo = '<img src="' + escapeEmail(`${site}/hph-logo-2.3.png`) + '" alt="House Pros Hub" height="40" style="display:block;max-height:40px;max-width:180px;" />';
  const button = (label: string) =>
    '<a href="' + url + '" style="display:inline-block;padding:12px 28px;background-color:#dc2626;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none;border-radius:8px;">' + escapeEmail(label) + '</a>';
  const qr = invite.qrImageUrl
    ? '<td width="140" valign="top" style="padding:0 16px 0 0;"><a href="' + url + '"><img src="' + escapeEmail(invite.qrImageUrl) + '" alt="QR code: House Pros Hub" width="132" height="132" style="display:block;width:132px;height:132px;border:2px solid #000000;border-radius:8px;" /></a>' +
      '<p style="margin:6px 0 0 0;font-size:11px;color:#6b7280;text-align:center;">Scan with your phone</p></td>'
    : '';

  const body = invite.member
    ? '<p style="margin:0 0 6px 0;font-size:18px;font-weight:bold;color:#111827;">It is in your House Pros Hub</p>' +
      '<p style="margin:0 0 14px 0;font-size:14px;line-height:1.55;color:#374151;">Open My Places to see this with your estimates, invoices, payments and photos of the work, book a visit, or chat with ' + business + ' and ProBot.</p>' +
      button('Open My Places')
    : '<p style="margin:0 0 6px 0;font-size:18px;font-weight:bold;color:#111827;">Add your house to House Pros Hub, free</p>' +
      '<p style="margin:0 0 10px 0;font-size:14px;line-height:1.55;color:#374151;">Your house under one place and one system, with ' + business + ' and every pro you use:</p>' +
      '<table cellpadding="0" cellspacing="0" style="margin:0 0 14px 0;">' +
      FEATURES.map(
        ([title, text]) =>
          '<tr><td valign="top" style="padding:2px 8px 2px 0;font-size:14px;color:#dc2626;font-weight:bold;">&#10003;</td>' +
          '<td style="padding:2px 0;font-size:14px;line-height:1.45;color:#111827;"><strong>' + escapeEmail(title) + '</strong> — ' + escapeEmail(text) + '</td></tr>'
      ).join('') +
      '</table>' +
      button('Join the Hub free');

  // Gmail folds text that repeats an earlier email in the thread behind "•••" (a resend, a reminder).
  // A hidden code, new on every email, keeps the block from looking repeated, so it always shows.
  const mark = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const hidden = '<span style="display:none;font-size:0;line-height:0;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;color:transparent;">' + mark + '</span>';

  return [
    '<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:16px auto 0 auto;background-color:#ffffff;border-top:4px solid #dc2626;">',
    '<tr><td style="padding:0;font-size:0;line-height:0;">' + hidden + '</td></tr>',
    '<tr><td style="padding:20px 24px 8px 24px;">' + logo + '</td></tr>',
    '<tr><td style="padding:8px 24px 24px 24px;"><table width="100%" cellpadding="0" cellspacing="0"><tr>',
    qr,
    '<td valign="top">' + body + '</td>',
    '</tr></table></td></tr>',
    '<tr><td style="padding:0 24px 20px 24px;font-size:12px;color:#6b7280;">Find. Connect. Get it done. · <a href="' + escapeEmail(site) + '" style="color:#dc2626;text-decoration:none;">' + escapeEmail(site.replace(/^https?:\/\//, '')) + '</a>' + hidden + '</td></tr>',
    '</table>',
  ].join('\n');
}

/** Put the block under the email card (before </body>). Without an invite the email is unchanged. */
export function withHubInvite(html: string, invite: HubInvite | null | undefined): string {
  if (!invite) return html;
  const block = hubInviteHtml(invite);
  const at = html.lastIndexOf('</body>');
  return at >= 0 ? html.slice(0, at) + block + '\n' + html.slice(at) : html + block;
}

/** Loose Supabase shape this needs (service role or the pro's client). */
interface Reader {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: unknown) => {
        maybeSingle: () => PromiseLike<{ data: unknown }>;
        eq: (column: string, value: unknown) => { limit: (n: number) => { maybeSingle: () => PromiseLike<{ data: unknown }> } };
      };
    };
  };
}

/**
 * The invite for a CRM contact: My Places when they are on the Hub, otherwise Join. Never throws.
 * It names the pro by their Hub business (e.g. "The Paver Pro", as on the invoice), not the legal
 * company on the email: the invoice's business when given, else the pro's active business, else businessName.
 */
export async function loadHubInvite(
  db: unknown,
  customerId: string | null | undefined,
  options: { businessName: string; baseUrl: string; locale?: string | null; businessId?: string | null }
): Promise<HubInvite | null> {
  if (!customerId) return null;
  try {
    const reader = db as Reader;
    const { data } = await reader.from('pro_crm_customers').select('portal_user_id, owner_id').eq('id', customerId).maybeSingle();
    const contact = data as { portal_user_id?: string | null; owner_id?: string | null } | null;
    let hubName: string | null = null;
    if (options.businessId) {
      const { data: biz } = await reader.from('businesses').select('business_name').eq('id', options.businessId).maybeSingle();
      hubName = (biz as { business_name?: string | null } | null)?.business_name?.trim() || null;
    }
    if (!hubName && contact?.owner_id) {
      const { data: biz } = await reader
        .from('businesses')
        .select('business_name')
        .eq('owner_id', contact.owner_id)
        .eq('is_active', true)
        .limit(1)
        .maybeSingle();
      hubName = (biz as { business_name?: string | null } | null)?.business_name?.trim() || null;
    }
    return hubInviteFor({
      portalUserId: contact?.portal_user_id ?? null,
      businessName: hubName || options.businessName,
      locale: options.locale || 'en',
      baseUrl: options.baseUrl,
    });
  } catch {
    return null;
  }
}
