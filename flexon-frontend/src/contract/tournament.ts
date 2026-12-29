import { z } from 'zod';

import { InstantSchema, LocalDateSchema, LocalTimeSchema, PaiseSchema, SportKeySchema, TimeZoneSchema, TournamentStatusSchema } from './common';
import { EntryStateSchema } from './entry';
import { FormatIdSchema } from './formats';
import { RegistrationFormSchema } from './form';
import {
  CategoryIdSchema,
  CourtNumberSchema,
  EntryIdSchema,
  MatchIdSchema,
  MediaIdSchema,
  PlayerIdSchema,
  TeamIdSchema,
  TournamentIdSchema,
} from './ids';
import { GALLERY_MAX, MediaRefSchema } from './media';
import { PlayerRefSchema } from './player';
import { RoundSchema } from './round';
import {
  EntryOfferSchema,
  EntryPhaseSchema,
  LeaguePointsSchema,
  PlacesSchema,
  PlayoffPlanSchema,
  ROUND_KEYS,
  ScoringRulesSchema,
  StageRulesSchema,
  ThirdPlaceSchema,
  TIER_IDS,
  TieMatchSpecSchema,
  TournamentProgressSchema,
  type Tier,
} from './rules';

export const TournamentTypeSchema = z.enum(['singles', 'doubles', 'league']);
export type TournamentType = z.infer<typeof TournamentTypeSchema>;
/** C-19: `rr_playoffs` is "Round robin, then playoffs" for leagues. */
export const StageSchema = z.enum(['rr', 'ko', 'groups', 'rr_playoffs']);
export type Stage = z.infer<typeof StageSchema>;
export const DisciplineSchema = z.enum(['singles', 'doubles', 'mixed', 'team']);
export type Discipline = z.infer<typeof DisciplineSchema>;
/** Who may enter: `mixed` pairs are one man and one woman (C-16). */
export const EligibilitySchema = z.enum(['men', 'women', 'mixed', 'open']);
export type Eligibility = z.infer<typeof EligibilitySchema>;
export const FeeUnitSchema = z.enum(['player', 'pair', 'team']);
export type FeeUnit = z.infer<typeof FeeUnitSchema>;

/**
 * G-22, D-26 (15.A.3.c, 15.A.4): an age group by date of birth. Ages are full years on 1 January of the year
 * the tournament starts (the IPA cut-off), and both bounds are inclusive. Every player of the entry must be in
 * range, so the younger partner sets an adult group ("35+": `minAge` 35) and the older one a junior group
 * ("U18": `maxAge` 18). A player with no date of birth cannot enter an age group.
 */
export const AgeGroupSchema = z
  .object({ minAge: z.number().int().min(5).max(99).nullable(), maxAge: z.number().int().min(5).max(99).nullable() })
  .refine((g) => g.minAge !== null || g.maxAge !== null, { message: 'Give a lowest or a highest age', path: ['minAge'] })
  .refine((g) => g.minAge === null || g.maxAge === null || g.minAge <= g.maxAge, { message: 'The lowest age is above the highest', path: ['maxAge'] });
export type AgeGroup = z.infer<typeof AgeGroupSchema>;

/** Why a category does not admit a player or an entry (`not_eligible` and `CategoryView.ineligibleReason`). */
export const IneligibleReasonSchema = z.enum([
  'men_only',
  'women_only',
  'mixed_needs_man_and_woman',
  'rating_above_ceiling',
  'age_below_minimum',
  'age_above_maximum',
  'date_of_birth_missing',
  'rating_below_floor',
  'pair_age_split',
]);
export type IneligibleReason = z.infer<typeof IneligibleReasonSchema>;

/** Production: a line of a category's prize table: "1st · ₹10,000", "Semi-final win · ₹2,000", "Player of the event · a paddle". */
export const PrizeSchema = z.object({
  place: z.string().trim().min(1).max(60),
  /** Null: no cash (a medal, a voucher: say it in `note`). */
  amountPaise: PaiseSchema.nullable(),
  note: z.string().trim().max(160).optional(),
});
export type Prize = z.infer<typeof PrizeSchema>;

/** The builder's group stage: any number of groups, any number going through from each. */
export const GroupCountSchema = z.number().int().min(1).max(32);
export const QualifiersSchema = z.number().int().min(1).max(16);

/** C-17: every category carries its own scoring rules. Counts are never stored here (C-13). */
export const CategorySchema = z.object({
  id: CategoryIdSchema,
  tournamentId: TournamentIdSchema,
  name: z.string().min(1).max(80),
  discipline: DisciplineSchema,
  eligibility: EligibilitySchema,
  /** 512 (the ceiling) is "no limit": the builder's blank. */
  maxEntries: z.number().int().min(1).max(512),
  feePaise: PaiseSchema,
  feeUnit: FeeUnitSchema,
  isOffered: z.boolean(),
  rules: ScoringRulesSchema,
  /** G-22 (15.A.3.b): the highest Flexon rating the higher-rated player of an entry may have. Absent or null: no ceiling. */
  ratingCeiling: z.number().min(1).max(8).nullable().optional(),
  /** G-22: who may enter by age. Absent or null: any age. */
  ageGroup: AgeGroupSchema.nullable().optional(),
  /** Production: this category's format from the Format Library. Absent or null: the tournament's stage. */
  formatId: FormatIdSchema.nullable().optional(),
  /** A round-by-round format's number of rounds. Absent or null: the format's own. */
  formatRounds: z.number().int().min(1).max(30).nullable().optional(),
  // ---- Production: what a handbook sets for one category (all optional; absent keeps the tournament's) ----
  /** Its own groups, how many go through from each, the best next-placed that also go through, and third place. */
  groupCount: GroupCountSchema.nullable().optional(),
  qualifiersPerGroup: QualifiersSchema.nullable().optional(),
  wildcards: z.number().int().min(0).max(32).nullable().optional(),
  thirdPlace: ThirdPlaceSchema.nullable().optional(),
  /** Scoring of its rounds that differs from `rules` ("final to 15"). A league's sits on its team category. */
  stageRules: StageRulesSchema.nullable().optional(),
  /** The lowest rating an entry's lower-rated player may have. */
  ratingFloor: z.number().min(1).max(8).nullable().optional(),
  /** Whose rating the ceiling and floor are. `dupr`: FLEXON holds no DUPR ratings, so the organiser checks it (the form asks for the DUPR ID). Absent: Flexon. */
  ratingSource: z.enum(['flexon', 'dupr']).nullable().optional(),
  /** Ages are full years on this day. Absent: 1 January of the year the tournament starts. */
  ageOn: LocalDateSchema.nullable().optional(),
  /** Split-age pairs ("+/- 35"): one partner this age or over, the other under it. */
  pairAge: z.number().int().min(10).max(99).nullable().optional(),
  /** The fewest entries it needs to be played; shown to players and to the organiser before the draw. */
  minEntries: z.number().int().min(2).max(512).nullable().optional(),
  prizes: z.array(PrizeSchema).max(30).optional(),
  /** Cash for the winner of every match of a round ("win bounties"). Rounds left out pay none. */
  bounties: z.partialRecord(z.enum(ROUND_KEYS), PaiseSchema).optional(),
  /** A second chance: up to `places` of those knocked out in the groups may come back for `feePaise`, in `groupCount` groups first (0: straight to a knockout). */
  reEntry: z.object({ places: z.number().int().min(2).max(128), feePaise: PaiseSchema, groupCount: z.number().int().min(0).max(16), note: z.string().trim().max(200).optional() }).nullable().optional(),
  /** By invitation: players see it but cannot enter; the organiser adds each entry (Players → Add entry). */
  isInvitational: z.boolean().optional(),
  /** This category is the second chance of that one. The backend makes it (`draw.makeSecondChance`); nobody enters it by themselves. */
  reEntryOf: CategoryIdSchema.nullable().optional(),
  /** Its own session: the day it is played, from and until when. Absent: any day of the tournament. */
  playsOn: LocalDateSchema.nullable().optional(),
  startsAt: LocalTimeSchema.nullable().optional(),
  endsAt: LocalTimeSchema.nullable().optional(),
  /** A lower fee for entries made up to and including this day (venue time). */
  earlyFee: z.object({ feePaise: PaiseSchema, until: LocalDateSchema }).nullable().optional(),
});
export type Category = z.infer<typeof CategorySchema>;

/**
 * A category as read methods return it. The one category picker of the tournament page (schedule,
 * standings, bracket) is drawn from this list; `hasDraw` says whether standings and bracket exist yet.
 */
export const CategoryViewSchema = CategorySchema.extend({
  /** Derived from entries by the places engine (C-13). */
  places: PlacesSchema,
  /** What a player is offered right now: enter, join the waitlist, full, not open or closed. */
  offer: EntryOfferSchema,
  /** Standings and bracket exist: a confirmed draw, or for a league its ties. */
  hasDraw: z.boolean(),
  /** Production: what an entry made now costs: the early fee while it lasts, else `feePaise`. */
  feeNowPaise: PaiseSchema.optional(),
  /** Production: the cash won for matches so far, most first; absent when the category pays none. */
  bountiesWon: z.array(z.object({ entryId: EntryIdSchema, name: z.string(), wins: z.number().int(), amountPaise: PaiseSchema })).optional(),
  /**
   * Why the logged-in player may not enter this category (gender, rating ceiling, age group), for the greyed
   * row and its reason; null when they may, and for anyone who is not a logged-in player.
   */
  ineligibleReason: IneligibleReasonSchema.nullable(),
  /**
   * A league's team (captain) registration: never public. Anyone but an organiser sees it only through the link
   * the organiser shares (`links.captain`, its key passed to `tournaments.get`); otherwise it reads as not offered.
   */
  isInviteOnly: z.boolean().optional(),
});
export type CategoryView = z.infer<typeof CategoryViewSchema>;

export const FormatSchema = z.object({
  stage: StageSchema,
  /** Defaults for a new draw; each category's draw keeps its own numbers. */
  groupCount: GroupCountSchema,
  qualifiersPerGroup: QualifiersSchema,
  matchMinutes: z.number().int().min(10).max(120),
  pointsPerWin: z.number().int().min(1).max(20),
  firstMatchTime: LocalTimeSchema,
  walkoverAfterMinutes: z.number().int().min(0).max(60),
  /** G-16: what follows the knockout; the default for a new draw (`draw.generate` takes it when it is not given). Absent: none. */
  thirdPlace: ThirdPlaceSchema.optional(),
  /** G-14, 21.G: the least rest between a side's matches, 0 to 60 minutes; `schedule.build` takes it when it is not given. Absent: 10. */
  minRestMinutes: z.number().int().min(0).max(60).optional(),
  /** Production: how many of the best next-placed entries across the groups also go through. Absent: none. */
  wildcards: z.number().int().min(0).max(32).optional(),
  /** Production: when a day's play ends (the last match is over by then). Absent: 9 PM, 10 PM in a league. */
  dayEndsAt: LocalTimeSchema.optional(),
});
export type Format = z.infer<typeof FormatSchema>;

/** One match of a league tie: the engine's spec (`id`, `category`, `players`) plus the name people see. */
export const LeagueTieMatchSchema = TieMatchSpecSchema.extend({ name: z.string().min(1).max(60) });
export type LeagueTieMatch = z.infer<typeof LeagueTieMatchSchema>;

const tierNeed = z.number().int().min(0).max(30);
const tierName = z.string().trim().max(24);

/** Production: the matches a tie of this stage is played with (a tag match may be in the second group stage only). */
export function tieMatchesOf<T extends { stages?: readonly ('round_robin' | 'second_group' | 'playoffs')[] | undefined }>(league: { tieMatches: readonly T[] }, stage: string): T[] {
  const at = stage === 'round_robin' || stage === 'second_group' ? stage : 'playoffs';
  return league.tieMatches.filter((m) => !m.stages || m.stages.includes(at));
}

/** C-20: the squad limits are the rule; "Teams of 6 to 10 players" is derived copy. */
export const LeagueSettingsSchema = z.object({
  teamCount: z.number().int().min(2).max(64),
  squadMin: z.number().int().min(1).max(30),
  squadMax: z.number().int().min(1).max(30),
  tieMatches: z.array(LeagueTieMatchSchema).min(1).max(15),
  lineupWindowMinutes: z.number().int().min(5).max(240),
  playoffTeamCount: z.number().int().min(0).max(32),
  // ---- Production: complex team formats (all optional; absent keeps the plain league above) ----
  /** Groups the teams are drawn into; each group plays a round robin. Absent: 1 (everyone plays everyone). */
  groupCount: z.number().int().min(1).max(16).optional(),
  /** `per_group`: a table for each group, qualifiers from each. `combined`: one table of every team across the groups. Absent: per group. */
  tableMode: z.enum(['per_group', 'combined']).optional(),
  /** How the playoffs are made (see `PlayoffPlanSchema`). Absent: `seeded` with `playoffTeamCount` teams. */
  playoffPlan: PlayoffPlanSchema.optional(),
  /** The second group stage of the `second_groups` plan: who goes from each group, the new groups of each cup. */
  secondStage: z
    .object({ qualifiersPerGroup: z.number().int().min(1).max(8), groupsPerCup: z.number().int().min(1).max(16), hasSilver: z.boolean() })
    .optional(),
  /** Table points. Absent: `format.pointsPerWin` a tie won. */
  points: LeaguePointsSchema.optional(),
  /** Tie-breaks after table points. Absent: official (D-21). */
  tieBreaks: z.enum(['official', 'matches_points']).optional(),
  /** A player plays at most one match of a tie ("10 different players"). Absent: one doubles or singles plus the mixed. */
  onePlayerOneMatch: z.boolean().optional(),
  /** A submitted lineup is final: the owner cannot change it (the organiser can still send it back). */
  lineupFinal: z.boolean().optional(),
  /** Playoff ties end once a team has won more than half of their matches; the rest are not played. */
  stopAtMajority: z.boolean().optional(),
  /** A mixed pair against a men's pair: the men's pair starts this many points behind, in any doubles match. 0 or absent: none. */
  mixedAdvantage: z.number().int().min(0).max(5).optional(),
  /** Game rules in the semi-finals and in finals (target, golden point; null golden point: win by 2 with no cap). Absent: as the league. */
  semiFinalRules: z.object({ target: z.number().int().min(1).max(25), goldenPointAt: z.number().int().min(1).nullable() }).optional(),
  finalRules: z.object({ target: z.number().int().min(1).max(25), goldenPointAt: z.number().int().min(1).nullable() }).optional(),
  /** What each squad must hold; shown as checks to owners and the organiser. */
  squadRules: z
    .object({
      minMen: z.number().int().min(0).max(30).default(0),
      minWomen: z.number().int().min(0).max(30).default(0),
      minVeterans: z.number().int().min(0).max(30).default(0),
      /** The age a veteran has reached, for the copy ("50+"). */
      veteranAge: z.number().int().min(30).max(90).nullable().default(null),
      /** Tiered (auction) squads: how many players of each category the league uses (A first, then B ...). */
      tiers: z
        .object({ A: tierNeed, B: tierNeed.optional(), C: tierNeed.optional(), D: tierNeed.optional(), E: tierNeed.optional(), F: tierNeed.optional() })
        .nullable()
        .default(null),
      /** The organiser's names for the categories ("Platinum", "Gold" ...); a missing name shows the letter. */
      tierNames: z
        .object({ A: tierName, B: tierName, C: tierName, D: tierName, E: tierName, F: tierName })
        .partial()
        .optional(),
    })
    .optional(),
  /** Fee each squad player pays, in paise (the team's fee is the category fee). */
  playerFeePaise: z.number().int().min(0).optional(),
});
export type LeagueSettings = z.infer<typeof LeagueSettingsSchema>;

type SquadRules = NonNullable<LeagueSettings['squadRules']>;
/** Production: the categories a tiered league uses, strongest first, each with its name and how many a squad needs. */
export function leagueTiers(rules: Partial<Pick<SquadRules, 'tiers' | 'tierNames'>> | null | undefined): { id: Tier; name: string; need: number }[] {
  const tiers = rules?.tiers;
  if (!tiers) return [];
  return TIER_IDS.filter((id) => tiers[id] !== undefined).map((id) => ({ id, name: rules.tierNames?.[id] || id, need: tiers[id] ?? 0 }));
}
/** A category's name as the organiser set it, else its letter. */
export const tierNameOf = (rules: Partial<Pick<SquadRules, 'tierNames'>> | null | undefined, id: Tier): string => rules?.tierNames?.[id] || id;

export const ChampionSchema = z.object({
  categoryId: CategoryIdSchema,
  entryId: EntryIdSchema,
  playerIds: z.array(PlayerIdSchema),
  teamId: TeamIdSchema.nullable(),
});
export type Champion = z.infer<typeof ChampionSchema>;
/** A champion as read methods give it: with the category's name, the players and the team, ready to show. */
export const ChampionViewSchema = ChampionSchema.extend({
  categoryName: z.string(),
  players: z.array(PlayerRefSchema),
  teamName: z.string().nullable(),
});

/**
 * Production: the tournament's promo video, a file in FLEXON's own storage (`/media/...`), shown in its header on
 * FLEXON PLAY in place of the cover photo. At most 200 MB.
 */
export const PromoVideoSchema = z.object({
  url: z.string().regex(/^\/media\/[A-Za-z0-9._-]+$/, 'A video uploaded to FLEXON'),
  mime: z.enum(['video/mp4', 'video/webm', 'video/quicktime']),
  bytes: z.number().int().min(1).max(200 * 1024 * 1024),
});
export type PromoVideo = z.infer<typeof PromoVideoSchema>;

/**
 * The stored tournament. Dates are calendar days at the venue; every instant elsewhere is UTC and is shown
 * in `venue.timeZone`. The scoring and standings lines of the Rules tab are derived; `extraRules` is free text.
 */
/** Production: a rules heading and its text (own rules are no longer cut at 40 and 200 characters). */
export const RULE_LABEL_MAX = 120;
export const RULE_TEXT_MAX = 4000;

export const TournamentSchema = z.object({
  id: TournamentIdSchema,
  name: z.string().min(1).max(80),
  sport: SportKeySchema,
  type: TournamentTypeSchema,
  status: TournamentStatusSchema,
  venue: z.object({ name: z.string().min(1).max(120), timeZone: TimeZoneSchema }),
  courtCount: z.number().int().min(1).max(24),
  startsOn: LocalDateSchema,
  endsOn: LocalDateSchema,
  format: FormatSchema,
  league: LeagueSettingsSchema.nullable(),
  categories: z.array(CategorySchema),
  /** Rules lines: a heading and its text. Long enough for a handbook section; no limit on the number of lines. */
  extraRules: z.array(z.object({ label: z.string().max(RULE_LABEL_MAX), text: z.string().max(RULE_TEXT_MAX) })),
  champions: z.array(ChampionSchema),
  /** D-25: the photo on tiles, the header and share cards; null shows the court art. */
  coverPhotoId: MediaIdSchema.nullable(),
  /** D-25: venue, courts, past editions and match-day photos, in the organiser's order. */
  galleryIds: z.array(MediaIdSchema).max(GALLERY_MAX),
  promoVideo: PromoVideoSchema.nullable().default(null),
  /**
   * Production: shown in the home page slideshow. The slideshow is made of the tournament's creatives, so only a
   * featured tournament with a cover photo or a promo video is in it (`tournaments.list` with `featured`).
   */
  isFeatured: z.boolean().default(false),
  publishedAt: InstantSchema.nullable(),
  schedulePublishedAt: InstantSchema.nullable(),
  resultsPublishedAt: InstantSchema.nullable(),
  createdAt: InstantSchema,
  updatedAt: InstantSchema,
});
export type Tournament = z.infer<typeof TournamentSchema>;

/**
 * The one thing the tournament page's action bar shows for the person looking (research 4.4): the way in
 * (fee, places left, closing date) or, once they are in, their entry or their next match.
 */
export const TournamentActionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('enter'),
    /** `waitlist` when every offered category is full and the tournament runs a waitlist. */
    offer: z.enum(['enter', 'waitlist']),
    /** The lowest fee among the offered categories. */
    feeFromPaise: PaiseSchema,
    feeUnit: FeeUnitSchema,
    placesLeft: z.number().int().min(0),
    closesAt: InstantSchema,
  }),
  z.object({ kind: z.literal('not_open'), opensAt: InstantSchema }),
  z.object({
    kind: z.literal('your_next_match'),
    matchId: MatchIdSchema,
    round: RoundSchema,
    scheduledAt: InstantSchema,
    court: CourtNumberSchema,
    opponentNames: z.array(z.string()),
  }),
  /** Entered, with no match to play yet (or none left). */
  z.object({ kind: z.literal('your_entry'), entryId: EntryIdSchema, status: EntryStateSchema }),
  z.object({ kind: z.literal('none') }),
]);
export type TournamentAction = z.infer<typeof TournamentActionSchema>;

/**
 * The registration link (D-25) as paths: the web app puts its own origin in front. The QR code and the
 * share sheet are drawn by the web app from `entry`.
 */
export const TournamentLinksSchema = z.object({
  /** The public tournament page, with Enter. */
  page: z.string().regex(/^\/play\/t\/[^/]+$/),
  /** Straight into the five-step entry for this tournament. */
  entry: z.string().regex(/^\/play\/enter\/[^/]+$/),
  /**
   * A league's team (captain) registration, with its secret key: organisers only, to share by hand. Null when
   * the league has no key yet (`tournaments.newCaptainLink` makes one) or for anyone else.
   */
  captain: z.string().regex(/^\/play\/enter\/[^/?]+\?category=[^&]+&key=[\w-]+$/).nullable().optional(),
});
/** What the share message is made of; the sentence itself lives in `src/copy`, with the link from `links.entry`. */
export const TournamentShareSchema = z.object({
  name: z.string(),
  startsOn: LocalDateSchema,
  endsOn: LocalDateSchema,
  venueName: z.string(),
  /** The lowest fee among the offered categories; null when none is offered. */
  feeFromPaise: PaiseSchema.nullable(),
  feeUnit: FeeUnitSchema.nullable(),
});

/** What read methods return: the stored tournament plus everything that is derived (C-13, C-17, C-36). */
export const TournamentViewSchema = TournamentSchema.omit({ coverPhotoId: true, galleryIds: true }).extend({
  coverPhoto: MediaRefSchema.nullable(),
  gallery: z.array(MediaRefSchema).max(GALLERY_MAX),
  links: TournamentLinksSchema,
  share: TournamentShareSchema,
  categories: z.array(CategoryViewSchema),
  champions: z.array(ChampionViewSchema),
  /** The whole tournament: the sum of its categories. */
  places: PlacesSchema,
  /** C-36: one entry state for every view. */
  entryPhase: EntryPhaseSchema,
  entriesOpenAt: InstantSchema,
  entriesCloseAt: InstantSchema,
  disciplines: z.array(TournamentTypeSchema),
  day: z.object({ number: z.number().int().min(1), of: z.number().int().min(1) }).nullable(),
  /** The six organiser steps, from the entries engine. */
  progress: TournamentProgressSchema,
  liveMatchCount: z.number().int().min(0),
  isFollowed: z.boolean(),
  action: TournamentActionSchema,
});
export type TournamentView = z.infer<typeof TournamentViewSchema>;

export const TournamentFilterSchema = z.object({
  status: TournamentStatusSchema.optional(),
  type: TournamentTypeSchema.optional(),
  /** Production: only tournaments of this sport (the sport switcher of the Tournaments list). */
  sport: SportKeySchema.optional(),
  /** Only tournaments whose entries are open now. */
  isOpenForEntry: z.boolean().optional(),
  /**
   * Production: the home page slideshow: featured tournaments that have a cover photo or a promo video, not yet
   * over (upcoming or live), live first then the soonest.
   */
  featured: z.boolean().optional(),
});

/** A category as the wizard sends it; rules default from the discipline (C-18) when left out. */
export const CategoryDraftSchema = CategorySchema.omit({ id: true, tournamentId: true }).partial({
  rules: true,
  isOffered: true,
});
export type CategoryDraft = z.infer<typeof CategoryDraftSchema>;

/**
 * The six wizard steps in one payload; publishing creates the tournament with entries per the form's dates.
 * `clientId` is made once when the wizard opens: publishing the same draft twice gives one tournament.
 */
export const TournamentDraftSchema = z.object({
  clientId: z.string().min(8).max(80),
  name: z.string().min(1).max(80),
  /** Production: the racquet sport; set once, at publishing. Absent: pickleball. */
  sport: SportKeySchema.default('pickleball'),
  type: TournamentTypeSchema,
  startsOn: LocalDateSchema,
  endsOn: LocalDateSchema,
  venueName: z.string().min(1).max(120),
  courtCount: z.number().int().min(1).max(24),
  format: FormatSchema,
  league: LeagueSettingsSchema.nullable(),
  categories: z.array(CategoryDraftSchema).min(1),
  form: RegistrationFormSchema,
  /** D-25: photos uploaded in the wizard with the draft's `clientId` as their owner. */
  coverPhotoId: TournamentSchema.shape.coverPhotoId.optional(),
  galleryIds: TournamentSchema.shape.galleryIds.optional(),
  /** Production: the promo video uploaded for the draft (null removes it). */
  promoVideo: PromoVideoSchema.nullable().optional(),
  /** Production: in the home page slideshow. Needs a cover photo or a promo video (`validation` on `isFeatured`). */
  isFeatured: z.boolean().optional(),
});
export type TournamentDraft = z.infer<typeof TournamentDraftSchema>;

/**
 * Partial update of the details and format after publishing. Photos are free at any time, also after the
 * event (records): `coverPhotoId` sets or (null) removes the cover; `galleryIds` is the whole gallery in order,
 * so adding, reordering and removing are one call.
 */
export const TournamentPatchSchema = z.object({
  tournamentId: TournamentIdSchema,
  patch: TournamentDraftSchema.omit({ clientId: true, type: true, categories: true, form: true })
    .extend({ extraRules: TournamentSchema.shape.extraRules })
    .partial(),
});

/** Replaces the category list: an item with `id` updates that category, one without adds a category. */
export const SaveCategoriesInputSchema = z.object({
  tournamentId: TournamentIdSchema,
  categories: z.array(CategoryDraftSchema.extend({ id: CategoryIdSchema.optional() })).min(1),
});
export const UpdateFormInputSchema = z.object({ tournamentId: TournamentIdSchema, form: RegistrationFormSchema });
/** Reopening after the closing date has passed needs a new one (`closesAt`); otherwise leave it out. */
export const SetEntriesClosedInputSchema = z.object({
  tournamentId: TournamentIdSchema,
  isClosed: z.boolean(),
  closesAt: InstantSchema.optional(),
});
export const CancelTournamentInputSchema = z.object({
  tournamentId: TournamentIdSchema,
  reason: z.string().min(3).max(200),
});
export const TournamentRefInputSchema = z.object({ tournamentId: TournamentIdSchema });
/** `tournaments.get`: `inviteKey` is the key of a captain link (`links.captain`); it opens the league's team registration. */
export const TournamentGetInputSchema = TournamentRefInputSchema.extend({ inviteKey: z.string().max(64).optional() });
/** Production: what `tournaments.remove` answers once the tournament and everything made for it are gone. */
export const RemovedTournamentSchema = z.object({ tournamentId: TournamentIdSchema, removed: z.literal(true) });

/**
 * ORG-074: an announcement to the entered players and followers of a tournament, or of chosen categories. It
 * is an in-site and browser alert only, never a WhatsApp message (C-22).
 */
export const AnnouncementInputSchema = z.object({
  tournamentId: TournamentIdSchema,
  categoryIds: z.union([z.literal('all'), z.array(CategoryIdSchema).min(1)]),
  message: z.string().trim().min(1).max(500),
});
/** How many people get the announcement; `isSent` is false for the preview. */
export const AnnouncementResultSchema = z.object({ recipientCount: z.number().int().min(0), isSent: z.boolean() });
export const CategoryRefInputSchema = z.object({ categoryId: CategoryIdSchema });

export const FormatCountSchema = z.object({ type: TournamentTypeSchema, tournamentCount: z.number().int().min(0) });
