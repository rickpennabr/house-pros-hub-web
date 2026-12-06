/**
 * ProBot and one customer: get_customer reads everything about them ("what's Maria's address?",
 * "how much has John paid me?"), edit_customer PREPARES a change ("Maria's new number is…",
 * "note on the Smiths: gate code 4411") that the pro confirms; the card calls the CRM's own
 * PUT /api/crm/customers/[id] with only what changed, with the pro's session.
 */
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { OpenAiTool } from '@/lib/agent/tools';
import { customersNamed, todayIn, usd } from '@/lib/agent/pro-tools';
import { cleanEmail, cleanPhone } from '@/lib/agent/pro-actions-office';
import { contactDisplayName } from '@/lib/crm/contact-name';
import { buildContactActivity } from '@/lib/crm/contact-books';
import { rolesByContactId } from '@/lib/crm/contact-role';
import { listContactProperties } from '@/lib/places/contact-places';
import { redactForModel } from '@/lib/chat/probot-redact';
import type { ChatCustomerCard, ChatProAction } from '@/lib/types/chat';

type Db = ReturnType<typeof createServiceRoleClient>;

/** Lines a Confirm card keeps (lib/chat/proagent-policy.ts trims to this). */
const CARD_LINES = 5;

const customerParam = { type: 'string', description: 'The customer\x27s name, or part of it, as the pro said it.' };

export function getCustomerOpenAiTool(): OpenAiTool {
  return {
    type: 'function',
    function: {
      name: 'get_customer',
      description:
        'Everything about ONE customer: phone, mobile, email, address and their other properties, the pro\x27s notes, roles, payment terms, what they owe (and how much is overdue), what they paid so far, recent estimates and invoices, open projects, the next appointment and maintenance plans. Use for "what\x27s Maria\x27s phone", "address of the Smith job", "how much has John paid me", "tell me about the Lees". When several customers match, ask which one.',
      parameters: { type: 'object', additionalProperties: false, required: ['customer'], properties: { customer: customerParam } },
    },
  };
}

export function editCustomerOpenAiTool(): OpenAiTool {
  const said = (what: string) => ({ type: 'string', description: `New ${what}, only if they said it.` });
  return {
    type: 'function',
    function: {
      name: 'edit_customer',
      description:
        'Prepare changing a customer\x27s contact details or adding a note: "Maria\x27s new number is 702 555 1234", "John\x27s email is john at gmail dot com", "the Lees moved to 45 Pine Street", "note on the Smiths: gate code 4411". Pass only what they said. The pro must tap Confirm.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['customer'],
        properties: {
          customer: customerParam,
          phone: said('phone number'),
          mobile: said('mobile (cell) number, when they said mobile or cell and the customer has a separate phone'),
          email: said('email'),
          street: said('street address (number and street)'),
          apartment: said('apartment, suite or unit'),
          city: said('city'),
          state: said('state'),
          zip: said('ZIP code'),
          company: said('company name'),
          first_name: said('first name (a correction)'),
          last_name: said('last name (a correction)'),
          add_note: { type: 'string', description: 'A note to add to the customer (gate code, dog in the yard, prefers texts…). Added with today\x27s date; old notes stay.' },
        },
      },
    },
  };
}

/* ---------- reading one customer ---------- */

export interface CustomerContactRow {
  id: string;
  first_name: string;
  last_name: string;
  display_name: string | null;
  company_name: string | null;
  email: string | null;
  phone: string | null;
  mobile_number: string | null;
  street_address: string | null;
  apartment: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  notes: string | null;
  payment_terms: string | null;
  address_nickname?: string | null;
}

const CONTACT_COLUMNS =
  'id, first_name, last_name, display_name, company_name, email, phone, mobile_number, street_address, apartment, city, state, zip_code, notes, payment_terms, address_nickname';

export function addressLine(parts: { street?: string | null; apartment?: string | null; city?: string | null; state?: string | null; zip?: string | null }): string {
  const street = [parts.street, parts.apartment].filter(Boolean).join(' ');
  const cityLine = [parts.city, [parts.state, parts.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return [street, cityLine].filter(Boolean).join(', ');
}

export interface CustomerFacts {
  contact: CustomerContactRow;
  roles: string[];
  properties: Array<{ name: string; address: string; isDefault: boolean }>;
  invoices: Array<{ id: string; number: string; status: string; amountCents: number; paidCents: number; date: string; dueDate: string | null }>;
  estimates: Array<{ id: string; number: string; status: string; amountCents: number; date: string }>;
  payments: Array<{ id: string; invoiceId: string; amountCents: number; date: string; method: string }>;
  projects: Array<{ name: string; status: string; startDate: string | null; endDate: string | null }>;
  nextAppointment: { type: string; startAt: string } | null;
  maintenance: Array<{ name: string; frequency: string | null; nextVisit: string | null }>;
}

/** What ProBot gets back: plain facts, money as "1234.00 USD" (the price guard trusts tool amounts). */
export function customerSummary(facts: CustomerFacts, timeZone: string) {
  const { contact } = facts;
  const numberOf = new Map(facts.invoices.map((invoice) => [invoice.id, invoice.number]));
  const activity = buildContactActivity({
    invoices: facts.invoices,
    estimates: facts.estimates,
    payments: facts.payments.map((payment) => ({ ...payment, invoiceNumber: numberOf.get(payment.invoiceId) ?? '' })),
  });
  const paidCents = facts.payments.reduce((sum, payment) => sum + payment.amountCents, 0);
  const lastPayment = facts.payments.reduce<string | null>((latest, payment) => (!latest || payment.date > latest ? payment.date : latest), null);
  const ownAddress = addressLine({
    street: contact.street_address,
    apartment: contact.apartment,
    city: contact.city,
    state: contact.state,
    zip: contact.zip_code,
  });
  const otherProperties = facts.properties.filter((property) => property.address && property.address !== ownAddress);
  const area = [contact.city, contact.state].filter(Boolean).join(', ');
  return {
    name: contactDisplayName(contact),
    company: contact.company_name || null,
    roles: facts.roles,
    // Phone, email and street go to the pro on a card under the reply, never to the AI provider.
    contactDetails: {
      phone: contact.phone ? 'on file' : 'none',
      mobile: contact.mobile_number ? 'on file' : 'none',
      email: contact.email ? 'on file' : 'none',
      address: ownAddress ? 'on file' : 'none',
      shownTo: 'the pro, on a contact card under your reply (Call, Text, Email, Map). Never write a phone, email or street yourself; say it is on the card.',
    },
    area: area || null,
    otherProperties: otherProperties.map((property) => property.name),
    notes: contact.notes ? redactForModel(contact.notes) : null,
    paymentTerms: contact.payment_terms || null,
    owes: usd(activity.openBalanceCents),
    overdue: usd(activity.overdueCents),
    paidSoFar: usd(paidCents),
    lastPaymentDate: lastPayment,
    recentInvoices: facts.invoices.slice(0, 3).map((invoice) => ({
      number: invoice.number,
      status: invoice.status,
      total: usd(invoice.amountCents),
      date: invoice.date.slice(0, 10),
    })),
    invoiceCount: facts.invoices.length,
    recentEstimates: facts.estimates.slice(0, 3).map((estimate) => ({
      number: estimate.number,
      status: estimate.status,
      total: usd(estimate.amountCents),
      date: estimate.date.slice(0, 10),
    })),
    estimateCount: facts.estimates.length,
    openProjects: facts.projects.map((project) => ({ ...project })),
    nextAppointment: facts.nextAppointment
      ? {
          what: facts.nextAppointment.type.replace(/_/g, ' '),
          when: new Date(facts.nextAppointment.startAt).toLocaleString('en-US', {
            weekday: 'long',
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            timeZone,
          }),
        }
      : null,
    maintenance: facts.maintenance,
  };
}

/** The contact card the pro sees under the reply: the real details, built here, never sent to the model. */
export function customerCardFor(facts: CustomerFacts): ChatCustomerCard {
  const { contact } = facts;
  const own = addressLine({ street: contact.street_address, apartment: contact.apartment, city: contact.city, state: contact.state, zip: contact.zip_code });
  const addresses = [
    ...(own ? [{ label: contact.address_nickname || 'Address', address: own }] : []),
    ...facts.properties.filter((property) => property.address && property.address !== own).map((property) => ({ label: property.name, address: property.address })),
  ].slice(0, 6);
  return {
    customerId: contact.id,
    name: contactDisplayName(contact),
    ...(contact.company_name ? { company: contact.company_name } : {}),
    ...(contact.phone ? { phone: contact.phone } : {}),
    ...(contact.mobile_number ? { mobile: contact.mobile_number } : {}),
    ...(contact.email ? { email: contact.email } : {}),
    addresses,
  };
}

/** One customer by what the pro said, or what to tell or ask them instead. */
async function oneCustomer(db: Db, ownerId: string, said: string): Promise<{ id: string; name: string } | { error: string; matches?: string[] }> {
  if (!said) return { error: 'Ask which customer.' };
  const rows = await customersNamed(db, ownerId, said);
  if (rows.length === 0) return { error: `No customer matches "${said}". Ask them to spell the name, or check the contact list.` };
  if (rows.length > 1) {
    const matches = rows.slice(0, 6).map(contactDisplayName);
    return { error: `Several customers match "${said}". Ask which one.`, matches };
  }
  return { id: rows[0].id, name: contactDisplayName(rows[0]) };
}

export async function runGetCustomer(args: Record<string, unknown>, context: { userId: string; timeZone: string }) {
  const db = createServiceRoleClient();
  const ownerId = context.userId;
  const said = typeof args.customer === 'string' ? args.customer.trim().slice(0, 80) : '';
  const found = await oneCustomer(db, ownerId, said);
  if ('error' in found) return { data: found, isError: false };

  const { data: contact, error } = await db.from('pro_crm_customers').select(CONTACT_COLUMNS).eq('id', found.id).eq('owner_id', ownerId).maybeSingle();
  if (error || !contact) return { data: { error: 'Could not read that customer right now.' }, isError: true };

  const today = todayIn(context.timeZone);
  const [invoices, estimates, projects, tasks, plans, roles, properties] = await Promise.all([
    db
      .from('pro_crm_invoices')
      .select('id, invoice_number, display_id, status, amount_cents, payment_applied_cents, invoice_date, due_date')
      .eq('owner_id', ownerId)
      .eq('customer_id', found.id)
      .order('invoice_date', { ascending: false })
      .limit(40),
    db
      .from('pro_crm_estimates')
      .select('id, display_id, status, amount_cents, created_at')
      .eq('owner_id', ownerId)
      .eq('customer_id', found.id)
      .order('created_at', { ascending: false })
      .limit(40),
    db
      .from('pro_crm_projects')
      .select('name, status, start_date, end_date')
      .eq('owner_id', ownerId)
      .eq('customer_id', found.id)
      .not('status', 'in', '(completed,cancelled)')
      .order('start_date', { ascending: true })
      .limit(10),
    db
      .from('pro_crm_tasks')
      .select('task_type, start_at')
      .eq('owner_id', ownerId)
      .eq('customer_id', found.id)
      .gte('start_at', new Date().toISOString())
      .order('start_at', { ascending: true })
      .limit(1),
    db
      .from('pro_crm_maintenance_plans')
      .select('name, frequency, next_visit_date')
      .eq('owner_id', ownerId)
      .eq('customer_id', found.id)
      .eq('is_active', true)
      .limit(10),
    rolesByContactId(db, [found.id]).catch(() => new Map()),
    listContactProperties(db, found.id).catch(() => []),
  ]);
  const invoiceRows = invoices.data ?? [];
  const payments = invoiceRows.length
    ? await db
        .from('pro_crm_invoice_payments')
        .select('id, invoice_id, amount_cents, payment_date, method')
        .eq('owner_id', ownerId)
        .in('invoice_id', invoiceRows.map((row) => row.id))
        .is('voided_at', null)
        .limit(200)
    : { data: [] };

  const facts: CustomerFacts = {
    contact: contact as CustomerContactRow,
    roles: (roles.get(found.id) ?? []).map((role: { name: string }) => role.name),
    properties: properties.map((property) => ({
      name: property.name,
      address: addressLine({ street: property.street, city: property.city, state: property.state, zip: property.zipCode }),
      isDefault: property.isDefault,
    })),
    invoices: invoiceRows.map((row) => ({
      id: row.id,
      number: row.invoice_number || row.display_id,
      status: row.status,
      amountCents: row.amount_cents,
      paidCents: row.payment_applied_cents ?? 0,
      date: row.invoice_date,
      dueDate: row.due_date,
    })),
    estimates: (estimates.data ?? []).map((row) => ({
      id: row.id,
      number: row.display_id,
      status: row.status,
      amountCents: row.amount_cents ?? 0,
      date: row.created_at,
    })),
    payments: (payments.data ?? []).map((row) => ({
      id: row.id,
      invoiceId: row.invoice_id,
      amountCents: row.amount_cents,
      date: row.payment_date,
      method: row.method ?? '',
    })),
    projects: (projects.data ?? []).map((row) => ({ name: row.name, status: row.status, startDate: row.start_date, endDate: row.end_date })),
    nextAppointment: tasks.data?.[0] ? { type: tasks.data[0].task_type, startAt: tasks.data[0].start_at } : null,
    maintenance: (plans.data ?? []).map((row) => ({ name: row.name, frequency: row.frequency, nextVisit: row.next_visit_date })),
  };
  return { data: { today, customer: customerSummary(facts, context.timeZone) }, isError: false, customerCard: customerCardFor(facts) };
}

/* ---------- changing one customer ---------- */

export interface CustomerEdit {
  /** Columns for PUT /api/crm/customers/[id]: only what changes. */
  body: Record<string, string>;
  /** Card lines: "Phone: old → new". */
  lines: string[];
}

const said = (value: unknown, max = 120) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

/** The change the pro asked for, against the customer as it is now, or the one question to ask. */
export function planCustomerEdit(current: CustomerContactRow, args: Record<string, unknown>, today: string): CustomerEdit | { error: string } {
  const body: Record<string, string> = {};
  const lines: string[] = [];
  const name = contactDisplayName(current);
  const change = (label: string, before: string | null, after: string, columns: Record<string, string>) => {
    if ((before ?? '') === after) return;
    Object.assign(body, columns);
    lines.push(before ? `${label}: ${before} → ${after}` : `${label}: ${after}`);
  };

  const first = said(args.first_name, 60);
  const last = said(args.last_name, 60);
  if (first || last) {
    const newFirst = first || current.first_name;
    const newLast = last || current.last_name;
    change('Name', [current.first_name, current.last_name].filter(Boolean).join(' ') || null, `${newFirst} ${newLast}`.trim(), {
      ...(first ? { first_name: newFirst } : {}),
      ...(last ? { last_name: newLast } : {}),
    });
  }
  const company = said(args.company, 120);
  if (company) change('Company', current.company_name, company, { company_name: company });

  for (const [key, column, label] of [
    ['phone', 'phone', 'Phone'],
    ['mobile', 'mobile_number', 'Mobile'],
  ] as const) {
    const phone = cleanPhone(args[key]);
    if (phone === 'bad') return { error: `The ${label.toLowerCase()} number sounds incomplete. Ask them to say it again, all ten digits.` };
    if (phone) change(label, current[column], phone, { [column]: phone });
  }
  const email = cleanEmail(args.email);
  if (email === 'bad') return { error: 'The email did not come through clearly. Ask them to spell it.' };
  if (email) change('Email', current.email, email, { email });

  const street = said(args.street);
  const apartment = said(args.apartment, 40);
  const city = said(args.city, 80);
  const stateSaid = said(args.state, 40);
  const state = stateSaid.length === 2 ? stateSaid.toUpperCase() : stateSaid;
  const zip = said(args.zip, 12);
  if (street || apartment || city || state || zip) {
    // A new street is a move: the old apartment does not come along unless they said one.
    const next = {
      street: street || current.street_address,
      apartment: apartment || (street ? null : current.apartment),
      city: city || current.city,
      state: state || current.state,
      zip: zip || current.zip_code,
    };
    const before = addressLine({ street: current.street_address, apartment: current.apartment, city: current.city, state: current.state, zip: current.zip_code });
    const after = addressLine(next);
    change('Address', before || null, after, {
      street_address: next.street ?? '',
      apartment: next.apartment ?? '',
      city: next.city ?? '',
      state: next.state ?? '',
      zip_code: next.zip ?? '',
    });
  }

  const note = said(args.add_note, 500);
  if (note) {
    const dated = `${today}: ${note}`;
    body.notes = current.notes ? `${current.notes.trimEnd()}\n${dated}` : dated;
    lines.push(`Add note: ${note}`);
  }

  if (lines.length === 0) {
    return Object.keys(args).some((key) => key !== 'customer' && said(args[key]))
      ? { error: `${name} already has exactly that. Nothing to change.` }
      : { error: `Ask what to change on ${name}: phone, email, address, or a note to add.` };
  }
  return { body, lines: lines.length <= CARD_LINES ? lines : [...lines.slice(0, CARD_LINES - 1), `+ ${lines.length - (CARD_LINES - 1)} more changes`] };
}

export async function prepareEditCustomer(
  args: Record<string, unknown>,
  context: { userId: string; timeZone: string }
): Promise<{ action: ChatProAction } | { error: string }> {
  const db = createServiceRoleClient();
  const found = await oneCustomer(db, context.userId, said(args.customer, 80));
  if ('error' in found) return { error: found.matches ? `${found.error} (${found.matches.join(', ')})` : found.error };
  const { data: current } = await db.from('pro_crm_customers').select(CONTACT_COLUMNS).eq('id', found.id).eq('owner_id', context.userId).maybeSingle();
  if (!current) return { error: 'Could not read that customer right now. Tell them to try again in a moment.' };
  const edit = planCustomerEdit(current as CustomerContactRow, args, todayIn(context.timeZone));
  if ('error' in edit) return edit;
  return {
    action: {
      kind: 'edit_customer',
      title: `Update ${found.name}?`,
      lines: edit.lines,
      url: `/api/crm/customers/${found.id}`,
      method: 'PUT',
      body: edit.body,
      openUrl: `/crm/customers?open=${found.id}`,
      say: `Here is the change for ${found.name}: ${edit.lines.join('; ')}. Tap Confirm to save it.`,
    },
  };
}
