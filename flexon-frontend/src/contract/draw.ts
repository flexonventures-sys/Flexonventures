import { z } from 'zod';

import { InstantSchema } from './common';
import { CategoryIdSchema, CourtNumberSchema, EntryIdSchema, MatchIdSchema, TieIdSchema, TournamentIdSchema } from './ids';
import { MatchStatusSchema } from './match';
import { RoundSchema } from './round';
import { BracketMatchSchema, PairSchema, SideSchema, StandingRowSchema, ThirdPlaceSchema, type TieBreak, TieBreakSchema } from './rules';
import { GroupCountSchema, QualifiersSchema } from './tournament';

/**
 * One draw per category (the prototype had one per tournament). `groups` are entry ids as the draw engine
 * makes them: `groups[0]` is Group A. Editable while `draft`.
 */
export const DrawSchema = z.object({
  tournamentId: TournamentIdSchema,
  categoryId: CategoryIdSchema,
  groupCount: GroupCountSchema,
  qualifiersPerGroup: QualifiersSchema,
  /** Production: how many of the best next-placed entries across the groups also go through. Absent: none. */
  wildcards: z.number().int().min(0).max(32).optional(),
  groups: z.array(z.array(EntryIdSchema)),
  /** The organiser's order for entries that nothing else separates (audit question 7). */
  manualOrder: z.array(EntryIdSchema),
  status: z.enum(['draft', 'confirmed']),
  /** After the knockout (G-16): nothing, a third-place match, or a consolation bracket (15.B.2). Absent: none. */
  thirdPlace: ThirdPlaceSchema.optional(),
  generatedAt: InstantSchema,
  confirmedAt: InstantSchema.nullable(),
});
export type Draw = z.infer<typeof DrawSchema>;

export const DrawViewSchema = DrawSchema.extend({
  /** Display names by entry id, for example "Sen / Mehta". */
  names: z.record(EntryIdSchema, z.string()),
});

/**
 * Production: a round of a round-by-round format (Swiss, King of the Court, Americano ...) made from the results so
 * far, as matches on the courts. `byes` are the display names of those who sit this round out.
 */
export const NextRoundSchema = z.object({
  categoryId: CategoryIdSchema,
  round: z.number().int().min(1),
  matchCount: z.number().int().min(1),
  byes: z.array(z.string()),
});
export type NextRound = z.infer<typeof NextRoundSchema>;

/** Production: a category's second chance: whether the groups are over, who may come back (best first), and the category made for it. */
export const SecondChanceSchema = z.object({
  categoryId: CategoryIdSchema,
  isReady: z.boolean(),
  madeCategoryId: CategoryIdSchema.nullable(),
  candidates: z.array(z.object({ entryId: EntryIdSchema, name: z.string(), group: z.number().int().min(0), rank: z.number().int().min(1) })),
});
export type SecondChance = z.infer<typeof SecondChanceSchema>;
export const MakeSecondChanceInputSchema = z.object({ categoryId: CategoryIdSchema, entryIds: z.array(EntryIdSchema).min(2).max(128) });
export const SecondChanceMadeSchema = z.object({ categoryId: CategoryIdSchema, matchCount: z.number().int().min(1) });

export const GenerateDrawInputSchema = DrawSchema.pick({ categoryId: true, groupCount: true, qualifiersPerGroup: true, wildcards: true, thirdPlace: true });
/** Seed 1 first. Entries left out are drawn at random. */
export const SetSeedsInputSchema = z.object({ categoryId: CategoryIdSchema, entryIds: z.array(EntryIdSchema) });
const CellSchema = z.object({ group: z.number().int().min(0), index: z.number().int().min(0) });
export const SwapDrawInputSchema = z.object({ categoryId: CategoryIdSchema, a: CellSchema, b: CellSchema });
export const SetManualOrderInputSchema = z.object({ categoryId: CategoryIdSchema, entryIds: z.array(EntryIdSchema) });
export const SetKnockoutSideInputSchema = z.object({
  categoryId: CategoryIdSchema,
  /** The bracket match, in the draw engine's ids ("r1m3"). */
  bracketMatchId: z.string().min(1).max(20),
  side: SideSchema,
  entryId: EntryIdSchema,
});

/**
 * The order ties on matches won are broken in (D-21, 15.B.4), as the standings engine applies it: what the
 * Rules tab lists. `manual` is the organiser's order; rows still level after it are `unresolved`.
 */
export const TieBreakOrderSchema = z.array(TieBreakSchema);
export const TIE_BREAK_ORDER: TieBreak[] = ['head_to_head', 'point_difference', 'head_to_head_point_difference', 'next_highest_point_difference', 'points_scored', 'manual'];
/** Production preset `matches_points` (team leagues): matches won inside ties, point difference, fewer points conceded, then the organiser's decider. */
export const MATCHES_POINTS_ORDER: TieBreak[] = ['matches_won', 'point_difference', 'fewer_points_against', 'manual'];

/**
 * C-15: computed from confirmed results by the standings engine, never stored. A withdrawn entry is listed
 * last with `removed` set, its results counted for nobody (15.B.4.a).
 */
export const StandingsSchema = z.object({
  tournamentId: TournamentIdSchema,
  categoryId: CategoryIdSchema,
  pointsPerWin: z.number().int(),
  qualifiersPerGroup: z.number().int(),
  tieBreakOrder: TieBreakOrderSchema,
  groups: z.array(
    z.object({
      /** 0-based: 0 is Group A. */
      group: z.number().int().min(0),
      isComplete: z.boolean(),
      rows: z.array(StandingRowSchema.extend({ name: z.string() })),
    }),
  ),
});

/**
 * A match of the draw engine's bracket plus what a bracket card shows. In a league's playoffs a card is a
 * tie: `tieId` is set, `matchId` is null, the slots hold the teams' entries and `games` stays empty.
 */
export const BracketMatchViewSchema = BracketMatchSchema.extend({
  /** The stored match, once the schedule is published. */
  matchId: MatchIdSchema.nullable(),
  tieId: TieIdSchema.nullable(),
  matchRound: RoundSchema,
  /** A pair's name once known; null while the slot waits (its `source` says for whom). */
  names: z.tuple([z.string().nullable(), z.string().nullable()]),
  status: MatchStatusSchema,
  games: z.array(PairSchema),
  scheduledAt: InstantSchema.nullable(),
  court: CourtNumberSchema.nullable(),
});
export const BracketViewSchema = z.object({
  tournamentId: TournamentIdSchema,
  categoryId: CategoryIdSchema,
  /** `rounds[0]` is the first knockout round; the last one holds the final. */
  rounds: z.array(z.array(BracketMatchViewSchema)),
  thirdPlace: BracketMatchViewSchema.nullable(),
  /** The consolation bracket's rounds (15.B.2) when the draw has one; empty otherwise. */
  consolation: z.array(z.array(BracketMatchViewSchema)),
});
