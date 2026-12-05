'use client';

import { createContext, useContext } from 'react';

/**
 * Opens the ProBooking tab of the business profile, optionally with a service already picked.
 * The profile provides it while its ProBooking tab is showing; elsewhere it is null and the
 * Make Appointment buttons link to /book/<slug> as before.
 */
export type OpenProBooking = (serviceId?: string | null) => void;

export const ProBookingContext = createContext<OpenProBooking | null>(null);

export function useOpenProBooking(): OpenProBooking | null {
  return useContext(ProBookingContext);
}
