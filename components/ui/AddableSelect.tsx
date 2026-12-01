'use client';

import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';

const NEW_OPTION = '__new_option__';

/**
 * A short fixed list (units, payment methods) the user can add to: the usual choices, any they
 * already use, and "+ New …" at the bottom to type one in. Enter saves, Esc cancels.
 */
export function AddableSelect({
  value,
  onChange,
  options,
  extraOptions = [],
  newLabel,
  placeholder,
  ariaLabel,
  maxLength = 20,
  labelFor = (option) => option,
}: {
  value: string;
  onChange: (value: string) => void;
  /** The usual choices, in order. */
  options: readonly string[];
  /** Choices the user already uses, added after the usual ones. */
  extraOptions?: readonly string[];
  /** Last row, e.g. "+ New unit…". */
  newLabel: string;
  /** Hint in the box for the new one, e.g. "step, sq yd…". */
  placeholder: string;
  /** Name of the new-one box for screen readers, e.g. "New unit". */
  ariaLabel: string;
  maxLength?: number;
  /** How a choice reads in the list (the value saved stays the same). */
  labelFor?: (option: string) => string;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  // Usual choices first, then the user's own (and the current one), without repeats in any case.
  const list: string[] = [];
  const seen = new Set<string>();
  for (const option of [...options, ...extraOptions, value]) {
    const clean = option?.trim();
    if (!clean || seen.has(clean.toLowerCase())) continue;
    seen.add(clean.toLowerCase());
    list.push(clean);
  }

  const save = () => {
    const typed = (draft ?? '').trim().replace(/\s+/g, ' ').slice(0, maxLength);
    if (!typed) return;
    // Reuse the listed spelling when it is already there ("lf" picks "LF").
    onChange(list.find((option) => option.toLowerCase() === typed.toLowerCase()) ?? typed);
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
              // Inside a form: Enter saves the new choice, not the whole form.
              if (event.key === 'Enter') {
                event.preventDefault();
                save();
              }
              if (event.key === 'Escape') {
                event.preventDefault();
                setDraft(null);
              }
            }}
            placeholder={placeholder}
            maxLength={maxLength}
            autoFocus
            aria-label={ariaLabel}
          />
        </div>
        <button
          type="button"
          onClick={save}
          disabled={!draft.trim()}
          className="flex h-11 w-10 shrink-0 items-center justify-center rounded-lg bg-black text-white disabled:opacity-40"
          aria-label={`Use this ${ariaLabel.replace(/^New /i, '').toLowerCase()}`}
        >
          <Check className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setDraft(null)}
          className="flex h-11 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-black bg-white"
          aria-label="Cancel"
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
        if (event.target.value === NEW_OPTION) setDraft('');
        else onChange(event.target.value);
      }}
    >
      {list.map((option) => (
        <option key={option} value={option}>
          {labelFor(option)}
        </option>
      ))}
      <option value={NEW_OPTION}>{newLabel}</option>
    </Select>
  );
}
