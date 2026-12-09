/**
 * Did the customer get the email? Customer emails (estimate, invoice, payment reminder, statement)
 * keep the id Resend gave them (migration 203). Resend's delivery webhook then reports delivered,
 * delayed, bounced or complained (marked as spam); the news goes on the customer's timeline, the
 * activity bell and ProBot's event memory. Never throws: tracking must not break sending.
 * Resend delivery webhooks are free. Server only.
 */
import { createServiceRoleClient } from '@/lib/supabase/server';
import { logCrmActivity } from '@/lib/activity/log';

export interface EmailTrack {
  ownerId: string;
  /** files: Send files (migration 208). */
  kind: 'estimate' | 'invoice' | 'reminder' | 'statement' | 'files';
  customerId?: string | null;
  estimateId?: string | null;
  invoiceId?: string | null;
}

export type DeliveryStatus = 'sent' | 'delivered' | 'delayed' | 'bounced' | 'complained';

/** Resend event type -> our status (other events are ignored). */
const EVENT_STATUS: Record<string, DeliveryStatus> = {
  'email.delivered': 'delivered',
  'email.delivery_delayed': 'delayed',
  'email.bounced': 'bounced',
  'email.complained': 'complained',
  // Resend could not send it at all (for example a rejected address): same as a bounce for the pro.
  'email.failed': 'bounced',
};

export function isDeliveryEvent(type: unknown): boolean {
  return typeof type === 'string' && type in EVENT_STATUS;
}

/** A later event never takes back a final one: bounced and complained stay; delivered beats sent and delayed. */
const RANK: Record<DeliveryStatus, number> = { sent: 0, delayed: 1, delivered: 2, bounced: 3, complained: 4 };

export function nextStatus(current: DeliveryStatus, incoming: DeliveryStatus): DeliveryStatus {
  return RANK[incoming] > RANK[current] ? incoming : current;
}

type Db = {
  from: (table: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
};

function db(): Db {
  return createServiceRoleClient() as unknown as Db;
}

/** After a successful send: remember which document this Resend email is. */
export async function recordEmailSent(track: EmailTrack | null | undefined, resendEmailId: string | null | undefined, toEmail: string): Promise<void> {
  if (!track || !resendEmailId) return;
  try {
    const { error } = await db().from('pro_crm_email_deliveries').insert({
      owner_id: track.ownerId,
      resend_email_id: resendEmailId,
      kind: track.kind,
      customer_id: track.customerId ?? null,
      estimate_id: track.estimateId ?? null,
      invoice_id: track.invoiceId ?? null,
      to_email: toEmail.slice(0, 320),
    });
    if (error) console.error('[recordEmailSent]', error.message);
  } catch (error) {
    console.error('[recordEmailSent]', error instanceof Error ? error.message : error);
  }
}

const KIND_WORD: Record<EmailTrack['kind'], string> = {
  estimate: 'Estimate',
  invoice: 'Invoice',
  reminder: 'Payment reminder',
  statement: 'Statement',
  files: 'Files',
};

interface ResendEvent {
  type?: unknown;
  data?: { email_id?: unknown; bounce?: { message?: unknown } | null; failed?: { reason?: unknown } | null };
}

/** Handle one Resend delivery event. Returns false for unknown emails (not tracked) and bad payloads. */
export async function handleDeliveryEvent(payload: unknown): Promise<boolean> {
  const event = payload as ResendEvent;
  const incoming = typeof event?.type === 'string' ? EVENT_STATUS[event.type] : undefined;
  const emailId = typeof event?.data?.email_id === 'string' ? event.data.email_id : '';
  if (!incoming || !emailId) return false;
  try {
    const { data: row } = await db()
      .from('pro_crm_email_deliveries')
      .select('id, owner_id, kind, customer_id, estimate_id, invoice_id, to_email, status')
      .eq('resend_email_id', emailId)
      .maybeSingle();
    if (!row) return false;
    const status = nextStatus(row.status as DeliveryStatus, incoming);
    if (status === row.status) return true;
    const rawReason = event.data?.bounce?.message ?? event.data?.failed?.reason;
    const reason = typeof rawReason === 'string' ? rawReason.slice(0, 200) : null;
    await db()
      .from('pro_crm_email_deliveries')
      .update({ status, detail: reason, updated_at: new Date().toISOString() })
      .eq('id', row.id);
    // Delayed is temporary (Resend keeps trying): only the outcome goes on the timeline.
    if (status === 'delivered' || status === 'bounced' || status === 'complained') {
      await logCrmActivity({
        ownerId: row.owner_id,
        customerId: row.customer_id,
        kind: status === 'delivered' ? 'email_delivered' : status === 'bounced' ? 'email_bounced' : 'email_complained',
        estimateId: row.estimate_id,
        invoiceId: row.invoice_id,
        detail: `${KIND_WORD[row.kind as EmailTrack['kind']] ?? 'Email'} to ${row.to_email}${reason ? ` · ${reason}` : ''}`,
      });
    }
    return true;
  } catch (error) {
    console.error('[handleDeliveryEvent]', error instanceof Error ? error.message : error);
    return false;
  }
}
