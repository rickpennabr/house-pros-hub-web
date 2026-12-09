import { NextRequest, NextResponse } from 'next/server';
import { requireContractor } from '@/lib/crm/require-contractor';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { checkRateLimit } from '@/lib/middleware/rateLimit';
import { getExtensionFromMimeType, MAX_FILE_SIZES, validateInvoiceAttachmentMagicBytes } from '@/lib/utils/fileValidation';
import { loadInvoiceEmailBranding } from '@/lib/invoices/reminder';
import { sendFilesEmail } from '@/lib/services/emailService';
import { logCrmActivity } from '@/lib/activity/log';
import { deliveryMode, generateFilesEmail, LINK_DAYS, MAX_FILES, type EmailedFile } from '@/lib/email/send-files';

const BUCKET = 'customer-documents';
const EMAIL_PATTERN = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

interface OutgoingFile {
  name: string;
  path: string;
  sizeBytes: number;
  /** Bytes already in memory (a new upload); existing documents are downloaded when attached. */
  bytes?: Buffer;
}

const text = (value: FormDataEntryValue | null, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

/**
 * POST /api/crm/send-files (multipart): email files to a client, or to any address for them (an HOA).
 * Fields: customerId, to (optional: the client's email), subject, message, file (repeat) for new
 * files, documentId (repeat) for files already in the client's Documents.
 * New files are saved to the client's Documents first. Up to 10MB in total they go as attachments,
 * above that as download links that work for 30 days. Tracked like invoice emails, and logged on
 * the client's timeline.
 */
export async function POST(request: NextRequest) {
  try {
    const { error: authError, user, supabase } = await requireContractor();
    if (authError || !user || !supabase) return authError ?? NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const limited = await checkRateLimit(request, 'upload', user.id);
    if (limited) return limited;

    const form = await request.formData();
    const customerId = text(form.get('customerId'), 40);
    const subject = text(form.get('subject'), 200);
    const message = text(form.get('message'), 5000);
    const uploads = form.getAll('file').filter((item): item is File => item instanceof File && item.size > 0);
    const documentIds = form.getAll('documentId').map((item) => text(item, 40)).filter(Boolean);
    if (!customerId) return NextResponse.json({ error: 'Pick a client' }, { status: 400 });
    if (!subject) return NextResponse.json({ error: 'Add a subject' }, { status: 400 });
    if (uploads.length + documentIds.length === 0) return NextResponse.json({ error: 'Add at least one file' }, { status: 400 });
    if (uploads.length + documentIds.length > MAX_FILES) return NextResponse.json({ error: `Send up to ${MAX_FILES} files at a time` }, { status: 400 });

    const { data: customer } = await supabase
      .from('pro_crm_customers')
      .select('id, email')
      .eq('id', customerId)
      .eq('owner_id', user.id)
      .maybeSingle();
    if (!customer) return NextResponse.json({ error: 'Client not found' }, { status: 404 });
    const to = text(form.get('to'), 320) || customer.email?.trim() || '';
    if (!EMAIL_PATTERN.test(to)) {
      return NextResponse.json({ error: to ? 'That email address does not look right' : 'This client has no email: type one in To' }, { status: 400 });
    }

    // Check every new file before anything is saved.
    const checked: Array<{ file: File; bytes: Buffer; mime: string }> = [];
    for (const file of uploads) {
      if (file.size > MAX_FILE_SIZES.invoiceAttachment) {
        return NextResponse.json({ error: `"${file.name}" is over 20 MB` }, { status: 400 });
      }
      const bytes = Buffer.from(await file.arrayBuffer());
      const sniffed = await validateInvoiceAttachmentMagicBytes(bytes);
      if (!sniffed.isValid || !sniffed.mimeType) {
        return NextResponse.json({ error: `"${file.name}" is not a PDF or a photo (JPG, PNG, WebP)` }, { status: 400 });
      }
      checked.push({ file, bytes, mime: sniffed.mimeType });
    }

    const outgoing: OutgoingFile[] = [];
    if (documentIds.length) {
      const { data: docs } = await supabase
        .from('pro_crm_customer_documents')
        .select('id, file_name, title, file_path, file_size_bytes')
        .eq('owner_id', user.id)
        .eq('customer_id', customerId)
        .in('id', documentIds);
      if ((docs ?? []).length !== documentIds.length) return NextResponse.json({ error: 'A chosen file was not found' }, { status: 404 });
      for (const doc of docs ?? []) {
        outgoing.push({ name: doc.file_name || doc.title || 'file', path: doc.file_path, sizeBytes: Number(doc.file_size_bytes) || 0 });
      }
    }

    // New files go to the client's Documents (they can see them in their portal).
    const saved: string[] = [];
    for (const { file, bytes, mime } of checked) {
      const ext = getExtensionFromMimeType(mime);
      const baseName = file.name.replace(/\.[^.]+$/, '');
      const safeName = baseName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'file';
      const path = `${user.id}/${customerId}/${Date.now()}-${safeName}${ext}`;
      const { data: uploaded, error: uploadError } = await supabase.storage.from(BUCKET).upload(path, bytes, {
        cacheControl: '86400',
        upsert: false,
        contentType: mime,
      });
      if (uploadError || !uploaded) {
        console.error('POST /api/crm/send-files upload', uploadError);
        if (saved.length) await supabase.storage.from(BUCKET).remove(saved);
        return NextResponse.json({ error: `Could not save "${file.name}"` }, { status: 500 });
      }
      saved.push(uploaded.path);
      const { error: insertError } = await supabase.from('pro_crm_customer_documents').insert({
        owner_id: user.id,
        customer_id: customerId,
        kind: 'other',
        title: baseName.slice(0, 160) || 'File',
        file_name: file.name.slice(0, 180),
        file_path: uploaded.path,
        file_size_bytes: file.size,
        content_type: mime,
        visible_to_customer: true,
      });
      if (insertError) console.error('POST /api/crm/send-files document', insertError.message);
      outgoing.push({ name: file.name.slice(0, 180), path: uploaded.path, sizeBytes: file.size, bytes });
    }

    const service = createServiceRoleClient();
    const storage = service.storage.from(BUCKET);
    const mode = deliveryMode(outgoing.map((file) => file.sizeBytes));
    const emailed: EmailedFile[] = [];
    const attachments: Array<{ filename: string; content: Buffer }> = [];
    for (const file of outgoing) {
      if (mode === 'attach') {
        let bytes = file.bytes;
        if (!bytes) {
          const { data, error } = await storage.download(file.path);
          if (error || !data) return NextResponse.json({ error: `Could not read "${file.name}"` }, { status: 500 });
          bytes = Buffer.from(await data.arrayBuffer());
        }
        attachments.push({ filename: file.name, content: bytes });
        emailed.push({ name: file.name, sizeBytes: file.sizeBytes });
      } else {
        const { data, error } = await storage.createSignedUrl(file.path, LINK_DAYS * 24 * 60 * 60, { download: file.name });
        if (error || !data?.signedUrl) return NextResponse.json({ error: `Could not make a link for "${file.name}"` }, { status: 500 });
        emailed.push({ name: file.name, sizeBytes: file.sizeBytes, url: data.signedUrl });
      }
    }

    const branding = await loadInvoiceEmailBranding(supabase as never, user.id, null, null).catch(() => null);
    const brand = { ...(branding ?? {}), businessName: branding?.businessName || 'Your contractor' };
    const result = await sendFilesEmail({
      to,
      subject,
      html: generateFilesEmail(brand, { subject, message, files: emailed }),
      replyTo: branding?.businessEmail ?? null,
      attachments,
      track: { ownerId: user.id, kind: 'files', customerId },
    });
    if (!result.success) {
      return NextResponse.json(
        { error: `${result.error || 'Could not send the email'}${checked.length ? '. The new files are saved in the client’s Documents.' : ''}` },
        { status: 502 }
      );
    }

    const names = outgoing.map((file) => file.name).join(', ');
    await logCrmActivity({
      ownerId: user.id,
      customerId,
      kind: 'files_sent',
      detail: `${outgoing.length === 1 ? '1 file' : `${outgoing.length} files`} to ${to}: ${names}`.slice(0, 300),
    });
    return NextResponse.json({ ok: true, sentTo: to, mode, count: outgoing.length });
  } catch (err) {
    console.error('POST /api/crm/send-files', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
