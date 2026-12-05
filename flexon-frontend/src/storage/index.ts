/**
 * `@/storage` by platform: the bundler picks `index.web.ts` (IndexedDB) or `index.native.ts` (AsyncStorage),
 * so the web bundle never holds AsyncStorage and the native one never holds idb-keyval. This file is what
 * the type checker and plain Node read: the memory adapter.
 */
import { createMemoryStorage } from './memory';
import type { Storage } from './types';

export { KEY_PREFIX, createStorage } from './create';
export { createMemoryStorage } from './memory';
export { withFallback } from './fallback';
export type { Storage, StorageBackend } from './types';

export const storage: Storage = createMemoryStorage();
