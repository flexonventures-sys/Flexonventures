import type { z } from 'zod';

/**
 * Key-value storage behind one interface (L-05): IndexedDB on web, AsyncStorage on native, memory in tests.
 * It holds the session, the theme choice, the referee's offline rally queue, the mock backend's snapshot
 * and the query cache. Views and the API client depend on this interface, never on an adapter.
 *
 * Values are JSON. Every read goes through a schema, because stored data outlives the code that wrote it.
 */
export interface Storage {
  /** The value parsed by `schema`, or null when the key is missing or the stored value no longer fits. */
  get<S extends z.ZodType>(key: string, schema: S): Promise<z.output<S> | null>;
  /** Stores a JSON value, replacing what was there. */
  set(key: string, value: unknown): Promise<void>;
  /** Removes a key. Removing a missing key is fine. */
  remove(key: string): Promise<void>;
  /** Every key, or those that start with `prefix`, sorted. */
  keys(prefix?: string): Promise<string[]>;
  /**
   * False when values will not outlive this page: the memory adapter, or a browser that blocks IndexedDB
   * (the web adapter then keeps going in memory). The referee's scorer warns before it trusts the queue to it.
   */
  isDurable(): boolean;
}

/** What an adapter supplies: strings by key. `createStorage` adds JSON and the schema check on top. */
export interface StorageBackend {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  allKeys(): Promise<string[]>;
  /** Left out means durable. */
  isDurable?(): boolean;
}
