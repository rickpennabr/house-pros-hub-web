'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Layers, Loader2 } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { TypingSearchInput } from '@/components/common/TypingSearchInput';
import {
  colorChoices,
  matchMaterialVariants,
  searchWords,
  thicknessChoices,
  variantLabel,
  type MaterialVariantMatch,
} from '@/lib/protrades/material-search';

/** The main material of an area (pavers, wall block, turf) as picked from the Hardscape database. */
export interface MainMaterialPick {
  catalogItemId: string;
  /** "mine" when catalogItemId is one of the pro's own products. */
  source?: 'mine';
  name: string;
  brand: string;
  /** "Thickness: 60mm · Color: Sahara" */
  options: string;
  unit: string;
  /** Price per unit from the Hardscape database or the pro's product; null when it has none. */
  rateCents: number | null;
}

export interface CatalogItem {
  id: string;
  kind?: string;
  /** Hardscape source: pavers (manufacturers) or rock-yard. */
  collection?: string | null;
  name: string;
  brand: string;
  category: string | null;
  unit: string;
  typical_price_cents?: number | null;
  /** The pro's own price, when they added this item to their products. */
  my_price_cents?: number | null;
  image_url: string | null;
  specs: { name: string; value: string }[] | null;
  source?: 'mine';
}

type PickerStep = 'brand' | 'type' | 'thickness' | 'color';

/** Where the picker starts when a search result still needs a thickness or a color. */
interface Preset {
  item: CatalogItem;
  thickness: string | null;
}

const BRANDLESS = 'Other';
const brandOf = (item: CatalogItem) => item.brand?.trim() || BRANDLESS;

function toPick(item: CatalogItem, thickness: string, color: string): MainMaterialPick {
  return {
    catalogItemId: item.id,
    source: item.source,
    name: item.name,
    brand: item.brand ?? '',
    options: [thickness ? `Thickness: ${thickness}` : '', color ? `Color: ${color}` : ''].filter(Boolean).join(' · '),
    unit: item.unit || 'sq ft',
    // The pro's own price (Hardscape > Products) first, then the Hub database price (Admin > ProTrades).
    rateCents:
      item.my_price_cents && item.my_price_cents > 0
        ? item.my_price_cents
        : item.typical_price_cents && item.typical_price_cents > 0
          ? item.typical_price_cents
          : null,
  };
}

const catalogUrl = (params: Record<string, string>) =>
  `/api/crm/protrades/catalog?${new URLSearchParams({ trade: 'hardscape', ...params }).toString()}`;

/** A kind's whole Hardscape list, loaded once per page visit (the server caps a page at 100). */
const kindLists = new Map<string, Promise<CatalogItem[]>>();
export function loadKind(kind?: string): Promise<CatalogItem[]> {
  const key = kind || 'all';
  let list = kindLists.get(key);
  if (!list) {
    list = (async () => {
      const all: CatalogItem[] = [];
      for (let page = 1; page <= 10; page++) {
        const res = await fetch(catalogUrl({ page: String(page), pageSize: '100', ...(kind ? { kind } : {}) }), { credentials: 'include' });
        const body = (await res.json().catch(() => ({}))) as { items?: CatalogItem[]; total?: number; error?: string };
        if (!res.ok) throw new Error(body.error || 'Could not load materials');
        all.push(...(body.items ?? []));
        if (!body.items?.length || all.length >= (body.total ?? 0)) break;
      }
      return all;
    })();
    // A failed load is tried again next time.
    list.catch(() => kindLists.delete(key));
    kindLists.set(key, list);
  }
  return list;
}

/** The pro's own products that match the longest typed word (the server matches name, brand, category). */
async function loadMine(query: string, kind?: string): Promise<CatalogItem[]> {
  const longest = [...searchWords(query)].sort((a, b) => b.length - a.length)[0];
  if (!longest || longest.length < 2) return [];
  const res = await fetch(catalogUrl({ q: longest, mine: '1', pageSize: '1', ...(kind ? { kind } : {}) }), { credentials: 'include' });
  const body = (await res.json().catch(() => ({}))) as { mine?: CatalogItem[] };
  return body.mine ?? [];
}

/**
 * Main material: type to search the Hardscape database word by word, variations included
 * ("holland 45mm" shows the 45mm Hollands from every brand), or tap Pick material for
 * Brand -> Type -> Thickness -> Color.
 */
export function HardscapeMainMaterial({
  kind,
  value,
  onChange,
  placeholder,
}: {
  /** Hardscape database kind to search (paver, wall_block); empty searches every material. */
  kind?: string;
  value: MainMaterialPick | null;
  onChange: (next: MainMaterialPick | null) => void;
  placeholder: string;
}) {
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<MaterialVariantMatch<CatalogItem>[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [preset, setPreset] = useState<Preset | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clear the suggestions when the search is short
      setMatches([]);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(() => {
      void Promise.all([loadKind(kind), loadMine(q, kind).catch(() => [])])
        .then(([hub, mine]) => {
          if (cancelled) return;
          setSearchError(null);
          setMatches(matchMaterialVariants([...hub, ...mine], q));
        })
        .catch((err) => {
          if (cancelled) return;
          setMatches([]);
          setSearchError(err instanceof Error ? err.message : 'Could not load materials');
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, kind]);

  const chooseMatch = (match: MaterialVariantMatch<CatalogItem>) => {
    setQuery('');
    setMatches([]);
    const thicknesses = thicknessChoices(match.item);
    const colors = colorChoices(match.item);
    const thickness = match.thickness ?? (thicknesses.length > 1 ? null : thicknesses[0] ?? '');
    const color = match.color ?? (colors.length > 1 ? null : colors[0] ?? '');
    if (thickness === null || color === null) {
      // Still a thickness or color to choose: the picker opens right on that step.
      setPreset({ item: match.item, thickness });
      setPickerOpen(true);
      return;
    }
    onChange(toPick(match.item, thickness, color));
  };

  if (value) {
    return (
      <div className="flex items-center gap-3 rounded-lg border-2 border-black bg-white p-2">
        <Layers className="h-5 w-5 shrink-0 text-red-600" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-gray-900">
            {value.name}
            {value.brand ? ` · ${value.brand}` : ''}
          </span>
          {value.options ? <span className="block truncate text-xs text-gray-600">{value.options}</span> : null}
        </span>
        <Button type="button" variant="outline" size="sm" onClick={() => onChange(null)}>
          Change
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2">
        <div className="relative min-w-0 flex-1">
          <TypingSearchInput
            value={query}
            onChange={setQuery}
            placeholder={placeholder}
            inputClassName="h-10 w-full rounded-lg border-2 border-black bg-white pl-8 pr-2 sm:pl-10 text-base text-black placeholder:text-gray-500 focus:outline-none"
            clearLabel="Clear"
          />
          {query.trim().length >= 2 ? (
            <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-lg border-2 border-black bg-white shadow-lg">
              {searching && matches.length === 0 ? (
                <p className="flex items-center gap-2 p-3 text-sm text-gray-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> Searching…
                </p>
              ) : searchError ? (
                <p className="p-3 text-sm text-red-600">{searchError}</p>
              ) : matches.length === 0 ? (
                <p className="p-3 text-sm text-gray-500">No material matches “{query.trim()}”. Try Pick material.</p>
              ) : (
                matches.map((match) => {
                  const { item } = match;
                  const variation = variantLabel(match);
                  const toChoose = [
                    !match.thickness && thicknessChoices(item).length > 1 ? 'thickness' : '',
                    !match.color && colorChoices(item).length > 1 ? 'color' : '',
                  ].filter(Boolean);
                  return (
                    <button
                      key={`${item.source ?? 'hub'}-${item.id}-${match.thickness ?? ''}-${match.color ?? ''}`}
                      type="button"
                      onClick={() => chooseMatch(match)}
                      className="flex w-full items-center gap-3 border-b border-gray-100 p-2 text-left last:border-0 hover:bg-gray-50"
                    >
                      {item.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={item.image_url} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" />
                      ) : (
                        <span className="h-10 w-10 shrink-0 rounded-md bg-gray-100" aria-hidden />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-gray-900">
                          {item.name}
                          {item.brand ? ` · ${item.brand}` : ''}
                        </span>
                        <span className="block truncate text-xs text-gray-500">
                          {[
                            item.source === 'mine' ? 'My products' : null,
                            variation || null,
                            toChoose.length ? `Pick ${toChoose.join(' and ')}` : null,
                            !variation && !toChoose.length ? item.category : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          ) : null}
        </div>
        <Button
          type="button"
          className="h-10 shrink-0"
          onClick={() => {
            setPreset(null);
            setPickerOpen(true);
          }}
        >
          Pick material
        </Button>
      </div>

      {pickerOpen ? (
        <MaterialPickerModal
          kind={kind}
          preset={preset}
          onClose={() => setPickerOpen(false)}
          onPickVariant={(item, thickness, color) => {
            setPickerOpen(false);
            onChange(toPick(item, thickness, color));
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * Pick material: Step 1 Brand, Step 2 Type, Step 3 Thickness, Step 4 Color. Steps with one value or none are skipped.
 * Used by ProQuote's Main material and by Hardscape > Products.
 */
export function MaterialPickerModal({
  kind,
  preset = null,
  onClose,
  onPickVariant,
}: {
  kind?: string;
  preset?: Preset | null;
  onClose: () => void;
  /** The picked product with the thickness and color chosen ('' when it has none). */
  onPickVariant: (item: CatalogItem, thickness: string, color: string) => void;
}) {
  const onPick = (picked: CatalogItem, chosenThickness: string, chosenColor: string) => onPickVariant(picked, chosenThickness, chosenColor);
  const [items, setItems] = useState<CatalogItem[]>(preset ? [preset.item] : []);
  const [loading, setLoading] = useState(!preset);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [brand, setBrand] = useState(preset ? brandOf(preset.item) : '');
  const [item, setItem] = useState<CatalogItem | null>(preset?.item ?? null);
  const [thickness, setThickness] = useState(preset?.thickness ?? '');
  const [step, setStep] = useState<PickerStep>(() => {
    if (!preset) return 'brand';
    return preset.thickness === null && thicknessChoices(preset.item).length > 1 ? 'thickness' : 'color';
  });
  /** Thickness came from the search: going back from Color leaves the picker instead. */
  const thicknessFromSearch = Boolean(preset && preset.thickness !== null);

  useEffect(() => {
    if (preset) return;
    let cancelled = false;
    loadKind(kind)
      .then((all) => {
        if (!cancelled) setItems(all);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Could not load materials');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [kind, preset]);

  const brands = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of items) counts.set(brandOf(row), (counts.get(brandOf(row)) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => (a[0] === BRANDLESS ? 1 : b[0] === BRANDLESS ? -1 : a[0].localeCompare(b[0])));
  }, [items]);
  const types = useMemo(
    () => items.filter((row) => brandOf(row) === brand).sort((a, b) => a.name.localeCompare(b.name)),
    [items, brand]
  );
  const thicknesses = item ? thicknessChoices(item) : [];
  const colors = item ? colorChoices(item) : [];

  /** Move on from a pick, skipping steps that have one value or none. */
  const afterType = (picked: CatalogItem) => {
    setItem(picked);
    const t = thicknessChoices(picked);
    if (t.length > 1) {
      setThickness('');
      setStep('thickness');
      return;
    }
    afterThickness(picked, t[0] ?? '');
  };
  const afterThickness = (picked: CatalogItem, chosen: string) => {
    setThickness(chosen);
    const c = colorChoices(picked);
    if (c.length > 1) {
      setStep('color');
      return;
    }
    onPick(picked, chosen, c[0] ?? '');
  };

  const canGoBack =
    step === 'type' ||
    (step === 'color' && thicknesses.length > 1 && !thicknessFromSearch) ||
    ((step === 'color' || step === 'thickness') && !preset);
  const back = () => {
    if (step === 'color' && thicknesses.length > 1 && !thicknessFromSearch) setStep('thickness');
    else if ((step === 'color' || step === 'thickness') && !preset) setStep('type');
    else if (step === 'type') setStep('brand');
  };

  const stepNumber = { brand: 1, type: 2, thickness: 3, color: 4 }[step];
  const stepTitle = { brand: 'Brand', type: 'Type', thickness: 'Thickness', color: 'Color' }[step];
  const trail = [brand && step !== 'brand' ? brand : '', item && (step === 'thickness' || step === 'color') ? item.name : '', step === 'color' ? thickness : '']
    .filter(Boolean)
    .join(' · ');

  const choice = (key: string, label: string, onClick: () => void, detail?: string) => (
    <button
      key={key}
      type="button"
      onClick={onClick}
      className="flex min-h-12 flex-col items-start justify-center rounded-lg border-2 border-black bg-white px-3 py-2 text-left text-sm font-medium hover:bg-gray-50"
    >
      <span>{label}</span>
      {detail ? <span className="text-xs font-normal text-gray-500">{detail}</span> : null}
    </button>
  );

  return (
    <Modal isOpen onClose={onClose} title="Pick material" showHeader maxWidth="lg" contentClassName="p-4">
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          {canGoBack ? (
            <button type="button" onClick={back} className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-black" aria-label="Back">
              <ChevronLeft className="h-4 w-4" />
            </button>
          ) : null}
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 border-black text-xs font-bold">{stepNumber}</span>
          <span className="font-semibold">{stepTitle}</span>
          {trail ? <span className="min-w-0 truncate text-sm text-gray-600">· {trail}</span> : null}
        </div>

        {loading ? (
          <p className="flex items-center gap-2 p-6 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading materials…
          </p>
        ) : loadError ? (
          <p className="p-3 text-sm text-red-600" role="alert">{loadError}</p>
        ) : step === 'brand' ? (
          brands.length ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {brands.map(([name, count]) =>
                choice(name, name, () => {
                  setBrand(name);
                  setStep('type');
                }, `${count} ${count === 1 ? 'type' : 'types'}`)
              )}
            </div>
          ) : (
            <p className="p-3 text-sm text-gray-500">No materials in the Hardscape database yet.</p>
          )
        ) : step === 'type' ? (
          <div className="grid max-h-[60vh] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
            {types.map((row) => choice(row.id, row.name, () => afterType(row), row.category ?? undefined))}
          </div>
        ) : step === 'thickness' && item ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {thicknesses.map((value) => choice(value, value, () => afterThickness(item, value)))}
          </div>
        ) : step === 'color' && item ? (
          <div className="grid max-h-[60vh] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
            {colors.map((value) => choice(value, value, () => onPick(item, thickness, value)))}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
