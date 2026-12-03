/**
 * The referee's offline rally queue (L-12, state machine 6). Every tap is saved to the device first and sent
 * second; events carry the device's `clientId` and a sequence number, so nothing is lost when the signal
 * drops and nothing counts twice when it returns. `createRallyQueue` is the queue itself, with no React in
 * it; `useRallyQueue` gives it to the scorer.
 */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { z } from 'zod';

import { type ApiError, CLIENT_ID_MAX, type MatchState, type MatchView, type Result, type ScoreEvent, ScoreEventSchema, type ScorerToken, ScoringRulesSchema, SideSchema, channels, err } from '../../contract';
import { type MatchEvent, MatchEventSchema } from '../../contract/rules';
import { type SideNames, applyEvent, describeUndo as describeLast, describeUndoTo as describeTo, mergeQueue, replay, undo as undoLast, undoTo as undoToIndex } from '../../lib/scoring';
import type { Storage } from '../../storage';
import type { ApiClient } from '../client';

import { useApi, useDeviceStorage } from './provider';

/** The indicator of the scorer (state machine 6, "Indicator"). */
export type QueueStatus = 'online' | 'offline' | 'syncing' | 'synced' | 'conflict';

export interface RallyQueueState {
  /** False until the saved queue is read back and the scorer is taken (or found to be offline). */
  isReady: boolean;
  status: QueueStatus;
  /** Events saved on this device that the backend has not accepted yet: "N rallies saved on this phone". */
  savedCount: number;
  /** How many saved events the last sync sent: "Sent 2 saved rallies". */
  sentCount: number;
  /** What the scorer shows: the replay of the accepted log plus the queue (SYS-015). Null until a log is known. */
  score: MatchState | null;
  /** The match is over and nothing waits to be sent: only then is "Confirm result" offered. */
  canConfirm: boolean;
  /** Why sending stopped: the PIN session ended (`unauthenticated`), or an error to report (`idempotency_mismatch`). */
  error: ApiError | null;
  /** Conflict: the organiser changed the match; this many saved events were set aside, not sent and not deleted. */
  setAsideCount: number;
  /** Another tab of this device, or another device, holds the scorer: this one only shows the match. */
  isReadOnly: boolean;
  /** False when the device cannot keep the queue through a reload (private browsing): warn before scoring. */
  isDurable: boolean;
  /**
   * The log the score is the replay of: what the backend accepted plus what is saved on this device, in order.
   * After an offline reload it still holds the queued rallies, so "Undo to …" can name them.
   */
  log: MatchEvent[];
  /** The events saved on this device and not accepted yet, in order (`savedCount` of them). */
  saved: ScoreEvent[];
}

const BATCH = 200;
const SYNCED_MS = 2500;
/** Refusals that mean "try again later": nothing is wrong with the queue. */
const LATER = new Set(['network', 'internal', 'rate_limited', 'not_implemented']);
/** Refusals that mean the organiser changed the match under the referee. */
const CONFLICT = new Set(['match_locked', 'scorer_locked', 'forbidden']);

const StoredSchema = z.object({
  deviceId: z.string(),
  /**
   * The random start of this queue's `clientId`s (`<eventKey>:<seq>`), made once per match on this device. Event ids
   * are public (the feed, `match:{id}`), so they never carry the device id (SEC-04). Absent in queues saved before.
   */
  eventKey: z.string().min(8).max(64).optional(),
  /** The number the next event takes. */
  nextSeq: z.number().int(),
  /** The highest number a send was ever tried for: such an event is undone by an undo event, never by deletion. */
  attemptedSeq: z.number().int(),
  events: z.array(ScoreEventSchema),
  setAside: z.array(ScoreEventSchema),
  /** The log the backend has accepted, with what a replay needs, so the score shows after a reload while offline. */
  log: z.array(MatchEventSchema),
  rules: ScoringRulesSchema.nullable(),
  firstServer: SideSchema,
  /** The backend's clock minus this device's, from the last `system.now`: taps are stamped with it, also offline after a reload. */
  clockOffsetMs: z.number().optional(),
});
type Stored = z.infer<typeof StoredSchema>;

export interface RallyQueueOptions {
  client: ApiClient;
  storage: Storage;
  matchId: string;
  deviceId: string;
  /**
   * The time an event is stamped with. It is shown in the feed and decides nothing. Left out, it is the backend's
   * clock: the device's clock plus the offset `system.now` gave (critique P2 15).
   */
  now?: () => string;
  /** Takes the device-wide lock for this match, or answers false when another tab has it. */
  lock?: (name: string) => Promise<boolean>;
  schedule?: (run: () => void, ms: number) => void;
}

/** A timer that never keeps a test run (Node) alive; in a browser it is a plain timeout. */
function later(run: () => void, ms: number): void {
  const timer = setTimeout(run, ms) as unknown as { unref?: () => void };
  timer.unref?.();
}

type Untimed<E> = E extends unknown ? Omit<E, 'clientId' | 'seq' | 'at'> : never;
/** One tap of the scorer: any event of the log (rally, time-out of any kind, setup, end change, penalty, retirement, forfeit). */
export type Tap = Untimed<Exclude<ScoreEvent, { type: 'undo' | 'undo_to' }>>;

/** A queued event folded into a log as the backend applies it: an undo takes the last rally, an undo to every rally from `from`. */
function applyQueued(log: Stored['log'], event: ScoreEvent): Stored['log'] {
  // D-E26: Undo takes the last event of any kind, as the backend does.
  if (event.type === 'undo') return undoLast(log);
  if (event.type === 'undo_to') {
    const index = log.findIndex((e) => e.clientId === event.from);
    return index === -1 ? log : undoToIndex(log, index);
  }
  return mergeQueue(log, [event]);
}

/** A random id from the platform's generator; `Math.random` only where there is none. */
const randomKey = (): string => globalThis.crypto?.randomUUID?.().replace(/-/g, '') ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;

/**
 * SEC-20: a queue read back from the device is sent only if it is still what this web app wrote: numbers rising,
 * every `clientId` once and of this queue, and nothing numbered past `nextSeq`. Anyone with the phone can edit storage.
 */
export function isIntact(saved: Stored): boolean {
  const seqs = saved.events.map((e) => e.seq);
  const ids = new Set(saved.events.map((e) => e.clientId));
  const isRising = seqs.every((seq, i) => i === 0 || seq > (seqs[i - 1] ?? Number.POSITIVE_INFINITY));
  const isOwn = saved.events.every((e) => e.clientId.startsWith(`${saved.eventKey ?? saved.deviceId}:`));
  return isRising && ids.size === saved.events.length && isOwn && seqs.every((seq) => seq < saved.nextSeq) && saved.events.every((e) => e.clientId.length <= CLIENT_ID_MAX);
}

export function createRallyQueue({ client, storage, matchId, deviceId, now, lock, schedule = later }: RallyQueueOptions) {
  const key = `rally-queue/${matchId}`;
  const claimInput = { matchId, deviceId } as Parameters<ApiClient['scoring']['claim']>[0];
  const ref = { matchId: claimInput.matchId };
  /** The token `scoring.claim` gave this queue (SEC-04). In memory only: a reload claims again and gets it back. */
  let token: ScorerToken | undefined;
  let lockId: string | null = null;
  const ids = () => ({ matchId, ...(token ? { scorerToken: token } : {}) }) as Parameters<ApiClient['scoring']['release']>[0];
  async function claim() {
    const claimed = await client.scoring.claim(claimInput);
    if (claimed.ok) {
      token = claimed.data.scorerToken;
      lockId = claimed.data.lockedBy;
    }
    return claimed;
  }
  let record: Stored = { deviceId, eventKey: randomKey(), nextSeq: 0, attemptedSeq: -1, events: [], setAside: [], log: [], rules: null, firstServer: 0 };
  const clientIdOf = (seq: number) => `${record.eventKey ?? deviceId}:${seq}`;
  let state: RallyQueueState = { isReady: false, status: 'offline', savedCount: 0, sentCount: 0, score: null, canConfirm: false, error: null, setAsideCount: 0, isReadOnly: false, isDurable: storage.isDurable(), log: [], saved: [] };
  let isFlushing = false;
  let isRecovering = false;
  let isStopped = false;
  /** Read-only because another tab of this device scores the match: a takeover cannot help that. */
  let isOtherTab = false;
  let isTakingOver = false;
  let offsetMs = 0;
  let recovered = 0;
  let saving: Promise<void> = Promise.resolve();
  const listeners = new Set<() => void>();

  /** The accepted log with the queue on top, as the backend will apply it. */
  const merged = (): Stored['log'] => record.events.reduce<Stored['log']>(applyQueued, record.log);
  /** A tap's time: the backend's clock, and never before the last event of the log, so "Undo to" lists stay in order. */
  function stamp(): string {
    const at = now ? now() : new Date(Date.now() + offsetMs).toISOString();
    const last = merged().at(-1)?.at;
    return last !== undefined && Date.parse(last) > Date.parse(at) ? last : at;
  }
  /** The offset of the backend's clock (`system.now`), the round trip halved. Unreachable: the last one stays. */
  async function syncClock(): Promise<void> {
    if (now) return;
    const sent = Date.now();
    const read = await client.system.now();
    if (!read.ok) return;
    offsetMs = Date.parse(read.data.now) - Math.round((sent + Date.now()) / 2);
    record = { ...record, clockOffsetMs: offsetMs };
  }
  function publish(patch: Partial<RallyQueueState> = {}): void {
    const log = merged();
    const score = record.rules ? replay(log, record.rules, { firstServer: record.firstServer }).final : null;
    const next = { ...state, ...patch, savedCount: record.events.length, setAsideCount: record.setAside.length, score, log, saved: record.events };
    state = { ...next, canConfirm: score?.matchOver === true && record.events.length === 0 && (next.status === 'online' || next.status === 'synced') && !next.isReadOnly };
    listeners.forEach((tell) => tell());
  }
  /** Storage first: resolves once this version of the queue is on the device, rejects if the device refuses. */
  function save(): Promise<void> {
    const snapshot = { ...record };
    const written = saving.then(() => storage.set(key, snapshot));
    saving = written.catch(() => undefined);
    return written;
  }
  /** Moves events the backend has accepted from the queue into the log. */
  function accept(lastSeq: number): number {
    const taken = record.events.filter((e) => e.seq <= lastSeq);
    const log = taken.reduce<Stored['log']>(applyQueued, record.log);
    record = { ...record, log, events: record.events.filter((e) => e.seq > lastSeq) };
    return taken.length;
  }
  function conflict(error: ApiError): void {
    record = { ...record, setAside: [...record.setAside, ...record.events], events: [] };
    isRecovering = false;
    void save().catch(() => undefined);
    publish({ status: 'conflict', error });
  }

  /** The accepted log and the match's rules from the backend. False when it cannot be reached. */
  async function loadLog(): Promise<boolean> {
    const match = await client.matches.get(ref);
    if (!match.ok) return false;
    const log: Stored['log'] = [];
    for (let cursor: string | null | undefined; cursor !== null; ) {
      const page = await client.matches.getFeed({ ...ref, limit: 100, ...(cursor ? { cursor } : {}) });
      if (!page.ok) return false;
      log.push(...page.data.items.map((item) => item.event));
      cursor = page.data.nextCursor;
    }
    // The feed is newest first.
    record = { ...record, log: log.reverse(), rules: match.data.rules, firstServer: match.data.firstServer };
    return true;
  }

  async function start(): Promise<void> {
    const saved = await storage.get(key, StoredSchema).catch(() => null);
    if (saved && saved.deviceId === deviceId) record = { ...saved, eventKey: saved.eventKey ?? randomKey() };
    offsetMs = record.clockOffsetMs ?? 0;
    if (lock && !(await lock(`flexon-scorer:${matchId}`))) return (isOtherTab = true), publish({ isReady: true, isReadOnly: true, status: 'online' });
    // Edited on the device: nothing of it is sent; it is set aside, not deleted, for the organiser to look at.
    if (saved && saved.deviceId === deviceId && !isIntact(saved)) return conflict({ code: 'invalid_state', message: 'The rallies saved on this phone were changed outside the web app: they were set aside, not sent' }), publish({ isReady: true });
    await syncClock();
    const claimed = await claim();
    if (!claimed.ok) {
      if (CONFLICT.has(claimed.error.code)) {
        await loadLog();
        if (record.events.length > 0) return conflict(claimed.error), publish({ isReady: true });
        return publish({ isReady: true, isReadOnly: true, status: 'online', error: claimed.error });
      }
      isRecovering = record.events.length > 0;
      // Offline at the start: the saved queue and the score it gives are shown as they were (REF-007).
      return publish({ isReady: true, status: 'offline', error: LATER.has(claimed.error.code) ? null : claimed.error });
    }
    const lastSeq = claimed.data.lastSeq ?? -1;
    if (!(await loadLog())) return publish({ isReady: true, status: 'offline' });
    // Events whose answer was lost are in the log already: the server's copy wins (D-E04).
    record = { ...record, events: record.events.filter((e) => e.seq > lastSeq), nextSeq: Math.max(record.nextSeq, lastSeq + 1) };
    isRecovering = record.events.length > 0;
    await save().catch(() => undefined);
    publish({ isReady: true, status: isRecovering ? 'syncing' : 'online', error: null });
    await flush();
  }

  /** Sends the queue from its first event, in order, until it is empty or the backend cannot be reached. */
  async function flush(): Promise<void> {
    if (isFlushing || isStopped || !state.isReady || state.isReadOnly || state.status === 'conflict' || record.events.length === 0) return;
    isFlushing = true;
    if (isRecovering) publish({ status: 'syncing' });
    try {
      let reclaimed = false;
      for (let gaps = 0; record.events.length > 0; ) {
        const batch = record.events.slice(0, BATCH);
        record = { ...record, attemptedSeq: Math.max(record.attemptedSeq, batch[batch.length - 1]?.seq ?? -1) };
        await save().catch(() => undefined);
        const sent = await client.scoring.submit({ ...ids(), events: batch });
        if (sent.ok) {
          const count = accept(sent.data.lastSeq ?? -1);
          if (isRecovering) recovered += count;
          await save().catch(() => undefined);
          publish({ error: null });
          // An answer that accepts nothing would loop for ever: stop and wait for the next trigger.
          if (count === 0) break;
          continue;
        }
        const { error } = sent;
        // The token went stale (a new PIN login on this device, or the lock went quiet): claim once more, then send again.
        if (error.code === 'scorer_locked' && !reclaimed && (reclaimed = (await claim()).ok)) continue;
        if (CONFLICT.has(error.code)) return conflict(error);
        if (error.code === 'sequence_gap' && typeof error.params?.lastSeq === 'number' && (gaps += 1) <= 3) {
          // The server is ahead of or behind this batch: drop what it has, send again from the event after it.
          accept(error.params.lastSeq);
          if (record.events.length === 0 || record.events[0]?.seq === error.params.lastSeq + 1) continue;
        }
        isRecovering = true;
        // A code that waiting cannot fix: stop sending, keep the queue, show the error; never guess.
        isStopped = !LATER.has(error.code) && error.code !== 'unauthenticated';
        return publish({ status: 'offline', error: LATER.has(error.code) ? null : error });
      }
      if (record.events.length > 0) return;
      if (!isRecovering) return publish({ status: 'online', error: null });
      isRecovering = false;
      publish({ status: 'synced', sentCount: recovered, error: null });
      recovered = 0;
      schedule(() => {
        if (state.status === 'synced') publish({ status: 'online' });
      }, SYNCED_MS);
    } finally {
      isFlushing = false;
    }
  }

  const refuse = (message: string): Result<never> => err('invalid_state', message);
  /** The event Undo would take back now (D-E26: the last of any kind), named for the button with the sides' names. */
  function describeUndo(names: SideNames = ['Side A', 'Side B']): { event: MatchEvent; text: string } | null {
    if (!record.rules) return null;
    const { event, text } = describeLast(merged(), record.rules, names, { firstServer: record.firstServer });
    return event ? { event, text } : null;
  }
  /** The score a tap would give, before it is made (the penalty sheet's preview), from what the scorer shows. Works offline. */
  function preview(input: Tap): MatchState | null {
    if (!state.score || !record.rules) return null;
    return applyEvent(state.score, { ...input, clientId: 'preview', seq: record.nextSeq, at: stamp() } as MatchEvent, record.rules, { firstServer: record.firstServer });
  }

  /** Saves an event to the device, shows it, then sends. A device that cannot save refuses the tap. */
  async function add(event: ScoreEvent, nextSeq: number): Promise<Result<RallyQueueState>> {
    const before = record;
    record = { ...record, events: [...record.events.filter((e) => e.seq < event.seq), event], nextSeq };
    try {
      await save();
    } catch {
      record = before;
      publish();
      return err('internal', 'This phone could not save the rally. Nothing was scored: keep the score on paper.');
    }
    publish();
    // Offline, a tap is saved and counted only (steps 1 to 3); sending waits for the connection.
    if (state.status !== 'offline') void flush();
    return { ok: true, data: state };
  }

  async function tap(input: Tap): Promise<Result<RallyQueueState>> {
    if (!state.isReady || state.isReadOnly) return refuse('This device does not hold the scorer');
    if (state.status === 'conflict') return refuse('The organiser changed this match');
    if (!state.score) return refuse('The score is not loaded yet');
    if (state.score.matchOver) return refuse('The match is over: confirm the result, or undo the last rally');
    // Only standard time-outs count against the allowance of a game (21.A); the other kinds do not.
    if (input.type === 'timeout' && (input.kind ?? 'standard') === 'standard' && state.score.timeoutsLeft[input.side] === 0) return refuse('That side has no timeout left in this game');
    const seq = record.nextSeq;
    return add({ ...input, clientId: clientIdOf(seq), seq, at: stamp() } as ScoreEvent, seq + 1);
  }

  async function undo(): Promise<Result<RallyQueueState>> {
    if (!state.isReady || state.isReadOnly || state.status === 'conflict') return refuse('This device does not hold the scorer');
    const target = describeUndo()?.event;
    if (!target) return refuse('There is nothing to undo');
    const last = record.events[record.events.length - 1];
    if (last && last.clientId === target.clientId && last.seq > record.attemptedSeq) {
      // Never sent: it leaves the queue and its number is free again.
      const before = record;
      record = { ...record, events: record.events.slice(0, -1), nextSeq: last.seq };
      try {
        await save();
      } catch {
        record = before;
        return err('internal', 'This phone could not save the undo.');
      }
      publish();
      return { ok: true, data: state };
    }
    const seq = record.nextSeq;
    return add({ type: 'undo', undoes: target.clientId, clientId: clientIdOf(seq), seq, at: stamp() }, seq + 1);
  }

  /**
   * What "Undo to" the event `from` (its `clientId`, any kind, D-E26) would remove, for the confirm step; null when
   * it is not in the log. `names` names a removed time-out or penalty. Works offline.
   */
  function describeUndoTo(from: string, names?: SideNames): { removedCount: number; calls: string[]; text: string } | null {
    const log = merged();
    const index = log.findIndex((e) => e.clientId === from);
    if (index === -1 || !record.rules) return null;
    const { rallies, removed, calls, text } = describeTo(log, index, record.rules, { firstServer: record.firstServer, ...(names ? { names } : {}) });
    return { removedCount: rallies + (removed === null ? 0 : 1), calls, text };
  }

  /** Undo to (Case 3-26): the chosen event and every rally after it leave the score; time-outs and penalties taken meanwhile stay. Queued like any tap. */
  async function undoTo(from: string): Promise<Result<RallyQueueState>> {
    if (!state.isReady || state.isReadOnly || state.status === 'conflict') return refuse('This device does not hold the scorer');
    if (!describeUndoTo(from)) return refuse('There is no such event to undo to');
    const seq = record.nextSeq;
    return add({ type: 'undo_to', from, clientId: clientIdOf(seq), seq, at: stamp() }, seq + 1);
  }

  /** Confirm is never queued: it needs a connection and an empty queue (invariant 6). */
  async function confirm(): Promise<Result<MatchView>> {
    if (record.events.length > 0 || state.status === 'offline' || state.status === 'syncing') return refuse('Saved rallies must be sent before the result can be confirmed');
    if (state.status === 'conflict' || state.isReadOnly) return refuse('This device does not hold the scorer');
    let done = await client.scoring.confirm(ids());
    if (!done.ok && done.error.code === 'scorer_locked' && (await claim()).ok) done = await client.scoring.confirm(ids());
    if (!done.ok && LATER.has(done.error.code)) publish({ status: 'offline' });
    return done;
  }

  /** The connection may be back: the browser says online, the tab has focus again, the PIN was entered again. */
  async function retry(): Promise<void> {
    isStopped = false;
    if (!state.isReady) return;
    if (state.status === 'offline' && record.events.length === 0 && !state.isReadOnly) {
      // Nothing saved: the scorer is online again as soon as the backend answers.
      await syncClock();
      const claimed = await claim();
      if (claimed.ok && (record.rules || (await loadLog()))) return publish({ status: 'online', error: null });
      if (!claimed.ok && CONFLICT.has(claimed.error.code)) return publish({ status: 'online', isReadOnly: true, error: claimed.error });
      return;
    }
    await flush();
  }

  /** The device lost its connection (the browser says so, or a heartbeat failed). */
  function wentOffline(): void {
    if (state.status === 'online' || state.status === 'synced') {
      isRecovering = true;
      publish({ status: 'offline' });
    }
  }
  /** Another device took the scorer, or the result was confirmed elsewhere: what is saved is set aside. */
  function taken(error: ApiError): void {
    if (state.status !== 'conflict' && !isTakingOver) conflict(error);
  }

  /**
   * "Score on this phone instead" (SEC-04): takes the scorer from the device that holds it, with the court's PIN
   * for a referee (an organiser sends none), then scores from here. A wrong PIN answers `pin_invalid` and changes
   * nothing. Rallies this device set aside stay set aside. Another tab of this device scoring it is `invalid_state`.
   */
  async function takeOver(pin?: string): Promise<Result<RallyQueueState>> {
    if (!state.isReady) return refuse('The scorer is not ready yet');
    if (isOtherTab) return refuse('Another tab on this device is scoring this match');
    if (!state.isReadOnly && state.status !== 'conflict') return { ok: true, data: state };
    isTakingOver = true;
    try {
      await syncClock();
      const claimed = await client.scoring.claim({ ...claimInput, force: true, ...(pin ? { pin } : {}) } as Parameters<ApiClient['scoring']['claim']>[0]);
      if (!claimed.ok) return claimed;
      token = claimed.data.scorerToken;
      lockId = claimed.data.lockedBy;
      const lastSeq = claimed.data.lastSeq ?? -1;
      if (!(await loadLog())) return publish({ isReadOnly: false, status: 'offline', error: null }), { ok: true, data: state };
      record = { ...record, events: record.events.filter((e) => e.seq > lastSeq), nextSeq: Math.max(record.nextSeq, lastSeq + 1) };
      isStopped = false;
      isRecovering = record.events.length > 0;
      await save().catch(() => undefined);
      publish({ isReadOnly: false, status: isRecovering ? 'syncing' : 'online', error: null });
    } finally {
      isTakingOver = false;
    }
    await flush();
    return { ok: true, data: state };
  }

  /** Gives the scorer back (closing the scorer, open point 8); what is saved stays on the device. */
  function release(): void {
    if (token) void client.scoring.release(ids());
    token = undefined;
  }

  return {
    deviceId,
    /** This queue's lock as everyone sees it (`ScorerState.lockedBy`), once it has claimed; null before. */
    lockId: () => lockId,
    release,
    start,
    takeOver,
    tap,
    undo,
    undoTo,
    describeUndo,
    describeUndoTo,
    preview,
    confirm,
    retry,
    wentOffline,
    taken,
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
export type RallyQueue = ReturnType<typeof createRallyQueue>;

const DEVICE_KEY = 'api/device-id';
const HEARTBEAT_MS = 5000;

type DeviceLocks = { request<T>(name: string, held: () => Promise<T>): Promise<T> };
const deviceIds = new WeakMap<Storage, Promise<string>>();

/**
 * This device's id for scoring: made once and kept, so a reload is the same device to the backend.
 * Single flight: every caller on a storage shares one promise, and a new id is on the device before anyone
 * gets it, so the claim, the heartbeat and the release always carry the same id (api-gaps P0). Across tabs
 * the Web Locks API makes the read-or-make step exclusive where the browser has it.
 */
export function deviceIdOf(storage: Storage): Promise<string> {
  const pending = deviceIds.get(storage);
  if (pending) return pending;
  const make = async (): Promise<string> => {
    const kept = await storage.get(DEVICE_KEY, z.string().min(8)).catch(() => null);
    if (kept) return kept;
    const made = `device-${globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`}`;
    // A device that cannot save (private browsing) keeps the id for this page: the shared promise holds it.
    await storage.set(DEVICE_KEY, made).catch(() => undefined);
    return made;
  };
  const locks = (globalThis.navigator as { locks?: DeviceLocks } | undefined)?.locks;
  const id = locks ? locks.request('flexon-device-id', make).catch(make) : make();
  deviceIds.set(storage, id);
  return id;
}

type Locks = { request(name: string, options: { ifAvailable: boolean }, held: (lock: unknown) => Promise<void> | void): Promise<void> };
/** One tab of a device scores a match; a second tab is read-only, because both would share the queue and its numbers. */
function tabLock(release: Promise<void>): RallyQueueOptions['lock'] {
  const locks = (globalThis.navigator as { locks?: Locks } | undefined)?.locks;
  if (!locks) return undefined;
  return (name) => new Promise<boolean>((resolve) => void locks.request(name, { ifAvailable: true }, (lock) => (resolve(lock !== null), lock === null ? undefined : release)).catch(() => resolve(true)));
}

const IDLE: RallyQueueState = { isReady: false, status: 'offline', savedCount: 0, sentCount: 0, score: null, canConfirm: false, error: null, setAsideCount: 0, isReadOnly: false, isDurable: true, log: [], saved: [] };

/**
 * The scorer's queue for one match. `tap`, `undo` and `confirm` answer a `Result`; `status`, `savedCount` and
 * `sentCount` are the indicator; `canConfirm` says when "Confirm result" may be offered. Pass `court` to send
 * the referee's heartbeat, which is what the organiser's court board shows the connection from.
 */
export function useRallyQueue({ matchId, court }: { matchId: string | null; court?: number }) {
  const client = useApi();
  const storage = useDeviceStorage();

  const scorer = useMemo(() => {
    if (!matchId) return null;
    let queue: RallyQueue | null = null;
    let stop: () => void = () => undefined;
    const listeners = new Set<() => void>();
    const release = new Promise<void>((resolve) => {
      stop = resolve;
    });
    const ready = deviceIdOf(storage).then((deviceId) => {
      queue = createRallyQueue({ client, storage, matchId, deviceId, lock: tabLock(release) });
      queue.subscribe(() => listeners.forEach((tell) => tell()));
      return queue;
    });
    return {
      ready,
      stop,
      getState: () => queue?.getState() ?? IDLE,
      describeUndo: (names?: SideNames) => queue?.describeUndo(names) ?? null,
      describeUndoTo: (from: string, names?: SideNames) => queue?.describeUndoTo(from, names) ?? null,
      preview: (input: Tap) => queue?.preview(input) ?? null,
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      },
    };
  }, [client, storage, matchId]);

  useEffect(() => {
    if (!scorer || !matchId) return undefined;
    let queue: RallyQueue | null = null;
    let deviceId = '';
    void scorer.ready.then((made) => {
      queue = made;
      deviceId = made.deviceId;
      void made.start();
    });
    const mine = () => queue?.lockId() ?? null;
    const retry = () => void queue?.retry();
    const offline = () => queue?.wentOffline();
    const stops = [
      client.realtime.onStatus((status) => (status === 'connected' ? retry() : offline())),
      client.realtime.subscribe(channels.match(matchId), (event) => {
        // The organiser took over, or the result was confirmed elsewhere: the organiser's change wins.
        if (event.type === 'scorer' && event.lockedBy !== null && mine() !== null && event.lockedBy !== mine()) queue?.taken({ code: 'scorer_locked', message: 'Another device took over scoring this match' });
        if (event.type === 'result' && (queue?.getState().savedCount ?? 0) > 0) queue?.taken({ code: 'match_locked', message: 'The result of this match was confirmed' });
      }),
    ];
    const beat = setInterval(() => {
      const state = queue?.getState();
      if (!state?.isReady) return;
      if (court === undefined) return retry();
      void client.scoring.heartbeat({ court, deviceId, queuedCount: state.savedCount } as Parameters<ApiClient['scoring']['heartbeat']>[0]).then((sent) => (sent.ok || sent.error.code === 'forbidden' ? retry() : offline()));
    }, HEARTBEAT_MS);
    const target = globalThis as { addEventListener?: (type: string, run: () => void) => void; removeEventListener?: (type: string, run: () => void) => void };
    target.addEventListener?.('online', retry);
    target.addEventListener?.('focus', retry);
    target.addEventListener?.('offline', offline);
    return () => {
      stops.forEach((end) => end());
      clearInterval(beat);
      target.removeEventListener?.('online', retry);
      target.removeEventListener?.('focus', retry);
      target.removeEventListener?.('offline', offline);
      scorer.stop();
      // Closing the scorer gives it back (open point 8); what is saved stays on the device.
      queue?.release();
    };
  }, [client, scorer, matchId, court]);

  const state = useSyncExternalStore(scorer?.subscribe ?? noSubscription, scorer?.getState ?? idle, idle);
  return useMemo(
    () => ({
      ...state,
      tap: async (input: Tap) => (await scorer?.ready)?.tap(input) ?? err('invalid_state', 'There is no match to score'),
      undo: async () => (await scorer?.ready)?.undo() ?? err('invalid_state', 'There is no match to score'),
      undoTo: async (from: string) => (await scorer?.ready)?.undoTo(from) ?? err('invalid_state', 'There is no match to score'),
      /** What Undo would take back now, named ("Undo: time-out by Rao / Nair"); null when there is nothing. */
      describeUndo: (names?: SideNames) => scorer?.describeUndo(names) ?? null,
      describeUndoTo: (from: string, names?: SideNames) => scorer?.describeUndoTo(from, names) ?? null,
      /** The score a tap would give (a penalty's escalation and point change), before it is made; null until the score is known. */
      preview: (input: Tap) => scorer?.preview(input) ?? null,
      confirm: async () => (await scorer?.ready)?.confirm() ?? err('invalid_state', 'There is no match to score'),
      /** "Score on this phone instead": takes the scorer from the other device, with the court's PIN for a referee. */
      takeOver: async (pin?: string) => (await scorer?.ready)?.takeOver(pin) ?? err('invalid_state', 'There is no match to score'),
      retry: async () => (await scorer?.ready)?.retry(),
    }),
    [state, scorer],
  );
}
const idle = () => IDLE;
const noSubscription = () => () => undefined;
