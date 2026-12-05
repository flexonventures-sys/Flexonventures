import { z } from 'zod';

import { InstantSchema, LocalDateSchema } from './common';
import { CourtSchema } from './court';
import { CourtNumberSchema, EntryIdSchema, MatchIdSchema, TeamIdSchema, TieIdSchema, TournamentIdSchema } from './ids';
import { MatchViewSchema, RefereeConnectionSchema } from './match';
import { DaySummarySchema } from './rules';

/**
 * A court on the day board (research 4.6). `called`: a match has been called to the court and not started.
 * `awaiting_confirm`: the last rally is in and the referee has not confirmed the result.
 */
export const CourtStateSchema = z.enum(['free', 'called', 'live', 'awaiting_confirm']);
export type CourtState = z.infer<typeof CourtStateSchema>;

export const CourtBoardSchema = z.object({
  court: CourtNumberSchema,
  refereeName: CourtSchema.shape.refereeName,
  hasStream: z.boolean(),
  state: CourtStateSchema,
  /** The match the state is about; null when the court is free. */
  match: MatchViewSchema.nullable(),
  /** Seconds since the match started, against `match.plannedMinutes`. Null unless it has started. */
  elapsedSeconds: z.number().int().min(0).nullable(),
  referee: RefereeConnectionSchema,
  next: MatchViewSchema.nullable(),
});
export type CourtBoard = z.infer<typeof CourtBoardSchema>;

/** One thing on the day that waits for the organiser. `id` is stable while the thing lasts. */
export const NeedsYouItemSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('entry_review'),
    id: z.string(),
    since: InstantSchema,
    entryId: EntryIdSchema,
    tournamentId: TournamentIdSchema,
    names: z.array(z.string()),
  }),
  /** D-18: a partner hold ended with the partner unconfirmed; the entry waits on the waitlist until a partner confirms. */
  z.object({
    kind: z.literal('partner_hold_ended'),
    id: z.string(),
    since: InstantSchema,
    entryId: EntryIdSchema,
    tournamentId: TournamentIdSchema,
    names: z.array(z.string()),
  }),
  z.object({
    kind: z.literal('referee_offline'),
    id: z.string(),
    since: InstantSchema,
    court: CourtNumberSchema,
    refereeName: z.string(),
    matchId: MatchIdSchema.nullable(),
    queuedCount: z.number().int().min(0),
  }),
  z.object({
    kind: z.literal('court_idle'),
    id: z.string(),
    since: InstantSchema,
    court: CourtNumberSchema,
    /** The match that could go on now. */
    nextMatchId: MatchIdSchema.nullable(),
  }),
  z.object({
    kind: z.literal('lineup_missing'),
    id: z.string(),
    since: InstantSchema,
    tieId: TieIdSchema,
    teamId: TeamIdSchema,
    teamName: z.string(),
    startsAt: InstantSchema,
  }),
  /** C-27's walkover; no longer listed since D-22 (the forfeit items below), kept for older views. */
  z.object({
    kind: z.literal('walkover_available'),
    id: z.string(),
    since: InstantSchema,
    matchId: MatchIdSchema,
    court: CourtNumberSchema,
  }),
  /** D-22: a called side is 10 minutes late (multi-game match): "Game forfeit available". */
  z.object({
    kind: z.literal('game_forfeit_available'),
    id: z.string(),
    since: InstantSchema,
    matchId: MatchIdSchema,
    court: CourtNumberSchema,
  }),
  /** D-22: 15 minutes late (10 in a one-game match): "Match forfeit available". */
  z.object({
    kind: z.literal('match_forfeit_available'),
    id: z.string(),
    since: InstantSchema,
    matchId: MatchIdSchema,
    court: CourtNumberSchema,
  }),
]);
export type NeedsYouItem = z.infer<typeof NeedsYouItemSchema>;

/**
 * The organiser's day in one read: the tiles (from the schedule engine), every court, the queue and what
 * needs a decision. The activity log beside it is `audit.list`.
 */
export const DayBoardSchema = z.object({
  date: LocalDateSchema,
  /** The tournaments with matches on this day, the one with the most matches first: the tournament choice. */
  tournaments: z.array(
    z.object({
      tournamentId: TournamentIdSchema,
      name: z.string(),
      day: z.object({ number: z.number().int().min(1), of: z.number().int().min(1) }).nullable(),
      matchCount: z.number().int().min(0),
    }),
  ),
  /** The tournament `summary` and `upNext` are about: the one asked for, else the first of `tournaments`; null on an empty day. */
  tournamentId: TournamentIdSchema.nullable(),
  summary: DaySummarySchema,
  /** Every court of the venue with whatever is on it, of any tournament. */
  courts: z.array(CourtBoardSchema),
  /** Matches that have not started, in the order they should go on; `matches.start` puts one on its court. */
  upNext: z.array(MatchViewSchema),
  needsYou: z.array(NeedsYouItemSchema),
});
export type DayBoard = z.infer<typeof DayBoardSchema>;

export const DayBoardInputSchema = z.object({
  /** A day at the venue; today when left out. */
  date: LocalDateSchema.optional(),
  tournamentId: TournamentIdSchema.optional(),
});
