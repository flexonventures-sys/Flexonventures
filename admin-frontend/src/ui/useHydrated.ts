import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/**
 * False during the static render and the hydration pass, true afterwards.
 *
 * The static export renders every dynamic route once as a shell (`[id].html`)
 * that the server also uses for ids it has never seen. Anything that depends on
 * the real URL (route params, search params) must wait for this to be true,
 * otherwise React reports a hydration mismatch.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
