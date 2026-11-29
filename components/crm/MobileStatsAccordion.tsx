'use client';

import type { ReactNode } from 'react';
import Accordion from '@/components/ui/Accordion';
import { useLocalStorage } from '@/hooks/useLocalStorage';

/**
 * Stat boxes at the top of a CRM list. On phones they fold into an accordion ("Invoice Stats") so
 * the list starts higher; the pro's open/closed choice is remembered per list. Computers always
 * show the boxes.
 */
export function MobileStatsAccordion({
  title,
  storageKey,
  children,
}: {
  title: string;
  /** Remembers open/closed for this list (e.g. "invoices"). */
  storageKey: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useLocalStorage<boolean>(`crmStatsOpen:${storageKey}`, false);
  return (
    <>
      <div className="md:hidden">
        <Accordion flush compact title={title} isOpen={open} onToggle={() => setOpen(!open)}>
          {children}
        </Accordion>
      </div>
      <div className="hidden md:block">{children}</div>
    </>
  );
}
