import { z } from 'zod';

/**
 * Where a match sits in its category. Views write the label ("Quarter-final 3", "Group B") from this with
 * the format engine, so no English label travels through the API.
 */
export const RoundSchema = z.object({
  /** `knockout` is a round before the quarter-finals; the match's `bracketMatchId` ("r1m5") says which. */
  kind: z.enum(['group', 'knockout', 'quarter_final', 'semi_final', 'final', 'tie', 'round']),
  /** 0-based group index for group matches, as in the engines: 0 is Group A. */
  group: z.number().int().min(0).nullable(),
  /** 1-based number inside the round: quarter-final 3, semi-final 1; the number of the round for tie and `round` matches (a round-by-round format: Swiss, Americano). Null for groups and finals. */
  number: z.number().int().min(1).nullable(),
});
export type Round = z.infer<typeof RoundSchema>;
