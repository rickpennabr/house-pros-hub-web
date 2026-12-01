import { NextResponse } from 'next/server';
import { createClient, createServiceRoleClient } from '@/lib/supabase/server';
import { placeEventBy } from '@/lib/timeline/steps';
import { contactDisplayName } from '@/lib/crm/contact-name';

type AnyDb = { from: (table: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * GET /api/activity/unread
 * { places: { [placeId]: n }, placesTotal, crmTotal }
 * places: what pros did on each of the user's places since they last opened its timeline.
 * crmTotal (pros): what customers did since the pro last opened the feed banner.
 */
export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const db = supabase as unknown as AnyDb;

  const { data: seenRows } = await db.from('activity_seen').select('scope, seen_at').eq('user_id', user.id);
  const seen = new Map<string, string>(((seenRows ?? []) as Array<{ scope: string; seen_at: string }>).map((row) => [row.scope, row.seen_at]));

  // Homeowner: events from pros on each place.
  const places: Record<string, number> = {};
  /**
   * customerId / customerName / tab (pros): the CRM contact it is about and the Customer portal tab
   * that shows it (estimates, invoices or timeline), so the portal opens right there.
   */
  type Recent = {
    id: string;
    title: string;
    detail: string | null;
    at: string;
    href: string;
    who: 'pro' | 'customer';
    customerId?: string | null;
    customerName?: string | null;
    tab?: 'estimates' | 'invoices' | 'timeline';
    /** Happened since the pro last opened the Customer portal. */
    isNew?: boolean;
  };
  const recent: Recent[] = [];
  const { data: placeRows } = await supabase.from('customer_places').select('id').eq('user_id', user.id);
  const placeIds = (placeRows ?? []).map((row) => row.id);
  if (placeIds.length) {
    const { data: events } = await createServiceRoleClient()
      .from('customer_place_events')
      .select('id, place_id, kind, title, detail, pro_name, occurred_at')
      .in('place_id', placeIds)
      .order('occurred_at', { ascending: false })
      .limit(1000);
    for (const event of events ?? []) {
      if (placeEventBy(event.kind) !== 'pro') continue;
      const since = seen.get(`place:${event.place_id}:timeline`);
      if (since && Date.parse(event.occurred_at) <= Date.parse(since)) continue;
      places[event.place_id] = (places[event.place_id] ?? 0) + 1;
      if (recent.length < 6) {
        recent.push({
          id: `p-${event.id}`,
          title: event.title,
          detail: [event.pro_name, event.detail].filter(Boolean).join(' · ') || null,
          at: event.occurred_at,
          href: `/myplaces/${event.place_id}`,
          who: 'pro',
        });
      }
    }
  }
  const placesTotal = Object.values(places).reduce((sum, n) => sum + n, 0);

  // Pro: customer actions since the feed banner was last opened (first time: the last 7 days).
  let crmTotal = 0;
  const crmSince = seen.get('feed:crm') ?? new Date(Date.now() - 7 * 86_400_000).toISOString();
  const { count: views } = await db
    .from('pro_crm_activity')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', user.id)
    // A bounced or spam-flagged email needs the pro too (lib/email/delivery.ts).
    .in('kind', ['estimate_viewed', 'invoice_viewed', 'email_bounced', 'email_complained'])
    .gt('occurred_at', crmSince)
    .then((res: { count: number | null }) => res, () => ({ count: 0 }));
  const { count: approvals } = await supabase
    .from('pro_crm_estimates')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', user.id)
    .not('signer_name', 'is', null)
    .gt('signed_at', crmSince);
  const { count: payments } = await supabase
    .from('pro_crm_invoice_payments')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', user.id)
    .is('voided_at', null)
    .or('method.ilike.%card%,method.ilike.%stripe%,method.ilike.%online%')
    .gt('created_at', crmSince);
  const { data: businesses } = await supabase.from('businesses').select('id').eq('owner_id', user.id);
  const businessIds = (businesses ?? []).map((row) => row.id);
  const { count: bookings } = businessIds.length
    ? await createServiceRoleClient()
        .from('pro_estimate_bookings')
        .select('id', { count: 'exact', head: true })
        .in('business_id', businessIds)
        .gt('created_at', crmSince)
    : { count: 0 };
  crmTotal = (views ?? 0) + (approvals ?? 0) + (payments ?? 0) + (bookings ?? 0);

  // The latest important customer actions, for the feed card. With ?recent=1 (Customer portal),
  // nothing new still lists the last 30 days, so the portal always shows what customers did.
  const wantRecent = new URL(request.url).searchParams.get('recent') === '1';
  // The portal always lists the last 30 days (or since the last look, if older), new ones marked.
  const monthAgo = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const listSince = wantRecent ? (crmSince < monthAgo ? crmSince : monthAgo) : crmTotal > 0 ? crmSince : null;
  if (listSince) {
    // The Customer portal (?recent=1) lists everything; the feed card shows the latest few.
    const listLimit = wantRecent ? 50 : 5;
    const { data: approved } = await supabase
      .from('pro_crm_estimates')
      .select('id, display_id, signer_name, signed_at, amount_cents, customer_id')
      .eq('owner_id', user.id)
      .not('signer_name', 'is', null)
      .gt('signed_at', listSince)
      .order('signed_at', { ascending: false })
      .limit(listLimit);
    for (const row of approved ?? []) {
      recent.push({ id: `e-${row.id}`, title: 'Estimate approved', detail: `#${row.display_id} · signed by ${row.signer_name}`, at: row.signed_at!, href: `/crm/estimates?id=${row.id}`, who: 'customer', customerId: row.customer_id, tab: 'estimates' });
    }
    const { data: paid } = await supabase
      .from('pro_crm_invoice_payments')
      .select('id, invoice_id, amount_cents, created_at')
      .eq('owner_id', user.id)
      .is('voided_at', null)
      .or('method.ilike.%card%,method.ilike.%stripe%,method.ilike.%online%')
      .gt('created_at', listSince)
      .order('created_at', { ascending: false })
      .limit(listLimit);
    for (const row of paid ?? []) {
      recent.push({ id: `pay-${row.id}`, title: 'Paid online', detail: (row.amount_cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' }), at: row.created_at, href: `/crm/invoices/${row.invoice_id}`, who: 'customer', tab: 'invoices', customerId: `invoice:${row.invoice_id}` });
    }
    // Estimates and invoices the customer opened (the portal lists them one by one).
    if (wantRecent) {
      const { data: views } = await db
        .from('pro_crm_activity')
        .select('id, kind, customer_id, estimate_id, invoice_id, occurred_at, detail')
        .eq('owner_id', user.id)
        .in('kind', ['estimate_viewed', 'invoice_viewed', 'email_bounced', 'email_complained'])
        .gt('occurred_at', listSince)
        .order('occurred_at', { ascending: false })
        .limit(listLimit)
        .then((res: { data: unknown }) => res, () => ({ data: [] }));
      const viewRows = (views ?? []) as Array<{ id: string; kind: string; customer_id: string | null; estimate_id: string | null; invoice_id: string | null; occurred_at: string; detail?: string | null }>;
      const estimateIds = [...new Set(viewRows.map((row) => row.estimate_id).filter(Boolean))] as string[];
      const { data: estimates } = estimateIds.length
        ? await supabase.from('pro_crm_estimates').select('id, display_id').in('id', estimateIds)
        : { data: [] };
      const estimateNumber = new Map((estimates ?? []).map((row) => [row.id, row.display_id]));
      for (const row of viewRows) {
        if (row.kind === 'email_bounced' || row.kind === 'email_complained') {
          const onEstimate = Boolean(row.estimate_id);
          recent.push({
            id: `v-${row.id}`,
            title: row.kind === 'email_bounced' ? 'Email bounced' : 'Email marked as spam',
            detail: row.detail ?? null,
            at: row.occurred_at,
            href: onEstimate ? `/crm/estimates?id=${row.estimate_id}` : row.invoice_id ? `/crm/invoices/${row.invoice_id}` : '/crm/customers',
            who: 'customer',
            customerId: row.customer_id ?? (row.invoice_id ? `invoice:${row.invoice_id}` : null),
            tab: onEstimate ? 'estimates' : 'invoices',
          });
          continue;
        }
        const estimate = row.kind === 'estimate_viewed';
        const number = estimate && row.estimate_id ? estimateNumber.get(row.estimate_id) : null;
        recent.push({
          id: `v-${row.id}`,
          title: estimate ? 'Estimate opened' : 'Invoice opened',
          detail: number ? `#${number}` : null,
          at: row.occurred_at,
          href: estimate ? `/crm/estimates?id=${row.estimate_id}` : `/crm/invoices/${row.invoice_id}`,
          who: 'customer',
          customerId: row.customer_id ?? (row.invoice_id ? `invoice:${row.invoice_id}` : null),
          tab: estimate ? 'estimates' : 'invoices',
        });
      }
    }
    const { data: booked } = businessIds.length
      ? await createServiceRoleClient()
          .from('pro_estimate_bookings')
          .select('id, service_name, guest_first_name, created_at')
          .in('business_id', businessIds)
          .gt('created_at', listSince)
          .order('created_at', { ascending: false })
          .limit(listLimit)
      : { data: [] };
    for (const row of booked ?? []) {
      recent.push({ id: `b-${row.id}`, title: 'Appointment booked', detail: [row.guest_first_name, row.service_name].filter(Boolean).join(' · ') || null, at: row.created_at, href: '/crm/calendar', who: 'customer' });
    }

    // Invoice items point at their customer through the invoice; then every item gets its customer's name.
    const invoiceIds = [
      ...new Set(
        recent
          .map((item) => item.customerId)
          .filter((id): id is string => Boolean(id && id.startsWith('invoice:')))
          .map((id) => id.slice(8))
      ),
    ];
    const { data: invoices } = invoiceIds.length
      ? await supabase.from('pro_crm_invoices').select('id, customer_id, invoice_number').in('id', invoiceIds)
      : { data: [] };
    const invoiceRow = new Map((invoices ?? []).map((row) => [row.id, row]));
    for (const item of recent) {
      if (!item.customerId?.startsWith('invoice:')) continue;
      const invoice = invoiceRow.get(item.customerId.slice(8));
      item.customerId = invoice?.customer_id ?? null;
      if (invoice?.invoice_number && item.title === 'Invoice opened') item.detail = `#${invoice.invoice_number}`;
      if (invoice?.invoice_number && item.title === 'Paid online') item.detail = `${item.detail} · #${invoice.invoice_number}`;
    }
    const customerIds = [...new Set(recent.map((item) => item.customerId).filter(Boolean))] as string[];
    const { data: contacts } = customerIds.length
      ? await supabase.from('pro_crm_customers').select('id, display_name, company_name, first_name, last_name').in('id', customerIds)
      : { data: [] };
    const contactName = new Map((contacts ?? []).map((row) => [row.id, contactDisplayName(row)]));
    for (const item of recent) item.customerName = item.customerId ? contactName.get(item.customerId) ?? null : null;
  }
  recent.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  for (const item of recent) if (item.who === 'customer') item.isNew = Date.parse(item.at) > Date.parse(crmSince);

  return NextResponse.json({ places, placesTotal, crmTotal, recent: recent.slice(0, wantRecent ? 50 : 8) });
}
