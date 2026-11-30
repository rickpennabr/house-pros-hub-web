'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from 'next-intl';
import { Check, ChevronDown, Copy, Loader2, Plus, Settings2, Trash2, X } from 'lucide-react';
import { CrmRowActionsButton, CrmRowActionsPortal, useCrmRowActions } from '@/components/crm/CrmRowActionsMenu';
import { Button } from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { ContactPropertySelect } from '@/components/crm/ContactPropertySelect';
import { contactDisplayName } from '@/lib/crm/contact-name';
import { PropertyPlanPicker } from '@/components/protrades/PropertyPlanPicker';
import { HardscapeMaterialPicker, type PickedMaterial } from '@/components/protrades/HardscapeMaterialPicker';
import { HardscapeDefaultMaterials, defaultsToMaterials, rowsMissingPrice, type DefaultPick } from '@/components/protrades/HardscapeDefaultMaterials';
import { customerServiceLines } from '@/lib/protrades/proquote-pricing';
import { defaultMaterialsFor } from '@/lib/protrades/hardscape-defaults';
import { sortHardscapeServices,
  hardscapeServiceGroup,
  HARDSCAPE_SERVICE_GROUPS,
  type HardscapeServiceGroup,
  HARDSCAPE_AREAS,
  spotDescription,
  spotRateCents,
  HARDSCAPE_KINDS,
  type HardscapeCatalogItem,
  type HardscapeKind,
  type QuoteSpot,
} from '@/lib/protrades/hardscape-quote';
import { PickerSelect } from '@/components/ui/PickerSelect';
import { UnitSelect } from '@/components/protrades/UnitSelect';
import { CustomerForm, emptyForm, type CRMCustomerFormData } from '@/components/crm/CustomerForm';

/** What was typed in the customer search, as a first and last name for the new contact. */
function newContactFromTyped(typed: string): Partial<CRMCustomerFormData> {
  const [firstName = '', ...rest] = typed.split(/\s+/).filter(Boolean);
  const lastName = rest.join(' ');
  return { ...emptyForm, firstName, lastName, displayName: [firstName, lastName].filter(Boolean).join(' ') };
}

interface CustomerOption {
  id: string;
  first_name: string;
  last_name: string;
  display_name?: string | null;
  company_name?: string | null;
}

interface PlannedSpot extends QuoteSpot {
  id: string;
  rateCents: number;
  /** Materials for this area: the pro's cost (spread into the service prices) and the project's materials list. */
  extras: PickedMaterial[];
  /** Quantity typed on each service (by id): each service is its own customer line. */
  serviceQtys: Record<string, number>;
}

/** What an area's materials and their delivery cost the pro (spread into the customer's service prices). */
const materialsCents = (spot: PlannedSpot) =>
  spot.extras.reduce((sum, m) => sum + Math.round(m.qty * (m.rateCents ?? 0)) + (m.deliveryCents ?? 0), 0);

/** Steps with a single pick (customer, area, where on it): they fold once the pro picks in a later step. */
const ONE_CHOICE_STEPS = [1, 2, 3];

const money = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const textareaClass = 'w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-sm focus:outline-none';

/** A numbered step card. Tap its title bar to fold it; folded, it shows what was picked. */
function Step({
  n,
  title,
  done,
  open,
  onToggle,
  summary,
  badge,
  totalCents,
  children,
}: {
  n: number;
  title: string;
  /** Number shown in the box when it differs from `n` (Equipment is numbered after the steps on screen). */
  badge?: number;
  done?: boolean;
  open: boolean;
  onToggle: () => void;
  /** Shown beside the title while folded (the customer, the area…). */
  summary?: string;
  /** Step total, shown in green right after the title, after a small dot (open or folded). */
  totalCents?: number;
  children: React.ReactNode;
}) {
  return (
    <section data-pq-step={n} className={`scroll-mt-24 rounded-lg border-2 border-black bg-white px-2 md:px-4 ${open ? 'space-y-3 py-4 md:py-4' : 'py-3'}`}>
      <h2 className="text-base font-semibold text-gray-900">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-2 text-left">
          <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold ${done ? 'bg-black text-white' : 'border-2 border-black'}`}>
            {done ? <Check className="h-3.5 w-3.5" /> : (badge ?? n)}
          </span>
          <span className="shrink-0">{title}</span>
          {totalCents ? (
            <>
              <span className="h-1 w-1 shrink-0 rounded-full bg-gray-400" aria-hidden />
              <span className="shrink-0 font-bold text-green-700">{money(totalCents)}</span>
            </>
          ) : null}
          {!open && summary ? <span className="min-w-0 truncate text-sm font-normal text-gray-600">· {summary}</span> : null}
          <ChevronDown className={`ml-auto h-5 w-5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
        </button>
      </h2>
      {/* Folded steps stay mounted (hidden), so reopening one does not reload it or re-run its auto steps. */}
      <div hidden={!open} className="space-y-3">{children}</div>
    </section>
  );
}

function Choice({ on, onClick, children, hint }: { on: boolean; onClick: () => void; children: React.ReactNode; hint?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`flex min-h-12 flex-col items-start justify-center rounded-lg border-2 border-black px-3 py-2 text-left text-sm font-medium ${on ? 'bg-black text-white' : 'bg-white hover:bg-gray-50'}`}
    >
      <span className="flex items-center gap-2">
        {on ? (
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-sm bg-white text-black" aria-hidden>
            <Check className="h-3 w-3" strokeWidth={3.5} />
          </span>
        ) : null}
        <span>{children}</span>
      </span>
      {hint ? <span className={`text-xs font-normal ${on ? 'text-gray-200' : 'text-gray-500'}`}>{hint}</span> : null}
    </button>
  );
}

/** A service box; once picked it shows a quantity box in the service's own unit (sq ft, LF…). */
function ServiceChoice({
  on,
  onToggle,
  name,
  hint,
  unit,
  qty,
  onQty,
  invalid = false,
}: {
  on: boolean;
  onToggle: () => void;
  name: string;
  hint: string;
  unit: string;
  qty: string;
  onQty: (value: string) => void;
  /** Quantity is required and missing: red box that says "Required". */
  invalid?: boolean;
}) {
  return (
    <div className={`flex min-h-12 flex-col rounded-lg border-2 border-black ${on ? 'bg-black text-white' : 'bg-white'}`}>
      {/* Name on one line; price and the quantity box on the row under it. */}
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={on}
        title={name}
        className={`flex w-full min-w-0 flex-col items-start rounded-lg px-3 pt-2 text-left text-sm font-medium ${on ? 'pb-1' : 'pb-2 hover:bg-gray-50'}`}
      >
        <span className="flex w-full min-w-0 items-center gap-2">
          {on ? (
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-sm bg-white text-black" aria-hidden>
            <Check className="h-3 w-3" strokeWidth={3.5} />
          </span>
        ) : null}
          <span className="truncate">{name}</span>
        </span>
        {on ? null : <span className="text-xs font-normal text-gray-500">{hint}</span>}
      </button>
      {on ? (
        <label className="flex items-center justify-between gap-2 px-3 pb-2">
          <span className="text-xs font-normal text-gray-200">{hint}</span>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            value={qty}
            onChange={(e) => onQty(e.target.value)}
            placeholder={invalid ? 'Required' : unit}
            aria-label={`${name}, how many ${unit}`}
            aria-invalid={invalid || undefined}
            style={{ height: 24, minHeight: 24, lineHeight: "22px" }}
            className={`h-6 w-16 rounded-md border-2 bg-white py-0 text-sm leading-none text-black focus:outline-none md:w-20 ${
              invalid
                ? 'border-red-600 pl-0.5 pr-0.5 placeholder:text-[10px] placeholder:font-semibold placeholder:text-red-600 md:pl-1'
                : 'border-white px-1 md:px-2'
            }`}
          />
        </label>
      ) : null}
    </div>
  );
}

/** Hardscape ProQuote: customer -> area -> sub-area -> services -> materials -> size, then a regular estimate. */
export function HardscapeProQuote() {
  const router = useRouter();
  const locale = useLocale();
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [catalog, setCatalog] = useState<HardscapeCatalogItem[]>([]);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState('');
  const [placeId, setPlaceId] = useState('');
  const [areaKey, setAreaKey] = useState('');
  const [subarea, setSubarea] = useState('');
  /** Names the pro typed for this quote, kept per house side (Front, Backyard). */
  const [extraSubareas, setExtraSubareas] = useState<Record<string, string[]>>({});
  const [areaDraft, setAreaDraft] = useState<string | null>(null);
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  // "+ New service" / "+ New equipment": added to the pro's price list and picked right away.
  const [newService, setNewService] = useState<{ kind: 'service' | 'equipment'; name: string; unit: string; rate: string; group?: HardscapeServiceGroup } | null>(null);
  /** Equipment for the whole job (dumpster, bobcat…): picked ids and how many days/loads each. */
  const [equipmentIds, setEquipmentIds] = useState<string[]>([]);
  const [equipmentQty, setEquipmentQty] = useState<Record<string, string>>({});
  const [newServiceBusy, setNewServiceBusy] = useState(false);
  const [newServiceError, setNewServiceError] = useState<string | null>(null);
  /** Quantity typed on each picked service, in that service's unit. */
  const [serviceQty, setServiceQty] = useState<Record<string, string>>({});
  const [extras, setExtras] = useState<PickedMaterial[]>([]);
  /** Each picked service brings its usual materials (base, sand, nails…); the pro taps to change them. */
  const [defaultPicks, setDefaultPicks] = useState<Record<string, DefaultPick>>({});
  const [qty, setQty] = useState('');
  const [unitPick, setUnit] = useState('sq ft');
  const [rateTyped, setRateTyped] = useState<string | null>(null);
  const [spots, setSpots] = useState<PlannedSpot[]>([]);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pricesOpen, setPricesOpen] = useState(false);
  /** Quote list: the Quote items group folds, and each Quote item folds on its own (closed ids). */
  const [quoteItemsOpen, setQuoteItemsOpen] = useState(true);
  const [closedQuoteItems, setClosedQuoteItems] = useState<string[]>([]);
  const toggleQuoteItem = (id: string) =>
    setClosedQuoteItems((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  /** "Add new customer": the full New contact form, with the Customer role already picked. */
  const [newCustomer, setNewCustomer] = useState<Partial<CRMCustomerFormData> | null>(null);
  const openNewCustomer = (typed: string) => setNewCustomer(newContactFromTyped(typed));

  useEffect(() => {
    void fetch('/api/crm/customers?pageSize=500&billable=1', { credentials: 'include' })
      .then((r) => r.json())
      .then((body: { customers?: CustomerOption[] }) => setCustomers(body.customers ?? []))
      .catch(() => setCustomers([]));
    void fetch('/api/crm/protrades/hardscape/catalog', { credentials: 'include' })
      .then((r) => r.json())
      .then((body: { items?: HardscapeCatalogItem[]; setupError?: string }) => {
        setCatalog(body.items ?? []);
        setSetupError(body.setupError ?? null);
      })
      .catch(() => setCatalog([]));
  }, []);

  const area = HARDSCAPE_AREAS.find((item) => item.key === areaKey) ?? null;
  const subareaNames = area ? [...area.subareas, ...(extraSubareas[area.key] ?? [])] : [];
  const spotName = area ? (area.subareas.length ? subarea : area.label) : '';
  const services = sortHardscapeServices(catalog.filter((item) => item.kind === 'service'));
  const pickedServices = services.filter((item) => serviceIds.includes(item.id));
  const equipmentList = catalog.filter((item) => item.kind === 'equipment');
  const pickedEquipment = equipmentList.filter((item) => equipmentIds.includes(item.id));
  /** Picked equipment with a quantity becomes its own estimate line. */
  const equipmentLines = pickedEquipment
    .map((item) => ({ item, qty: Number(equipmentQty[item.id]) || 0 }))
    .filter((row) => row.qty > 0);
  const equipmentTotal = equipmentLines.reduce((sum, row) => sum + Math.round(row.qty * row.item.rateCents), 0);
  const hasQuoteLines = spots.length > 0 || equipmentLines.length > 0;
  // Materials are a list for ordering and tracking, not priced picks: the service price covers them.
  const pickedMaterials: typeof pickedServices = [];
  const unitSet = new Set([...pickedServices, ...pickedMaterials].map((item) => item.unit));
  if (unitSet.size === 0) unitSet.add('sq ft');
  const units = [...unitSet];
  const unit = units.includes(unitPick) ? unitPick : units[0];

  // Size follows the first service quantity typed in the chosen unit, until the pro types a size.
  const autoSize = pickedServices.map((item) => (item.unit === unit ? Number(serviceQty[item.id]) || 0 : 0)).find((n) => n > 0) ?? 0;
  const size = qty !== '' ? Number(qty) || 0 : autoSize;
  const draft: QuoteSpot | null = area && spotName && pickedServices.length
    ? { area: area.label, subarea: spotName, services: pickedServices, materials: pickedMaterials, qty: size, unit }
    : null;
  // Each service bills its own quantity (or the size, when it is in the same unit and left empty).
  const suggestedTotal = pickedServices.reduce((sum, item) => {
    const own = Number(serviceQty[item.id]) || (item.unit === unit ? size : 0);
    return sum + Math.round(own * item.rateCents);
  }, 0);
  const typedAny = pickedServices.some((item) => Number(serviceQty[item.id]) > 0);
  const suggestedRate = draft ? (typedAny && size > 0 ? Math.round(suggestedTotal / size) : spotRateCents(draft)) : 0;
  const defaultRows = defaultMaterialsFor(pickedServices.map((item) => item.name));
  // The price follows the picks until the pro types their own.
  const rate = rateTyped ?? (suggestedRate ? (suggestedRate / 100).toFixed(2) : '');

  // Phones: after a single pick (customer, area, spot), slide the next step up so it is in view.
  /** Folded step cards (by step number). Moving on to a step opens it again. */
  const [foldedSteps, setFoldedSteps] = useState<number[]>([]);
  /** Furthest step opened with Next for this area (Materials = 5, Equipment = 6, Size and price = 7). */
  const [reachedStep, setReachedStep] = useState(4);
  const fold = (n: number) => ({
    open: !foldedSteps.includes(n),
    onToggle: () => setFoldedSteps((current) => (current.includes(n) ? current.filter((step) => step !== n) : [...current, n])),
  });
  /**
   * A pick in step `pickedIn` folds the one-choice steps above it (customer, area, where). The step being
   * picked in stays open, and a tap on a folded title opens it again.
   */
  const foldStepsAbove = (pickedIn: number) =>
    setFoldedSteps((current) => [...current, ...ONE_CHOICE_STEPS.filter((step) => step < pickedIn && !current.includes(step))]);
  /** Open step n after a pick in step `pickedIn` (which folds the one-choice steps above that pick). */
  const goToStep = (n: number, pickedIn?: number) => {
    if (pickedIn !== undefined) foldStepsAbove(pickedIn);
    setFoldedSteps((current) => current.filter((step) => step !== n));
    if (typeof window === 'undefined') return;
    // Phones and PC: the content moves up so the step that opened starts near the top of the screen
    // (after the folded steps above it shrink). Left alone when it already starts in the top part.
    window.setTimeout(() => {
      const el = document.querySelector(`[data-pq-step="${n}"]`);
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      if (top < 80 || top > window.innerHeight * 0.3) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
  };

  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((value) => value !== id) : [...list, id]);

  const addCustomArea = () => {
    if (!area) return;
    const name = (areaDraft ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!name) return;
    const match = subareaNames.find((item) => item.toLowerCase() === name.toLowerCase());
    if (!match) {
      setExtraSubareas((current) => ({ ...current, [area.key]: [...(current[area.key] ?? []), name] }));
    }
    setSubarea(match ?? name);
    setAreaDraft(null);
    goToStep(4, 3);
  };

  /** Next on a step: that step folds (pick shown beside its title) and the following step opens. */
  /** Next on Services was pressed with a picked service still missing its quantity. */
  const [showQtyErrors, setShowQtyErrors] = useState(false);
  const missingServiceQty = pickedServices.some((item) => !(Number(serviceQty[item.id]) > 0));
  /** Next on Materials was pressed with a ticked material still missing its price. */
  const [showPriceErrors, setShowPriceErrors] = useState(false);

  const nextStep = (from: number) => {
    setReachedStep((current) => Math.max(current, from + 1));
    setFoldedSteps((current) => (current.includes(from) ? current : [...current, from]));
    goToStep(from + 1);
  };

  const resetSpot = () => {
    setShowQtyErrors(false);
    setShowPriceErrors(false);
    setReachedStep(4);
    setAreaKey('');
    setSubarea('');
    setAreaDraft(null);
    setServiceIds([]);
    setServiceQty({});
    setExtras([]);
    setDefaultPicks({});
    setQty('');
    setRateTyped(null);
    // A fresh area: its steps start open again; the customer stays folded.
    setFoldedSteps((current) => current.filter((step) => step === 1));
  };

  const addSpot = () => {
    if (!draft) return;
    if (!(draft.qty > 0)) {
      setError(`Enter how many ${unit} for ${spotName}.`);
      return;
    }
    setError(null);
    const rateCents = Math.round((Number(rate) || 0) * 100);
    setSpots((current) => [...current, { ...draft, id: `${Date.now()}`, rateCents, serviceQtys: Object.fromEntries(draft.services.map((item) => [item.id, Number(serviceQty[item.id]) || 0])), extras: [...defaultsToMaterials(defaultRows, defaultPicks, draft.qty), ...extras] }]);
    resetSpot();
  };

  const spotWhere = (spot: PlannedSpot) => (spot.subarea === spot.area ? spot.area : `${spot.subarea} (${spot.area})`);
  const total = spots.reduce(
    (sum, spot) => sum + Math.round(spot.qty * spot.rateCents) + materialsCents(spot),
    0
  ) + equipmentTotal;

  /** Services step total: each picked service times the quantity typed on it. */
  const servicesStepCents = pickedServices.reduce((sum, item) => sum + Math.round((Number(serviceQty[item.id]) || 0) * item.rateCents), 0);

  /** Size and price, Calculated price: this area's services, materials, delivery, plus the job's equipment. */
  const breakdown = (() => {
    const areaMaterials = draft ? [...defaultsToMaterials(defaultRows, defaultPicks, size), ...extras] : [];
    const servicesCents = Math.round(size * Math.round((Number(rate) || 0) * 100));
    const materialCents = areaMaterials.reduce((sum, m) => sum + Math.round(m.qty * (m.rateCents ?? 0)), 0);
    const deliveryCents = areaMaterials.reduce((sum, m) => sum + (m.deliveryCents ?? 0), 0);
    const rows = [
      { label: 'Services', detail: pickedServices.map((item) => item.name).join(', '), cents: servicesCents },
      { label: 'Materials', detail: areaMaterials.filter((m) => m.qty > 0).map((m) => m.name).join(', '), cents: materialCents },
      ...(deliveryCents > 0
        ? [
            {
              label: 'Delivery',
              // Each delivery under it: "Type 2 base $100 · Holland $150".
              detail: areaMaterials
                .filter((m) => (m.deliveryCents ?? 0) > 0)
                .map((m) => `${m.name} ${money(m.deliveryCents ?? 0)}`)
                .join(' · '),
              cents: deliveryCents,
            },
          ]
        : []),
      ...(equipmentLines.length
        ? [{ label: 'Equipment (whole job)', detail: equipmentLines.map((row) => row.item.name).join(', '), cents: equipmentTotal }]
        : []),
    ];
    return { rows, materialCents, deliveryCents, total: rows.reduce((sum, row) => sum + row.cents, 0) };
  })();

  const create = async () => {
    if (!customerId) {
      setError('Pick a customer.');
      return;
    }
    if (!hasQuoteLines) {
      setError('Add at least one area or piece of equipment to the quote.');
      return;
    }
    // Everything on the estimate is charged: equipment needs a price (set it in Prices).
    const unpriced = equipmentLines.find((row) => !(row.item.rateCents > 0));
    if (unpriced) {
      setError(`Set a price for ${unpriced.item.name} in Prices.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const jobArea = [...new Set(spots.map((spot) => spot.subarea))].join(', ').slice(0, 80);
      const response = await fetch('/api/crm/estimates', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId,
          placeId: placeId || null,
          // The customer sees only the services; materials, delivery and equipment are spread into their prices.
          lineItems: customerServiceLines(
            spots.map((spot) => ({
              where: spotWhere(spot),
              services: spot.services.map((item) => ({
                name: item.name,
                unit: item.unit,
                qty: spot.serviceQtys[item.id] || (item.unit === spot.unit ? spot.qty : 0),
                rateCents: item.rateCents,
              })),
              workCents: Math.round(spot.qty * spot.rateCents),
              costCents: materialsCents(spot),
            })),
            equipmentTotal
          ),
          note: note.trim() || null,
          jobArea: jobArea || null,
          source: 'proquote_hardscape',
        }),
      });
      const body = (await response.json()) as { id?: string; error?: string };
      if (!response.ok || !body.id) throw new Error(body.error || 'Could not create the estimate');
      const list = spots.flatMap((spot) =>
        spot.extras.map((m) => ({
          catalogItemId: m.source === 'mine' ? null : m.catalogItemId,
          productId: m.source === 'mine' ? m.catalogItemId : null,
          name: m.name,
          brand: m.brand || null,
          options: m.options || null,
          area: spotWhere(spot),
          unit: m.unit,
          qty: m.qty,
        }))
      );
      if (list.length) {
        await fetch(`/api/crm/estimates/${body.id}/materials`, {
          method: 'PUT',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ materials: list }),
        }).catch(() => null);
      }
      // The pro's project costs: each material, its delivery, and the equipment (never shown to the customer).
      const costs = [
        ...spots.flatMap((spot) =>
          spot.extras.flatMap((m) => [
            ...(m.qty > 0 && (m.rateCents ?? 0) > 0
              ? [{ kind: 'material', name: m.brand ? `${m.name} · ${m.brand}` : m.name, detail: m.options || null, area: spotWhere(spot), unit: m.unit, qty: m.qty, unitCostCents: m.rateCents ?? 0, amountCents: Math.round(m.qty * (m.rateCents ?? 0)) }]
              : []),
            ...((m.deliveryCents ?? 0) > 0
              ? [{ kind: 'delivery', name: `Delivery: ${m.name}`, detail: null, area: spotWhere(spot), unit: 'each', qty: 1, unitCostCents: m.deliveryCents ?? 0, amountCents: m.deliveryCents ?? 0 }]
              : []),
          ])
        ),
        ...equipmentLines.map((row) => ({
          kind: 'equipment', name: row.item.name, detail: null, area: null, unit: row.item.unit, qty: row.qty,
          unitCostCents: row.item.rateCents, amountCents: Math.round(row.qty * row.item.rateCents),
        })),
      ];
      if (costs.length) {
        await fetch(`/api/crm/estimates/${body.id}/costs`, {
          method: 'PUT',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ costs }),
        }).catch(() => null);
      }
      // created=1: the estimate opens and asks whether to send it now.
      router.push(`/${locale}/crm/estimates?id=${body.id}&created=1`);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not create the estimate');
      setSaving(false);
    }
  };


  /** A saved price list comes back with new ids: keep the picked services and equipment by kind and name. */
  const keepPicks = (items: HardscapeCatalogItem[]) => {
    const remap = (kind: HardscapeKind, ids: string[], qtyById: Record<string, string>) => {
      const old = catalog.filter((item) => item.kind === kind);
      const fresh = items.filter((item) => item.kind === kind);
      const byName = (id: string) => {
        const name = old.find((item) => item.id === id)?.name;
        return name ? fresh.find((item) => item.name === name)?.id : undefined;
      };
      const nextIds = ids.map(byName).filter((id): id is string => Boolean(id));
      const nextQty = Object.fromEntries(
        Object.entries(qtyById).flatMap(([id, value]) => {
          const next = byName(id);
          return next ? [[next, value]] : [];
        })
      );
      return { nextIds, nextQty };
    };
    const svc = remap('service', serviceIds, serviceQty);
    const eq = remap('equipment', equipmentIds, equipmentQty);
    setCatalog(items);
    setServiceIds(svc.nextIds);
    setServiceQty(svc.nextQty);
    setEquipmentIds(eq.nextIds);
    setEquipmentQty(eq.nextQty);
  };

  const saveNewService = async () => {
    if (!newService || !newService.name.trim()) return;
    setNewServiceBusy(true);
    setNewServiceError(null);
    const name = newService.name.trim();
    const kind = newService.kind;
    const what = kind === 'equipment' ? 'equipment' : 'service';
    const added = {
      kind,
      name,
      unit: newService.unit.trim() || (kind === 'equipment' ? 'day' : 'sq ft'),
      rateCents: Math.round((Number(newService.rate) || 0) * 100),
      // Added from "Base preparation" or "Installation": it stays in that group.
      group: kind === 'service' ? newService.group ?? null : null,
    };
    // Saved whole, grouped by kind; the new one goes at the end of its group.
    const list = HARDSCAPE_KINDS.flatMap((group) => [
      ...catalog.filter((item) => item.kind === group),
      ...(group === kind ? [added] : []),
    ]);
    try {
      const response = await fetch('/api/crm/protrades/hardscape/catalog', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: list.map((item) => ({ kind: item.kind, name: item.name, unit: item.unit, rateCents: item.rateCents, group: item.group ?? null })) }),
      });
      const body = (await response.json()) as { items?: HardscapeCatalogItem[]; error?: string; setupError?: string };
      if (!response.ok || !body.items) throw new Error(body.error || `Could not add the ${what}`);
      setSetupError(body.setupError ?? null);
      const items = body.items;
      if (kind === 'equipment' && body.setupError) {
        keepPicks(items);
        throw new Error(body.setupError);
      }
      const saved = [...items].reverse().find((item) => item.kind === kind && item.name === name);
      keepPicks(items);
      if (saved && kind === 'service') setServiceIds((current) => [...current, saved.id]);
      if (saved && kind === 'equipment') {
        setEquipmentIds((current) => [...current, saved.id]);
        setEquipmentQty((current) => ({ ...current, [saved.id]: '1' }));
      }
      setRateTyped(null);
      setNewService(null);
    } catch (error) {
      setNewServiceError(error instanceof Error ? error.message : `Could not add the ${what}`);
    } finally {
      setNewServiceBusy(false);
    }
  };
  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 py-4 max-md:pt-0 md:p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Hardscape ProQuote</h1>
          <p className="text-sm text-gray-600">Build an estimate by tapping buttons.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setPricesOpen(true)}>
          <Settings2 className="mr-1 h-4 w-4" />
          Prices
        </Button>
      </div>

      <Step n={1} title="Customer" done={Boolean(customerId)} {...fold(1)} summary={(() => { const picked = customers.find((c) => String(c.id) === customerId); return picked ? contactDisplayName(picked) : undefined; })()}>
        <PickerSelect
          value={customerId}
          onChange={(value) => { setCustomerId(value); setPlaceId(''); }}
          placeholder={"Select customer"}
          addNewLabel="Add new customer"
          onAddNew={openNewCustomer}
          options={customers.map((customer) => ({ value: String(customer.id), label: String(contactDisplayName(customer)) }))}
        />
        {customerId ? (
          <ContactPropertySelect
            customerId={customerId}
            value={placeId}
            // Picking the house keeps the customer step open; it folds when the pro picks an area.
            onChange={(value) => { setPlaceId(value); goToStep(2, 1); }}
            variant="stacked"
          />
        ) : null}
      </Step>

      {hasQuoteLines ? (
        <section className="space-y-2 rounded-lg border-2 border-black bg-white p-4">
          <h2 className="text-base font-semibold text-gray-900">Quote</h2>
          {/* Quote items: the whole list folds, and so does each Quote item. */}
          <div className="rounded-lg border-2 border-gray-200">
            <button
              type="button"
              onClick={() => setQuoteItemsOpen((open) => !open)}
              aria-expanded={quoteItemsOpen}
              className="flex w-full items-center gap-2 p-3 text-left text-sm"
            >
              <span className="font-semibold text-gray-900">Quote items</span>
              <span className="text-gray-500">· {spots.length + equipmentLines.length}</span>
              <ChevronDown className={`ml-auto h-5 w-5 shrink-0 transition-transform ${quoteItemsOpen ? 'rotate-180' : ''}`} aria-hidden />
            </button>
            <ol className="space-y-2 px-3 pb-3" hidden={!quoteItemsOpen}>
              {spots.map((spot, index) => {
                const open = !closedQuoteItems.includes(spot.id);
                return (
                  <li key={spot.id} className="rounded-lg border-2 border-gray-200 text-sm">
                    <div className="flex items-center gap-2 p-3">
                      <button
                        type="button"
                        onClick={() => toggleQuoteItem(spot.id)}
                        aria-expanded={open}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
                        <span className="shrink-0 font-semibold">Quote item {index + 1}</span>
                        <span className="min-w-0 truncate text-gray-500">· {spotWhere(spot)}</span>
                      </button>
                      <span className="shrink-0 font-semibold">{money(Math.round(spot.qty * spot.rateCents) + materialsCents(spot))}</span>
                      <button
                        type="button"
                        onClick={() => setSpots((current) => current.filter((item) => item.id !== spot.id))}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-gray-100"
                        aria-label={`Remove quote item ${index + 1}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="px-3 pb-3 pl-9" hidden={!open}>
                      <p className="text-gray-700">{spotDescription(spot)}</p>
                      <p className="text-xs text-gray-500">{spot.qty} {spot.unit} × {money(spot.rateCents)} = {money(Math.round(spot.qty * spot.rateCents))}</p>
                      {spot.extras.length ? (
                        <ul className="mt-1 space-y-0.5 text-xs text-gray-500">
                          {spot.extras.map((m) => (
                            <li key={m.key}>
                              {m.name}
                              {m.brand ? ` · ${m.brand}` : ''}: {m.qty} {m.unit} × {money(m.rateCents ?? 0)} = {money(Math.round(m.qty * (m.rateCents ?? 0)))}
                              {m.deliveryCents ? ` + delivery ${money(m.deliveryCents)}` : ''}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </li>
                );
              })}
              {equipmentLines.map((row) => {
                const key = `equipment-${row.item.id}`;
                const open = !closedQuoteItems.includes(key);
                return (
                  <li key={key} className="rounded-lg border-2 border-gray-200 text-sm">
                    <div className="flex items-center gap-2 p-3">
                      <button
                        type="button"
                        onClick={() => toggleQuoteItem(key)}
                        aria-expanded={open}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
                        <span className="shrink-0 font-semibold">Equipment</span>
                        <span className="min-w-0 truncate text-gray-500">· {row.item.name}</span>
                      </button>
                      <span className="shrink-0 font-semibold">{money(Math.round(row.qty * row.item.rateCents))}</span>
                      <button
                        type="button"
                        onClick={() => setEquipmentIds((current) => current.filter((id) => id !== row.item.id))}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-gray-100"
                        aria-label={`Remove ${row.item.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="px-3 pb-3 pl-9 text-xs text-gray-500" hidden={!open}>
                      {row.qty} {row.item.unit} × {money(row.item.rateCents)} · for the whole job
                    </p>
                  </li>
                );
              })}
            </ol>
          </div>
          <p className="text-right text-base font-bold">Total {money(total)}</p>
        </section>
      ) : null}

      {/* Step 2 shows once a customer is picked. */}
      {customerId ? (
      <Step n={2} title={spots.length ? 'Add another area' : 'Pick one area'} done={Boolean(area)} {...fold(2)} summary={area?.label}>
        <p className="text-xs text-gray-500">Pick an area, then its services, materials and the job details.</p>
        {/* Tap the spot on the plan: walls on the back and sides, open to the street. */}
        <PropertyPlanPicker
          value={areaKey}
          onPick={(key) => {
            const item = HARDSCAPE_AREAS.find((row) => row.key === key);
            if (!item) return;
            setAreaKey(item.key);
            setSubarea('');
            setAreaDraft(null);
            goToStep(item.subareas.length ? 3 : 4, 2);
          }}
        />
      </Step>
      ) : null}

      {area && area.subareas.length ? (
        <Step n={3} title={`Where on ${area.label}`} done={Boolean(subarea)} {...fold(3)} summary={subarea || undefined}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {subareaNames.map((name) => (
              <Choice key={name} on={subarea === name} onClick={() => { setAreaDraft(null); setSubarea(name); goToStep(4, 3); }}>{name}</Choice>
            ))}
            {areaDraft === null ? (
              <button
                type="button"
                onClick={() => setAreaDraft('')}
                className="flex min-h-12 items-center justify-center gap-1 rounded-lg border-2 border-dashed border-black bg-white px-3 py-2 text-sm font-medium hover:bg-gray-50"
              >
                <Plus className="h-4 w-4" /> Add area
              </button>
            ) : (
              <form
                className="col-span-2 flex items-center gap-2 sm:col-span-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  addCustomArea();
                }}
              >
                <div className="min-w-0 flex-1">
                  <Input
                    value={areaDraft}
                    onChange={(event) => setAreaDraft(event.target.value)}
                    placeholder="Add area"
                    maxLength={80}
                    autoFocus
                    aria-label="Area name"
                  />
                </div>
                <Button type="submit" className="shrink-0" disabled={!areaDraft.trim()}>Add</Button>
                <Button type="button" variant="outline" className="shrink-0" onClick={() => setAreaDraft(null)}>Cancel</Button>
              </form>
            )}
          </div>
        </Step>
      ) : null}

      {spotName ? (
        <Step n={4} title={`Services on ${spotName}`} done={pickedServices.length > 0} {...fold(4)} summary={pickedServices.map((item) => item.name).join(', ') || undefined} totalCents={servicesStepCents}>
          {HARDSCAPE_SERVICE_GROUPS.map((group) => {
            const groupServices = services.filter((item) => hardscapeServiceGroup(item) === group.key);

            return (
              <div key={group.key} className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">{group.label}</h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {groupServices.map((item) => (
                    <ServiceChoice
                      key={item.id}
                      on={serviceIds.includes(item.id)}
                      onToggle={() => {
                        foldStepsAbove(4);
                        setServiceIds((list) => toggle(list, item.id));
                        setRateTyped(null);
                      }}
                      name={item.name}
                      hint={`${money(item.rateCents)} / ${item.unit}`}
                      unit={item.unit}
                      qty={serviceQty[item.id] ?? ''}
                      onQty={(value) => {
                        setServiceQty((current) => ({ ...current, [item.id]: value }));
                        setRateTyped(null);
                      }}
                      invalid={showQtyErrors && serviceIds.includes(item.id) && !(Number(serviceQty[item.id]) > 0)}
                    />
                  ))}
                  {/* Each group adds its own: a new service stays where it was added. */}
                  <button
                    type="button"
                    onClick={() => {
                      setNewServiceError(null);
                      setNewService({ kind: 'service', name: '', unit: 'sq ft', rate: '', group: group.key });
                    }}
                    className="flex min-h-12 items-center justify-center gap-1 rounded-lg border-2 border-dashed border-black bg-white px-3 py-2 text-sm font-medium hover:bg-gray-50"
                  >
                    <Plus className="h-4 w-4" /> New service
                  </button>
                </div>
              </div>
            );
          })}
          {pickedServices.length ? (
            <div className="flex items-center justify-end gap-3">
              {showQtyErrors && missingServiceQty ? (
                <p className="text-sm font-medium text-red-600" role="alert">Enter how many for each picked service.</p>
              ) : null}
              <Button
                onClick={() => {
                  // Every picked service needs its quantity before moving on.
                  if (missingServiceQty) {
                    setShowQtyErrors(true);
                    return;
                  }
                  setShowQtyErrors(false);
                  nextStep(4);
                }}
              >
                Next
              </Button>
            </div>
          ) : null}
        </Step>
      ) : null}

      {/* One step at a time: Next on Services opens Materials, Next on Materials opens Equipment, Next on Equipment opens Size and price. */}
      {spotName && pickedServices.length && reachedStep >= 5 ? (
        <Step n={5} title="Materials list" done={extras.length > 0} {...fold(5)} summary={extras.length ? `${extras.length} picked` : undefined} totalCents={breakdown.materialCents + breakdown.deliveryCents}>
          <p className="text-xs text-gray-500">
            Charged on the estimate, each material on its own line. The list also goes to the project, so your team can
            order, track deliveries and compare estimated vs used.
          </p>
          <HardscapeDefaultMaterials rows={defaultRows} picks={defaultPicks} onChange={setDefaultPicks} size={size} showPriceErrors={showPriceErrors} />
          <HardscapeMaterialPicker picked={extras} onChange={setExtras} />
          <div className="flex items-center justify-end gap-3">
            {showPriceErrors && rowsMissingPrice(defaultRows, defaultPicks).length ? (
              <p className="text-sm font-medium text-red-600" role="alert">Enter a price (and delivery charge, when on) for each material.</p>
            ) : null}
            <Button
              onClick={() => {
                // Every ticked material needs a price: it is charged on the estimate.
                if (rowsMissingPrice(defaultRows, defaultPicks).length) {
                  setShowPriceErrors(true);
                  return;
                }
                setShowPriceErrors(false);
                nextStep(5);
              }}
            >
              Next
            </Button>
          </div>
        </Step>
      ) : null}

      {/*
        Step 6, after Materials (opens with Next there). Equipment is for the whole job, not one area: each
        piece is its own estimate line, picked once and kept while more areas are added.
      */}
      {spotName && pickedServices.length && reachedStep >= 6 ? (
        <Step
          n={6}
          title="Equipment"
          done={equipmentLines.length > 0}
          {...fold(6)}
          summary={equipmentLines.map((row) => row.item.name).join(', ') || undefined}
          totalCents={equipmentTotal}
        >
          <p className="text-xs text-gray-500">Dumpster, bobcat, stump grinder… Tap what the job needs and enter how many days, loads or units.</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {equipmentList.map((item) => (
              <ServiceChoice
                key={item.id}
                on={equipmentIds.includes(item.id)}
                onToggle={() => {
                  const picking = !equipmentIds.includes(item.id);
                  foldStepsAbove(6);
                  setEquipmentIds((list) => toggle(list, item.id));
                  if (picking && !equipmentQty[item.id]) setEquipmentQty((current) => ({ ...current, [item.id]: '1' }));
                }}
                name={item.name}
                hint={`${money(item.rateCents)} / ${item.unit}`}
                unit={item.unit}
                qty={equipmentQty[item.id] ?? ''}
                onQty={(value) => setEquipmentQty((current) => ({ ...current, [item.id]: value }))}
              />
            ))}
            <button
              type="button"
              onClick={() => {
                setNewServiceError(null);
                setNewService({ kind: 'equipment', name: '', unit: 'day', rate: '' });
              }}
              className="flex min-h-12 items-center justify-center gap-1 rounded-lg border-2 border-dashed border-black bg-white px-3 py-2 text-sm font-medium hover:bg-gray-50"
            >
              <Plus className="h-4 w-4" /> New equipment
            </button>
          </div>
          <div className="flex justify-end">
            <Button onClick={() => nextStep(6)}>Next</Button>
          </div>
        </Step>
      ) : null}

      {draft && reachedStep >= 7 ? (
        <Step n={7} title="Size and price" {...fold(7)} totalCents={breakdown.total}>
          <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-800">{spotDescription(draft)}</p>
          <h3 className="text-sm font-semibold text-gray-900">Size and service price</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <FormField label="Size" required>
              <Input type="number" inputMode="decimal" min={0} value={qty !== '' ? qty : autoSize ? String(autoSize) : ''} onChange={(e) => setQty(e.target.value)} placeholder="0" />
            </FormField>
            <FormField label="Unit">
              <Select value={unit} onChange={(e) => setUnit(e.target.value)}>
                {units.map((value) => <option key={value} value={value}>{value}</option>)}
              </Select>
            </FormField>
            <FormField label={`Price per ${unit} ($)`}>
              <Input
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={rate}
                onChange={(e) => setRateTyped(e.target.value)}
              />
            </FormField>
          </div>
          <p className="text-xs text-gray-500">The price adds up each service times its quantity, spread over the size. Change it if this job is different.</p>

          {/* Second section: what this area comes to, from the services, materials, delivery and equipment. */}
          <section className="space-y-2 rounded-lg border border-gray-200 p-3">
            <h3 className="text-sm font-semibold text-gray-900">Calculated price</h3>
            <dl className="space-y-1 text-sm">
              {breakdown.rows.map((row) => (
                <div key={row.label} className="flex items-start justify-between gap-3">
                  <dt className="min-w-0 text-gray-700">
                    {row.label}
                    {row.detail ? <span className="block text-xs text-gray-500">{row.detail}</span> : null}
                  </dt>
                  <dd className="shrink-0 font-medium text-gray-900">{money(row.cents)}</dd>
                </div>
              ))}
              <div className="flex items-center justify-between gap-3 border-t border-gray-200 pt-2 text-base font-bold">
                <dt>Total for {spotName}</dt>
                <dd>{money(breakdown.total)}</dd>
              </div>
              {size > 0 ? (
                <p className="text-right text-xs text-gray-500">
                  {money(Math.round(breakdown.total / size))} per {unit} all in
                </p>
              ) : null}
            </dl>
            {equipmentLines.length ? (
              <p className="text-xs text-gray-500">Equipment is for the whole job: it goes on the estimate once, not per area.</p>
            ) : null}
          </section>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={resetSpot}>Clear</Button>
            <Button onClick={addSpot}>
              <Plus className="mr-1 h-4 w-4" />
              Add to quote
            </Button>
          </div>
        </Step>
      ) : null}

      {/* Notes come last: only once the quote has a customer and at least one area or equipment added. */}
      {customerId && hasQuoteLines ? (
        <section className="space-y-3 rounded-lg border-2 border-black bg-white p-4">
          <h2 className="text-base font-semibold text-gray-900">Notes</h2>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} maxLength={5000} className={textareaClass} placeholder="Shown at the end of the estimate" />
        </section>
      ) : null}

      {error ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}

      <div className="flex justify-end">
        <Button onClick={() => void create()} disabled={saving || !hasQuoteLines || !customerId}>
          {saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
          Create estimate
        </Button>
      </div>

      <Modal
        isOpen={newService !== null}
        onClose={() => (newServiceBusy ? undefined : setNewService(null))}
        title={
          newService?.kind === 'equipment'
            ? 'New equipment'
            : newService?.group === 'prep'
              ? 'New base preparation service'
              : newService?.group === 'install'
                ? 'New installation service'
                : 'New service'
        }
        showHeader
        maxWidth="md"
        contentClassName="p-4"
      >
        {newService ? (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              void saveNewService();
            }}
          >
            <p className="text-sm text-gray-600">
              {newService.kind === 'equipment'
                ? 'Added to your Hardscape prices and picked for this job. Change it later in Prices.'
                : 'Added to your Hardscape prices and picked for this area. Change it later in Prices.'}
            </p>
            <FormField label={newService.kind === 'equipment' ? 'Equipment' : 'Service'}>
              <Input
                value={newService.name}
                onChange={(e) => setNewService({ ...newService, name: e.target.value })}
                placeholder={newService.kind === 'equipment' ? 'Trencher, forklift, water truck…' : 'Paver steps, fire pit…'}
                maxLength={120}
                required
                autoFocus
              />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Unit">
                <UnitSelect
                  value={newService.unit}
                  onChange={(unit) => setNewService({ ...newService, unit })}
                  units={newService.kind === 'equipment' ? ['day', 'hour', 'week', 'each', 'load'] : ['sq ft', 'LF', 'each', 'yd', 'ton', 'hour', 'job']}
                  extraUnits={catalog.filter((item) => item.kind === newService.kind).map((item) => item.unit)}
                />
              </FormField>
              <FormField label="Price per unit ($)" required={newService.kind === 'equipment'}>
                <Input type="number" inputMode="decimal" min={0} step="0.01" value={newService.rate} onChange={(e) => setNewService({ ...newService, rate: e.target.value })} placeholder="0.00" />
              </FormField>
            </div>
            {newServiceError ? <p className="text-sm text-red-600">{newServiceError}</p> : null}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setNewService(null)} disabled={newServiceBusy}>Cancel</Button>
              <Button
                type="submit"
                disabled={newServiceBusy || !newService.name.trim() || (newService.kind === 'equipment' && !(Number(newService.rate) > 0))}
              >
                {newServiceBusy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Plus className="mr-1 h-4 w-4" />}
                {newService.kind === 'equipment' ? 'Add equipment' : 'Add service'}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      {newCustomer ? (
        <Modal isOpen onClose={() => setNewCustomer(null)} title="New customer" showHeader maxWidth="6xl" preventCloseOnOverlayClick contentClassName="p-2 md:p-4">
          <CustomerForm
            inModal
            mode="add"
            initial={newCustomer}
            lockedRoleSlug="customer"
            onCancel={() => setNewCustomer(null)}
            onSuccess={(created) => {
              setNewCustomer(null);
              if (!created) return;
              const [firstName = '', ...rest] = created.name.split(/\s+/);
              setCustomers((current) => [
                { id: created.id, first_name: firstName, last_name: rest.join(' '), display_name: created.name },
                ...current.filter((c) => String(c.id) !== created.id),
              ]);
              setCustomerId(created.id);
              setPlaceId('');
              goToStep(2, 1);
            }}
          />
        </Modal>
      ) : null}

      {pricesOpen ? (
        <HardscapePrices
          items={catalog}
          setupError={setupError}
          onClose={() => setPricesOpen(false)}
          onSaved={(items) => {
            keepPicks(items);
            setRateTyped(null);
            setPricesOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

/** The pro's hardscape price list (saved in pro_crm_hardscape_catalog). */
function HardscapePrices({
  items,
  setupError,
  onClose,
  onSaved,
}: {
  items: HardscapeCatalogItem[];
  setupError: string | null;
  onClose: () => void;
  onSaved: (items: HardscapeCatalogItem[]) => void;
}) {
  const [rows, setRows] = useState(() => items.map((item) => ({ ...item, rate: (item.rateCents / 100).toFixed(2) })));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(setupError);

  const update = (id: string, patch: Partial<(typeof rows)[number]>) =>
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  const add = (kind: HardscapeKind) =>
    setRows((current) => [...current, { id: `new-${Date.now()}`, kind, name: '', unit: kind === 'equipment' ? 'day' : 'sq ft', rateCents: 0, rate: '' }]);
  // ⋮ menu per row: duplicate (copy right under it) or delete.
  const rowActions = useCrmRowActions();
  const duplicate = (id: string) =>
    setRows((current) => {
      const at = current.findIndex((row) => row.id === id);
      if (at < 0) return current;
      const copy = { ...current[at], id: `new-${Date.now()}`, name: `${current[at].name} (copy)`.slice(0, 120) };
      return [...current.slice(0, at + 1), copy, ...current.slice(at + 1)];
    });
  const remove = (id: string) => setRows((current) => current.filter((item) => item.id !== id));

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch('/api/crm/protrades/hardscape/catalog', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: HARDSCAPE_KINDS.flatMap((kind) => rows.filter((row) => row.kind === kind))
            .filter((row) => row.name.trim())
            .map((row) => ({ kind: row.kind, name: row.name.trim(), unit: row.unit.trim() || 'sq ft', rateCents: Math.round((Number(row.rate) || 0) * 100), group: row.group ?? null })),
        }),
      });
      const body = (await response.json()) as { items?: HardscapeCatalogItem[]; error?: string };
      if (!response.ok || !body.items) throw new Error(body.error || 'Could not save prices');
      onSaved(body.items);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save prices');
      setSaving(false);
    }
  };

  const group = (kind: HardscapeKind, label: string) => (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{label}</h3>
        <Button variant="outline" size="sm" onClick={() => add(kind)}>
          <Plus className="mr-1 h-4 w-4" />
          Add
        </Button>
      </div>
      {/* Column names over the rows. */}
      <div className="grid grid-cols-[minmax(0,1fr)_2.9rem_3.3rem_auto] items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
        <span>Description</span>
        <span className="text-center">Unit</span>
        <span className="text-center">Price</span>
        <span className="w-7" aria-hidden />
      </div>
      {rows.filter((row) => row.kind === kind).map((row) => (
        <div key={row.id} className="grid grid-cols-[minmax(0,1fr)_2.9rem_3.3rem_auto] items-center gap-2">
          <Input value={row.name} onChange={(e) => update(row.id, { name: e.target.value })} placeholder="Description" maxLength={120} aria-label="Description" />
          <Input value={row.unit} onChange={(e) => update(row.id, { unit: e.target.value })} placeholder="sq ft" maxLength={40} aria-label="Unit" className="px-1 text-center" />
          <Input type="number" inputMode="decimal" min={0} step="0.01" value={row.rate} onChange={(e) => update(row.id, { rate: e.target.value })} placeholder="$" aria-label="Price per unit" className="px-1 text-center" />
          <CrmRowActionsButton rowId={row.id} openId={rowActions.openId} onToggle={rowActions.toggle} />
        </div>
      ))}
    </div>
  );

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-black/40 sm:items-center">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-t-lg bg-white sm:rounded-lg">
        <div className="flex items-center justify-between border-b-2 border-black p-4">
          <div>
            <h2 className="text-lg font-bold">Hardscape prices</h2>
            <p className="text-xs text-gray-600">Description, unit and price per unit. ProQuote adds these up for each area.</p>
          </div>
          <button type="button" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-gray-100" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-6 overflow-y-auto p-4">
          {group('service', 'Services')}
          {group('material', 'Materials')}
          {group('equipment', 'Equipment')}
        </div>
        {error ? <p className="mx-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
        <div className="flex justify-end gap-2 p-4">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
            Save prices
          </Button>
        </div>
      </div>
      <CrmRowActionsPortal openId={rowActions.openId} position={rowActions.position} menuRef={rowActions.menuRef} zClassName="z-[120]">
        <button
          type="button"
          className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm hover:bg-gray-100"
          onClick={() => {
            if (rowActions.openId) duplicate(rowActions.openId);
            rowActions.close();
          }}
        >
          <Copy className="h-3.5 w-3.5" /> Duplicate
        </button>
        <button
          type="button"
          className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm text-red-600 hover:bg-gray-100"
          onClick={() => {
            if (rowActions.openId) remove(rowActions.openId);
            rowActions.close();
          }}
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete
        </button>
      </CrmRowActionsPortal>
    </div>
  );
}
