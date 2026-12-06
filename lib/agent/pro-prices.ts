/**
 * The pro's own price list (saved services and products) for ProBot: "what's my price for pavers?"
 * (get_saved_prices), and lines priced "at my usual price" on a new estimate, a new invoice or a
 * change to one. A saved price is used only when the pro asked for it; a line with no rate and no
 * such request is a question, never a guess.
 */
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { OpenAiTool } from '@/lib/agent/tools';
// pro-tools lists get_saved_prices; both sides only call each other at run time.
import { sameSound, usd, type ProToolResult } from '@/lib/agent/pro-tools';

type Db = ReturnType<typeof createServiceRoleClient>;

export interface SavedPrice {
  name: string;
  kind: 'service' | 'product';
  /** The price; 0 when not set. */
  priceCents: number;
  unit: string;
  /** A "from – to" price: not one price to put on a line. */
  range: { minCents: number; maxCents: number } | null;
}

/** "Pavers installation: $12.00 per sq ft" */
export function savedPriceLabel(item: SavedPrice): string {
  const money = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  const unit = item.unit && item.unit !== 'each' ? ` per ${item.unit}` : item.unit === 'each' ? ' each' : '';
  if (item.range) return `${item.name}: ${money(item.range.minCents)} – ${money(item.range.maxCents)}${unit}`;
  return `${item.name}: ${item.priceCents > 0 ? `${money(item.priceCents)}${unit}` : 'no price saved'}`;
}

export async function loadSavedPrices(db: Db, ownerId: string): Promise<SavedPrice[]> {
  const [services, products] = await Promise.all([
    db
      .from('pro_crm_services')
      .select('name, price_cents, price_mode, price_min_cents, price_max_cents, unit')
      .eq('owner_id', ownerId)
      .order('display_order', { ascending: true })
      .limit(500),
    db.from('pro_crm_products').select('name, price_cents, unit').eq('owner_id', ownerId).order('name').limit(500),
  ]);
  return [
    ...(services.data ?? []).map((row) => ({
      name: row.name,
      kind: 'service' as const,
      priceCents: row.price_cents ?? 0,
      unit: row.unit ?? '',
      range:
        row.price_mode === 'range' && row.price_min_cents != null && row.price_max_cents != null
          ? { minCents: row.price_min_cents, maxCents: row.price_max_cents }
          : null,
    })),
    ...(products.data ?? []).map((row) => ({ name: row.name, kind: 'product' as const, priceCents: row.price_cents ?? 0, unit: row.unit ?? '', range: null })),
  ];
}

const STOP_WORDS = new Set(['my', 'the', 'usual', 'regular', 'saved', 'normal', 'price', 'rate', 'for', 'of', 'and', 'at', 'mi', 'el', 'la', 'de', 'precio', 'meu', 'preco', 'o', 'a']);

/** Saved items whose name has every word said (sounding the same or starting it). An exact name wins. */
export function savedPriceMatches(list: SavedPrice[], said: string): SavedPrice[] {
  const clean = said.trim().toLowerCase();
  const exact = list.filter((item) => item.name.trim().toLowerCase() === clean);
  if (exact.length) return exact;
  const words = clean
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .split(/\s+/)
    .filter((word) => word.length >= 2 && !STOP_WORDS.has(word));
  if (words.length === 0) return [];
  return list.filter((item) => {
    const pool = item.name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    return words.every((word) => pool.some((real) => real.startsWith(word) || sameSound(word, real)));
  });
}

/** Line param shared by draft_estimate, create_invoice and edit_document. */
export function dictatedLineItemsParam(description = 'One line per service or product.') {
  return {
    type: 'array',
    description,
    items: {
      type: 'object',
      additionalProperties: false,
      required: ['service', 'quantity'],
      properties: {
        service: { type: 'string', description: 'Short service name, e.g. "Pavers installation".' },
        description: { type: 'string', description: 'Details, e.g. "Backyard".' },
        quantity: { type: 'number', description: 'How many units, e.g. 300. Use 1 for a flat price.' },
        unit: { type: 'string', description: 'The unit as said: "sq ft", "linear ft", "hour", "each". Leave out for a flat price.' },
        rate: { type: 'number', description: 'Dollars per unit as said, e.g. 9.5. For a flat price, the whole price. Leave out when they said their usual or saved price.' },
        saved_price: { type: 'boolean', description: 'True only when they said their usual, regular or saved price ("at my usual price").' },
      },
    },
  };
}

/**
 * Lines with a rate keep it. A line priced "at my usual price" gets the saved price (and its name
 * and unit); anything unclear is the one question to ask.
 */
export function applySavedPrices(items: unknown[], list: SavedPrice[]): { items: Record<string, unknown>[] } | { error: string } {
  const out: Record<string, unknown>[] = [];
  for (const item of items) {
    const row = item && typeof item === 'object' ? { ...(item as Record<string, unknown>) } : {};
    const service = typeof row.service === 'string' ? row.service.trim() : '';
    const rate = typeof row.rate === 'number' ? row.rate : Number(row.rate);
    if (Number.isFinite(rate) && rate > 0) {
      out.push(row);
      continue;
    }
    const matches = service ? savedPriceMatches(list, service) : [];
    const priced = matches.filter((match) => !match.range && match.priceCents > 0);
    if (row.saved_price !== true) {
      // No rate said: ask, and offer their saved price when there is exactly one.
      return {
        error:
          priced.length === 1
            ? `Ask the rate for "${service}", or if they want their saved price (${savedPriceLabel(priced[0])}).`
            : `Ask the rate for "${service || 'each line'}".`,
      };
    }
    if (matches.length === 0) return { error: `They have no saved price for "${service}". Ask the rate.` };
    if (matches.length > 1) {
      return { error: `Several saved prices match "${service}": ${matches.slice(0, 5).map(savedPriceLabel).join('; ')}. Ask which one.` };
    }
    const match = matches[0];
    if (match.range) return { error: `Their saved price for ${match.name} is a range (${savedPriceLabel(match)}). Ask the rate for this job.` };
    if (match.priceCents <= 0) return { error: `${match.name} has no price saved. Ask the rate.` };
    out.push({
      ...row,
      service: match.name,
      rate: match.priceCents / 100,
      unit: (typeof row.unit === 'string' && row.unit.trim()) || (match.unit === 'each' ? '' : match.unit),
    });
  }
  return { items: out };
}

/** The same, reading the price list only when a line needs it. */
export async function withSavedPrices(db: Db, ownerId: string, items: unknown): Promise<{ items: Record<string, unknown>[] } | { error: string }> {
  const list = Array.isArray(items) ? items.slice(0, 20) : [];
  const needs = list.some((item) => {
    const rate = item && typeof item === 'object' ? Number((item as Record<string, unknown>).rate) : NaN;
    return !(Number.isFinite(rate) && rate > 0);
  });
  if (!needs) return { items: list as Record<string, unknown>[] };
  return applySavedPrices(list, await loadSavedPrices(db, ownerId));
}

export function getSavedPricesOpenAiTool(): OpenAiTool {
  return {
    type: 'function',
    function: {
      name: 'get_saved_prices',
      description:
        'The pro\x27s own price list: saved services and products with their price and unit. Use for "what\x27s my price for pavers?", "what do I charge for sealing?", or before using their usual price.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: { search: { type: 'string', description: 'Words of the service or product, e.g. "pavers". Leave out for the whole list.' } },
      },
    },
  };
}

export async function runGetSavedPrices(args: Record<string, unknown>, context: { userId: string }): Promise<ProToolResult> {
  const list = await loadSavedPrices(createServiceRoleClient(), context.userId);
  const search = typeof args.search === 'string' ? args.search.trim().slice(0, 80) : '';
  const found = search ? savedPriceMatches(list, search) : list;
  return {
    data: {
      count: found.length,
      ...(search && found.length === 0 ? { note: `Nothing saved matches "${search}". They can add it to their services in the CRM.` } : {}),
      prices: found.slice(0, 40).map((item) => ({
        name: item.name,
        kind: item.kind,
        price: item.range ? `${usd(item.range.minCents)} to ${usd(item.range.maxCents)}` : item.priceCents > 0 ? usd(item.priceCents) : 'not set',
        ...(item.unit ? { per: item.unit } : {}),
      })),
    },
    isError: false,
  };
}
