'use client';

import { useEffect, useState } from 'react';
import { AdminDataTable, type AdminDataTableColumn } from '@/components/admin/AdminDataTable';
import { AddressPinsMap } from '@/components/maps/AddressPinsMap';
import CustomerCard from '@/components/crm/CustomerCard';
import { formatAmount } from '@/lib/invoices/format';
import type { Database } from '@/lib/types/supabase';

type ContactRow = Database['public']['Tables']['pro_crm_customers']['Row'] & {
  open_balance_cents?: number;
};

/** A slice of the Contacts table: the columns that matter for customers. */
const COLUMNS: AdminDataTableColumn<ContactRow>[] = [
  { id: 'name', label: 'Client', width: 200 },
  { id: 'company_name', label: 'Company', width: 160 },
  { id: 'phone', label: 'Phone', width: 140 },
  { id: 'email', label: 'Email', width: 200 },
  { id: 'address', label: 'Address', width: 240 },
  { id: 'open_balance', label: 'Open balance', width: 130 },
  { id: 'display_id', label: 'Contact ID', width: 150 },
  { id: 'created_at', label: 'Joined', width: 130 },
];

function customerName(row: ContactRow): string {
  if (row.display_name?.trim()) return row.display_name.trim();
  const fullName = [row.first_name?.trim(), row.last_name?.trim()].filter(Boolean).join(' ');
  return fullName || row.company_name?.trim() || 'Customer';
}

function joinParts(parts: Array<string | null | undefined>): string {
  return parts.map((part) => part?.trim() ?? '').filter(Boolean).join(', ');
}

function customerAddress(row: ContactRow): string {
  return (
    joinParts([row.street_address, row.apartment, row.city, row.state, row.zip_code]) ||
    joinParts([
      row.billing_address_street_1,
      row.billing_address_street_2,
      row.billing_address_city,
      row.billing_address_state,
      row.billing_address_zip_code,
    ])
  );
}

function cellText(row: ContactRow, columnId: string): string {
  switch (columnId) {
    case 'name':
      return customerName(row);
    case 'address':
      return customerAddress(row);
    case 'open_balance':
      return formatAmount(row.open_balance_cents ?? 0);
    case 'created_at':
      return row.created_at
        ? new Date(row.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
        : '';
    default: {
      const value = row[columnId as keyof ContactRow];
      return value == null ? '' : String(value).trim();
    }
  }
}

/**
 * Customer portal Table and Map views: the pro's contacts with the customer role, loaded once
 * (search, sort and pages run in the browser). Opening a customer shows their portal.
 */
export function PortalCustomersView({ view, onOpen }: { view: 'list' | 'table' | 'map'; onOpen: (customerId: string) => void }) {
  const [rows, setRows] = useState<ContactRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ role: 'customer', page: '1', pageSize: '500', sortBy: 'created_at', sortDir: 'desc' });
    fetch(`/api/crm/customers?${params}`, { credentials: 'include' })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Could not load customers');
        if (!cancelled) setRows(data.customers ?? []);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load customers');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (view === 'map') {
    if (loading) return <div className="h-80 animate-pulse rounded-lg bg-gray-100" aria-busy="true" />;
    if (error) return <p className="text-sm text-red-600">{error}</p>;
    return (
      <AddressPinsMap
        pins={rows.map((row) => ({
          id: row.id,
          title: customerName(row),
          detail: row.phone || row.email || undefined,
          address: customerAddress(row),
        }))}
        onOpen={onOpen}
      />
    );
  }

  if (view === 'list') {
    if (loading) return <div className="h-40 animate-pulse rounded-lg bg-gray-100" aria-busy="true" />;
    if (error) return <p className="text-sm text-red-600">{error}</p>;
    if (rows.length === 0) return <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-500">No clients yet.</p>;
    // The Contacts page's cards, in its grid. Tapping a card opens the client's portal.
    return (
      <div className="grid w-full grid-cols-1 gap-3 min-[500px]:grid-cols-2 min-[768px]:grid-cols-3 min-[1100px]:grid-cols-4">
        {rows.map((row) => (
          <CustomerCard key={row.id} customer={row} onEdit={onOpen} editLabel="Open portal" />
        ))}
      </div>
    );
  }

  return (
    <AdminDataTable
      clientSide
      columnOrderKey="crm-portal-customers"
      exportName="customers"
      columns={COLUMNS}
      data={rows}
      total={rows.length}
      pageSize={25}
      searchPlaceholder="Search clients…"
      isLoading={loading}
      hasLoadedOnce={!loading}
      error={error}
      getRowId={(row) => row.id}
      getCellText={cellText}
      renderCell={(row, columnId) => cellText(row, columnId) || '—'}
      onRowClick={(row) => onOpen(row.id)}
      emptyMessage="No clients yet."
      itemLabel="clients"
      primaryColumnId="name"
    />
  );
}
