/**
 * ProQuote: the customer's estimate shows only the services. What the pro pays for (materials, delivery,
 * equipment) is spread into the service prices, so the customer total still covers it, and the costs are
 * kept apart for the pro (estimate project costs).
 */

/** Split `total` cents over the weights, in proportion, with the rounding cents on the biggest share. */
export function spreadCents(total: number, weights: number[]): number[] {
  if (!weights.length) return [];
  const sum = weights.reduce((acc, w) => acc + Math.max(0, w), 0);
  // No weights (nothing priced yet): split evenly.
  const shares = sum > 0 ? weights.map((w) => Math.max(0, w) / sum) : weights.map(() => 1 / weights.length);
  const out = shares.map((share) => Math.floor(total * share));
  const rest = total - out.reduce((acc, n) => acc + n, 0);
  const biggest = shares.indexOf(Math.max(...shares));
  out[biggest] += rest;
  return out;
}

export interface ServiceInput {
  name: string;
  unit: string;
  /** Quantity typed on the service (0 = the area size). */
  qty: number;
  /** The service's own rate from the pro's price list. */
  rateCents: number;
}

export interface AreaInput {
  /** "Steps (House Front)" */
  where: string;
  services: ServiceInput[];
  /** What the pro charges for the work in this area (size x price per unit on Size and price). */
  workCents: number;
  /** Materials and their delivery for this area. */
  costCents: number;
}

export interface CustomerServiceLine {
  product_or_service: string;
  description: string;
  unit: string;
  qty: number;
  rate_cents: number;
  amount_cents: number;
}

/**
 * One customer line per service per area. Each area's work price and its materials + delivery are split
 * over its services by their own value (qty x rate); the job's equipment is split over every line.
 * The line amounts add up exactly to work + costs + equipment; the rate shown is the amount / qty.
 */
export function customerServiceLines(areas: AreaInput[], equipmentCents: number): CustomerServiceLine[] {
  const lines = areas.flatMap((area) => {
    const weights = area.services.map((s) => s.qty * s.rateCents);
    const amounts = spreadCents(area.workCents + area.costCents, weights);
    return area.services.map((service, index) => ({ service, where: area.where, amount: amounts[index] }));
  });
  const equipment = spreadCents(equipmentCents, lines.map((line) => line.amount));
  return lines.map(({ service, where, amount }, index) => {
    const total = amount + (equipment[index] ?? 0);
    const qty = service.qty > 0 ? service.qty : 1;
    return {
      product_or_service: service.name,
      description: `${service.name} on ${where}, materials and equipment included.`,
      unit: service.qty > 0 ? service.unit : 'each',
      qty,
      rate_cents: Math.round(total / qty),
      amount_cents: total,
    };
  });
}
