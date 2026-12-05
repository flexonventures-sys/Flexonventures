# src/storage

The key-value storage interface (decision L-05) and its adapters. It holds the session, the theme choice (wired into `ThemeProvider` through `initialPreference` and `onPreferenceChange`), the referee's offline rally queue, the mock backend's snapshot and the query cache.

| File | What it is |
|---|---|
| `types.ts` | `Storage`: `get(key, schema)`, `set`, `remove`, `keys(prefix?)`, `isDurable()`. Every read is parsed by a Zod schema; a missing key or a value that no longer fits (an older version of the code wrote it) gives `null`, never an error. |
| `create.ts` | `createStorage(backend)`: the one place with the `flexon:` key prefix, JSON and the schema check. |
| `memory.ts` | `createMemoryStorage()`: for tests and for Node. |
| `fallback.ts` | `withFallback(primary, fallback)`: moves to the fallback for good when the primary store refuses a call. |
| `index.web.ts` | Web: IndexedDB through `idb-keyval` (memory while the static export renders in Node, and from the first call a browser refuses; `isDurable()` then reads false). |
| `index.native.ts` | iOS and Android: AsyncStorage, loaded on first use. |
| `index.ts` | What the type checker and plain Node resolve: the memory adapter. |

Import `storage` from `@/storage`; the bundler picks the file by platform, so the web bundle never holds AsyncStorage and the native one never holds `idb-keyval`. Code that must be testable takes a `Storage` as an argument and gets `createMemoryStorage()` in tests. `__tests__/adapters.test.ts` runs one suite over the memory, web and native adapters and checks that neither platform file reaches the other's package.
