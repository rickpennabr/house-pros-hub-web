import { NextRequest, NextResponse } from 'next/server';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { requireContractor } from '@/lib/crm/require-contractor';
import { catalogErrorResponse } from '@/lib/crm/catalog-http';
import { deleteService, releaseStoragePaths, setServiceShowOnProfile, updateService } from '@/lib/crm/catalog-db';
import { serviceProfileVisibilitySchema, serviceWriteSchema } from '@/lib/schemas/crm-catalog';
import { syncOwnerListedServices } from '@/lib/booking/catalogAccess';

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * PATCH /api/crm/services/[id]
 * Update a service, including photo order and which photo is the thumbnail,
 * or only { show_on_profile } to show or hide it on the public page and booking.
 */
export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { error: authError, user, supabase } = await requireContractor();
    if (authError || !user) return authError;
    const { id } = await context.params;
    const body = await request.json().catch(() => null);

    const visibilityOnly = serviceProfileVisibilitySchema.safeParse(body);
    if (visibilityOnly.success && Object.keys(body as object).length === 1) {
      const service = await setServiceShowOnProfile(supabase, user.id, id, visibilityOnly.data.show_on_profile);
      if (!service) return NextResponse.json({ error: 'Service not found' }, { status: 404 });
      await syncOwnerListedServices(user.id);
      return NextResponse.json({ service });
    }

    const parsed = serviceWriteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid service' }, { status: 400 });
    }
    const { service, removedPaths } = await updateService(supabase, user.id, id, parsed.data, { replaceImages: true });
    if (!service) return NextResponse.json({ error: 'Service not found' }, { status: 404 });
    await releaseStoragePaths(createServiceRoleClient(), removedPaths);
    await syncOwnerListedServices(user.id);
    return NextResponse.json({ service });
  } catch (error) {
    return catalogErrorResponse(error, 'PATCH /api/crm/services/[id]');
  }
}

/**
 * DELETE /api/crm/services/[id]
 * Delete a service and its photos.
 */
export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const { error: authError, user, supabase } = await requireContractor();
    if (authError || !user) return authError;
    const { id } = await context.params;
    const removedPaths = await deleteService(supabase, user.id, id);
    await releaseStoragePaths(createServiceRoleClient(), removedPaths);
    await syncOwnerListedServices(user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return catalogErrorResponse(error, 'DELETE /api/crm/services/[id]');
  }
}
