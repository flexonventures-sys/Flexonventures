import { createStorage } from './create';
import type { Storage } from './types';

export { KEY_PREFIX, createStorage } from './create';
export { createMemoryStorage } from './memory';
export { withFallback } from './fallback';
export type { Storage, StorageBackend } from './types';

/**
 * Loaded on first use: the native module is looked up when it is needed, not while this file loads (unit
 * tests resolve `@/storage` to this file and most never touch it). `require`, because a dynamic `import()`
 * is not available to the test runner.
 */
const asyncStorage = async () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require('@react-native-async-storage/async-storage') as typeof import('@react-native-async-storage/async-storage')).default;

export const storage: Storage = createStorage({
  getItem: async (key) => (await asyncStorage()).getItem(key),
  setItem: async (key, value) => (await asyncStorage()).setItem(key, value),
  removeItem: async (key) => (await asyncStorage()).removeItem(key),
  allKeys: async () => [...(await (await asyncStorage()).getAllKeys())],
});
