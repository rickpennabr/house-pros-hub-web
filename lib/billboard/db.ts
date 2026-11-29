import { createServiceRoleClient } from '@/lib/supabase/server';
import type { Database } from '@/lib/types/supabase';
import { isSlideLive, utcToday } from '@/lib/billboard/live';
import { billboardStoragePath } from '@/lib/billboard/media';
import { BILLBOARD_MAX_PROMO_PHOTOS } from '@/lib/billboard/promo-media';
import {
  BILLBOARD_BUCKET,
  BILLBOARD_MAX_PRICE_TIERS,
  BILLBOARD_MAX_SLIDES,
  type BillboardPriceTier,
  type BillboardSlide,
  type BillboardSlideInput,
} from '@/lib/billboard/types';

type SlideInsert = Database['public']['Tables']['pro_billboard_slides']['Insert'];

export class BillboardError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

interface SlideRow {
  id: string;
  business_id: string;
  kind: BillboardSlide['kind'];
  media_url: string | null;
  headline: string | null;
  body: string | null;
  badge: string | null;
  cta_label: string | null;
  cta_url: string | null;
  /** Missing until migration 190 runs. */
  price_tiers?: unknown;
  /** Missing until migration 191 runs. */
  extra_media_urls?: string[] | null;
  sort_order: number;
  is_active: boolean;
  duration_seconds: number;
  starts_on: string | null;
  ends_on: string | null;
  created_at: string;
  updated_at: string;
}

function tiersFromRow(value: unknown): BillboardPriceTier[] | null {
  if (!Array.isArray(value)) return null;
  const tiers = value
    .filter((tier): tier is Record<string, unknown> => Boolean(tier) && typeof tier === 'object')
    .map((tier) => ({
      label: typeof tier.label === 'string' ? tier.label : '',
      note: typeof tier.note === 'string' ? tier.note : '',
      price: typeof tier.price === 'string' ? tier.price : '',
    }))
    .filter((tier) => tier.label || tier.price);
  return tiers.length > 0 ? tiers : null;
}

/** The table has no price_tiers column yet (migration 190 not applied). */
function isMissingTiersColumn(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (error.code === '42703' || error.code === 'PGRST204') && (error.message ?? '').includes('price_tiers');
}

/** Before migration 190: a classic slide saves without the column; a price board cannot. */
function withoutTiers(row: Record<string, unknown>): Record<string, unknown> {
  if (row.price_tiers) throw new BillboardError('tiers_unavailable', 503);
  const rest: Record<string, unknown> = { ...row };
  delete rest.price_tiers;
  return rest;
}

/** The table has no extra_media_urls column yet (migration 191 not applied). */
function isMissingExtraMediaColumn(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (error.code === '42703' || error.code === 'PGRST204') && (error.message ?? '').includes('extra_media_urls');
}

/** Before migration 191: one background saves without the column; several photos cannot. */
function withoutExtraMedia(row: Record<string, unknown>): Record<string, unknown> {
  if (row.extra_media_urls) throw new BillboardError('media_list_unavailable', 503);
  const rest: Record<string, unknown> = { ...row };
  delete rest.extra_media_urls;
  return rest;
}

/** Write a row, dropping columns whose migration has not run yet (only when they are empty). */
async function writeWithFallback<T extends { error: { code?: string; message?: string } | null }>(
  write: (row: Record<string, unknown>) => PromiseLike<T>,
  first: Record<string, unknown>,
): Promise<T> {
  let row = first;
  let result = await write(row);
  for (let attempt = 0; attempt < 2 && result.error; attempt += 1) {
    if (isMissingTiersColumn(result.error)) row = withoutTiers(row);
    else if (isMissingExtraMediaColumn(result.error)) row = withoutExtraMedia(row);
    else break;
    result = await write(row);
  }
  return result;
}

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov'];

function ownPathEndsWith(url: string, businessId: string, extensions: string[]): boolean {
  const path = (billboardStoragePath(url, businessId) ?? '').toLowerCase();
  return extensions.some((extension) => path.endsWith(extension));
}

/** Every stored file a slide row points at. */
function rowFiles(row: { media_url: string | null; extra_media_urls?: string[] | null }): string[] {
  return [row.media_url, ...(row.extra_media_urls ?? [])].filter((url): url is string => Boolean(url));
}

function mapSlide(row: SlideRow): BillboardSlide {
  return {
    id: row.id,
    businessId: row.business_id,
    kind: row.kind,
    mediaUrl: row.media_url,
    extraMediaUrls: Array.isArray(row.extra_media_urls) && row.extra_media_urls.length > 0 ? row.extra_media_urls : null,
    headline: row.headline,
    body: row.body,
    badge: row.badge,
    ctaLabel: row.cta_label,
    ctaUrl: row.cta_url,
    priceTiers: tiersFromRow(row.price_tiers),
    sortOrder: row.sort_order,
    isActive: row.is_active,
    durationSeconds: row.duration_seconds,
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function isMissingBillboardTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const message = error.message ?? '';
  return error.code === '42P01' || error.code === 'PGRST205' || message.includes('pro_billboard_slides');
}

function assertContent(input: BillboardSlideInput, businessId: string) {
  const headline = input.headline?.trim() || null;
  const mediaUrl = input.mediaUrl?.trim() || null;
  if (input.kind === 'promotion' && !headline) {
    throw new BillboardError('headline_required', 400);
  }
  if ((input.kind === 'image' || input.kind === 'video') && !mediaUrl) {
    throw new BillboardError('media_required', 400);
  }
  if (mediaUrl && !billboardStoragePath(mediaUrl, businessId)) {
    throw new BillboardError('media_invalid', 400);
  }
  if (input.kind === 'video' && mediaUrl && !ownPathEndsWith(mediaUrl, businessId, VIDEO_EXTENSIONS)) {
    throw new BillboardError('media_invalid', 400);
  }
  if (input.kind === 'image' && mediaUrl && !ownPathEndsWith(mediaUrl, businessId, IMAGE_EXTENSIONS)) {
    throw new BillboardError('media_invalid', 400);
  }
  // A promotion: up to 5 photos behind the offer, or one video.
  const extras = (input.extraMediaUrls ?? []).map((url) => url.trim()).filter(Boolean);
  if (input.kind === 'promotion' && mediaUrl) {
    const isVideo = ownPathEndsWith(mediaUrl, businessId, VIDEO_EXTENSIONS);
    if (!isVideo && !ownPathEndsWith(mediaUrl, businessId, IMAGE_EXTENSIONS)) throw new BillboardError('media_invalid', 400);
    if (isVideo && extras.length > 0) throw new BillboardError('media_invalid', 400);
  }
  if (extras.length > 0) {
    if (input.kind !== 'promotion' || !mediaUrl || extras.length > BILLBOARD_MAX_PROMO_PHOTOS - 1) {
      throw new BillboardError('media_invalid', 400);
    }
    if (extras.some((url) => !ownPathEndsWith(url, businessId, IMAGE_EXTENSIONS))) throw new BillboardError('media_invalid', 400);
    if (new Set([mediaUrl, ...extras]).size !== extras.length + 1) throw new BillboardError('media_invalid', 400);
  }
  if (input.priceTiers && input.priceTiers.length > 0) {
    if (input.kind !== 'promotion') throw new BillboardError('tiers_invalid', 400);
    if (input.priceTiers.length > BILLBOARD_MAX_PRICE_TIERS) throw new BillboardError('tiers_invalid', 400);
    if (input.priceTiers.some((tier) => !tier.price.trim())) throw new BillboardError('tiers_invalid', 400);
  }
  const ctaLabel = input.ctaLabel?.trim() || null;
  const ctaUrl = input.ctaUrl?.trim() || null;
  if ((ctaLabel && !ctaUrl) || (!ctaLabel && ctaUrl)) {
    throw new BillboardError('cta_incomplete', 400);
  }
  if (input.startsOn && input.endsOn && input.endsOn < input.startsOn) {
    throw new BillboardError('dates_invalid', 400);
  }
}

function toRow(input: BillboardSlideInput): Record<string, unknown> {
  const mediaUrl = input.mediaUrl?.trim() || null;
  const extras = (input.extraMediaUrls ?? []).map((url) => url.trim()).filter(Boolean);
  return {
    kind: input.kind,
    media_url: mediaUrl,
    extra_media_urls: input.kind === 'promotion' && mediaUrl && extras.length > 0 ? extras : null,
    headline: input.headline?.trim() || null,
    body: input.body?.trim() || null,
    badge: input.badge?.trim() || null,
    cta_label: input.ctaLabel?.trim() || null,
    cta_url: input.ctaUrl?.trim() || null,
    price_tiers: input.kind === 'promotion' && input.priceTiers && input.priceTiers.length > 0 ? input.priceTiers : null,
    is_active: input.isActive !== false,
    duration_seconds: input.durationSeconds ?? 8,
    starts_on: input.startsOn || null,
    ends_on: input.endsOn || null,
    updated_at: new Date().toISOString(),
  };
}

async function removeStoredFile(url: string | null, businessId: string) {
  const path = billboardStoragePath(url, businessId);
  if (!path) return;
  const service = createServiceRoleClient();
  await service.storage.from(BILLBOARD_BUCKET).remove([path]);
}

export async function listBillboardSlides(businessId: string, mode: 'live' | 'all'): Promise<BillboardSlide[]> {
  const service = createServiceRoleClient();
  const { data, error } = await service
    .from('pro_billboard_slides')
    .select('*')
    .eq('business_id', businessId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) {
    if (isMissingBillboardTable(error)) throw new BillboardError('unavailable', 503);
    throw error;
  }
  const slides = ((data ?? []) as SlideRow[]).map(mapSlide);
  if (mode === 'all') return slides;
  const today = utcToday();
  return slides.filter((slide) => isSlideLive(slide, today));
}

export async function createBillboardSlide(businessId: string, input: BillboardSlideInput): Promise<BillboardSlide> {
  assertContent(input, businessId);
  const service = createServiceRoleClient();
  const { count, error: countError } = await service
    .from('pro_billboard_slides')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', businessId);
  if (countError) {
    if (isMissingBillboardTable(countError)) throw new BillboardError('unavailable', 503);
    throw countError;
  }
  if ((count ?? 0) >= BILLBOARD_MAX_SLIDES) throw new BillboardError('too_many', 400);

  const { data: last, error: lastError } = await service
    .from('pro_billboard_slides')
    .select('sort_order')
    .eq('business_id', businessId)
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lastError) throw lastError;

  const insertRow = (row: Record<string, unknown>) =>
    service
      .from('pro_billboard_slides')
      // toRow() builds a full slide row; the fallback only drops columns an older database lacks.
      .insert({ business_id: businessId, ...row, sort_order: (last?.sort_order ?? -1) + 1 } as unknown as SlideInsert)
      .select('*')
      .single();
  const { data, error } = await writeWithFallback(insertRow, toRow(input));
  if (error) {
    if (isMissingBillboardTable(error)) throw new BillboardError('unavailable', 503);
    throw error;
  }
  return mapSlide(data as SlideRow);
}

export async function updateBillboardSlide(
  businessId: string,
  slideId: string,
  input: BillboardSlideInput,
): Promise<BillboardSlide> {
  assertContent(input, businessId);
  const service = createServiceRoleClient();
  const { data: existing, error: existingError } = await service
    .from('pro_billboard_slides')
    .select('*')
    .eq('id', slideId)
    .eq('business_id', businessId)
    .maybeSingle();
  if (existingError) throw existingError;
  if (!existing) throw new BillboardError('not_found', 404);

  const previous = existing as SlideRow;
  const updateRow = (row: Record<string, unknown>) =>
    service
      .from('pro_billboard_slides')
      .update(row)
      .eq('id', slideId)
      .eq('business_id', businessId)
      .select('*')
      .single();
  const nextRow = toRow(input);
  const { data, error } = await writeWithFallback(updateRow, nextRow);
  if (error) throw error;

  // Files the slide no longer uses.
  const kept = new Set(rowFiles(nextRow as { media_url: string | null; extra_media_urls?: string[] | null }));
  await Promise.all(rowFiles(previous).filter((url) => !kept.has(url)).map((url) => removeStoredFile(url, businessId)));
  return mapSlide(data as SlideRow);
}

export async function deleteBillboardSlide(businessId: string, slideId: string): Promise<void> {
  const service = createServiceRoleClient();
  const { data: existing, error: existingError } = await service
    .from('pro_billboard_slides')
    .select('*')
    .eq('id', slideId)
    .eq('business_id', businessId)
    .maybeSingle();
  if (existingError) {
    if (isMissingBillboardTable(existingError)) throw new BillboardError('unavailable', 503);
    throw existingError;
  }
  if (!existing) throw new BillboardError('not_found', 404);

  const { error } = await service.from('pro_billboard_slides').delete().eq('id', slideId).eq('business_id', businessId);
  if (error) throw error;
  await Promise.all(rowFiles(existing as SlideRow).map((url) => removeStoredFile(url, businessId)));
}

export async function reorderBillboardSlides(businessId: string, orderedIds: string[]): Promise<BillboardSlide[]> {
  const current = await listBillboardSlides(businessId, 'all');
  const currentIds = new Set(current.map((slide) => slide.id));
  if (orderedIds.length !== current.length || orderedIds.some((id) => !currentIds.has(id))) {
    throw new BillboardError('reorder_invalid', 400);
  }
  const service = createServiceRoleClient();
  const updates = await Promise.all(
    orderedIds.map((id, index) =>
      service
        .from('pro_billboard_slides')
        .update({ sort_order: index, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('business_id', businessId),
    ),
  );
  const failed = updates.find((result) => result.error);
  if (failed?.error) throw failed.error;
  return listBillboardSlides(businessId, 'all');
}
