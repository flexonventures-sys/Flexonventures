import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { z } from 'zod';

import { createStorage } from '../create';
import { withFallback } from '../fallback';
import { createMemoryStorage, memoryBackend } from '../memory';
import type { Storage, StorageBackend } from '../types';

// Both platform packages are replaced by in-memory fakes with the packages' own call shapes, so one suite
// runs against the code of index.web.ts and index.native.ts. Real IndexedDB is covered by the e2e suite.
jest.mock('idb-keyval', () => {
  const items = new Map<unknown, unknown>();
  return {
    get: async (key: unknown) => items.get(key),
    set: async (key: unknown, value: unknown) => void items.set(key, value),
    del: async (key: unknown) => void items.delete(key),
    keys: async () => [...items.keys()],
  };
});
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
}));

const ThemeSchema = z.object({ mode: z.enum(['light', 'dark', 'system']) });

function load(file: '../index.web' | '../index.native' | '../index'): Storage {
  let loaded: Storage | undefined;
  jest.isolateModules(() => {
    loaded = (jest.requireActual(file) as { storage: Storage }).storage;
  });
  if (!loaded) throw new Error(`${file} exports no storage`);
  return loaded;
}

const adapters: [name: string, make: () => Storage, durable: boolean][] = [
  ['memory', createMemoryStorage, false],
  [
    'web (IndexedDB)',
    () => {
      (globalThis as { indexedDB?: unknown }).indexedDB = {};
      try {
        return load('../index.web');
      } finally {
        delete (globalThis as { indexedDB?: unknown }).indexedDB;
      }
    },
    true,
  ],
  ['native (AsyncStorage)', () => load('../index.native'), true],
];

describe.each(adapters)('storage: %s', (_name, make, durable) => {
  const storage = make();

  it('sets, gets, replaces and removes', async () => {
    await storage.set('theme', { mode: 'dark' });
    expect(await storage.get('theme', ThemeSchema)).toEqual({ mode: 'dark' });
    await storage.set('theme', { mode: 'light' });
    expect(await storage.get('theme', ThemeSchema)).toEqual({ mode: 'light' });
    await storage.remove('theme');
    await storage.remove('theme');
    expect(await storage.get('theme', ThemeSchema)).toBeNull();
  });

  it('lists keys by prefix, sorted', async () => {
    await storage.set('queue:m102', []);
    await storage.set('queue:m101', []);
    await storage.set('session', { role: 'player' });
    expect(await storage.keys('queue:')).toEqual(['queue:m101', 'queue:m102']);
    expect(await storage.keys()).toEqual(['queue:m101', 'queue:m102', 'session']);
  });

  it('drops a value written by an older schema instead of throwing', async () => {
    await storage.set('theme', { mode: 'sepia', version: 0 });
    expect(await storage.get('theme', ThemeSchema)).toBeNull();
  });

  it(`says it is ${durable ? '' : 'not '}durable`, () => {
    expect(storage.isDurable()).toBe(durable);
  });
});

describe('storage on the web without IndexedDB', () => {
  it('is the memory adapter while the static export renders in Node', async () => {
    const storage = load('../index.web');
    await storage.set('theme', { mode: 'dark' });
    expect(await storage.get('theme', ThemeSchema)).toEqual({ mode: 'dark' });
    expect(storage.isDurable()).toBe(false);
  });

  it('keeps working in memory when the browser blocks IndexedDB, and says it is not durable', async () => {
    const blocked = (): Promise<never> => Promise.reject(new DOMException('blocked', 'SecurityError'));
    const refused: StorageBackend = { getItem: blocked, setItem: blocked, removeItem: blocked, allKeys: blocked };
    const storage = createStorage(withFallback(refused, memoryBackend()));
    expect(storage.isDurable()).toBe(true);
    await storage.set('theme', { mode: 'dark' });
    expect(await storage.get('theme', ThemeSchema)).toEqual({ mode: 'dark' });
    expect(await storage.keys()).toEqual(['theme']);
    expect(storage.isDurable()).toBe(false);
  });

  it('stays on the first store while it works', async () => {
    const primary = memoryBackend();
    const storage = createStorage(withFallback({ ...primary, isDurable: () => true }, memoryBackend()));
    await storage.set('theme', { mode: 'dark' });
    expect(await primary.allKeys()).toEqual(['flexon:theme']);
    expect(storage.isDurable()).toBe(true);
  });
});

describe('platform files keep to their own package', () => {
  const root = join(__dirname, '..');
  /** The file and every file it imports by a relative path, as source text. */
  function sources(file: string, seen = new Map<string, string>()): Map<string, string> {
    if (seen.has(file)) return seen;
    const text = readFileSync(file, 'utf8');
    seen.set(file, text);
    for (const match of text.matchAll(/from '(\.[^']+)'|import\('(\.[^']+)'\)/g)) {
      const target = match[1] ?? match[2];
      if (target) sources(join(dirname(file), `${target}.ts`), seen);
    }
    return seen;
  }
  /** Every package the entry file reaches: static and dynamic imports, comments left out. */
  const packages = (entry: string) => [...new Set(reached(entry))];
  const reached = (entry: string) =>
    [...sources(join(root, entry)).values()]
      .flatMap((text) => [...text.matchAll(/^\s*(?:import|export)[^'\n]*from '([^.'][^']*)'|(?:import|require)\('([^.'][^']*)'\)/gm)])
      .map((match) => match[1] ?? match[2])
      // zod is only a type import (the schema a caller passes to `get`).
      .filter((name) => name !== 'zod')
      .sort();

  it('the web bundle never imports AsyncStorage', () => {
    expect(packages('index.web.ts')).toEqual(['idb-keyval']);
  });

  it('the native bundle never imports idb-keyval', () => {
    expect(packages('index.native.ts')).toEqual(['@react-native-async-storage/async-storage']);
  });

  it('the file Node and the type checker read imports neither', () => {
    expect(packages('index.ts')).toEqual([]);
  });

  it('the three entry files export the same names', () => {
    const names = (entry: string) => [...readFileSync(join(root, entry), 'utf8').matchAll(/export (?:type )?\{([^}]+)\}|export const (\w+)/g)]
      .flatMap((m) => (m[1] ? m[1].split(',').map((n) => n.trim()) : [m[2] ?? '']))
      .sort();
    expect(names('index.web.ts')).toEqual(names('index.ts'));
    expect(names('index.native.ts')).toEqual(names('index.ts'));
  });
});
