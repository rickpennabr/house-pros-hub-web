/**
 * More ProBot actions for running the business by voice: add a customer, draft an estimate, send an
 * invoice or estimate, log an expense or a trip, change a project's status or dates, and start a
 * project from an accepted estimate. Like the others in pro-actions.ts, these only PREPARE a Confirm
 * card (read-only lookups here); the card calls the normal CRM API with the pro's own session.
 *
 * Anything missing or unclear comes back as an error that starts with "Ask": the model asks the pro
 * that one question instead of guessing. Names that match several records are listed so the pro can pick.
 */
import { createServiceRoleClient } from '@/lib/supabase/server';
import { contactDisplayName } from '@/lib/crm/contact-name';
import { contactCanBeInvoiced } from '@/lib/crm/contact-role';
import { BUSINESS_COST_CATEGORIES, JOB_COST_CATEGORIES } from '@/lib/crm/job-financials';
import { TRIP_PURPOSES } from '@/lib/crm/mileage-cost';
import type { OpenAiTool } from '@/lib/agent/tools';
import { customersNamed, resolveDay, todayIn, usd } from '@/lib/agent/pro-tools';
import { dictatedInvoice } from '@/lib/agent/pro-actions';
import type { ChatProAction } from '@/lib/types/chat';

export const OFFICE_ACTION_NAMES = [
  'add_customer',
  'draft_estimate',
  'send_invoice',
  'send_estimate',
  'add_expense',
  'log_trip',
  'update_project',
  'start_project',
] as const;
export type OfficeActionName = (typeof OFFICE_ACTION_NAMES)[number];

export function isOfficeAction(name: string): name is OfficeActionName {
  return (OFFICE_ACTION_NAMES as readonly string[]).includes(name);
}

export const EXPENSE_CATEGORIES: readonly string[] = [...JOB_COST_CATEGORIES, ...BUSINESS_COST_CATEGORIES, 'Other'];

const PROJECT_STATUSES = ['planned', 'in_progress', 'on_hold', 'completed', 'cancelled'] as const;
type ProjectStatus = (typeof PROJECT_STATUSES)[number];
const STATUS_LABEL: Record<ProjectStatus, string> = {
  planned: 'Planned',
  in_progress: 'In progress',
  on_hold: 'On hold',
  completed: 'Completed',
  cancelled: 'Cancelled',
};
const PURPOSE_LABEL: Record<(typeof TRIP_PURPOSES)[number], string> = {
  job: 'Job',
  estimate: 'Estimate visit',
  supply_run: 'Supply run',
  other: 'Other',
};

const customerParam = { type: 'string', description: 'Part of a customer name they just said.' };
const projectParam = { type: 'string', description: 'Part of the project name, if they said one.' };
const dayParam = (fallback: string) => ({ type: 'string', description: `The day as they said it ("today", "yesterday", "friday", "the 26th"). ${fallback}` });
const lineItems = {
  type: 'array',
  description: 'One line per service or product.',
  items: {
    type: 'object',
    additionalProperties: false,
    required: ['service', 'quantity', 'rate'],
    properties: {
      service: { type: 'string', description: 'Short service name, e.g. "Pavers installation".' },
      description: { type: 'string', description: 'Details, e.g. "Backyard".' },
      quantity: { type: 'number', description: 'How many units. Use 1 for a flat price.' },
      unit: { type: 'string', description: 'The unit as said: "sq ft", "linear ft", "hour", "each". Leave out for a flat price.' },
      rate: { type: 'number', description: 'Dollars per unit. For a flat price, the whole price.' },
    },
  },
};

export function officeActionOpenAiTools(): OpenAiTool[] {
  const tool = (name: string, description: string, parameters: Record<string, unknown>): OpenAiTool => ({
    type: 'function',
    function: { name, description, parameters: { type: 'object', additionalProperties: false, ...parameters } },
  });
  return [
    tool(
      'add_customer',
      'Prepare adding a new customer (a person or a company) to the pro\x27s contacts, e.g. "add a customer, Maria Lopez, 702 555 1234, 12 Oak Street Henderson". A person needs a first and last name. Pass only what they said. The pro must tap Confirm.',
      {
        properties: {
          first_name: { type: 'string' },
          last_name: { type: 'string' },
          company: { type: 'string', description: 'Company name, when the customer is a business (LLC, property manager).' },
          phone: { type: 'string', description: 'Digits as said.' },
          email: { type: 'string', description: 'As spelled, e.g. "maria@gmail.com" ("at" means @, "dot" means .).' },
          street: { type: 'string' },
          city: { type: 'string' },
          state: { type: 'string', description: 'Two-letter state, e.g. "NV".' },
          zip: { type: 'string' },
          note: { type: 'string' },
        },
      }
    ),
    tool(
      'draft_estimate',
      'Prepare a new estimate (a quote) for one of the pro\x27s own customers from what they said, e.g. "estimate for John Smith, 400 square feet of pavers at 12 dollars, 30% deposit". Use only the numbers they said; ask for a missing quantity or rate. Saved as a draft (not sent) when the pro taps Confirm. Not for a homeowner asking for an estimate.',
      {
        required: ['customer', 'items'],
        properties: {
          customer: customerParam,
          items: lineItems,
          area: { type: 'string', description: 'Area of the property, e.g. "Backyard", "Pavers", "Kitchen".' },
          deposit_percent: { type: 'number', description: 'Deposit as a percent of the total (30 for "30% deposit").' },
          deposit_amount: { type: 'number', description: 'Deposit in dollars, only if they said an amount instead of a percent.' },
          note: { type: 'string' },
        },
      }
    ),
    tool(
      'send_invoice',
      'Prepare emailing an invoice to the customer (a draft is sent for the first time; a sent one goes again). Pass the number or the customer. The pro must tap Confirm.',
      { properties: { invoice: { type: 'string', description: 'The invoice number if said, e.g. "INV-1042".' }, customer: customerParam } }
    ),
    tool(
      'send_estimate',
      'Prepare emailing an estimate to the customer (a draft is sent for the first time; a sent one goes again). The pro must tap Confirm.',
      { properties: { estimate: { type: 'string', description: 'The estimate number if said, e.g. "EST-1007".' }, customer: customerParam } }
    ),
    tool(
      'add_expense',
      'Prepare recording money the pro spent, e.g. "I spent 240 dollars on gravel at Home Depot for the Smith job" or "80 bucks of gas". The amount must have been said. The pro must tap Confirm.',
      {
        required: ['amount'],
        properties: {
          amount: { type: 'number', description: 'Dollars spent.' },
          category: { type: 'string', enum: EXPENSE_CATEGORIES, description: 'Gas is Fuel; lumber, gravel, pavers, plants are Materials; a helper paid by the day is Labor.' },
          description: { type: 'string', description: 'What it was and where, e.g. "Gravel, Home Depot".' },
          day: dayParam('Default today.'),
          project: projectParam,
          customer: { type: 'string', description: 'The customer whose job it was, if said.' },
          note: { type: 'string' },
        },
      }
    ),
    tool(
      'log_trip',
      'Prepare logging miles driven for the business (mileage), e.g. "log 34 miles to the Johnson job today". The miles must have been said. The pro must tap Confirm.',
      {
        required: ['miles'],
        properties: {
          miles: { type: 'number' },
          purpose: { type: 'string', enum: [...TRIP_PURPOSES], description: 'job, estimate (an estimate visit), supply_run, or other.' },
          day: dayParam('Default today.'),
          customer: customerParam,
          project: projectParam,
          destination: { type: 'string', description: 'Where they drove, if said.' },
          vehicle: { type: 'string', description: 'Part of the vehicle name, when they have several.' },
          note: { type: 'string' },
        },
      }
    ),
    tool(
      'update_project',
      'Prepare changing a project: its status ("we started the Smith patio", "Smith job is done", "put it on hold") and/or its start or finish day ("push the Lee job to next friday"). The pro must tap Confirm.',
      {
        properties: {
          project: projectParam,
          customer: customerParam,
          status: { type: 'string', enum: [...PROJECT_STATUSES], description: 'Started = in_progress, done/finished = completed.' },
          start_day: dayParam('Only if they changed when it starts.'),
          end_day: dayParam('Only if they changed when it finishes.'),
        },
      }
    ),
    tool(
      'start_project',
      'Prepare creating a project from an estimate the customer accepted ("turn the Smith estimate into a project"). The pro must tap Confirm.',
      { properties: { estimate: { type: 'string', description: 'The estimate number if said.' }, customer: customerParam } }
    ),
  ];
}

type Db = ReturnType<typeof createServiceRoleClient>;
type Prepared = { action: ChatProAction } | { error: string };
interface Context {
  userId: string;
  timeZone: string;
}

const text = (value: unknown, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const num = (value: unknown) => (typeof value === 'number' ? value : typeof value === 'string' ? Number(value.replace(/[$,]/g, '')) : NaN);
const docNumber = (value: unknown) => text(value, 40).replace(/[^\w-]/g, '');
const listed = (names: string[]) => names.slice(0, 5).join(', ');

/** Exactly one customer for a name they said, or the question to ask. */
async function oneCustomer(db: Db, ownerId: string, name: string, what = 'it') {
  if (!name) return { error: `Ask which customer ${what} is for.` };
  const rows = await customersNamed(db, ownerId, name);
  if (rows.length === 0) return { error: `No customer matches "${name}". Ask them to say the name again, or to add the customer first.` };
  if (rows.length > 1) {
    const exact = rows.filter((row) => contactDisplayName(row).toLowerCase() === name.toLowerCase());
    if (exact.length === 1) return { contact: exact[0] };
    return { error: `Several customers match "${name}" (${listed(rows.map(contactDisplayName))}). Ask which one.` };
  }
  return { contact: rows[0] };
}

/** The project they named (or the customer's only one), null when none was asked for, or the question to ask. */
async function findProject(
  db: Db,
  ownerId: string,
  args: Record<string, unknown>,
  options: { required: boolean }
): Promise<{ project: { id: string; name: string; status: string; customer_id: string | null } | null } | { error: string }> {
  const name = text(args.project, 80).replace(/[%_,()]/g, ' ').trim();
  const customer = text(args.customer, 80);
  if (!name && !customer) return options.required ? { error: 'Ask which project (its name or the customer).' } : { project: null };
  let query = db
    .from('pro_crm_projects')
    .select('id, name, status, customer_id')
    .eq('owner_id', ownerId)
    .order('updated_at', { ascending: false })
    .limit(10);
  if (name) query = query.ilike('name', `%${name}%`);
  if (customer) {
    const rows = await customersNamed(db, ownerId, customer);
    if (rows.length === 0) return { error: `No customer matches "${customer}". Ask them to say the name again.` };
    query = query.in('customer_id', rows.map((row) => row.id));
  }
  const { data } = await query;
  const all = data ?? [];
  // Running jobs first: "the Smith job" means the one that is not finished or cancelled.
  const open = all.filter((row) => row.status !== 'completed' && row.status !== 'cancelled');
  const projects = open.length > 0 ? open : all;
  if (projects.length === 0) {
    if (!name && !options.required) return { project: null };
    return { error: `No project matches${name ? ` "${name}"` : ''}. Ask which project they mean.` };
  }
  if (projects.length > 1) return { error: `Several projects match (${listed(projects.map((row) => row.name))}). Ask which one.` };
  return { project: projects[0] };
}

type DocStatus = 'draft' | 'sent' | 'partial' | 'overdue' | 'accepted';

interface FoundDoc {
  id: string;
  label: string;
  status: string;
  amount_cents: number;
  customer: string;
  email: string | null;
  customerId: string;
}

/** One invoice or estimate by number or customer, among the statuses given (drafts first), or the question to ask. */
async function findDocument(
  db: Db,
  ownerId: string,
  kind: 'invoice' | 'estimate',
  args: Record<string, unknown>,
  statuses: DocStatus[]
): Promise<FoundDoc | { error: string }> {
  const number = docNumber(args[kind]);
  const customer = text(args.customer, 80);
  if (!number && !customer) return { error: `Ask which ${kind} (the number or the customer).` };
  const table = kind === 'invoice' ? 'pro_crm_invoices' : 'pro_crm_estimates';
  let query = db
    .from(table)
    .select(kind === 'invoice' ? 'id, display_id, invoice_number, customer_id, amount_cents, status' : 'id, display_id, customer_id, amount_cents, status')
    .eq('owner_id', ownerId)
    .in('status', statuses)
    .order('created_at', { ascending: false })
    .limit(10);
  if (number) query = query.or(kind === 'invoice' ? `invoice_number.ilike.%${number}%,display_id.ilike.%${number}%` : `display_id.ilike.%${number}%`);
  if (customer) {
    const rows = await customersNamed(db, ownerId, customer);
    if (rows.length === 0) return { error: `No customer matches "${customer}". Ask them to say the name again.` };
    query = query.in('customer_id', rows.map((row) => row.id));
  }
  const { data } = await query;
  const rows = ((data ?? []) as unknown as Array<{ id: string; display_id: string | null; invoice_number?: string | null; customer_id: string; amount_cents: number; status: string }>);
  const drafts = rows.filter((row) => row.status === 'draft');
  const picked = !number && drafts.length > 0 ? drafts : rows;
  const label = (row: (typeof rows)[number]) => row.invoice_number || row.display_id || kind;
  if (picked.length === 0) return { error: `No ${kind} matches. Nothing was prepared. Ask which one they mean.` };
  if (picked.length > 1) return { error: `Several ${kind}s match (${listed(picked.map(label))}). Ask which one.` };
  const doc = picked[0];
  const { data: contact } = await db
    .from('pro_crm_customers')
    .select('id, first_name, last_name, display_name, company_name, email, billing_email')
    .eq('id', doc.customer_id)
    .maybeSingle();
  const row = contact as { email?: string | null; billing_email?: string | null } | null;
  return {
    id: doc.id,
    label: label(doc),
    status: doc.status,
    amount_cents: doc.amount_cents,
    customer: contact ? contactDisplayName(contact) : 'Customer',
    email: row?.billing_email?.trim() || row?.email?.trim() || null,
    customerId: doc.customer_id,
  };
}

/** A category from the list, matched loosely ("fuel", "materials", "material"), else Other. */
export function expenseCategory(raw: unknown): string {
  const word = text(raw, 40).toLowerCase();
  if (!word) return 'Other';
  const found = EXPENSE_CATEGORIES.find((item) => {
    const key = item.toLowerCase();
    return key === word || `${key}s` === word || key === `${word}s`;
  });
  if (found) return found;
  if (/\b(gas|gasoline|diesel)\b/.test(word)) return 'Fuel';
  return 'Other';
}

/** Digits of a US phone as (702) 555-1234; other lengths kept as said. Null when it is not a phone. */
export function cleanPhone(raw: unknown): string | null | 'bad' {
  const said = text(raw, 40);
  if (!said) return null;
  const digits = said.replace(/\D/g, '');
  const local = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  if (local.length === 10) return `(${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}`;
  if (local.length < 10) return 'bad';
  return said;
}

/** An email as spoken ("maria at gmail dot com") or typed. Null when none; 'bad' when it does not look like one. */
export function cleanEmail(raw: unknown): string | null | 'bad' {
  const said = text(raw, 120).toLowerCase();
  if (!said) return null;
  const email = said.replace(/\s+at\s+/g, '@').replace(/\s+dot\s+/g, '.').replace(/\s+/g, '');
  return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email) ? email : 'bad';
}

const dollars = (cents: number) => usd(cents) ?? '$0.00';

export async function prepareOfficeAction(name: OfficeActionName, args: Record<string, unknown>, context: Context): Promise<Prepared> {
  const db = createServiceRoleClient();
  const today = todayIn(context.timeZone);
  const owner = context.userId;

  if (name === 'add_customer') {
    const company = text(args.company, 120);
    let first = text(args.first_name, 60);
    let last = text(args.last_name, 60);
    // "Maria Lopez" all in first_name.
    if (first && !last && first.includes(' ')) [first, last] = [first.slice(0, first.lastIndexOf(' ')), first.slice(first.lastIndexOf(' ') + 1)];
    if (!company && !first) return { error: 'Ask for the customer\x27s name.' };
    if (!company && !last) return { error: `Ask for ${first}\x27s last name, or whether it is a company.` };
    const phone = cleanPhone(args.phone);
    if (phone === 'bad') return { error: 'The phone number sounds incomplete. Ask them to say it again, all ten digits.' };
    const email = cleanEmail(args.email);
    if (email === 'bad') return { error: 'The email did not come through clearly. Ask them to spell it.' };
    const shown = company && !first ? company : `${first} ${last}`.trim();
    const existing = await customersNamed(db, owner, shown);
    const same = existing.find((row) => contactDisplayName(row).toLowerCase() === shown.toLowerCase());
    if (same) return { error: `They already have a contact named ${contactDisplayName(same)}. Ask if they mean that one or want a second contact with a different name.` };
    const street = text(args.street, 120);
    const city = text(args.city, 80);
    const stateRaw = text(args.state, 30);
    const state = stateRaw.length === 2 ? stateRaw.toUpperCase() : stateRaw;
    const zip = text(args.zip, 10).replace(/[^\d-]/g, '');
    const note = text(args.note, 500);
    const address = [street, city, [state, zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    return {
      action: {
        kind: name,
        title: 'Add customer?',
        lines: [
          company && first ? `${shown} · ${company}` : shown,
          ...(phone || email ? [[phone, email].filter(Boolean).join(' · ')] : []),
          ...(address ? [address] : []),
          ...(note ? [note] : []),
        ].slice(0, 5),
        url: '/api/crm/customers',
        body: {
          ...(company && !first ? { kind: 'company', company_name: company } : { first_name: first, last_name: last, company_name: company || null }),
          phone,
          email,
          street_address: street || null,
          city: city || null,
          state: state || null,
          zip_code: zip || null,
          notes: note || null,
        },
        openUrl: '/crm/customers?open={id}',
      },
    };
  }

  if (name === 'draft_estimate') {
    const found = await oneCustomer(db, owner, text(args.customer, 80), 'the estimate');
    if ('error' in found) return { error: found.error ?? 'Ask which customer.' };
    const contact = found.contact;
    if (!(await contactCanBeInvoiced(db, contact.id).catch(() => true))) {
      return { error: `${contactDisplayName(contact)} has no role that can get an estimate. Nothing was prepared.` };
    }
    const draft = dictatedInvoice(args);
    if ('error' in draft) return { error: draft.error };
    const who = contactDisplayName(contact);
    const area = text(args.area, 80);
    const lines = draft.lineItems.map((line) => `${line.product_or_service}${line.description ? ` (${line.description})` : ''} = ${dollars(line.amount_cents)}`);
    const shown = lines.length > 2 ? [lines[0], `+ ${lines.length - 1} more lines`] : lines;
    const deposit = draft.depositCents ? ` · deposit ${draft.depositPercent ? `${draft.depositPercent}% ` : ''}${dollars(draft.depositCents)}` : '';
    return {
      action: {
        kind: name,
        title: 'Create estimate?',
        lines: [`${who}${area ? ` · ${area}` : ''}`, ...shown, `Total ${dollars(draft.totalCents)}${deposit}`].slice(0, 5),
        url: '/api/crm/estimates',
        body: {
          customerId: contact.id,
          lineItems: draft.lineItems,
          status: 'draft',
          depositCents: draft.depositCents,
          jobArea: area || null,
          note: text(args.note, 1000) || null,
        },
        openUrl: '/crm/estimates?id={id}',
        say: `Here is the estimate for ${who}: ${dollars(draft.totalCents)} total${draft.depositCents ? `, ${dollars(draft.depositCents)} deposit` : ''}. Check it and tap Confirm to save it as a draft.`,
      },
    };
  }

  if (name === 'send_invoice' || name === 'send_estimate') {
    const kind = name === 'send_invoice' ? 'invoice' : 'estimate';
    const statuses: DocStatus[] = kind === 'invoice' ? ['draft', 'sent', 'partial', 'overdue'] : ['draft', 'sent'];
    const doc = await findDocument(db, owner, kind, args, statuses);
    if ('error' in doc) return { error: doc.error };
    const again = doc.status !== 'draft';
    return {
      action: {
        kind: name,
        title: `${again ? 'Send again' : 'Send'} ${kind} ${doc.label}?`,
        lines: [
          `${doc.customer} · ${dollars(doc.amount_cents)}`,
          doc.email ? `To ${doc.email}, and in their Hub chat` : 'No email on file: it goes to their Hub chat',
        ],
        url: `/api/crm/${kind}s/${doc.id}/send`,
        body: {},
        openUrl: kind === 'invoice' ? `/crm/invoices/${doc.id}` : `/crm/estimates?id=${doc.id}`,
      },
    };
  }

  if (name === 'add_expense') {
    const amount = num(args.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) return { error: 'Ask how much they spent.' };
    const day = resolveDay(text(args.day, 40) || 'today', today);
    if (!day) return { error: 'Ask which day it was.' };
    if (day > today) return { error: 'That day is in the future. Ask which day they spent it.' };
    const found = await findProject(db, owner, args, { required: false });
    if ('error' in found) return { error: found.error };
    const category = expenseCategory(args.category);
    const description = text(args.description, 200);
    const amountCents = Math.round(amount * 100);
    return {
      action: {
        kind: name,
        title: 'Save expense?',
        lines: [
          `${dollars(amountCents)} · ${category}${description ? ` · ${description}` : ''}`,
          `${day}${found.project ? ` · ${found.project.name}` : ''}`,
        ],
        url: '/api/crm/expenses',
        body: {
          amountCents,
          category,
          expenseDate: day,
          description: description || null,
          note: text(args.note, 500) || null,
          projectId: found.project?.id ?? null,
        },
        openUrl: '/crm/expenses',
      },
    };
  }

  if (name === 'log_trip') {
    const miles = num(args.miles);
    if (!Number.isFinite(miles) || miles <= 0 || miles > 5000) return { error: 'Ask how many miles.' };
    const day = resolveDay(text(args.day, 40) || 'today', today);
    if (!day) return { error: 'Ask which day they drove.' };
    if (day > today) return { error: 'That day is in the future. Ask which day they drove.' };
    const { data: vehicleRows } = await db.from('pro_crm_vehicles').select('id, name').eq('owner_id', owner).order('created_at').limit(20);
    const vehicles = (vehicleRows ?? []) as { id: string; name: string }[];
    if (vehicles.length === 0) return { error: 'They have no vehicle in Mileage yet. Tell them to add one on the Mileage page first; then you can log trips.' };
    const word = text(args.vehicle, 60).toLowerCase();
    const matching = word ? vehicles.filter((row) => row.name.toLowerCase().includes(word)) : vehicles;
    if (matching.length === 0) return { error: `No vehicle matches "${text(args.vehicle, 60)}" (${listed(vehicles.map((row) => row.name))}). Ask which one.` };
    if (matching.length > 1) return { error: `Ask which vehicle: ${listed(matching.map((row) => row.name))}.` };
    const vehicle = matching[0];
    let customerId: string | null = null;
    let who = '';
    if (text(args.customer, 80)) {
      const found = await oneCustomer(db, owner, text(args.customer, 80));
      if ('error' in found) return { error: found.error ?? 'Ask which customer.' };
      customerId = found.contact.id;
      who = contactDisplayName(found.contact);
    }
    let project: { id: string; name: string } | null = null;
    if (text(args.project, 80)) {
      const found = await findProject(db, owner, args, { required: true });
      if ('error' in found) return { error: found.error };
      project = found.project;
    }
    const purpose = (TRIP_PURPOSES as readonly string[]).includes(String(args.purpose))
      ? (args.purpose as (typeof TRIP_PURPOSES)[number])
      : customerId || project
        ? 'job'
        : 'other';
    const destination = text(args.destination, 120);
    const rounded = Math.round(miles * 10) / 10;
    return {
      action: {
        kind: name,
        title: 'Log trip?',
        lines: [
          `${rounded} mi · ${PURPOSE_LABEL[purpose]}${who ? ` · ${who}` : ''}${project ? ` · ${project.name}` : ''}`,
          `${day} · ${vehicle.name}${destination ? ` · to ${destination}` : ''}`,
        ],
        url: '/api/crm/mileage/trips',
        body: {
          vehicleId: vehicle.id,
          customerId,
          projectId: project?.id ?? null,
          tripDate: day,
          purpose,
          destination: destination || null,
          miles: rounded,
          note: text(args.note, 500) || null,
        },
        openUrl: '/crm/mileage',
      },
    };
  }

  if (name === 'update_project') {
    const found = await findProject(db, owner, args, { required: true });
    if ('error' in found) return { error: found.error };
    const project = found.project!;
    const status = (PROJECT_STATUSES as readonly string[]).includes(String(args.status)) ? (args.status as ProjectStatus) : null;
    const startSaid = text(args.start_day, 40);
    const endSaid = text(args.end_day, 40);
    const startDate = startSaid ? resolveDay(startSaid, today) : null;
    const endDate = endSaid ? resolveDay(endSaid, today) : null;
    if (startSaid && !startDate) return { error: 'Ask which day it starts.' };
    if (endSaid && !endDate) return { error: 'Ask which day it finishes.' };
    if (!status && !startDate && !endDate) return { error: `Ask what to change on ${project.name}: its status (started, on hold, done), the start day or the finish day.` };
    if (status && status === project.status && !startDate && !endDate) return { error: `${project.name} is already ${STATUS_LABEL[status].toLowerCase()}. Nothing to change.` };
    if (startDate && endDate && endDate < startDate) return { error: 'The finish day is before the start day. Ask again.' };
    const current = (PROJECT_STATUSES as readonly string[]).includes(project.status) ? STATUS_LABEL[project.status as ProjectStatus] : project.status;
    return {
      action: {
        kind: name,
        method: 'PUT',
        title: 'Update project?',
        lines: [
          project.name,
          ...(status && status !== project.status ? [`Status: ${current} → ${STATUS_LABEL[status]}`] : []),
          ...(startDate ? [`Starts ${startDate}`] : []),
          ...(endDate ? [`Finishes ${endDate}`] : []),
        ],
        url: `/api/crm/projects/${project.id}`,
        body: {
          ...(status && status !== project.status ? { status } : {}),
          ...(startDate ? { startDate } : {}),
          ...(endDate ? { endDate } : {}),
        },
        openUrl: `/crm/projects/${project.id}`,
      },
    };
  }

  // start_project
  const doc = await findDocument(db, owner, 'estimate', args, ['accepted']);
  if ('error' in doc) {
    return { error: doc.error.replace(/^No estimate matches\./, 'No accepted estimate matches (a project starts from an estimate the customer accepted).') };
  }
  const { data: existing } = await db.from('pro_crm_projects').select('id, name').eq('owner_id', owner).eq('estimate_id', doc.id).limit(1).maybeSingle();
  if (existing) return { error: `Estimate ${doc.label} already has a project: ${existing.name}. Nothing was prepared.` };
  return {
    action: {
      kind: name,
      title: 'Create project?',
      lines: [`From estimate ${doc.label}`, `${doc.customer} · ${dollars(doc.amount_cents)}`],
      url: '/api/crm/projects/convert-from-estimate',
      body: { estimateId: doc.id },
      openUrl: '/crm/projects/{id}',
    },
  };
}
