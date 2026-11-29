'use client';

import { CrmStatCards, type CrmStatCard } from '@/components/crm/CrmStatCards';
import type { InvoiceSummary } from '@/lib/crm/list-summaries';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from 'next-intl';
import { Plus, Pencil, Trash2, AlertTriangle, Settings, Filter, LayoutGrid, FileText, Send, CircleDollarSign, CircleCheck, Clock, Ban, BellRing } from 'lucide-react';
import Link from 'next/link';
import { AdminDataTable, type AdminDataTableColumn } from '@/components/admin/AdminDataTable';
import { MobileGridActionsModal } from '@/components/crm/MobileGridActionsModal';
import { Button } from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import Pagination from '@/components/ui/Pagination';
import { AddressPinsMap } from '@/components/maps/AddressPinsMap';
import { CrmRowActionsButton, CrmRowActionsPortal, useCrmRowActions } from '@/components/crm/CrmRowActionsMenu';
import { CRM_LIST_PAGE_SIZE, useCrmListQuery } from '@/hooks/useCrmListQuery';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { effectiveInvoiceStatus, invoiceDueLabel, invoiceDueState } from '@/lib/invoices/dueState';
import { InvoiceReminderDialog } from '@/components/crm/InvoiceReminderDialog';
import { BulkInvoiceReminderDialog, type BulkReminderInvoice } from '@/components/crm/BulkInvoiceReminderDialog';
import { invoiceStatusLabel } from '@/lib/crm/invoice-books';
import { listedCustomerName } from '@/lib/crm/contact-name';
import { useCRMChrome } from '@/components/crm/CRMChromeContext';
import ViewToggle, { type ViewType } from '@/components/pageslayout/ViewToggle';
import { ChartLoading, InvoiceListChart } from '@/components/crm/ListCharts';
import { isInvoiceChart } from '@/lib/crm/list-charts';
import { InvoiceCard } from '@/components/crm/InvoiceCard';
import { TitleCount } from '@/components/crm/TitleCount';

const SORT_OPTIONS = [
  { value: 'created_at', label: 'Created' },
  { value: 'updated_at', label: 'Updated' },
  { value: 'status', label: 'Status' },
  { value: 'invoice_date', label: 'Invoice date' },
  { value: 'due_date', label: 'Due date' },
  { value: 'amount_cents', label: 'Amount' },
  { value: 'invoice_number', label: 'Invoice #' },
] as const;
type SortKey = (typeof SORT_OPTIONS)[number]['value'];

const STATUS_OPTIONS = ['draft', 'sent', 'partial', 'paid', 'overdue', 'cancelled'] as const;

const STATUS_FILTER_ICONS = {
  draft: FileText,
  sent: Send,
  partial: CircleDollarSign,
  paid: CircleCheck,
  overdue: Clock,
  cancelled: Ban,
} as const;

interface InvoiceRow {
  id: string;
  customer_id: string;
  customerFirstName: string | null;
  customerLastName: string | null;
  customerDisplayName?: string | null;
  invoice_number: string;
  amount_cents: number;
  status: string;
  invoice_date: string;
  due_date: string | null;
  payment_terms?: string | null;
  payment_applied_cents?: number | null;
  created_at: string;
  customerAddress?: string | null;
}

function formatDate(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatAmount(cents: number) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(cents / 100);
}

const INVOICE_COLUMNS: AdminDataTableColumn<InvoiceRow>[] = [
  { id: 'invoice_number', label: 'Invoice #', sortKey: 'invoice_number', width: 140 },
  { id: 'customer', label: 'Customer', width: 180 },
  { id: 'amount', label: 'Amount', sortKey: 'amount_cents', width: 120 },
  { id: 'status', label: 'Status', sortKey: 'status', width: 120 },
  { id: 'due', label: 'Due', sortKey: 'due_date', width: 160 },
  { id: 'invoice_date', label: 'Invoice date', sortKey: 'invoice_date', width: 140 },
  { id: 'actions', label: 'Actions', resizable: false },
];

function invoiceCellText(row: InvoiceRow, columnId: string): string {
  switch (columnId) {
    case 'invoice_number':
      return row.invoice_number;
    case 'customer':
      return listedCustomerName(row);
    case 'amount':
      return formatAmount(row.amount_cents);
    case 'status':
      return invoiceStatusLabel(effectiveInvoiceStatus(row));
    case 'due':
      return invoiceDueLabel(invoiceDueState(row), formatDate);
    case 'invoice_date':
      return formatDate(row.invoice_date);
    default:
      return '';
  }
}

export default function CRMInvoicesPage() {
  const router = useRouter();
  const locale = useLocale();
  const [statusFilter, setStatusFilter] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [savedListView, setSavedListView] = useLocalStorage<string>('crmInvoicesView.v2', 'table');
  const listView: ViewType =
    savedListView === 'card' || savedListView === 'list' || savedListView === 'map' || savedListView === 'chart' ? savedListView : 'table';
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const crmChrome = useCRMChrome();
  const {
    rows: invoices,
    total,
    page,
    setPage,
    sortBy,
    sortDir,
    searchInput,
    isLoading,
    error,
    setError,
    hasLoadedOnce,
    reload: fetchInvoices,
    handleSort,
    handleSearchInput,
    handleSearchSubmit,
    chart,
    search,
    statusSummary,
  } = useCrmListQuery<InvoiceRow>({
    endpoint: '/api/crm/invoices',
    rowsKey: 'invoices',
    defaultSort: 'created_at',
    extraParams: {
      status: statusFilter,
      ...(listView === 'chart' ? { chart: '1', timeZone } : {}),
    },
    loadError: 'Failed to load invoices',
  });
  const rowActions = useCrmRowActions();
  const invoiceCards = useMemo<CrmStatCard[]>(() => {
    const sum = statusSummary as InvoiceSummary | null;
    if (!sum) return [];
    const n = (count: number) => `${count} ${count === 1 ? 'invoice' : 'invoices'}`;
    return [
      { key: 'draft', label: 'Draft', value: formatAmount(sum.draft.cents), sub: n(sum.draft.count) },
      { key: 'sent', label: 'Waiting payment', value: formatAmount(sum.sent.cents), sub: n(sum.sent.count) },
      { key: 'overdue', label: 'Overdue', value: formatAmount(sum.overdue.cents), sub: n(sum.overdue.count), alert: sum.overdue.count > 0 },
      { key: 'paid', label: 'Paid', value: formatAmount(sum.paid.cents), sub: n(sum.paid.count) },
    ];
  }, [statusSummary]);
  const [deleteConfirm, setDeleteConfirm] = useState<{ id: string; label: string } | null>(null);
  const [bulkDeleteIds, setBulkDeleteIds] = useState<string[] | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [reminderFor, setReminderFor] = useState<{ id: string; number: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [bulkReminders, setBulkReminders] = useState<BulkReminderInvoice[]>([]);

  const handleDelete = async (id: string) => {
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/crm/invoices/${id}`, { method: 'DELETE', credentials: 'include' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to delete');
      setDeleteConfirm(null);
      fetchInvoices();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete invoice');
    } finally {
      setDeleting(false);
    }
  };
  const handleBulkDeleteConfirm = async () => {
    if (!bulkDeleteIds?.length) return;
    setDeleting(true);
    setError(null);
    try {
      for (const id of bulkDeleteIds) {
        const res = await fetch(`/api/crm/invoices/${id}`, { method: 'DELETE', credentials: 'include' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Failed to delete');
      }
      setBulkDeleteIds(null);
      fetchInvoices();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete invoices');
    } finally {
      setDeleting(false);
    }
  };

  const applyStatusFilter = (value: string) => {
    setStatusFilter(value);
    setPage(1);
    setFiltersOpen(false);
  };
  const statusFilterButton = !crmChrome?.searchOpen ? (
    <div className="flex shrink-0 items-center gap-2 md:hidden">
      <button
        type="button"
        onClick={() => setFiltersOpen(true)}
        className="relative h-11 w-11 shrink-0 rounded-lg border-2 border-black bg-black flex items-center justify-center cursor-pointer hover:bg-gray-800"
        aria-label="Filter"
      >
        <Filter className="w-5 h-5 text-white" />
        {statusFilter ? <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red-500" /> : null}
      </button>
      <Link
        href={`/${locale}/crm/invoice-settings`}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border-2 border-black bg-black text-white hover:bg-gray-800"
        aria-label="Invoice settings"
      >
        <Settings className="w-5 h-5" />
      </Link>
    </div>
  ) : null;
  const invoiceActions = (
    <div className="flex items-center gap-2 shrink-0">
      <Link href={`/${locale}/crm/invoices/recurring`}>
        <Button variant="secondary" size="sm" className="h-9">Recurring</Button>
      </Link>
      <Link href={`/${locale}/crm/invoices/new`}>
        <Button variant="primary" size="sm" className="flex items-center gap-2 shrink-0 h-9">
          <Plus className="w-4 h-4" />
          New Invoice
        </Button>
      </Link>
      <Link href={`/${locale}/crm/invoice-settings`}>
        <button
          type="button"
          className="h-9 w-9 rounded-lg border-2 border-black bg-black text-white flex items-center justify-center shrink-0 cursor-pointer hover:bg-gray-800 transition-colors font-medium"
          aria-label="Invoice settings"
        >
          <Settings className="w-4 h-4" />
        </button>
      </Link>
    </div>
  );

  return (
    <div className="w-full">
      <div className="hidden md:flex md:flex-row md:items-center md:justify-between md:gap-4 md:pt-0 md:pb-0">
        <div className="min-w-0">
          <h1 className="text-xl md:text-2xl font-semibold text-gray-900 inline-flex items-center gap-2">
                Invoices
                <TitleCount count={total} />
              </h1>
          <p className="text-sm text-gray-500 mt-0.5">Create and manage invoices. Convert estimates to invoices.</p>
        </div>
        {invoiceActions}
      </div>
      {invoiceCards.length ? (
        <div className={`md:mt-2 ${crmChrome?.searchOpen ? 'max-md:hidden' : ''}`}>
          <CrmStatCards cards={invoiceCards} active={statusFilter} onSelect={applyStatusFilter} title="Invoice Stats" />
        </div>
      ) : null}
      <MobileGridActionsModal
        isOpen={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filter by status"
        items={[
          {
            id: 'all',
            label: 'All',
            icon: LayoutGrid,
            isActive: statusFilter === '',
            onClick: () => applyStatusFilter(''),
          },
          ...STATUS_OPTIONS.map((option) => ({
            id: option,
            label: invoiceStatusLabel(option),
            icon: STATUS_FILTER_ICONS[option],
            isActive: statusFilter === option,
            onClick: () => applyStatusFilter(option),
          })),
        ]}
      />
      <AdminDataTable
        searchRowClassName={crmChrome?.searchOpen ? undefined : 'max-md:pt-2'}
        searchEndAction={statusFilterButton}
        searchAside={(
          <div className="hidden md:flex md:shrink-0 md:flex-wrap md:items-center md:gap-2">
            <button
              type="button"
              onClick={() => applyStatusFilter('')}
              className={`inline-flex h-11 shrink-0 items-center rounded-lg border-2 border-black px-3 text-sm font-medium cursor-pointer ${statusFilter === '' ? 'bg-black text-white' : 'bg-white text-black'}`}
            >
              All
            </button>
            {STATUS_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => applyStatusFilter(option)}
                className={`inline-flex h-11 shrink-0 items-center rounded-lg border-2 border-black px-3 text-sm font-medium cursor-pointer ${statusFilter === option ? 'bg-black text-white' : 'bg-white text-black'}`}
              >
                {invoiceStatusLabel(option)}
              </button>
            ))}
          </div>
        )}
        hideBody={listView !== 'table'}
        columnOrderKey="crm-invoices"
        exportName="invoices"
        columns={INVOICE_COLUMNS}
        data={invoices}
        total={total}
        page={page}
        pageSize={CRM_LIST_PAGE_SIZE}
        onPageChange={setPage}
        sortBy={sortBy}
        sortDir={sortDir}
        onSort={(key, dir) => {
          if ((SORT_OPTIONS as readonly { value: string }[]).some((option) => option.value === key)) {
            handleSort(key as SortKey, dir);
          }
        }}
        searchInput={searchInput}
        onSearchInput={handleSearchInput}
        onSearchSubmit={handleSearchSubmit}
        searchPlaceholder="Search invoice or customer…"
        isLoading={isLoading}
        hasLoadedOnce={hasLoadedOnce}
        error={error}
        getRowId={(row) => row.id}
        getCellText={invoiceCellText}
        renderCell={(row, columnId) => {
          const text = invoiceCellText(row, columnId) || '—';
          if (columnId !== 'due' && columnId !== 'status') return text;
          const kind = invoiceDueState(row).kind;
          if (kind === 'overdue') return <span className="font-semibold text-red-600">{text}</span>;
          if (kind === 'due_today' && columnId === 'due') return <span className="font-semibold text-amber-700">{text}</span>;
          return text;
        }}
        onRowClick={(row) => router.push(`/${locale}/crm/invoices/${row.id}`)}
        renderActions={(row) => (
          <CrmRowActionsButton rowId={row.id} openId={rowActions.openId} onToggle={rowActions.toggle} />
        )}
        bulkActions={{
          onDelete: (ids) => setBulkDeleteIds(ids),
          onCopyAsJson: (rows) => { void navigator.clipboard.writeText(JSON.stringify(rows, null, 2)); },
          onEdit: (row) => router.push(`/${locale}/crm/invoices/${row.id}`),
          extra: [
            {
              id: 'remind',
              label: (rows) => {
                const late = rows.filter((row) => invoiceDueState(row).canRemind).length;
                return late > 0 ? `Send ${late} ${late === 1 ? 'reminder' : 'reminders'}` : null;
              },
              onClick: (rows) =>
                setBulkReminders(
                  rows
                    .filter((row) => invoiceDueState(row).canRemind)
                    .map((row) => ({
                      id: row.id,
                      number: row.invoice_number,
                      customer: listedCustomerName(row),
                      balanceLabel: formatAmount(invoiceDueState(row).balanceCents),
                      dueLabel: invoiceCellText(row, 'due'),
                    }))
                ),
              icon: <BellRing className="h-3.5 w-3.5" />,
              className: 'border-red-600 text-red-700 hover:bg-red-50',
            },
          ],
        }}
        emptyMessage="No invoices found."
        itemLabel="invoices"
        primaryColumnId="invoice_number"
      />
      {(listView === 'card' || listView === 'list') && (
        isLoading && !hasLoadedOnce ? (
          <div className="p-12 text-center text-gray-500 text-sm">Loading invoices…</div>
        ) : invoices.length === 0 ? (
          <div className="py-12 text-center text-gray-500 text-sm">{error || 'No invoices found.'}</div>
        ) : (
          <div className="relative">
            {isLoading && (
              <div className="absolute inset-0 bg-white/60 z-10 flex items-center justify-center rounded-lg" aria-hidden>
                <span className="text-sm text-gray-500">Updating…</span>
              </div>
            )}
            <div className="grid grid-cols-1 min-[500px]:grid-cols-2 min-[768px]:grid-cols-3 min-[1100px]:grid-cols-4 gap-3 w-full">
              {invoices.map((row) => (
                <InvoiceCard
                  key={row.id}
                  id={row.id}
                  invoiceNumber={row.invoice_number}
                  customerName={listedCustomerName(row)}
                  amount={formatAmount(row.amount_cents)}
                  status={effectiveInvoiceStatus(row)}
                  due={invoiceCellText(row, 'due')}
                  invoiceDate={formatDate(row.invoice_date)}
                  address={row.customerAddress}
                  onOpen={(id) => router.push(`/${locale}/crm/invoices/${id}`)}
                  actionsOpenId={rowActions.openId}
                  onToggleActions={rowActions.toggle}
                  compact={listView === 'list'}
                />
              ))}
            </div>
          </div>
        )
      )}
      {listView === 'chart' && (
        isInvoiceChart(chart) ? (
          <InvoiceListChart
            chart={chart}
            filtered={Boolean(search)}
            activeStatus={statusFilter}
            onSelectStatus={applyStatusFilter}
          />
        ) : (
          <ChartLoading error={error} />
        )
      )}
      {listView === 'map' && (
        <AddressPinsMap
          pins={invoices.map((row) => ({
            id: row.id,
            title: listedCustomerName(row) || row.invoice_number,
            detail: `${invoiceStatusLabel(row.status)} · ${formatAmount(row.amount_cents)}`,
            address: row.customerAddress || '',
          }))}
          onOpen={(id) => router.push(`/${locale}/crm/invoices/${id}`)}
        />
      )}
      {(listView === 'map' || listView === 'card' || listView === 'list') && !isLoading && total > 0 && (
        <div className="mt-4">
          <Pagination
            currentPage={page}
            totalPages={Math.max(1, Math.ceil(total / CRM_LIST_PAGE_SIZE))}
            onPageChange={setPage}
            totalItems={total}
            itemsPerPage={CRM_LIST_PAGE_SIZE}
            itemLabel="invoices"
          />
        </div>
      )}
      {!isLoading && (
        <ViewToggle
          currentView={listView}
          onViewChange={setSavedListView}
          views={['card', 'list', 'table', 'map', 'chart']}
          hideBackgroundToggle
          onAdd={() => router.push(`/${locale}/crm/invoices/new`)}
          addLabel="New invoice"
        />
      )}

      {deleteConfirm && (
        <Modal isOpen onClose={() => !deleting && setDeleteConfirm(null)} showHeader={false} showCloseButton maxWidth="sm" preventCloseOnOverlayClick={deleting}>
          <div className="p-6 text-center">
            <div className="w-14 h-14 rounded-lg bg-amber-100 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-8 h-8 text-amber-600" />
            </div>
            <h2 className="text-xl font-bold text-gray-900 mb-2">Delete invoice?</h2>
            <p className="text-gray-600 mb-6">Only draft invoices can be deleted. This cannot be undone.</p>
            <div className="flex gap-3 justify-center">
              <Button variant="secondary" size="sm" onClick={() => setDeleteConfirm(null)} disabled={deleting}>Cancel</Button>
              <Button size="sm" className="bg-red-600 hover:bg-red-700 text-white" onClick={() => handleDelete(deleteConfirm.id)} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete'}</Button>
            </div>
          </div>
        </Modal>
      )}

      {bulkDeleteIds && bulkDeleteIds.length > 0 && (
        <Modal isOpen onClose={() => !deleting && setBulkDeleteIds(null)} showHeader={false} showCloseButton maxWidth="sm" preventCloseOnOverlayClick={deleting}>
          <div className="p-6 text-center">
            <div className="w-14 h-14 rounded-lg bg-amber-100 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-8 h-8 text-amber-600" />
            </div>
            <h2 className="text-xl font-bold text-gray-900 mb-2">Delete invoices?</h2>
            <p className="text-gray-600 mb-6">Only draft invoices can be deleted. This cannot be undone.</p>
            <div className="flex gap-3 justify-center">
              <Button variant="secondary" size="sm" onClick={() => setBulkDeleteIds(null)} disabled={deleting}>Cancel</Button>
              <Button size="sm" className="bg-red-600 hover:bg-red-700 text-white" onClick={() => void handleBulkDeleteConfirm()} disabled={deleting}>{deleting ? 'Deleting…' : `Delete ${bulkDeleteIds.length}`}</Button>
            </div>
          </div>
        </Modal>
      )}

      <InvoiceReminderDialog
        invoiceId={reminderFor?.id ?? null}
        invoiceNumber={reminderFor?.number}
        onClose={() => setReminderFor(null)}
        onSent={(to) => {
          setNotice(`Reminder sent to ${to}`);
          window.setTimeout(() => setNotice(null), 4000);
          fetchInvoices();
        }}
      />
      <BulkInvoiceReminderDialog
        invoices={bulkReminders}
        onClose={() => setBulkReminders([])}
        onDone={(sent) => {
          if (sent > 0) fetchInvoices();
        }}
      />
      {notice ? (
        <div className="fixed left-1/2 top-4 z-[120] -translate-x-1/2 rounded-lg border-2 border-black bg-emerald-50 px-4 py-2 text-sm font-medium shadow-lg">
          {notice}
        </div>
      ) : null}

      <CrmRowActionsPortal openId={rowActions.openId} position={rowActions.position} menuRef={rowActions.menuRef}>
        {(() => {
          const row = invoices.find((invoice) => invoice.id === rowActions.openId);
          const isDraft = row?.status === 'draft';
          return (
            <>
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm hover:bg-gray-100 flex items-center gap-2 cursor-pointer"
                onClick={() => {
                  router.push(`/${locale}/crm/invoices/${rowActions.openId}`);
                  rowActions.close();
                }}
              >
                <Pencil className="w-3.5 h-3.5" /> View / Edit
              </button>
              {row && invoiceDueState(row).canRemind && (
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-sm hover:bg-gray-100 flex items-center gap-2 cursor-pointer"
                  onClick={() => {
                    setReminderFor({ id: row.id, number: row.invoice_number });
                    rowActions.close();
                  }}
                >
                  <BellRing className="w-3.5 h-3.5 text-red-600" /> Send reminder
                </button>
              )}
              {isDraft && row && (
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-sm text-red-600 hover:bg-gray-100 flex items-center gap-2 cursor-pointer"
                  onClick={() => {
                    setDeleteConfirm({ id: row.id, label: row.invoice_number });
                    rowActions.close();
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              )}
            </>
          );
        })()}
      </CrmRowActionsPortal>
    </div>
  );
}
