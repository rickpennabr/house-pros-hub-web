import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { resolveBusiness } from '@/lib/booking/catalogAccess';
import { BILLBOARD_BUCKET } from '@/lib/billboard/types';
import { checkCsrfToken } from '@/lib/middleware/csrf';
import { checkRateLimit } from '@/lib/middleware/rateLimit';
import { createClient, createServiceRoleClient } from '@/lib/supabase/server';
import { validateBillboardMedia, validateFileSize } from '@/lib/utils/fileValidation';

const bodySchema = z.object({
  businessId: z.string().min(1),
  path: z.string().min(1).max(200),
  csrfToken: z.string().optional(),
});

/** Enough of the file's start to tell a JPEG, PNG, WebP, MP4, WebM or MOV apart. */
const SNIFF_BYTES = 4100;

/**
 * POST /api/storage/upload-pro-billboard/confirm
 * Step 2 of a billboard upload: the browser has sent the file straight to storage. Read its first
 * bytes, check it really is a photo or video of an allowed type and size, and hand back its public
 * URL. Anything else is deleted.
 * Body: { businessId, path }. Header: X-CSRF-Token.
 * Response: { url, kind }
 */
export async function POST(request: NextRequest) {
  try {
    const rateLimitResponse = await checkRateLimit(request, 'upload');
    if (rateLimitResponse) return rateLimitResponse;

    const raw = await request.json().catch(() => null);
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: 'media_invalid' }, { status: 400 });
    const { businessId, path } = parsed.data;

    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return NextResponse.json({ error: 'forbidden' }, { status: 401 });

    const csrfResponse = await checkCsrfToken(request, auth.user.id, raw);
    if (csrfResponse) return csrfResponse;

    const business = await resolveBusiness(businessId);
    if (!business || business.owner_id !== auth.user.id) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 });
    }
    // Only a file this business was given a link for: {businessId}/{uuid}.{ext}
    const expected = new RegExp(`^${business.id}/[0-9a-f-]{36}\\.(jpg|jpeg|png|webp|mp4|webm|mov)$`, 'i');
    if (!expected.test(path)) return NextResponse.json({ error: 'media_invalid' }, { status: 400 });

    const storage = createServiceRoleClient();
    const bucket = storage.storage.from(BILLBOARD_BUCKET);
    const { data: pub } = bucket.getPublicUrl(path);

    const head = await fetch(pub.publicUrl, { headers: { Range: `bytes=0-${SNIFF_BYTES - 1}` }, cache: 'no-store' });
    if (!head.ok) return NextResponse.json({ error: 'upload_failed' }, { status: 400 });
    // "bytes 0-4099/181234567" gives the whole size; a small file may answer 200 with its length.
    const range = head.headers.get('content-range');
    const total = Number(range?.split('/')[1] ?? head.headers.get('content-length') ?? NaN);
    const bytes = new Uint8Array(await head.arrayBuffer()).slice(0, SNIFF_BYTES);

    const sniffed = await validateBillboardMedia(bytes);
    const reject = async (code: string) => {
      await bucket.remove([path]).catch(() => {});
      return NextResponse.json({ error: code }, { status: 400 });
    };
    if (!sniffed.isValid || !sniffed.kind) return reject('media_invalid');
    if (!Number.isFinite(total) || !validateFileSize(total, sniffed.kind === 'video' ? 'billboardVideo' : 'billboardImage')) {
      return reject(sniffed.kind === 'video' ? 'video_too_big' : 'image_too_big');
    }

    return NextResponse.json({ url: pub.publicUrl, kind: sniffed.kind });
  } catch (error) {
    console.error('POST /api/storage/upload-pro-billboard/confirm', error);
    return NextResponse.json({ error: 'upload_failed' }, { status: 500 });
  }
}
