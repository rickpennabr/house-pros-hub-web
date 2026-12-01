import { createServiceRoleClient } from '@/lib/supabase/server';
import { brandedEmail, type EmailBrand } from '@/lib/email/branded-layout';
import { loadInvoiceEmailBranding } from '@/lib/invoices/reminder';
import { loadHubInvite } from '@/lib/email/hub-invite';
import { withHubInviteForSending } from '@/lib/email/hub-invite-send';
import { getResendClient, getResendFromEmail } from '@/lib/utils/resend';
import { contactDisplayName } from '@/lib/crm/contact-name';
import { postDepositPaidCard } from '@/lib/probot/morning';
import { receiptNextSteps } from '@/lib/crm/receipt-next-steps';
import { normalizeLinks } from '@/lib/utils/normalizeLinks';
import { pickReviewUrl } from '@/lib/crm/review-url';

export { pickReviewUrl } from '@/lib/crm/review-url';

/**
 * What comes after an approval or a payment, so a job keeps moving:
 *  1. Deposit paid → ProBot asks the pro for the start date → the customer gets it by email.
 *  2. Start date close → the customer gets "Your job starts Tuesday".
 *  3. Project done → ProBot card: final invoice, ask for a review, maintenance plan (hardscape).
 *  4. Job paid in full → a review request a few days later (once in a while per customer).
 */

type Db = ReturnType<typeof createServiceRoleClient>;
// Columns from migration 202 are not in the generated types yet.
type AnyDb = { from: (table: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Review requests: wait after the last payment, and never more often than this per customer. */
export const REVIEW_DELAY_DAYS = 3;
export const REVIEW_GAP_DAYS = 180;
/** "Your job starts ..." goes out this many days before the start date. */
export const START_NOTICE_DAYS = 2;

const DAY_MS = 86_400_000;

export interface JobPaymentState {
  estimateId: string | null;
  estimateTotalCents: number | null;
  estimateBilledCents: number;
  firstInvoiceOfJob: boolean;
  hasProject: boolean;
  /** Every invoice of the job is paid and the estimate is all billed. */
  jobPaidInFull: boolean;
}

/** Where the job behind an invoice stands: billed so far, deposit or not, all paid. */
export async function jobPaymentState(db: Db, invoiceId: string): Promise<JobPaymentState> {
  const empty: JobPaymentState = { estimateId: null, estimateTotalCents: null, estimateBilledCents: 0, firstInvoiceOfJob: false, hasProject: false, jobPaidInFull: false };
  const { data: invoice } = await db.from('pro_crm_invoices').select('estimate_id, status').eq('id', invoiceId).maybeSingle();
  if (!invoice) return empty;
  if (!invoice.estimate_id) return { ...empty, jobPaidInFull: invoice.status === 'paid' };
  const [{ data: estimate }, { data: jobInvoices }, { data: projects }] = await Promise.all([
    db.from('pro_crm_estimates').select('amount_cents').eq('id', invoice.estimate_id).maybeSingle(),
    db.from('pro_crm_invoices').select('id, amount_cents, status, created_at').eq('estimate_id', invoice.estimate_id).order('created_at'),
    db.from('pro_crm_projects').select('id').eq('estimate_id', invoice.estimate_id).limit(1),
  ]);
  const billed = (jobInvoices ?? []).filter((row) => row.status !== 'cancelled');
  const billedCents = billed.reduce((sum, row) => sum + (row.amount_cents ?? 0), 0);
  const total = estimate?.amount_cents ?? null;
  return {
    estimateId: invoice.estimate_id,
    estimateTotalCents: total,
    estimateBilledCents: billedCents,
    firstInvoiceOfJob: billed[0]?.id === invoiceId,
    hasProject: Boolean(projects?.length),
    jobPaidInFull: billed.every((row) => row.status === 'paid') && (total == null || billedCents >= total),
  };
}

/** "What happens next" lines for a receipt. */
export function nextStepsFor(job: JobPaymentState, businessName: string, invoiceBalanceCents: number): string[] {
  return receiptNextSteps({
    businessName,
    invoiceBalanceCents,
    estimateTotalCents: job.estimateTotalCents,
    estimateBilledCents: job.estimateBilledCents,
    firstInvoiceOfJob: job.firstInvoiceOfJob,
    hasProject: job.hasProject,
  });
}

/**
 * After any payment: when it paid off the first invoice of a job that has more to bill (the
 * deposit) and the job has no start date yet, ProBot asks the pro for the start date.
 */
export async function afterJobPayment(input: { ownerId: string; invoiceId: string; balanceCents: number; job: JobPaymentState }): Promise<void> {
  const { job } = input;
  if (input.balanceCents > 0 || !job.estimateId || !job.firstInvoiceOfJob) return;
  if (job.estimateTotalCents == null || job.estimateBilledCents >= job.estimateTotalCents) return;
  const db = createServiceRoleClient();
  const { data: project } = await db.from('pro_crm_projects').select('start_date').eq('estimate_id', job.estimateId).limit(1).maybeSingle();
  if (project?.start_date) return;
  await postDepositPaidCard(input.ownerId, input.invoiceId);
}

const longDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

async function customerAndBrand(db: Db, ownerId: string, customerId: string) {
  const [{ data: customer }, brand] = await Promise.all([
    db.from('pro_crm_customers').select('id, email, first_name, last_name, display_name, company_name').eq('id', customerId).maybeSingle(),
    loadInvoiceEmailBranding(db as never, ownerId, null, null),
  ]);
  return { customer, brand: brand as EmailBrand, email: customer?.email?.trim() || null };
}

async function sendCustomerEmail(
  db: Db,
  input: { customerId: string; to: string; subject: string; html: string; replyTo: string | null; businessName: string; baseUrl: string; locale?: string },
): Promise<boolean> {
  const invite = await loadHubInvite(db, input.customerId, { businessName: input.businessName, baseUrl: input.baseUrl, locale: input.locale });
  const mail = await withHubInviteForSending(input.html, invite);
  const { error } = await getResendClient().emails.send({
    from: getResendFromEmail(),
    to: input.to,
    subject: input.subject,
    html: mail.html,
    ...(input.replyTo ? { replyTo: input.replyTo } : {}),
    ...(mail.attachments ? { attachments: mail.attachments } : {}),
  });
  if (error) console.error('[job-continuity] email failed', error.message);
  return !error;
}

/**
 * The pro set the start date (ProBot's Deposit paid card): put it on the job's project (made from
 * the estimate when there is none yet) and tell the customer. Returns the project id.
 */
export async function setJobStartDate(input: { ownerId: string; estimateId: string; startDate: string; baseUrl: string; locale?: string }): Promise<{ projectId: string; emailed: boolean } | { error: string }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate)) return { error: 'Pick a start date' };
  const db = createServiceRoleClient();
  const { data: estimate } = await db
    .from('pro_crm_estimates')
    .select('id, owner_id, customer_id, display_id, job_area, place_id')
    .eq('id', input.estimateId)
    .maybeSingle();
  if (!estimate || estimate.owner_id !== input.ownerId) return { error: 'Estimate not found' };

  const soon = Date.parse(`${input.startDate}T12:00:00`) - Date.now() < START_NOTICE_DAYS * DAY_MS;
  const { data: existing } = await db.from('pro_crm_projects').select('id').eq('estimate_id', estimate.id).limit(1).maybeSingle();
  let projectId = existing?.id ?? null;
  if (projectId) {
    const { error } = await db.from('pro_crm_projects').update({ start_date: input.startDate }).eq('id', projectId);
    if (error) return { error: error.message };
  } else {
    const { data: customer } = await db.from('pro_crm_customers').select('first_name, last_name, display_name, company_name').eq('id', estimate.customer_id).maybeSingle();
    const name = [estimate.job_area, customer ? contactDisplayName(customer) : null].filter(Boolean).join(' · ') || `Job #${estimate.display_id}`;
    const { data: created, error } = await db
      .from('pro_crm_projects')
      .insert({ owner_id: input.ownerId, customer_id: estimate.customer_id, estimate_id: estimate.id, name: name.slice(0, 200), status: 'planned', start_date: input.startDate, place_id: estimate.place_id ?? null })
      .select('id')
      .single();
    if (error || !created) return { error: error?.message || 'Could not create the project' };
    projectId = created.id;
  }
  // The confirmation covers a start within two days; later ones also get the reminder.
  await (db as unknown as AnyDb).from('pro_crm_projects').update({ start_notice_sent_at: soon ? new Date().toISOString() : null }).eq('id', projectId);

  const { brand, email, customer } = await customerAndBrand(db, input.ownerId, estimate.customer_id);
  if (!email) return { projectId, emailed: false };
  const firstName = customer?.first_name?.trim() || (customer ? contactDisplayName(customer) : '');
  const html = brandedEmail({
    brand,
    heading: 'Your start date is set',
    subheading: `Estimate #${estimate.display_id}`,
    highlight: { label: 'Work starts', value: longDate(input.startDate) },
    paragraphs: [firstName ? `Hi ${firstName},` : null, `${brand.businessName} has you on the schedule.`],
    nextSteps: {
      title: 'Before the crew arrives',
      steps: [
        'Make sure the work area is clear and the crew can get in (gate code, pets inside, parking for the truck).',
        `You will get a reminder ${START_NOTICE_DAYS} days before. Weather can move outdoor work; ${brand.businessName} will tell you if it does.`,
        'Questions? Reply to this email.',
      ],
    },
  });
  const emailed = await sendCustomerEmail(db, {
    customerId: estimate.customer_id,
    to: email,
    subject: `${brand.businessName}: your job starts ${longDate(input.startDate)}`,
    html,
    replyTo: brand.businessEmail ?? null,
    businessName: brand.businessName,
    baseUrl: input.baseUrl,
    locale: input.locale,
  });
  return { projectId, emailed };
}

function googleReviewUrlFromLinks(links: unknown): string | null {
  const google = normalizeLinks(links).find((link) => link.type === 'google');
  return google?.url?.trim() || null;
}

/** Google review URL when set; otherwise the Hub business feedback page. */
async function reviewUrl(db: Db, ownerId: string, baseUrl: string, locale = 'en'): Promise<string | null> {
  const { data } = await db
    .from('businesses')
    .select('slug, links')
    .eq('owner_id', ownerId)
    .eq('is_active', true)
    .order('created_at')
    .limit(1)
    .maybeSingle();
  return pickReviewUrl({
    googleReviewUrl: googleReviewUrlFromLinks(data?.links),
    slug: data?.slug,
    baseUrl,
    locale,
  });
}

/**
 * Ask a customer for a review (pro's tap on the Job done card, or the job paid in full a few days
 * ago). Uses the Google Reviews link when set on the business; otherwise the Hub feedback page.
 * Skipped when they were asked in the last REVIEW_GAP_DAYS, have no email, or there is no review
 * URL. `offerMaintenance` adds a line about a maintenance plan (hardscape: sealing).
 */
export async function sendReviewRequest(input: { ownerId: string; customerId: string; baseUrl: string; locale?: string; offerMaintenance?: boolean; force?: boolean }): Promise<'sent' | 'skipped' | 'failed'> {
  const db = createServiceRoleClient();
  const anyDb = db as unknown as AnyDb;
  const { data: row } = await anyDb.from('pro_crm_customers').select('review_requested_at').eq('id', input.customerId).maybeSingle();
  const last = (row as { review_requested_at?: string | null } | null)?.review_requested_at;
  if (!input.force && last && Date.now() - Date.parse(last) < REVIEW_GAP_DAYS * DAY_MS) return 'skipped';
  const url = await reviewUrl(db, input.ownerId, input.baseUrl, input.locale);
  if (!url) return 'skipped';
  const { brand, email, customer } = await customerAndBrand(db, input.ownerId, input.customerId);
  if (!email) return 'skipped';
  const firstName = customer?.first_name?.trim() || '';
  const html = brandedEmail({
    brand,
    heading: 'How did we do?',
    subheading: `Thank you for choosing ${brand.businessName}`,
    paragraphs: [
      firstName ? `Hi ${firstName},` : null,
      `Thank you for your business. If you are happy with the work, a short review helps ${brand.businessName} more than anything else. It takes a minute.`,
      'Something not right? Reply to this email and we will make it right.',
      input.offerMaintenance
        ? 'Keep it looking new: pavers last longer and keep their color when they are cleaned and sealed every 2–3 years. Reply if you would like a maintenance plan.'
        : null,
    ],
    button: { label: 'Leave a review', url },
  });
  const sent = await sendCustomerEmail(db, {
    customerId: input.customerId,
    to: email,
    subject: `How did ${brand.businessName} do?`,
    html,
    replyTo: brand.businessEmail ?? null,
    businessName: brand.businessName,
    baseUrl: input.baseUrl,
    locale: input.locale,
  });
  if (sent) await anyDb.from('pro_crm_customers').update({ review_requested_at: new Date().toISOString() }).eq('id', input.customerId);
  return sent ? 'sent' : 'failed';
}

/** Daily: "Your job starts ..." reminders for planned projects starting within START_NOTICE_DAYS. */
export async function sendStartNotices(baseUrl: string, today: string): Promise<number> {
  const db = createServiceRoleClient();
  const until = new Date(Date.parse(`${today}T12:00:00Z`) + START_NOTICE_DAYS * DAY_MS).toISOString().slice(0, 10);
  const { data: projects, error } = await (db as unknown as AnyDb)
    .from('pro_crm_projects')
    .select('id, owner_id, customer_id, name, start_date')
    .eq('status', 'planned')
    .is('start_notice_sent_at', null)
    .gte('start_date', today)
    .lte('start_date', until)
    .limit(200);
  if (error) return 0; // Before migration 202.
  let sent = 0;
  for (const project of (projects ?? []) as Array<{ id: string; owner_id: string; customer_id: string; name: string; start_date: string }>) {
    // Claim it first so a second run never sends twice.
    await (db as unknown as AnyDb).from('pro_crm_projects').update({ start_notice_sent_at: new Date().toISOString() }).eq('id', project.id);
    const { brand, email, customer } = await customerAndBrand(db, project.owner_id, project.customer_id);
    if (!email) continue;
    const firstName = customer?.first_name?.trim() || '';
    const html = brandedEmail({
      brand,
      heading: `Your job starts ${longDate(project.start_date).split(',')[0]}`,
      subheading: project.name,
      highlight: { label: 'Start date', value: longDate(project.start_date) },
      paragraphs: [firstName ? `Hi ${firstName},` : null, `${brand.businessName} is getting ready for your job.`],
      nextSteps: {
        title: 'Please have ready',
        steps: [
          'A clear work area and a way in for the crew (gate code, pets inside).',
          'Room for the truck, trailer or material delivery near the work area.',
          'Questions or a change of plans? Reply to this email.',
        ],
      },
    });
    const ok = await sendCustomerEmail(db, {
      customerId: project.customer_id,
      to: email,
      subject: `Reminder: ${brand.businessName} starts your job ${longDate(project.start_date)}`,
      html,
      replyTo: brand.businessEmail ?? null,
      businessName: brand.businessName,
      baseUrl,
    });
    if (ok) sent += 1;
  }
  return sent;
}

/** Daily: review requests for jobs paid in full REVIEW_DELAY_DAYS ago (up to two weeks back). */
export async function sendDueReviewRequests(baseUrl: string): Promise<number> {
  const db = createServiceRoleClient();
  const now = Date.now();
  const { data: payments } = await db
    .from('pro_crm_invoice_payments')
    .select('invoice_id, owner_id, created_at')
    .is('voided_at', null)
    .lte('created_at', new Date(now - REVIEW_DELAY_DAYS * DAY_MS).toISOString())
    .gte('created_at', new Date(now - 14 * DAY_MS).toISOString())
    .limit(500);
  const seen = new Set<string>();
  let sent = 0;
  for (const payment of payments ?? []) {
    if (seen.has(payment.invoice_id)) continue;
    seen.add(payment.invoice_id);
    const { data: invoice } = await db.from('pro_crm_invoices').select('customer_id, status').eq('id', payment.invoice_id).maybeSingle();
    if (!invoice || invoice.status !== 'paid') continue;
    const job = await jobPaymentState(db, payment.invoice_id);
    if (!job.jobPaidInFull) continue;
    let offerMaintenance = false;
    if (job.estimateId) {
      const { data: estimate } = await db.from('pro_crm_estimates').select('source, agreement_kind').eq('id', job.estimateId).maybeSingle();
      if ((estimate as { agreement_kind?: string | null } | null)?.agreement_kind === 'maintenance') continue;
      offerMaintenance = (estimate as { source?: string | null } | null)?.source === 'proquote_hardscape';
    }
    const result = await sendReviewRequest({ ownerId: payment.owner_id, customerId: invoice.customer_id, baseUrl, offerMaintenance });
    if (result === 'sent') sent += 1;
  }
  return sent;
}

/** Shared by the receipt: the job state and "What happens next". */
export async function receiptJobContext(invoiceId: string, businessName: string, balanceCents: number) {
  const db = createServiceRoleClient();
  const job = await jobPaymentState(db, invoiceId);
  return { job, nextSteps: nextStepsFor(job, businessName, Math.max(0, balanceCents)) };
}
