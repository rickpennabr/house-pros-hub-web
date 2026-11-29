export type BillboardKind = 'image' | 'video' | 'promotion';

export const BILLBOARD_MAX_SLIDES = 12;
export const BILLBOARD_VIDEO_CAP_SECONDS = 45;
export const BILLBOARD_BUCKET = 'pro-billboard';

/** One card on a price board promotion: "Small", "Starts at", "$60". */
export interface BillboardPriceTier {
  label: string;
  note: string;
  price: string;
}

export const BILLBOARD_MAX_PRICE_TIERS = 4;

export interface BillboardSlide {
  id: string;
  businessId: string;
  kind: BillboardKind;
  mediaUrl: string | null;
  headline: string | null;
  body: string | null;
  badge: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  /** Promotion photos 2 to 5 behind the offer (mediaUrl is the first). Null with a video or one photo. */
  extraMediaUrls: string[] | null;
  /** Price board cards. Null or empty: a classic promotion. */
  priceTiers: BillboardPriceTier[] | null;
  sortOrder: number;
  isActive: boolean;
  durationSeconds: number;
  /** Calendar date YYYY-MM-DD, or null when the slide has no start. */
  startsOn: string | null;
  endsOn: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BillboardSlideInput {
  kind: BillboardKind;
  mediaUrl?: string | null;
  headline?: string | null;
  body?: string | null;
  badge?: string | null;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  extraMediaUrls?: string[] | null;
  priceTiers?: BillboardPriceTier[] | null;
  isActive?: boolean;
  durationSeconds?: number;
  startsOn?: string | null;
  endsOn?: string | null;
}
