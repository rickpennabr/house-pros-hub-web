import { NextRequest, NextResponse } from 'next/server';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { requireContractor } from '@/lib/crm/require-contractor';
import { checkRateLimit } from '@/lib/middleware/rateLimit';
import { getExtensionFromMimeType, MAX_FILE_SIZES, validateChatAttachmentMagicBytes } from '@/lib/utils/fileValidation';
import { readReceipt } from '@/lib/ai/read-receipt';

/** Kept in the chat-attachments bucket: the receipt reader only opens files from there (no other URLs). */
const BUCKET = 'chat-attachments';
const PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);

/**
 * POST /api/crm/expenses/receipt: one receipt photo (form field "file").
 * Saves the photo and reads it (store, total, date, category, items) the same way ProBot does.
 * Returns { receiptUrl, draft } where draft is null when the photo could not be read as a receipt.
 * Nothing is saved as an expense here: the form opens filled in and the pro saves it.
 */
export async function POST(request: NextRequest) {
  try {
    const { error: authError, user } = await requireContractor();
    if (authError || !user) return authError!;
    const limited = await checkRateLimit(request, 'upload', user.id);
    if (limited) return limited;

    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File)) return NextResponse.json({ error: 'No photo sent' }, { status: 400 });
    if (file.size > MAX_FILE_SIZES.chat) {
      const mb = Math.round(MAX_FILE_SIZES.chat / (1024 * 1024));
      return NextResponse.json({ error: `The photo is over ${mb}MB` }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const sniffed = await validateChatAttachmentMagicBytes(buffer, file.name);
    if (!sniffed.isValid || !sniffed.mimeType || !PHOTO_TYPES.has(sniffed.mimeType)) {
      return NextResponse.json({ error: 'Send a photo of the receipt (JPG, PNG, WebP or HEIC)' }, { status: 400 });
    }

    const safeName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60) || 'receipt';
    const path = `expense-receipts/${user.id}/${Date.now()}-${safeName}${getExtensionFromMimeType(sniffed.mimeType)}`;
    const storage = createServiceRoleClient().storage.from(BUCKET);
    const { data: uploaded, error: uploadError } = await storage.upload(path, buffer, {
      cacheControl: '86400',
      upsert: false,
      contentType: sniffed.mimeType,
    });
    if (uploadError || !uploaded) {
      console.error('POST /api/crm/expenses/receipt upload', uploadError);
      return NextResponse.json({ error: 'Could not save the photo' }, { status: 500 });
    }
    const receiptUrl = storage.getPublicUrl(uploaded.path).data.publicUrl;

    const draft = await readReceipt({ url: receiptUrl, name: file.name, contentType: sniffed.mimeType }).catch(() => null);
    return NextResponse.json({ receiptUrl, draft });
  } catch (err) {
    console.error('POST /api/crm/expenses/receipt', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
