import { createServiceRoleClient } from '@/lib/supabase/server';

/**
 * The Hub timeline: every important event on the site in one list for the admin, from every place
 * events are kept (admin bell, homeowner place timelines, pro CRM, bookings, job requests, leads).
 * Read when the admin opens it, so past events show too and nothing new has to be written.
 *
 * HUB_EVENT_TYPES is also the full list of event types: who does it and who sees it where.
 */

import { HUB_EVENT_TYPE_BY_KEY, type HubEvent } from '@/lib/admin/hub-events';

export * from '@/lib/admin/hub-events';

type Admin = ReturnType<typeof createServiceRoleClient>;
type Row = Record<string, unknown>;

const str = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);
const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const fullName = (row: Row | undefined): string | null =>
  row ? str(row.display_name) ?? ([str(row.first_name), str(row.last_name)].filter(Boolean).join(' ') || null) : null;

/** Rows from one source; a missing table or column (migration not run) gives none instead of failing. */
async function load(
  admin: Admin,
  table: string,
  columns: string,
  timeColumn: string,
  since: string,
  limit: number,
  extra?: (query: ReturnType<ReturnType<Admin['from']>['select']>) => ReturnType<ReturnType<Admin['from']>['select']>
): Promise<Row[]> {
  try {
    let query = admin.from(table as never).select(columns).gte(timeColumn, since).order(timeColumn, { ascending: false }).limit(limit);
    if (extra) query = extra(query);
    const { data, error } = await query;
    if (error) return [];
    return (data ?? []) as unknown as Row[];
  } catch {
    return [];
  }
}

async function byIds(admin: Admin, table: string, columns: string, key: string, ids: string[]): Promise<Map<string, Row>> {
  const map = new Map<string, Row>();
  const unique = [...new Set(ids.filter(Boolean))];
  for (let i = 0; i < unique.length; i += 300) {
    try {
      const { data } = await admin.from(table as never).select(columns).in(key, unique.slice(i, i + 300));
      for (const row of (data ?? []) as unknown as Row[]) map.set(String(row[key]), row);
    } catch {
      // table missing: names stay empty
    }
  }
  return map;
}

const SIGNUP_PRO = new Set(['contractor', 'handyman', 'installer', 'realtor']);

/** Every event since `days` ago, newest first. */
export async function loadHubTimeline({ days = 7, limit = 400 }: { days?: number; limit?: number } = {}): Promise<HubEvent[]> {
  const admin = createServiceRoleClient();
  const since = new Date(Date.now() - Math.min(Math.max(days, 1), 365) * 86_400_000).toISOString();
  const per = limit;

  const [bell, requests, leads, bookings, crmEstimates, activity, invoices, docEvents, payments, projects, visits, placeEvents] =
    await Promise.all([
      load(admin, 'admin_notification_events', 'id, event_type, entity_type, entity_id, display_name, detail, created_at', 'created_at', since, per),
      load(admin, 'estimates', 'id, first_name, last_name, city, state, project_type, project_description, source, created_at', 'created_at', since, per),
      load(admin, 'lead_referrals', 'id, estimate_id, business_id, status, created_at, responded_at', 'created_at', since, per),
      load(admin, 'pro_estimate_bookings', 'id, business_id, customer_user_id, guest_first_name, guest_last_name, service_name, status, slot_start_at, visit_city, created_at, updated_at', 'updated_at', since, per),
      load(admin, 'pro_crm_estimates', 'id, owner_id, customer_id, display_id, amount_cents, status, job_area, signed_at, signer_name, created_at, updated_at', 'updated_at', since, per),
      load(admin, 'pro_crm_activity', 'id, owner_id, customer_id, kind, detail, occurred_at', 'occurred_at', since, per),
      load(admin, 'pro_crm_invoices', 'id, owner_id, customer_id, invoice_number, amount_cents, status, created_at', 'created_at', since, per),
      load(admin, 'pro_crm_document_events', 'id, owner_id, invoice_id, action, payload, created_at', 'created_at', since, per),
      load(admin, 'pro_crm_invoice_payments', 'id, owner_id, invoice_id, amount_cents, method, voided_at, created_at', 'created_at', since, per),
      load(admin, 'pro_crm_projects', 'id, owner_id, customer_id, name, status, created_at, updated_at', 'updated_at', since, per),
      load(admin, 'pro_crm_maintenance_visits', 'id, owner_id, status, ended_at', 'ended_at', since, per),
      load(admin, 'customer_place_events', 'id, place_id, kind, title, detail, pro_name, occurred_at', 'occurred_at', since, per, (query) =>
        query.in('kind', ['place_entered', 'place_updated', 'pro_linked', 'document_received', 'project_shared', 'maintenance_started'])
      ),
    ]);

  // Names: pros by owner or business, CRM customers, homeowners by place.
  const ownerIds = [crmEstimates, activity, invoices, docEvents, payments, projects, visits].flatMap((rows) => rows.map((row) => String(row.owner_id ?? '')));
  const businessIds = [...leads, ...bookings].map((row) => String(row.business_id ?? ''));
  const customerIds = [crmEstimates, activity, invoices, projects].flatMap((rows) => rows.map((row) => String(row.customer_id ?? '')));
  const invoiceIds = [...docEvents, ...payments].map((row) => String(row.invoice_id ?? ''));
  const placeIds = placeEvents.map((row) => String(row.place_id ?? ''));

  const [bizByOwner, bizById, customers, invoiceRows, places] = await Promise.all([
    byIds(admin, 'businesses', 'owner_id, business_name', 'owner_id', ownerIds),
    byIds(admin, 'businesses', 'id, business_name', 'id', businessIds),
    byIds(admin, 'pro_crm_customers', 'id, first_name, last_name, display_name, company_name', 'id', customerIds),
    byIds(admin, 'pro_crm_invoices', 'id, invoice_number, amount_cents, customer_id', 'id', invoiceIds),
    byIds(admin, 'customer_places', 'id, user_id, name, city', 'id', placeIds),
  ]);
  const homeowners = await byIds(admin, 'profiles', 'id, first_name, last_name', 'id', [...places.values()].map((row) => String(row.user_id ?? '')));

  const pro = (ownerId: unknown) => str(bizByOwner.get(String(ownerId ?? ''))?.business_name);
  const biz = (businessId: unknown) => str(bizById.get(String(businessId ?? ''))?.business_name);
  const customer = (customerId: unknown) => {
    const row = customers.get(String(customerId ?? ''));
    return fullName(row) ?? str(row?.company_name);
  };
  const withPro = (proName: string | null, customerName: string | null) =>
    [proName, customerName ? `for ${customerName}` : null].filter(Boolean).join(' ') || null;
  const sinceTime = Date.parse(since);
  const inWindow = (iso: unknown) => typeof iso === 'string' && Date.parse(iso) >= sinceTime;

  const events: HubEvent[] = [];
  const push = (event: Omit<HubEvent, 'title'> & { title?: string }) => {
    const type = HUB_EVENT_TYPE_BY_KEY.get(event.key);
    events.push({ ...event, title: event.title ?? type?.label ?? event.key });
  };

  // Admin bell (accounts, deletions, maintenance stops, emails). Estimates, bookings, accepted
  // estimates and leads come from their own tables below, with more detail.
  for (const row of bell) {
    const type = String(row.event_type);
    const entity = String(row.entity_type);
    let key: string | null = null;
    let href: string | null = '/admin';
    if (type === 'signup') {
      key = entity === 'customer' ? 'signup_customer' : entity === 'business' ? 'business_created' : SIGNUP_PRO.has(entity) ? 'signup_pro' : 'signup_customer';
      href = entity === 'customer' ? '/admin/customers' : entity === 'business' ? '/admin/businesses' : '/admin/users';
    } else if (type === 'deletion') key = 'account_deleted';
    else if (type === 'maintenance') key = 'maintenance_stopped';
    else if (type === 'incoming_email') key = 'incoming_email';
    if (!key) continue;
    push({ id: `bell-${row.id}`, key, at: String(row.created_at), who: str(row.display_name), detail: str(row.detail), amountCents: null, href });
  }

  for (const row of requests) {
    const quick = row.source === 'quick_repair';
    const words = str(row.project_description);
    push({
      id: `request-${row.id}`,
      key: quick ? 'quick_fix' : 'estimate_request',
      at: String(row.created_at),
      who: [str(row.first_name), str(row.last_name)].filter(Boolean).join(' ') || null,
      detail: [quick ? null : str(row.project_type), [str(row.city), str(row.state)].filter(Boolean).join(', ') || null, words && words.length > 120 ? `${words.slice(0, 117)}…` : words]
        .filter(Boolean)
        .join(' · ') || null,
      amountCents: null,
      href: '/admin/estimates',
    });
  }

  for (const row of leads) {
    const name = biz(row.business_id);
    push({ id: `lead-${row.id}`, key: 'lead_sent', at: String(row.created_at), who: name, detail: null, amountCents: null, href: '/admin/estimates' });
    const status = String(row.status);
    const answered = str(row.responded_at);
    if (answered && (status === 'accepted' || status === 'declined' || status === 'expired')) {
      push({ id: `lead-${status}-${row.id}`, key: `lead_${status}`, at: answered, who: name, detail: null, amountCents: null, href: '/admin/estimates' });
    }
  }

  for (const row of bookings) {
    const who = [biz(row.business_id), [str(row.guest_first_name), str(row.guest_last_name)].filter(Boolean).join(' ') ? `with ${[str(row.guest_first_name), str(row.guest_last_name)].filter(Boolean).join(' ')}` : null]
      .filter(Boolean)
      .join(' ') || null;
    const slot = str(row.slot_start_at);
    const detail = [str(row.service_name), slot ? new Date(slot).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : null, str(row.visit_city)].filter(Boolean).join(' · ') || null;
    if (inWindow(row.created_at)) push({ id: `booking-${row.id}`, key: 'appointment_booked', at: String(row.created_at), who, detail, amountCents: null, href: '/admin/businesses' });
    if (row.status === 'cancelled') push({ id: `booking-cancel-${row.id}`, key: 'appointment_cancelled', at: String(row.updated_at ?? row.created_at), who, detail, amountCents: null, href: '/admin/businesses' });
    if (row.status === 'completed') push({ id: `booking-done-${row.id}`, key: 'appointment_done', at: String(row.updated_at ?? slot ?? row.created_at), who, detail, amountCents: null, href: '/admin/businesses' });
  }

  for (const row of crmEstimates) {
    const who = withPro(pro(row.owner_id), customer(row.customer_id));
    const detail = [str(row.display_id) ? `#${row.display_id}` : null, str(row.job_area)].filter(Boolean).join(' · ') || null;
    const amount = num(row.amount_cents);
    if (inWindow(row.created_at)) push({ id: `crm-estimate-${row.id}`, key: 'estimate_created', at: String(row.created_at), who, detail, amountCents: amount, href: null });
    if (str(row.signed_at) && inWindow(row.signed_at)) {
      push({ id: `crm-estimate-ok-${row.id}`, key: 'estimate_approved', at: String(row.signed_at), who, detail: [detail, str(row.signer_name) ? `signed by ${row.signer_name}` : null].filter(Boolean).join(' · ') || null, amountCents: amount, href: null });
    } else if (row.status === 'declined') {
      push({ id: `crm-estimate-no-${row.id}`, key: 'estimate_declined', at: String(row.updated_at), who, detail, amountCents: amount, href: null });
    }
  }

  const ACTIVITY_KEY: Record<string, string> = {
    estimate_sent: 'estimate_sent',
    estimate_viewed: 'estimate_viewed',
    invoice_viewed: 'invoice_viewed',
    statement_sent: 'statement_sent',
    files_sent: 'files_sent',
  };
  for (const row of activity) {
    const key = ACTIVITY_KEY[String(row.kind)];
    if (!key) continue;
    push({ id: `activity-${row.id}`, key, at: String(row.occurred_at), who: withPro(pro(row.owner_id), customer(row.customer_id)), detail: str(row.detail), amountCents: null, href: null });
  }

  for (const row of invoices) {
    push({ id: `invoice-${row.id}`, key: 'invoice_created', at: String(row.created_at), who: withPro(pro(row.owner_id), customer(row.customer_id)), detail: str(row.invoice_number), amountCents: num(row.amount_cents), href: null });
  }

  const DOC_KEY: Record<string, string> = { sent: 'invoice_sent', reminded: 'invoice_reminder', cancelled: 'invoice_cancelled', payment_voided: 'payment_voided' };
  for (const row of docEvents) {
    const key = DOC_KEY[String(row.action)];
    if (!key) continue;
    const invoice = invoiceRows.get(String(row.invoice_id ?? ''));
    const payload = (row.payload && typeof row.payload === 'object' ? row.payload : {}) as Row;
    const title =
      key === 'invoice_reminder'
        ? payload.kind === 'due_soon' ? 'Due soon reminder sent' : payload.kind === 'manual' ? 'Payment reminder sent' : 'Overdue reminder sent'
        : undefined;
    push({
      id: `doc-${row.id}`,
      key,
      title,
      at: String(row.created_at),
      who: withPro(pro(row.owner_id), customer(invoice?.customer_id)),
      detail: [str(invoice?.invoice_number), str(payload.to) ? `to ${payload.to}` : null].filter(Boolean).join(' · ') || null,
      amountCents: key === 'payment_voided' ? num(payload.amount_cents) : num(invoice?.amount_cents),
      href: null,
    });
  }

  for (const row of payments) {
    const invoice = invoiceRows.get(String(row.invoice_id ?? ''));
    push({
      id: `payment-${row.id}`,
      key: 'payment_received',
      at: String(row.created_at),
      who: withPro(pro(row.owner_id), customer(invoice?.customer_id)),
      detail: [str(invoice?.invoice_number), str(row.method)].filter(Boolean).join(' · ') || null,
      amountCents: num(row.amount_cents),
      href: null,
    });
  }

  for (const row of projects) {
    const who = withPro(pro(row.owner_id), customer(row.customer_id));
    if (inWindow(row.created_at)) push({ id: `project-${row.id}`, key: 'project_created', at: String(row.created_at), who, detail: str(row.name), amountCents: null, href: null });
    if (row.status === 'completed') push({ id: `project-done-${row.id}`, key: 'project_finished', at: String(row.updated_at), who, detail: str(row.name), amountCents: null, href: null });
  }

  for (const row of visits) {
    if (row.status !== 'completed' || !str(row.ended_at)) continue;
    push({ id: `visit-${row.id}`, key: 'visit_done', at: String(row.ended_at), who: pro(row.owner_id), detail: null, amountCents: null, href: null });
  }

  const PLACE_KEY: Record<string, string> = {
    place_entered: 'place_added',
    place_updated: 'place_updated',
    pro_linked: 'pro_linked',
    document_received: 'document_shared',
    project_shared: 'project_shared',
    maintenance_started: 'maintenance_started',
  };
  for (const row of placeEvents) {
    const key = PLACE_KEY[String(row.kind)];
    if (!key) continue;
    const place = places.get(String(row.place_id ?? ''));
    const owner = fullName(homeowners.get(String(place?.user_id ?? '')));
    push({
      id: `place-${row.id}`,
      key,
      at: String(row.occurred_at),
      who: [str(row.pro_name), owner ? (row.pro_name ? `for ${owner}` : owner) : null].filter(Boolean).join(' ') || null,
      detail: [str(place?.name), str(row.detail)].filter(Boolean).join(' · ') || null,
      amountCents: null,
      href: '/admin/customers',
    });
  }

  return events
    .filter((event) => inWindow(event.at))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, limit);
}
