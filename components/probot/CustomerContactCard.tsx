'use client';

import Link from 'next/link';
import { useLocale } from 'next-intl';
import { Mail, MapPin, MessageSquare, Phone } from 'lucide-react';
import type { ChatCustomerCard } from '@/lib/types/chat';

/** Digits (and a leading +) for tel: and sms: links. */
const dialable = (phone: string) => phone.replace(/[^\d+]/g, '');

const mapUrl = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

const BUTTON =
  'inline-flex h-9 items-center gap-1 rounded-lg border-2 border-black bg-white px-2 text-xs font-medium hover:bg-gray-50';

/**
 * A customer's contact details under a ProBot reply (get_customer). Built on the server from the
 * CRM; the AI never sees these details, it only says the card is here.
 */
export function CustomerContactCard({ card }: { card: ChatCustomerCard }) {
  const locale = useLocale();
  const phones = [
    ...(card.phone ? [{ label: 'Phone', value: card.phone }] : []),
    ...(card.mobile && card.mobile !== card.phone ? [{ label: 'Mobile', value: card.mobile }] : []),
  ];
  return (
    <div className="mt-2 w-full max-w-sm space-y-2 rounded-lg border-2 border-black bg-white p-3 text-sm">
      <div>
        <p className="font-semibold">{card.name}</p>
        {card.company && card.company !== card.name ? <p className="text-xs text-gray-600">{card.company}</p> : null}
      </div>
      {phones.map((phone) => (
        <div key={phone.label} className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-gray-500">{phone.label}</span>
            {phone.value}
          </span>
          <a href={`tel:${dialable(phone.value)}`} className={BUTTON}>
            <Phone className="h-3.5 w-3.5 text-red-500" aria-hidden />
            Call
          </a>
          <a href={`sms:${dialable(phone.value)}`} className={BUTTON}>
            <MessageSquare className="h-3.5 w-3.5 text-red-500" aria-hidden />
            Text
          </a>
        </div>
      ))}
      {card.email ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1 break-all">
            <span className="block text-xs text-gray-500">Email</span>
            {card.email}
          </span>
          <a href={`mailto:${card.email}`} className={BUTTON}>
            <Mail className="h-3.5 w-3.5 text-red-500" aria-hidden />
            Email
          </a>
        </div>
      ) : null}
      {card.addresses.map((item) => (
        <div key={`${item.label}-${item.address}`} className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-gray-500">{item.label || 'Address'}</span>
            {item.address}
          </span>
          <a href={mapUrl(item.address)} target="_blank" rel="noopener noreferrer" className={BUTTON}>
            <MapPin className="h-3.5 w-3.5 text-red-500" aria-hidden />
            Map
          </a>
        </div>
      ))}
      {phones.length === 0 && !card.email && card.addresses.length === 0 ? (
        <p className="text-xs text-gray-500">No phone, email or address on file yet.</p>
      ) : null}
      <Link href={`/${locale}/crm/customers?open=${encodeURIComponent(card.customerId)}`} className="block text-xs font-medium underline">
        Open in Contacts
      </Link>
    </div>
  );
}
