'use client';

import { useEffect, useState } from 'react';
import { Loader2, Mail } from 'lucide-react';

/**
 * The email the customer gets, shown in Review & Send next to the document: who it goes to, the
 * subject, and the email itself (with the House Pros Hub block at the bottom).
 * `previewUrl` is the document's send route (GET), e.g. /api/crm/invoices/{id}/send.
 */
export function DocumentEmailPreview({ previewUrl }: { previewUrl: string }) {
  const [data, setData] = useState<{ to: string | null; subject: string; html: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(previewUrl, { credentials: 'include' })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Could not load the email preview');
        if (!cancelled) setData(body);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load the email preview');
      });
    return () => {
      cancelled = true;
    };
  }, [previewUrl]);

  return (
    <section className="flex h-full flex-col overflow-hidden rounded-lg border-2 border-black bg-white">
      <div className="space-y-0.5 border-b-2 border-black bg-gray-50 p-3 text-sm">
        <p className="flex items-center gap-2 font-semibold text-gray-900">
          <Mail className="h-4 w-4 text-red-600" aria-hidden />
          Email preview
        </p>
        {data ? (
          <>
            <p className="truncate text-gray-700">
              <span className="text-gray-500">To:</span> {data.to ?? <span className="text-red-600">no email on this contact</span>}
            </p>
            <p className="truncate text-gray-700">
              <span className="text-gray-500">Subject:</span> {data.subject}
            </p>
          </>
        ) : null}
      </div>
      {error ? (
        <p className="p-3 text-sm text-red-600">{error}</p>
      ) : data ? (
        <iframe title="Email preview" srcDoc={data.html} className="min-h-[560px] w-full flex-1 bg-gray-100" sandbox="" />
      ) : (
        <p className="flex items-center gap-2 p-6 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading the email…
        </p>
      )}
    </section>
  );
}
