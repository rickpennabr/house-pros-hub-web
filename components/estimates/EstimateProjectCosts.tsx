'use client';

import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface CostRow {
  id: string;
  kind: 'material' | 'delivery' | 'equipment';
  name: string;
  detail: string | null;
  area: string | null;
  unit: string;
  qty: number | string;
  unit_cost_cents: number;
  amount_cents: number;
}

const money = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const GROUPS: { kind: CostRow['kind']; title: string }[] = [
  { kind: 'material', title: 'Materials' },
  { kind: 'delivery', title: 'Delivery' },
  { kind: 'equipment', title: 'Equipment' },
];

/**
 * Estimate project costs (from ProQuote): the materials, delivery and equipment the pro pays for.
 * Only the pro sees this; the customer's estimate shows the services, priced to cover these costs.
 * Shows nothing for estimates without costs (regular estimates).
 */
export function EstimateProjectCosts({ estimateId, estimateCents }: { estimateId: string; estimateCents: number }) {
  const [costs, setCosts] = useState<CostRow[]>([]);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/crm/estimates/${estimateId}/costs`, { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : { costs: [] }))
      .then((body: { costs?: CostRow[] }) => {
        if (!cancelled) setCosts(body.costs ?? []);
      })
      .catch(() => {
        if (!cancelled) setCosts([]);
      });
    return () => {
      cancelled = true;
    };
  }, [estimateId]);

  if (!costs.length) return null;
  const totalCost = costs.reduce((sum, row) => sum + (row.amount_cents || 0), 0);
  const profit = estimateCents - totalCost;

  return (
    <section className="no-print mt-4 rounded-lg border-2 border-black bg-white">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 p-4 text-left"
      >
        <span className="text-base font-semibold text-gray-900">Project costs</span>
        <span className="h-1 w-1 shrink-0 rounded-full bg-gray-400" aria-hidden />
        <span className="font-bold text-red-700">{money(totalCost)}</span>
        <span className="hidden text-xs text-gray-500 sm:inline">Only you see this. The customer sees the services.</span>
        <ChevronDown className={`ml-auto h-5 w-5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      <div hidden={!open} className="space-y-3 px-4 pb-4">
        {GROUPS.map((group) => {
          const rows = costs.filter((row) => row.kind === group.kind);
          if (!rows.length) return null;
          const groupTotal = rows.reduce((sum, row) => sum + (row.amount_cents || 0), 0);
          return (
            <div key={group.kind} className="space-y-1">
              <h3 className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-gray-500">
                <span>{group.title}</span>
                <span>{money(groupTotal)}</span>
              </h3>
              <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
                {rows.map((row) => (
                  <li key={row.id} className="flex items-start justify-between gap-3 p-2 text-sm">
                    <span className="min-w-0">
                      <span className="block font-medium text-gray-900">{row.name}</span>
                      <span className="block text-xs text-gray-500">
                        {[row.detail, row.area, `${Number(row.qty)} ${row.unit} × ${money(row.unit_cost_cents)}`].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="shrink-0 font-medium">{money(row.amount_cents)}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        <dl className="space-y-1 border-t border-gray-200 pt-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-gray-700">Estimate (services)</dt>
            <dd className="font-medium">{money(estimateCents)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-gray-700">Project costs</dt>
            <dd className="font-medium">− {money(totalCost)}</dd>
          </div>
          <div className="flex justify-between text-base font-bold">
            <dt>Left for labor and profit</dt>
            <dd className={profit >= 0 ? 'text-green-700' : 'text-red-700'}>{money(profit)}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
