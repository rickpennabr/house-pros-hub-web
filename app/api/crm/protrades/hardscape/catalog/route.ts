import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireContractor } from '@/lib/crm/require-contractor';
import type { CrmDb } from '@/lib/crm/crm-scope';
import {
  HARDSCAPE_EQUIPMENT_STARTER,
  HARDSCAPE_KINDS,
  HARDSCAPE_STARTER,
  type HardscapeCatalogItem,
  type HardscapeKind,
  type HardscapeServiceGroup,
} from '@/lib/protrades/hardscape-quote';

const SETUP_ERROR = 'Run migration 170_hardscape_quote_catalog.sql in Supabase to save your prices.';
const EQUIPMENT_SETUP_ERROR = 'Your prices were saved without equipment. Run migration 197_hardscape_catalog_equipment.sql in Supabase to save equipment.';

/** Lists saved before equipment existed get the common equipment, until the pro saves some. */
function withEquipment(items: HardscapeCatalogItem[]): HardscapeCatalogItem[] {
  return items.some((item) => item.kind === 'equipment') ? items : [...items, ...HARDSCAPE_EQUIPMENT_STARTER];
}

function tableMissing(message: string | undefined) {
  return Boolean(message && /pro_crm_hardscape_catalog|schema cache|does not exist/i.test(message));
}

interface Row {
  id: string;
  kind: HardscapeKind;
  name: string;
  unit: string;
  rate_cents: number;
  service_group?: HardscapeServiceGroup | null;
}

/** Database without migration 198 has no service_group column. */
function groupColumnMissing(message: string | undefined) {
  return Boolean(message && /service_group/i.test(message));
}

/** GET — the pro's hardscape services, materials and equipment, or the starter list when none are saved. */
export async function GET() {
  const { error: authError, user } = await requireContractor();
  if (authError || !user) return authError!;
  return respond(user.id, null);
}

async function loadCatalog(ownerId: string): Promise<{ items: HardscapeCatalogItem[]; starter: boolean; setupError?: string }> {
  const supabase = (await createClient()) as unknown as CrmDb;
  const select = (columns: string) =>
    supabase.from('pro_crm_hardscape_catalog').select(columns).eq('owner_id', ownerId).order('kind').order('sort_order');
  let { data, error } = await select('id, kind, name, unit, rate_cents, service_group');
  if (error && groupColumnMissing(error.message)) ({ data, error } = await select('id, kind, name, unit, rate_cents'));
  if (error) {
    if (tableMissing(error.message)) return { items: withEquipment(HARDSCAPE_STARTER), starter: true, setupError: SETUP_ERROR };
    throw new Error(error.message);
  }
  const rows = (data ?? []) as unknown as Row[];
  if (rows.length === 0) return { items: withEquipment(HARDSCAPE_STARTER), starter: true };
  const items: HardscapeCatalogItem[] = rows.map((row) => ({
    id: row.id, kind: row.kind, name: row.name, unit: row.unit, rateCents: row.rate_cents,
    ...(row.kind === 'service' && row.service_group ? { group: row.service_group } : {}),
  }));
  return { items: withEquipment(items), starter: false };
}

const putSchema = z.object({
  items: z.array(z.object({
    kind: z.enum(HARDSCAPE_KINDS as unknown as [HardscapeKind, ...HardscapeKind[]]),
    name: z.string().trim().min(1).max(120),
    unit: z.string().trim().min(1).max(40),
    rateCents: z.coerce.number().int().min(0).max(100_000_000),
    group: z.enum(['prep', 'install']).nullish(),
  })).max(200),
});

/** PUT { items } — replace the whole list (order kept). */
export async function PUT(request: NextRequest) {
  const { error: authError, user } = await requireContractor();
  if (authError || !user) return authError!;
  const parsed = putSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid list' }, { status: 400 });

  const supabase = (await createClient()) as unknown as CrmDb;
  const removed = await supabase.from('pro_crm_hardscape_catalog').delete().eq('owner_id', user.id);
  if (removed.error) {
    const message = tableMissing(removed.error.message) ? SETUP_ERROR : removed.error.message;
    return NextResponse.json({ error: message }, { status: 500 });
  }
  let withGroups = true;
  const insert = (items: typeof parsed.data.items) =>
    supabase.from('pro_crm_hardscape_catalog').insert(
      items.map((item, index) => ({
        owner_id: user.id,
        kind: item.kind,
        name: item.name,
        unit: item.unit,
        rate_cents: item.rateCents,
        sort_order: index,
        ...(withGroups ? { service_group: item.kind === 'service' ? item.group ?? null : null } : {}),
      }))
    );
  let warning: string | null = null;
  if (parsed.data.items.length > 0) {
    let { error } = await insert(parsed.data.items);
    // Database without migration 198: save without the groups (services then group by name).
    if (error && groupColumnMissing(error.message)) {
      withGroups = false;
      ({ error } = await insert(parsed.data.items));
    }
    // Database without migration 197 rejects equipment: keep the services and materials, then say why.
    if (error && error.code === '23514' && parsed.data.items.some((item) => item.kind === 'equipment')) {
      ({ error } = await insert(parsed.data.items.filter((item) => item.kind !== 'equipment')));
      warning = EQUIPMENT_SETUP_ERROR;
    }
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return respond(user.id, warning);
}

/** The saved list as JSON, with a setup note when something could not be saved. */
async function respond(ownerId: string, warning: string | null) {
  try {
    const catalog = await loadCatalog(ownerId);
    return NextResponse.json(warning ? { ...catalog, setupError: warning } : catalog);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Could not load prices' }, { status: 500 });
  }
}
