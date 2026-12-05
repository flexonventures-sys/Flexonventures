import type { Storage, StorageBackend } from './types';

/** Every key the web app writes starts with this, so it never touches another site's or library's data. */
export const KEY_PREFIX = 'flexon:';

/** The one place that turns a string store into `Storage`: prefix, JSON, and the schema check on read. */
export function createStorage(backend: StorageBackend): Storage {
  return {
    async get(key, schema) {
      const raw = await backend.getItem(KEY_PREFIX + key);
      if (raw === null) return null;
      let json: unknown;
      try {
        json = JSON.parse(raw);
      } catch {
        return null;
      }
      const parsed = schema.safeParse(json);
      return parsed.success ? parsed.data : null;
    },
    async set(key, value) {
      const raw = JSON.stringify(value);
      if (raw === undefined) throw new TypeError(`Storage: the value for "${key}" is not JSON`);
      await backend.setItem(KEY_PREFIX + key, raw);
    },
    async remove(key) {
      await backend.removeItem(KEY_PREFIX + key);
    },
    isDurable: () => backend.isDurable?.() ?? true,
    async keys(prefix = '') {
      const all = await backend.allKeys();
      return all
        .filter((key) => key.startsWith(KEY_PREFIX + prefix))
        .map((key) => key.slice(KEY_PREFIX.length))
        .sort();
    },
  };
}
