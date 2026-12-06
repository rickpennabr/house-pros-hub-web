import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { requirePro } from '@/lib/crm/require-pro';

/** Most rows one request may remove (a month of days, plus repeating ones). */
const MAX_IDS = 40;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function idList(value: unknown): string[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_IDS) return null;
  const ids = [...new Set(value.filter((id): id is string => typeof id === 'string' && UUID.test(id)))];
  return ids.length === value.length ? ids : null;
}

/**
 * POST /api/crm/availability/remove: { ids?: string[], recurringIds?: string[] }
 * Removes several of the pro's own blocks at once: time off (pro_crm_availability) and repeating busy
 * times (pro_recurring_blocks). Used by ProBot's unblock_time card and the Undo on its block_time card.
 */
export async function POST(request: NextRequest) {
  try {
    const { error: authError, user } = await requirePro();
    if (authError || !user) return authError!;
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const ids = idList(body.ids);
    const recurringIds = idList(body.recurringIds);
    if (!ids || !recurringIds) return NextResponse.json({ error: `Send up to ${MAX_IDS} block ids` }, { status: 400 });
    if (ids.length + recurringIds.length === 0) return NextResponse.json({ error: 'Nothing to remove' }, { status: 400 });

    const supabase = await createClient();
    let removed = 0;
    if (ids.length) {
      const { data, error } = await supabase
        .from('pro_crm_availability')
        .delete()
        .eq('owner_id', user.id)
        .in('id', ids)
        .select('id');
      if (error) return NextResponse.json({ error: error.message || 'Failed to remove' }, { status: 500 });
      removed += data?.length ?? 0;
    }
    if (recurringIds.length) {
      // The table is newer than the generated Supabase types.
      const { data, error } = await (supabase as unknown as SupabaseClient)
        .from('pro_recurring_blocks')
        .delete()
        .eq('owner_id', user.id)
        .in('id', recurringIds)
        .select('id');
      if (error) return NextResponse.json({ error: error.message || 'Failed to remove' }, { status: 500 });
      removed += data?.length ?? 0;
    }
    return NextResponse.json({ ok: true, removed });
  } catch (err) {
    console.error('POST /api/crm/availability/remove', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
