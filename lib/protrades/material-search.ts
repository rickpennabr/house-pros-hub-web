/**
 * ProQuote material search: matches every typed word against a product's name, brand and type
 * AND its variations (thickness, color), so "holland 45mm" finds Holland pavers in 45mm from
 * every brand, and "holland 60mm sahara" narrows to that color.
 */

export interface SearchableMaterial {
  id: string;
  name: string;
  brand: string;
  category: string | null;
  specs: { name: string; value: string }[] | null;
}

export interface MaterialVariantMatch<T extends SearchableMaterial> {
  item: T;
  /** Set when a typed word picked a thickness (or the item has only one). */
  thickness: string | null;
  /** Set when a typed word picked a color (or the item has only one). */
  color: string | null;
}

const THICKNESS = /thick/i;
const COLOR = /colou?r/i;

/** The values of a spec with several choices ("60mm, 80mm"). */
export function specChoices(item: Pick<SearchableMaterial, 'specs'>, match: RegExp): string[] {
  const spec = (Array.isArray(item.specs) ? item.specs : []).find((row) => match.test(row.name));
  if (!spec) return [];
  return [...new Set(String(spec.value ?? '').split(/\s*[,;|]\s*|\s+or\s+/).map((v) => v.trim()).filter(Boolean))];
}
export const thicknessChoices = (item: Pick<SearchableMaterial, 'specs'>) => specChoices(item, THICKNESS);
export const colorChoices = (item: Pick<SearchableMaterial, 'specs'>) => specChoices(item, COLOR);

/** Lowercase, and "45 mm" -> "45mm" so typed and stored sizes compare. */
export function normalizeSearch(text: string): string {
  return text.toLowerCase().replace(/(\d)\s+(mm|cm|in|inch|")/g, '$1$2').replace(/\s+/g, ' ').trim();
}

export function searchWords(query: string): string[] {
  return normalizeSearch(query).split(' ').filter((word) => word.length > 0);
}

/**
 * Items (and their variations) where every word is found. A word that is not in the name, brand or
 * type must match a thickness or a color; those words pick the variation. Results keep list order.
 */
export function matchMaterialVariants<T extends SearchableMaterial>(items: T[], query: string, limit = 40): MaterialVariantMatch<T>[] {
  const words = searchWords(query);
  if (!words.length) return [];
  const out: MaterialVariantMatch<T>[] = [];
  for (const item of items) {
    const base = normalizeSearch(`${item.name} ${item.brand ?? ''} ${item.category ?? ''}`);
    const thicknesses = thicknessChoices(item);
    const colors = colorChoices(item);
    const rest = words.filter((word) => !base.includes(word));
    const tWords = rest.filter((word) => thicknesses.some((t) => normalizeSearch(t).includes(word)));
    const cWords = rest.filter((word) => !tWords.includes(word) && colors.some((c) => normalizeSearch(c).includes(word)));
    if (tWords.length + cWords.length < rest.length) continue;
    const pickT = tWords.length
      ? thicknesses.filter((t) => tWords.every((word) => normalizeSearch(t).includes(word)))
      : [thicknesses.length === 1 ? thicknesses[0] : null];
    const pickC = cWords.length
      ? colors.filter((c) => cWords.every((word) => normalizeSearch(c).includes(word)))
      : [colors.length === 1 ? colors[0] : null];
    for (const thickness of pickT) {
      for (const color of pickC) {
        out.push({ item, thickness, color });
        if (out.length >= limit) return out;
      }
    }
  }
  return out;
}

/** "45mm · Sahara", or what is still to choose. */
export function variantLabel(match: { thickness: string | null; color: string | null }): string {
  return [match.thickness, match.color].filter(Boolean).join(' · ');
}

/**
 * Estimate description of a picked material from its variation:
 * "Holland Stone by Belgard, 45mm thick, Sahara color. Material for Driveway (House Front)."
 */
export function materialDescription(material: { name: string; brand?: string; options?: string }, where?: string): string {
  const parts = Object.fromEntries(
    (material.options ?? '')
      .split(' · ')
      .map((part) => part.split(': '))
      .filter((pair) => pair.length === 2)
      .map(([key, value]) => [key.trim().toLowerCase(), value.trim()])
  );
  const details = [
    parts.thickness ? `${parts.thickness} thick` : '',
    parts.color ? `${parts.color} color` : '',
    ...Object.entries(parts)
      .filter(([key]) => key !== 'thickness' && key !== 'color')
      .map(([key, value]) => `${key} ${value}`),
  ].filter(Boolean);
  const head = [material.brand ? `${material.name} by ${material.brand}` : material.name, ...details].join(', ');
  return where ? `${head}. Material for ${where}.` : `${head}.`;
}
