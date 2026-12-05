import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { sendProEstimateBookingEmails } from '@/lib/services/emailService';
import { recordAdminBellEvent } from '@/lib/services/adminNotifications';
import type { ProEstimateBookingEmailData } from '@/lib/utils/emailTemplates';
import { readVisitAddress, formatVisitAddress } from '@/lib/booking/visitAddress';
import { confirmationEmailCopy } from '@/lib/booking/bookingEmailCopy';
import { checkRateLimit } from '@/lib/middleware/rateLimit';
import { isMissingServicesTable } from '@/lib/booking/catalogAccess';
import { loadBusinessBookingWindow } from '@/lib/booking/loadBookingWindow';
import { isMissingCatalogTable } from '@/lib/crm/catalog-db';
import { slotIsOpen } from '@/lib/booking/openSlots';
import { appointmentManageUrl, bookingLocale } from '@/lib/booking/appointmentPolicy';
import { originFromRequest } from '@/lib/booking/appointmentNotice';
import { recordBookingPlaceEvent } from '@/lib/places/timeline';
import { readServiceBookingMinutes, visitMinutesFor } from '@/lib/booking/bookingRules';
import { sendBusinessPushNotification } from '@/lib/services/pushNotificationService';

/** A LIKE pattern that matches the text itself: backslash, % and _ are escaped. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => '\\' + char);
}

/**
 * POST /api/booking
 * Create a ProEstimate booking. Caller may be authenticated (customer) or guest (must send guest info).
 * Body: { businessId, slotStartAt, slotEndAt [, guestEmail, guestFirstName, guestLastName, guestPhone ] }
 */
export async function POST(request: NextRequest) {
  const rateLimitRes = await checkRateLimit(request, 'booking');
  if (rateLimitRes) return rateLimitRes;

  try {
    const body = await request.json().catch(() => ({}));
    const businessId = body.businessId;
    const slotStartAt = body.slotStartAt;
    const slotEndAt = body.slotEndAt;
    const guestEmail = typeof body.guestEmail === 'string' ? body.guestEmail.trim().toLowerCase() : '';
    const guestFirstName = typeof body.guestFirstName === 'string' ? body.guestFirstName.trim() : '';
    const guestLastName = typeof body.guestLastName === 'string' ? body.guestLastName.trim() : '';
    const guestPhone = typeof body.guestPhone === 'string' ? body.guestPhone.trim() : '';
    const requestedServiceId = typeof body.serviceId === 'string' ? body.serviceId.trim() : '';
    // `request.json()` is `any`. TypeScript 5.9 infers `new Set(any[])` as `Set<unknown>`,
    // so narrow to `unknown[]` before the string guard.
    const rawServiceIds: unknown[] = Array.isArray(body.serviceIds) ? body.serviceIds : [];
    const requestedServiceIds = [
      ...new Set(
        rawServiceIds
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
          .map((id) => id.trim())
      ),
    ].slice(0, 12);
    if (requestedServiceId && !requestedServiceIds.includes(requestedServiceId)) {
      requestedServiceIds.push(requestedServiceId);
    }
    const includeGeneralEstimate = body.generalEstimate === true;
    const includeFollowUpEstimate = body.followUpEstimate === true;
    const customerLocale = bookingLocale(body.locale);

    if (!businessId || !slotStartAt || !slotEndAt) {
      return NextResponse.json({ error: 'businessId, slotStartAt, and slotEndAt are required' }, { status: 400 });
    }

    const start = new Date(slotStartAt);
    const end = new Date(slotEndAt);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
      return NextResponse.json({ error: 'Invalid appointment time' }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    let customerUserId: string | null = null;
    let customerEmail: string;
    let customerName: string;

    if (user?.id) {
      customerUserId = user.id;
      customerEmail = (user.email ?? '').trim().toLowerCase();
      const meta = user.user_metadata ?? {};
      const first = (meta.first_name ?? meta.firstName ?? '').trim();
      const last = (meta.last_name ?? meta.lastName ?? '').trim();
      customerName = [first, last].filter(Boolean).join(' ').trim() || 'Customer';
      if (!customerEmail) {
        return NextResponse.json({ error: 'Signed-in user must have an email' }, { status: 400 });
      }
    } else {
      if (!guestEmail || !guestFirstName || !guestLastName) {
        return NextResponse.json({ error: 'Guest booking requires guestEmail, guestFirstName, and guestLastName' }, { status: 400 });
      }
      customerEmail = guestEmail;
      customerName = [guestFirstName, guestLastName].filter(Boolean).join(' ').trim() || 'Guest';
    }

    const service = createServiceRoleClient();
    const business = await loadBusinessBookingWindow(service, businessId);
    if (!business) {
      return NextResponse.json({ error: 'Business not found' }, { status: 404 });
    }
    if (!business.bookingEnabled) {
      return NextResponse.json({ error: 'This pro is not accepting appointments' }, { status: 403 });
    }
    const ownerEmail = business.email?.trim().toLowerCase() || '';
    if (customerUserId === business.ownerId || (ownerEmail && customerEmail === ownerEmail)) {
      return NextResponse.json(
        { error: "You can't book an appointment with your own business." },
        { status: 403 }
      );
    }

    const proEmail = business.email?.trim() || null;
    if (!proEmail) {
      return NextResponse.json({ error: 'Business has no contact email for notifications' }, { status: 400 });
    }

    let serviceId: string | null = null;
    /** Each picked service's visit length (null: one slot), from the database, never from the request. */
    const serviceMinutes: Array<number | null> = [];
    let serviceName: string | null = null;
    if (requestedServiceIds.length > 0) {
      const { data: catalogServices, error: serviceError } = await service
        .from('pro_booking_services')
        .select('id, name, is_active, business_id')
        .in('id', requestedServiceIds);
      if (serviceError && !isMissingServicesTable(serviceError)) {
        return NextResponse.json({ error: 'That service is not available' }, { status: 400 });
      }
      const bookingById = new Map(
        (catalogServices ?? [])
          .filter((row) => row.business_id === businessId && row.is_active)
          .map((row) => [row.id, row.name] as const)
      );
      const missing = requestedServiceIds.filter((id) => !bookingById.has(id));
      const crmById = new Map<string, string>();
      if (missing.length > 0) {
        const { data: crmServices, error: crmError } = await service
          .from('pro_crm_services')
          .select('id, name')
          .eq('owner_id', business.ownerId)
          .in('id', missing);
        if (crmError && !isMissingCatalogTable(crmError)) {
          return NextResponse.json({ error: 'That service is not available' }, { status: 400 });
        }
        for (const row of crmServices ?? []) crmById.set(row.id, row.name);
      }
      // Read on its own: a database without migration 207 books every service as one slot.
      const minutesById = new Map<string, number | null>();
      if (crmById.size > 0) {
        const lengths = await service
          .from('pro_crm_services')
          .select('id, booking_minutes' as never)
          .eq('owner_id', business.ownerId)
          .in('id', [...crmById.keys()]);
        if (!lengths.error) {
          for (const row of (lengths.data ?? []) as unknown as Array<{ id: string; booking_minutes?: unknown }>) {
            minutesById.set(row.id, readServiceBookingMinutes(row.booking_minutes));
          }
        }
      }
      for (const id of requestedServiceIds) serviceMinutes.push(minutesById.get(id) ?? null);
      if (requestedServiceIds.some((id) => !bookingById.has(id) && !crmById.has(id))) {
        return NextResponse.json({ error: 'That service is not available' }, { status: 400 });
      }
      const names = requestedServiceIds
        .map((id) => bookingById.get(id) ?? crmById.get(id))
        .filter((name): name is string => Boolean(name));
      serviceId =
        names.length === 1 && !includeGeneralEstimate && !includeFollowUpEstimate && bookingById.has(requestedServiceIds[0])
          ? requestedServiceIds[0]
          : null;
      serviceName = names.join(', ');
    }
    if (includeGeneralEstimate) {
      serviceName = serviceName ? `General estimate, ${serviceName}` : 'General estimate';
    }
    if (includeFollowUpEstimate) {
      serviceName = serviceName ? `Estimate follow-up, ${serviceName}` : 'Estimate follow-up';
    }

    // The visit takes its services' lengths: the time picked must be that long.
    const visitMinutes = visitMinutesFor(business.slotMinutes, serviceMinutes);
    if (end.getTime() - start.getTime() !== visitMinutes * 60_000) {
      return NextResponse.json({ error: 'The visit length changed. Please pick a time again.' }, { status: 409 });
    }

    const open = await slotIsOpen(service, businessId, start, end);
    if (open === 'invalid') {
      return NextResponse.json({ error: 'That time is outside this pro’s hours' }, { status: 400 });
    }
    if (open === 'too_soon') {
      return NextResponse.json({ error: 'That time is too soon to book. Please choose a later time.' }, { status: 400 });
    }
    if (open === 'too_far') {
      return NextResponse.json({ error: 'That date is too far ahead to book. Please choose an earlier day.' }, { status: 400 });
    }
    if (open !== 'ok') {
      return NextResponse.json({ error: 'This time was just booked. Please choose another.' }, { status: 409 });
    }

    // Upcoming appointments this customer already holds with the business (signed in or by email).
    const nowIso = new Date().toISOString();
    const upcoming = (column: 'customer_user_id' | 'guest_email', value: string) => {
      const query = service
        .from('pro_estimate_bookings')
        .select('id', { count: 'exact', head: true })
        .eq('business_id', businessId)
        .eq('status', 'confirmed')
        .gt('slot_start_at', nowIso);
      // Emails match without case; % and _ are matched as themselves.
      return column === 'guest_email' ? query.ilike(column, escapeLike(value)) : query.eq(column, value);
    };
    const [byUser, byEmail] = await Promise.all([
      customerUserId ? upcoming('customer_user_id', customerUserId) : Promise.resolve({ count: 0 }),
      customerEmail ? upcoming('guest_email', customerEmail) : Promise.resolve({ count: 0 }),
    ]);
    if ((byUser.count ?? 0) + (byEmail.count ?? 0) >= business.rules.maxOpenPerCustomer) {
      return NextResponse.json(
        {
          error:
            business.rules.maxOpenPerCustomer === 1
              ? 'You already have an upcoming appointment with this pro. Change or cancel it from your confirmation email.'
              : `You already have ${business.rules.maxOpenPerCustomer} upcoming appointments with this pro. Change or cancel one from your confirmation email.`,
        },
        { status: 409 }
      );
    }

    const visit = readVisitAddress(body);
    if (!visit.ok) return NextResponse.json({ error: visit.error }, { status: 400 });
    const locationAddress = formatVisitAddress(visit.visit);

    const { data: booking, error: insertError } = await service
      .from('pro_estimate_bookings')
      .insert({
        business_id: businessId,
        customer_user_id: customerUserId,
        guest_email: user ? null : guestEmail,
        guest_first_name: user ? null : guestFirstName,
        guest_last_name: user ? null : guestLastName,
        guest_phone: guestPhone || null,
        service_id: serviceId,
        service_name: serviceName,
        slot_start_at: start.toISOString(),
        slot_end_at: end.toISOString(),
        status: 'confirmed',
        customer_locale: customerLocale,
        visit_street: visit.visit.street,
        visit_city: visit.visit.city,
        visit_state: visit.visit.state,
        visit_zip: visit.visit.zip,
        visit_note: visit.visit.note || null,
      })
      .select('id, slot_start_at, slot_end_at, status, created_at, manage_token')
      .single();

    if (insertError) {
      // Another customer saved an overlapping time a moment earlier (migration 206).
      if (insertError.code === '23P01') {
        return NextResponse.json({ error: 'This time was just booked. Please choose another.' }, { status: 409 });
      }
      return NextResponse.json({ error: insertError.message || 'Failed to create booking' }, { status: 500 });
    }

    const slotDisplay = start.toLocaleString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: business.timezone,
    });

    const manageUrl = appointmentManageUrl(originFromRequest(request), customerLocale, booking.manage_token);
    const emailData: ProEstimateBookingEmailData = {
      businessName: business.businessName || 'Pro',
      customerName,
      customerEmail,
      customerPhone: guestPhone || null,
      slotDisplay,
      slotStartAt: start.toISOString(),
      slotEndAt: end.toISOString(),
      serviceName,
      manageUrl,
      locationAddress,
      visitNote: visit.visit.note || null,
      bookingId: booking.id,
      calendarMethod: 'PUBLISH',
      calendarSequence: 0,
    };

    const translations = confirmationEmailCopy(customerLocale, emailData.businessName, customerName);

    const emailResult = await sendProEstimateBookingEmails(emailData, proEmail, translations);
    if (emailResult.errors.length > 0) {
      console.warn('ProEstimate booking emails had errors:', emailResult.errors);
    }

    // A push to the pro's phone too, so a new booking is not missed in the inbox.
    await sendBusinessPushNotification(
      business.id,
      'New appointment booked',
      [customerName, serviceName, slotDisplay].filter(Boolean).join(' · '),
      '/en/crm/calendar'
    ).catch((pushError) => console.warn('Booking push failed:', pushError));

    await recordAdminBellEvent({
      eventType: 'booking',
      entityType: 'booking',
      entityId: booking.id,
      displayName: customerName,
      detail: [business.businessName, serviceName, slotDisplay].filter(Boolean).join(' · '),
    });

    await recordBookingPlaceEvent({
      bookingId: booking.id,
      kind: 'appointment_booked',
      title: 'Appointment booked',
      detail: [serviceName, slotDisplay].filter(Boolean).join(' · ') || null,
      occurredAt: booking.created_at,
      proName: business.businessName || 'Your pro',
      ownerId: business.ownerId,
      customerUserId,
      guestEmail: guestEmail || null,
      street: visit.visit.street,
      zip: visit.visit.zip,
    });

    const managePath = manageUrl ? new URL(manageUrl).pathname : null;
    return NextResponse.json({ booking, managePath }, { status: 201 });
  } catch (err) {
    console.error('POST /api/booking', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
