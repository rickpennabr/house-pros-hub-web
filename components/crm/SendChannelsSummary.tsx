'use client';

import { Mail, MessageSquare, Check, X } from 'lucide-react';

/**
 * Where a document goes when the pro sends it: the customer's email and their Hub chat.
 * Each row says whether it will go out, so the pro knows the customer can open it anywhere.
 */
export function SendChannelsSummary({
  email,
  chatReady,
  doc,
  customerHref,
}: {
  email: string | null;
  chatReady: boolean;
  doc: 'estimate' | 'invoice';
  /** Link to the customer, shown when the email is missing. */
  customerHref?: string | null;
}) {
  const card = doc === 'estimate' ? 'an Approve card' : 'a Pay card';
  return (
    <div className="mb-4 space-y-2">
      <ChannelRow
        icon={<Mail className="h-4 w-4" aria-hidden />}
        title="Email"
        on={Boolean(email)}
        detail={
          email ? (
            <span className="break-all">{email}</span>
          ) : (
            <>
              No email on this customer.
              {customerHref ? (
                <>
                  {' '}
                  <a href={customerHref} className="font-medium underline">
                    Add one
                  </a>
                </>
              ) : null}
            </>
          )
        }
      />
      <ChannelRow
        icon={<MessageSquare className="h-4 w-4" aria-hidden />}
        title="Hub chat"
        on={chatReady}
        detail={chatReady ? `${card} in their chat and a phone notification` : 'Not on the Hub yet, so email only'}
      />
      {!email && !chatReady ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Add an email address on this customer before sending. The {doc} is saved.
        </p>
      ) : null}
    </div>
  );
}

function ChannelRow({ icon, title, on, detail }: { icon: React.ReactNode; title: string; on: boolean; detail: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border-2 border-black bg-white px-3 py-2 text-sm">
      <span className="mt-0.5 text-black">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-gray-900">{title}</p>
        <p className="text-gray-600">{detail}</p>
      </div>
      <span
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${on ? 'bg-black text-white' : 'border-2 border-gray-400 bg-white text-gray-500'}`}
        aria-label={on ? 'Will be sent' : 'Skipped'}
      >
        {on ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
      </span>
    </div>
  );
}
