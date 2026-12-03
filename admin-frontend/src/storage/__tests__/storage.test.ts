import { z } from 'zod';

import { KEY_PREFIX, createStorage } from '../create';
import { createMemoryStorage } from '../memory';
import type { StorageBackend } from '../types';

const ThemeSchema = z.object({ mode: z.enum(['light', 'dark', 'system']) });

describe('storage (memory adapter)', () => {
  it('returns what was stored, parsed by the schema', async () => {
    const storage = createMemoryStorage();
    await storage.set('theme', { mode: 'dark' });
    expect(await storage.get('theme', ThemeSchema)).toEqual({ mode: 'dark' });
  });

  it('returns null for a key that was never stored', async () => {
    expect(await createMemoryStorage().get('theme', ThemeSchema)).toBeNull();
  });

  it('returns null when the stored value no longer fits the schema', async () => {
    const storage = createMemoryStorage();
    await storage.set('theme', { mode: 'sepia' });
    expect(await storage.get('theme', ThemeSchema)).toBeNull();
  });

  it('applies the schema, so defaults and transforms reach the caller', async () => {
    const storage = createMemoryStorage();
    await storage.set('queue', {});
    const QueueSchema = z.object({ events: z.array(z.string()).default([]) });
    expect(await storage.get('queue', QueueSchema)).toEqual({ events: [] });
  });

  it('keeps a copy: changing the object afterwards does not change what is stored', async () => {
    const storage = createMemoryStorage();
    const value = { mode: 'dark' };
    await storage.set('theme', value);
    value.mode = 'light';
    expect(await storage.get('theme', ThemeSchema)).toEqual({ mode: 'dark' });
  });

  it('replaces a value and removes one; removing a missing key is fine', async () => {
    const storage = createMemoryStorage();
    await storage.set('theme', { mode: 'dark' });
    await storage.set('theme', { mode: 'light' });
    expect(await storage.get('theme', ThemeSchema)).toEqual({ mode: 'light' });
    await storage.remove('theme');
    await storage.remove('theme');
    expect(await storage.get('theme', ThemeSchema)).toBeNull();
  });

  it('lists keys, all or by prefix, sorted and without the internal prefix', async () => {
    const storage = createMemoryStorage();
    await storage.set('queue:m102', []);
    await storage.set('theme', { mode: 'dark' });
    await storage.set('queue:m101', []);
    expect(await storage.keys()).toEqual(['queue:m101', 'queue:m102', 'theme']);
    expect(await storage.keys('queue:')).toEqual(['queue:m101', 'queue:m102']);
  });

  it('two memory storages do not share anything', async () => {
    const a = createMemoryStorage();
    await a.set('theme', { mode: 'dark' });
    expect(await createMemoryStorage().keys()).toEqual([]);
  });

  it('refuses a value that is not JSON instead of storing nothing', async () => {
    await expect(createMemoryStorage().set('theme', undefined)).rejects.toThrow(TypeError);
  });
});

describe('createStorage over any backend', () => {
  const backendWith = (items: Record<string, string>): StorageBackend => ({
    getItem: async (key) => items[key] ?? null,
    setItem: async (key, value) => void (items[key] = value),
    removeItem: async (key) => void delete items[key],
    allKeys: async () => Object.keys(items),
  });

  it('writes under its own prefix and ignores keys that are not its own', async () => {
    const items: Record<string, string> = { 'someone-else': '1' };
    const storage = createStorage(backendWith(items));
    await storage.set('theme', { mode: 'dark' });
    expect(Object.keys(items)).toEqual(['someone-else', `${KEY_PREFIX}theme`]);
    expect(await storage.keys()).toEqual(['theme']);
  });

  it('returns null for a stored string that is not JSON', async () => {
    const storage = createStorage(backendWith({ [`${KEY_PREFIX}theme`]: '{broken' }));
    expect(await storage.get('theme', ThemeSchema)).toBeNull();
  });
});
