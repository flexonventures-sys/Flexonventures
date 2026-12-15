/**
 * The mock backend's store: the seed's tables plus `runtime`, what a backend keeps beside its tables (login
 * codes, sessions, link tokens, scorer locks, drafts). Everything is JSON, so a snapshot can be saved through
 * the storage interface and sent to another tab as it is.
 */
import { z } from 'zod';

import {
  CheckoutMethodSchema,
  CodeRequestSchema,
  DataUrlSchema,
  DeviceIdSchema,
  EntryIdSchema,
  InstantSchema,
  LocalDateSchema,
  MatchEventSchema,
  OrderIdSchema,
  PlayerIdSchema,
  ScheduleDraftSchema,
  ScorerLockIdSchema,
  SessionSchema,
  TeamIdSchema,
  UserIdSchema,
} from '../../contract';

import { type Seed, SeedSchema } from './seed';

/** A login code request as the backend keeps it. The code lives only here and in `auth.demoCodeHint`. */
const CodeRequestRecordSchema = CodeRequestSchema.extend({
  role: z.enum(['player', 'owner', 'organiser']),
  /** The mobile or email the code went to, in full. */
  destination: z.string(),
  /** Empty for a destination that is not registered for the role (SEC-06): nothing was sent and no code matches. */
  code: z.string(),
  isUsed: z.boolean(),
  /** A right code ended this request: it no longer counts against the destination's or the device's limits (SEC-01). */
  isVerified: z.boolean(),
  /** Wrong codes this request took. */
  failed: z.number().int().min(0),
  /** The device that asked (to a real backend: the IP address), and when. */
  origin: z.string(),
  requestedAt: InstantSchema,
  /** A login code, or the code to a player's new mobile (PLAY-045), which never logs anyone in. */
  purpose: z.enum(['login', 'mobile_change']).default('login'),
  /** `mobile_change`: the player whose mobile it becomes. */
  playerId: PlayerIdSchema.nullable().default(null),
});
export type CodeRequestRecord = z.infer<typeof CodeRequestRecordSchema>;

export const RuntimeSchema = z.object({
  /** The last number given out for each kind of id. */
  counters: z.record(z.string(), z.number()),
  codeRequests: z.array(CodeRequestRecordSchema),
  /** A destination locked after too many wrong codes, and until when (SEC-01). */
  codeLocks: z.record(z.string(), InstantSchema),
  /**
   * Wrong PINs on the venue day `day`: "<court>|<device>" for one device's lock, "<court>" for the court's total
   * that alerts organisers (SEC-02, SEC-03). A lock never resets the count.
   */
  pinAttempts: z.record(z.string(), z.object({ failed: z.number().int(), lockedUntil: InstantSchema.nullable(), day: LocalDateSchema })),
  /** The PIN each court was last given, for `auth.demoCodeHint` only: the court itself holds a hash. */
  demoPins: z.record(z.string(), z.string()),
  partnerTokens: z.record(z.string(), EntryIdSchema),
  squadTokens: z.record(z.string(), z.object({ teamId: TeamIdSchema, playerId: PlayerIdSchema })),
  /** The secret key of each league's captain link, by tournament id. Absent in stores made before it. */
  captainKeys: z.record(z.string(), z.string()).optional(),
  /**
   * The lock on the scorer of a match (SEC-04): the device it names, when it was last heard from, the opaque id
   * everyone sees, and the token only its holder has, bound to the session that claimed it.
   */
  scorers: z.record(z.string(), z.object({ deviceId: DeviceIdSchema, at: InstantSchema, lockId: ScorerLockIdSchema, token: z.string(), sessionKey: z.string() })),
  /** Idempotency of score events: the last sequence number accepted and the body of every event seen, by `clientId`. */
  scoring: z.record(z.string(), z.object({ lastSeq: z.number().int().nullable(), seen: z.record(z.string(), z.string()) })),
  /** What a confirmed result moved each player's rating by, so that a correction can take it back. */
  ratingMoves: z.record(z.string(), z.record(z.string(), z.number())),
  /** The seeding order an organiser set for a category. */
  seeds: z.record(z.string(), z.array(EntryIdSchema)),
  scheduleDrafts: z.record(z.string(), ScheduleDraftSchema),
  /** What a `clientId` already made: "tournament:<clientId>" and "enquiry:<clientId>" to the id; "enquiry-origin:<id>" to the device that sent it (SEC-15). */
  clientIds: z.record(z.string(), z.string()),
  everFollowed: z.array(UserIdSchema),
  push: z.record(z.string(), z.json()),
  /** Things the clock did once: "window-open:tie-03:team-sls:<opensAt>". */
  flags: z.record(z.string(), z.literal(true)),
  /** Payments the gateway has not answered yet; the "webhook" captures them when their time comes. */
  pendingCaptures: z.array(z.object({ orderId: OrderIdSchema, method: CheckoutMethodSchema, at: InstantSchema })),
  ticker: z.object({ isOn: z.boolean(), seed: z.number().int(), step: z.number().int() }),
  /** The mock time up to which the clock's own work (windows opening, holds ending) has been done. */
  sweptAt: InstantSchema,
});
export type Runtime = z.infer<typeof RuntimeSchema>;

export const DbSchema = SeedSchema.extend({
  runtime: RuntimeSchema,
  /**
   * Every live login, by its secret key (what the backend reads from the session's token; a scorer lock is bound
   * to it, SEC-04). Each tab points at its own key (`core.ts`), so one browser holds an organiser, a referee, an
   * owner and a player tab at once (D-C14), and a login in one tab never changes another's. One cell per session.
   */
  sessions: z.record(z.string(), SessionSchema),
});
export type Db = z.infer<typeof DbSchema>;

const numberIn = (id: string) => Number(id.match(/(\d+)$/)?.[1] ?? 0);
const highest = (ids: readonly string[]) => ids.reduce((max, id) => Math.max(max, numberIn(id)), 0);

export function dbFromSeed(seed: Seed, tickerSeed = 2026): Db {
  return {
    ...seed,
    runtime: {
      counters: {
        entry: highest(seed.entries.map((e) => e.number)),
        entryRow: highest(seed.entries.map((e) => e.id)),
        order: highest(seed.orders.map((o) => o.id)),
        payment: highest(seed.payments.map((p) => p.id)),
        refund: highest(seed.refunds.map((r) => r.id)),
        audit: highest(seed.audit.map((a) => a.id)),
        alert: highest(seed.alerts.map((a) => a.id)),
        tie: highest(seed.ties.map((t) => t.id)),
        media: highest(seed.media.map((m) => m.id)),
      },
      codeRequests: [],
      codeLocks: {},
      pinAttempts: {},
      demoPins: {},
      // The links of the invites the seed left open, so they can be opened like any other.
      partnerTokens: Object.fromEntries(seed.entries.filter((e) => e.partnerInvite && e.partnerInvite.confirmedAt === null).map((e) => [`partner-seed-${e.id}`, e.id])),
      squadTokens: Object.fromEntries(
        seed.teams.flatMap((team) => team.squad.filter((m) => m.inviteStatus === 'sent').map((m) => [`squad-seed-${team.id}-${m.playerId}`, { teamId: team.id, playerId: m.playerId }])),
      ),
      // The seed's leagues have captain links, like any league published since.
      captainKeys: Object.fromEntries(seed.tournaments.filter((t) => t.type === 'league').map((t) => [t.id, `captain-seed-${t.id}`])),
      scorers: {},
      scoring: {},
      ratingMoves: {},
      seeds: {},
      scheduleDrafts: {},
      clientIds: {},
      everFollowed: seed.follows.filter((f) => f.matchIds.length + f.tournaments.length > 0).map((f) => f.userId),
      push: {},
      flags: {},
      pendingCaptures: [],
      ticker: { isOn: true, seed: tickerSeed, step: 0 },
      sweptAt: seed.anchor.snapshotAt,
    },
    sessions: {},
  };
}

/**
 * The store cut into cells: one for each table, and one for each match log, each photo's bytes, each part
 * of `runtime` and each session, so a rally saves and sends a few kilobytes, not the megabyte the store is, and
 * two tabs that log in at once write two cells, never one over the other.
 */
const NESTED = ['logs', 'mediaData', 'runtime', 'sessions'] as const;
type Nested = (typeof NESTED)[number];
const isNested = (table: string): table is Nested => (NESTED as readonly string[]).includes(table);

export function cellsOf(db: Db): Map<string, unknown> {
  const cells = new Map<string, unknown>();
  for (const [table, value] of Object.entries(db)) {
    if (isNested(table)) for (const [key, inner] of Object.entries(value as Record<string, unknown>)) cells.set(`${table}/${key}`, inner);
    else cells.set(table, value);
  }
  return cells;
}

/** Puts a cell into the store; `undefined` takes a match log out. */
export function applyCell(db: Db, key: string, value: unknown): void {
  const [table = '', inner] = key.split('/');
  const target = db as unknown as Record<string, Record<string, unknown>>;
  if (inner === undefined) (db as unknown as Record<string, unknown>)[table] = value;
  else if (value === undefined) delete target[table]?.[inner];
  else (target[table] as Record<string, unknown>)[inner] = value;
}

/** The schema a stored cell must still fit, or null for a key this version of the store does not have. */
export function cellSchema(key: string): z.ZodType | null {
  const [table = '', inner] = key.split('/');
  if (table === 'logs' && inner) return z.array(MatchEventSchema);
  if (table === 'mediaData' && inner) return DataUrlSchema;
  if (table === 'sessions' && inner) return SessionSchema;
  if (table === 'runtime' && inner) return (RuntimeSchema.shape as Record<string, z.ZodType>)[inner] ?? null;
  if (inner !== undefined || isNested(table)) return null;
  return (SeedSchema.shape as Record<string, z.ZodType>)[table] ?? null;
}

/** An empty store to put cells into. */
export function emptyDb(seed: Seed): Db {
  const db = dbFromSeed(seed);
  db.logs = {};
  db.mediaData = {};
  return db;
}
