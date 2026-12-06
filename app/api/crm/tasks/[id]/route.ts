import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { requirePro } from '@/lib/crm/require-pro';
import { recordCustomerPlaceEvent } from '@/lib/places/timeline';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLUMNS = 'id, task_type, other_label, customer_id, start_at';

type TaskRow = { id: string; task_type: string; other_label: string | null; customer_id: string | null; start_at: string };

function label(row: TaskRow): string {
  if (row.task_type === 'estimate_appointment') return 'Estimate appointment';
  if (row.task_type === 'follow_up') return 'Follow-up';
  if (row.task_type === 'business_meeting') return 'Meeting';
  return row.other_label?.trim() || 'Appointment';
}

/** The customer's place timeline; a failed timeline row never undoes the calendar change. */
async function timeline(row: TaskRow, ownerId: string, kind: 'appointment_rescheduled' | 'appointment_cancelled', taskId: string | null) {
  if (!row.customer_id) return;
  await recordCustomerPlaceEvent(row.customer_id, {
    kind,
    title: kind === 'appointment_cancelled' ? 'Appointment cancelled' : 'Appointment rescheduled',
    detail: `${label(row)} · ${row.start_at}`,
    occurredAt: new Date().toISOString(),
    ownerId,
    ...(taskId ? { taskId } : {}),
  }).catch((error) => console.error('[tasks/[id]] timeline', error));
}

/**
 * PATCH /api/crm/tasks/[id]
 * Move an event on the pro's own calendar (estimate visit, meeting, follow-up). Body: startAt, endAt.
 * No one is emailed: these are the pro's own entries, not visits customers booked online.
 */
export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { error: authError, user } = await requirePro();
    if (authError || !user) return authError!;
    const { id } = await context.params;
    if (!UUID.test(id)) return NextResponse.json({ error: 'Event not found' }, { status: 404 });

    const body = await request.json().catch(() => ({}));
    const start = new Date(body.startAt ?? body.start_at ?? '');
    const end = new Date(body.endAt ?? body.end_at ?? '');
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
      return NextResponse.json({ error: 'Valid start and end times required' }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: row, error } = await supabase
      .from('pro_crm_tasks')
      .update({ start_at: start.toISOString(), end_at: end.toISOString() })
      .eq('id', id)
      .eq('owner_id', user.id)
      .select(COLUMNS)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message || 'Failed to move the event' }, { status: 500 });
    if (!row) return NextResponse.json({ error: 'Event not found' }, { status: 404 });

    await timeline(row as TaskRow, user.id, 'appointment_rescheduled', row.id);
    return NextResponse.json({ ok: true, id: row.id });
  } catch (err) {
    console.error('PATCH /api/crm/tasks/[id]', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * DELETE /api/crm/tasks/[id]
 * Take an event off the pro's own calendar.
 */
export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { error: authError, user } = await requirePro();
    if (authError || !user) return authError!;
    const { id } = await context.params;
    if (!UUID.test(id)) return NextResponse.json({ error: 'Event not found' }, { status: 404 });

    const supabase = await createClient();
    const { data: row, error } = await supabase
      .from('pro_crm_tasks')
      .delete()
      .eq('id', id)
      .eq('owner_id', user.id)
      .select(COLUMNS)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message || 'Failed to remove the event' }, { status: 500 });
    if (!row) return NextResponse.json({ error: 'Event not found' }, { status: 404 });

    // The event is gone, so the timeline row cannot point at it.
    await timeline(row as TaskRow, user.id, 'appointment_cancelled', null);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/crm/tasks/[id]', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
