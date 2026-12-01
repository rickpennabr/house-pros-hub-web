'use client';

import { AddableSelect } from '@/components/ui/AddableSelect';

/**
 * Unit picker for a price or product: the usual units, any the pro already uses, and
 * "+ New unit…" at the bottom to type one in (e.g. "step", "stair", "sq yd").
 */
export function UnitSelect({
  value,
  onChange,
  units,
  extraUnits = [],
}: {
  value: string;
  onChange: (unit: string) => void;
  /** The usual units, in order. */
  units: string[];
  /** Units the pro already uses (their prices, their products), added after the usual ones. */
  extraUnits?: string[];
}) {
  return (
    <AddableSelect
      value={value}
      onChange={onChange}
      options={units}
      extraOptions={extraUnits}
      newLabel="+ New unit…"
      placeholder="step, sq yd…"
      ariaLabel="New unit"
    />
  );
}
