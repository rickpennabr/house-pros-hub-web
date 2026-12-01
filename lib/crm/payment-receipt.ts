import { createServiceRoleClient } from '@/lib/supabase/server';
import { sendPaymentReceiptEmail } from '@/lib/services/emailService';
import { loadInvoiceEmailBranding } from '@/lib/invoices/reminder';
import { loadHubInvite } from '@/lib/email/hub-invite';
import { afterJobPayment, jobPaymentState, receiptJobContext } from '@/lib/crm/job-continuity';

export type ReceiptResult = 'sent' | 'skipped' | 'failed';

/**
 * Email a receipt. A missing address or mail failure does not undo the payment.
 */
export async function emailPaymentReceipt(input: {
  customerId: string;
  /** The pro, for their logo, color and contact details. */
  ownerId: string;
  businessId: string | null;
  companyDisplay?: unknown;
  totalCents?: number | null;
  paymentDate?: string | null;
  invoiceId: string;
  invoiceNumber: string;
  paidCents: number;
  balanceCents: number;
  method: string;
  baseUrl: string | null;
  locale?: string;
}): Promise<ReceiptResult> {
  // Every payment comes through here: a paid deposit asks the pro for the start date (ProBot).
  try {
    const job = await jobPaymentState(createServiceRoleClient(), input.invoiceId);
    await afterJobPayment({ ownerId: input.ownerId, invoiceId: input.invoiceId, balanceCents: input.balanceCents, job });
  } catch (error) {
    console.error('[emailPaymentReceipt] next step failed', error);
  }
  if (!input.baseUrl) return 'skipped';
  try {
    const supabase = createServiceRoleClient();
    const { data: customer } = await supabase
      .from('pro_crm_customers')
      .select('email')
      .eq('id', input.customerId)
      .single();
    const toEmail = customer?.email?.trim();
    if (!toEmail) return 'skipped';

    // Same logo, color, contact details and footer as the invoice email.
    const branding = await loadInvoiceEmailBranding(supabase as never, input.ownerId, input.businessId, input.companyDisplay ?? null);

    let viewUrl: string | null = null;
    const { data: tokenRow } = await supabase
      .from('pro_invoice_view_tokens')
      .insert({
        invoice_id: input.invoiceId,
        expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      })
      .select('token')
      .single();
    if (tokenRow?.token) {
      const locale = input.locale || 'en';
      viewUrl = `${input.baseUrl}/${locale}/invoices/view?token=${tokenRow.token}`;
    }

    // Where the job stands, for "What happens next" (deposit in, more to bill, or all paid).
    const { nextSteps } = await receiptJobContext(input.invoiceId, branding.businessName, input.balanceCents);

    const result = await sendPaymentReceiptEmail(
      {
        ...branding,
        invoiceNumber: input.invoiceNumber,
        totalCents: input.totalCents ?? null,
        paymentDate: input.paymentDate ?? null,
        paidCents: input.paidCents,
        balanceCents: input.balanceCents,
        method: input.method,
        viewUrl,
        nextSteps,
      },
      toEmail,
      branding.businessEmail,
      await loadHubInvite(supabase, input.customerId, { businessName: branding.businessName, baseUrl: input.baseUrl, locale: input.locale })
    );
    return result.success ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}
