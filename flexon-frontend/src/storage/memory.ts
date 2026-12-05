import { createStorage } from './create';
import type { Storage, StorageBackend } from './types';

/** A string store that lives as long as the object. */
export function memoryBackend(): StorageBackend {
  const items = new Map<string, string>();
  return {
    getItem: async (key) => items.get(key) ?? null,
    setItem: async (key, value) => void items.set(key, value),
    removeItem: async (key) => void items.delete(key),
    allKeys: async () => [...items.keys()],
    isDurable: () => false,
  };
}

/** Storage that lives as long as the object: for tests, and for places with no IndexedDB (static export). */
export const createMemoryStorage = (): Storage => createStorage(memoryBackend());
