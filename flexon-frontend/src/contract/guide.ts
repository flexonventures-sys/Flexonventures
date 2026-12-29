/** Production: IV-AI, the Tournament Builder Guide (organiser only). */
import { z } from 'zod';

import { LocalDateSchema, LocalTimeSchema, SportKeySchema } from './common';
import { FormatIdSchema } from './formats';
import { PlayoffPlanSchema, ROUND_KEYS, ScoringTypeSchema, ThirdPlaceSchema } from './rules';

export const GuideMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().min(1).max(12_000),
});
export type GuideMessage = z.infer<typeof GuideMessageSchema>;

/** The largest file IV-AI takes. It is read on the device, so what is sent is far smaller. */
export const GUIDE_FILE_MAX_BYTES = 10 * 1024 * 1024;
/** The pictures of a PDF's pages that may be sent with a question, and all of them together (as characters). */
export const GUIDE_PAGES_MAX = 24;
export const GUIDE_PAGES_MAX_CHARS = 3_200_000;

/**
 * A format the organiser uploaded, read on the device: Word and text files as `text`; a PDF as the `text` of its
 * pages, and a picture of each page that has little or none (a designed or scanned handbook), as JPEG data URLs.
 * `data` is a small PDF as base64, from a web app that could not read it.
 */
export const GuideAttachmentSchema = z
  .object({
    name: z.string().min(1).max(160),
    kind: z.enum(['pdf', 'text']),
    text: z.string().max(80_000).optional(),
    data: z.string().max(4_200_000).optional(),
    pages: z
      .array(z.string().regex(/^data:image\/jpeg;base64,/).max(1_200_000))
      .max(GUIDE_PAGES_MAX)
      .optional(),
  })
  .refine((a) => (a.kind === 'pdf' ? !!(a.data || a.text || a.pages?.length) : !!a.text), { message: 'The file has no content', path: ['data'] })
  .refine((a) => (a.pages ?? []).reduce((sum, p) => sum + p.length, 0) <= GUIDE_PAGES_MAX_CHARS, { message: 'The pages are too large together', path: ['pages'] });
export type GuideAttachment = z.infer<typeof GuideAttachmentSchema>;

export const GuideAskInputSchema = z
  .object({
    /** The conversation so far, oldest first; the last message is the organiser's. */
    messages: z.array(GuideMessageSchema).min(1).max(30),
    attachment: GuideAttachmentSchema.nullable().optional(),
  })
  .refine((i) => i.messages[i.messages.length - 1]?.role === 'user', { message: 'The last message must be the organiser’s', path: ['messages'] });
export type GuideAskInput = z.infer<typeof GuideAskInputSchema>;

// ---------- a plan the builder can be filled from ----------

/** A field a plan may leave out or get wrong: a bad value is dropped, never the whole plan. */
const maybe = <S extends z.ZodType>(schema: S) => schema.nullish().catch(undefined);
const whole = (min: number, max: number) => z.coerce.number().int().min(min).max(max);
const text = (max: number) => z.string().trim().min(1).transform((s) => s.slice(0, max));

const PlanScoringSchema = z.object({
  type: maybe(ScoringTypeSchema),
  target: maybe(whole(1, 99)),
  bestOf: maybe(whole(1, 9).refine((n) => n % 2 === 1)),
  /** The score each at which the golden point, cap or tie-break is played; 0 for "win by 2, no golden point". */
  goldenAt: maybe(whole(0, 99)),
  /** Tennis and padel: the match tie-break in place of the last set; 0 for a full set. */
  decidingTo: maybe(whole(0, 21)),
});
const PlanRoundsSchema = z.partialRecord(z.enum(ROUND_KEYS), PlanScoringSchema.nullish().catch(undefined));
const PlanPrizeSchema = z.object({ place: text(60), amount: maybe(whole(0, 99_999_999)), note: maybe(text(160)) });

export const PlanCategorySchema = z.object({
  name: text(80),
  plays: maybe(z.enum(['singles', 'doubles'])),
  who: maybe(z.enum(['men', 'women', 'mixed', 'open'])),
  max: maybe(whole(1, 512)),
  min: maybe(whole(2, 512)),
  fee: maybe(whole(0, 9_999_999)),
  earlyFee: maybe(whole(0, 9_999_999)),
  earlyUntil: maybe(LocalDateSchema),
  ratingMin: maybe(z.coerce.number().min(1).max(8)),
  ratingMax: maybe(z.coerce.number().min(1).max(8)),
  ageMin: maybe(whole(5, 99)),
  ageMax: maybe(whole(5, 99)),
  pairAge: maybe(whole(10, 99)),
  ageOn: maybe(LocalDateSchema),
  format: maybe(FormatIdSchema),
  rounds: maybe(whole(1, 30)),
  groups: maybe(whole(1, 32)),
  through: maybe(whole(1, 16)),
  wildcards: maybe(whole(0, 32)),
  thirdPlace: maybe(ThirdPlaceSchema),
  day: maybe(LocalDateSchema),
  from: maybe(LocalTimeSchema),
  until: maybe(LocalTimeSchema),
  prizes: maybe(z.array(PlanPrizeSchema).max(30)),
  /** Only players the organiser invites. */
  invited: maybe(z.boolean()),
  /** Cash for every match won, by round, in rupees. */
  winCash: maybe(z.partialRecord(z.enum(ROUND_KEYS), whole(0, 9_999_999).nullish().catch(undefined))),
  secondChance: maybe(z.object({ places: maybe(whole(2, 128)), fee: maybe(whole(0, 9_999_999)), groups: maybe(whole(0, 16)), note: maybe(text(200)) })),
  scoring: maybe(PlanScoringSchema),
  roundScoring: maybe(PlanRoundsSchema),
});
export type PlanCategory = z.infer<typeof PlanCategorySchema>;

export const PlanTieMatchSchema = z.object({
  name: text(60),
  who: maybe(z.enum(['mens', 'womens', 'mixed', 'open', 'veteran'])),
  players: maybe(whole(1, 2)),
  /** The places' squad categories by letter, strongest A: "AB", "C". */
  tiers: maybe(z.string().regex(/^[A-F]{1,2}$/)),
  target: maybe(whole(1, 99)),
  scoring: maybe(ScoringTypeSchema),
  stage: maybe(z.enum(['round_robin', 'second_group', 'playoffs'])),
});

export const PlanLeagueSchema = z.object({
  teams: maybe(whole(2, 64)),
  teamFee: maybe(whole(0, 9_999_999)),
  playerFee: maybe(whole(0, 9_999_999)),
  squadMin: maybe(whole(1, 30)),
  squadMax: maybe(whole(1, 30)),
  minMen: maybe(whole(0, 30)),
  minWomen: maybe(whole(0, 30)),
  minVeterans: maybe(whole(0, 30)),
  veteranAge: maybe(whole(30, 90)),
  tiers: maybe(z.array(z.object({ name: text(24), count: maybe(whole(0, 30)) })).min(1).max(6)),
  matches: maybe(z.array(PlanTieMatchSchema).min(1).max(15)),
  groups: maybe(whole(1, 16)),
  table: maybe(z.enum(['per_group', 'combined'])),
  playoffs: maybe(z.union([PlayoffPlanSchema, z.literal('none')])),
  playoffTeams: maybe(whole(2, 32)),
  secondThrough: maybe(whole(1, 8)),
  secondGroups: maybe(whole(1, 16)),
  secondSilver: maybe(z.boolean()),
  pointsBasis: maybe(z.enum(['tie', 'match'])),
  tieWin: maybe(whole(1, 20)),
  matchWin: maybe(whole(0, 10)),
  closeLoss: maybe(whole(0, 10)),
  closeMargin: maybe(whole(0, 20)),
  sweepBonus: maybe(whole(0, 10)),
  trump: maybe(whole(0, 10)),
  mixedAdvantage: maybe(whole(0, 5)),
  tieBreaks: maybe(z.enum(['official', 'matches_points'])),
  onePlayerOneMatch: maybe(z.boolean()),
  lineupFinal: maybe(z.boolean()),
  lineupWindow: maybe(whole(5, 240)),
  stopOnceWon: maybe(z.boolean()),
  prizes: maybe(z.array(PlanPrizeSchema).max(30)),
});

/**
 * What IV-AI read from a format, as the builder can take it: every field optional, nothing published. The organiser
 * opens it in the builder, checks each step and publishes.
 */
export const BuilderPlanSchema = z.object({
  sport: maybe(SportKeySchema),
  /** "tournament", any mix of events, reads as 'doubles'. */
  type: maybe(z.preprocess((v) => (v === 'tournament' ? 'doubles' : v), z.enum(['singles', 'doubles', 'league']))),
  name: maybe(text(80)),
  startsOn: maybe(LocalDateSchema),
  endsOn: maybe(LocalDateSchema),
  venue: maybe(text(120)),
  courts: maybe(whole(1, 24)),
  firstMatch: maybe(LocalTimeSchema),
  dayEnds: maybe(LocalTimeSchema),
  matchMinutes: maybe(whole(10, 120)),
  restMinutes: maybe(whole(0, 60)),
  walkoverMinutes: maybe(whole(0, 60)),
  stage: maybe(z.enum(['rr', 'ko', 'groups'])),
  groups: maybe(whole(1, 32)),
  through: maybe(whole(1, 16)),
  wildcards: maybe(whole(0, 32)),
  thirdPlace: maybe(ThirdPlaceSchema),
  deuce: maybe(z.enum(['advantage', 'golden', 'star'])),
  scoring: maybe(PlanScoringSchema),
  roundScoring: maybe(PlanRoundsSchema),
  categories: maybe(z.array(PlanCategorySchema).max(60)),
  league: maybe(PlanLeagueSchema),
  rules: maybe(z.array(z.object({ label: text(120), text: text(4000) })).max(40)),
  entriesOpen: maybe(LocalDateSchema),
  entriesClose: maybe(LocalDateSchema),
  approval: maybe(z.enum(['auto', 'manual'])),
  whenFull: maybe(z.enum(['waitlist', 'close'])),
});
export type BuilderPlan = z.infer<typeof BuilderPlanSchema>;

export const GuideReplySchema = z.object({
  /** Markdown: headings, bullets and bold. */
  text: z.string(),
  /** `ai`: the language model answered; `offline`: FLEXON's own reading (the model is not connected). */
  source: z.enum(['ai', 'offline']),
  /** The sport IV-AI read from the format, when it found one. */
  sport: SportKeySchema.nullable(),
  /** The format as the builder can be filled from it; null for an answer to a question. */
  plan: BuilderPlanSchema.nullable().optional(),
});
export type GuideReply = z.infer<typeof GuideReplySchema>;
