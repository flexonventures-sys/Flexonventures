import { z } from 'zod';

import { InstantSchema, LocalTimeSchema } from './common';
import { CategoryIdSchema, CourtNumberSchema, TournamentIdSchema } from './ids';
import { RoundSchema } from './round';
import { ClashSchema, ScheduleSlotSchema } from './rules';

/** One slot of the schedule engine plus what a row of the draft shows. `fixtureId` is stable while the draft lives. */
export const DraftSlotSchema = ScheduleSlotSchema.extend({
  categoryId: CategoryIdSchema,
  round: RoundSchema,
  /** Pair names, or null while a knockout side is not known. */
  sideNames: z.tuple([z.string().nullable(), z.string().nullable()]),
});

/** A schedule that is not published yet. Publishing turns every slot into a match and alerts followers. */
export const ScheduleDraftSchema = z.object({
  tournamentId: TournamentIdSchema,
  status: z.enum(['draft', 'published']),
  firstMatchTime: LocalTimeSchema,
  matchMinutes: z.number().int(),
  /** Rest between a player's matches (21.G); a shorter gap is a `rest` clash. */
  minRestMinutes: z.number().int().min(0).max(60).default(10),
  slots: z.array(DraftSlotSchema),
  /** Fixtures that did not fit into the tournament's days. */
  unscheduled: z.array(z.string()),
  /** Every clash of the draft as it stands. A clash never blocks: the organiser decides. */
  clashes: z.array(ClashSchema),
});

export const BuildScheduleInputSchema = z.object({
  tournamentId: TournamentIdSchema,
  firstMatchTime: LocalTimeSchema,
  matchMinutes: z.number().int().min(10).max(120),
  /** Rest a player should have between matches (21.G). Absent: 10. */
  minRestMinutes: z.number().int().min(0).max(60).optional(),
});
export const MoveSlotInputSchema = z.object({
  tournamentId: TournamentIdSchema,
  fixtureId: z.string().min(1),
  startsAt: InstantSchema,
  court: CourtNumberSchema,
});
export const PublishedScheduleSchema = z.object({
  tournamentId: TournamentIdSchema,
  matchCount: z.number().int().min(0),
  publishedAt: InstantSchema,
});
