import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireContractor } from '@/lib/crm/require-contractor';
import { createServiceRoleClient } from '@/lib/supabase/server';

type Params = { params: Promise<{ id: string }> };

const SETUP = 'Project costs are not ready. Apply supabase/migrations/200_estimate_costs.sql.';
const missing = (error: { code?: string; message?: string } | null) =>
  !!error && (error.code === '42P01' || error.code === 'PGRST205' || /estimate_costs/.test(error.message ?? ''));

const costSchema = z.object({
  kind: z.enum(['material', 'delivery', 'equipment']),
  name: z.string().trim().min(1).max(200),
  detail: z.string().trim().max(300).nullish(),
  area: z.string().trim().max(120).nullish(),
  unit: z.string().trim().min(1).max(40),
  qty: z.number().min(0).max(9_999_999),
  unitCostCents: z.number().int().min(0).max(1_000_000_000),
  amountCents: z.number().int().min(0).max(1_000_000_000),
});
const bodySchema = z.object({ costs: z.array(costSchema).max(300) });

async function ownEstimate(id: string) {
  const { error, user } = await requireContractor();
  if (error || !user) return { error: error ?? NextResponse.json({ error: 'Not authenticated' }, { status: 401 }) };
  const db = createServiceRoleClient();
  const { data } = await db.from('pro_crm_estimates').select('id').eq('id', id).eq('owner_id', user.id).maybeSingle();
  if (!data) return { error: NextResponse.json({ error: 'Estimate not found' }, { status: 404 }) };
  return { userId: user.id, db };
}

/** GET /api/crm/estimates/[id]/costs — the pro's project costs for the estimate (never shown to the customer). */
export async function GET(_request: NextRequest, { params }: Params) {
  const { id } = await params;
  const scope = await ownEstimate(id);
  if ('error' in scope) return scope.error;
  const { data, error } = await scope.db
    .from('pro_crm_estimate_costs' as never)
    .select('*')
    .eq('estimate_id', id)
    .order('sort_order', { ascending: true });
  // Before migration 200 there are no costs: an empty list, with the setup note.
  if (error) return missing(error) ? NextResponse.json({ costs: [], setupError: SETUP }) : NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ costs: data ?? [] });
}

/** PUT /api/crm/estimates/[id]/costs { costs } — replace the list. */
export async function PUT(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const scope = await ownEstimate(id);
  if ('error' in scope) return scope.error;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid costs' }, { status: 400 });

  const removed = await scope.db.from('pro_crm_estimate_costs' as never).delete().eq('estimate_id', id);
  if (removed.error) {
    return NextResponse.json({ error: missing(removed.error) ? SETUP : removed.error.message }, { status: missing(removed.error) ? 503 : 500 });
  }
  if (parsed.data.costs.length) {
    const rows = parsed.data.costs.map((c, index) => ({
      owner_id: scope.userId,
      estimate_id: id,
      kind: c.kind,
      name: c.name,
      detail: c.detail || null,
      area: c.area || null,
      unit: c.unit,
      qty: c.qty,
      unit_cost_cents: c.unitCostCents,
      amount_cents: c.amountCents,
      sort_order: index,
    }));
    const { error } = await scope.db.from('pro_crm_estimate_costs' as never).insert(rows as never);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, count: parsed.data.costs.length });
}
