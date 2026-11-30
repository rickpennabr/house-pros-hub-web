'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { FileText, Layers } from 'lucide-react';
import { TradeGate } from '@/components/protrades/TradeGate';
import { HardscapeProQuote } from '@/components/protrades/HardscapeProQuote';
import CRMEstimatesPage from '@/app/[locale]/crm/estimates/page';

/** Two tabs: build a Hardscape ProQuote, or every estimate (the same list as Estimates; ProQuotes are marked). */
const TABS = [
  { id: 'quote', label: 'Hardscape ProQuote', icon: Layers },
  { id: 'list', label: 'ProQuotes', icon: FileText },
] as const;

export default function HardscapeProQuotePage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // The open tab lives in the link (?tab=list), so a refresh or Back keeps it.
  const tab = searchParams.get('tab') === 'list' ? 'list' : 'quote';

  return (
    <TradeGate trade="hardscape">
      <div className="no-print mb-3 overflow-x-auto" role="tablist" aria-label="ProQuote">
        <div className="flex h-10 w-max items-center gap-2">
          {TABS.map((item) => {
            const selected = tab === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => router.replace(item.id === 'quote' ? pathname : `${pathname}?tab=list`, { scroll: false })}
                className={`flex h-10 shrink-0 items-center gap-1.5 rounded-lg border-2 px-3 text-sm font-medium transition-colors ${
                  selected ? 'border-black bg-black text-white' : 'border-transparent text-black hover:border-gray-400'
                }`}
              >
                <Icon className="h-[1.125rem] w-[1.125rem] text-red-500" aria-hidden />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* The builder stays mounted while the list is open, so a quote in progress is not lost. */}
      <div hidden={tab !== 'quote'}>
        <HardscapeProQuote />
      </div>
      {tab === 'list' ? (
        <CRMEstimatesPage />
      ) : null}
    </TradeGate>
  );
}
