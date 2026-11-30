/**
 * Hardscape ProQuote: house areas, the starter price list, and how a picked
 * sub-area + services + materials turns into one estimate line.
 */

/** Equipment (dumpster, bobcat, stump grinder…) is billed on its own lines, not inside an area's price. */
export type HardscapeKind = 'service' | 'material' | 'equipment';
export const HARDSCAPE_KINDS: readonly HardscapeKind[] = ['service', 'material', 'equipment'];

export interface HardscapeCatalogItem {
  /** Saved row id, or a stable starter key before the pro saves the list. */
  id: string;
  kind: HardscapeKind;
  name: string;
  unit: string;
  rateCents: number;
  /** Services only: the ProQuote group it was added to. Empty groups it by its name. */
  group?: HardscapeServiceGroup | null;
}

export interface HardscapeArea {
  key: string;
  label: string;
  /** Empty means the area itself is the spot (house sides). */
  subareas: string[];
}

export const HARDSCAPE_AREAS: HardscapeArea[] = [
  { key: 'front', label: 'House Front', subareas: ['Driveway', 'Courtyard', 'Walkway', 'Steps', 'Porch', 'RV pad', 'Front yard area'] },
  { key: 'left', label: 'House Left Side', subareas: [] },
  { key: 'right', label: 'House Right Side', subareas: [] },
  { key: 'back', label: 'Backyard', subareas: ['Pool deck', 'Back patio', 'Backyard area'] },
];

const service = (name: string, dollars: number, unit = 'sq ft'): Omit<HardscapeCatalogItem, 'id'> => ({
  kind: 'service', name, unit, rateCents: Math.round(dollars * 100),
});
const equipment = (name: string, dollars: number, unit = 'day'): Omit<HardscapeCatalogItem, 'id'> => ({
  kind: 'equipment', name, unit, rateCents: Math.round(dollars * 100),
});
const material = (name: string, dollars: number, unit = 'sq ft'): Omit<HardscapeCatalogItem, 'id'> => ({
  kind: 'material', name, unit, rateCents: Math.round(dollars * 100),
});

/**
 * Order services show in ProQuote, within their group (base preparation, installation).
 * Services a pro added themselves come after these, in their own order.
 */
export const HARDSCAPE_SERVICE_ORDER = [
  'pavers installation',
  'artificial turf installation',
  'retaining wall installation',
  'pavers sealing',
  // Base preparation, in job order: tear out, dig and grade, then base.
  'concrete removal',
  'pavers removal',
  'excavation and grading',
  'base material',
  'extra base material',
];

export type HardscapeServiceGroup = 'prep' | 'install';

/** ProQuote shows services in two groups, in job order: base preparation, then installation. */
export const HARDSCAPE_SERVICE_GROUPS: { key: HardscapeServiceGroup; label: string }[] = [
  { key: 'prep', label: 'Base preparation services' },
  { key: 'install', label: 'Installation services' },
];

/**
 * Base preparation is the ground work before anything goes in: tear-out, digging, grading and base.
 * Everything else (installs, sealing) is installation. A service the pro added keeps the group it was added to.
 */
export function hardscapeServiceGroup(item: { name: string; group?: HardscapeServiceGroup | null }): HardscapeServiceGroup {
  if (item.group === 'prep' || item.group === 'install') return item.group;
  const name = item.name;
  return /remov|demo|tear|excavat|grading|grade|base|compact|clear|haul|dig/i.test(name) ? 'prep' : 'install';
}

export function sortHardscapeServices<T extends { name: string }>(items: T[]): T[] {
  const rank = (name: string) => {
    const at = HARDSCAPE_SERVICE_ORDER.indexOf(name.trim().toLowerCase());
    return at < 0 ? HARDSCAPE_SERVICE_ORDER.length : at;
  };
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => rank(a.item.name) - rank(b.item.name) || a.index - b.index)
    .map(({ item }) => item);
}

/** Starter list. Prices are placeholders the pro edits in "Prices". */
export const HARDSCAPE_STARTER: HardscapeCatalogItem[] = [
  service('Pavers installation', 8),
  service('Artificial turf installation', 6),
  service('Retaining wall installation', 35, 'LF'),
  service('Pavers sealing', 1.5),
  service('Excavation and grading', 1.5),
  service('Base material', 2),
  service('Concrete removal', 3),
  service('Pavers removal', 2),
  material('Pavers', 4),
  material('Wall block', 20, 'LF'),
  material('Artificial turf', 3),
  material('Silica sand', 0.25),
  material('Polymeric sand', 0.5),
  material('Edge restraint', 2, 'LF'),
  material('Sealer', 0.4),
].map((item, index) => ({ ...item, id: `starter-${index}` }));

/** Common rental equipment, added to every list that has none yet. Placeholder prices the pro edits. */
export const HARDSCAPE_EQUIPMENT_STARTER: HardscapeCatalogItem[] = [
  equipment('Dumpster (20 yd)', 450, 'each'),
  equipment('Bobcat (skid steer)', 350),
  equipment('Mini excavator', 400),
  equipment('Stump grinder', 250),
  equipment('Plate compactor', 90),
  equipment('Jackhammer', 80),
  equipment('Concrete saw', 100),
  equipment('Sod cutter', 100),
  equipment('Dump trailer haul-off', 250, 'load'),
].map((item, index) => ({ ...item, id: `starter-eq-${index}` }));

/** Equipment's estimate line: its own name, quantity in its unit (days, loads…) and price. */
export function equipmentLineItem(item: HardscapeCatalogItem, qty: number, rateCents = item.rateCents) {
  const count = Math.max(0, qty);
  return {
    product_or_service: item.name,
    description: `Equipment: ${item.name}, ${count} ${item.unit}`,
    unit: item.unit,
    qty: count,
    rate_cents: rateCents,
    amount_cents: Math.round(count * rateCents),
  };
}

/** Services that name the line ("Pavers installation on Driveway"). */
function isMain(name: string) {
  return /install/i.test(name);
}

function joinList(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

export interface QuoteSpot {
  area: string;
  subarea: string;
  services: HardscapeCatalogItem[];
  materials: HardscapeCatalogItem[];
  qty: number;
  unit: string;
}

/** "Pavers installation on Driveway, including concrete removal, base material and polymeric sand." */
export function spotTitle(spot: QuoteSpot): string {
  const main = spot.services.find((item) => isMain(item.name)) ?? spot.services[0];
  return main ? main.name : 'Hardscape work';
}

export function spotDescription(spot: QuoteSpot): string {
  const main = spot.services.find((item) => isMain(item.name)) ?? spot.services[0];
  const where = spot.subarea === spot.area ? spot.area : `${spot.subarea} (${spot.area})`;
  const rest = [
    ...spot.services.filter((item) => item !== main),
    ...spot.materials,
  ].map((item) => item.name.toLowerCase());
  const head = `${main ? main.name : 'Hardscape work'} on ${where}`;
  return rest.length ? `${head}, including ${joinList(rest)}.` : `${head}.`;
}

/** Price per unit: every picked service and material in the spot's unit. */
export function spotRateCents(spot: QuoteSpot): number {
  return [...spot.services, ...spot.materials]
    .filter((item) => item.unit === spot.unit)
    .reduce((sum, item) => sum + item.rateCents, 0);
}

/** Estimate line the regular estimate API accepts. */
export function spotLineItem(spot: QuoteSpot, rateCents: number) {
  const qty = Math.max(0, spot.qty);
  return {
    product_or_service: spotTitle(spot),
    description: spotDescription(spot),
    unit: spot.unit,
    qty,
    rate_cents: rateCents,
    amount_cents: Math.round(qty * rateCents),
  };
}
