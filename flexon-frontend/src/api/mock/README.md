# src/api/mock

The mock backend: every method of `ApiClient` over one in-memory store built from `buildSeed(now)`. No network, no key, no secret. Views never import it; they use the hooks in `src/api/hooks`.

## How a call runs (`core.ts`)

Wait (latency) → fail if a network switch says so → check the input against its schema (`validation`) → let the clock do what fell due (`domain/sweep.ts`) → check who is calling (`apiSpec` access, then the row rule inside the handler) → run the handler → check the answer against its schema. A handler fails by throwing `Fail`; the edge turns it into the typed error and puts the store back, so a refused call changes nothing: no alert, no audit entry, no realtime event. A write that succeeds is saved through `src/storage`, sent to the other tabs and told to subscribers.

| Path | What it holds |
|---|---|
| `core.ts` | The edge above, realtime, tab sync, saving, `mockControls` |
| `clock.ts` | The only place that reads the device's clock (D-04) |
| `db.ts` | The store: the seed's tables, `sessions` (one per login, by secret key) and `runtime` (code requests, link tokens, scorer locks, drafts) |
| `ctx.ts` | What a handler works with: lookups, permission checks, `audit`, `alertUsers`, `notify`, `emit`, `page` |
| `views.ts` | Read shapes: score (replay of the log), places, entry state, progress, windows. All numbers come from `src/lib` |
| `domain/` | `play` (start, the one scoring path, results, moves), `entries` (status, capture, refunds), `tables` (standings, brackets, winners advancing), `sweep` (what the clock does by itself), `board`, `session` |
| `handlers/` | One file for each namespace of `apiSpec`; typed by `Handlers<N>`, so a method added to the client fails the build until it has a handler |
| `ticker.ts` | The live-score ticker |
| `seed/` | The Kolkata dataset (D-C3 to D-C8) |

## Rules it enforces

- **Permissions as RLS will:** organiser everything; referee only the live match on their own court; owner only their own team (and nothing while access is paused); player only their own entries, payments and alerts; public reads carry no mobile, email, PIN or link token. A forbidden call answers `forbidden` (or `unauthenticated` with nobody logged in). `__tests__/roles.test.ts` calls every method as every role against the role matrix of `docs/api-contract.md`.
- **The six state machines** of `docs/state-machines.md`, with their audit entries, alerts and realtime events: `__tests__/machines.test.ts`, `__tests__/scoring.test.ts`.
- **Rules maths** is imported from `src/lib` and never written again here.

## Clock

Rolling matchday: on first load the store is seeded for the venue day of the device's date, with the clock at 12:06 PM that day and running, so today is always day 3 of the Kolkata Open and Diwali entries are open. A store saved on another day is dropped and seeded again. Only `clock.ts` calls `Date.now()`.

## Ticker

While it is on, every live match that no scoring device holds gets a plausible rally about every 4 seconds, through the same scoring path as a referee's tap (`applyScore`), and a match played to its end is confirmed by its court's referee. The rallies depend only on the seed and the step number. One tab of a browser runs it (Web Locks). Under test and during the static export there are no timers: it moves only when stepped.

## Realtime, tabs, snapshots (D-09)

`subscribe(channel, handler, onError?)` delivers the typed events of `src/contract/realtime.ts` after each write. Who may listen follows the tab's current session. Tabs of one browser share the store through `BroadcastChannel('flexon-mock')`; the store is cut into cells (one for each table, match log, photo's bytes and runtime part) and a write sends and saves only the cells it changed. All data is shared; **the signed-in session is per tab (a mock-only choice)**. Each login is a row of `db.sessions` under its own secret key, one cell per session, so two tabs that log in at once never write over each other. Each tab keeps the key of its own session in its `sessionStorage` (memory where there is none), so a referee tab, an organiser tab, an owner tab and a player tab work side by side (D-C14), a login or logout in one tab never changes another, a reload keeps that tab's session, and a new tab starts with nobody logged in. `client.tabId` names the tab, so `useSession` keeps its saved copy per tab as well. Supabase auth keeps one session for every tab of a browser (open question D-15). A reload keeps the store, the sessions and the clock.

Nothing touches storage, `BroadcastChannel` or a timer until the first call, so rendering on the server for the static export is safe.

Photos (D-C20): `media.upload` keeps the bytes as a data URL in the store, one cell per photo, so they are saved through the storage interface (IndexedDB on the web), reach other tabs, ride in snapshots and go with a reset. Reads answer a `blob:` URL made once a tab (the data URL where there are no object URLs). A Blob sent to `media.upload` is read before the call.

## Demo logins

| Role | Login |
|---|---|
| Organiser | `ops@flexonventures.in`, then the code |
| Player and owner | Aarav Sen `+91 98300 12345` (owner of Salt Lake Smashers), Kabir Mehta `+91 98300 22211` (owner of New Town Dinks), or any new mobile |
| Referee | Court 1 to 4, then the PIN |

The code and the PIN come from `api.auth.demoCodeHint` (mock only, questions-log 9). Views show it in a labelled demo helper when `api.auth.demoCodeHint` exists.

## `globalThis.__FLEXON_MOCK__` (`MockControls`)

Set by `src/api/index.ts` only while the mock is the active adapter. For Playwright (`page.evaluate`), tests and the browser console.

```ts
ready(): Promise<void>                    // store loaded
reset(): Promise<void>                    // back to the seed, 12:06 PM, every session ended, every tab
flush(): Promise<void>                    // every call in flight answered, then everything saved through the storage interface
clock.now() / freeze(at?) / set(at) / setVenueTime('14:41:18', dayOffset?) / advance(ms) / resume() / reset()
ticker.state() / enable() / disable() / pause() / resume() / step(count?) / setSeed(seed)
network.setLatency(ms) / setOffline(bool) / setServerError(bool) / failNext('matches.move', code?) / state()
payments.setNextOutcome('captured' | 'failed' | 'pending') / setNextRefundOutcome('processed' | 'failed')
session.actAs(role | null)                // this tab acts in the newest session of that role, from any tab
session.call(role | null, 'matches.suspend', input)   // one call in the newest session of that role; the tab's stays
links.partner(entryId) / links.squadInvite(teamId, playerId)   // the tokens of links that go out by WhatsApp
snapshot.export() / snapshot.import(snapshot)
```

Typical Playwright set-up: `await page.evaluate(async () => { const m = globalThis.__FLEXON_MOCK__; await m.reset(); await m.ticker.disable(); await m.clock.freeze(); m.network.setLatency(0); })`.

## Tests

`createTestMock()` in `__tests__/harness.ts` gives a mock with zero latency, the clock frozen at 12:10 PM on 30 Sep 2026 and `strict` on (an answer that does not fit its schema, an unlisted error code or a bug in a handler throws). Pass `channel: createHub()` and one `storage` to several mocks to make tabs, and `tabMemory: createTabMemory()` to give a tab a memory a later mock (its reload) shares.

## Known limits

- Two tabs that write the same cell in the same instant keep one of the two writes (last writer wins for a cell). A tab opened within a quarter of a second of another tab's write may start from the store before it.
- Login codes are always the demo code; link tokens are repeatable, not secret.
