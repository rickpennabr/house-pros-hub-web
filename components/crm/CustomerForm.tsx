'use client';

import { useState, useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { User, MapPin, FileText, CreditCard } from 'lucide-react';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import Accordion from '@/components/ui/Accordion';
import { useSingleOpenAccordion } from '@/hooks/useSingleOpenAccordion';
import AddressAutocomplete, { type AddressData } from '@/components/AddressAutocomplete';
import { formatPhoneNumber } from '@/lib/utils/phoneFormat';
import { validateCustomerEmail, validateCustomerPhone } from '@/lib/schemas/crm';
import { Select } from '@/components/ui/Select';
import { PAYMENT_TERM_OPTIONS } from '@/lib/invoices/invoice-brand';
import { ContactRolesField } from '@/components/crm/ContactRolesField';
import { DOCUMENT_FORM_LAYOUT } from '@/lib/constants/documentFormLayout';
import { ContactAttachments, uploadContactAttachments } from '@/components/crm/ContactAttachments';
import { ContactPropertiesEditor, PropertyKindPicker, saveDraftProperties, type PropertyDraft } from '@/components/crm/ContactPropertiesEditor';
import { CONTACT_ADDRESS_NAME } from '@/lib/places/contact-address';
import { autoNickname, nextNickname } from '@/lib/places/auto-nickname';
import { combinedPersonName } from '@/lib/crm/contact-name';

/** Labor cost field to cents: empty clears it. */
function laborCostCents(value: string | undefined): number | null {
  const dollars = Number(value ?? '');
  return !value || value.trim() === '' || !Number.isFinite(dollars) || dollars < 0 ? null : Math.round(dollars * 100);
}

export type CRMCustomerFormData = {
  displayId: string;
  firstName: string;
  lastName: string;
  companyName: string;
  displayName: string;
  email: string;
  phone: string;
  mobileNumber: string;
  website: string;
  addressSearch: string;
  addressNickname: string;
  addressKind: 'house' | 'business' | 'building';
  streetAddress: string;
  apartment: string;
  city: string;
  state: string;
  zipCode: string;
  billingStreet1: string;
  billingStreet2: string;
  billingCity: string;
  billingState: string;
  billingZipCode: string;
  billingCountry: string;
  shippingSameAsBilling: boolean;
  shippingStreet1: string;
  shippingStreet2: string;
  shippingCity: string;
  shippingState: string;
  shippingZipCode: string;
  shippingCountry: string;
  notes: string;
  primaryPaymentMethod: string;
  paymentTerms: string;
  /** Accounts payable email: invoices go here when set. */
  billingEmail?: string;
  /** Subcontractors: the date their W-9 came in, and the last 4 of its tax ID (never the full number). */
  w9ReceivedAt?: string;
  taxIdLast4?: string;
  invoiceLanguage: 'en' | 'es';
  openingBalance: string;
  /** Dollars per hour this person costs you (employees, subs). Feeds job labor cost. */
  laborCost?: string;
  roleIds?: string[];
};

export const emptyForm: CRMCustomerFormData = {
  displayId: '',
  firstName: '',
  lastName: '',
  companyName: '',
  displayName: '',
  email: '',
  phone: '',
  mobileNumber: '',
  website: '',
  addressSearch: '',
  addressNickname: '',
  addressKind: 'house',
  streetAddress: '',
  apartment: '',
  city: '',
  state: '',
  zipCode: '',
  billingStreet1: '',
  billingStreet2: '',
  billingCity: '',
  billingState: '',
  billingZipCode: '',
  billingCountry: '',
  shippingSameAsBilling: true,
  shippingStreet1: '',
  shippingStreet2: '',
  shippingCity: '',
  shippingState: '',
  shippingZipCode: '',
  shippingCountry: '',
  notes: '',
  primaryPaymentMethod: 'check',
  paymentTerms: 'Due on receipt',
  invoiceLanguage: 'en',
  openingBalance: '',
  laborCost: '',
};

const CRM_ACCORDION_KEYS = ['nameAndContact', 'addresses', 'notesAndAttachments', 'payments'] as const;
type AccordionKey = (typeof CRM_ACCORDION_KEYS)[number];

export function CustomerForm({
  mode,
  initial,
  onCancel,
  onSuccess,
  lockedRoleSlug,
  inModal = false,
}: {
  mode: 'add' | 'edit';
  initial: Partial<CRMCustomerFormData>;
  onCancel: () => void;
  onSuccess: (created?: { id: string; name: string; phone?: string | null; email?: string | null }) => void;
  /** Fix the contact role (e.g. "customer") so the user cannot pick another. */
  lockedRoleSlug?: string;
  /** Inside a wide window (like the chat's New estimate): full width, Cancel / Create bar pinned to the bottom. */
  inModal?: boolean;
}) {
  const [form, setForm] = useState<CRMCustomerFormData>({ ...emptyForm, ...initial });
  const [roleIds, setRoleIds] = useState<string[]>(initial.roleIds ?? []);
  /** Company (an LLC, a property manager): the company name is the contact; a person's name is optional. */
  const [isCompany, setIsCompany] = useState<boolean>(() => {
    const company = (initial.companyName ?? '').trim();
    if (!company) return false;
    const person = combinedPersonName(initial.firstName ?? '', initial.lastName ?? '');
    return !person || (initial.displayName ?? '').trim() === company;
  });
  const [saving, setSaving] = useState(false);
  const [filling, setFilling] = useState(false);
  const [hubNote, setHubNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shippingSearch, setShippingSearch] = useState('');
  const contactId = (initial as { id?: string }).id ?? '';
  /** Properties typed on a new contact; saved right after the contact is created. */
  const [propertyDrafts, setPropertyDrafts] = useState<PropertyDraft[]>([]);
  /** Files added before the contact exists; uploaded right after it is created. */
  const [pendingAttachments, setPendingAttachments] = useState<File[]>([]);
  // The billing address is the contact's own property; show it in the Properties list as typed.
  const contactStreet = [form.billingStreet1 || form.streetAddress, form.billingStreet2 || form.apartment]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ');
  const contactAddress =
    contactStreet || form.addressNickname.trim()
      ? {
          name: form.addressNickname.trim() || autoNickname(contactStreet, form.addressKind) || CONTACT_ADDRESS_NAME,
          kind: form.addressKind,
          line: [contactStreet, form.billingCity || form.city, form.billingState || form.state, form.billingZipCode || form.zipCode]
            .map((part) => part.trim())
            .filter(Boolean)
            .join(', '),
        }
      : null;
  const { isOpen, toggle: toggleAccordion } = useSingleOpenAccordion(CRM_ACCORDION_KEYS, 'nameAndContact');
  const firstInputRef = useRef<HTMLInputElement>(null);
  const tValidation = useTranslations('validation');

  useEffect(() => {
    if (mode === 'add') {
      firstInputRef.current?.focus();
    }
  }, [mode]);

  /**
   * Set form fields. When the billing street or type changes, the nickname follows
   * (e.g. "Sunlit Meadow - Residence") until the user types their own.
   */
  const setFormWithNickname = (change: (prev: CRMCustomerFormData) => CRMCustomerFormData) => {
    setForm((prev) => {
      const next = change(prev);
      const before = { street: prev.billingStreet1 || prev.streetAddress, kind: prev.addressKind };
      const after = { street: next.billingStreet1 || next.streetAddress, kind: next.addressKind };
      if (before.street === after.street && before.kind === after.kind) return next;
      return { ...next, addressNickname: nextNickname(next.addressNickname, before, after) };
    });
  };

  const update = (key: keyof CRMCustomerFormData, value: string | boolean) => {
    setFormWithNickname((prev) => ({ ...prev, [key]: value }));
    setError(null);
    if (key === 'email') setHubNote(null);
  };

  const fillFromHub = async () => {
    setError(null);
    setHubNote(null);
    const emailErr = validateCustomerEmail(form.email.trim());
    if (!form.email.trim() || emailErr) {
      setError(emailErr ? (tValidation(emailErr) as string) : 'Enter their email first.');
      return;
    }
    setFilling(true);
    try {
      const res = await fetch('/api/crm/customers/from-hub', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.email.trim(), fillOnly: true }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        contact?: {
          email: string;
          firstName: string;
          lastName: string;
          phone: string;
          streetAddress: string;
          apartment: string;
          city: string;
          state: string;
          zipCode: string;
        };
      };
      if (!res.ok || !data.contact) throw new Error(data.error || 'Could not use that account');
      const contact = data.contact;
      setFormWithNickname((prev) => ({
        ...prev,
        email: contact.email,
        firstName: contact.firstName,
        lastName: contact.lastName,
        displayName: combinedPersonName(contact.firstName, contact.lastName),
        phone: contact.phone ? formatPhoneNumber(contact.phone) : prev.phone,
        streetAddress: contact.streetAddress,
        apartment: contact.apartment,
        city: contact.city,
        state: contact.state,
        zipCode: contact.zipCode,
        addressSearch: contact.streetAddress,
        billingStreet1: contact.streetAddress,
        billingStreet2: contact.apartment,
        billingCity: contact.city,
        billingState: contact.state,
        billingZipCode: contact.zipCode,
        billingCountry: contact.streetAddress ? prev.billingCountry || 'United States' : prev.billingCountry,
      }));
      setHubNote('Name, phone, and address filled from their House Pros account. Review them, then save. This stays in your contacts.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not use that account');
    } finally {
      setFilling(false);
    }
  };

  const updatePersonName = (key: 'firstName' | 'lastName', value: string) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      const previousAuto = combinedPersonName(prev.firstName, prev.lastName);
      const nextAuto = combinedPersonName(next.firstName, next.lastName);
      const custom = prev.displayName.trim() !== '' && prev.displayName.trim() !== previousAuto;
      return { ...next, displayName: custom ? prev.displayName : nextAuto };
    });
    setError(null);
  };

  /** Company name typed: on a company the display name follows it (unless the pro typed their own). */
  const updateCompanyName = (value: string) => {
    setForm((prev) => {
      const next = { ...prev, companyName: value };
      if (!isCompany) return next;
      const custom = prev.displayName.trim() !== '' && prev.displayName.trim() !== prev.companyName.trim();
      return custom ? next : { ...next, displayName: value };
    });
    setError(null);
  };

  const chooseKind = (company: boolean) => {
    setIsCompany(company);
    setForm((prev) => {
      const person = combinedPersonName(prev.firstName, prev.lastName);
      const shown = prev.displayName.trim();
      if (company && prev.companyName.trim() && (!shown || shown === person)) return { ...prev, displayName: prev.companyName };
      if (!company && person && (!shown || shown === prev.companyName.trim())) return { ...prev, displayName: person };
      return prev;
    });
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trim = (s: string) => s.trim();
    if (isCompany && !trim(form.companyName)) {
      setError('Company name is required.');
      return;
    }
    if (!isCompany && (!trim(form.firstName) || !trim(form.lastName))) {
      setError('First name and last name are required.');
      return;
    }
    const billingEmail = trim(form.billingEmail ?? '');
    if (billingEmail) {
      const billingErr = validateCustomerEmail(billingEmail);
      if (billingErr) {
        setError(tValidation(billingErr) as string);
        return;
      }
    }
    const emailErr = validateCustomerEmail(trim(form.email));
    if (emailErr) {
      setError(tValidation(emailErr) as string);
      return;
    }
    const phoneErr = validateCustomerPhone(trim(form.phone), false);
    if (phoneErr) {
      setError(tValidation(phoneErr) as string);
      return;
    }
    const mobileErr = validateCustomerPhone(trim(form.mobileNumber), false);
    if (mobileErr) {
      setError(tValidation(mobileErr) as string);
      return;
    }
    const displayName =
      trim(form.displayName) || (isCompany ? trim(form.companyName) : combinedPersonName(form.firstName, form.lastName));
    if (!displayName) {
      setError('Display name is required.');
      return;
    }
    if (roleIds.length === 0) {
      setError('Select or add a role.');
      return;
    }
    setSaving(true);
    try {
      const id = (initial as { id?: string }).id;
      const url = id ? `/api/crm/customers/${id}` : '/api/crm/customers';
      const method = id ? 'PUT' : 'POST';
      const body: Record<string, unknown> = id
        ? {
            kind: isCompany ? 'company' : 'person',
            first_name: trim(form.firstName),
            last_name: trim(form.lastName),
            company_name: trim(form.companyName) || null,
            display_name: displayName,
            email: trim(form.email) || null,
            phone: trim(form.phone) || null,
            mobile_number: trim(form.mobileNumber) || null,
            website: trim(form.website) || null,
            address_nickname: trim(form.addressNickname) || null,
            portal_kind: form.addressKind,
            street_address: trim(form.streetAddress) || null,
            apartment: trim(form.apartment) || null,
            city: trim(form.city) || null,
            state: trim(form.state) || null,
            zip_code: trim(form.zipCode) || null,
            billing_address_street_1: trim(form.billingStreet1) || null,
            billing_address_street_2: trim(form.billingStreet2) || null,
            billing_address_city: trim(form.billingCity) || null,
            billing_address_state: trim(form.billingState) || null,
            billing_address_zip_code: trim(form.billingZipCode) || null,
            billing_address_country: trim(form.billingCountry) || null,
            shipping_same_as_billing: form.shippingSameAsBilling,
            shipping_address_street_1: trim(form.shippingStreet1) || null,
            shipping_address_street_2: trim(form.shippingStreet2) || null,
            shipping_address_city: trim(form.shippingCity) || null,
            shipping_address_state: trim(form.shippingState) || null,
            shipping_address_zip_code: trim(form.shippingZipCode) || null,
            shipping_address_country: trim(form.shippingCountry) || null,
            notes: trim(form.notes) || null,
            primary_payment_method: trim(form.primaryPaymentMethod) || null,
            payment_terms: trim(form.paymentTerms) || null,
            ...(billingEmail || (initial.billingEmail ?? '') ? { billing_email: billingEmail || null } : {}),
            // Sent only when set or changed, so saving works before migration 187.
            ...((form.w9ReceivedAt ?? '') !== (initial.w9ReceivedAt ?? '') ? { w9_received_at: form.w9ReceivedAt || null } : {}),
            ...((form.taxIdLast4 ?? '') !== (initial.taxIdLast4 ?? '') ? { tax_id_last4: /^\d{4}$/.test(form.taxIdLast4 ?? '') ? form.taxIdLast4 : null } : {}),
            invoice_language: form.invoiceLanguage,
            opening_balance: form.openingBalance === '' ? null : parseFloat(form.openingBalance) || 0,
            labor_cost_cents_per_hour: laborCostCents(form.laborCost),
            role_ids: roleIds,
          }
        : {
            kind: isCompany ? 'company' : 'person',
            first_name: trim(form.firstName),
            last_name: trim(form.lastName),
            company_name: trim(form.companyName) || null,
            display_name: displayName,
            email: trim(form.email) || null,
            phone: trim(form.phone) || null,
            mobile_number: trim(form.mobileNumber) || null,
            website: trim(form.website) || null,
            address_nickname: trim(form.addressNickname) || null,
            portal_kind: form.addressKind,
            street_address: trim(form.streetAddress) || null,
            apartment: trim(form.apartment) || null,
            city: trim(form.city) || null,
            state: trim(form.state) || null,
            zip_code: trim(form.zipCode) || null,
            billing_address_street_1: trim(form.billingStreet1) || null,
            billing_address_street_2: trim(form.billingStreet2) || null,
            billing_address_city: trim(form.billingCity) || null,
            billing_address_state: trim(form.billingState) || null,
            billing_address_zip_code: trim(form.billingZipCode) || null,
            billing_address_country: trim(form.billingCountry) || null,
            shipping_same_as_billing: form.shippingSameAsBilling,
            shipping_address_street_1: trim(form.shippingStreet1) || null,
            shipping_address_street_2: trim(form.shippingStreet2) || null,
            shipping_address_city: trim(form.shippingCity) || null,
            shipping_address_state: trim(form.shippingState) || null,
            shipping_address_zip_code: trim(form.shippingZipCode) || null,
            shipping_address_country: trim(form.shippingCountry) || null,
            notes: trim(form.notes) || null,
            primary_payment_method: trim(form.primaryPaymentMethod) || null,
            payment_terms: trim(form.paymentTerms) || null,
            ...(billingEmail || (initial.billingEmail ?? '') ? { billing_email: billingEmail || null } : {}),
            // Sent only when set or changed, so saving works before migration 187.
            ...((form.w9ReceivedAt ?? '') !== (initial.w9ReceivedAt ?? '') ? { w9_received_at: form.w9ReceivedAt || null } : {}),
            ...((form.taxIdLast4 ?? '') !== (initial.taxIdLast4 ?? '') ? { tax_id_last4: /^\d{4}$/.test(form.taxIdLast4 ?? '') ? form.taxIdLast4 : null } : {}),
            invoice_language: form.invoiceLanguage,
            opening_balance: form.openingBalance === '' ? null : parseFloat(form.openingBalance) || 0,
            labor_cost_cents_per_hour: laborCostCents(form.laborCost),
            role_ids: roleIds,
          };
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || (method === 'POST' ? 'Failed to create customer' : 'Failed to update customer'));
      const name = displayName || 'Contact';
      const createdId = typeof data.id === 'string' && data.id ? data.id : id;
      if (!id && createdId && propertyDrafts.length > 0) {
        const propertyError = await saveDraftProperties(createdId, propertyDrafts);
        // The contact exists now; say which part failed instead of blocking the save.
        if (propertyError) window.alert(`The contact was saved, but a property was not: ${propertyError}`);
      }
      if (!id && createdId && pendingAttachments.length > 0) {
        const attachmentError = await uploadContactAttachments(createdId, pendingAttachments);
        if (attachmentError) window.alert(`The contact was saved, but an attachment was not: ${attachmentError}`);
      }
      onSuccess(
        createdId
          ? { id: createdId, name, phone: trim(form.mobileNumber) || trim(form.phone) || null, email: trim(form.email) || null }
          : undefined
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={inModal ? 'space-y-4' : 'md:p-0 space-y-4 max-w-4xl md:mx-auto'}>
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-800 text-sm">{error}</div>
      )}

      <Accordion
        title="Name and contact"
        isOpen={isOpen('nameAndContact')}
        onToggle={() => toggleAccordion('nameAndContact')}
        required
        isComplete={Boolean(
          (isCompany ? form.companyName.trim() : form.firstName.trim() && form.lastName.trim()) && form.displayName.trim()
        )}
        showCompleteStyle={false}
        icon={<User className="w-5 h-5" />}
      >
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 gap-4">
          <ContactRolesField selectedIds={roleIds} onChange={setRoleIds} lockedRoleSlug={lockedRoleSlug} />
          {/* Person or company: a company bills by its name; the person is only a contact. */}
          <div className="col-span-2 md:col-span-3">
            <span className="mb-1 block text-sm text-gray-700">This contact is a</span>
            <div className="inline-flex gap-2" role="radiogroup" aria-label="Person or company">
              {([false, true] as const).map((company) => (
                <button
                  key={company ? 'company' : 'person'}
                  type="button"
                  role="radio"
                  aria-checked={isCompany === company}
                  onClick={() => chooseKind(company)}
                  className={`rounded-lg border-2 border-black px-4 py-1.5 text-sm font-medium ${
                    isCompany === company ? 'bg-black text-white' : 'bg-white text-black hover:bg-gray-100'
                  }`}
                >
                  {company ? 'Company' : 'Person'}
                </button>
              ))}
            </div>
          </div>
          {/* Row 1: First name, Last name, Company name (company first for a company) */}
          {isCompany ? (
            <FormField label="Company name" required className="sm:col-span-2 md:col-span-1">
              <Input value={form.companyName} onChange={(e) => updateCompanyName(e.target.value)} placeholder="Company name" required />
            </FormField>
          ) : null}
          <FormField label={isCompany ? 'Contact first name' : 'First name'} required={!isCompany}>
            <Input ref={firstInputRef} value={form.firstName} onChange={(e) => updatePersonName('firstName', e.target.value)} placeholder={isCompany ? 'Optional' : 'First name'} required={!isCompany} />
          </FormField>
          <FormField label={isCompany ? 'Contact last name' : 'Last name'} required={!isCompany}>
            <Input value={form.lastName} onChange={(e) => updatePersonName('lastName', e.target.value)} placeholder={isCompany ? 'Optional' : 'Last name'} required={!isCompany} />
          </FormField>
          {isCompany ? null : (
            <FormField label="Company name" className="sm:col-span-2 md:col-span-1">
              <Input value={form.companyName} onChange={(e) => updateCompanyName(e.target.value)} placeholder="Company name" />
            </FormField>
          )}
          {/* Row 2: Customer display name, Phone, Mobile number */}
          <FormField label="Display name" required tip={isCompany ? 'Filled from the company name. This name is required, must be unique, and is what lists, dropdowns, reports, and invoices show.' : 'Filled from the first and last name. This name is required, must be unique, and is what lists, dropdowns, reports, and invoices show.'} className="sm:col-span-2 md:col-span-1">
            <Input value={form.displayName} onChange={(e) => update('displayName', e.target.value)} placeholder={isCompany ? 'Company name' : 'First and last name'} required />
          </FormField>
          <FormField label="Phone">
            <Input type="tel" value={form.phone} onChange={(e) => update('phone', formatPhoneNumber(e.target.value))} placeholder="(702) 555-0123" />
          </FormField>
          <FormField label="Mobile number">
            <Input type="tel" value={form.mobileNumber} onChange={(e) => update('mobileNumber', formatPhoneNumber(e.target.value))} placeholder="Mobile" />
          </FormField>
          {/* Row 3: Email, Website */}
          <FormField label="Email">
            <Input type="email" value={form.email} onChange={(e) => update('email', e.target.value)} placeholder="email@example.com" />
          </FormField>
          <FormField label="Billing email" tip="Accounts payable. Invoices, reminders and statements go here; the main email gets a copy.">
            <Input type="email" value={form.billingEmail ?? ''} onChange={(e) => update('billingEmail', e.target.value)} placeholder="ap@company.com" />
          </FormField>
          {mode === 'add' ? (
            <div className="col-span-2 md:col-span-3 space-y-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => void fillFromHub()} disabled={filling || saving}>
                {filling ? 'Looking up…' : 'Fill from their House Pros account'}
              </Button>
              <p className="text-xs text-gray-600">
                If they already signed up, enter that email. This copies their name, phone, and address into your contact. You only see your own customers.
              </p>
              {hubNote ? <p className="text-xs text-gray-800">{hubNote}</p> : null}
            </div>
          ) : null}
          <FormField label="Website">
            <Input type="url" value={form.website} onChange={(e) => update('website', e.target.value)} placeholder="https://..." />
          </FormField>
        </div>
      </Accordion>

      <Accordion
        title="Addresses"
        isOpen={isOpen('addresses')}
        onToggle={() => toggleAccordion('addresses')}
        icon={<MapPin className="w-5 h-5" />}
      >
        <div className="space-y-6">
          {contactId ? (
            <ContactPropertiesEditor customerId={contactId} contactAddress={contactAddress} />
          ) : (
            <ContactPropertiesEditor
              drafts={propertyDrafts}
              onDraftsChange={setPropertyDrafts}
              contactAddress={contactAddress}
            />
          )}
          <div>
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Billing address</h3>
            <PropertyKindPicker
              value={form.addressKind}
              onChange={(kind) => update('addressKind', kind)}
              className="mb-4"
            />
            <FormField
              label="Nickname"
              tip="Filled in from the address and type (e.g. Sunlit Meadow - Residence). Type your own to change it. It shows with the contact's other properties."
              className="mb-4"
            >
              <Input
                value={form.addressNickname}
                onChange={(e) => update('addressNickname', e.target.value)}
                placeholder="Pick or type the address below to fill this in"
                maxLength={120}
              />
            </FormField>
            <FormField
              label="Search address"
              tip="Search to autofill street, city, state, and ZIP. You can also type an address and use “Use this address” if it’s not in the list."
              className="mb-4"
            >
              <AddressAutocomplete
                id="billing-address-search"
                value={form.addressSearch}
                onChange={(v) => update('addressSearch', v)}
                onAddressSelect={(addr: AddressData) => {
                  setFormWithNickname((prev) => ({
                    ...prev,
                    addressSearch: addr.streetAddress || addr.fullAddress || '',
                    streetAddress: addr.streetAddress,
                    apartment: addr.apartment || prev.apartment,
                    city: addr.city,
                    state: addr.state,
                    zipCode: addr.zipCode,
                    billingStreet1: addr.streetAddress,
                    billingStreet2: addr.apartment || prev.billingStreet2,
                    billingCity: addr.city,
                    billingState: addr.state,
                    billingZipCode: addr.zipCode,
                    billingCountry: prev.billingCountry || 'United States',
                  }));
                  setError(null);
                }}
                placeholder="Enter your Nevada address"
              />
            </FormField>
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 gap-4">
              <FormField label="Street address 1" className="col-span-2 md:col-span-1">
                <Input value={form.billingStreet1} onChange={(e) => update('billingStreet1', e.target.value)} placeholder="Street address 1" />
              </FormField>
              <FormField label="Street address 2" className="col-span-2 md:col-span-1">
                <Input value={form.billingStreet2} onChange={(e) => update('billingStreet2', e.target.value)} placeholder="Street address 2" />
              </FormField>
              <FormField label="City">
                <Input value={form.billingCity} onChange={(e) => update('billingCity', e.target.value)} placeholder="City" />
              </FormField>
              <FormField label="State">
                <Input value={form.billingState} onChange={(e) => update('billingState', e.target.value)} placeholder="State" />
              </FormField>
              <FormField label="ZIP code">
                <Input value={form.billingZipCode} onChange={(e) => update('billingZipCode', e.target.value)} placeholder="ZIP" />
              </FormField>
              <FormField label="Country">
                <Input value={form.billingCountry} onChange={(e) => update('billingCountry', e.target.value)} placeholder="Country" />
              </FormField>
            </div>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Shipping address</h3>
            <div className="flex items-center gap-2 mb-4">
              <input
                type="checkbox"
                id="shippingSameAsBilling"
                checked={form.shippingSameAsBilling}
                onChange={(e) => update('shippingSameAsBilling', e.target.checked)}
                className="rounded border-gray-300"
              />
              <label htmlFor="shippingSameAsBilling" className="text-sm font-medium text-gray-700 cursor-pointer">Same as billing address</label>
            </div>
            {!form.shippingSameAsBilling && (
              <>
              <FormField
                label="Search address"
                tip="Search to fill the shipping address. A unit number you type is kept."
                className="mb-4"
              >
                <AddressAutocomplete
                  id="shipping-address-search"
                  value={shippingSearch}
                  onChange={setShippingSearch}
                  onAddressSelect={(addr: AddressData) => {
                    setShippingSearch(addr.streetAddress || addr.fullAddress || '');
                    setForm((prev) => ({
                      ...prev,
                      shippingStreet1: addr.streetAddress,
                      shippingStreet2: addr.apartment || prev.shippingStreet2,
                      shippingCity: addr.city,
                      shippingState: addr.state,
                      shippingZipCode: addr.zipCode,
                      shippingCountry: prev.shippingCountry || 'United States',
                    }));
                    setError(null);
                  }}
                  placeholder="Enter your Nevada address"
                />
              </FormField>
              <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 gap-4">
                <FormField label="Street address 1" className="col-span-2 md:col-span-1">
                  <Input value={form.shippingStreet1} onChange={(e) => update('shippingStreet1', e.target.value)} placeholder="Street address 1" />
                </FormField>
                <FormField label="Street address 2" className="col-span-2 md:col-span-1">
                  <Input value={form.shippingStreet2} onChange={(e) => update('shippingStreet2', e.target.value)} placeholder="Street address 2" />
                </FormField>
                <FormField label="City">
                  <Input value={form.shippingCity} onChange={(e) => update('shippingCity', e.target.value)} placeholder="City" />
                </FormField>
                <FormField label="State">
                  <Input value={form.shippingState} onChange={(e) => update('shippingState', e.target.value)} placeholder="State" />
                </FormField>
                <FormField label="ZIP code">
                  <Input value={form.shippingZipCode} onChange={(e) => update('shippingZipCode', e.target.value)} placeholder="ZIP" />
                </FormField>
                <FormField label="Country">
                  <Input value={form.shippingCountry} onChange={(e) => update('shippingCountry', e.target.value)} placeholder="Country" />
                </FormField>
              </div>
              </>
            )}
          </div>
        </div>
      </Accordion>

      <Accordion
        title="Notes and attachments"
        isOpen={isOpen('notesAndAttachments')}
        onToggle={() => toggleAccordion('notesAndAttachments')}
        icon={<FileText className="w-5 h-5" />}
      >
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 gap-4">
          <FormField label="Notes" className="sm:col-span-2 md:col-span-3">
            <textarea
              value={form.notes}
              onChange={(e) => update('notes', e.target.value)}
              placeholder="Additional notes"
              rows={4}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm bg-white text-black placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent resize-y"
            />
          </FormField>
          <FormField label="Attachments" className="sm:col-span-2 md:col-span-3">
            <ContactAttachments
              customerId={contactId}
              pending={pendingAttachments}
              onPendingChange={setPendingAttachments}
              disabled={saving}
            />
          </FormField>
        </div>
      </Accordion>

      <Accordion
        title="Payments"
        isOpen={isOpen('payments')}
        onToggle={() => toggleAccordion('payments')}
        icon={<CreditCard className="w-5 h-5" />}
      >
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 gap-4">
          <FormField label="Primary payment method">
            <Select value={form.primaryPaymentMethod} onChange={(e) => update('primaryPaymentMethod', e.target.value)}>
              <option value="">Select a primary payment method</option>
              <option value="cash">Cash</option>
              <option value="check">Check</option>
              <option value="credit_card">Credit Card</option>
              <option value="ach">ACH</option>
              <option value="other">Other</option>
            </Select>
          </FormField>
          <FormField label="Terms" tip="New invoices for this contact use these terms and set the due date from them.">
            <Select value={form.paymentTerms} onChange={(e) => update('paymentTerms', e.target.value)}>
              <option value="">Select terms</option>
              {PAYMENT_TERM_OPTIONS.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </Select>
          </FormField>
          <FormField label="W-9 received on" tip="For subcontractors you pay $600 or more in a year: you send them a 1099-NEC. Keep the W-9 file in Notes and attachments.">
            <Input type="date" value={form.w9ReceivedAt ?? ''} onChange={(e) => update('w9ReceivedAt', e.target.value)} />
          </FormField>
          <FormField label="Tax ID, last 4 digits" tip="Only the last 4 digits. The full SSN or EIN stays on the W-9 itself.">
            <Input
              inputMode="numeric"
              value={form.taxIdLast4 ?? ''}
              onChange={(e) => update('taxIdLast4', e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="1234"
            />
          </FormField>
          <FormField label="Language to use when you send invoices">
            <select
              value={form.invoiceLanguage}
              onChange={(e) => update('invoiceLanguage', e.target.value as 'en' | 'es')}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm bg-white text-black focus:outline-none focus:ring-2 focus:ring-black"
            >
              <option value="en">English</option>
              <option value="es">Spanish</option>
            </select>
          </FormField>
          <FormField
            label="Labor cost per hour ($)"
            tip="What this person costs you per hour (pay plus taxes). Hours you log for them on a project count as labor on that job's financial report. For employees and subcontractors."
          >
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={form.laborCost ?? ''}
              onChange={(e) => update('laborCost', e.target.value)}
              placeholder="0.00"
            />
          </FormField>
          <FormField label="Opening balance">
            <Input type="number" step="0.01" value={form.openingBalance} onChange={(e) => update('openingBalance', e.target.value)} placeholder="0.00" />
          </FormField>
        </div>
      </Accordion>

      <div className={inModal ? `${DOCUMENT_FORM_LAYOUT.actionBar} -mx-2 -mb-2 md:-mx-4 md:-mb-4` : 'flex gap-2 pt-2'}>
        <Button type="button" variant="secondary" size="sm" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="sm" disabled={saving}>
          {saving ? 'Saving…' : mode === 'add' ? 'Create contact' : 'Save changes'}
        </Button>
      </div>
    </form>
  );
}
