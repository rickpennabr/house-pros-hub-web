'use client';

import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ListChecks, X } from 'lucide-react';

const PHONE = '(max-width: 767px)';

function subscribe(onChange: () => void) {
  const query = window.matchMedia(PHONE);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** True on a phone-width screen (false while server rendering). */
export function usePhoneWidth(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(PHONE).matches, () => false);
}

/**
 * On a phone, a card full of buttons sits behind one button that opens it in a sheet; on a computer the
 * card shows in place. The card stays mounted while the sheet is closed, so what the pro did on it
 * (sent, snoozed, paid) is still there when they open it again.
 */
export function MobileActionsSheet({
  summary,
  label,
  title,
  closeLabel,
  children,
}: {
  /** Shown in the chat on a phone, above the button (the card's text). */
  summary?: ReactNode;
  label: string;
  title: string;
  closeLabel: string;
  children: ReactNode;
}) {
  const phone = usePhoneWidth();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!phone) return <>{children}</>;

  return (
    <>
      {summary}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-black px-4 py-2.5 text-sm font-semibold text-white hover:bg-gray-900"
      >
        <ListChecks className="h-4 w-4" aria-hidden />
        {label}
      </button>
      {createPortal(
        <div
          className={`fixed inset-0 z-[100] flex items-end bg-black/50 ${open ? '' : 'hidden'}`}
          onClick={() => setOpen(false)}
          aria-hidden={!open}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="max-h-[85vh] w-full overflow-y-auto rounded-t-lg border-t-2 border-black bg-white px-4 pb-6 pt-3"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-gray-900">{title}</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={closeLabel}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border-2 border-black bg-white text-black"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            {children}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
