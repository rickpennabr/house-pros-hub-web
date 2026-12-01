'use client';

import { useEffect, useState } from 'react';
import { AddableSelect } from '@/components/ui/AddableSelect';
import { PAYMENT_METHOD_MAX, PAYMENT_METHODS, paymentMethodLabel } from '@/lib/crm/invoice-books';

// One fetch per page load: every picker on the page shares the pro's own methods.
let ownMethods: Promise<string[]> | null = null;
function loadOwnMethods(): Promise<string[]> {
  ownMethods ??= fetch('/api/crm/invoices/payment-methods')
    .then((res) => (res.ok ? res.json() : { methods: [] }))
    .then((body: { methods?: string[] }) => body.methods ?? [])
    .catch(() => {
      ownMethods = null;
      return [];
    });
  return ownMethods;
}

/**
 * How the customer paid: cash, check, card, Zelle, transfer, other, the pro's own methods
 * from earlier payments, and "+ New method…" to type one in (Venmo, Cash App…).
 */
export function PaymentMethodSelect({ value, onChange }: { value: string; onChange: (method: string) => void }) {
  const [extra, setExtra] = useState<string[]>([]);

  useEffect(() => {
    let live = true;
    void loadOwnMethods().then((methods) => {
      if (live) setExtra(methods);
    });
    return () => {
      live = false;
    };
  }, []);

  return (
    <AddableSelect
      value={value}
      onChange={(method) => {
        // A new one shows in every picker on the page from now on.
        if (!(PAYMENT_METHODS as readonly string[]).includes(method) && !extra.includes(method)) {
          setExtra((list) => [...list, method]);
          ownMethods = Promise.resolve([...extra, method]);
        }
        onChange(method);
      }}
      options={PAYMENT_METHODS}
      extraOptions={extra}
      newLabel="+ New method…"
      placeholder="Venmo, Cash App…"
      ariaLabel="New payment method"
      maxLength={PAYMENT_METHOD_MAX}
      labelFor={paymentMethodLabel}
    />
  );
}
