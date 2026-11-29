import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireCrmScope } from '@/lib/crm/crm-scope';
import { mapVisit, type MaintenanceVisitRow } from '@/lib/crm/maintenance-visits-db';
import { computeActiveSeconds } from '@/lib/crm/maintenance-time';
import { sanitizeText } from '@/lib/utils/sanitize';

const timerSchema = z.object({
  action: z.enum(['break', 'pause', 'resume']),
  /** Work pause only: why the clock stops (waiting on the customer, supply run…). */
  reason: z.string().trim().max(200).optional(),
});

function activeOf(row: MaintenanceVisitRow) {
  return computeActiveSeconds({
    startedAt: row.started_at,
    breakSeconds: row.break_seconds,
    workPauseSeconds: row.work_pause_seconds,
    pauseStartedAt: row.pause_started_at,
  });
}

/**
 * POST /api/crm/maintenance/visits/[id]/timer
 * Stop the visit clock for a break or a work pause (with a reason), or resume it.
 * Breaks and work pauses are counted apart: break_seconds and work_pause_seconds.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { error, scope } = await requireCrmScope();
    if (error || !scope) return error!;
    const { id } = await context.params;

    const parsed = timerSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid timer action' }, { status: 400 });
    }

    const { data: visit } = await scope.supabase
      .from('pro_crm_maintenance_visits')
      .select('*')
      .eq('id', id)
      .eq('owner_id', scope.ownerId)
      .maybeSingle();

    if (!visit) return NextResponse.json({ error: 'Visit not found' }, { status: 404 });
    const row = visit as MaintenanceVisitRow;

    if (parsed.data.action === 'break' || parsed.data.action === 'pause') {
      if (row.status !== 'in_progress') {
        return NextResponse.json({ error: 'Visit is not running' }, { status: 400 });
      }
      const isPause = parsed.data.action === 'pause';
      const reason = isPause ? sanitizeText(parsed.data.reason ?? '').trim().slice(0, 200) || null : null;

      const pauseStartedAt = new Date().toISOString();
      const { data: updated, error: updateError } = await scope.supabase
        .from('pro_crm_maintenance_visits')
        .update({
          status: isPause ? 'paused' : 'on_break',
          pause_started_at: pauseStartedAt,
          ...(isPause ? { pause_reason: reason } : {}),
        })
        .eq('id', id)
        .select('*')
        .single();

      if (updateError || !updated) {
        const missing = isPause && /paused|pause_reason|status_check/.test(updateError?.message ?? '');
        return NextResponse.json(
          { error: missing ? 'Work pause needs migration 193_maintenance_work_pause.sql.' : (updateError?.message ?? 'Could not stop the clock') },
          { status: missing ? 503 : 500 }
        );
      }

      await scope.supabase.from('pro_crm_maintenance_visit_breaks').insert({
        visit_id: id,
        started_at: pauseStartedAt,
        ...(isPause ? { kind: 'pause', reason } : {}),
      });

      const mapped = updated as MaintenanceVisitRow;
      return NextResponse.json({ visit: mapVisit(mapped), activeSeconds: activeOf(mapped) });
    }

    // resume, from a break or a work pause
    if ((row.status !== 'on_break' && row.status !== 'paused') || !row.pause_started_at) {
      return NextResponse.json({ error: 'Visit is not stopped' }, { status: 400 });
    }

    const resumedAt = new Date();
    const stoppedSeconds = Math.max(
      0,
      Math.floor((resumedAt.getTime() - new Date(row.pause_started_at).getTime()) / 1000)
    );
    const wasPause = row.status === 'paused';

    const { data: openBreak } = await scope.supabase
      .from('pro_crm_maintenance_visit_breaks')
      .select('id')
      .eq('visit_id', id)
      .is('ended_at', null)
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (openBreak) {
      await scope.supabase
        .from('pro_crm_maintenance_visit_breaks')
        .update({
          ended_at: resumedAt.toISOString(),
          duration_seconds: stoppedSeconds,
        })
        .eq('id', openBreak.id);
    }

    const { data: updated, error: updateError } = await scope.supabase
      .from('pro_crm_maintenance_visits')
      .update({
        status: 'in_progress',
        pause_started_at: null,
        ...(wasPause
          ? { work_pause_seconds: (row.work_pause_seconds ?? 0) + stoppedSeconds, pause_reason: null }
          : { break_seconds: (row.break_seconds ?? 0) + stoppedSeconds }),
      })
      .eq('id', id)
      .select('*')
      .single();

    if (updateError || !updated) {
      return NextResponse.json({ error: updateError?.message ?? 'Could not resume' }, { status: 500 });
    }

    const mapped = updated as MaintenanceVisitRow;
    return NextResponse.json({ visit: mapVisit(mapped), activeSeconds: activeOf(mapped) });
  } catch (error) {
    console.error('POST /api/crm/maintenance/visits/[id]/timer', error);
    return NextResponse.json({ error: 'Failed to update timer' }, { status: 500 });
  }
}
