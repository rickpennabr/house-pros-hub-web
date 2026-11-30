'use client';

import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import {
  defaultDeliveryCents,
  defaultPriceCents,
  defaultQty,
  MATERIAL_SECTIONS,
  type DefaultMaterial,
  type DefaultMaterialOption,
  type MaterialSection,
} from '@/lib/protrades/hardscape-defaults';
import type { PickedMaterial } from '@/components/protrades/HardscapeMaterialPicker';
import { HardscapeMainMaterial, type MainMaterialPick } from '@/components/protrades/HardscapeMainMaterial';

/** The pro's choice on one default row. Quantity and price stay empty until typed (then they win). */
export interface DefaultPick {
  on: boolean;
  option: number;
  /** null = follow the size; '' = the pro cleared it to type another number. */
  qty: string | null;
  /** Options the pro typed with "+ Add option" (Base one, Base two), after the built-in ones. */
  custom?: string[];
  /** Main material picked from the Hardscape database (brand, type, thickness, color). */
  material?: MainMaterialPick | null;
  /** Price per unit typed by the pro (dollars); null = the starting price (database or built-in). */
  price?: string | null;
  /** Delivery charged on the estimate; undefined = the row's standard (on for pavers and base materials). */
  delivery?: boolean;
  /** Delivery charge typed by the pro (dollars); null = the standard charge. */
  deliveryPrice?: string | null;
}

/** Whether this row's delivery is charged (standard: on when the row has a standard delivery price). */
export function rowDeliveryOn(row: DefaultMaterial, pick: DefaultPick): boolean {
  return pick.delivery ?? defaultDeliveryCents(row) > 0;
}

/** Delivery charge in cents for a row: typed, else the standard ($150 pavers, $100 base materials). */
export function rowDeliveryCents(row: DefaultMaterial, pick: DefaultPick): number {
  if (pick.deliveryPrice != null) return Math.round((Number(pick.deliveryPrice.replace(',', '.')) || 0) * 100);
  return defaultDeliveryCents(row);
}

const usd = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Price per unit in cents for a row: typed > picked database material > built-in starting price. */
export function rowRateCents(row: DefaultMaterial, pick: DefaultPick): number {
  if (pick.price != null) return Math.round((Number(pick.price.replace(',', '.')) || 0) * 100);
  const material = row.section === 'main' ? pick.material : null;
  if (material?.rateCents) return material.rateCents;
  const options = rowOptions(row, pick);
  return defaultPriceCents(options[pick.option] ?? options[0]);
}

/** Ticked rows still missing a price (Next on Materials waits for them). */
export function rowsMissingPrice(rows: DefaultMaterial[], picks: Record<string, DefaultPick>): string[] {
  return rows
    .filter((row) => {
      const pick = pickFor(row, picks);
      if (!pick.on) return false;
      // A ticked material needs its price, and a delivery that is on needs its charge.
      return !(rowRateCents(row, pick) > 0) || (rowDeliveryOn(row, pick) && !(rowDeliveryCents(row, pick) > 0));
    })
    .map((row) => row.key);
}

export function pickFor(row: DefaultMaterial, picks: Record<string, DefaultPick>): DefaultPick {
  return picks[row.key] ?? { on: row.on, option: 0, qty: null };
}

/** Built-in options plus the ones the pro added; added ones sell like the first option (same unit and coverage). */
export function rowOptions(row: DefaultMaterial, pick: DefaultPick): DefaultMaterialOption[] {
  // Added options sell like the first one (unit, coverage); their price starts from it too.
  return [...row.options, ...(pick.custom ?? []).map((name) => ({ ...row.options[0], name, price: defaultPriceCents(row.options[0]) / 100 }))];
}

/** Ticked defaults as estimate materials, quantities from the area size unless typed. */
export function defaultsToMaterials(
  rows: DefaultMaterial[],
  picks: Record<string, DefaultPick>,
  size: number
): PickedMaterial[] {
  const out: PickedMaterial[] = [];
  for (const row of rows) {
    const pick = pickFor(row, picks);
    if (!pick.on) continue;
    const options = rowOptions(row, pick);
    const option = options[pick.option] ?? options[0];
    const qty = pick.qty != null ? Number(pick.qty.replace(',', '.')) || 0 : defaultQty(option, size);
    if (!(qty > 0)) continue;
    const material = row.section === 'main' ? pick.material : null;
    out.push({
      key: `default-${row.key}`,
      catalogItemId: material?.catalogItemId ?? '',
      source: material?.source,
      name: material?.name ?? option.name,
      brand: material?.brand ?? '',
      options: material?.options ?? '',
      qty,
      unit: option.unit,
      rateCents: rowRateCents(row, pick),
      deliveryCents: rowDeliveryOn(row, pick) ? rowDeliveryCents(row, pick) : 0,
    });
  }
  return out;
}

/**
 * Each service's usual materials, in sections: Base one, Base two, Main material (from the Hardscape
 * database), then Other materials. Tap to swap a choice, add your own option, or leave one out.
 */
export function HardscapeDefaultMaterials({
  rows,
  picks,
  onChange,
  size,
  showPriceErrors = false,
}: {
  rows: DefaultMaterial[];
  picks: Record<string, DefaultPick>;
  onChange: (next: Record<string, DefaultPick>) => void;
  size: number;
  /** Next was pressed: ticked rows without a price turn red. */
  showPriceErrors?: boolean;
}) {
  if (!rows.length) return null;
  const set = (row: DefaultMaterial, patch: Partial<DefaultPick>) =>
    onChange({ ...picks, [row.key]: { ...pickFor(row, picks), ...patch } });

  const groups: { key: MaterialSection | 'other'; title: string; rows: DefaultMaterial[] }[] = [
    ...MATERIAL_SECTIONS.map((section) => ({ ...section, rows: rows.filter((row) => row.section === section.key) })),
    { key: 'other' as const, title: 'Other materials', rows: rows.filter((row) => !row.section) },
  ].filter((group) => group.rows.length > 0);

  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500">
        {size > 0 ? 'Quantities follow the size. Tap to change a choice or leave one out.' : 'Enter the size to fill in the quantities.'}{' '}
        Each material is charged on the estimate: quantity × price per unit, plus its delivery.
      </p>
      {groups.map((group) => (
        <section key={group.key} className="space-y-2 rounded-lg border border-gray-200 p-3">
          <h3 className="text-sm font-semibold text-gray-900">{group.title}</h3>
          <ul className="divide-y divide-gray-100">
            {group.rows.map((row) => (
              <MaterialRow
                key={row.key}
                row={row}
                pick={pickFor(row, picks)}
                size={size}
                onPatch={(patch) => set(row, patch)}
                priceMissing={showPriceErrors && !(rowRateCents(row, pickFor(row, picks)) > 0)}
                deliveryMissing={
                  showPriceErrors && rowDeliveryOn(row, pickFor(row, picks)) && !(rowDeliveryCents(row, pickFor(row, picks)) > 0)
                }
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function MaterialRow({
  row,
  pick,
  size,
  onPatch,
  priceMissing,
  deliveryMissing,
}: {
  row: DefaultMaterial;
  pick: DefaultPick;
  size: number;
  onPatch: (patch: Partial<DefaultPick>) => void;
  priceMissing: boolean;
  deliveryMissing: boolean;
}) {
  const deliveryOn = rowDeliveryOn(row, pick);
  const deliveryCents = rowDeliveryCents(row, pick);
  const options = rowOptions(row, pick);
  const option = options[pick.option] ?? options[0];
  const autoQty = defaultQty(option, size);
  const qtyNow = pick.qty != null ? Number(pick.qty.replace(',', '.')) || 0 : autoQty;
  const rateCents = rowRateCents(row, pick);
  const isMain = row.section === 'main';
  const canAddOption = row.section === 'base1' || row.section === 'base2';
  const [draft, setDraft] = useState<string | null>(null);

  const addOption = () => {
    const name = (draft ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!name) return;
    const at = options.findIndex((opt) => opt.name.toLowerCase() === name.toLowerCase());
    if (at >= 0) onPatch({ option: at, on: true, qty: null, price: null });
    else onPatch({ custom: [...(pick.custom ?? []), name], option: options.length, on: true, qty: null, price: null });
    setDraft(null);
  };

  return (
    <li className={`space-y-2 py-2 ${pick.on ? '' : 'opacity-50'}`}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPatch({ on: !pick.on })}
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${pick.on ? 'border-black bg-black text-white' : 'border-gray-400 bg-white'}`}
          aria-pressed={pick.on}
          aria-label={`${pick.on ? 'Leave out' : 'Add'} ${row.role}`}
        >
          {pick.on ? <Check className="h-3.5 w-3.5" /> : null}
        </button>
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">{row.role}</span>
      </div>

      {isMain ? (
        pick.on ? (
          <div className="pl-7">
            <HardscapeMainMaterial
              kind={row.catalogKind}
              value={pick.material ?? null}
              onChange={(material) => onPatch({ material, price: null })}
              placeholder={row.catalogKind === 'paver' ? 'Search pavers: Holland, Mega Arbel…' : `Search ${row.role.toLowerCase()}…`}
            />
          </div>
        ) : (
          <p className="pl-7 text-sm text-gray-900">{row.role}</p>
        )
      ) : options.length > 1 || canAddOption ? (
        <div className="flex flex-wrap items-center gap-2 pl-7">
          {options.map((opt, index) => (
            <button
              key={opt.name}
              type="button"
              onClick={() => onPatch({ option: index, on: true, qty: null, price: null })}
              className={`rounded-lg border-2 px-3 py-1.5 text-sm ${index === pick.option ? 'border-black bg-black text-white' : 'border-black bg-white text-gray-900 hover:bg-gray-50'}`}
            >
              {opt.name}
            </button>
          ))}
          {canAddOption ? (
            draft === null ? (
              <button
                type="button"
                onClick={() => setDraft('')}
                className="inline-flex items-center gap-1 rounded-lg border-2 border-dashed border-black bg-white px-3 py-1.5 text-sm hover:bg-gray-50"
              >
                <Plus className="h-4 w-4" /> Add option
              </button>
            ) : (
              <span className="inline-flex items-center gap-2">
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addOption();
                    }
                    if (e.key === 'Escape') setDraft(null);
                  }}
                  placeholder="Add option"
                  maxLength={80}
                  autoFocus
                  className="w-40 rounded-lg border-2 border-black px-2 py-1 text-sm"
                  aria-label={`New ${row.role.toLowerCase()} option`}
                />
                <button type="button" onClick={addOption} disabled={!draft.trim()} className="rounded-lg border-2 border-black bg-black px-3 py-1 text-sm text-white disabled:opacity-50">
                  Add
                </button>
                <button type="button" onClick={() => setDraft(null)} className="rounded-lg border-2 border-black px-3 py-1 text-sm">
                  Cancel
                </button>
              </span>
            )
          ) : null}
        </div>
      ) : (
        <p className="pl-7 text-sm text-gray-900">{option.name}</p>
      )}

      {pick.on ? (
        <div className="flex flex-wrap items-center gap-2 pl-7 text-sm">
          <input
            inputMode="decimal"
            value={pick.qty ?? (autoQty ? String(autoQty) : '')}
            onChange={(e) => onPatch({ qty: e.target.value })}
            className="w-20 rounded-lg border-2 border-black px-2 py-1"
            aria-label={`${option.name} quantity`}
            placeholder="0"
          />
          <span className="text-gray-600">{option.unit}</span>
          {pick.qty != null ? (
            <button type="button" onClick={() => onPatch({ qty: null })} className="text-xs text-gray-500 underline">
              Use size
            </button>
          ) : null}
          {/* Charged on the estimate: quantity x price per unit. */}
          <span className="text-gray-600">×</span>
          <span className="inline-flex items-center gap-1">
            <span className="text-gray-600">$</span>
            <input
              inputMode="decimal"
              value={pick.price ?? (rateCents > 0 ? (rateCents / 100).toFixed(2) : '')}
              onChange={(e) => onPatch({ price: e.target.value })}
              className={`w-20 rounded-lg border-2 px-2 py-1 ${priceMissing ? 'border-red-600 placeholder:text-xs placeholder:font-semibold placeholder:text-red-600' : 'border-black'}`}
              aria-label={`${option.name} price per ${option.unit}`}
              aria-invalid={priceMissing || undefined}
              placeholder={priceMissing ? 'Required' : '0.00'}
            />
            <span className="text-gray-600">/ {option.unit}</span>
          </span>
          <span className="ml-auto font-semibold text-gray-900">{usd(Math.round(qtyNow * rateCents))}</span>
        </div>
      ) : null}

      {/* Delivery: its own estimate line. Standard $150 for pavers, $100 for base materials. */}
      {pick.on ? (
        <div className="flex flex-wrap items-center gap-2 pl-7 text-sm">
          <button
            type="button"
            onClick={() => onPatch({ delivery: !deliveryOn })}
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${deliveryOn ? 'border-black bg-black text-white' : 'border-gray-400 bg-white'}`}
            aria-pressed={deliveryOn}
            aria-label={`${deliveryOn ? 'No delivery' : 'Add delivery'} for ${option.name}`}
          >
            {deliveryOn ? <Check className="h-3.5 w-3.5" /> : null}
          </button>
          <span className={deliveryOn ? 'text-gray-900' : 'text-gray-500'}>Delivery</span>
          {deliveryOn ? (
            <>
              <span className="inline-flex items-center gap-1">
                <span className="text-gray-600">$</span>
                <input
                  inputMode="decimal"
                  value={pick.deliveryPrice ?? (deliveryCents > 0 ? (deliveryCents / 100).toFixed(2) : '')}
                  onChange={(e) => onPatch({ deliveryPrice: e.target.value })}
                  className={`w-20 rounded-lg border-2 px-2 py-1 ${deliveryMissing ? 'border-red-600 placeholder:text-xs placeholder:font-semibold placeholder:text-red-600' : 'border-black'}`}
                  aria-label={`${option.name} delivery charge`}
                  aria-invalid={deliveryMissing || undefined}
                  placeholder={deliveryMissing ? 'Required' : '0.00'}
                />
              </span>
              <span className="ml-auto font-semibold text-gray-900">{usd(deliveryCents)}</span>
            </>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
