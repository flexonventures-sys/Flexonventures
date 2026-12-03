import { z } from 'zod';

import { TeamIdSchema } from './ids';

/** Colours come from theme tokens, never hex. */
export const CrestSchema = z.object({
  initials: z.string().min(1).max(3),
  tone: z.enum(['ball', 'white', 'play', 'builds', 'events', 'venues']),
});

/** The small shape used wherever a team is named. Kept apart from `team.ts` so `match.ts` can use it. */
export const TeamRefSchema = z.object({
  id: TeamIdSchema,
  name: z.string().min(2).max(60),
  crest: CrestSchema,
});
export type TeamRef = z.infer<typeof TeamRefSchema>;
