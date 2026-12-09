'use client';
/** Expenses page helpers: the expense row, category rules, formatting, table and print columns, and the description field with suggestions. */
import { useState, useEffect, useRef } from 'react';
import { Plus, ChevronDown } from 'lucide-react';
import { type AdminDataTableColumn } from '@/components/admin/AdminDataTable';
import { Input } from '@/components/ui/Input';
import { BUSINESS_COST_CATEGORIES, JOB_COST_CATEGORIES } from '@/lib/crm/job-financials';

export function sameCategory(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

export function kindForCategory(value: string): '' | 'job' | 'business' {
  if (JOB_COST_CATEGORIES.some((item) => sameCategory(item, value))) return 'job';
  if (BUSINESS_COST_CATEGORIES.some((item) => sameCategory(item, value))) return 'business';
  return '';
}

export interface ExpenseRow {
  id: string;
  project_id: string | null;
  amount_cents: number;
  category: string;
  expense_date: string;
  note: string | null;
  description: string | null;
  supplier_id: string | null;
  supplier_name: string | null;
  po_number: string | null;
  quantity: number | string | null;
  unit: string | null;
  requested_by: string | null;
  ordered_by: string | null;
  /** Photo of the receipt, when one was scanned or added. */
  receipt_url?: string | null;
  created_at: string;
}

export function formatDate(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatAmount(cents: number) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(cents / 100);
}

export function formatQty(value: number | string | null) {
  if (value == null || value === '') return '';
  const amount = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(amount) ? String(amount) : '';
}

export function expenseTypeLabel(category: string, projectId?: string | null): string {
  if (category.trim().toLowerCase() === 'mileage' && projectId) return 'Job';
  const kind = kindForCategory(category);
  if (kind === 'job') return 'Job';
  if (kind === 'business') return 'Business';
  return 'Other';
}

export const EXPENSE_COLUMNS: AdminDataTableColumn<ExpenseRow>[] = [
  { id: 'expense_date', label: 'Date', sortKey: 'expense_date', width: 140 },
  { id: 'type', label: 'Type', width: 110 },
  { id: 'project', label: 'Project', width: 180 },
  { id: 'po_number', label: 'PO', width: 120 },
  { id: 'supplier', label: 'Vendor', width: 180 },
  { id: 'category', label: 'Category', sortKey: 'category', width: 150 },
  { id: 'amount', label: 'Amount', sortKey: 'amount_cents', width: 120 },
  { id: 'receipt', label: 'Receipt', width: 100 },
  { id: 'description', label: 'Material', width: 220, wrap: true },
  { id: 'quantity', label: 'Qty', width: 90 },
  { id: 'unit', label: 'Unit', width: 110 },
  { id: 'requested_by', label: 'Requested by', width: 150 },
  { id: 'ordered_by', label: 'Ordered by', width: 150 },
  { id: 'note', label: 'Note', width: 200, wrap: true },
  { id: 'actions', label: 'Actions', resizable: false },
];

export const PRINT_COLUMNS = [
  { id: 'expense_date', label: 'Date' },
  { id: 'type', label: 'Type' },
  { id: 'project', label: 'Project' },
  { id: 'po_number', label: 'PO' },
  { id: 'supplier', label: 'Vendor' },
  { id: 'category', label: 'Category' },
  { id: 'amount', label: 'Amount' },
  { id: 'note', label: 'Note' },
] as const;

export function expenseCellText(row: ExpenseRow, columnId: string, projectName = ''): string {
  switch (columnId) {
    case 'expense_date':
      return formatDate(row.expense_date);
    case 'receipt':
      return row.receipt_url ? 'Yes' : '';
    case 'type':
      return expenseTypeLabel(row.category, row.project_id);
    case 'project':
      return projectName;
    case 'amount':
      return formatAmount(row.amount_cents);
    case 'category':
      return row.category;
    case 'supplier':
      return row.supplier_name ?? '';
    case 'description':
      return row.description ?? '';
    case 'po_number':
      return row.po_number ?? '';
    case 'quantity':
      return formatQty(row.quantity);
    case 'unit':
      return row.unit ?? '';
    case 'requested_by':
      return row.requested_by ?? '';
    case 'ordered_by':
      return row.ordered_by ?? '';
    case 'note':
      return row.note ?? '';
    default:
      return '';
  }
}

export function DescriptionField({
  value,
  onChange,
  suggestions,
  placeholder,
  maxVisible = 8,
  showMenu = false,
  addNewLabel,
  onAddNew,
}: {
  value: string;
  onChange: (value: string) => void;
  suggestions: string[];
  placeholder: string;
  maxVisible?: number;
  showMenu?: boolean;
  addNewLabel?: string;
  onAddNew?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const query = value.trim().toLowerCase();
  const matches = suggestions
    .filter((item) => item.toLowerCase() !== query && (query === '' || item.toLowerCase().includes(query)))
    .slice(0, maxVisible);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const choose = (item: string) => {
    onChange(item);
    setOpen(false);
    setHighlight(-1);
  };

  return (
    <div ref={containerRef} className="relative">
      <Input
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
          setHighlight(-1);
        }}
        onFocus={() => setOpen(true)}
        placeholder={placeholder}
        autoComplete="off"
        className={showMenu ? 'pr-10' : ''}
        onKeyDown={(event) => {
          if (!open || matches.length === 0) return;
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setHighlight((index) => (index + 1) % matches.length);
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setHighlight((index) => (index <= 0 ? matches.length - 1 : index - 1));
          } else if (event.key === 'Enter' && highlight >= 0) {
            event.preventDefault();
            choose(matches[highlight]);
          } else if (event.key === 'Escape') {
            setOpen(false);
          }
        }}
      />
      {showMenu && (
        <button
          type="button"
          aria-label="Show categories"
          className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-black"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setOpen((current) => !current)}
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      )}
      {open && (matches.length > 0 || onAddNew) && (
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border-2 border-black bg-white shadow-lg" role="listbox">
          {matches.length > 0 && (
            <div className={`overflow-y-auto py-1 ${maxVisible > 8 ? 'max-h-72' : 'max-h-56'}`}>
              {matches.map((item, index) => (
                <button
                  key={item}
                  type="button"
                  role="option"
                  aria-selected={highlight === index}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setHighlight(index)}
                  onClick={() => choose(item)}
                  className={`w-full cursor-pointer px-3 py-2 text-left text-sm ${highlight === index ? 'bg-gray-100' : 'hover:bg-gray-50'}`}
                >
                  {item}
                </button>
              ))}
            </div>
          )}
          {onAddNew && (
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onAddNew();
                setOpen(false);
                setHighlight(-1);
              }}
              className={`flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm font-medium hover:bg-gray-50 ${matches.length > 0 ? 'border-t border-gray-200' : ''}`}
            >
              <Plus className="h-4 w-4 shrink-0" />
              {addNewLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
