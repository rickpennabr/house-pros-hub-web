/**
 * Materials each hardscape service normally needs, with quantities worked out from the area size.
 * ProQuote adds them when the service is picked; the pro taps to swap a choice, untick, or edit a number.
 * Coverage numbers are common rules of thumb (Las Vegas yards sell base and sand by the ton).
 */

export interface DefaultMaterialOption {
  name: string;
  unit: string;
  /** Quantity per unit of area (sq ft, or LF for walls). */
  perUnit: number;
  /** Round up to whole units (bags, boxes, pallets). */
  whole?: boolean;
  /** Price per unit in dollars; otherwise MATERIAL_PRICES by name. */
  price?: number;
}

/**
 * Starting price per unit (dollars) for the usual materials, Las Vegas yard ballparks.
 * Materials are charged on the estimate (quantity x price); the pro changes the price on each quote.
 */
export const MATERIAL_PRICES: Record<string, number> = {
  'Type 2 base': 38,
  'Crushed rock base 3/4': 45,
  'Washed concrete sand': 45,
  'White chat': 55,
  'Decomposed granite': 50,
  Pavers: 4,
  'Silica sand': 8,
  'Polymeric sand': 35,
  'Regular base sand': 6,
  'Edge restraint': 2,
  Cement: 18,
  'Artificial turf': 3,
  'Weed barrier fabric': 0.15,
  'Turf nails 5"': 45,
  'Silica sand infill': 8,
  'Zeolite infill': 25,
  'Envirofill infill': 30,
  'Seam tape and glue': 60,
  'Wall block': 4.5,
  'Wall cap': 12,
  'Drain rock 3/4': 50,
  'Perforated drain pipe 4"': 1.5,
  'Block adhesive': 9,
  'Paver sealer': 45,
};

/**
 * Standard delivery charge (dollars, one per material per area), charged on the estimate as its own line:
 * pavers and other main materials $150, base materials (Base one, Base two) $100. Others start without one.
 */
export const DELIVERY_PRICES = { main: 150, base: 100 } as const;

/** Starting delivery charge in cents for a row, or 0 when it starts without delivery. */
export function defaultDeliveryCents(row: Pick<DefaultMaterial, 'section'>): number {
  if (row.section === 'main') return DELIVERY_PRICES.main * 100;
  if (row.section === 'base1' || row.section === 'base2') return DELIVERY_PRICES.base * 100;
  return 0;
}

/** Starting price per unit in cents for a usual material (0 when unknown: the pro must enter one). */
export function defaultPriceCents(option: Pick<DefaultMaterialOption, 'name' | 'price'>): number {
  const dollars = option.price ?? MATERIAL_PRICES[option.name] ?? 0;
  return Math.round(dollars * 100);
}

export interface DefaultMaterial {
  key: string;
  /** What it is for, shown above the choice: "Base", "Top sand". */
  role: string;
  /** First option is the default; more than one shows as buttons. */
  options: DefaultMaterialOption[];
  /** Pre-ticked (true) or offered but off. */
  on: boolean;
  /**
   * Where ProQuote shows it: Base one (the base under the job), Base two (the layer on top of it),
   * Main material (picked from the Hardscape database). Rows without a section go under Other materials.
   */
  section?: MaterialSection;
  /** Main material: the Hardscape database kind to search (paver, wall_block). Empty searches all. */
  catalogKind?: string;
}

export type MaterialSection = 'base1' | 'base2' | 'main';

export const MATERIAL_SECTIONS: { key: MaterialSection; title: string }[] = [
  { key: 'base1', title: 'Base one' },
  { key: 'base2', title: 'Base two' },
  { key: 'main', title: 'Main material' },
];

// Tons per sq ft for a depth in inches: cubic yards x tons per cubic yard.
const tons = (inches: number, tonsPerYard: number) => (inches / 12 / 27) * tonsPerYard;

export const SERVICE_DEFAULTS: { match: RegExp; materials: DefaultMaterial[] }[] = [
  {
    match: /paver.*install|install.*paver/i,
    materials: [
      { key: 'base', role: 'Base', on: true, section: 'base1', options: [
        { name: 'Type 2 base', unit: 'ton', perUnit: tons(4, 1.4) },
        { name: 'Crushed rock base 3/4', unit: 'ton', perUnit: tons(4, 1.35) },
      ] },
      { key: 'bedding', role: 'Bedding sand', on: true, section: 'base2', options: [
        { name: 'Washed concrete sand', unit: 'ton', perUnit: tons(1, 1.35) },
        { name: 'White chat', unit: 'ton', perUnit: tons(1, 1.35) },
      ] },
      { key: 'pavers', role: 'Pavers', on: true, section: 'main', catalogKind: 'paver', options: [
        { name: 'Pavers', unit: 'sq ft', perUnit: 1.05 },
      ] },
      { key: 'joint', role: 'Top sand', on: true, options: [
        { name: 'Silica sand', unit: 'bag', perUnit: 1 / 75, whole: true },
        { name: 'Polymeric sand', unit: 'bag', perUnit: 1 / 50, whole: true },
        { name: 'Regular base sand', unit: 'bag', perUnit: 1 / 75, whole: true },
      ] },
      { key: 'edge', role: 'Edge restraint', on: true, options: [
        // Concrete edge is the standard: about 0.4 LF of edge per sq ft, one 94 lb bag of Portland cement per 10 LF.
        { name: 'Cement', unit: 'bag', perUnit: 0.04, whole: true },
        { name: 'Edge restraint', unit: 'LF', perUnit: 0.4 },
      ] },
    ],
  },
  {
    match: /turf/i,
    materials: [
      { key: 'turf', role: 'Turf', on: true, section: 'main', options: [
        { name: 'Artificial turf', unit: 'sq ft', perUnit: 1.1 },
      ] },
      { key: 'base', role: 'Base', on: true, section: 'base1', options: [
        { name: 'White chat', unit: 'ton', perUnit: tons(3, 1.35) },
        { name: 'Decomposed granite', unit: 'ton', perUnit: tons(3, 1.35) },
        { name: 'Type 2 base', unit: 'ton', perUnit: tons(3, 1.4) },
      ] },
      { key: 'barrier', role: 'Weed barrier', on: true, options: [
        { name: 'Weed barrier fabric', unit: 'sq ft', perUnit: 1.05 },
      ] },
      { key: 'nails', role: 'Nails', on: true, options: [
        { name: 'Turf nails 5"', unit: 'box', perUnit: 1 / 150, whole: true },
      ] },
      { key: 'infill', role: 'Top sand (infill)', on: true, options: [
        { name: 'Silica sand infill', unit: 'bag', perUnit: 1 / 35, whole: true },
        { name: 'Zeolite infill', unit: 'bag', perUnit: 1 / 50, whole: true },
        { name: 'Envirofill infill', unit: 'bag', perUnit: 1 / 50, whole: true },
      ] },
      { key: 'seam', role: 'Seam tape', on: false, options: [
        { name: 'Seam tape and glue', unit: 'roll', perUnit: 1 / 300, whole: true },
      ] },
    ],
  },
  {
    match: /retaining.*wall|wall.*install/i,
    materials: [
      { key: 'block', role: 'Wall block', on: true, section: 'main', catalogKind: 'wall_block', options: [
        { name: 'Wall block', unit: 'each', perUnit: 3, whole: true },
      ] },
      { key: 'cap', role: 'Cap', on: true, options: [
        { name: 'Wall cap', unit: 'LF', perUnit: 1 },
      ] },
      { key: 'base', role: 'Footing base', on: true, section: 'base1', options: [
        { name: 'Type 2 base', unit: 'ton', perUnit: 0.05 },
      ] },
      { key: 'drain', role: 'Drain rock', on: true, options: [
        { name: 'Drain rock 3/4', unit: 'ton', perUnit: 0.06 },
      ] },
      { key: 'pipe', role: 'Drain pipe', on: false, options: [
        { name: 'Perforated drain pipe 4"', unit: 'LF', perUnit: 1 },
      ] },
      { key: 'glue', role: 'Adhesive', on: true, options: [
        { name: 'Block adhesive', unit: 'tube', perUnit: 1 / 15, whole: true },
      ] },
    ],
  },
  {
    match: /base material/i,
    materials: [
      { key: 'base', role: 'Base', on: true, section: 'base1', options: [
        { name: 'Type 2 base', unit: 'ton', perUnit: tons(4, 1.4) },
        { name: 'Crushed rock base 3/4', unit: 'ton', perUnit: tons(4, 1.35) },
      ] },
    ],
  },
  {
    match: /seal/i,
    materials: [
      { key: 'sealer', role: 'Sealer', on: true, options: [
        { name: 'Paver sealer', unit: 'gal', perUnit: 1 / 100, whole: true },
      ] },
    ],
  },
];

/** Default material rows for the picked services (no duplicates: the first service wins a role). */
export function defaultMaterialsFor(serviceNames: string[]): DefaultMaterial[] {
  const out: DefaultMaterial[] = [];
  const seen = new Set<string>();
  for (const name of serviceNames) {
    const entry = SERVICE_DEFAULTS.find((row) => row.match.test(name));
    for (const material of entry?.materials ?? []) {
      const id = material.options[0].name;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push(material);
    }
  }
  return out;
}

/** Quantity for an area size, rounded to what a yard sells (2 decimals, or whole units). */
export function defaultQty(option: DefaultMaterialOption, size: number): number {
  if (!(size > 0)) return 0;
  const raw = option.perUnit * size;
  return option.whole ? Math.max(1, Math.ceil(raw)) : Math.max(0.01, Math.ceil(raw * 100) / 100);
}
