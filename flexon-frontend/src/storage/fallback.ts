import type { StorageBackend } from './types';

/**
 * Uses `primary` until one of its calls fails (IndexedDB blocked by the browser or by private browsing), then
 * `fallback` for good, so the web app keeps working. What was written before the failure is not copied: a
 * store that fails on its first call, the usual case, has nothing to copy.
 */
export function withFallback(primary: StorageBackend, fallback: StorageBackend): StorageBackend {
  let failed = false;
  const run = async <T>(call: (backend: StorageBackend) => Promise<T>): Promise<T> => {
    if (!failed) {
      try {
        return await call(primary);
      } catch {
        failed = true;
      }
    }
    return call(fallback);
  };
  return {
    getItem: (key) => run((b) => b.getItem(key)),
    setItem: (key, value) => run((b) => b.setItem(key, value)),
    removeItem: (key) => run((b) => b.removeItem(key)),
    allKeys: () => run((b) => b.allKeys()),
    isDurable: () => (failed ? (fallback.isDurable?.() ?? true) : (primary.isDurable?.() ?? true)),
  };
}
