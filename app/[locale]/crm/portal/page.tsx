'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { PortalPropertyHistory, type PropertyHistory } from '@/components/crm/PortalPropertyHistory';
import { FormField } from '@/components/ui/FormField';
import { Bell, Building, Building2, Home, Send, User, Users } from 'lucide-react';
import { contactDisplayName } from '@/lib/crm/contact-name';
import { PortalNewActivity, type PortalActivityTab } from '@/components/crm/PortalNewActivity';
import { HubCustomerImport } from '@/components/crm/HubCustomerImport';
import { TypingSearchInput } from '@/components/common/TypingSearchInput';
import { PickerSelect } from '@/components/ui/PickerSelect';
import ViewToggle from '@/components/pageslayout/ViewToggle';
import Modal from '@/components/ui/Modal';
import { CustomerForm, emptyForm } from '@/components/crm/CustomerForm';
import { PortalCustomersView } from '@/components/crm/PortalCustomersView';
import { SendFilesModal } from '@/components/crm/SendFilesModal';
import { Button } from '@/components/ui/Button';
import { CrmStatCards, type CrmStatCard } from '@/components/crm/CrmStatCards';

interface CustomerRow {
  id: string;
  first_name: string;
  last_name: string;
  display_name?: string | null;
  company_name: string | null;
  email: string | null;
  street_address: string | null;
  city: string | null;
  portal_kind: 'house' | 'business' | 'building' | null;
  portal_user_id: string | null;
}

/**
 * Read-only record of what was done for a customer, one property at a time: charges, invoices,
 * estimates, maintenance, projects and files. Records are added in their own CRM pages.
 */
export default function CustomerPortalPage() {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [customerQuery, setCustomerQuery] = useState('');
  const [customerListOpen, setCustomerListOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locale = (useParams()?.locale as string) || 'en';
  /** Feed (recent activity and a customer's history) is the default; Table and Map list the customers. */
  const [portalView, setPortalView] = useState<'feed' | 'list' | 'table' | 'map'>('feed');
  /** The New customer modal (same as ProQuote's), opened from Add on the bar. */
  const [addingCustomer, setAddingCustomer] = useState(false);
  /** The property picked for this customer; empty is their default house. */
  const [placeId, setPlaceId] = useState('');
  /** Tab the customer opens on: from New activity (or ?tab=), else Timeline. */
  const [startTab, setStartTab] = useState<PortalActivityTab | undefined>(() => {
    if (typeof window === 'undefined') return undefined;
    const tab = new URLSearchParams(window.location.search).get('tab');
    return tab === 'estimates' || tab === 'invoices' || tab === 'timeline' ? tab : undefined;
  });
  const [history, setHistory] = useState<{ key: string; data: PropertyHistory } | null>(null);
  /** Send files (email drawings, plans, permits); bumping reload refreshes the property after a send. */
  const [sendingFiles, setSendingFiles] = useState(false);
  const [reload, setReload] = useState(0);

  const load = useCallback(async () => {
    const res = await fetch('/api/crm/portal', { credentials: 'include' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not load the portal');
    setCustomers(data.customers ?? []);
    // ?customerId= from a contact's "Go to portal" opens on that customer.
    const requested = new URLSearchParams(window.location.search).get('customerId');
    const list: CustomerRow[] = data.customers ?? [];
    const fromLink = requested && list.some((row) => row.id === requested) ? requested : '';
    setCustomerId((current) => current || fromLink);
  }, []);

  useEffect(() => {
    load().catch((err) => setError(err instanceof Error ? err.message : 'Could not load the portal'));
  }, [load]);

  useEffect(() => {
    if (!customerId) return;
    let cancelled = false;
    const key = `${customerId}:${placeId}`;
    const query = new URLSearchParams({ customerId });
    if (placeId) query.set('placeId', placeId);
    fetch(`/api/crm/portal/property?${query}`, { credentials: 'include' })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not load this property');
        if (!cancelled) setHistory({ key, data });
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load this property');
      });
    return () => {
      cancelled = true;
    };
  }, [customerId, placeId, reload]);

  /** New activity: open that customer on the tab the activity belongs to (the link keeps it on refresh). */
  const openFromActivity = (id: string, tab: PortalActivityTab) => {
    setStartTab(tab);
    pickCustomer(id);
    window.history.replaceState(null, '', `${window.location.pathname}?customerId=${id}&tab=${tab}`);
  };

  const pickCustomer = (id: string) => {
    setCustomerId(id);
    setPlaceId('');
    setCustomerQuery('');
    setCustomerListOpen(false);
  };

  /** Clearing the search goes back to New activity. */
  const clearCustomer = () => {
    setCustomerId('');
    setPlaceId('');
    setCustomerQuery('');
    setHistory(null);
    setStartTab(undefined);
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
  };

  const customer = customers.find((row) => row.id === customerId) ?? null;
  const customerLabel = (row: CustomerRow) => `${contactDisplayName(row)}${row.company_name && row.company_name !== contactDisplayName(row) ? ` · ${row.company_name}` : ''}`;
  const words = customerQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = customers.filter((row) => {
    if (!words.length) return true;
    const text = [contactDisplayName(row), row.company_name, row.email, row.street_address, row.city].filter(Boolean).join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const propertyData = history?.key === `${customerId}:${placeId}` ? history.data : null;
  // Keep the picker steady while another property of the same customer loads.
  const properties = history?.key.startsWith(`${customerId}:`) ? history.data.properties : [];
  const property =
    properties.find((row) => row.id === placeId) ?? properties.find((row) => row.isDefault) ?? properties[0] ?? null;

  const linked = customers.filter((row) => row.portal_user_id).length;
  const waiting = customers.filter((row) => !row.portal_user_id && row.email).length;
  const noEmail = customers.filter((row) => !row.portal_user_id && !row.email).length;
  const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  const statCards: CrmStatCard[] = [
    { key: 'customers', label: 'Clients', value: String(customers.length), sub: 'With the Customer role' },
    { key: 'linked', label: 'Linked', value: String(linked), sub: plural(linked, 'uses their account', 'use their account') },
    { key: 'waiting', label: 'Waiting to sign in', value: String(waiting), sub: 'Have an email on file' },
    { key: 'no_email', label: 'No email', value: String(noEmail), sub: 'Add one to invite them', alert: noEmail > 0 },
  ];

  return (
    <div className="flex w-full max-w-4xl flex-col gap-2 p-0 md:mx-auto md:gap-4 md:p-6">
      {/* No page title: the menu tab already says Client portal. PC keeps the one-line description. */}
      <div className="hidden md:block">
        <p className="text-sm text-gray-700">
          Everything done for a client, one property at a time: charges, invoices, estimates, maintenance, projects
          and files.
        </p>
      </div>
      {/* Phones: stats come first (folded), like every CRM list. PC: under the title. */}
      <div className="max-md:order-first">
        <CrmStatCards cards={statCards} title="Client Stats" />
      </div>
      {/* Recent and Clients as tabs, the same buttons as a client's Timeline tabs. Table and Map are on the bottom bar. */}
      <div className="min-w-0 overflow-x-auto" role="tablist" aria-label="Client portal views">
        <div className="flex h-10 w-max items-center gap-2">
          {([
            { id: 'feed', label: 'Recent', icon: Bell, count: 0 },
            { id: 'list', label: 'Clients', icon: Users, count: customers.length },
          ] as const).map((item) => {
            // Clients stays lit on the Table and Map views too: they are the client list in another form.
            const selected = item.id === 'feed' ? portalView === 'feed' && !customer : portalView !== 'feed';
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  if (item.id === 'feed' && customer) clearCustomer();
                  setPortalView(item.id);
                }}
                className={`group flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg border-2 px-2.5 text-sm font-medium transition-all duration-300 md:gap-2 md:px-3 ${
                  selected ? 'border-black bg-black text-white' : 'border-transparent bg-transparent text-black hover:border-gray-400'
                }`}
              >
                <Icon className="h-[1.125rem] w-[1.125rem] text-red-500" />
                <span className="whitespace-nowrap">{item.label}</span>
                {item.count > 0 ? (
                  <span className={`rounded-md px-1.5 text-xs font-semibold ${selected ? 'bg-white text-black' : 'bg-gray-100 text-gray-700'}`}>{item.count}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      {portalView !== 'feed' ? (
        <PortalCustomersView
          view={portalView}
          onOpen={(id) => {
            setPortalView('feed');
            setStartTab(undefined);
            pickCustomer(id);
          }}
        />
      ) : (
      <>

      <FormField
        labelClassName="max-md:hidden"
        label={
          <span className="inline-flex items-center gap-1.5">
            <User className="h-4 w-4 text-red-600" aria-hidden />
            Client
          </span>
        }
      >
        {/* Search, then pick: the list opens under the bar and narrows as you type. */}
        <div className="relative">
          <TypingSearchInput
            value={customerListOpen || !customer ? customerQuery : customerLabel(customer)}
            onChange={(value) => {
              setCustomerQuery(value);
              setCustomerListOpen(true);
              if (!value && !customerListOpen) clearCustomer();
            }}
            onFocus={() => {
              setCustomerQuery('');
              setCustomerListOpen(true);
            }}
            onBlur={() => setTimeout(() => setCustomerListOpen(false), 150)}
            placeholder={customers.length ? 'Search clients by name, company or address' : 'No clients yet'}
            clearLabel="Clear client"
          />
          {customerListOpen ? (
            <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-80 overflow-y-auto rounded-lg border-2 border-black bg-white shadow-lg">
              {matches.length === 0 ? (
                <p className="p-3 text-sm text-gray-500">No client matches “{customerQuery.trim()}”.</p>
              ) : (
                matches.slice(0, 100).map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => { setStartTab(undefined); pickCustomer(row.id); }}
                    className={`block w-full border-b border-gray-100 px-3 py-2 text-left last:border-0 hover:bg-gray-50 ${row.id === customerId ? 'bg-gray-100' : ''}`}
                  >
                    <span className="block truncate text-sm font-medium text-gray-900">{customerLabel(row)}</span>
                    <span className="block truncate text-xs text-gray-500">
                      {[row.street_address, row.city, row.email].filter(Boolean).join(' · ') || ' '}
                    </span>
                  </button>
                ))
              )}
            </div>
          ) : null}
        </div>
        {customer ? (
          <button type="button" onClick={clearCustomer} className="mt-1 text-xs font-medium text-gray-600 underline">
            Back to new activity
          </button>
        ) : null}
        <HubCustomerImport
          onImported={async (imported) => {
            try {
              await load();
              setStartTab(undefined);
              pickCustomer(imported.id);
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Could not refresh customers');
            }
          }}
        />
      </FormField>

      {!customer ? <PortalNewActivity onOpen={openFromActivity} /> : null}

      {customer && properties.length > 1 ? (
        <FormField
          label={
            <span className="inline-flex items-center gap-1.5">
              <Home className="h-4 w-4 text-red-600" aria-hidden />
              {`Property (${properties.length})`}
            </span>
          }
        >
          <PickerSelect
            value={property?.id ?? ''}
            onChange={(value) => setPlaceId(value)}
            options={properties.map((row) => ({ value: String(row.id), label: `${row.name}${[row.street, row.city].filter(Boolean).length ? ` · ${[row.street, row.city].filter(Boolean).join(', ')}` : ''}${row.isDefault ? ' (default)' : ''}` }))}
          />
        </FormField>
      ) : null}

      {customer ? (
        <div className="flex items-center gap-3">
          {/* Same header as the customer's My Places page: kind tile, name, address. */}
          <span className="flex h-[77px] w-[77px] shrink-0 items-center justify-center rounded-xl border-2 border-black bg-gray-50 text-red-600 md:h-28 md:w-28">
            {(property?.kind ?? customer.portal_kind) === 'business' ? (
              <Building2 className="h-8 w-8" aria-hidden />
            ) : (property?.kind ?? customer.portal_kind) === 'building' ? (
              <Building className="h-8 w-8" aria-hidden />
            ) : (
              <Home className="h-8 w-8" aria-hidden />
            )}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="hidden text-xs uppercase tracking-wide text-gray-500 md:block">
              {contactDisplayName(customer)}
              {customer.company_name ? ` · ${customer.company_name}` : ''}
            </p>
            <h2 className="text-[18.4px] font-semibold leading-tight md:text-2xl">
              {property?.name || contactDisplayName(customer)}
            </h2>
            {(() => {
              const street = (property ? property.street : customer.street_address)?.trim() || '';
              const locality = property
                ? [property.city, property.state, property.zipCode].filter(Boolean).join(', ')
                : customer.city?.trim() || '';
              return street || locality ? (
                <p className="text-sm text-gray-700">
                  {street ? <span className="block">{street}</span> : null}
                  {locality ? <span className="block">{locality}</span> : null}
                </p>
              ) : (
                <p className="text-sm text-gray-700">No street on this client yet.</p>
              );
            })()}
            <p className="mt-1 text-xs text-gray-500">
              {customer.email ? customer.email : 'No email on this client.'}
              {customer.portal_user_id ? ' · Linked to their account' : ' · Waiting for them to sign in with that email'}
            </p>
          </div>
        </div>
      ) : null}

      {customer ? (
        // Action row under the client, aligned right (like the button under a search bar).
        <div className="flex justify-end">
          <Button type="button" variant="outline" size="sm" onClick={() => setSendingFiles(true)}>
            <Send className="mr-1 h-4 w-4 text-red-600" aria-hidden /> Send files
          </Button>
        </div>
      ) : null}
      {customer && sendingFiles ? (
        <SendFilesModal
          open
          onClose={() => setSendingFiles(false)}
          client={{
            id: customer.id,
            name: contactDisplayName(customer),
            firstName: customer.first_name,
            email: customer.email,
            address: (property ? property.street : customer.street_address)?.trim() || null,
            project: propertyData?.projects.find((row) => row.status === 'in_progress')?.name ?? propertyData?.projects[0]?.name ?? null,
          }}
          documents={(propertyData?.documents ?? []).map((row) => ({ id: row.id, title: row.title, kind: row.kind }))}
          onSent={() => setReload((count) => count + 1)}
        />
      ) : null}

      {customer && propertyData ? <PortalPropertyHistory key={`${customerId}:${startTab ?? ''}`} data={propertyData} locale={locale} customerId={customerId} initialTab={startTab} /> : null}
      </>
      )}

      {/* Phone bar (and PC bar): Feed, Table, Map | Home in the center | Add customer. */}
      <ViewToggle
        currentView={portalView}
        onViewChange={(view) => {
          if (view === 'list' || view === 'table' || view === 'map') setPortalView(view);
        }}
        views={['list', 'table', 'map']}
        hideBackgroundToggle
        centerHome
        onAdd={() => setAddingCustomer(true)}
        addOpen={addingCustomer}
        addLabel="Add client"
      />

      {addingCustomer ? (
        <Modal
          isOpen
          onClose={() => setAddingCustomer(false)}
          title="New client"
          showHeader
          maxWidth="6xl"
          preventCloseOnOverlayClick
          contentClassName="p-2 md:p-4"
        >
          <CustomerForm
            inModal
            mode="add"
            initial={emptyForm}
            lockedRoleSlug="customer"
            onCancel={() => setAddingCustomer(false)}
            onSuccess={async (created) => {
              setAddingCustomer(false);
              if (!created) return;
              // Show the new customer's portal: reload the list so they are in it, then open them.
              try {
                await load();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Could not refresh customers');
              }
              setPortalView('feed');
              setStartTab(undefined);
              pickCustomer(created.id);
            }}
          />
        </Modal>
      ) : null}
    </div>
  );
}
