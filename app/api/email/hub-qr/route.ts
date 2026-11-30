import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { hubInviteTarget, type HubInviteKind } from '@/lib/email/hub-invite';

/**
 * GET /api/email/hub-qr?kind=join|places&locale=en
 * The QR code PNG in the House Pros Hub block of document emails. Public (inboxes load it without a
 * sign-in) and fixed: it only ever points at the Hub's sign-up or My Places page.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const kind: HubInviteKind = params.get('kind') === 'places' ? 'places' : 'join';
  const locale = /^[a-z]{2}$/.test(params.get('locale') ?? '') ? (params.get('locale') as string) : 'en';
  const png = await QRCode.toBuffer(hubInviteTarget(kind, locale), {
    type: 'png',
    margin: 1,
    width: 264,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#ffffff' },
  });
  return new NextResponse(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=86400, immutable',
    },
  });
}
