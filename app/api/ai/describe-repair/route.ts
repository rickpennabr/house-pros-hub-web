import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { checkRateLimit } from '@/lib/middleware/rateLimit';
import { validateFileMagicBytes } from '@/lib/utils/fileValidation';
import { describeRepair, describeRepairConfigured, MAX_DESCRIBE_PHOTOS } from '@/lib/ai/describe-repair';

/** Vision models can take a while; allow Gemini then the fallbacks. */
export const maxDuration = 60;

const MAX_BYTES = 8 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * POST /api/ai/describe-repair (multipart: one to three "file" photos, optional "draft", "locale")
 * Quick FIX description step. Guests use Quick FIX before they sign in, so no account is needed;
 * the limit is per user when signed in, per IP otherwise.
 */
export async function POST(request: NextRequest) {
  try {
    let userId: string | undefined;
    try {
      const supabase = await createClient();
      const { data } = await supabase.auth.getUser();
      userId = data.user?.id;
    } catch {
      userId = undefined;
    }
    const limited = await checkRateLimit(request, 'aiDescribe', userId);
    if (limited) return limited;
    if (!describeRepairConfigured()) return NextResponse.json({ error: 'AI descriptions are not set up yet.' }, { status: 503 });

    const form = await request.formData();
    const files = form.getAll('file').filter((entry): entry is File => entry instanceof File).slice(0, MAX_DESCRIBE_PHOTOS);
    const images: { data: Buffer; mimeType: string }[] = [];
    for (const file of files) {
      if (file.size === 0 || file.size > MAX_BYTES) continue;
      const data = Buffer.from(await file.arrayBuffer());
      const check = await validateFileMagicBytes(data);
      if (check.isValid && check.mimeType && IMAGE_TYPES.has(check.mimeType)) images.push({ data, mimeType: check.mimeType });
    }
    if (images.length === 0) return NextResponse.json({ error: 'Add a JPEG, PNG or WebP photo first.' }, { status: 400 });

    const draft = typeof form.get('draft') === 'string' ? String(form.get('draft')).slice(0, 1000) : '';
    const locale = typeof form.get('locale') === 'string' ? String(form.get('locale')) : 'en';
    const description = await describeRepair({ images, locale, draft });
    return NextResponse.json({ description });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not write a description.';
    console.error('POST /api/ai/describe-repair', err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
