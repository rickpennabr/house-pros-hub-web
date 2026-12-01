import { logCrmActivity } from '@/lib/activity/log';
import { NextRequest, NextResponse } from 'next/server';
import { createClient, createServiceRoleClient } from '@/lib/supabase/server';
import { requireContractor } from '@/lib/crm/require-contractor';
import { getPublicSiteUrlForEmail } from '@/lib/utils/publicSiteUrl';
import { sendEstimateReviewEmail } from '@/lib/services/emailService';
import { loadInvoiceEmailBranding } from '@/lib/invoices/reminder';
import { recordEstimateReceived } from '@/lib/places/timeline';
import { getOwnedBusinessId } from '@/lib/auth/ownedBusiness';
import { estimateLinesPreview, postCrmDocToCustomerChat, type ChatDocResult } from '@/lib/chat/post-crm-doc';
import { NO_EMAIL, parseSendChannels, sendOutcomeError } from '@/lib/crm/send-channels';
import { loadHubInvite } from '@/lib/email/hub-invite';
import { withHubInviteForPreview } from '@/lib/email/hub-invite-send';
import { generateEstimateReviewEmail } from '@/lib/utils/emailTemplates';

/**
 * POST /api/crm/estimates/[id]/send
 * Sends the estimate to the customer by email and as an Approve card in their Hub chat
 * (channels: ['email', 'chat'] by default), and marks draft estimates as sent.
 * One channel missing (no email, or no Hub account) does not stop the other.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { error: authError, user } = await requireContractor();
    if (authError || !user) return authError;

    const { id } = await params;
    if (!id) return NextResponse.json({ error: 'Estimate ID required' }, { status: 400 });

    const body = await request.json().catch(() => ({}));
    const message = typeof body.message === 'string' ? body.message.trim() || undefined : undefined;
    const channels = parseSendChannels(body.channels);

    const supabase = await createClient();
    const { data: row, error } = await supabase
      .from('pro_crm_estimates')
      .select('id, customer_id, display_id, amount_cents, deposit_cents, status, due_date, job_area, line_items')
      .eq('id', id)
      .eq('owner_id', user.id)
      .single();
    if (error || !row) {
      console.error('[POST /api/crm/estimates/[id]/send] estimate load failed', { estimateId: id, error: error?.message });
      return NextResponse.json({ error: 'Estimate not found' }, { status: 404 });
    }
    if (!row.customer_id) return NextResponse.json({ error: 'Estimate has no customer' }, { status: 400 });
    if (row.status === 'declined') return NextResponse.json({ error: 'This estimate was declined' }, { status: 400 });

    const { data: customer } = await supabase
      .from('pro_crm_customers')
      .select('email')
      .eq('id', row.customer_id)
      .single();
    const toEmail = typeof customer?.email === 'string' && customer.email.trim() ? customer.email.trim() : null;

    // Token insert uses service role: RLS INSERT on pro_estimate_view_tokens often fails because the
    // policy's EXISTS (…) subquery on pro_crm_estimates does not evaluate reliably under WITH CHECK.
    // Ownership is already enforced above via .eq('owner_id', user.id).
    const serviceSupabase = createServiceRoleClient();
    const { data: tokenRow, error: tokenErr } = await serviceSupabase
      .from('pro_estimate_view_tokens')
      .insert({ estimate_id: id, expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() })
      .select('token')
      .single();
    if (tokenErr || !tokenRow) {
      console.error('[POST /api/crm/estimates/[id]/send] token insert failed', { estimateId: id, message: tokenErr?.message });
      return NextResponse.json({ error: 'Failed to create view token' }, { status: 500 });
    }
    const token = (tokenRow as { token: string }).token;

    const baseUrl = getPublicSiteUrlForEmail(request);
    const locale = request.headers.get('x-next-intl-locale') || 'en';
    const reviewUrl = `${baseUrl}/${locale}/estimates/view?token=${token}`;
    const estimateNumber = String(row.display_id ?? row.id.slice(0, 8));

    // Same logo, color and contact details as the pro's invoice emails.
    const brand = await loadInvoiceEmailBranding(supabase as never, user.id, null, null).catch(() => null);
    const { data: biz } = await supabase
      .from('businesses')
      .select('business_name, business_logo')
      .eq('owner_id', user.id)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();
    const businessName = brand?.businessName || biz?.business_name || 'Your pro';

    // Email
    let sentTo: string | null = null;
    let emailError: string | null = null;
    if (channels.email) {
      if (!toEmail) {
        emailError = NO_EMAIL;
      } else {
        const emailResult = await sendEstimateReviewEmail(
          {
            businessName,
            brand,
            estimateNumber,
            amountCents: row.amount_cents ?? 0,
            validUntilDate: row.due_date,
            reviewUrl,
            message,
          },
          toEmail,
          // House Pros Hub block: open it in the Hub, or join free.
          await loadHubInvite(serviceSupabase, row.customer_id, { businessName, baseUrl, locale }),
          // Delivered or bounced comes back from Resend (lib/email/delivery.ts).
          { ownerId: user.id, kind: 'estimate', customerId: row.customer_id, estimateId: row.id }
        );
        if (emailResult.success) sentTo = toEmail;
        else {
          emailError = emailResult.error ?? 'Failed to send email';
          console.error('[POST /api/crm/estimates/[id]/send] email failed', { estimateId: id, error: emailError });
        }
      }
    }

    // Hub chat: the Approve card the customer can act on from the app.
    let chat: ChatDocResult | null = null;
    if (channels.chat) {
      chat = await postCrmDocToCustomerChat(serviceSupabase, {
        ownerId: user.id,
        businessId: await getOwnedBusinessId(user.id),
        customerId: row.customer_id,
        note: message,
        doc: {
          kind: 'estimate',
          share: {
            token,
            estimateId: row.id,
            estimateNumber,
            amountCents: row.amount_cents ?? 0,
            depositCents: row.deposit_cents ?? 0,
            status: row.status === 'accepted' ? 'accepted' : 'sent',
            validUntilDate: row.due_date,
            businessName,
            businessLogo: biz?.business_logo ?? null,
            viewUrl: reviewUrl,
            lineItemsPreview: estimateLinesPreview(row.line_items),
          },
        },
      });
    }

    const failure = sendOutcomeError({ sentTo, emailError, chat, channels });
    if (failure) return NextResponse.json({ error: failure }, { status: 400 });

    if (row.status === 'draft') {
      await supabase
        .from('pro_crm_estimates')
        .update({ status: 'sent' })
        .eq('id', id)
        .eq('owner_id', user.id);
    }

    await recordEstimateReceived({
      customerId: row.customer_id,
      estimateId: row.id,
      estimateNumber,
      amountCents: row.amount_cents ?? 0,
      jobArea: row.job_area,
      ownerId: user.id,
    });

    const chatPosted = chat?.posted === true;
    await logCrmActivity({
      ownerId: user.id,
      customerId: row.customer_id,
      kind: 'estimate_sent',
      estimateId: row.id,
      detail: [sentTo, chatPosted ? 'Hub chat' : null].filter(Boolean).join(' + '),
    });
    return NextResponse.json({
      ok: true,
      sentTo,
      chat: chatPosted,
      chatSkipped: chat && !chat.posted ? chat.reason : null,
      emailError,
    });
  } catch (err) {
    console.error('POST /api/crm/estimates/[id]/send', err);
    return NextResponse.json(
      {
        error: 'Internal server error',
        details: process.env.NODE_ENV === 'development' && err instanceof Error ? err.message : undefined,
      },
      { status: 500 }
    );
  }
}

/**
 * GET /api/crm/estimates/[id]/send?message=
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
      .from('pro_crm_estimates')
      .select('id, customer_id, display_id, amount_cents, due_date')
      .eq('id', id)
      .eq('owner_id', user.id)
      .single();
    if (!row) return NextResponse.json({ error: 'Estimate not found' }, { status: 404 });

    const { data: customer } = row.customer_id
      ? await supabase.from('pro_crm_customers').select('email').eq('id', row.customer_id).single()
      : { data: null };
    const to = typeof customer?.email === 'string' && customer.email.trim() ? customer.email.trim() : null;

    const brand = await loadInvoiceEmailBranding(supabase as never, user.id, null, null).catch(() => null);
    const { data: biz } = await supabase
      .from('businesses')
      .select('business_name')
      .eq('owner_id', user.id)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();
    const businessName = brand?.businessName || biz?.business_name || 'Your pro';
    const baseUrl = getPublicSiteUrlForEmail(request);
    const locale = request.headers.get('x-next-intl-locale') || 'en';
    const estimateNumber = String(row.display_id ?? row.id.slice(0, 8));
    const html = await withHubInviteForPreview(
      generateEstimateReviewEmail({
        businessName,
        brand,
        estimateNumber,
        amountCents: row.amount_cents ?? 0,
        validUntilDate: row.due_date,
        reviewUrl: `${baseUrl}/${locale}/estimates/view?token=preview`,
        message,
      }),
      // Preview: the QR picture sits inside the HTML (a sent email carries it as an attachment).
      await loadHubInvite(createServiceRoleClient(), row.customer_id, { businessName, baseUrl: request.nextUrl.origin, locale })
    );
    return NextResponse.json({ to, subject: `Estimate #${estimateNumber} from ${businessName}`, html });
  } catch (err) {
    console.error('GET /api/crm/estimates/[id]/send', err);
    return NextResponse.json({ error: 'Could not load the email preview' }, { status: 500 });
  }
}
