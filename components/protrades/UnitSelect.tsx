'use client';

import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';

const NEW_UNIT = '__new_unit__';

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
  const [draft, setDraft] = useState<string | null>(null);

  // Usual units first, then the pro's own (and the current one), without repeats in any case.
  const options: string[] = [];
  const seen = new Set<string>();
  for (const unit of [...units, ...extraUnits, value]) {
    const clean = unit?.trim();
    if (!clean || seen.has(clean.toLowerCase())) continue;
    seen.add(clean.toLowerCase());
    options.push(clean);
  }

  const save = () => {
    const typed = (draft ?? '').trim().replace(/\s+/g, ' ').slice(0, 20);
    if (!typed) return;
    // Reuse the listed spelling when it is already there ("lf" picks "LF").
    onChange(options.find((unit) => unit.toLowerCase() === typed.toLowerCase()) ?? typed);
    setDraft(null);
  };

  if (draft !== null) {
    return (
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <Input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              // Inside a form: Enter saves the unit, not the whole form.
              if (event.key === 'Enter') {
                event.preventDefault();
                save();
              }
              if (event.key === 'Escape') {
                event.preventDefault();
                setDraft(null);
              }
            }}
            placeholder="step, sq yd…"
            maxLength={20}
            autoFocus
            aria-label="New unit"
          />
        </div>
        <button
          type="button"
          onClick={save}
          disabled={!draft.trim()}
          className="flex h-11 w-10 shrink-0 items-center justify-center rounded-lg bg-black text-white disabled:opacity-40"
          aria-label="Use this unit"
        >
          <Check className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setDraft(null)}
          className="flex h-11 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-black bg-white"
          aria-label="Cancel new unit"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <Select
      // Same 44px height as the text boxes beside it (Input).
      className="!h-11 !min-h-11 !leading-[40px]"
      value={value}
      onChange={(event) => {
        if (event.target.value === NEW_UNIT) setDraft('');
        else onChange(event.target.value);
      }}
    >
      {options.map((unit) => (
        <option key={unit} value={unit}>
          {unit}
        </option>
      ))}
      <option value={NEW_UNIT}>+ New unit…</option>
    </Select>
  );
}
