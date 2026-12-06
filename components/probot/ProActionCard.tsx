'use client';

import { useState } from 'react';
import { useLocale } from 'next-intl';
import Link from 'next/link';
import { Check, Loader2 } from 'lucide-react';
import type { ChatProAction } from '@/lib/types/chat';
import { resolveOpenUrl } from '@/lib/chat/pro-action-url';

const DONE_TEXT: Record<ChatProAction['kind'], string> = {
  remind_invoice: 'Reminder sent',
  mark_invoice_paid: 'Payment recorded',
  schedule_visit: 'Added to your calendar',
  log_hours: 'Hours logged',
  add_plant: 'Plant added',
  create_invoice: 'Invoice saved as a draft',
  add_customer: 'Customer added',
  draft_estimate: 'Estimate saved as a draft',
  send_invoice: 'Invoice sent',
  send_estimate: 'Estimate sent',
  add_expense: 'Expense saved',
  log_trip: 'Trip logged',
  update_project: 'Project updated',
  start_project: 'Project created',
  block_time: 'Time blocked on your calendar',
  unblock_time: 'Time off removed',
  edit_customer: 'Customer updated',
  change_appointment: 'Calendar updated',
  answer_job_request: 'Job request answered',
  edit_document: 'Changes saved',
  mark_estimate: 'Estimate updated',
  finish_visit: 'Visit marked done',
  order_materials: 'Order saved as a draft',
  send_purchase_order: 'Order sent',
  receive_order: 'Delivery recorded',
};

/**
 * Confirm card for a CRM action ProBot prepared. Nothing happens until Confirm; then the normal CRM
 * API runs with the pro's own session (same checks as the CRM screens).
 */
export function ProActionCard({ action, onDone }: { action: ChatProAction; onDone?: () => void }) {
  const locale = useLocale();
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'cancelled' | 'undoing' | 'undone'>(action.done ? 'done' : 'idle');
  const [error, setError] = useState<string | null>(null);
  /** The id the API returned (a new invoice), for an openUrl with "{id}". */
  const [createdId, setCreatedId] = useState<string | null>(null);
  /** Every row the API made (several days of time off), for Undo. */
  const [createdIds, setCreatedIds] = useState<string[]>([]);
  const openUrl = resolveOpenUrl(action.openUrl, createdId);

  const undo = async () => {
    if (!action.undo || !action.undo.url.startsWith('/api/crm/') || createdIds.length === 0) return;
    setState('undoing');
    setError(null);
    try {
      const res = await fetch(action.undo.url, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [action.undo.key]: createdIds }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not undo that');
      setState('undone');
    } catch (undoError) {
      setError(undoError instanceof Error ? undoError.message : 'Could not undo that');
      setState('done');
    }
  };

  const confirm = async () => {
    if (!action.url.startsWith('/api/crm/')) return;
    setState('busy');
    setError(null);
    try {
      const method = action.method === 'PUT' || action.method === 'PATCH' || action.method === 'DELETE' ? action.method : 'POST';
      const res = await fetch(action.url, {
        method,
        credentials: 'include',
        ...(method === 'DELETE' ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action.body) }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; id?: unknown; blocks?: unknown };
      if (!res.ok) throw new Error(data.error || 'Could not do that');
      if (typeof data.id === 'string') setCreatedId(data.id);
      const made = Array.isArray(data.blocks)
        ? data.blocks.map((row) => (row && typeof row === 'object' ? (row as { id?: unknown }).id : null))
        : [data.id];
      setCreatedIds(made.filter((id): id is string => typeof id === 'string'));
      setState('done');
      onDone?.();
    } catch (confirmError) {
      setError(confirmError instanceof Error ? confirmError.message : 'Could not do that');
      setState('idle');
    }
  };

  if (state === 'undone') {
    return <p className="mt-2 text-xs text-gray-500">Undone. It was taken back off your calendar.</p>;
  }
  if (state === 'done' || state === 'undoing') {
    const canUndo = !!action.undo && createdIds.length > 0;
    return (
      <div className="mt-2 w-full max-w-sm space-y-1 rounded-lg border-2 border-black bg-white p-3 text-sm">
        <div className="flex items-center gap-2">
          <Check className="h-4 w-4 shrink-0 text-green-700" aria-hidden />
          <span className="flex-1">{DONE_TEXT[action.kind]}</span>
          {canUndo ? (
            <button
              type="button"
              onClick={() => void undo()}
              disabled={state === 'undoing'}
              className="flex h-8 items-center gap-1 rounded-md border-2 border-black px-2 text-xs font-medium hover:bg-gray-50 disabled:opacity-50"
            >
              {state === 'undoing' ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
              Undo
            </button>
          ) : null}
          {openUrl ? (
            <Link href={`/${locale}${openUrl}`} className="font-medium underline">
              Open
            </Link>
          ) : null}
        </div>
        {error ? <p className="text-xs text-red-600">{error}</p> : null}
      </div>
    );
  }
  if (state === 'cancelled') {
    return <p className="mt-2 text-xs text-gray-500">Cancelled. Nothing was done.</p>;
  }

  return (
    <div className="mt-2 w-full max-w-sm space-y-2 rounded-lg border-2 border-black bg-white p-3 text-sm">
      <p className="font-semibold">{action.title}</p>
      <ul className="space-y-0.5 text-gray-700">
        {action.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => void confirm()}
          disabled={state === 'busy'}
          className="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-black font-medium text-white hover:bg-gray-800 disabled:opacity-50"
        >
          {state === 'busy' ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Confirm
        </button>
        <button
          type="button"
          onClick={() => setState('cancelled')}
          disabled={state === 'busy'}
          className="h-10 rounded-lg border-2 border-black px-4 font-medium hover:bg-gray-50 disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
