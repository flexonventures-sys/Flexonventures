/**
 * The mock adapter's edge: one in-memory store behind every method of `ApiClient`.
 *
 * Each call runs in this order, as the backend will: wait (latency), fail if the network switch says so,
 * check the input against its schema, let the clock do what fell due, check who is calling, run the handler,
 * check the answer against its schema. A handler that fails changes nothing (the store is put back); a write
 * that succeeds is saved through the storage interface, sent to the other tabs and told to subscribers (D-09).
 */
import { z } from 'zod';

import {
  type ApiError,
  type ApiErrorCode,
  type ChannelName,
  InstantSchema,
  LocalDateSchema,
  type RealtimeStatus,
  type Result,
  type Role,
  type Session,
  err,
  ok,
  validationError,
} from '../../contract';
import type { Storage } from '../../storage';
import { createMemoryStorage } from '../../storage/memory';
import { type Access, type ApiClient, type ApiNamespace, type MethodSpec, type RealtimeApi, apiSpec, mockOnlySpec } from '../client';

import { type Clock, createClock } from './clock';
import { type Ctx, Fail, type GatewaySwitches, type Outgoing, randomHex } from './ctx';
import { type Db, DbSchema, RuntimeSchema, applyCell, cellSchema, cellsOf, dbFromSeed } from './db';
import { refreshSession, sessionEnd } from './domain/session';
import { sweep } from './domain/sweep';
import { alerts } from './handlers/alerts';
import { auth } from './handlers/auth';
import { draw } from './handlers/draw';
import { entries } from './handlers/entries';
import { matches } from './handlers/matches';
import { media, readUpload } from './handlers/media';
import { audit, enquiries, organiser, system } from './handlers/misc';
import { payments } from './handlers/payments';
import { players } from './handlers/players';
import { schedule } from './handlers/schedule';
import { scoring } from './handlers/scoring';
import { setup } from './handlers/setup';
import { guide } from './handlers/guide';
import { site } from './handlers/site';
import { teams } from './handlers/teams';
import { tournaments } from './handlers/tournaments';
import type { Handlers } from './handlers/types';
import { SeedSchema, VENUE_TIME_ZONE, buildSeed } from './seed';
import { tick } from './ticker';
import { addDays, venueDate, venueInstant } from './time';

/** What one tab sends the others. A `BroadcastChannel` fits; tests pass a fake. */
export interface TabChannel {
  postMessage(message: unknown): void;
  onmessage: ((event: { data: unknown }) => void) | null;
  close(): void;
}
/**
 * What a tab keeps for itself across a reload (the browser's session storage, which each tab has its own of;
 * memory elsewhere): `session`, the key of the session it acts in, and `tab`, its own id.
 */
export interface TabMemory {
  get(slot: 'session' | 'tab'): string | null;
  set(slot: 'session' | 'tab', value: string | null): void;
}

export interface MockOptions {
  storage?: Storage;
  clock?: Clock;
  /** Starts the store on this instant's venue day with the clock frozen there (tests: 12:10 PM, D-C3). */
  frozenAt?: string;
  latencyMs?: number;
  /** The ticker, the clock's own work and saving run on timers. Off in tests and while pages render on the server. */
  timers?: boolean;
  /** Opens the channel to the other tabs, on first use. */
  channel?: (() => TabChannel) | null;
  tabMemory?: TabMemory;
  /** Throw on an answer that does not fit its schema, an error code a method does not list, or a bug in a handler. */
  strict?: boolean;
  tickerSeed?: number;
  /**
   * The device this adapter calls from, as the backend sees it (its IP address to a real one): what the per-device
   * limits of code requests, PIN tries and enquiries count by (SEC-01, SEC-03, SEC-15). One per browser by default;
   * tests give two tabs on one store different ones to stand for two devices.
   */
  deviceId?: string;
}

export interface MockSnapshot {
  version: number;
  clock: { offsetMs: number; frozenAt: number | null };
  db: Db;
}

/** The typed test and demo controls, on `globalThis.__FLEXON_MOCK__` while the mock adapter is the active one. */
export interface MockControls {
  /** Resolves once the store is loaded (from storage, else the seed). */
  ready(): Promise<void>;
  /** Back to the seed: every table, every session, the clock at 12:06 PM and running. */
  reset(): Promise<void>;
  /**
   * Resolves once every call the client has sent so far has answered and everything it changed is saved through
   * the storage interface (a write still waiting out its latency is waited for, so a read after `flush` sees it).
   */
  flush(): Promise<void>;
  clock: {
    now(): Promise<string>;
    /** Stops the clock, at `at` or where it stands. */
    freeze(at?: string): Promise<void>;
    set(at: string): Promise<void>;
    /** Sets the clock to a wall-clock time at the venue ("14:41:18") on the matchday, or `dayOffset` days from it. */
    setVenueTime(time: string, dayOffset?: number): Promise<void>;
    advance(ms: number): Promise<void>;
    /** Lets a frozen clock run again from where it stands. */
    resume(): Promise<void>;
    /** Back to how the store started: 12:06 PM of the matchday and running (frozen, if it started frozen). */
    reset(): Promise<void>;
  };
  ticker: {
    state(): Promise<{ isOn: boolean; isPaused: boolean; seed: number; step: number }>;
    enable(): Promise<void>;
    disable(): Promise<void>;
    /** Holds the ticker in this tab until `resume`; the setting other tabs see does not change. */
    pause(): void;
    resume(): void;
    /** Runs `count` steps now, whether the ticker is on or not. */
    step(count?: number): Promise<void>;
    setSeed(seed: number): Promise<void>;
  };
  network: {
    setLatency(ms: number): void;
    /** Every call answers `network`, and realtime reads `offline` and delivers nothing. */
    setOffline(isOffline: boolean): void;
    /** Every call answers `internal`. */
    setServerError(isOn: boolean): void;
    /** The next call of `method` ("matches.move") answers `code` (default `internal`) and changes nothing. */
    failNext(method: string, code?: ApiErrorCode): void;
    state(): { latencyMs: number; isOffline: boolean; isServerError: boolean };
  };
  payments: {
    /** What the gateway does with the next `payments.pay`: capture it (default), refuse it, or leave it pending for 20 seconds. */
    setNextOutcome(outcome: GatewaySwitches['nextPayment']): void;
    setNextRefundOutcome(outcome: GatewaySwitches['nextRefund']): void;
  };
  session: {
    /** Makes this tab act in the newest session of `role` any tab started, or in none. */
    actAs(role: Role | null): Promise<void>;
    /**
     * One call (`'matches.suspend'`) in the newest session of `role` (null: nobody logged in), without changing
     * the session this tab acts in: "a referee calling this is refused" in one step. Answers the typed `Result`.
     */
    call(role: Role | null, method: string, input?: unknown): Promise<Result<unknown>>;
  };
  /** The tokens of the links that go out by WhatsApp, which no API method reads. */
  links: {
    partner(entryId: string): Promise<string | null>;
    squadInvite(teamId: string, playerId: string): Promise<string | null>;
  };
  snapshot: {
    export(): Promise<MockSnapshot>;
    import(snapshot: unknown): Promise<void>;
  };
}

const VERSION = 3;
const META_KEY = 'mock/meta';
const CELL_PREFIX = `mock/v${VERSION}/`;
const TAB_KEYS = { session: 'flexon:mock-tab-session', tab: 'flexon:mock-tab-id' } as const;
const TICK_MS = 4000;
const SWEEP_MS = 2000;
const SAVE_MS = 250;
const HEARTBEAT_MS = 15_000;
/** A session's end moves on with use (SEC-11) in steps of at least this, so reads do not save on every call. */
const SLIDE_MS = 5 * 60_000;
/** A saved clock younger than this belongs to a tab that is still open, or to this tab before a reload. */
const ALIVE_MS = 2 * HEARTBEAT_MS;

const MetaSchema = z.object({
  version: z.number(),
  matchday: LocalDateSchema,
  rev: z.number().int(),
  clock: z.object({ offsetMs: z.number(), frozenAt: z.number().nullable() }),
  /** The mock time when this was saved. */
  mockNow: InstantSchema,
});
const MessageSchema = z.object({
  kind: z.literal('commit'),
  tab: z.string(),
  rev: z.number().int(),
  cells: z.record(z.string(), z.string().nullable()),
  events: z.array(z.object({ channel: z.string(), event: z.unknown() })),
  clock: MetaSchema.shape.clock,
  isReset: z.boolean(),
});

/** Codes any method may answer; a method's own list in `apiSpec` adds to these. */
const COMMON: readonly ApiErrorCode[] = ['validation', 'unauthenticated', 'forbidden', 'not_found', 'rate_limited', 'network', 'internal'];

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const allows = (access: readonly Access[], session: Session | null): boolean =>
  access.includes('anyone') || (session !== null && (access.includes('signed_in') || access.includes(session.role)));

function sessionMemory(): TabMemory {
  const values: Record<'session' | 'tab', string | null> = { session: null, tab: null };
  const store = () => {
    try {
      return typeof sessionStorage === 'undefined' ? null : sessionStorage;
    } catch {
      return null;
    }
  };
  return {
    get: (slot) => {
      try {
        return store()?.getItem(TAB_KEYS[slot]) ?? values[slot];
      } catch {
        return values[slot];
      }
    },
    set: (slot, next) => {
      values[slot] = next;
      try {
        if (next === null) store()?.removeItem(TAB_KEYS[slot]);
        else store()?.setItem(TAB_KEYS[slot], next);
      } catch {
        // A browser that blocks session storage: the session is kept for this page only.
      }
    },
  };
}

const handlers = { auth, tournaments, entries, players, teams, matches, scoring, draw, schedule, alerts, payments, setup, enquiries, audit, media, organiser, system, site, guide } satisfies { [N in ApiNamespace]: Handlers<N> };
type AnyHandler = (input: unknown, ctx: Ctx) => unknown;

let tabCount = 0;

export function createMockApi(options: MockOptions = {}): { client: ApiClient; controls: MockControls } {
  const storage = options.storage ?? createMemoryStorage();
  const clock = options.clock ?? createClock();
  const tabMemory = options.tabMemory ?? sessionMemory();
  const tabId = `tab-${clock.real().toString(36)}-${(tabCount += 1)}`;
  const network = { latencyMs: options.latencyMs ?? 0, isOffline: false, isServerError: false, failures: [] as { method: string; code: ApiErrorCode }[] };
  const gateway: GatewaySwitches = { nextPayment: 'captured', nextRefund: 'processed' };

  let db: Db;
  /** Every cell as it was last committed, as JSON: what a failed write is put back from, and what a change is told by. */
  const committed = new Map<string, string>();
  /** Who wrote each cell last, as (revision, tab): two tabs that write one cell at once end up with the same one. */
  const stamps = new Map<string, [rev: number, tab: string]>();
  let rev = 0;
  let channel: TabChannel | null = null;
  /** The key of the session this tab acts in (undefined: not read from the tab's memory yet). */
  let tabSession: string | null | undefined;
  let isTickerPaused = false;
  let saving: Promise<void> = Promise.resolve();
  const unsaved = new Set<string>();
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  const subscriptions = new Map<string, Set<{ handler: (event: never) => void }>>();
  const statusHandlers = new Set<(status: RealtimeStatus) => void>();
  /** The JSON of each text cell (a photo's bytes), kept while the text is the same: megabytes are not written out on every call. */
  const texts = new Map<string, [value: string, text: string]>();
  function textOf(key: string, value: unknown): string {
    if (typeof value !== 'string') return JSON.stringify(value);
    const known = texts.get(key);
    if (known?.[0] === value) return known[1];
    const text = JSON.stringify(value);
    texts.set(key, [value, text]);
    return text;
  }

  // ---------- the store ----------

  /** A store from the seed for the venue day of the device's clock (D-04), with the clock at 12:06 PM that day. */
  function seedStore(): void {
    const seed = buildSeed(new Date(options.frozenAt ? Date.parse(options.frozenAt) : clock.real()));
    db = dbFromSeed(seed, options.tickerSeed);
    clock.restore({ offsetMs: 0, frozenAt: null });
    if (options.frozenAt) clock.freeze(Date.parse(options.frozenAt));
    else clock.set(Date.parse(seed.anchor.snapshotAt));
    db.runtime.sweptAt = clock.iso();
  }

  /** The saved store, or null when there is none, it is from another day, or a cell no longer fits its schema. */
  async function loadStore(): Promise<boolean> {
    const meta = await storage.get(META_KEY, MetaSchema);
    const today = venueDate(options.frozenAt ? Date.parse(options.frozenAt) : clock.real(), VENUE_TIME_ZONE);
    // The matchday rolls: a store saved on another day is yesterday's tournament, so it starts again (D-04).
    if (!meta || meta.version !== VERSION || meta.matchday !== today) return false;
    const keys = (await storage.keys(CELL_PREFIX)).map((key) => key.slice(CELL_PREFIX.length));
    const draft = { logs: {}, mediaData: {}, runtime: {}, sessions: {} } as unknown as Db;
    const cells = await Promise.all(
      keys.map(async (key) => {
        const schema = cellSchema(key);
        // Wrapped, because a cell may hold null (nobody has logged in yet) and a missing or misfit value reads as null.
        return schema ? ([key, await storage.get(CELL_PREFIX + key, z.object({ v: schema }))] as const) : null;
      }),
    );
    for (const cell of cells) {
      if (!cell) continue;
      if (cell[1] === null) return false;
      applyCell(draft, cell[0], cell[1].v);
    }
    const tables = Object.keys(SeedSchema.shape).every((table) => table in draft);
    const runtime = Object.keys(RuntimeSchema.shape).every((key) => key in draft.runtime);
    if (!tables || !runtime) return false;
    db = draft;
    rev = meta.rev;
    // The clock picks up where it was: seamlessly through a reload, and from the saved time after a long absence.
    const isStale = meta.clock.frozenAt === null && clock.real() + meta.clock.offsetMs - Date.parse(meta.mockNow) > ALIVE_MS;
    clock.restore(isStale ? { offsetMs: Date.parse(meta.mockNow) - clock.real(), frozenAt: null } : meta.clock);
    if (options.frozenAt) clock.freeze(Date.parse(options.frozenAt));
    return true;
  }

  const saveMeta = () => storage.set(META_KEY, { version: VERSION, matchday: db.anchor.matchday, rev, clock: clock.state(), mockNow: clock.iso() } satisfies z.infer<typeof MetaSchema>);

  function save(): void {
    saveTimer = null;
    const keys = [...unsaved];
    unsaved.clear();
    const cells = cellsOf(db);
    saving = saving
      .then(async () => {
        await Promise.all(keys.map((key) => (cells.has(key) ? storage.set(CELL_PREFIX + key, { v: cells.get(key) }) : storage.remove(CELL_PREFIX + key))));
        await saveMeta();
      })
      // Storage that refuses (full, blocked) must not stop the web app: the store lives on in memory.
      .catch(() => undefined);
  }
  function scheduleSave(keys: readonly string[]): void {
    keys.forEach((key) => unsaved.add(key));
    if (!options.timers) save();
    else saveTimer ??= setTimeout(save, SAVE_MS);
  }

  /** Puts back every cell a failed call touched. */
  function rollback(): void {
    for (const [key, value] of cellsOf(db)) {
      const kept = committed.get(key);
      if (kept === undefined) applyCell(db, key, undefined);
      else if (textOf(key, value) !== kept) applyCell(db, key, JSON.parse(kept));
    }
    for (const [key, kept] of committed) if (!cellsOf(db).has(key)) applyCell(db, key, JSON.parse(kept));
  }

  /** Makes a change real: saves the cells that changed, sends them to the other tabs, and tells subscribers. */
  function commit(events: readonly Outgoing[], isReset = false): void {
    const cells = cellsOf(db);
    const changed: Record<string, string | null> = {};
    for (const [key, value] of cells) {
      const text = textOf(key, value);
      // A reset sends every cell: another tab's store may differ in ways this tab never saw.
      if (!isReset && committed.get(key) === text) continue;
      committed.set(key, text);
      changed[key] = text;
    }
    for (const key of [...committed.keys()]) {
      if (cells.has(key)) continue;
      committed.delete(key);
      changed[key] = null;
    }
    const keys = Object.keys(changed);
    if (keys.length > 0) {
      rev += 1;
      keys.forEach((key) => stamps.set(key, [rev, tabId]));
      scheduleSave(keys);
    }
    // The same signal twice in one call (two courts changed: two "board" events) is told once.
    const seen = new Set<string>();
    const unique = events.filter((e) => {
      const text = `${e.channel}|${JSON.stringify(e.event)}`;
      return !seen.has(text) && seen.add(text);
    });
    if (keys.length > 0 || unique.length > 0 || isReset) {
      channel?.postMessage({ kind: 'commit', tab: tabId, rev, cells: changed, events: unique, clock: clock.state(), isReset } satisfies z.infer<typeof MessageSchema>);
    }
    deliver(unique);
  }

  /** A change another tab made: its cells are applied unless this tab wrote them later, then its events are told. */
  function receive(data: unknown): void {
    const message = MessageSchema.safeParse(data);
    if (!message.success || message.data.tab === tabId) return;
    const { tab, cells, events, isReset } = message.data;
    rev = Math.max(rev, message.data.rev);
    if (isReset) {
      // The whole store arrives: what this tab holds beyond it (logs and runtime parts of matches since played) goes.
      for (const key of cellsOf(db).keys()) {
        if (key in cells || !key.includes('/')) continue;
        committed.delete(key);
        applyCell(db, key, undefined);
      }
    }
    for (const [key, text] of Object.entries(cells)) {
      const mine = stamps.get(key);
      // shortcut: last writer wins for a whole cell, so two tabs that write one table in the same instant keep
      // one of the two writes; move the store into a shared worker if a matchday ever needs more.
      if (!isReset && mine && (mine[0] > message.data.rev || (mine[0] === message.data.rev && mine[1] > tab))) continue;
      stamps.set(key, [message.data.rev, tab]);
      if (text === null) committed.delete(key);
      else committed.set(key, text);
      applyCell(db, key, text === null ? undefined : JSON.parse(text));
    }
    clock.restore(message.data.clock);
    if (isReset) blip();
    deliver(events as Outgoing[]);
  }

  // ---------- who is calling ----------

  /**
   * Mock only: the session is per tab. Each tab keeps the key of its own session in its session storage, so a
   * reload keeps it and a login or logout in another tab never changes it; every tab shares the data. A new
   * tab starts with nobody logged in. (Supabase keeps one session for every tab of a browser.)
   */
  function sessionKey(): string | null {
    if (roleOverride !== null) return roleOverride === 'none' ? null : newestOf(roleOverride);
    tabSession ??= tabMemory.get('session');
    return tabSession;
  }
  function currentSession(): Session | null {
    const key = sessionKey();
    return key === null ? null : refreshSession(db, db.sessions[key], clock.now());
  }
  /** The key of the session of `role` that started last, in any tab. */
  function newestOf(role: Role): string | null {
    let newest: [string, Session] | null = null;
    for (const entry of Object.entries(db.sessions)) if (entry[1].role === role && (!newest || Date.parse(entry[1].startedAt) >= Date.parse(newest[1].startedAt))) newest = entry;
    return newest?.[0] ?? null;
  }
  /** A call made through `session.call`: the role it runs as, instead of the tab's. */
  let roleOverride: Role | 'none' | null = null;
  function actAs(key: string | null): void {
    tabSession = key;
    tabMemory.set('session', key);
  }
  /** This tab's own id, kept across its reloads: what the hooks keep their copy of this tab's session under. */
  function tabIdOf(): string {
    const kept = tabMemory.get('tab');
    if (kept) return kept;
    const made = `tab-${randomHex(8)}`;
    tabMemory.set('tab', made);
    return made;
  }

  const origin = options.deviceId ?? 'this-device';
  const context = (): Ctx => {
    const key = sessionKey();
    const session = key === null ? null : refreshSession(db, db.sessions[key], clock.now());
    return { db, now: clock.now(), at: clock.iso(), session, sessionKey: session ? key : null, events: [], gateway, origin, actAs };
  };

  /** SEC-11: an organiser's or owner's session ends `idleHours` after its last call, and never later than its absolute limit. */
  function slide(ctx: Ctx): void {
    const stored = ctx.session && ctx.sessionKey !== null ? db.sessions[ctx.sessionKey] : undefined;
    if (!ctx.session || !stored || stored.role === 'referee') return;
    const next = sessionEnd(stored.role, stored.startedAt, ctx.now);
    if (Date.parse(next) - Date.parse(stored.expiresAt) < SLIDE_MS) return;
    stored.expiresAt = next;
    ctx.session = { ...ctx.session, expiresAt: next };
    commit([]);
  }
  /** The clock's own work and the ticker run as the system, with nobody logged in. */
  function asSystem(run: (ctx: Ctx) => boolean | void): void {
    const ctx: Ctx = { ...context(), session: null, sessionKey: null };
    try {
      if (run(ctx) !== false) commit(ctx.events);
    } catch (error) {
      rollback();
      if (options.strict || !(error instanceof Fail)) throw error;
    }
  }

  // ---------- realtime ----------

  function hears(name: string): boolean {
    const session = currentSession();
    const [family, id = ''] = name.split(':');
    if (family === 'alerts') return session?.userId === id;
    if (family === 'team') return session?.role === 'organiser' || (session?.role === 'owner' && session.teamIds.some((teamId) => teamId === id));
    if (family === 'organiser') return session?.role === 'organiser';
    return true;
  }
  function deliver(events: readonly Outgoing[]): void {
    // A device that is offline hears nothing: what it missed is read again when it is back.
    if (network.isOffline) return;
    for (const { channel: name, event } of events) {
      const listeners = subscriptions.get(name);
      if (!listeners || !hears(name)) continue;
      for (const listener of [...listeners]) {
        try {
          listener.handler(event as never);
        } catch (error) {
          // A subscriber that throws must not stop the others, or the write that told them.
          console.error(error);
        }
      }
    }
  }
  const statusNow = (): RealtimeStatus => (network.isOffline ? 'offline' : 'connected');
  const tellStatus = (status: RealtimeStatus) => [...statusHandlers].forEach((handler) => handler(status));
  /** The store changed under every subscriber (a reset, an imported snapshot): they read everything again, as after a reconnect. */
  function blip(): void {
    if (network.isOffline) return;
    tellStatus('reconnecting');
    tellStatus('connected');
  }

  const realtime: RealtimeApi = {
    subscribe: (name: ChannelName, handler: (event: never) => void, onError?: (error: ApiError) => void) => {
      const listener = { handler };
      const listeners = subscriptions.get(name) ?? new Set();
      subscriptions.set(name, listeners.add(listener));
      void ready().then(() => {
        const refused = !hears(name) && listeners.has(listener);
        if (refused) onError?.({ code: 'forbidden', message: `This session may not listen to ${name}` });
      });
      return () => {
        listeners.delete(listener);
      };
    },
    onStatus: (handler) => {
      statusHandlers.add(handler);
      handler(statusNow());
      return () => {
        statusHandlers.delete(handler);
      };
    },
  };

  // ---------- start ----------

  /** Runs `run` in one tab of the browser at a time: the first tab keeps it until it closes, then another takes over. */
  function asLeader(run: () => void): void {
    const locks = (globalThis.navigator as { locks?: { request(name: string, held: () => Promise<void>): Promise<void> } } | undefined)?.locks;
    if (!locks) run();
    else void locks.request('flexon-mock-leader', () => new Promise<void>(() => run())).catch(() => run());
  }

  async function boot(): Promise<void> {
    const early: unknown[] = [];
    channel = options.channel?.() ?? null;
    if (channel) channel.onmessage = (event) => early.push(event.data);
    const isLoaded = await loadStore().catch(() => false);
    if (!isLoaded) {
      await Promise.all((await storage.keys('mock/').catch(() => [])).map((key) => storage.remove(key).catch(() => undefined)));
      seedStore();
    }
    for (const [key, value] of cellsOf(db)) committed.set(key, JSON.stringify(value));
    if (!isLoaded) scheduleSave([...committed.keys()]);
    // What other tabs changed while this one was loading.
    early.forEach(receive);
    if (channel) channel.onmessage = (event) => receive(event.data);
    if (!options.timers) return;
    setInterval(() => void saveMeta().catch(() => undefined), HEARTBEAT_MS);
    asLeader(() => {
      setInterval(() => asSystem(sweep), SWEEP_MS);
      setInterval(() => {
        if (db.runtime.ticker.isOn && !isTickerPaused) asSystem(tick);
      }, TICK_MS);
    });
  }
  let booting: Promise<void> | null = null;
  const ready = (): Promise<void> => (booting ??= boot());

  // ---------- one call ----------

  function report(message: string, detail: unknown): void {
    if (options.strict) throw new Error(`${message}: ${JSON.stringify(detail)}`);
    console.error(message, detail);
  }

  /** Calls the client has sent that have not answered yet: `flush` waits for them. */
  const inFlight = new Set<Promise<unknown>>();
  function call(id: string, spec: MethodSpec, handler: AnyHandler, raw: unknown, as?: Role | 'none'): Promise<Result<unknown>> {
    const running = run(id, spec, handler, raw, as);
    inFlight.add(running);
    void running.finally(() => inFlight.delete(running));
    return running;
  }
  async function run(id: string, spec: MethodSpec, handler: AnyHandler, raw: unknown, as?: Role | 'none'): Promise<Result<unknown>> {
    await ready();
    if (network.latencyMs > 0) await sleep(network.latencyMs);
    if (network.isOffline) return err('network', 'This device is offline');
    if (network.isServerError) return err('internal', 'The server could not answer');
    const planned = network.failures.findIndex((f) => f.method === id);
    if (planned !== -1) return err(network.failures.splice(planned, 1)[0]?.code ?? 'internal', `${id} failed (set through the mock controls)`);
    const input = spec.input.safeParse(raw);
    if (!input.success) return validationError(input.error);
    asSystem(sweep);
    // Handlers are synchronous: the override holds for exactly this call, whatever else is waiting.
    roleOverride = as ?? null;
    let ctx: Ctx;
    try {
      ctx = context();
    } finally {
      roleOverride = null;
    }
    if (!allows(spec.access, ctx.session)) return ctx.session ? err('forbidden', `A ${ctx.session.role} may not call ${id}`) : err('unauthenticated', 'Log in first');
    slide(ctx);
    try {
      const output = spec.output.safeParse(handler(input.data, ctx));
      if (!output.success) {
        rollback();
        report(`${id} answered a shape its schema refuses`, output.error.issues.slice(0, 3));
        return err('internal', `${id} could not answer`);
      }
      if (spec.kind === 'write') commit(ctx.events);
      return ok(output.data);
    } catch (error) {
      if (!(error instanceof Fail)) {
        rollback();
        if (options.strict) throw error;
        console.error(error);
        return err('internal', `${id} could not answer`);
      }
      if (error.keep) commit(ctx.events);
      else if (spec.kind === 'write') rollback();
      if (!COMMON.includes(error.error.code) && !spec.errors.includes(error.error.code)) report(`${id} answered an error code it does not list`, error.error);
      return { ok: false, error: error.error };
    }
  }

  const bind = (namespace: string, specs: Record<string, MethodSpec>, table: Record<string, AnyHandler | undefined>) =>
    Object.fromEntries(
      Object.entries(specs).flatMap(([name, spec]) => {
        const handler = table[name];
        return handler ? [[name, (input: unknown) => call(`${namespace}.${name}`, spec, handler, input)]] : [];
      }),
    );
  const table = handlers as unknown as Record<string, Record<string, AnyHandler | undefined>>;
  const namespaces = Object.fromEntries((Object.keys(apiSpec) as ApiNamespace[]).map((namespace) => [namespace, bind(namespace, apiSpec[namespace], table[namespace] ?? {})]));
  // Typed by `handlers satisfies Handlers<N>` above; here the methods are only wrapped by name.
  // A handler is synchronous, so a photo sent as a Blob is read into a data URL before the call.
  const upload = namespaces.media?.upload;
  if (namespaces.media && upload) namespaces.media.upload = async (input: unknown) => upload(await readUpload(input));
  const client = {
    adapter: 'mock',
    get tabId() {
      return tabIdOf();
    },
    ...namespaces,
    auth: { ...namespaces.auth, ...bind('auth', mockOnlySpec.auth, table.auth ?? {}) },
    realtime,
  } as unknown as ApiClient;

  // ---------- controls ----------

  /** After the clock moved: tell the other tabs, and let the clock's own work catch up. */
  const clockMoved = async (move: () => void) => {
    await ready();
    move();
    channel?.postMessage({ kind: 'commit', tab: tabId, rev, cells: {}, events: [], clock: clock.state(), isReset: false } satisfies z.infer<typeof MessageSchema>);
    asSystem(sweep);
    void saveMeta().catch(() => undefined);
  };
  const startOfStore = () => (options.frozenAt ? Date.parse(options.frozenAt) : Date.parse(db.anchor.snapshotAt));

  const controls: MockControls = {
    ready,
    reset: async () => {
      await ready();
      seedStore();
      Object.assign(gateway, { nextPayment: 'captured', nextRefund: 'processed' } satisfies GatewaySwitches);
      network.failures.length = 0;
      commit([], true);
      blip();
    },
    flush: async () => {
      await ready();
      while (inFlight.size > 0) await Promise.allSettled([...inFlight]);
      if (saveTimer !== null) {
        clearTimeout(saveTimer);
        save();
      }
      await saving;
    },
    clock: {
      now: async () => ready().then(() => clock.iso()),
      freeze: (at) => clockMoved(() => clock.freeze(at === undefined ? undefined : Date.parse(at))),
      set: (at) => clockMoved(() => clock.set(Date.parse(at))),
      setVenueTime: (time, dayOffset = 0) => clockMoved(() => clock.set(venueInstant(addDays(db.anchor.matchday, dayOffset), time, db.anchor.timeZone))),
      advance: (ms) => clockMoved(() => clock.advance(ms)),
      resume: () => clockMoved(() => clock.resume()),
      reset: () =>
        clockMoved(() => {
          clock.restore({ offsetMs: 0, frozenAt: null });
          if (options.frozenAt) clock.freeze(startOfStore());
          else clock.set(startOfStore());
        }),
    },
    ticker: {
      state: async () => ready().then(() => ({ ...db.runtime.ticker, isPaused: isTickerPaused })),
      enable: async () => ready().then(() => asSystem((ctx) => void (ctx.db.runtime.ticker.isOn = true))),
      disable: async () => ready().then(() => asSystem((ctx) => void (ctx.db.runtime.ticker.isOn = false))),
      pause: () => {
        isTickerPaused = true;
      },
      resume: () => {
        isTickerPaused = false;
      },
      step: async (count = 1) => {
        await ready();
        for (let i = 0; i < count; i += 1) asSystem(tick);
      },
      setSeed: async (seed) => ready().then(() => asSystem((ctx) => void (ctx.db.runtime.ticker = { ...ctx.db.runtime.ticker, seed, step: 0 }))),
    },
    network: {
      setLatency: (ms) => {
        network.latencyMs = ms;
      },
      setOffline: (isOffline) => {
        if (network.isOffline === isOffline) return;
        network.isOffline = isOffline;
        tellStatus(statusNow());
      },
      setServerError: (isOn) => {
        network.isServerError = isOn;
      },
      failNext: (method, code = 'internal') => {
        network.failures.push({ method, code });
      },
      state: () => ({ latencyMs: network.latencyMs, isOffline: network.isOffline, isServerError: network.isServerError }),
    },
    payments: {
      setNextOutcome: (outcome) => {
        gateway.nextPayment = outcome;
      },
      setNextRefundOutcome: (outcome) => {
        gateway.nextRefund = outcome;
      },
    },
    session: {
      actAs: async (role) => {
        await ready();
        actAs(role === null ? null : newestOf(role));
        blip();
      },
      call: async (role, method, input) => {
        const [namespace = '', name = ''] = method.split('.');
        const specs = { ...apiSpec, auth: { ...apiSpec.auth, ...mockOnlySpec.auth } } as unknown as Record<string, Record<string, MethodSpec | undefined>>;
        const spec = specs[namespace]?.[name];
        const handler = table[namespace]?.[name];
        if (!spec || !handler) return err('not_found', `There is no method ${method}`);
        return call(method, spec, handler, input, role ?? 'none');
      },
    },
    links: {
      partner: async (entryId) => ready().then(() => Object.entries(db.runtime.partnerTokens).find(([, id]) => id === entryId)?.[0] ?? null),
      squadInvite: async (teamId, playerId) => ready().then(() => Object.entries(db.runtime.squadTokens).find(([, t]) => t.teamId === teamId && t.playerId === playerId)?.[0] ?? null),
    },
    snapshot: {
      export: async () => ready().then(() => ({ version: VERSION, clock: clock.state(), db: JSON.parse(JSON.stringify(db)) as Db })),
      import: async (snapshot) => {
        await ready();
        const parsed = z.object({ version: z.literal(VERSION), clock: MetaSchema.shape.clock, db: DbSchema }).parse(snapshot);
        db = parsed.db;
        clock.restore(parsed.clock);
        commit([], true);
        blip();
      },
    },
  };

  return { client, controls };
}
