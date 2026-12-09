'use client';

import { useState } from 'react';
import { Camera, ExternalLink, Loader2, Trash2 } from 'lucide-react';
import { FileDropZone } from '@/components/ui/FileDropZone';
import { uploadWithProgress } from '@/lib/upload/uploadWithProgress';
import type { ChatExpenseDraft } from '@/lib/types/chat';

export interface ReceiptScan {
  receiptUrl: string;
  /** What was read off the photo; null when it could not be read as a receipt. */
  draft: ChatExpenseDraft | null;
}

/**
 * Top of the expense form: take or drop a receipt photo. It is saved and read (store, total, date,
 * category, items), and the parent fills the form from it. With a photo on file it shows the photo,
 * with Replace and Remove. On a phone, tapping the box offers the camera or the photo library.
 */
export function ReceiptScanBox({
  receiptUrl,
  onScanned,
  onRemove,
}: {
  receiptUrl: string;
  onScanned: (scan: ReceiptScan) => void;
  onRemove: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [replacing, setReplacing] = useState(false);

  const scan = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await uploadWithProgress('/api/crm/expenses/receipt', { method: 'POST', credentials: 'include', body: form });
      const data = (await res.json().catch(() => ({}))) as Partial<ReceiptScan> & { error?: string };
      if (!res.ok || !data.receiptUrl) throw new Error(data.error || 'Could not read the receipt');
      onScanned({ receiptUrl: data.receiptUrl, draft: data.draft ?? null });
      setReplacing(false);
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : 'Could not read the receipt');
    } finally {
      setBusy(false);
    }
  };

  if (busy) {
    return (
      <div className="flex items-center gap-3 rounded-lg border-2 border-dashed border-gray-400 bg-gray-50 p-4 text-sm text-gray-700" aria-live="polite">
        <Loader2 className="h-5 w-5 shrink-0 animate-spin text-red-600" aria-hidden />
        Reading the receipt…
      </div>
    );
  }

  if (receiptUrl && !replacing) {
    return (
      <div className="flex items-center gap-3 rounded-lg border-2 border-black bg-white p-2">
        <a href={receiptUrl} target="_blank" rel="noopener noreferrer" className="shrink-0" aria-label="Open the receipt photo">
          {/* eslint-disable-next-line @next/next/no-img-element -- a stored receipt photo, shown small */}
          <img src={receiptUrl} alt="Receipt" className="h-16 w-16 rounded-md border border-gray-300 object-cover" />
        </a>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-gray-900">Receipt</p>
          <a href={receiptUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-gray-600 underline">
            Open photo <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        </div>
        <button
          type="button"
          onClick={() => setReplacing(true)}
          className="flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg border-2 border-black px-2 text-xs font-medium hover:bg-gray-50"
        >
          <Camera className="h-4 w-4 text-red-600" aria-hidden /> Replace
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove the receipt"
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border-2 border-black hover:bg-gray-50"
        >
          <Trash2 className="h-4 w-4 text-red-600" aria-hidden />
        </button>
      </div>
    );
  }

  return (
    <FileDropZone
      onFiles={(files) => void scan(files)}
      accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
      maxSizeMb={10}
      compact
      error={error}
      label={
        <span className="inline-flex items-center gap-2 font-medium">
          <Camera className="h-5 w-5 text-red-600" aria-hidden /> Scan a receipt
        </span>
      }
      hint="Take a photo or drop one here. We fill in the store, amount, date and category for you to check."
    />
  );
}
