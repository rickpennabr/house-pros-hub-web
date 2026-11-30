import { useSyncExternalStore } from 'react';

const subscribeNever = () => () => {};

/**
 * False while hydrating, true after. The server and the first client render stay the same,
 * so auth drawn from this device's snapshot cannot change the header before hydration finishes.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribeNever, () => true, () => false);
}
