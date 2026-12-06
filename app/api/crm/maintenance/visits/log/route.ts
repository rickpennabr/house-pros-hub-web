import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireCrmScope } from '@/lib/crm/crm-scope';
import { buildVisitDescription } from '@/lib/crm/maintenance-defaults';
import { computeLaborSeconds } from '@/lib/crm/maintenance-time';
import { mapVisit, type MaintenanceVisitRow } from '@/lib/crm/maintenance-visits-db';
import { contactDisplayName } from '@/lib/crm/contact-name';
import { recordCustomerPlaceEvent } from '@/lib/places/timeline';

const logSchema = z.object({
  customerId: z.string().uuid(),
  maintenancePlanId: z.string().uuid().nullable().optional(),
  startedAt: z.string().datetime(),
  endedAt: z.string().datetime(),
  /** The visit's day where the pro works, for the house's last visit date. */
  visitDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  workerCount: z.number().int().min(1).max(50),
  notes: z.string().trim().max(4000).nullable().optional(),
});

/**
 * POST /api/crm/maintenance/visits/log
 * Record a maintenance visit already done (no clock ran): its times, how many worked, a note.
 * Saved as completed with its labor, outside the work day's drive tracking. Owner only.
 */
export async function POST(request: NextRequest) {
  try {
    const { error, scope } = await requireCrmScope();
    if (error || !scope) return error!;
    if (scope.isCrew) return NextResponse.json({ error: 'Only the business owner can record a past visit.' }, { status: 403 });

    const parsed = logSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid visit' }, { status: 400 });
    }
    const input = parsed.data;
    const startedAt = new Date(input.startedAt);
    const endedAt = new Date(input.endedAt);
    const durationSeconds = Math.round((endedAt.getTime() - startedAt.getTime()) / 1000);
    if (durationSeconds <= 0 || durationSeconds > 16 * 3600) {
      return NextResponse.json({ error: 'A visit lasts more than 0 and at most 16 hours' }, { status: 400 });
    }
    if (endedAt.getTime() > Date.now() + 5 * 60_000) {
      return NextResponse.json({ error: 'A visit cannot end in the future' }, { status: 400 });
    }

    const { data: customer } = await scope.supabase
      .from('pro_crm_customers')
      .select('id, first_name, last_name, display_name, company_name')
      .eq('id', input.customerId)
      .eq('owner_id', scope.ownerId)
      .maybeSingle();
    if (!customer) return NextResponse.json({ error: 'Customer not found' }, { status: 404 });

    let lastVisitDate: string | null = null;
    if (input.maintenancePlanId) {
      const { data: plan } = await scope.supabase
        .from('pro_crm_maintenance_plans')
        .select('id, last_visit_date')
        .eq('id', input.maintenancePlanId)
        .eq('owner_id', scope.ownerId)
        .eq('customer_id', input.customerId)
        .maybeSingle();
      if (!plan) return NextResponse.json({ error: 'Maintenance plan not found' }, { status: 404 });
      lastVisitDate = (plan as { last_visit_date: string | null }).last_visit_date;
    }

    const notes = input.notes || null;
    const laborSeconds = computeLaborSeconds(durationSeconds, input.workerCount);
    const customerName = contactDisplayName(customer);
    const { data: visit, error: insertError } = await scope.supabase
      .from('pro_crm_maintenance_visits')
      .insert({
        owner_id: scope.ownerId,
        business_id: scope.businessId,
        customer_id: input.customerId,
        maintenance_plan_id: input.maintenancePlanId ?? null,
        day_id: null,
        status: 'completed',
        started_at: startedAt.toISOString(),
        ended_at: endedAt.toISOString(),
        duration_seconds: durationSeconds,
        break_seconds: 0,
        worker_count: input.workerCount,
        labor_seconds: laborSeconds,
        notes,
        generated_description: buildVisitDescription({
          serviceNames: [],
          serviceDescriptions: [],
          notes,
          durationSeconds,
          breakSeconds: 0,
          workerCount: input.workerCount,
          laborSeconds,
          customerName,
        }),
        created_by: scope.actorId,
      })
      .select('*')
      .single();
    if (insertError || !visit) {
      return NextResponse.json({ error: insertError?.message ?? 'Could not save the visit' }, { status: 500 });
    }

    if (input.maintenancePlanId && (!lastVisitDate || lastVisitDate < input.visitDate)) {
      await scope.supabase
        .from('pro_crm_maintenance_plans')
        .update({ last_visit_date: input.visitDate })
        .eq('id', input.maintenancePlanId)
        .eq('owner_id', scope.ownerId);
    }

    await recordCustomerPlaceEvent(input.customerId, {
      kind: 'visit_completed',
      title: 'Maintenance visit done',
      detail: `${(laborSeconds / 3600).toFixed(1)}h of work`,
      ownerId: scope.ownerId,
    }).catch(() => null);

    const row = visit as MaintenanceVisitRow;
    return NextResponse.json({ id: row.id, visit: { ...mapVisit(row), customerName } }, { status: 201 });
  } catch (error) {
    console.error('POST /api/crm/maintenance/visits/log', error);
    return NextResponse.json({ error: 'Failed to save the visit' }, { status: 500 });
  }
}
