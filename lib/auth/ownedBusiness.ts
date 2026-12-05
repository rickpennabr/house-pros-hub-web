import { createClient, createServiceRoleClient } from '@/lib/supabase/server';

/**
 * Business id for the signed-in pro.
 * Prefers profile.business_id when they own that business; otherwise any business they own.
 * The profile and the owned businesses load together (one round trip instead of up to three).
 */
export async function getOwnedBusinessId(userId: string): Promise<string | null> {
  const supabase = await createClient();
  const [{ data: profile }, { data: owned }] = await Promise.all([
    supabase.from('profiles').select('business_id').eq('id', userId).maybeSingle(),
    // A pro owns one business, rarely a few; the cap only guards against bad data.
    createServiceRoleClient().from('businesses').select('id').eq('owner_id', userId).limit(50),
  ]);

  const preferredId = (profile as { business_id?: string | null } | null)?.business_id ?? null;
  const ownedIds = (owned ?? []).map((row) => row.id);
  if (preferredId && ownedIds.includes(preferredId)) return preferredId;
  return ownedIds[0] ?? null;
}
