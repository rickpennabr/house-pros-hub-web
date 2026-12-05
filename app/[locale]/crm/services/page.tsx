'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { createPortal } from 'react-dom';
import { MoreVertical, Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { AdminDataTable, type AdminDataTableColumn } from '@/components/admin/AdminDataTable';
import { CatalogDeleteDialog } from '@/components/crm/catalog/catalog-delete-dialog';
import { ServiceEditor } from '@/components/crm/catalog/service-editor';
import { formatServicePrice, priceTypeLabel } from '@/lib/crm/catalog-options';
import type { CrmCatalogTerm, CrmService } from '@/lib/crm/catalog-types';
import { TitleCount } from '@/components/crm/TitleCount';

const ACTIONS_MENU_HEIGHT = 220;

const COLUMNS: AdminDataTableColumn<CrmService>[] = [
  { id: 'photo', label: 'Photo', width: 120 },
  { id: 'name', label: 'Name', width: 280 },
  { id: 'trade', label: 'Trade', width: 160 },
  { id: 'category', label: 'Category', width: 140 },
  { id: 'unit', label: 'Unit', width: 100 },
  { id: 'price_type', label: 'Price type', width: 130 },
  { id: 'price', label: 'Price', width: 160 },
  { id: 'description', label: 'Description', width: 240 },
  { id: 'on_page', label: 'On my page', width: 120 },
  { id: 'actions', label: 'Actions', resizable: false },
];

function cellText(service: CrmService, columnId: string): string {
  switch (columnId) {
    case 'name':
      return service.name;
    case 'trade':
      return service.trade ?? '';
    case 'category':
      return service.category ?? '';
    case 'unit':
      return service.unit;
    case 'price_type':
      return priceTypeLabel(service.price_type);
    case 'price':
      return formatServicePrice(service);
    case 'description':
      return service.description ?? '';
    case 'on_page':
      return service.show_on_profile ? 'On' : 'Off';
    default:
      return '';
  }
}

type ServiceView = 'all' | 'page' | 'estimate';

const VIEW_LABELS: Record<ServiceView, string> = {
  all: 'All',
  page: 'On my page',
  estimate: 'Estimate items',
};

function copyName(baseName: string, existing: CrmService[]): string {
  const names = new Set(existing.map((service) => service.name.trim().toLowerCase()));
  const plain = `${baseName} (Copy)`;
  if (!names.has(plain.toLowerCase())) return plain;
  let index = 2;
  while (index < 500) {
    const numbered = `${baseName} (Copy ${index})`;
    if (!names.has(numbered.toLowerCase())) return numbered;
    index += 1;
  }
  return `${baseName} (Copy ${Date.now()})`;
}

export default function CRMServicesPage() {
  const searchParams = useSearchParams();
  const [services, setServices] = useState<CrmService[]>([]);
  const [terms, setTerms] = useState<CrmCatalogTerm[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<CrmService | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CrmService | null>(null);
  const [bulkIds, setBulkIds] = useState<string[] | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [openActionsId, setOpenActionsId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(null);
  const [view, setView] = useState<ServiceView>('all');
  const shown =
    view === 'all'
      ? services
      : services.filter((service) => service.show_on_profile === (view === 'page'));

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [serviceResponse, termResponse] = await Promise.all([
        fetch('/api/crm/services', { credentials: 'include' }),
        fetch('/api/crm/catalog-terms', { credentials: 'include' }),
      ]);
      const serviceData = await serviceResponse.json().catch(() => ({}));
      const termData = await termResponse.json().catch(() => ({}));
      if (!serviceResponse.ok) throw new Error(serviceData.error || 'Failed to load services');
      setServices(serviceData.services ?? []);
      if (termResponse.ok) setTerms(termData.terms ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load services');
      setServices([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (searchParams.get('new') !== '1') return;
    setEditing(null);
    setEditorOpen(true);
  }, [searchParams]);

  const openNew = () => {
    setEditing(null);
    setEditorOpen(true);
  };

  const persistOrder = async (ordered: CrmService[]) => {
    const previous = services;
    setServices(ordered);
    const response = await fetch('/api/crm/services/reorder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ ids: ordered.map((service) => service.id) }),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      setServices(previous);
      setError(data.error || 'Failed to reorder services');
    }
  };

  const moveService = (id: string, direction: -1 | 1) => {
    const index = services.findIndex((service) => service.id === id);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= services.length) return;
    const next = [...services];
    const [moved] = next.splice(index, 1);
    next.splice(nextIndex, 0, moved);
    void persistOrder(next);
  };

  const duplicate = async (service: CrmService) => {
    setError(null);
    const response = await fetch('/api/crm/services', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        name: copyName(service.name, services),
        trade: service.trade ?? '',
        category: service.category ?? '',
        description: service.description ?? '',
        unit: service.unit,
        price_type: service.price_type,
        price_mode: service.price_mode,
        price_cents: service.price_cents,
        price_min_cents: service.price_min_cents,
        price_max_cents: service.price_max_cents,
        show_on_profile: service.show_on_profile,
        images: service.images.map((image) => ({
          image_url: image.image_url,
          storage_path: image.storage_path,
          is_thumbnail: image.is_thumbnail,
        })),
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(data.error || 'Failed to duplicate the service');
      return;
    }
    setServices((current) => [...current, data.service as CrmService]);
  };

  const toggleShowOnProfile = async (service: CrmService) => {
    setError(null);
    const next = !service.show_on_profile;
    const setFlag = (value: boolean) =>
      setServices((current) => current.map((row) => (row.id === service.id ? { ...row, show_on_profile: value } : row)));
    setFlag(next);
    const response = await fetch(`/api/crm/services/${service.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ show_on_profile: next }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setFlag(service.show_on_profile);
      setError(data.error || 'Could not update your page');
    }
  };

  const removeIds = async (ids: string[]) => {
    setDeleting(true);
    setError(null);
    try {
      for (const id of ids) {
        const response = await fetch(`/api/crm/services/${id}`, { method: 'DELETE', credentials: 'include' });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Failed to delete the service');
      }
      setServices((current) => current.filter((service) => !ids.includes(service.id)));
      setDeleteTarget(null);
      setBulkIds(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete the service');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="w-full">
      <div className="hidden md:flex flex-wrap items-center justify-between gap-3 pb-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 md:text-2xl inline-flex items-center gap-2">
                Services
                <TitleCount count={services.length} />
              </h1>
          <p className="mt-0.5 text-sm text-gray-500">
            Services on your pro page and booking, and line items for estimates and invoices.
          </p>
        </div>
        <Button variant="primary" size="sm" className="flex shrink-0 items-center gap-2" onClick={openNew}>
          <Plus className="h-4 w-4" />
          New service
        </Button>
      </div>
      <div className="mb-2 flex flex-wrap gap-2" role="group" aria-label="Which services">
        {(Object.keys(VIEW_LABELS) as ServiceView[]).map((option) => {
          const count =
            option === 'all'
              ? services.length
              : services.filter((service) => service.show_on_profile === (option === 'page')).length;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={view === option}
              onClick={() => setView(option)}
              className={`cursor-pointer rounded-lg border-2 border-black px-3 py-1.5 text-sm font-medium ${
                view === option ? 'bg-black text-white' : 'bg-white text-black hover:bg-gray-50'
              }`}
            >
              {VIEW_LABELS[option]} ({count})
            </button>
          );
        })}
      </div>
      <AdminDataTable
        compactRows
        clientSide
        columnOrderKey="crm-services"
        exportName="services"
        columns={COLUMNS}
        data={shown}
        total={shown.length}
        pageSize={25}
        isLoading={loading}
        hasLoadedOnce={!loading}
        error={error}
        getRowId={(row) => row.id}
        getCellText={cellText}
        searchPlaceholder="Search services..."
        emptyMessage="No services yet. Add the first one."
        itemLabel="services"
        primaryColumnId="name"
        onReorder={view !== 'all' ? undefined : (ids) => {
          const byId = new Map(services.map((service) => [service.id, service]));
          const next = ids.map((id) => byId.get(id)).filter((service): service is CrmService => Boolean(service));
          if (next.length !== services.length) return;
          void persistOrder(next);
        }}
        onRowClick={(row) => {
          setEditing(row);
          setEditorOpen(true);
        }}
        renderCell={(row, columnId) => {
          if (columnId === 'photo') {
            const photo = row.images.find((image) => image.is_thumbnail)?.image_url ?? row.images[0]?.image_url;
            return photo ? <img src={photo} alt="" className="h-8 w-8 rounded object-cover" /> : <span className="inline-block h-8 w-8 rounded bg-neutral-100" />;
          }
          if (columnId === 'on_page') {
            return (
              <button
                type="button"
                role="switch"
                aria-checked={row.show_on_profile}
                aria-label={`Show ${row.name} on my page and booking`}
                title={row.show_on_profile ? 'Customers see it and can book it' : 'Only on estimates and invoices'}
                onClick={(event) => {
                  event.stopPropagation();
                  void toggleShowOnProfile(row);
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-black transition-colors ${
                  row.show_on_profile ? 'bg-black' : 'bg-white'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full transition-transform ${
                    row.show_on_profile ? 'translate-x-5 bg-white' : 'translate-x-0.5 bg-black'
                  }`}
                />
              </button>
            );
          }
          return cellText(row, columnId) || '—';
        }}
        renderActions={(row) => (
          <button
            type="button"
            className="cursor-pointer rounded p-1 text-gray-600 hover:bg-gray-200"
            aria-label="Actions"
            onClick={(event) => {
              event.stopPropagation();
              if (openActionsId === row.id) {
                setOpenActionsId(null);
                setMenuPosition(null);
                return;
              }
              const rect = event.currentTarget.getBoundingClientRect();
              const spaceBelow = window.innerHeight - rect.bottom - 4;
              const top = spaceBelow >= ACTIONS_MENU_HEIGHT ? rect.bottom + 4 : Math.max(8, rect.top - ACTIONS_MENU_HEIGHT - 4);
              setMenuPosition({ top, left: Math.max(8, Math.min(rect.right - 140, window.innerWidth - 150)) });
              setOpenActionsId(row.id);
            }}
          >
            <MoreVertical className="h-5 w-5" />
          </button>
        )}
        bulkActions={{
          onDelete: (ids) => setBulkIds(ids),
          onEdit: (row) => {
            setEditing(row);
            setEditorOpen(true);
          },
          onCopyAsJson: (rows) => {
            void navigator.clipboard.writeText(JSON.stringify(rows, null, 2));
          },
        }}
      />

      {!loading && !editorOpen ? (
        <button
          type="button"
          onClick={openNew}
          className="md:hidden fixed bottom-[100px] right-[50px] z-50 h-12 w-12 rounded-lg bg-black border-2 border-black flex items-center justify-center cursor-pointer hover:bg-gray-800 transition-all shadow-lg"
          aria-label="New service"
        >
          <Plus className="w-6 h-6 text-white" />
        </button>
      ) : null}

      <ServiceEditor
        open={editorOpen}
        initial={editing}
        terms={terms}
        onClose={() => {
          setEditorOpen(false);
          setEditing(null);
        }}
        onTermsChange={setTerms}
        onSaved={(service) => {
          setServices((current) => {
            const index = current.findIndex((row) => row.id === service.id);
            if (index === -1) return [...current, service];
            const next = [...current];
            next[index] = service;
            return next;
          });
        }}
      />

      {openActionsId && menuPosition
        ? createPortal(
            <div className="fixed z-[100] min-w-[140px] rounded-md border border-gray-200 bg-white py-1 text-left shadow-lg" style={{ top: menuPosition.top, left: menuPosition.left }}>
              <button type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-100" onClick={() => { const row = services.find((service) => service.id === openActionsId); setOpenActionsId(null); if (row) { setEditing(row); setEditorOpen(true); } }}>Edit</button>
              <button type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-100 disabled:opacity-40" disabled={services[0]?.id === openActionsId} onClick={() => { const id = openActionsId; setOpenActionsId(null); if (id) moveService(id, -1); }}>Move up</button>
              <button type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-100 disabled:opacity-40" disabled={services[services.length - 1]?.id === openActionsId} onClick={() => { const id = openActionsId; setOpenActionsId(null); if (id) moveService(id, 1); }}>Move down</button>
              <button type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-100" onClick={() => { const row = services.find((service) => service.id === openActionsId); setOpenActionsId(null); if (row) void duplicate(row); }}>Duplicate</button>
              <button type="button" className="block w-full px-3 py-2 text-left text-sm text-red-600 hover:bg-gray-100" onClick={() => { const row = services.find((service) => service.id === openActionsId); setOpenActionsId(null); if (row) setDeleteTarget(row); }}>Delete</button>
            </div>,
            document.body
          )
        : null}

      {deleteTarget ? (
        <CatalogDeleteDialog
          title="Delete service?"
          message={`This removes ${deleteTarget.name} from your services.`}
          confirmLabel="Delete"
          deleting={deleting}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => void removeIds([deleteTarget.id])}
        />
      ) : null}
      {bulkIds && bulkIds.length > 0 ? (
        <CatalogDeleteDialog
          title="Delete services?"
          message={`Delete ${bulkIds.length} service${bulkIds.length === 1 ? '' : 's'}? This cannot be undone.`}
          confirmLabel={`Delete ${bulkIds.length}`}
          deleting={deleting}
          onCancel={() => setBulkIds(null)}
          onConfirm={() => void removeIds(bulkIds)}
        />
      ) : null}
    </div>
  );
}
