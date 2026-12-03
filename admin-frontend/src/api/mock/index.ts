/**
 * The mock adapter (L-05): every method of `ApiClient` over an in-memory store seeded with the Kolkata data,
 * with permissions as row-level security will enforce them, a rolling matchday clock, a live-score ticker,
 * realtime, tab-to-tab sync and saved snapshots. No network, no key, no secret. See `README.md`.
 */
import { createMemoryStorage, storage } from '../../storage';

import { type TabChannel, createMockApi } from './core';

export { createMockApi } from './core';
export type { MockControls, MockOptions, MockSnapshot, TabChannel, TabMemory } from './core';
export { createClock } from './clock';
export type { Clock } from './clock';

const isTest = process.env.NODE_ENV === 'test';
/** A page in a browser, or the native app. Not a unit test, and not the static export rendering pages in Node. */
const isLive = !isTest && (typeof document !== 'undefined' || (globalThis.navigator as { product?: string } | undefined)?.product === 'ReactNative');

/** The instance the web app uses. It does nothing until its first call: no storage, no channel, no timer. */
export const { client: mockClient, controls: mockControls } = createMockApi({
  storage: isTest ? createMemoryStorage() : storage,
  latencyMs: isTest ? 0 : 150,
  timers: isLive,
  channel: isLive && typeof BroadcastChannel !== 'undefined' ? () => new BroadcastChannel('flexon-mock') as TabChannel : null,
});
