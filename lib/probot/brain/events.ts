/**
 * ProBot's event memory: what happened in a pro's business lately, as a few lines for the business
 * owner's turns. Built from records the Hub already keeps: follow-up cards (approved, deposit
 * paid, job done, still waiting), payments, and customers opening an estimate or invoice. So
 * ProBot can say "Bruce paid the deposit yesterday, want to set the start date?" without being
 * asked. No new table. Server only (the loader); the formatter is pure and tested.
 */
import { createServiceRoleClient } from '@/lib/supabase/server';
import { contactDisplayName } from '@/lib/crm/contact-name';
import { briefMoney } from '@/lib/probot/brief-text';
import type { CrmDb } from '@/lib/crm/crm-scope';
import type { ChatProbotFollowup } from '@/lib/types/chat';

/** How far back events count. */
export const EVENT_DAYS = 7;
/** Most lines in the note. */
const MAX_LINES = 8;

export type BusinessEvent =
  | { type: 'card'; kind: ChatProbotFollowup['kind']; status: 'open' | 'snoozed' | 'sent' | 'done'; at: string; customer: string; label: string }
  | { type: 'payment'; at: string; customer: string; label: string; amountCents: number }
  | { type: 'viewed'; at: string; customer: string; label: string }
  /** An email the pro sent did not arrive (bounced) or was marked as spam. */
  | { type: 'email_problem'; at: string; customer: string; label: string; spam: boolean };

const CARD_WORDS: Partial<Record<ChatProbotFollowup['kind'], string>> = {
  estimate_accepted: 'approved estimate',
  deposit_paid: 'paid the deposit on invoice',
  project_completed: 'job marked done:',
  invoice_unpaid: 'unpaid invoice',
  estimate_waiting: 'has not answered estimate',
  project_starting: 'job starting:',
  project_finishing: 'job finishing:',
};

/** What the pro still has to do on an open card. */
const NEXT_STEP: Partial<Record<ChatProbotFollowup['kind'], string>> = {
  estimate_accepted: 'next: create the project or invoice the deposit',
  deposit_paid: 'next: set the start date (ProBot tells the customer)',
  project_completed: 'next: final invoice if any is left, ask for a review',
  invoice_unpaid: 'next: send a reminder',
  estimate_waiting: 'next: follow up',
};

function dayWord(at: string, today: string): string {
  const day = at.slice(0, 10);
  const diff = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${day}T12:00:00Z`)) / 86_400_000);
  if (diff <= 0) return 'today';
  if (diff === 1) return 'yesterday';
  return `${diff} days ago`;
}

/** The note for the prompt ('' when nothing happened). Newest first; open cards say what is next. */
export function formatBusinessEvents(events: BusinessEvent[], today: string): string {
  if (events.length === 0) return '';
  const sorted = [...events].sort((a, b) => b.at.localeCompare(a.at)).slice(0, MAX_LINES);
  const lines = sorted.map((event) => {
    const when = dayWord(event.at, today);
    if (event.type === 'payment') return `- ${when}: ${event.customer} paid ${briefMoney(event.amountCents, 'en')} on invoice ${event.label}.`;
    if (event.type === 'viewed') return `- ${when}: ${event.customer} opened ${event.label}.`;
    if (event.type === 'email_problem') {
      return event.spam
        ? `- ${when}: ${event.customer} marked the email for ${event.label} as spam. Next: reach them by text or the Hub chat.`
        : `- ${when}: the email for ${event.label} to ${event.customer} bounced (not delivered). Next: check their email address, or send it by text or the Hub chat.`;
    }
    const what = CARD_WORDS[event.kind] ?? event.kind.replace(/_/g, ' ');
    const open = event.status === 'open' || event.status === 'snoozed';
    const next = open && NEXT_STEP[event.kind] ? ` Card still open, ${NEXT_STEP[event.kind]}.` : event.status === 'done' || event.status === 'sent' ? ' Handled.' : '';
    return `- ${when}: ${event.customer} ${what} ${event.label}.${next}`;
  });
  return [
    `\n\nWhat happened in their business lately (last ${EVENT_DAYS} days, from their records; newest first):`,
    ...lines,
    'Use this only when they say hi or ask something open ("anything new?", "what should I do?"): then lead with the one thing that needs them most (an open card). When they ask about one subject (projects, invoices, a customer), do not bring these up. Mention an event once; do not repeat it every message. These are facts from their records; do not add amounts that are not written here.',
  ].join('\n');
}

type Row = Record<string, unknown>;
const str = (value: unknown) => (typeof value === 'string' ? value : '');

/** The pro's recent events. Never throws: an empty list when a table is missing or a query fails. */
export async function loadBusinessEvents(ownerId: string, now = new Date()): Promise<BusinessEvent[]> {
  try {
    const db = createServiceRoleClient() as unknown as CrmDb;
    const since = new Date(now.getTime() - EVENT_DAYS * 86_400_000).toISOString();
    const [cards, payments, views] = await Promise.all([
      db.from('probot_followups').select('kind, status, created_at, acted_at, invoice_id, estimate_id, project_id').eq('owner_id', ownerId).gte('created_at', since).order('created_at', { ascending: false }).limit(20),
      db.from('pro_crm_invoice_payments').select('invoice_id, amount_cents, created_at, voided_at').eq('owner_id', ownerId).gte('created_at', since).order('created_at', { ascending: false }).limit(10),
      db.from('pro_crm_activity').select('kind, occurred_at, estimate_id, invoice_id, customer_id').eq('owner_id', ownerId).in('kind', ['estimate_viewed', 'invoice_viewed', 'email_bounced', 'email_complained']).gte('occurred_at', since).order('occurred_at', { ascending: false }).limit(10),
    ]);
    const cardRows = ((cards.data as Row[] | null) ?? []);
    const paymentRows = ((payments.data as Row[] | null) ?? []).filter((row) => !row.voided_at);
    const viewRows = ((views.data as Row[] | null) ?? []);

    const invoiceIds = new Set<string>();
    const estimateIds = new Set<string>();
    const projectIds = new Set<string>();
    for (const row of [...cardRows, ...paymentRows, ...viewRows]) {
      if (str(row.invoice_id)) invoiceIds.add(str(row.invoice_id));
      if (str(row.estimate_id)) estimateIds.add(str(row.estimate_id));
      if (str(row.project_id)) projectIds.add(str(row.project_id));
    }
    const pick = (table: string, columns: string, ids: Set<string>) =>
      ids.size ? db.from(table).select(columns).eq('owner_id', ownerId).in('id', [...ids]) : Promise.resolve({ data: [] as Row[] });
    const [invoices, estimates, projects] = await Promise.all([
      pick('pro_crm_invoices', 'id, invoice_number, customer_id', invoiceIds),
      pick('pro_crm_estimates', 'id, display_id, customer_id', estimateIds),
      pick('pro_crm_projects', 'id, name, customer_id', projectIds),
    ]);
    const byId = (rows: unknown) => new Map(((rows as Row[] | null) ?? []).map((row) => [str(row.id), row]));
    const invoice = byId(invoices.data);
    const estimate = byId(estimates.data);
    const project = byId(projects.data);

    const customerIds = new Set<string>();
    for (const map of [invoice, estimate, project]) for (const row of map.values()) if (str(row.customer_id)) customerIds.add(str(row.customer_id));
    for (const row of viewRows) if (str(row.customer_id)) customerIds.add(str(row.customer_id));
    const customers = customerIds.size
      ? await db.from('pro_crm_customers').select('id, first_name, last_name, display_name, company_name').in('id', [...customerIds])
      : { data: [] as Row[] };
    const customer = byId(customers.data);
    const nameOf = (id: unknown) => {
      const row = customer.get(str(id));
      return row ? contactDisplayName(row as Parameters<typeof contactDisplayName>[0]) : 'A customer';
    };

    const events: BusinessEvent[] = [];
    for (const row of cardRows) {
      const inv = invoice.get(str(row.invoice_id));
      const est = estimate.get(str(row.estimate_id));
      const proj = project.get(str(row.project_id));
      const doc = inv ?? est ?? proj;
      if (!doc) continue;
      const label = inv ? `#${str(inv.invoice_number)}` : est ? `#${String(est.display_id ?? '')}` : `"${str(proj?.name)}"`;
      events.push({
        type: 'card',
        kind: str(row.kind) as ChatProbotFollowup['kind'],
        status: (str(row.status) || 'open') as 'open',
        at: str(row.created_at),
        customer: nameOf(doc.customer_id),
        label,
      });
    }
    for (const row of paymentRows) {
      const inv = invoice.get(str(row.invoice_id));
      if (!inv) continue;
      events.push({ type: 'payment', at: str(row.created_at), customer: nameOf(inv.customer_id), label: `#${str(inv.invoice_number)}`, amountCents: Number(row.amount_cents) || 0 });
    }
    for (const row of viewRows) {
      const inv = invoice.get(str(row.invoice_id));
      const est = estimate.get(str(row.estimate_id));
      if (!inv && !est) continue;
      const label = inv ? `invoice #${str(inv.invoice_number)}` : `estimate #${String(est?.display_id ?? '')}`;
      const customerName = nameOf(row.customer_id ?? (inv ?? est)?.customer_id);
      const kind = str(row.kind);
      if (kind === 'email_bounced' || kind === 'email_complained') {
        events.push({ type: 'email_problem', at: str(row.occurred_at), customer: customerName, label, spam: kind === 'email_complained' });
      } else {
        events.push({ type: 'viewed', at: str(row.occurred_at), customer: customerName, label });
      }
    }
    return events;
  } catch (error) {
    console.error('loadBusinessEvents', error instanceof Error ? error.message : error);
    return [];
  }
}
