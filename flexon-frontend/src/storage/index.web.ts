import { del, get, keys, set } from 'idb-keyval';

import { createStorage } from './create';
import { withFallback } from './fallback';
import { createMemoryStorage, memoryBackend } from './memory';
import type { Storage, StorageBackend } from './types';

export { KEY_PREFIX, createStorage } from './create';
export { createMemoryStorage } from './memory';
export { withFallback } from './fallback';
export type { Storage, StorageBackend } from './types';

/** IndexedDB through idb-keyval. The database opens on the first call, never while the module loads. */
const indexedDbBackend: StorageBackend = {
  getItem: async (key) => (await get<string>(key)) ?? null,
  setItem: (key, value) => set(key, value),
  removeItem: (key) => del(key),
  allKeys: async () => (await keys()).filter((key): key is string => typeof key === 'string'),
};

/**
 * The static export renders pages in Node, where there is no IndexedDB: memory there. In a browser:
 * IndexedDB, and memory from the first call it refuses (`storage.isDurable()` then reads false).
 */
export const storage: Storage =
  typeof indexedDB === 'undefined' ? createMemoryStorage() : createStorage(withFallback(indexedDbBackend, memoryBackend()));
