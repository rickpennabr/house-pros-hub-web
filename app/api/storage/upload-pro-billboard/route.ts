import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { resolveBusiness } from '@/lib/booking/catalogAccess';
import { BILLBOARD_BUCKET } from '@/lib/billboard/types';
import { checkCsrfToken } from '@/lib/middleware/csrf';
import { checkRateLimit } from '@/lib/middleware/rateLimit';
import { createClient, createServiceRoleClient } from '@/lib/supabase/server';
import {
  ALLOWED_BILLBOARD_MEDIA_TYPES,
  getExtensionFromMimeType,
  validateFileSize,
} from '@/lib/utils/fileValidation';

const bodySchema = z.object({
  businessId: z.string().min(1),
  contentType: z.enum(ALLOWED_BILLBOARD_MEDIA_TYPES),
  size: z.number().int().positive(),
  csrfToken: z.string().optional(),
});

/**
 * POST /api/storage/upload-pro-billboard
 * Step 1 of a billboard upload. The owner asks for a one-time link and the browser sends the file
 * straight to storage with it, so big videos never pass through this server (Vercel stops request
 * bodies at 4.5MB). Step 2 is ./confirm, which checks the file's real type and size.
 * Body: { businessId, contentType, size }. Header: X-CSRF-Token.
 * Response: { signedUrl, path }
 */
export async function POST(request: NextRequest) {
  try {
    const rateLimitResponse = await checkRateLimit(request, 'upload');
    if (rateLimitResponse) return rateLimitResponse;

    const raw = await request.json().catch(() => null);
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: 'media_invalid' }, { status: 400 });
    const { businessId, contentType, size } = parsed.data;

    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return NextResponse.json({ error: 'forbidden' }, { status: 401 });

    const userRateLimit = await checkRateLimit(request, 'upload', auth.user.id);
    if (userRateLimit) return userRateLimit;

    const csrfResponse = await checkCsrfToken(request, auth.user.id, raw);
    if (csrfResponse) return csrfResponse;

    const business = await resolveBusiness(businessId);
    if (!business || business.owner_id !== auth.user.id) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 });
    }

    const isVideo = contentType.startsWith('video/');
    if (!validateFileSize(size, isVideo ? 'billboardVideo' : 'billboardImage')) {
      return NextResponse.json({ error: isVideo ? 'video_too_big' : 'image_too_big' }, { status: 400 });
    }

    const path = `${business.id}/${randomUUID()}${getExtensionFromMimeType(contentType)}`;
    const storage = createServiceRoleClient();
    const { data, error } = await storage.storage.from(BILLBOARD_BUCKET).createSignedUploadUrl(path);
    if (error || !data) {
      console.error('Pro Billboard sign upload', error);
      return NextResponse.json({ error: 'upload_failed' }, { status: 500 });
    }
    return NextResponse.json({ signedUrl: data.signedUrl, path: data.path });
  } catch (error) {
    console.error('POST /api/storage/upload-pro-billboard', error);
    return NextResponse.json({ error: 'upload_failed' }, { status: 500 });
  }
}
