import { joinMailLine, mailStreetKey, splitUnit } from '@/lib/address/unit';
import { createServiceRoleClient } from '@/lib/supabase/server';
import {
  contactHasPlace,
  documentPlaceId,
  docIsOnPlace,
  fileIsOnPlace,
  loadPlacedProjects,
} from '@/lib/places/contact-places';

export const PLACE_EVENT_KINDS = [
  'place_entered',
  'pro_linked',
  'estimate_received',
  'estimate_approved',
  'estimate_declined',
  'invoice_received',
  'invoice_paid',
  'document_received',
  'project_shared',
  'maintenance_started',
  'maintenance_stopped',
  'appointment_booked',
  'appointment_cancelled',
  'appointment_completed',
  'appointment_rescheduled',
  'place_updated',
  'invoice_reminder',
  'payment_received',
  'project_completed',
  'visit_completed',
  'repair_requested',
] as const;

export type PlaceEventKind = (typeof PLACE_EVENT_KINDS)[number];

export interface PlaceTimelineEvent {
  id: string;
  kind: PlaceEventKind;
  occurredAt: string;
  title: string;
  detail: string | null;
  proName: string | null;
  /** The pro this event is from (null for the customer's own events). */
  ownerId: string | null;
  jobArea: string | null;
  amountCents: number | null;
  estimateId: string | null;
  invoiceId: string | null;
  documentId: string | null;
  projectId: string | null;
  bookingId: string | null;
  taskId: string | null;
}

export interface RecordPlaceEventInput {
  placeId: string;
  kind: PlaceEventKind;
  title: string;
  detail?: string | null;
  occurredAt?: string | null;
  proName?: string | null;
  ownerId?: string | null;
  customerId?: string | null;
  estimateId?: string | null;
  invoiceId?: string | null;
  documentId?: string | null;
  projectId?: string | null;
  bookingId?: string | null;
  taskId?: string | null;
  jobArea?: string | null;
  amountCents?: number | null;
  /** Used when the database does not allow `kind` yet (its migration has not run). */
  fallbackKind?: PlaceEventKind;
}

export interface PlaceAppointmentTimelineRow {
  id: string;
  source: 'booking' | 'task';
  serviceName: string | null;
  status: 'confirmed' | 'cancelled' | 'completed';
  startAt: string;
  createdAt: string;
  proName: string;
  ownerId?: string | null;
  customerId?: string | null;
}

type Admin = ReturnType<typeof createServiceRoleClient>;

function cleanArea(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return null;
  return trimmed.slice(0, 80);
}

async function businessName(admin: Admin, ownerId: string | null | undefined): Promise<string | null> {
  if (!ownerId) return null;
  const { data } = await admin
    .from('businesses')
    .select('business_name')
    .eq('owner_id', ownerId)
    .eq('is_active', true)
    .limit(1)
    .maybeSingle();
  return data?.business_name?.trim() || null;
}

/**
 * Append one timeline row. Duplicate unique keys are ignored so send/claim/sync stay safe.
 */
export async function recordPlaceEvent(input: RecordPlaceEventInput): Promise<void> {
  const placeId = input.placeId?.trim();
  const title = input.title?.trim();
  if (!placeId || !title) return;

  const admin = createServiceRoleClient();
  const insertAs = (kind: PlaceEventKind) => admin.from('customer_place_events').insert({
    place_id: placeId,
    kind,
    title: title.slice(0, 200),
    detail: input.detail?.trim()?.slice(0, 500) || null,
    occurred_at: input.occurredAt || new Date().toISOString(),
    pro_name: input.proName?.trim()?.slice(0, 160) || null,
    owner_id: input.ownerId || null,
    customer_id: input.customerId || null,
    estimate_id: input.estimateId || null,
    invoice_id: input.invoiceId || null,
    document_id: input.documentId || null,
    project_id: input.projectId || null,
    booking_id: input.bookingId || null,
    task_id: input.taskId || null,
    job_area: cleanArea(input.jobArea),
    amount_cents: typeof input.amountCents === 'number' ? input.amountCents : null,
  });

  let { error } = await insertAs(input.kind);
  // 23514: the kind check does not list this kind yet. Keep the step on the timeline anyway.
  if (error?.code === '23514' && input.fallbackKind) ({ error } = await insertAs(input.fallbackKind));
  if (error && error.code !== '23505') {
    console.error('[recordPlaceEvent]', input.kind, error.message);
  }
}

function zipKey(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase().slice(0, 5);
}

function visitMatchesPlace(
  visit: { street?: string | null; zip?: string | null },
  place: { street: string | null; zip_code: string | null },
  aloneOnAccount: boolean
): boolean {
  const visitStreet = mailStreetKey(visit.street);
  const placeStreet = mailStreetKey(place.street);
  if (visitStreet && placeStreet) {
    if (visitStreet !== placeStreet) return false;
    const visitZip = zipKey(visit.zip);
    const placeZip = zipKey(place.zip_code);
    if (visitZip && placeZip && visitZip !== placeZip) return false;
    return true;
  }
  return aloneOnAccount && !visitStreet;
}

/**
 * Resolve My Places rows for a visit address (signed-in user or guest email on a CRM contact).
 */
export async function findPlaceIdsForVisit(params: {
  customerUserId?: string | null;
  guestEmail?: string | null;
  street?: string | null;
  zip?: string | null;
}): Promise<string[]> {
  const admin = createServiceRoleClient();
  const ids = new Set<string>();
  const street = params.street ?? null;
  const zip = params.zip ?? null;

  if (params.customerUserId) {
    const { data: places } = await admin
      .from('customer_places')
      .select('id, street, zip_code')
      .eq('user_id', params.customerUserId);
    const alone = (places ?? []).length <= 1;
    for (const place of places ?? []) {
      if (visitMatchesPlace({ street, zip }, place, alone)) ids.add(place.id);
    }
  }

  const email = params.guestEmail?.trim().toLowerCase();
  if (email) {
    const { data: customers } = await admin
      .from('pro_crm_customers')
      .select('place_id')
      .ilike('email', email)
      .not('place_id', 'is', null);
    const placeIds = [...new Set((customers ?? []).map((row) => row.place_id).filter(Boolean))] as string[];
    if (placeIds.length) {
      const { data: places } = await admin
        .from('customer_places')
        .select('id, street, zip_code')
        .in('id', placeIds);
      const alone = (places ?? []).length <= 1;
      for (const place of places ?? []) {
        if (visitMatchesPlace({ street, zip }, place, alone)) ids.add(place.id);
      }
    }
  }

  return [...ids];
}

/** Idempotent timeline rows for appointments already loaded on a place. */
export async function syncPlaceAppointmentTimeline(
  placeId: string,
  appointments: PlaceAppointmentTimelineRow[]
): Promise<void> {
  if (!placeId || appointments.length === 0) return;

  for (const visit of appointments) {
    const detail = [visit.serviceName, visit.startAt].filter(Boolean).join(' · ') || null;
    const bookingId = visit.source === 'booking' ? visit.id : null;
    const taskId = visit.source === 'task' ? visit.id : null;
    const base = {
      placeId,
      detail,
      proName: visit.proName,
      ownerId: visit.ownerId,
      customerId: visit.customerId,
      bookingId,
      taskId,
    };

    await recordPlaceEvent({
      ...base,
      kind: 'appointment_booked',
      title: 'Appointment booked',
      occurredAt: visit.createdAt || visit.startAt,
    });

    if (visit.status === 'cancelled') {
      await recordPlaceEvent({
        ...base,
        kind: 'appointment_cancelled',
        title: 'Appointment cancelled',
        occurredAt: visit.startAt,
      });
    } else if (visit.status === 'completed' || Date.parse(visit.startAt) < Date.now()) {
      // Past confirmed CRM tasks count as completed on the timeline.
      if (visit.status === 'completed' || visit.source === 'task') {
        await recordPlaceEvent({
          ...base,
          kind: 'appointment_completed',
          title: 'Appointment completed',
          occurredAt: visit.startAt,
        });
      }
    }
  }
}

export async function recordBookingPlaceEvent(params: {
  bookingId: string;
  kind: 'appointment_booked' | 'appointment_cancelled' | 'appointment_completed' | 'appointment_rescheduled';
  title: string;
  detail?: string | null;
  occurredAt?: string | null;
  proName?: string | null;
  ownerId?: string | null;
  customerUserId?: string | null;
  guestEmail?: string | null;
  street?: string | null;
  zip?: string | null;
}): Promise<void> {
  const placeIds = await findPlaceIdsForVisit({
    customerUserId: params.customerUserId,
    guestEmail: params.guestEmail,
    street: params.street,
    zip: params.zip,
  });
  for (const placeId of placeIds) {
    await recordPlaceEvent({
      placeId,
      kind: params.kind,
      title: params.title,
      detail: params.detail,
      occurredAt: params.occurredAt,
      proName: params.proName,
      ownerId: params.ownerId,
      bookingId: params.bookingId,
    });
  }
}

/**
 * Quick FIX (or any repair request sent to the Hub): put "Repair requested" on the customer's
 * timeline for that address. A signed-in customer with no saved place there gets one made from the
 * request's address, so the request always has a timeline to show on. Never throws.
 */
export async function recordRepairRequestedPlaceEvent(params: {
  estimateId: string;
  userId?: string | null;
  email?: string | null;
  street?: string | null;
  apartment?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
  description?: string | null;
  photoCount?: number;
  occurredAt?: string | null;
  /** Timeline title. Default "Repair requested" (Quick FIX); ProBot uses "Estimate requested" for other work. */
  title?: string;
}): Promise<string[]> {
  try {
    const split = splitUnit((params.street ?? '').trim());
    const street = joinMailLine(split.street, (params.apartment ?? '').trim() || split.unit).slice(0, 160);
    const zip = (params.zip ?? '').trim();
    let placeIds = await findPlaceIdsForVisit({
      customerUserId: params.userId,
      // Guests only: a signed-in customer's own places are the ones to use.
      guestEmail: params.userId ? null : params.email,
      street,
      zip,
    });

    const city = (params.city ?? '').trim().slice(0, 80);
    const state = (params.state ?? '').trim().toUpperCase();
    if (placeIds.length === 0 && params.userId && street && city && state.length === 2 && /^\d{5}(-\d{4})?$/.test(zip)) {
      const admin = createServiceRoleClient();
      const name = split.street || street;
      const { data, error } = await admin
        .from('customer_places')
        .insert({ user_id: params.userId, kind: 'house', name: name.slice(0, 120), street, city, state, zip_code: zip })
        .select('id')
        .single();
      if (error || !data) {
        console.error('[recordRepairRequestedPlaceEvent] place', error?.message);
      } else {
        await recordPlaceEntered(data.id, name, params.occurredAt);
        placeIds = [data.id];
      }
    }

    const words = (params.description ?? '').replace(/\s+/g, ' ').trim();
    const photos = params.photoCount ? `${params.photoCount} photo${params.photoCount === 1 ? '' : 's'}` : null;
    const detail = [words.length > 160 ? `${words.slice(0, 157)}…` : words, photos].filter(Boolean).join(' · ') || null;
    for (const placeId of placeIds) {
      await recordPlaceEvent({
        placeId,
        kind: 'repair_requested',
        fallbackKind: 'place_updated',
        title: params.title ?? 'Repair requested',
        detail,
        occurredAt: params.occurredAt,
        proName: 'House Pros Hub',
      });
    }
    return placeIds;
  } catch (err) {
    console.error('[recordRepairRequestedPlaceEvent]', err);
    return [];
  }
}

export async function recordPlaceEntered(placeId: string, name: string, occurredAt?: string | null): Promise<void> {
  await recordPlaceEvent({
    placeId,
    kind: 'place_entered',
    title: 'Place added',
    detail: name.trim().slice(0, 200) || 'My place',
    occurredAt: occurredAt ?? undefined,
  });
}

/**
 * Resolve the My Place for a CRM customer and record an event there.
 * Returns the place id when linked; null when the contact is not on a place yet.
 */
export async function recordCustomerPlaceEvent(
  customerId: string,
  input: Omit<RecordPlaceEventInput, 'placeId' | 'customerId'> & { placeId?: string }
): Promise<string | null> {
  const admin = createServiceRoleClient();
  const { data: customer } = await admin
    .from('pro_crm_customers')
    .select('id, place_id, owner_id')
    .eq('id', customerId)
    .maybeSingle();
  if (!customer) return null;
  // The document's own property when it is one of the contact's, else the contact's default.
  const placeId =
    input.placeId && input.placeId !== customer.place_id && (await contactHasPlace(admin, customer.id, input.placeId))
      ? input.placeId
      : customer.place_id;
  if (!placeId) return null;

  const proName = input.proName ?? (await businessName(admin, customer.owner_id));
  await recordPlaceEvent({
    ...input,
    placeId,
    customerId: customer.id,
    ownerId: input.ownerId ?? customer.owner_id,
    proName,
  });
  return placeId;
}

export async function recordEstimateReceived(params: {
  customerId: string;
  estimateId: string;
  estimateNumber: string;
  amountCents: number;
  jobArea?: string | null;
  ownerId?: string | null;
  occurredAt?: string | null;
}): Promise<void> {
  const area = cleanArea(params.jobArea);
  const placeId = (await documentPlaceId(createServiceRoleClient(), { kind: 'estimate', id: params.estimateId })) ?? undefined;
  await recordCustomerPlaceEvent(params.customerId, {
    placeId,
    kind: 'estimate_received',
    title: area ? `Estimate received · ${area}` : 'Estimate received',
    detail: `#${params.estimateNumber}`,
    estimateId: params.estimateId,
    amountCents: params.amountCents,
    jobArea: area,
    ownerId: params.ownerId,
    occurredAt: params.occurredAt,
  });
}

export async function recordEstimateApproved(params: {
  customerId: string;
  estimateId: string;
  estimateNumber: string;
  amountCents: number;
  jobArea?: string | null;
  ownerId?: string | null;
}): Promise<void> {
  const area = cleanArea(params.jobArea);
  const placeId = (await documentPlaceId(createServiceRoleClient(), { kind: 'estimate', id: params.estimateId })) ?? undefined;
  await recordCustomerPlaceEvent(params.customerId, {
    placeId,
    kind: 'estimate_approved',
    title: area ? `Estimate approved · ${area}` : 'Estimate approved',
    detail: `#${params.estimateNumber}`,
    estimateId: params.estimateId,
    amountCents: params.amountCents,
    jobArea: area,
    ownerId: params.ownerId,
  });
}

export async function recordInvoiceReceived(params: {
  customerId: string;
  invoiceId: string;
  invoiceNumber: string;
  amountCents: number;
  ownerId?: string | null;
  occurredAt?: string | null;
}): Promise<void> {
  const placeId = (await documentPlaceId(createServiceRoleClient(), { kind: 'invoice', id: params.invoiceId })) ?? undefined;
  await recordCustomerPlaceEvent(params.customerId, {
    placeId,
    kind: 'invoice_received',
    title: 'Invoice received',
    detail: params.invoiceNumber,
    invoiceId: params.invoiceId,
    amountCents: params.amountCents,
    ownerId: params.ownerId,
    occurredAt: params.occurredAt,
  });
}

export async function recordInvoicePaid(params: {
  customerId: string;
  invoiceId: string;
  invoiceNumber: string;
  amountCents: number;
  ownerId?: string | null;
}): Promise<void> {
  const placeId = (await documentPlaceId(createServiceRoleClient(), { kind: 'invoice', id: params.invoiceId })) ?? undefined;
  await recordCustomerPlaceEvent(params.customerId, {
    placeId,
    kind: 'invoice_paid',
    title: 'Invoice paid',
    detail: params.invoiceNumber,
    invoiceId: params.invoiceId,
    amountCents: params.amountCents,
    ownerId: params.ownerId,
  });
}

export async function recordDocumentReceived(params: {
  customerId: string;
  documentId: string;
  title: string;
  kind: string;
  ownerId?: string | null;
  /** The file's project: the file goes on that project's property. */
  projectId?: string | null;
}): Promise<void> {
  let placeId: string | undefined;
  if (params.projectId) {
    const projects = await loadPlacedProjects(createServiceRoleClient(), [params.customerId]);
    placeId = projects.find((row) => row.id === params.projectId)?.place_id ?? undefined;
  }
  await recordCustomerPlaceEvent(params.customerId, {
    placeId,
    kind: 'document_received',
    title: 'Document received',
    detail: params.title,
    documentId: params.documentId,
    ownerId: params.ownerId,
  });
}

/** A pro on the house fixed its details. `changes` reads like "Address: 1 Main St → 1 Main Street". */
export async function recordPlaceUpdated(params: {
  placeId: string;
  ownerId: string;
  customerId: string;
  changes: string[];
}): Promise<void> {
  if (params.changes.length === 0) return;
  const proName = await businessName(createServiceRoleClient(), params.ownerId);
  await recordPlaceEvent({
    placeId: params.placeId,
    kind: 'place_updated',
    title: proName ? `${proName} updated this place` : 'Place details updated',
    detail: params.changes.join(' · '),
    customerId: params.customerId,
    ownerId: params.ownerId,
    proName,
  });
}

export async function recordProLinked(params: {
  placeId: string;
  customerId: string;
  ownerId: string;
  occurredAt?: string | null;
}): Promise<void> {
  const admin = createServiceRoleClient();
  const proName = await businessName(admin, params.ownerId);
  await recordPlaceEvent({
    placeId: params.placeId,
    kind: 'pro_linked',
    title: proName ? `${proName} linked` : 'Professional linked',
    detail: 'Work from this professional will show on this place.',
    customerId: params.customerId,
    ownerId: params.ownerId,
    proName,
    occurredAt: params.occurredAt,
  });
}

/**
 * Fill timeline gaps from CRM rows already on the place (idempotent unique indexes).
 */
export async function syncPlaceTimelineFromCrm(placeId: string, customerIds: string[]): Promise<void> {
  if (!placeId || customerIds.length === 0) return;
  const admin = createServiceRoleClient();

  const { data: customers } = await admin
    .from('pro_crm_customers')
    .select('id, owner_id, place_id')
    .in('id', customerIds);
  const placed = customers ?? [];
  const ownerIds = [...new Set((customers ?? []).map((row) => row.owner_id))];
  const { data: businesses } = ownerIds.length
    ? await admin.from('businesses').select('owner_id, business_name').in('owner_id', ownerIds)
    : { data: [] as { owner_id: string; business_name: string }[] };
  const proName = (ownerId: string) =>
    (businesses ?? []).find((biz) => biz.owner_id === ownerId)?.business_name ?? null;
  const ownerFor = (customerId: string) =>
    (customers ?? []).find((row) => row.id === customerId)?.owner_id ?? null;

  const [{ data: estimates }, { data: invoices }, { data: docs }] = await Promise.all([
    admin
      .from('pro_crm_estimates')
      .select('id, customer_id, owner_id, place_id, display_id, amount_cents, status, job_area, created_at, updated_at')
      .in('customer_id', customerIds)
      .neq('status', 'draft'),
    admin
      .from('pro_crm_invoices')
      .select('id, customer_id, owner_id, place_id, invoice_number, amount_cents, status, created_at, invoice_date')
      .in('customer_id', customerIds)
      .neq('status', 'draft'),
    admin
      .from('pro_crm_customer_documents')
      .select('id, customer_id, owner_id, project_id, title, kind, created_at')
      .in('customer_id', customerIds)
      .eq('visible_to_customer', true),
  ]);
  const projectsById = new Map((await loadPlacedProjects(admin, customerIds)).map((row) => [row.id, row]));

  for (const estimate of (estimates ?? []).filter((row) => docIsOnPlace(row, placeId, placed))) {
    const number = String(estimate.display_id ?? estimate.id.slice(0, 8));
    const area = cleanArea(estimate.job_area);
    const ownerId = estimate.owner_id || ownerFor(estimate.customer_id);
    await recordPlaceEvent({
      placeId,
      kind: 'estimate_received',
      title: area ? `Estimate received · ${area}` : 'Estimate received',
      detail: `#${number}`,
      occurredAt: estimate.created_at,
      proName: ownerId ? proName(ownerId) : null,
      ownerId,
      customerId: estimate.customer_id,
      estimateId: estimate.id,
      jobArea: area,
      amountCents: estimate.amount_cents,
    });
    if (estimate.status === 'accepted') {
      await recordPlaceEvent({
        placeId,
        kind: 'estimate_approved',
        title: area ? `Estimate approved · ${area}` : 'Estimate approved',
        detail: `#${number}`,
        occurredAt: estimate.updated_at,
        proName: ownerId ? proName(ownerId) : null,
        ownerId,
        customerId: estimate.customer_id,
        estimateId: estimate.id,
        jobArea: area,
        amountCents: estimate.amount_cents,
      });
    } else if (estimate.status === 'declined') {
      await recordPlaceEvent({
        placeId,
        kind: 'estimate_declined',
        title: area ? `Estimate declined · ${area}` : 'Estimate declined',
        detail: `#${number}`,
        occurredAt: estimate.updated_at,
        proName: ownerId ? proName(ownerId) : null,
        ownerId,
        customerId: estimate.customer_id,
        estimateId: estimate.id,
        jobArea: area,
        amountCents: estimate.amount_cents,
      });
    }
  }

  for (const invoice of (invoices ?? []).filter((row) => docIsOnPlace(row, placeId, placed))) {
    const ownerId = invoice.owner_id || ownerFor(invoice.customer_id);
    await recordPlaceEvent({
      placeId,
      kind: 'invoice_received',
      title: 'Invoice received',
      detail: invoice.invoice_number,
      occurredAt: invoice.created_at || `${invoice.invoice_date}T12:00:00.000Z`,
      proName: ownerId ? proName(ownerId) : null,
      ownerId,
      customerId: invoice.customer_id,
      invoiceId: invoice.id,
      amountCents: invoice.amount_cents,
    });
    if (invoice.status === 'paid') {
      await recordPlaceEvent({
        placeId,
        kind: 'invoice_paid',
        title: 'Invoice paid',
        detail: invoice.invoice_number,
        occurredAt: invoice.created_at,
        proName: ownerId ? proName(ownerId) : null,
        ownerId,
        customerId: invoice.customer_id,
        invoiceId: invoice.id,
        amountCents: invoice.amount_cents,
      });
    }
  }

  // A file follows its project's property; any other file goes on the contact's default.
  for (const doc of (docs ?? []).filter((row) => fileIsOnPlace(row, projectsById, placeId, placed))) {
    const ownerId = doc.owner_id || ownerFor(doc.customer_id);
    await recordPlaceEvent({
      placeId,
      kind: 'document_received',
      title: 'Document received',
      detail: doc.title,
      occurredAt: doc.created_at,
      proName: ownerId ? proName(ownerId) : null,
      ownerId,
      customerId: doc.customer_id,
      documentId: doc.id,
    });
  }

  for (const customer of customers ?? []) {
    await recordProLinked({
      placeId,
      customerId: customer.id,
      ownerId: customer.owner_id,
    });
  }
}

export async function listPlaceTimeline(placeId: string): Promise<PlaceTimelineEvent[]> {
  const admin = createServiceRoleClient();
  const { data, error } = await admin
    .from('customer_place_events')
    .select(
      'id, kind, occurred_at, title, detail, pro_name, owner_id, job_area, amount_cents, estimate_id, invoice_id, document_id, project_id, booking_id, task_id'
    )
    .eq('place_id', placeId)
    .order('occurred_at', { ascending: false })
    .limit(200);
  if (error) {
    console.error('[listPlaceTimeline]', error.message);
    return [];
  }
  return (data ?? []).map((row) => ({
    id: row.id,
    kind: row.kind as PlaceEventKind,
    occurredAt: row.occurred_at,
    title: row.title,
    detail: row.detail,
    proName: row.pro_name,
    ownerId: row.owner_id,
    jobArea: row.job_area,
    amountCents: row.amount_cents,
    estimateId: row.estimate_id,
    invoiceId: row.invoice_id,
    documentId: row.document_id,
    projectId: row.project_id,
    bookingId: row.booking_id,
    taskId: row.task_id,
  }));
}
