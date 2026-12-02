'use client';
/** ProQuote building blocks: the numbered step card, choice buttons, a service choice and the price list. */
import { useState } from 'react';
import { Check, ChevronDown, Copy, Loader2, Plus, Trash2, X } from 'lucide-react';
import { CrmRowActionsButton, CrmRowActionsPortal, useCrmRowActions } from '@/components/crm/CrmRowActionsMenu';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { HARDSCAPE_KINDS, type HardscapeCatalogItem, type HardscapeKind } from '@/lib/protrades/hardscape-quote';

export const money = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** A numbered step card. Tap its title bar to fold it; folded, it shows what was picked. */
export function Step({
  n,
  title,
  done,
  open,
  onToggle,
  summary,
  badge,
  totalCents,
  children,
}: {
  n: number;
  title: string;
  /** Number shown in the box when it differs from `n` (Equipment is numbered after the steps on screen). */
  badge?: number;
  done?: boolean;
  open: boolean;
  onToggle: () => void;
  /** Shown beside the title while folded (the customer, the area…). */
  summary?: string;
  /** Step total, shown in green right after the title, after a small dot (open or folded). */
  totalCents?: number;
  children: React.ReactNode;
}) {
  return (
    <section data-pq-step={n} className={`scroll-mt-24 rounded-lg border-2 border-black bg-white px-2 md:px-4 ${open ? 'space-y-3 py-4 md:py-4' : 'py-3'}`}>
      <h2 className="text-base font-semibold text-gray-900">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-2 text-left">
          <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold ${done ? 'bg-black text-white' : 'border-2 border-black'}`}>
            {done ? <Check className="h-3.5 w-3.5" /> : (badge ?? n)}
          </span>
          <span className="shrink-0">{title}</span>
          {totalCents ? (
            <>
              <span className="h-1 w-1 shrink-0 rounded-full bg-gray-400" aria-hidden />
              <span className="shrink-0 font-bold text-green-700">{money(totalCents)}</span>
            </>
          ) : null}
          {!open && summary ? <span className="min-w-0 truncate text-sm font-normal text-gray-600">· {summary}</span> : null}
          <ChevronDown className={`ml-auto h-5 w-5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
        </button>
      </h2>
      {/* Folded steps stay mounted (hidden), so reopening one does not reload it or re-run its auto steps. */}
      <div hidden={!open} className="space-y-3">{children}</div>
    </section>
  );
}

export function Choice({ on, onClick, children, hint }: { on: boolean; onClick: () => void; children: React.ReactNode; hint?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`flex min-h-12 flex-col items-start justify-center rounded-lg border-2 border-black px-3 py-2 text-left text-sm font-medium ${on ? 'bg-black text-white' : 'bg-white hover:bg-gray-50'}`}
    >
      <span className="flex items-center gap-2">
        {on ? (
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-sm bg-white text-black" aria-hidden>
            <Check className="h-3 w-3" strokeWidth={3.5} />
          </span>
        ) : null}
        <span>{children}</span>
      </span>
      {hint ? <span className={`text-xs font-normal ${on ? 'text-gray-200' : 'text-gray-500'}`}>{hint}</span> : null}
    </button>
  );
}

/** A service box; once picked it shows a quantity box in the service's own unit (sq ft, LF…). */
export function ServiceChoice({
  on,
  onToggle,
  name,
  hint,
  unit,
  qty,
  onQty,
  invalid = false,
}: {
  on: boolean;
  onToggle: () => void;
  name: string;
  hint: string;
  unit: string;
  qty: string;
  onQty: (value: string) => void;
  /** Quantity is required and missing: red box that says "Required". */
  invalid?: boolean;
}) {
  return (
    <div className={`flex min-h-12 flex-col rounded-lg border-2 border-black ${on ? 'bg-black text-white' : 'bg-white'}`}>
      {/* Name on one line; price and the quantity box on the row under it. */}
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={on}
        title={name}
        className={`flex w-full min-w-0 flex-col items-start rounded-lg px-3 pt-2 text-left text-sm font-medium ${on ? 'pb-1' : 'pb-2 hover:bg-gray-50'}`}
      >
        <span className="flex w-full min-w-0 items-center gap-2">
          {on ? (
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-sm bg-white text-black" aria-hidden>
            <Check className="h-3 w-3" strokeWidth={3.5} />
          </span>
        ) : null}
          <span className="truncate">{name}</span>
        </span>
        {on ? null : <span className="text-xs font-normal text-gray-500">{hint}</span>}
      </button>
      {on ? (
        <label className="flex items-center justify-between gap-2 px-3 pb-2">
          <span className="text-xs font-normal text-gray-200">{hint}</span>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            value={qty}
            onChange={(e) => onQty(e.target.value)}
            placeholder={invalid ? 'Required' : unit}
            aria-label={`${name}, how many ${unit}`}
            aria-invalid={invalid || undefined}
            style={{ height: 24, minHeight: 24, lineHeight: "22px" }}
            className={`h-6 w-16 rounded-md border-2 bg-white py-0 text-sm leading-none text-black focus:outline-none md:w-20 ${
              invalid
                ? 'border-red-600 pl-0.5 pr-0.5 placeholder:text-[10px] placeholder:font-semibold placeholder:text-red-600 md:pl-1'
                : 'border-white px-1 md:px-2'
            }`}
          />
        </label>
      ) : null}
    </div>
  );
}

/** The pro's hardscape price list (saved in pro_crm_hardscape_catalog). */
export function HardscapePrices({
  items,
  setupError,
  onClose,
  onSaved,
}: {
  items: HardscapeCatalogItem[];
  setupError: string | null;
  onClose: () => void;
  onSaved: (items: HardscapeCatalogItem[]) => void;
}) {
  const [rows, setRows] = useState(() => items.map((item) => ({ ...item, rate: (item.rateCents / 100).toFixed(2) })));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(setupError);

  const update = (id: string, patch: Partial<(typeof rows)[number]>) =>
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  const add = (kind: HardscapeKind) =>
    setRows((current) => [...current, { id: `new-${Date.now()}`, kind, name: '', unit: kind === 'equipment' ? 'day' : 'sq ft', rateCents: 0, rate: '' }]);
  // ⋮ menu per row: duplicate (copy right under it) or delete.
  const rowActions = useCrmRowActions();
  const duplicate = (id: string) =>
    setRows((current) => {
      const at = current.findIndex((row) => row.id === id);
      if (at < 0) return current;
      const copy = { ...current[at], id: `new-${Date.now()}`, name: `${current[at].name} (copy)`.slice(0, 120) };
      return [...current.slice(0, at + 1), copy, ...current.slice(at + 1)];
    });
  const remove = (id: string) => setRows((current) => current.filter((item) => item.id !== id));

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch('/api/crm/protrades/hardscape/catalog', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: HARDSCAPE_KINDS.flatMap((kind) => rows.filter((row) => row.kind === kind))
            .filter((row) => row.name.trim())
            .map((row) => ({ kind: row.kind, name: row.name.trim(), unit: row.unit.trim() || 'sq ft', rateCents: Math.round((Number(row.rate) || 0) * 100), group: row.group ?? null })),
        }),
      });
      const body = (await response.json()) as { items?: HardscapeCatalogItem[]; error?: string };
      if (!response.ok || !body.items) throw new Error(body.error || 'Could not save prices');
      onSaved(body.items);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save prices');
      setSaving(false);
    }
  };

  const group = (kind: HardscapeKind, label: string) => (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{label}</h3>
        <Button variant="outline" size="sm" onClick={() => add(kind)}>
          <Plus className="mr-1 h-4 w-4" />
          Add
        </Button>
      </div>
      {/* Column names over the rows. */}
      <div className="grid grid-cols-[minmax(0,1fr)_2.9rem_3.3rem_auto] items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
        <span>Description</span>
        <span className="text-center">Unit</span>
        <span className="text-center">Price</span>
        <span className="w-7" aria-hidden />
      </div>
      {rows.filter((row) => row.kind === kind).map((row) => (
        <div key={row.id} className="grid grid-cols-[minmax(0,1fr)_2.9rem_3.3rem_auto] items-center gap-2">
          <Input value={row.name} onChange={(e) => update(row.id, { name: e.target.value })} placeholder="Description" maxLength={120} aria-label="Description" />
          <Input value={row.unit} onChange={(e) => update(row.id, { unit: e.target.value })} placeholder="sq ft" maxLength={40} aria-label="Unit" className="px-1 text-center" />
          <Input type="number" inputMode="decimal" min={0} step="0.01" value={row.rate} onChange={(e) => update(row.id, { rate: e.target.value })} placeholder="$" aria-label="Price per unit" className="px-1 text-center" />
          <CrmRowActionsButton rowId={row.id} openId={rowActions.openId} onToggle={rowActions.toggle} />
        </div>
      ))}
    </div>
  );

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-black/40 sm:items-center">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-t-lg bg-white sm:rounded-lg">
        <div className="flex items-center justify-between border-b-2 border-black p-4">
          <div>
            <h2 className="text-lg font-bold">Hardscape prices</h2>
            <p className="text-xs text-gray-600">Description, unit and price per unit. ProQuote adds these up for each area.</p>
          </div>
          <button type="button" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-gray-100" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-6 overflow-y-auto p-4">
          {group('service', 'Services')}
          {group('material', 'Materials')}
          {group('equipment', 'Equipment')}
        </div>
        {error ? <p className="mx-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
        <div className="flex justify-end gap-2 p-4">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
            Save prices
          </Button>
        </div>
      </div>
      <CrmRowActionsPortal openId={rowActions.openId} position={rowActions.position} menuRef={rowActions.menuRef} zClassName="z-[120]">
        <button
          type="button"
          className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm hover:bg-gray-100"
          onClick={() => {
            if (rowActions.openId) duplicate(rowActions.openId);
            rowActions.close();
          }}
        >
          <Copy className="h-3.5 w-3.5" /> Duplicate
        </button>
        <button
          type="button"
          className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm text-red-600 hover:bg-gray-100"
          onClick={() => {
            if (rowActions.openId) remove(rowActions.openId);
            rowActions.close();
          }}
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete
        </button>
      </CrmRowActionsPortal>
    </div>
  );
}
