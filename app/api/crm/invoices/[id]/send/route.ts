import { NextRequest, NextResponse } from 'next/server';
import { requireContractor } from '@/lib/crm/require-contractor';
import { createClient, createServiceRoleClient } from '@/lib/supabase/server';
import { getPublicSiteUrlForEmail } from '@/lib/utils/publicSiteUrl';
import { sendInvoiceEmail } from '@/lib/services/emailService';
import { recordInvoiceReceived } from '@/lib/places/timeline';
import { loadInvoiceEmailBranding } from '@/lib/invoices/reminder';
import { getOrCreateInvoicePayLink } from '@/lib/invoices/payLink';
import { resolveInvoiceDueDate } from '@/lib/invoices/invoiceDueOnReceipt';
import { getOwnedBusinessId } from '@/lib/auth/ownedBusiness';
import { postCrmDocToCustomerChat, type ChatDocResult } from '@/lib/chat/post-crm-doc';
import { NO_EMAIL, parseSendChannels, sendOutcomeError } from '@/lib/crm/send-channels';
import { loadHubInvite } from '@/lib/email/hub-invite';
import { withHubInviteForPreview } from '@/lib/email/hub-invite-send';
import { generateInvoiceEmail } from '@/lib/utils/emailTemplates';

/**
 * POST /api/crm/invoices/[id]/send
 * Sends the invoice by email and as a Pay card in the customer's Hub chat
 * (channels: ['email', 'chat'] by default). One channel missing does not stop the other.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { error: authError, user } = await requireContractor();
    if (authError || !user) return authError;

    const { id } = await params;
    if (!id) return NextResponse.json({ error: 'Invoice ID required' }, { status: 400 });

    const body = await request.json().catch(() => ({}));
    const message = typeof body.message === 'string' ? body.message.trim() || undefined : undefined;
    const channels = parseSendChannels(body.channels);

    const supabase = await createClient();
    const { data: row, error } = await supabase
      .from('pro_crm_invoices')
      .select('id, customer_id, invoice_number, amount_cents, status, business_id, company_display, payment_applied_cents, invoice_date, due_date, payment_terms')
      .eq('id', id)
      .eq('owner_id', user.id)
      .single();

    if (error || !row) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    if (row.status === 'cancelled') {
      return NextResponse.json({ error: 'This invoice is cancelled' }, { status: 400 });
    }

    const customerId = row.customer_id;
    if (!customerId) return NextResponse.json({ error: 'Invoice has no customer' }, { status: 400 });

    const { data: customerRow } = await supabase
      .from('pro_crm_customers')
      .select('*')
      .eq('id', customerId)
      .single();

    // A company's accounts payable email gets the invoice; the main email gets a copy.
    const billingEmail = (customerRow as { billing_email?: string | null } | null)?.billing_email?.trim() || null;
    const mainEmail = customerRow?.email?.trim() || null;
    const toEmail = billingEmail ?? mainEmail;
    const copyEmail = billingEmail && mainEmail && mainEmail.toLowerCase() !== billingEmail.toLowerCase() ? mainEmail : null;

    const branding = await loadInvoiceEmailBranding(supabase, user.id, row.business_id ?? null, row.company_display);

    // Same pattern as estimate send: token INSERT RLS + nested estimate/invoice checks can fail under WITH CHECK.
    const serviceSupabase = createServiceRoleClient();
    const { data: tokenRow, error: tokenErr } = await serviceSupabase
      .from('pro_invoice_view_tokens')
      .insert({ invoice_id: id, expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() })
      .select('token')
      .single();

    if (tokenErr || !tokenRow) {
      return NextResponse.json({ error: 'Failed to create view token' }, { status: 500 });
    }

    const baseUrl = getPublicSiteUrlForEmail(request);
    const locale = request.headers.get('x-next-intl-locale') || 'en';
    const viewUrl = `${baseUrl}/${locale}/invoices/view?token=${(tokenRow as { token: string }).token}`;

    // Marked paid counts as paid even when no payment amount was recorded.
    const balanceCents = row.status === 'paid' ? 0 : Math.max(0, row.amount_cents - (row.payment_applied_cents ?? 0));

    let sentTo: string | null = null;
    let emailError: string | null = null;
    if (channels.email) {
      if (!toEmail) {
        emailError = NO_EMAIL;
      } else {
        const emailResult = await sendInvoiceEmail(
          { ...branding, invoiceNumber: row.invoice_number, amountCents: row.amount_cents, balanceCents, viewUrl, message },
          toEmail,
          copyEmail,
          // House Pros Hub block: open it in the Hub, or join free.
          await loadHubInvite(serviceSupabase, customerId, { businessName: branding.businessName, baseUrl, locale, businessId: row.business_id ?? null }),
          { ownerId: user.id, kind: 'invoice', customerId, invoiceId: id }
        );
        if (emailResult.success) sentTo = toEmail;
        else emailError = emailResult.error ?? 'Failed to send email';
      }
    }

    // Hub chat: the Pay card, only while something is still owed.
    let chat: ChatDocResult | null = null;
    if (channels.chat && balanceCents > 0) {
      const link = await getOrCreateInvoicePayLink(serviceSupabase, id, baseUrl, locale);
      chat = link
        ? await postCrmDocToCustomerChat(serviceSupabase, {
            ownerId: user.id,
            businessId: row.business_id ?? (await getOwnedBusinessId(user.id)),
            customerId,
            note: message,
            doc: {
              kind: 'invoice',
              share: {
                token: link.token,
                invoiceId: row.id,
                invoiceNumber: String(row.invoice_number),
                amountCents: balanceCents,
                dueDate: resolveInvoiceDueDate(row.invoice_date, row.due_date, row.payment_terms),
                kind: 'invoice',
              },
            },
          })
        : { posted: false, reason: 'failed' };
    }

    const failure = sendOutcomeError({ sentTo, emailError, chat, channels });
    if (failure) return NextResponse.json({ error: failure }, { status: 400 });

    if (row.status === 'draft') {
      await supabase
        .from('pro_crm_invoices')
        .update({ status: 'sent' })
        .eq('id', id)
        .eq('owner_id', user.id);
    }

    const { error: eventError } = await supabase.from('pro_crm_document_events').insert({
      owner_id: user.id,
      invoice_id: id,
      actor_id: user.id,
      action: 'sent',
      payload: { to: sentTo, chat: chat?.posted === true },
    });
    if (eventError) console.error('invoice sent event', eventError.message);

    await recordInvoiceReceived({
      customerId,
      invoiceId: row.id,
      invoiceNumber: row.invoice_number,
      amountCents: row.amount_cents ?? 0,
      ownerId: user.id,
    });

    return NextResponse.json({
      ok: true,
      sentTo,
      chat: chat?.posted === true,
      chatSkipped: chat && !chat.posted ? chat.reason : null,
      emailError,
    });
  } catch (err) {
    console.error('POST /api/crm/invoices/[id]/send', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * GET /api/crm/invoices/[id]/send?message=
 * Email preview for Review & Send: who it goes to, the subject and the HTML (with the House Pros Hub
 * block). Nothing is sent and no link is made; the button points at a sample link.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { error: authError, user } = await requireContractor();
    if (authError || !user) return authError;
    const { id } = await params;
    const message = request.nextUrl.searchParams.get('message')?.trim() || undefined;

    const supabase = await createClient();
    const { data: row } = await supabase
      .from('pro_crm_invoices')
      .select('id, customer_id, invoice_number, amount_cents, status, business_id, company_display, payment_applied_cents')
      .eq('id', id)
      .eq('owner_id', user.id)
      .single();
    if (!row) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });

    const { data: customerRow } = row.customer_id
      ? await supabase.from('pro_crm_customers').select('*').eq('id', row.customer_id).single()
      : { data: null };
    const billingEmail = (customerRow as { billing_email?: string | null } | null)?.billing_email?.trim() || null;
    const to = billingEmail ?? (customerRow?.email?.trim() || null);

    const branding = await loadInvoiceEmailBranding(supabase, user.id, row.business_id ?? null, row.company_display);
    const baseUrl = getPublicSiteUrlForEmail(request);
    const locale = request.headers.get('x-next-intl-locale') || 'en';
    const balanceCents = row.status === 'paid' ? 0 : Math.max(0, row.amount_cents - (row.payment_applied_cents ?? 0));
    const html = await withHubInviteForPreview(
      generateInvoiceEmail({
        ...branding,
        invoiceNumber: row.invoice_number,
        amountCents: row.amount_cents,
        balanceCents,
        viewUrl: `${baseUrl}/${locale}/invoices/view?token=preview`,
        message,
      }),
      // Preview: the QR picture sits inside the HTML (a sent email carries it as an attachment).
      await loadHubInvite(createServiceRoleClient(), row.customer_id, { businessName: branding.businessName, baseUrl: request.nextUrl.origin, locale, businessId: row.business_id ?? null })
    );
    return NextResponse.json({ to, subject: `Invoice #${row.invoice_number} from ${branding.businessName}`, html });
  } catch (err) {
    console.error('GET /api/crm/invoices/[id]/send', err);
    return NextResponse.json({ error: 'Could not load the email preview' }, { status: 500 });
  }
}
