# src/api

The typed client that every view reads and writes through (decision L-05): one interface, two adapters. Views use the hooks in `hooks/` and never import an adapter, the seed or an engine, so swapping the backend changes no view.

| Path | What it is |
|---|---|
| `client.ts` | `apiSpec`: the one list of methods (input schema, output schema, who may call it, the error codes it adds). `ApiClient`, both adapters and `docs/api-contract.md` follow from it. Realtime is `realtime.subscribe(channel, handler, onError?)`. |
| `index.ts` | `api`, the client the web app uses. `EXPO_PUBLIC_API_ADAPTER` picks the adapter at build time: `mock` (default) or `supabase`; any other value stops the first load. |
| `mock/seed/` | `buildSeed(now)`: the Kolkata dataset as one relational store, true at 12:06 PM on the rolling matchday (D-04, D-C3). Tests in `mock/seed/__tests__`. |
| `mock/` | The mock adapter: every method over an in-memory store, with permissions as row-level security will enforce them, the rolling clock, the live-score ticker, realtime, tab sync and `mockControls` on `globalThis.__FLEXON_MOCK__`. See `mock/README.md`. |
| `supabase/` | The stub: every method signed, with a comment naming its tables, RPC or Edge Function, its access rule and its realtime channel. Each throws `NotImplemented`; callers get the typed `not_implemented` error (D-C2). No key, address or token lives here. |
| `media/` | `resizeImage(file, purpose, { crop })`: the photo resized on the device before `media.upload` (D-25, D-C21); `fit.ts` holds the sizing rules. Native builds get `resize.native.ts`, a stub. |
| `hooks/` | The React hooks views use: `ApiProvider`, queries, mutations, `useSession`, `useRallyQueue`, realtime to cache. See `hooks/README.md`. |
| `__tests__/contract.test.ts` | Both adapters satisfy `ApiClient`; every answer parses against its schema; no response holds a PIN or a code; `docs/api-contract.md` is up to date. |

## Rules

- Every method takes one input object and resolves to `Result<T>`: `{ ok: true, data }` or `{ ok: false, error: { code, message, field?, params? } }`. Nothing throws for a failure it can name.
- A change lands in the schema (`src/contract`), `client.ts`, the mock, the stub and the doc together. Add first; to change or remove a field, list and update every caller.
- After changing a schema, a method or a stub comment: `npm run docs:api`. The contract test fails while the doc is stale.
- Rules maths comes from `src/lib`. Nothing here reimplements it.
