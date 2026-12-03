import { z } from 'zod';

import { InstantSchema, LocalDateSchema, UrlSchema } from './common';
import { PinSchema } from './court';
import {
  CategoryIdSchema,
  CourtNumberSchema,
  DeviceIdSchema,
  EntryIdSchema,
  MatchIdSchema,
  PlayerIdSchema,
  ScorerLockIdSchema,
  ScorerTokenSchema,
  TieIdSchema,
  TournamentIdSchema,
  UserIdSchema,
} from './ids';
import { PlayerRefSchema } from './player';
import { RoundSchema } from './round';
import {
  ForfeitStateSchema,
  MatchEventSchema,
  MatchResultSchema,
  MatchStateSchema,
  MatchStatsSchema,
  PairSchema,
  ScoringRulesSchema,
  SideSchema,
  SlotSourceSchema,
  WalkoverStateSchema,
  WindowStateSchema,
} from './rules';
import { TeamRefSchema } from './team-ref';

/**
 * Shown as "Scheduled", "Called to court", "Live, scoring open", "Suspended", "Completed, locked". `called`: the
 * organiser called the match to its court (`calledAt`) and it has not started; the late-arrival clock runs (D-22).
 * `suspended`: play was stopped (ORG-075, 21.H, `suspension` says when and why); the score, server and time-outs
 * are kept, the court stays taken, and `matches.resume` makes it `live` again.
 */
export const MatchStatusSchema = z.enum(['scheduled', 'called', 'live', 'suspended', 'completed']);
export type MatchStatus = z.infer<typeof MatchStatusSchema>;

/**
 * One side of a match. `entryId` is null until the side is decided; `source` then says where it will come
 * from, in the draw engine's terms (a group position or the winner of a bracket match).
 * `playerIds` are the people on court: the entry's players, or the lineup pick of a league tie from its start.
 */
export const MatchSideSchema = z.object({
  entryId: EntryIdSchema.nullable(),
  playerIds: z.array(PlayerIdSchema).max(2),
  source: SlotSourceSchema.nullable(),
});
export type MatchSide = z.infer<typeof MatchSideSchema>;

/**
 * ORG-075, rulebook 21.H: play stopped by the organiser (rain, light, safety), while the match is `suspended`.
 * The score, the server and the time-outs are kept as the log has them; the scorer takes no tap and the result
 * cannot be confirmed until `matches.resume`.
 */
export const SuspensionSchema = z.object({ at: InstantSchema, reason: z.string().min(3).max(200) });
export type Suspension = z.infer<typeof SuspensionSchema>;

/** When and where a match is due. */
export const MatchSlotSchema = z.object({ scheduledAt: InstantSchema, court: CourtNumberSchema });

/** The engine's result plus who locked it and when. C-27: a walkover is a flag with straight games at nil. */
export const ConfirmedResultSchema = MatchResultSchema.extend({
  walkoverReason: z.string().max(200).nullable(),
  confirmedAt: InstantSchema,
  /** The referee's or organiser's name. */
  confirmedBy: z.string().max(80),
});
export type ConfirmedResult = z.infer<typeof ConfirmedResultSchema>;

/** L-12: only organisers correct a result; every correction is kept. */
export const CorrectionSchema = z.object({
  at: InstantSchema,
  by: UserIdSchema,
  byName: z.string(),
  reason: z.string().min(3).max(200),
  before: MatchResultSchema,
  after: MatchResultSchema,
});

/**
 * The stored match. The score is not stored: it is the replay of the match's event log by the scoring
 * engine (`MatchState`). Timeouts are events of that log too.
 */
export const MatchSchema = z.object({
  id: MatchIdSchema,
  tournamentId: TournamentIdSchema,
  categoryId: CategoryIdSchema,
  /** League tie matches only: the tie, and which of the league's tie matches this is. */
  tieId: TieIdSchema.nullable(),
  tieMatchId: z.string().max(40).nullable(),
  round: RoundSchema,
  /** Knockout matches only: the id of this match in the draw engine's bracket, for example "r1m3". */
  bracketMatchId: z.string().max(20).nullable(),
  court: CourtNumberSchema,
  scheduledAt: InstantSchema,
  status: MatchStatusSchema,
  sides: z.tuple([MatchSideSchema, MatchSideSchema]),
  rules: ScoringRulesSchema,
  firstServer: SideSchema,
  /** When the organiser called the match to its court; the late-arrival clock runs from here (D-22). */
  calledAt: InstantSchema.nullable(),
  /** D-22, 16.M: minutes the organiser added to the late-arrival clock; both forfeit steps move by this much. */
  callExtendedMinutes: z.number().int().min(0).max(120).default(0),
  /** Set while play is suspended (ORG-075); null otherwise. */
  suspension: SuspensionSchema.nullable().default(null),
  startedAt: InstantSchema.nullable(),
  completedAt: InstantSchema.nullable(),
  result: ConfirmedResultSchema.nullable(),
  movedFrom: MatchSlotSchema.extend({ movedAt: InstantSchema }).nullable(),
  corrections: z.array(CorrectionSchema),
});
export type Match = z.infer<typeof MatchSchema>;

export const MatchViewSchema = MatchSchema.extend({
  tournamentName: z.string(),
  categoryName: z.string(),
  players: z.tuple([z.array(PlayerRefSchema), z.array(PlayerRefSchema)]),
  /** "Sen / Mehta", a team name, or null while the side is not decided. */
  sideNames: z.tuple([z.string().nullable(), z.string().nullable()]),
  /** League tie matches: the two teams. */
  teams: z.tuple([TeamRefSchema, TeamRefSchema]).nullable(),
  /** The replay of the log: points, games, server, call, timeouts left. */
  score: MatchStateSchema,
  /** Events in the log so far. */
  eventCount: z.number().int().min(0),
  /** The slot length of the tournament: the court board shows elapsed against this. */
  plannedMinutes: z.number().int().min(1),
  refereeName: z.string().nullable(),
  streamUrl: UrlSchema.nullable(),
  /** C-27's one-step walkover, kept for views that have not moved to `forfeit`. Null once the match has started. */
  walkover: WalkoverStateSchema.nullable(),
  /**
   * D-22 late arrival, from the call: whether the organiser may award a game forfeit or a match forfeit now
   * (`matches.awardGameForfeit`, `matches.awardMatchForfeit`), and when each becomes available. Null until the
   * match is called and once it has started.
   */
  forfeit: ForfeitStateSchema.nullable(),
  isFollowed: z.boolean(),
  /** ORG-070: whether each side's entry is checked in at the desk today; both true reads "ready to call". */
  checkIn: z.tuple([z.boolean(), z.boolean()]),
});
export type MatchView = z.infer<typeof MatchViewSchema>;

/**
 * The Matches list groups by tournament, then court, with "Following" pinned on top (research 4.5): rows
 * carry `tournamentId`, `court` and `isFollowed`, and come back ordered by status (live first), then time.
 */
export const MatchFilterSchema = z.object({
  tournamentId: TournamentIdSchema.optional(),
  categoryId: CategoryIdSchema.optional(),
  status: MatchStatusSchema.optional(),
  court: CourtNumberSchema.optional(),
  playerId: PlayerIdSchema.optional(),
  tieId: TieIdSchema.optional(),
  /** A day at the venue. */
  day: LocalDateSchema.optional(),
  /** Only matches the caller follows, directly or through a tournament or category. */
  isFollowed: z.boolean().optional(),
  /** Case-insensitive match on player and team names and the match id. */
  query: z.string().max(60).optional(),
  /** `live_first` (the default): live first, then by time. `newest`: the latest first (finished by when they finished), for Results. */
  sort: z.enum(['live_first', 'newest']).optional(),
});
export const MatchRefInputSchema = z.object({ matchId: MatchIdSchema });

/** One line of the match feed: an event of the log and the state after it. */
export const FeedItemSchema = z.object({ event: MatchEventSchema, state: MatchStateSchema });
export type FeedItem = z.infer<typeof FeedItemSchema>;

/** The engine's stats plus what the log's clock adds. */
export const MatchStatsViewSchema = MatchStatsSchema.extend({
  timeoutsTaken: PairSchema,
  durationSeconds: z.number().int().min(0).nullable(),
});

/** Takes the last rally `undoes` out of the log. Sending it again changes nothing. */
export const UndoEventSchema = z.object({
  type: z.literal('undo'),
  clientId: z.string().min(1).max(120),
  seq: z.number().int().min(0),
  at: InstantSchema,
  /** `clientId` of the rally to remove. */
  undoes: z.string().min(1).max(120),
});

/**
 * "Undo to" (Case 3-26): takes every rally from `from` (a rally's `clientId`) to the end out of the log;
 * time-outs, penalties and the other events stay. `scoring.describeUndoTo` says what it removes first.
 */
export const UndoToEventSchema = z.object({
  type: z.literal('undo_to'),
  clientId: z.string().min(1).max(120),
  seq: z.number().int().min(0),
  at: InstantSchema,
  from: z.string().min(1).max(120),
});

/**
 * One tap on the scorer: every event kind of the engine's log (rally, time-out of any kind, the pre-match
 * setup, a game's starting servers, an end change, a penalty, a retirement, a game or match forfeit), an undo
 * of the last rally, or an undo to an earlier rally. Every event has a `clientId` made once on the scoring
 * device (the idempotency key: the same event sent twice is stored once) and a `seq` that orders the events of
 * a match, so a replayed offline queue lands exactly once and in order.
 */
export const ScoreEventSchema = z.discriminatedUnion('type', [...MatchEventSchema.options, UndoEventSchema, UndoToEventSchema]);
export type ScoreEvent = z.infer<typeof ScoreEventSchema>;

/** A score event's `clientId` is at most 120 characters (SEC-20); it never holds a device id (SEC-04). */
export const CLIENT_ID_MAX = 120;

/**
 * SEC-04: `scorerToken` is what `scoring.claim` gave this caller. Without it a write is taken only while nobody
 * holds the scorer, as a claim would be; with it, the token must be the lock's and the session the one that claimed it.
 */
const ScorerTokenField = ScorerTokenSchema.optional();

/**
 * A batch from one scoring device. The same `clientId` with a different body is `idempotency_mismatch`;
 * an undone `clientId` is never accepted again.
 */
export const SubmitScoreInputSchema = z.object({
  matchId: MatchIdSchema,
  scorerToken: ScorerTokenField,
  events: z
    .array(ScoreEventSchema)
    .min(1)
    .max(200)
    .refine((events) => events.every((e) => e.clientId.length <= CLIENT_ID_MAX), { message: `A clientId is at most ${CLIENT_ID_MAX} characters` }),
});
export type SubmitScoreInput = z.infer<typeof SubmitScoreInputSchema>;

export const ScorerStateSchema = z.object({
  matchId: MatchIdSchema,
  court: CourtNumberSchema,
  status: MatchStatusSchema,
  /** The lock of the one device that may score this match, as an opaque id; null when nobody holds it (REF-012, SEC-04). */
  lockedBy: ScorerLockIdSchema.nullable(),
  score: MatchStateSchema,
  eventCount: z.number().int().min(0),
  /** `seq` of the last event in the log; the device numbers its next event after it. Null for an empty log. */
  lastSeq: z.number().int().min(0).nullable(),
  /**
   * SEC-04: only in the answer to `scoring.claim`, to the caller that holds the scorer: the token its writes send.
   * Bound to the session that claimed; kept in memory only. Never in `getCourt`, `submit`, `release` or a channel.
   */
  scorerToken: ScorerTokenSchema.optional(),
});
export type ScorerState = z.infer<typeof ScorerStateSchema>;

/** What a referee's screen shows for their court (C-33): the match on it, its scorer, and what is next. */
export const CourtScorerSchema = z.object({
  court: CourtNumberSchema,
  refereeName: z.string(),
  /** The live match, or the one just played that still waits for "Confirm result". */
  current: MatchViewSchema.nullable(),
  scorer: ScorerStateSchema.nullable(),
  next: MatchViewSchema.nullable(),
});

export const CourtRefInputSchema = z.object({ court: CourtNumberSchema });
export const ScorerInputSchema = z.object({ matchId: MatchIdSchema, scorerToken: ScorerTokenField });
/**
 * `deviceId` names the device (a label: the organiser's court board shows it, it is never broadcast). `force`
 * takes the scorer from another device: an organiser may; a referee must also send the court's `pin` again
 * (SEC-04), which counts against the PIN lock like a login.
 */
export const ClaimScorerInputSchema = z.object({ matchId: MatchIdSchema, deviceId: DeviceIdSchema, force: z.boolean().optional(), pin: PinSchema.optional() });


/** Sent by the scorer every few seconds while it is open, with the size of its offline queue. */
export const HeartbeatInputSchema = z.object({
  court: CourtNumberSchema,
  deviceId: DeviceIdSchema,
  queuedCount: z.number().int().min(0),
});

/** What the organiser sees of a court's scoring device. `offline` after three missed heartbeats. */
export const RefereeConnectionSchema = z.object({
  state: z.enum(['online', 'offline', 'never']),
  lastSeenAt: InstantSchema.nullable(),
  /** Rallies the device still holds, as of its last heartbeat. */
  queuedCount: z.number().int().min(0),
});
export type RefereeConnection = z.infer<typeof RefereeConnectionSchema>;

/** `court` starts the match on another, free court (research 4.6 "Start on Court 3"): the move and the start are one action. */
export const StartMatchInputSchema = z.object({
  matchId: MatchIdSchema,
  firstServer: SideSchema,
  court: CourtNumberSchema.optional(),
});
export const MoveMatchInputSchema = z.object({
  matchId: MatchIdSchema,
  scheduledAt: InstantSchema,
  court: CourtNumberSchema,
  reason: z.string().max(200).optional(),
});
/**
 * What a move would do, before it is made (the Move sheet): the clash that would refuse it, how many people
 * would be alerted, and for a league tie match the tie's new lineup window (C-26).
 */
export const MovePreviewSchema = z.object({
  /** False when the match already has this slot: nothing would change and nobody would be alerted. */
  isChange: z.boolean(),
  /** The match that makes the move a `schedule_clash`, and whether it is the court or a player; null when the slot is free. */
  clash: z.object({ matchId: MatchIdSchema, reason: z.enum(['court', 'player']) }).nullable(),
  /** Players, followers and (for a tie) owners who would get an alert. */
  alertCount: z.number().int().min(0),
  /** League tie matches only: the tie that moves with the match and its window after the move. */
  tie: z.object({ tieId: TieIdSchema, startsAt: InstantSchema, window: WindowStateSchema }).nullable(),
});
export type MovePreview = z.infer<typeof MovePreviewSchema>;

/** A late-arrival forfeit (D-22): `side` is the side that has not reported. */
export const ForfeitInputSchema = z.object({
  matchId: MatchIdSchema,
  side: SideSchema,
  reason: z.string().min(3).max(200),
});
/** ORG-075: stops play on a live match with a reason; `matches.resume` goes on from the same score. */
export const SuspendMatchInputSchema = z.object({ matchId: MatchIdSchema, reason: SuspensionSchema.shape.reason });
/**
 * ORG-066, D-22, 16.M: gives a called side more time to report. `extendedMinutes` is the whole extension from the
 * call (set, not added), so sending it again changes nothing.
 */
export const ExtendCallInputSchema = z.object({
  matchId: MatchIdSchema,
  extendedMinutes: z.number().int().min(1).max(120),
  reason: z.string().max(200).optional(),
});

/** What "Undo to" would remove: from the rally with this `clientId` to the end. */
export const UndoToInputSchema = z.object({ matchId: MatchIdSchema, from: z.string().min(1) });
/** The referee's confirm step: the score calls that go, and the sentence ("Remove 2 rallies: 4–2–2, 5–2–2"). */
export const UndoToPreviewSchema = z.object({ removedCount: z.number().int().min(0), calls: z.array(z.string()), text: z.string() });

export const WalkoverInputSchema = z.object({
  matchId: MatchIdSchema,
  winner: SideSchema,
  reason: z.string().min(3).max(200),
});
/** Audit question 5: edit the game scores with a reason; the match stays completed. */
export const CorrectResultInputSchema = z.object({
  matchId: MatchIdSchema,
  games: z.array(PairSchema).min(1).max(5),
  reason: z.string().min(3).max(200),
});
