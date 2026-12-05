import type { CatalogTermKind, PriceMode } from '@/lib/crm/catalog-options';

export interface CrmImage {
  id: string;
  image_url: string;
  storage_path: string | null;
  sort_order: number;
  is_thumbnail: boolean;
}

export interface CrmService {
  id: string;
  name: string;
  category: string | null;
  trade: string | null;
  description: string | null;
  unit: string;
  price_type: string;
  price_mode: PriceMode;
  price_cents: number;
  price_min_cents: number | null;
  price_max_cents: number | null;
  /** Shown on the public page and booking. Off for line items kept only for estimates and invoices. */
  show_on_profile: boolean;
  /** How long a booked visit for this service takes, in minutes; null is one appointment slot (migration 207). */
  booking_minutes?: number | null;
  images: CrmImage[];
  created_at: string;
}

export interface CrmProductSpec {
  id: string;
  name: string;
  value: string;
  sort_order: number;
}

export interface CrmProduct {
  id: string;
  name: string;
  brand: string;
  sku: string | null;
  upc: string | null;
  category: string | null;
  description: string | null;
  unit: string;
  price_cents: number;
  /** When true, this product appears on the public pro details Products tab. */
  show_on_profile: boolean;
  /** ProTrade the product came from (landscape, hardscape) or null for general products. */
  trade: string | null;
  images: CrmImage[];
  specs: CrmProductSpec[];
  created_at: string;
}

export interface CrmCatalogTerm {
  id: string;
  kind: CatalogTermKind;
  label: string;
  price_mode: PriceMode | null;
}
