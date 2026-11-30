import QRCode from 'qrcode';
import { withHubInvite, type HubInvite } from '@/lib/email/hub-invite';

/** Content id of the QR picture attached inside the email (`<img src="cid:hub-qr">`). */
const QR_CID = 'hub-qr';

export interface HubInviteMail {
  html: string;
  /** Resend attachments: the QR picture, inline, so it shows without loading anything from the web. Left out when there is none. */
  attachments?: { filename: string; content: Buffer; contentType: string; inlineContentId: string }[];
}

/**
 * The email HTML with the House Pros Hub block, ready to send. The QR code travels inside the email
 * (an inline attachment) instead of a web link, so inboxes show it even before the site has the
 * QR route, and when images from links are blocked. Without an invite the email is unchanged.
 */
export async function withHubInviteForSending(html: string, invite: HubInvite | null | undefined): Promise<HubInviteMail> {
  if (!invite) return { html };
  try {
    const png = await QRCode.toBuffer(invite.url, { type: 'png', margin: 1, width: 264, errorCorrectionLevel: 'M' });
    return {
      html: withHubInvite(html, { ...invite, qrImageUrl: `cid:${QR_CID}` }),
      attachments: [{ filename: 'house-pros-hub-qr.png', content: png, contentType: 'image/png', inlineContentId: QR_CID }],
    };
  } catch {
    // No QR picture: the block still goes, with its button.
    return { html: withHubInvite(html, { ...invite, qrImageUrl: null }) };
  }
}

/**
 * The email HTML with the House Pros Hub block for the in-app preview. The QR picture is put
 * inside the HTML (a data: image): the preview frame is sandboxed, so it cannot load it from a link.
 */
export async function withHubInviteForPreview(html: string, invite: HubInvite | null | undefined): Promise<string> {
  if (!invite) return html;
  try {
    const dataUrl = await QRCode.toDataURL(invite.url, { margin: 1, width: 264, errorCorrectionLevel: 'M' });
    return withHubInvite(html, { ...invite, qrImageUrl: dataUrl });
  } catch {
    return withHubInvite(html, { ...invite, qrImageUrl: null });
  }
}
