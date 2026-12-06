/**
 * ProBot actions for a signed-in pro: send an invoice reminder, mark an invoice paid, schedule a
 * visit, log hours, add a plant to a maintenance house (PlantCam's "Add identified plant"). ProBot only PREPARES them (read-only lookups here); the pro sees a Confirm card
 * and the card calls the normal CRM API with the pro's own session, so the same auth and checks run.
 */
import { createServiceRoleClient } from '@/lib/supabase/server';
import { contactDisplayName } from '@/lib/crm/contact-name';
import { cleanPaymentMethod, PAYMENT_METHODS } from '@/lib/crm/invoice-books';
import type { OpenAiTool } from '@/lib/agent/tools';
import { customersNamed, resolveDay, todayIn, usd } from '@/lib/agent/pro-tools';
import { contactCanBeInvoiced } from '@/lib/crm/contact-role';
import type { InvoiceLineItem } from '@/lib/invoices/draft';
import { PRO_ACTION_KINDS, type ChatProAction } from '@/lib/types/chat';
import { isOfficeAction, officeActionOpenAiTools, prepareOfficeAction } from '@/lib/agent/pro-actions-office';
import { blockTimeOpenAiTool, prepareBlockTime, prepareUnblockTime, unblockTimeOpenAiTool } from '@/lib/agent/pro-actions-calendar';
import { editCustomerOpenAiTool, prepareEditCustomer } from '@/lib/agent/pro-customers';
import { changeAppointmentOpenAiTool, prepareChangeAppointment } from '@/lib/agent/pro-appointments';
import { answerJobRequestOpenAiTool, prepareAnswerJobRequest } from '@/lib/agent/pro-leads';
import { editDocumentOpenAiTool, markEstimateOpenAiTool, prepareEditDocument, prepareMarkEstimate } from '@/lib/agent/pro-documents';
import { finishVisitOpenAiTool, prepareFinishVisit } from '@/lib/agent/pro-maintenance';
import {
  orderMaterialsOpenAiTool,
  prepareOrderMaterials,
  prepareReceiveOrder,
  prepareSendPurchaseOrder,
  receiveOrderOpenAiTool,
  sendPurchaseOrderOpenAiTool,
} from '@/lib/agent/pro-orders';
import { dictatedLineItemsParam, withSavedPrices } from '@/lib/agent/pro-prices';

/** Every action, these and the office ones (pro-actions-office.ts): one list, shared with the card. */
export const PRO_ACTION_NAMES = PRO_ACTION_KINDS;
export type ProActionName = (typeof PRO_ACTION_NAMES)[number];

export function isProActionTool(name: string): name is ProActionName {
  return (PRO_ACTION_NAMES as readonly string[]).includes(name);
}

const invoiceParams = {
  invoice: { type: 'string', description: 'The invoice number if the pro said one, e.g. "INV-1042".' },
  customer: { type: 'string', description: 'Part of a customer name they just said.' },
};

export function proActionOpenAiTools(): OpenAiTool[] {
  return [
    {
      type: 'function',
      function: {
        name: 'remind_invoice',
        description: 'Prepare a payment reminder email for an open invoice. The pro must tap Confirm; nothing is sent until then.',
        parameters: { type: 'object', additionalProperties: false, properties: invoiceParams },
      },
    },
    {
      type: 'function',
      function: {
        name: 'mark_invoice_paid',
        description:
          'Prepare recording a payment the pro received (cash, check, transfer…) on an open invoice. Leave amount out for the full balance. The pro must tap Confirm.',
        parameters: {
          type: 'object',
          additionalProperties: false,
          properties: {
            ...invoiceParams,
            amount: { type: 'number', description: 'Dollars received, only if the pro said an amount.' },
            method: { type: 'string', description: `How they paid: ${PAYMENT_METHODS.join(', ')}, or the pro's own word (Venmo, Cash App…).` },
          },
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'schedule_visit',
        description: 'Prepare a calendar event: an estimate visit, follow-up or meeting. The pro must tap Confirm.',
        parameters: {
          type: 'object',
          additionalProperties: false,
          required: ['day', 'time'],
          properties: {
            kind: { type: 'string', enum: ['estimate_appointment', 'follow_up', 'business_meeting', 'other'] },
            customer: invoiceParams.customer,
            day: { type: 'string', description: 'The day as the pro said it ("tomorrow", "friday", "the 26th").' },
            time: { type: 'string', description: '24-hour start time, e.g. "09:00" or "14:30".' },
            minutes: { type: 'number', description: 'Length in minutes, default 60.' },
            note: { type: 'string' },
          },
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'log_hours',
        description: 'Prepare logging hours worked on a project. The pro must tap Confirm.',
        parameters: {
          type: 'object',
          additionalProperties: false,
          required: ['hours'],
          properties: {
            hours: { type: 'number' },
            project: { type: 'string', description: 'Part of the project name.' },
            customer: invoiceParams.customer,
            person: { type: 'string', description: 'Who worked, if not the pro.' },
            day: { type: 'string', description: 'Default today.' },
            note: { type: 'string' },
          },
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'add_plant',
        description:
          'Prepare adding a plant to a customer\x27s maintenance plant list, like PlantCam\x27s "Add identified plant". The latest photo from this chat goes with it. The pro must tap Confirm.',
        parameters: {
          type: 'object',
          additionalProperties: false,
          required: ['plant', 'customer'],
          properties: {
            plant: { type: 'string', description: 'Common name, e.g. "Texas Ranger".' },
            scientific_name: { type: 'string', description: 'Latin name if known.' },
            customer: invoiceParams.customer,
            house: { type: 'string', description: 'Part of the maintenance house name, when the customer has several.' },
            quantity: { type: 'integer', description: 'How many. Default 1.' },
            area: { type: 'string', description: 'Where on the property, e.g. "Front yard".' },
            care: { type: 'string', description: 'Short care notes from the identification (water, pruning).' },
          },
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'create_invoice',
        description:
          'Prepare a new invoice for one of the pro\x27s customers from what they said or dictated in a voice note, e.g. "invoice Andrew Jobs, pavers installation in the backyard, 300 square feet at 9.50, 50% deposit required". Use only the numbers they said, or their saved price when they say their usual price; ask for a missing quantity or rate. Saved as a draft (not sent) when the pro taps Confirm.',
        parameters: {
          type: 'object',
          additionalProperties: false,
          required: ['customer', 'items'],
          properties: {
            customer: invoiceParams.customer,
            items: dictatedLineItemsParam(),
            deposit_percent: { type: 'number', description: 'Deposit required, as a percent of the total (50 for "50% deposit").' },
            deposit_amount: { type: 'number', description: 'Deposit required in dollars, only if they said an amount instead of a percent.' },
            note: { type: 'string', description: 'Anything else they asked to put on the invoice.' },
          },
        },
      },
    },
    blockTimeOpenAiTool(),
    unblockTimeOpenAiTool(),
    editCustomerOpenAiTool(),
    changeAppointmentOpenAiTool(),
    answerJobRequestOpenAiTool(),
    editDocumentOpenAiTool(),
    markEstimateOpenAiTool(),
    finishVisitOpenAiTool(),
    orderMaterialsOpenAiTool(),
    sendPurchaseOrderOpenAiTool(),
    receiveOrderOpenAiTool(),
    ...officeActionOpenAiTools(),
  ];
}

const dollars = (cents: number) =>
  `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export interface DictatedInvoice {
  lineItems: InvoiceLineItem[];
  totalCents: number;
  depositCents: number;
  /** Whole percent when the deposit was asked as a percent. */
  depositPercent: number | null;
}

/**
 * Turns the lines and deposit ProBot heard into invoice lines and totals. Every figure must have
 * been said: a line without a positive quantity and rate is an error, never a guess.
 */
export function dictatedInvoice(args: Record<string, unknown>): DictatedInvoice | { error: string } {
  const raw = Array.isArray(args.items) ? args.items.slice(0, 20) : [];
  if (raw.length === 0) return { error: 'Ask what to bill: the service, how many and the rate.' };
  const lineItems: InvoiceLineItem[] = [];
  for (const item of raw) {
    const row = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    const service = text(row.service, 120);
    const quantity = typeof row.quantity === 'number' ? row.quantity : Number(row.quantity);
    const rate = typeof row.rate === 'number' ? row.rate : Number(row.rate);
    if (!service) return { error: 'Ask what service each line is for.' };
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000) return { error: `Ask how many for "${service}".` };
    if (!Number.isFinite(rate) || rate <= 0 || rate > 10_000_000) return { error: `Ask the rate for "${service}".` };
    const qty = Math.round(quantity * 100) / 100;
    const rateCents = Math.round(rate * 100);
    lineItems.push({
      product_or_service: service,
      description: text(row.description, 500),
      unit: text(row.unit, 20),
      qty,
      rate_cents: rateCents,
      amount_cents: Math.round(qty * rateCents),
    });
  }
  const totalCents = lineItems.reduce((sum, line) => sum + line.amount_cents, 0);
  const percent = typeof args.deposit_percent === 'number' ? args.deposit_percent : NaN;
  const amount = typeof args.deposit_amount === 'number' ? args.deposit_amount : NaN;
  if (Number.isFinite(percent) && percent > 0) {
    if (percent > 100) return { error: 'A deposit cannot be more than 100%. Ask again.' };
    return { lineItems, totalCents, depositCents: Math.round((totalCents * percent) / 100), depositPercent: Math.round(percent * 100) / 100 };
  }
  if (Number.isFinite(amount) && amount > 0) {
    const depositCents = Math.round(amount * 100);
    if (depositCents > totalCents) return { error: `The deposit is more than the total (${dollars(totalCents)}). Ask again.` };
    return { lineItems, totalCents, depositCents, depositPercent: null };
  }
  return { lineItems, totalCents, depositCents: 0, depositPercent: null };
}

const SAY_INVOICE: Record<'en' | 'es' | 'pt', (who: string, what: string, total: string, deposit: string) => string> = {
  en: (who, what, total, deposit) =>
    `Here we go, your invoice for ${who}: ${what}, ${total} total${deposit ? `, with a ${deposit} deposit required` : ''}. Check it and tap Confirm to save it as a draft.`,
  es: (who, what, total, deposit) =>
    `Listo, tu factura para ${who}: ${what}, total ${total}${deposit ? `, con un depósito requerido de ${deposit}` : ''}. Revísala y toca Confirmar para guardarla como borrador.`,
  pt: (who, what, total, deposit) =>
    `Pronto, sua fatura para ${who}: ${what}, total ${total}${deposit ? `, com um depósito de ${deposit}` : ''}. Confira e toque em Confirmar para salvar como rascunho.`,
};

function lineText(line: InvoiceLineItem): string {
  const detail = line.description ? ` (${line.description})` : '';
  const measure = line.unit || line.qty !== 1 ? `, ${line.qty.toLocaleString('en-US')}${line.unit ? ` ${line.unit}` : ''} × ${dollars(line.rate_cents)}` : '';
  return `${line.product_or_service}${detail}${measure}`;
}

type Prepared = { action: ChatProAction } | { error: string };

const text = (value: unknown, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

/** A wall-clock time in the pro's time zone as an ISO instant. */
export function zonedIso(day: string, time: string, timeZone: string): string | null {
  const match = time.match(/^(\d{1,2}):(\d{2})$/);
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
  const [y, m, d] = day.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d, Number(match[1]), Number(match[2]));
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date(guess));
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const shown = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
  return new Date(guess - (shown - guess)).toISOString();
}

type Db = ReturnType<typeof createServiceRoleClient>;

async function findInvoice(db: Db, ownerId: string, args: Record<string, unknown>) {
  const number = text(args.invoice, 40).replace(/[^\w-]/g, '');
  const customer = text(args.customer, 80);
  if (!number && !customer) return { error: 'Ask which invoice or customer.' };
  let query = db
    .from('pro_crm_invoices')
    .select('id, display_id, invoice_number, customer_id, amount_cents, payment_applied_cents, due_date')
    .eq('owner_id', ownerId)
    .in('status', ['sent', 'partial', 'overdue'])
    .order('due_date', { ascending: true, nullsFirst: false })
    .limit(10);
  if (number) query = query.or(`invoice_number.ilike.%${number}%,display_id.ilike.%${number}%`);
  const names = new Map<string, string>();
  if (customer) {
    const rows = await customersNamed(db, ownerId, customer);
    if (rows.length === 0) return { error: `No customer matches "${customer}".` };
    for (const row of rows) names.set(row.id, contactDisplayName(row));
    query = query.in('customer_id', [...names.keys()]);
  }
  const { data } = await query;
  const open = (data ?? []).filter((row) => row.amount_cents - (row.payment_applied_cents ?? 0) > 0);
  if (open.length === 0) return { error: 'No open invoice matches. Nothing was prepared.' };
  if (open.length > 1) {
    return { error: `Several open invoices match (${open.map((row) => row.invoice_number || row.display_id).join(', ')}). Ask which one.` };
  }
  const invoice = open[0];
  if (!names.has(invoice.customer_id)) {
    const { data: row } = await db
      .from('pro_crm_customers')
      .select('id, first_name, last_name, display_name, company_name')
      .eq('id', invoice.customer_id)
      .maybeSingle();
    if (row) names.set(row.id, contactDisplayName(row));
  }
  return {
    id: invoice.id,
    label: invoice.invoice_number || invoice.display_id || 'Invoice',
    customer: names.get(invoice.customer_id) ?? 'Customer',
    balance: invoice.amount_cents - (invoice.payment_applied_cents ?? 0),
  };
}

export async function prepareProAction(
  name: ProActionName,
  args: Record<string, unknown>,
  context: { userId: string; timeZone: string; locale?: 'en' | 'es' | 'pt' }
): Promise<Prepared> {
  if (isOfficeAction(name)) return prepareOfficeAction(name, args, context);
  if (name === 'block_time') return prepareBlockTime(args, context);
  if (name === 'unblock_time') return prepareUnblockTime(args, context);
  if (name === 'edit_customer') return prepareEditCustomer(args, context);
  if (name === 'change_appointment') return prepareChangeAppointment(args, context);
  if (name === 'answer_job_request') return prepareAnswerJobRequest(args, context);
  if (name === 'edit_document') return prepareEditDocument(args, context);
  if (name === 'mark_estimate') return prepareMarkEstimate(args, context);
  if (name === 'finish_visit') return prepareFinishVisit(args, context);
  if (name === 'order_materials') return prepareOrderMaterials(args, context);
  if (name === 'send_purchase_order') return prepareSendPurchaseOrder(args, context);
  if (name === 'receive_order') return prepareReceiveOrder(args, context);
  const db = createServiceRoleClient();
  const today = todayIn(context.timeZone);

  if (name === 'create_invoice') {
    const customer = text(args.customer, 80);
    if (!customer) return { error: 'Ask which customer the invoice is for.' };
    const rows = await customersNamed(db, context.userId, customer);
    if (rows.length === 0) return { error: `No customer matches "${customer}". Ask them to add the customer first, or check the name.` };
    if (rows.length > 1) return { error: `Several customers match (${rows.slice(0, 5).map(contactDisplayName).join(', ')}). Ask which one.` };
    const contact = rows[0];
    if (!(await contactCanBeInvoiced(db, contact.id).catch(() => true))) {
      return { error: `${contactDisplayName(contact)} has no role that can be invoiced. Nothing was prepared.` };
    }
    const priced = await withSavedPrices(db, context.userId, args.items);
    if ('error' in priced) return { error: priced.error };
    const draft = dictatedInvoice({ ...args, items: priced.items });
    if ('error' in draft) return { error: draft.error };
    const who = contactDisplayName(contact);
    const depositText = draft.depositCents
      ? `${draft.depositPercent ? `${draft.depositPercent}% ` : ''}deposit required: ${dollars(draft.depositCents)}`
      : '';
    const remaining = draft.totalCents - draft.depositCents;
    const extra = text(args.note, 500);
    const note = [
      draft.depositCents
        ? `${depositText} before work starts.${remaining > 0 ? ` The remaining ${dollars(remaining)} is due when the work is finished.` : ''}`
        : '',
      extra,
    ]
      .filter(Boolean)
      .join('\n');
    const lines = draft.lineItems.map((line) => `${lineText(line)} = ${dollars(line.amount_cents)}`);
    const shown = lines.length > 3 ? [...lines.slice(0, 2), `+ ${lines.length - 2} more lines`] : lines;
    const locale = context.locale ?? 'en';
    const depositSaid = draft.depositCents ? `${draft.depositPercent ? `${draft.depositPercent}% ` : ''}(${dollars(draft.depositCents)})` : '';
    return {
      action: {
        kind: name,
        title: 'Create invoice?',
        lines: [who, ...shown, `Total ${dollars(draft.totalCents)}${depositText ? ` · ${depositText}` : ''}`].slice(0, 5),
        url: '/api/crm/invoices',
        body: { customerId: contact.id, lineItems: draft.lineItems, amountCents: draft.totalCents, note: note || null },
        openUrl: '/crm/invoices/{id}',
        say: SAY_INVOICE[locale](who, draft.lineItems.map(lineText).join('; '), dollars(draft.totalCents), depositSaid),
      },
    };
  }

  if (name === 'remind_invoice' || name === 'mark_invoice_paid') {
    const found = await findInvoice(db, context.userId, args);
    if ('error' in found) return { error: found.error ?? 'No open invoice matches.' };
    if (name === 'remind_invoice') {
      return {
        action: {
          kind: name,
          title: 'Send payment reminder?',
          lines: [`${found.label} · ${found.customer}`, `Balance ${usd(found.balance)}`, 'Emails the customer with the pay link.'],
          url: `/api/crm/invoices/${found.id}/reminder`,
          body: {},
          openUrl: `/crm/invoices/${found.id}`,
        },
      };
    }
    const asked = typeof args.amount === 'number' && args.amount > 0 ? Math.round(args.amount * 100) : found.balance;
    if (asked > found.balance) return { error: `That is more than the balance (${usd(found.balance)}). Ask again.` };
    const method = cleanPaymentMethod(args.method) ?? 'other';
    return {
      action: {
        kind: name,
        title: asked === found.balance ? 'Mark invoice paid?' : 'Record payment?',
        lines: [
          `${found.label} · ${found.customer}`,
          `${usd(asked)} by ${method}, ${today}`,
          asked < found.balance ? `Leaves ${usd(found.balance - asked)} owed` : 'Paid in full',
        ],
        url: `/api/crm/invoices/${found.id}/payments`,
        body: { amountCents: asked, method, paymentDate: today, note: 'Recorded with ProBot' },
        openUrl: `/crm/invoices/${found.id}`,
      },
    };
  }

  if (name === 'schedule_visit') {
    const day = resolveDay(text(args.day, 40), today);
    if (!day) return { error: 'Ask which day.' };
    const start = zonedIso(day, text(args.time, 5), context.timeZone);
    if (!start) return { error: 'Ask what time.' };
    const minutes = typeof args.minutes === 'number' && args.minutes >= 15 && args.minutes <= 600 ? Math.round(args.minutes) : 60;
    const end = new Date(new Date(start).getTime() + minutes * 60_000).toISOString();
    const kinds = ['estimate_appointment', 'follow_up', 'business_meeting', 'other'];
    const kind = kinds.includes(String(args.kind)) ? String(args.kind) : 'estimate_appointment';
    let customerId: string | null = null;
    let who = '';
    const customer = text(args.customer, 80);
    if (customer) {
      const rows = await customersNamed(db, context.userId, customer);
      if (rows.length === 0) return { error: `No customer matches "${customer}".` };
      if (rows.length > 1) return { error: `Several customers match (${rows.slice(0, 5).map(contactDisplayName).join(', ')}). Ask which one.` };
      customerId = rows[0].id;
      who = contactDisplayName(rows[0]);
    }
    const when = new Date(start).toLocaleString('en-US', {
      timeZone: context.timeZone,
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
    const label: Record<string, string> = { estimate_appointment: 'Estimate visit', follow_up: 'Follow-up', business_meeting: 'Meeting', other: 'Event' };
    const note = text(args.note, 500);
    return {
      action: {
        kind: name,
        title: 'Add to your calendar?',
        lines: [`${label[kind]}${who ? ` · ${who}` : ''}`, `${when} · ${minutes} min`, ...(note ? [note] : [])],
        url: '/api/crm/tasks',
        body: { task_type: kind, startAt: start, endAt: end, customer_id: customerId, note: note || null, other_label: kind === 'other' ? note.slice(0, 80) || 'Event' : null },
        openUrl: '/crm/calendar',
      },
    };
  }

  if (name === 'add_plant') {
    const plant = text(args.plant, 120);
    if (!plant) return { error: 'Ask which plant.' };
    const customer = text(args.customer, 80);
    if (!customer) return { error: 'Ask which customer the plant is for.' };
    const rows = await customersNamed(db, context.userId, customer);
    if (rows.length === 0) return { error: `No customer matches "${customer}".` };
    if (rows.length > 1) return { error: `Several customers match (${rows.slice(0, 5).map(contactDisplayName).join(', ')}). Ask which one.` };
    const contact = rows[0];
    const { data: plans } = await db
      .from('pro_crm_maintenance_plans')
      .select('id, name')
      .eq('owner_id', context.userId)
      .eq('customer_id', contact.id)
      .eq('is_active', true)
      .limit(20);
    const houses = (plans ?? []) as { id: string; name: string }[];
    const houseWord = text(args.house, 80).toLowerCase();
    const picked = houseWord ? houses.filter((row) => row.name.toLowerCase().includes(houseWord)) : houses;
    if (houseWord && picked.length === 0) return { error: `No maintenance house of ${contactDisplayName(contact)} matches "${text(args.house, 80)}".` };
    if (picked.length > 1) return { error: `${contactDisplayName(contact)} has several maintenance houses (${picked.map((row) => row.name).join(', ')}). Ask which one.` };
    const house = picked[0] ?? null;
    const quantity = typeof args.quantity === 'number' && args.quantity >= 1 && args.quantity <= 9999 ? Math.round(args.quantity) : 1;
    const area = text(args.area, 80);
    const latin = text(args.scientific_name, 120);
    const notes = [latin && latin.toLowerCase() !== plant.toLowerCase() ? latin : '', text(args.care, 600)].filter(Boolean).join('. ').slice(0, 1000);
    return {
      action: {
        kind: name,
        title: 'Add plant?',
        lines: [
          `${quantity > 1 ? `${quantity} × ` : ''}${plant}${latin ? ` (${latin})` : ''}`,
          `${contactDisplayName(contact)}${house ? ` · ${house.name}` : ''}${area ? ` · ${area}` : ''}`,
        ],
        url: '/api/crm/maintenance/plants',
        body: { customerId: contact.id, planId: house?.id ?? null, name: plant, quantity, area: area || null, notes: notes || null },
        openUrl: house ? `/crm/maintenance/houses/${house.id}` : `/crm/maintenance`,
      },
    };
  }

  // log_hours
  const hours = typeof args.hours === 'number' ? args.hours : Number(args.hours);
  if (!Number.isFinite(hours) || hours <= 0 || hours > 24) return { error: 'Ask how many hours (up to 24).' };
  const day = resolveDay(text(args.day, 40) || 'today', today);
  if (!day) return { error: 'Ask which day.' };
  const project = text(args.project, 80).replace(/[%_,()]/g, ' ').trim();
  const customer = text(args.customer, 80);
  if (!project && !customer) return { error: 'Ask which project.' };
  let query = db
    .from('pro_crm_projects')
    .select('id, name, customer_id, status')
    .eq('owner_id', context.userId)
    .neq('status', 'cancelled')
    .order('updated_at', { ascending: false })
    .limit(10);
  if (project) query = query.ilike('name', `%${project}%`);
  if (customer) {
    const rows = await customersNamed(db, context.userId, customer);
    if (rows.length === 0) return { error: `No customer matches "${customer}".` };
    query = query.in('customer_id', rows.map((row) => row.id));
  }
  const { data } = await query;
  const projects = data ?? [];
  if (projects.length === 0) return { error: 'No project matches. Nothing was prepared.' };
  if (projects.length > 1) return { error: `Several projects match (${projects.slice(0, 5).map((row) => row.name).join(', ')}). Ask which one.` };
  const person = text(args.person, 120);
  const note = text(args.note, 500);
  return {
    action: {
      kind: name,
      title: 'Log hours?',
      lines: [`${hours} h · ${projects[0].name}`, `${day}${person ? ` · ${person}` : ''}`, ...(note ? [note] : [])],
      url: '/api/crm/time-entries',
      body: { projectId: projects[0].id, workDate: day, hours, personName: person || null, note: note || null },
      openUrl: `/crm/projects/${projects[0].id}`,
    },
  };
}
