/**
 * The one client the web app uses. Hooks import `api` from here; nothing outside `src/api` imports an adapter.
 *
 * `EXPO_PUBLIC_API_ADAPTER` picks the adapter when the web app is built: `mock` (demo, tests, e2e) or `supabase`
 * (production). `scripts/build-web.mjs` refuses to build without it (SEC-07), and a production bundle that has
 * none refuses to start. Metro inlines the value, so the adapter not chosen is not in the bundle at all (SEC-08):
 * a `supabase` build carries no mock, no seed, no demo code and no `__FLEXON_MOCK__`.
 */
import { z } from 'zod';

import type { ApiClient } from './client';
import type { MockControls } from './mock';

export * from './client';

const AdapterNameSchema = z.enum(['mock', 'supabase', 'live']);
export type AdapterName = z.infer<typeof AdapterNameSchema>;

/**
 * The adapter a value of `EXPO_PUBLIC_API_ADAPTER` names. A misspelt name throws, and so does none at all in a
 * release build: it never falls back to the mock in silence. Unset means `mock` only in development and tests.
 */
export function adapterName(value: string | undefined, isRelease = process.env.NODE_ENV === 'production'): AdapterName {
  if ((value === undefined || value === '') && isRelease) throw new Error('EXPO_PUBLIC_API_ADAPTER is not set: build with mock or supabase');
  return AdapterNameSchema.parse(value === undefined || value === '' ? 'mock' : value);
}

declare global {
  /** The mock adapter's controls, for Playwright and the browser console. There only while the mock is the adapter. */
  var __FLEXON_MOCK__: MockControls | undefined;
}

let client: ApiClient;
// Read straight from `process.env` in an if/else so Metro inlines the value and folds the branch away before it
// collects dependencies: the module of the branch not taken is never bundled. (Code after an early return is not
// folded, only minified, and its module would still ship.)
if (process.env.EXPO_PUBLIC_API_ADAPTER === 'live') {
  // Production: the FLEXON backend over the live database (src/api/live). Carries no mock either.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  client = (require('./live') as typeof import('./live')).liveClient;
} else if (process.env.EXPO_PUBLIC_API_ADAPTER === 'supabase') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  client = (require('./supabase') as typeof import('./supabase')).supabaseClient;
} else {
  adapterName(process.env.EXPO_PUBLIC_API_ADAPTER);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mock = require('./mock') as typeof import('./mock');
  globalThis.__FLEXON_MOCK__ = mock.mockControls;
  client = mock.mockClient;
}

export const api: ApiClient = client;
