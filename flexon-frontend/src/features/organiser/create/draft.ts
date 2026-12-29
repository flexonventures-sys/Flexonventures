/**
 * The new-tournament wizard's draft (ORG-012 to ORG-021, ORG-068, ORG-072): what the six steps hold, the
 * defaults of each type (C-18), the checks of each step and the payload `tournaments.create` takes. Pure:
 * the draft is kept on the device by `useWizardDraft`, never on the server, until Publish.
 */
import { z } from 'zod';

import {
  DisciplineSchema,
  EligibilitySchema,
  FormatIdSchema,
  PARTNER_FORMAT_IDS,
  FeeUnitSchema,
  FormatSchema,
  FormFieldSchema,
  PromoVideoSchema,
  RefundPolicySchema,
  RULE_LABEL_MAX,
  RULE_TEXT_MAX,
  ScoringRulesSchema,
  SportKeySchema,
  StageRulesSchema,
  TIER_IDS,
  leagueTiers,
  TournamentDraftSchema,
  TournamentTypeSchema,
  type Category,
  type Discipline,
  type Eligibility,
  type FeeUnit,
  type FieldState,
  type FormFieldKey,
  type Format,
  type LeagueSettings,
  type LeagueTieMatch,
  type RegistrationForm,
  type ScoringRules,
  type SportKey,
  type StageRules,
  type Tier,
  type TournamentType,
  ROUND_KEYS,
} from '@/contract';
import { onlinePayments } from '@/api/capabilities';
import { leagueWizard } from '@/copy/league';
import { NO_ENTRY_LIMIT } from '@/copy/places';
import { oc } from '@/copy/organiser-create';
import { sportRulesLines } from '@/copy/sports';
import { timeoutsForTarget } from '@/lib/scoring';
import { goldenDefault, goldenOnByDefault, sportOf, sportRules } from '@/lib/sports';

/** IST has no daylight saving: entries open at 9:00 AM and close at 11:59 PM, venue time. */
const IST = '+05:30';
const OPEN_TIME = '09:00';
const CLOSE_TIME = '23:59';

const TieKeySchema = z.enum(['md', 'wd', 'xd', 'ms', 'ws']);
export type TieKey = z.infer<typeof TieKeySchema>;
export const TIE: Record<TieKey, Omit<LeagueTieMatch, 'name'>> = {
  md: { id: 'md', category: 'mens', players: 2 },
  wd: { id: 'wd', category: 'womens', players: 2 },
  xd: { id: 'xd', category: 'mixed', players: 2 },
  ms: { id: 'ms', category: 'mens', players: 1 },
  ws: { id: 'ws', category: 'womens', players: 1 },
};
export const TIE_KEYS = TieKeySchema.options;

const OverrideSchema = z.object({
  scoring: z.enum(['sideout', 'rally']),
  target: z.number().int().min(1),
  bestOf: z.number().int().min(1),
});
export type Override = z.infer<typeof OverrideSchema>;

const CategoryItemSchema = z.object({
  key: z.string().min(1),
  name: z.string().max(80),
  discipline: DisciplineSchema,
  eligibility: EligibilitySchema,
  /** As typed: checked by `validateStep`. */
  limit: z.string().max(6),
  /** Whole rupees, as typed. */
  fee: z.string().max(9),
  feeUnit: FeeUnitSchema,
  isOffered: z.boolean(),
  /** C-17: this category's own scoring; null plays the tournament's. */
  override: OverrideSchema.nullable(),
  /** ORG-077: the highest Flexon rating of the higher-rated player, as typed ('' for none). */
  ceiling: z.string().max(5).default(''),
  /** ORG-077: the age group in full years, as typed ('' for no bound). */
  minAge: z.string().max(3).default(''),
  maxAge: z.string().max(3).default(''),
  /** Production: the category's own format from the Format Library; null plays the tournament's (step 4). */
  formatId: FormatIdSchema.nullable().default(null),
  /** A round-by-round format's rounds, as typed ('' for the format's own). */
  rounds: z.string().max(3).default(''),
  /** Editing a published tournament: the category this item saves to; null adds a category. */
  id: z.string().nullable().default(null),
  // Production: what a handbook sets for one category. All as typed ('' for none), all optional.
  minEntries: z.string().max(4).default(''),
  /** Its own groups, how many go through and the extra best next-placed ('' plays step 4's). */
  groups: z.string().max(2).default(''),
  through: z.string().max(2).default(''),
  wildcards: z.string().max(2).default(''),
  third: z.enum(['none', 'match', 'consolation']).nullable().default(null),
  /** Rounds of this category that play their own scoring, on top of the tournament's (step 4). */
  stageRules: StageRulesSchema.nullable().default(null),
  floor: z.string().max(5).default(''),
  ratingSource: z.enum(['flexon', 'dupr']).default('flexon'),
  /** Split-age pairs: one partner this age or over, the other under it. */
  pairAge: z.string().max(3).default(''),
  /** The day ages are counted on ('' for 1 January). */
  ageOn: z.string().default(''),
  prizes: z.array(z.object({ place: z.string().max(60), amount: z.string().max(9), note: z.string().max(160).default('') })).default([]),
  /** Only the players the organiser adds; nobody enters by themselves. */
  invited: z.boolean().default(false),
  /** Cash for every match won, by round, as typed. */
  bounties: z.partialRecord(z.enum(ROUND_KEYS), z.string().max(9)).default({}),
  /** A second chance for those out in the groups; null for none. */
  reEntry: z.object({ places: z.string().max(3), fee: z.string().max(9), groups: z.string().max(2), note: z.string().max(200) }).nullable().default(null),
  playsOn: z.string().default(''),
  startsAt: z.string().max(5).default(''),
  endsAt: z.string().max(5).default(''),
  earlyFee: z.string().max(9).default(''),
  earlyUntil: z.string().default(''),
});
export type CategoryItem = z.infer<typeof CategoryItemSchema>;

/** Production: one match of a tie as the builder holds it; `tiers` is the places' categories ("AB", "CC", "B"), '' for none. */
export type TierRow = { name: string; count: string };
/** Three categories named A, B and C, no counts yet. */
export const defaultTierRows = (): TierRow[] => TIER_IDS.slice(0, 3).map((name) => ({ name, count: '' }));

const TieItemSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().max(60),
  category: z.enum(['mens', 'womens', 'mixed', 'open', 'veteran']),
  players: z.union([z.literal(1), z.literal(2)]),
  tiers: z.string().max(2).default(''),
  /** Production: the match's own scoring ("one rally game to 21"); '' and null play the league's. */
  target: z.string().max(2).optional(),
  scoring: z.enum(['sideout', 'rally']).nullable().optional(),
  /** Production: the stages it is played in; null for every tie. */
  stages: z.array(z.enum(['round_robin', 'second_group', 'playoffs'])).min(1).nullable().optional(),
});
export type TieItem = z.infer<typeof TieItemSchema>;
export const PLAYOFF_PLANS = ['none', 'seeded', 'cross_groups', 'page', 'gold_silver', 'second_groups'] as const;

/**
 * Production: complex team formats. Every field has a default, so a draft kept before they existed reads as a
 * plain league. Numbers are as typed ('' for none) and checked on the way out.
 */
const leagueExtras = {
  /** Null: the standard matches picked with chips (`tieMatches`). */
  customTies: z.array(TieItemSchema).max(15).nullable().default(null),
  playerFee: z.string().max(9).default(''),
  minMen: z.string().max(2).default(''),
  minWomen: z.string().max(2).default(''),
  minVeterans: z.string().max(2).default(''),
  veteranAge: z.string().max(2).default('50'),
  tiered: z.boolean().default(false),
  /** Production: the squads' categories, strongest first (row 1 is A, row 2 B ...): a name and how many a squad needs. */
  tierRows: z
    .array(z.object({ name: z.string().max(24).default(''), count: z.string().max(3).default('') }))
    .min(1)
    .max(TIER_IDS.length)
    .default(() => defaultTierRows()),
  groupCount: z.number().int().min(1).max(16).default(1),
  /** The `second_groups` plan: teams from each group to each cup, new groups a cup, and a Silver Cup too. */
  secondThrough: z.number().int().min(1).max(8).default(2),
  secondGroups: z.number().int().min(1).max(16).default(4),
  secondSilver: z.boolean().default(false),
  tableMode: z.enum(['per_group', 'combined']).default('per_group'),
  /** Null: as step 4's stage says (the top four play off, or none). */
  playoffPlan: z.enum(PLAYOFF_PLANS).nullable().default(null),
  playoffTeams: z.number().int().min(2).max(32).default(4),
  /** Null: a tie won scores step 4's points per win. */
  pointsBasis: z.enum(['tie', 'match']).nullable().default(null),
  matchWin: z.string().max(2).default('3'),
  closeLoss: z.string().max(2).default('0'),
  closeMargin: z.string().max(2).default('2'),
  sweepBonus: z.string().max(2).default('0'),
  trump: z.string().max(2).default('0'),
  mixedAdvantage: z.string().max(1).default('0'),
  tieBreaks: z.enum(['official', 'matches_points']).default('official'),
  onePlayerOneMatch: z.boolean().default(false),
  lineupFinal: z.boolean().default(false),
  lineupWindow: z.string().max(3).default('30'),
  stopAtMajority: z.boolean().default(false),
  /** '' plays the league's target. */
  semiTarget: z.string().max(2).default(''),
  finalTarget: z.string().max(2).default(''),
  finalNoCap: z.boolean().default(false),
};

const LeagueItemSchema = z.object({
  teamCount: z.number().int().min(2).max(64),
  fee: z.string().max(9),
  squadMin: z.string().max(3),
  squadMax: z.string().max(3),
  tieMatches: z.array(TieKeySchema),
  /** Production: the team format from the Format Library. */
  formatId: z.enum(['mlp_team', 'team_custom', 'team_knockout']).default('team_custom'),
  ...leagueExtras,
});
export type LeagueItem = z.infer<typeof LeagueItemSchema>;
type LeagueExtras = Omit<LeagueItem, 'teamCount' | 'fee' | 'squadMin' | 'squadMax' | 'tieMatches' | 'formatId'>;
/** The extras of a plain league. */
export const plainLeague = (): LeagueExtras => z.object(leagueExtras).parse({});

/** An own question as the wizard holds it (the contract's refinement is checked on adding). */
const QuestionItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1).max(120),
  answerType: z.enum(['short', 'list']),
  options: z.array(z.string().min(1).max(80)).max(20),
  isRequired: z.boolean(),
});
export type QuestionItem = z.infer<typeof QuestionItemSchema>;

const ControlsItemSchema = z.object({
  /** Calendar days at the venue, '' until chosen. */
  opensOn: z.string(),
  closesOn: z.string(),
  approval: z.enum(['auto', 'manual']),
  whenFull: z.enum(['waitlist', 'close']),
  collectsFee: z.boolean(),
  refundPolicy: RefundPolicySchema,
  allowsPartnerRequests: z.boolean(),
});
export type ControlsItem = z.infer<typeof ControlsItemSchema>;

export const FormItemSchema = z.object({
  fields: z.array(FormFieldSchema),
  questions: z.array(QuestionItemSchema),
  controls: ControlsItemSchema,
});
export type FormItem = z.infer<typeof FormItemSchema>;

export const ThirdPlaceSchema = z.enum(['none', 'match', 'consolation']);
export type ThirdPlace = z.infer<typeof ThirdPlaceSchema>;

export const WizardDraftSchema = z.object({
  version: z.literal(1),
  clientId: z.string().min(8).max(80),
  /** 0 Type, 1 Details, 2 Categories, 3 Format, 4 Registration form, 5 Review. */
  step: z.number().int().min(0).max(5),
  /** Set by Edit on the Review step: Continue then goes back to Review. */
  returnToReview: z.boolean(),
  /** Production: the racquet sport (step 1). Drafts kept before sports read as pickleball. */
  sport: SportKeySchema.default('pickleball'),
  /** Production: tennis and padel's deuce rule, written on the Rules tab. */
  deuce: z.enum(['advantage', 'golden', 'star']).default('advantage'),
  type: TournamentTypeSchema,
  name: z.string().max(80),
  startsOn: z.string(),
  endsOn: z.string(),
  venueName: z.string().max(120),
  courtCount: z.number().int().min(1).max(24),
  coverPhotoId: z.string().nullable(),
  galleryIds: z.array(z.string()),
  /** Production: the promo video uploaded to file storage. Drafts kept before it existed read as none. */
  promoVideo: PromoVideoSchema.nullable().default(null),
  /** Production: in the home page slideshow; needs the cover photo or the promo video. */
  isFeatured: z.boolean().default(false),
  categories: z.array(CategoryItemSchema),
  league: LeagueItemSchema.nullable(),
  format: FormatSchema,
  /** The tournament's scoring; a category's `override` replaces scoring, target and best of. */
  rules: ScoringRulesSchema,
  /** D-23: golden point at one below the target, in place of win by 2. */
  golden: z.boolean(),
  /** Production: the score each at which the golden point is played ("14" in a game to 11 capped at 15); '' for one below the target. */
  goldenAt: z.string().max(2).default(''),
  thirdPlace: ThirdPlaceSchema,
  /** Production: rounds that play their own scoring ("the final to 15"), for every category. */
  stageRules: StageRulesSchema.nullable().default(null),
  /** As typed, minutes. */
  restMinutes: z.string().max(4),
  form: FormItemSchema,
  /** Production: set when the builder edits a published tournament (Save changes in place of Publish). */
  /** Production: a league's prize table (an individual event keeps its prizes on each category). */
  leaguePrizes: z.array(z.object({ place: z.string().max(60), amount: z.string().max(9), note: z.string().max(160).default('') })).default([]),
  editing: z.object({ id: z.string(), leagueCategoryId: z.string().nullable(), playerCategoryId: z.string().nullable().default(null) }).nullable().default(null),
  /** Production: IV-AI filled this draft from a format; the steps say so until it is published. */
  fromGuide: z.boolean().default(false),
  /** Production: the organiser's own rules lines for players (Rules tab), after the derived ones. */
  ownRules: z.array(z.object({ label: z.string().max(RULE_LABEL_MAX), text: z.string().max(RULE_TEXT_MAX) })).default([]),
});
export type WizardDraft = z.infer<typeof WizardDraftSchema>;
export type WizardErrors = Record<string, string>;
/** What `tournaments.create` takes (plain strings for ids). */
export type TournamentDraft = z.input<typeof TournamentDraftSchema>;
type FormInput = TournamentDraft['form'];

const field = (key: FormFieldKey, state: FieldState, isLocked = false) => ({
  key,
  state,
  isLocked,
});

/** The default form of each type (proposal §6, walkthrough p.15). */
export function defaultFields(type: TournamentType): FormItem['fields'] {
  return [
    field('name', 'required', true),
    field('mobile', 'required', true),
    field('email', 'required'),
    field('dob', 'optional'),
    field('gender', 'required'),
    field('dupr', 'optional'),
    field('tshirt', 'optional'),
    field('club', 'off'),
    field('emergency', 'off'),
    field('photo', 'off'),
    ...(type === 'doubles' ? [field('partner', 'required', true)] : []),
    ...(type === 'league'
      ? [
          field('team', 'required', true),
          field('owner', 'required', true),
          field('roster', 'optional'),
        ]
      : []),
    field('rules', 'required', true),
  ];
}

/** A new category as the builder holds it. */
export const category = (
  key: string,
  name: string,
  discipline: Discipline,
  eligibility: Eligibility,
  limit: number,
  fee: number,
  feeUnit: FeeUnit,
): CategoryItem => ({
  key,
  name,
  discipline,
  eligibility,
  limit: String(limit),
  fee: String(fee),
  feeUnit,
  isOffered: true,
  override: null,
  id: null,
  ceiling: '',
  minAge: '',
  maxAge: '',
  formatId: null,
  rounds: '',
  ...plainCategory(),
});

/** The handbook fields of a new category: none set. */
export const plainCategory = () => ({
  minEntries: '',
  groups: '',
  through: '',
  wildcards: '',
  third: null,
  stageRules: null,
  floor: '',
  ratingSource: 'flexon' as const,
  pairAge: '',
  ageOn: '',
  prizes: [],
  invited: false,
  bounties: {},
  reEntry: null,
  playsOn: '',
  startsAt: '',
  endsAt: '',
  earlyFee: '',
  earlyUntil: '',
});

function defaultsFor(
  type: TournamentType,
  sport: SportKey = 'pickleball',
): Pick<WizardDraft, 'categories' | 'league' | 'format' | 'rules' | 'golden' | 'goldenAt' | 'thirdPlace' | 'deuce' | 'stageRules'> {
  const made = { ...pickleballDefaults(type), stageRules: null };
  if (sport === 'pickleball') return { ...made, goldenAt: '', deuce: 'advantage' };
  const rules = sportRules(sport, type === 'singles' ? 'singles' : 'doubles');
  const golden = goldenOnByDefault(sport);
  const at = goldenDefault(sport, rules.target);
  const { goldenPointAt: _golden, ...base } = rules;
  const deuce = sportOf(sport).deuce[0] ?? 'advantage';
  return {
    ...made,
    // Sets take longer than games to 11.
    format: { ...made.format, matchMinutes: sportOf(sport).unit === 'games' ? 90 : made.format.matchMinutes },
    league: made.league && !sportOf(sport).hasSingles ? { ...made.league, tieMatches: made.league.tieMatches.filter((k) => TIE[k].players === 2) } : made.league,
    rules: base,
    golden,
    goldenAt: golden && at !== null ? String(at) : '',
    deuce,
  };
}

function pickleballDefaults(
  type: TournamentType,
): Pick<WizardDraft, 'categories' | 'league' | 'format' | 'rules' | 'golden' | 'thirdPlace'> {
  const format: Format = {
    stage: 'groups',
    groupCount: 2,
    qualifiersPerGroup: 2,
    matchMinutes: 30,
    pointsPerWin: 2,
    firstMatchTime: '09:00',
    walkoverAfterMinutes: 10,
  };
  if (type === 'singles') {
    return {
      categories: [],
      league: null,
      format,
      rules: sportRules('pickleball', 'singles'),
      golden: false,
      thirdPlace: 'none',
    };
  }
  if (type === 'league') {
    return {
      categories: [],
      // Nothing pre-filled (no presets): the organiser types the teams, fee, squads and picks the matches.
      league: {
        teamCount: 8,
        fee: '',
        squadMin: '',
        squadMax: '',
        tieMatches: [],
        formatId: 'team_custom',
        ...plainLeague(),
      },
      format: {
        ...format,
        stage: 'rr',
        groupCount: 1,
        qualifiersPerGroup: 1,
        matchMinutes: 40,
        firstMatchTime: '17:00',
      },
      rules: sportRules('pickleball', 'doubles'),
      golden: false,
      thirdPlace: 'none',
    };
  }
  return {
    categories: [],
    league: null,
    format,
    rules: sportRules('pickleball', 'doubles'),
    golden: false,
    thirdPlace: 'none',
  };
}

function defaultForm(type: TournamentType, today: string): FormItem {
  return {
    fields: defaultFields(type),
    questions: [],
    controls: {
      opensOn: today,
      closesOn: '',
      approval: 'manual',
      whenFull: 'waitlist',
      collectsFee: onlinePayments,
      refundPolicy: 'until_close',
      allowsPartnerRequests: type === 'doubles',
    },
  };
}

/** A new draft. `today` is the venue's date (entries open today by default). */
export function createDraft(type: TournamentType, clientId: string, today: string, sport: SportKey = 'pickleball'): WizardDraft {
  return {
    version: 1,
    clientId,
    editing: null,
    step: 0,
    returnToReview: false,
    sport,
    type,
    name: '',
    startsOn: '',
    endsOn: '',
    venueName: '',
    courtCount: 4,
    coverPhotoId: null,
    galleryIds: [],
    promoVideo: null,
    isFeatured: false,
    ...defaultsFor(type, sport),
    restMinutes: '10',
    form: defaultForm(type, today),
    ownRules: [],
    leaguePrizes: [],
    fromGuide: false,
  };
}

/** Step 1: a new type resets the categories, the form and the stage to that type's defaults (ORG-013 step 3). */
export function setType(draft: WizardDraft, type: TournamentType): WizardDraft {
  if (draft.type === type) return draft;
  return {
    ...draft,
    type,
    ...defaultsFor(type, draft.sport),
    form: defaultForm(type, draft.form.controls.opensOn),
  };
}

/**
 * Production: a new sport resets the scoring, categories and stage to that sport's defaults. Padel is played in
 * pairs: a singles draft becomes doubles.
 */
export function setSport(draft: WizardDraft, sport: SportKey): WizardDraft {
  if (draft.sport === sport || draft.editing) return draft;
  const type: TournamentType = !sportOf(sport).hasSingles && draft.type === 'singles' ? 'doubles' : draft.type;
  return {
    ...draft,
    sport,
    type,
    ...defaultsFor(type, sport),
    form: type === draft.type ? draft.form : defaultForm(type, draft.form.controls.opensOn),
  };
}

/** A typed venue clock ("18:30"). */
export const isClock = (text: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(text.trim());
const isWhole = (text: string) => /^\d{1,6}$/.test(text.trim());
const wholeOf = (text: string) => Number.parseInt(text.trim(), 10);
/** D-C27: the contract takes 0 to 60 minutes of rest. */
const MAX_REST = 60;
/** A typed rating ceiling: null when empty, undefined when not a rating from 1.00 to 8.00 (DUPR runs 2 to 8). */
export function ceilingOf(text: string): number | null | undefined {
  const t = text.trim();
  if (!t) return null;
  if (!/^\d(\.\d{1,2})?$/.test(t)) return undefined;
  const n = Number(t);
  return n >= 1 && n <= 8 ? n : undefined;
}
/** A typed age bound: null when empty, undefined when not a whole age from 5 to 99. */
export function ageOf(text: string): number | null | undefined {
  const t = text.trim();
  if (!t) return null;
  if (!/^\d{1,2}$/.test(t)) return undefined;
  const n = wholeOf(t);
  return n >= 5 && n <= 99 ? n : undefined;
}
const ageGroupOf = (c: Pick<CategoryItem, 'minAge' | 'maxAge'>) => {
  const [minAge, maxAge] = [ageOf(c.minAge) ?? null, ageOf(c.maxAge) ?? null];
  return minAge === null && maxAge === null ? null : { minAge, maxAge };
};

/**
 * The errors of one step (empty when it may continue), keyed by field. `today` is the venue's date: a new
 * tournament may not start in the past (a published one being edited may already have started).
 */
export function validateStep(draft: WizardDraft, step: number, today?: string): WizardErrors {
  const errors: WizardErrors = {};
  const e = oc.errors;
  if (step === 1) {
    if (!draft.name.trim()) errors.name = e.name;
    if (!draft.startsOn) errors.startsOn = e.startsOn;
    else if (today && !draft.editing && draft.startsOn < today) errors.startsOn = e.startInPast;
    if (!draft.endsOn) errors.endsOn = e.endsOn;
    else if (draft.startsOn && draft.endsOn < draft.startsOn) errors.endsOn = e.endBeforeStart;
    if (!draft.venueName.trim()) errors.venueName = e.venue;
    if (draft.isFeatured && !draft.coverPhotoId && !draft.promoVideo) errors.isFeatured = e.featuredCreative;
  }
  if (step === 2) {
    if (draft.type === 'league' && draft.league) {
      const l = draft.league;
      if (l.fee.trim() && !isWhole(l.fee)) errors.leagueFee = e.fee;
      if (draft.leaguePrizes.some((p) => !p.place.trim() || (p.amount.trim() && !isWhole(p.amount)))) errors.leaguePrizes = e.prize;
      if (!isWhole(l.squadMin) || wholeOf(l.squadMin) < 1) errors.squadMin = e.squad;
      if (!isWhole(l.squadMax) || wholeOf(l.squadMax) < 1) errors.squadMax = e.squad;
      if (!errors.squadMin && !errors.squadMax && wholeOf(l.squadMin) > wholeOf(l.squadMax))
        errors.squadMin = e.squadOrder;
      if (l.customTies ? l.customTies.length === 0 : l.tieMatches.length === 0) errors.tieMatches = e.tie;
      if (l.customTies?.some((t) => !t.name.trim())) errors.tieMatches = e.tieName;
      const played = [...(['round_robin'] as const), ...(l.playoffPlan === 'second_groups' ? (['second_group'] as const) : []), ...((l.playoffPlan ?? (draft.format.stage === 'rr_playoffs' ? 'seeded' : 'none')) !== 'none' ? (['playoffs'] as const) : [])];
      if (l.customTies && l.customTies.length > 0 && played.some((s) => !l.customTies?.some((t) => !t.stages || t.stages.includes(s)))) errors.tieMatches = e.tieStage;
      for (const key of ['playerFee', 'minMen', 'minWomen', 'minVeterans'] as const) {
        if (l[key].trim() && !isWhole(l[key])) errors[`league.${key}`] = e.whole;
      }
      if (l.tiered)
        l.tierRows.forEach((row, i) => {
          if (row.count.trim() && (!isWhole(row.count) || wholeOf(row.count) > 30)) errors[`league.tier.${i}`] = e.whole;
        });
      if (!isWhole(l.lineupWindow) || wholeOf(l.lineupWindow) < 5 || wholeOf(l.lineupWindow) > 240) errors['league.lineupWindow'] = e.lineupWindow;
    } else {
      if (!draft.categories.some((c) => c.isOffered)) errors.categories = e.noCategory;
      for (const c of draft.categories) {
        if (!c.isOffered) continue;
        if (!c.name.trim()) errors[`cat.${c.key}.name`] = e.categoryName;
        if (c.limit.trim() && (!isWhole(c.limit) || wholeOf(c.limit) < 1 || wholeOf(c.limit) > NO_ENTRY_LIMIT)) errors[`cat.${c.key}.limit`] = e.limit;
        if (c.fee.trim() && !isWhole(c.fee)) errors[`cat.${c.key}.fee`] = e.fee;
        const ceiling = ceilingOf(c.ceiling);
        if (ceiling === undefined) errors[`cat.${c.key}.ceiling`] = e.ceiling;
        const [min, max] = [ageOf(c.minAge), ageOf(c.maxAge)];
        if (min === undefined || max === undefined) errors[`cat.${c.key}.age`] = e.age;
        else if (min !== null && max !== null && min > max) errors[`cat.${c.key}.age`] = e.ageOrder;
        Object.assign(errors, handbookErrors(draft, c));
      }
    }
  }
  if (step === 3) {
    if (draft.type !== 'league' && draft.format.stage === 'groups') {
      const sizes = draft.categories.filter((c) => c.isOffered && !c.formatId && !c.groups.trim() && isWhole(c.limit)).map((c) => wholeOf(c.limit));
      const smallest = sizes.length > 0 ? Math.min(...sizes) : null;
      if (smallest !== null && draft.format.groupCount * 2 > smallest) errors.groups = e.groupsFit(smallest);
      else if (smallest !== null && draft.format.qualifiersPerGroup > Math.floor(smallest / draft.format.groupCount)) errors.groups = e.throughFit(Math.floor(smallest / draft.format.groupCount));
      if ((draft.format.wildcards ?? 0) > draft.format.groupCount) errors.groups = e.wildcardsFit(draft.format.groupCount);
    }
    const l = draft.type === 'league' ? draft.league : null;
    if (l) {
      const plan = l.playoffPlan ?? (draft.format.stage === 'rr_playoffs' ? 'seeded' : 'none');
      const groups = l.groupCount;
      if (groups > 1 && groups * 2 > l.teamCount) errors['league.groups'] = e.tooManyGroups(Math.floor(l.teamCount / 2));
      else if (plan === 'cross_groups' && groups < 2) errors['league.playoffs'] = e.crossGroups;
      else if (plan === 'second_groups') {
        const need = l.secondThrough * (l.secondSilver ? 2 : 1);
        if (groups < 2) errors['league.playoffs'] = e.secondNeedsGroups;
        else if (need > Math.floor(l.teamCount / groups)) errors['league.playoffs'] = e.secondTooMany(need, Math.floor(l.teamCount / groups));
        else if (l.secondGroups * 2 > groups * l.secondThrough) errors['league.playoffs'] = e.secondTooFew(Math.floor((groups * l.secondThrough) / 2));
      }
      else if (plan === 'page' && l.teamCount < 4) errors['league.playoffs'] = e.playoffTeams(4);
      else if (plan === 'gold_silver' && l.teamCount < 10) errors['league.playoffs'] = e.playoffTeams(10);
      else if (plan === 'seeded' && l.playoffTeams > l.teamCount) errors['league.playoffs'] = e.playoffTeams(l.playoffTeams);
    }
    const rest = draft.restMinutes.trim();
    if (!/^-?\d{1,4}$/.test(rest) || wholeOf(rest) < 0 || wholeOf(rest) > MAX_REST)
      errors.restMinutes = e.rest;
  }
  if (step === 4) {
    const { opensOn, closesOn } = draft.form.controls;
    if (!opensOn) errors.opensOn = e.opensOn;
    if (!closesOn) errors.closesOn = e.closesOn;
    else if (opensOn && closesOn <= opensOn) errors.closesOn = e.closeAfterOpen;
    // Entries close by the first playing day (the draw is made from them).
    else if (draft.startsOn && closesOn > draft.startsOn) errors.closesOn = e.closeAfterStart;
  }
  if (step === 5) for (const s of [1, 2, 3, 4]) Object.assign(errors, validateStep(draft, s, today));
  return errors;
}

/** The errors of a category's handbook fields, keyed `cat.<key>.<field>`. */
function handbookErrors(draft: WizardDraft, c: CategoryItem): WizardErrors {
  const errors: WizardErrors = {};
  const e = oc.errors;
  const at = (field: string) => `cat.${c.key}.${field}`;
  const limit = isWhole(c.limit) ? wholeOf(c.limit) : null;
  if (c.minEntries.trim()) {
    if (!isWhole(c.minEntries) || wholeOf(c.minEntries) < 2) errors[at('min')] = e.minEntries;
    else if (limit !== null && wholeOf(c.minEntries) > limit) errors[at('min')] = e.minOverMax;
  }
  if (ceilingOf(c.floor) === undefined) errors[at('ceiling')] = e.ceiling;
  else if ((ceilingOf(c.floor) ?? 0) > (ceilingOf(c.ceiling) ?? 99)) errors[at('ceiling')] = e.floorOverCeiling;
  if (c.pairAge.trim() && (ageOf(c.pairAge) === undefined || (ageOf(c.pairAge) ?? 0) < 10)) errors[at('pairAge')] = e.age;
  if (c.earlyFee.trim() || c.earlyUntil) {
    if (!isWhole(c.earlyFee)) errors[at('early')] = e.fee;
    else if (!c.earlyUntil) errors[at('early')] = e.earlyUntil;
    else if (isWhole(c.fee) && wholeOf(c.earlyFee) >= wholeOf(c.fee)) errors[at('early')] = e.earlyBelow;
  }
  if (c.playsOn && ((draft.startsOn && c.playsOn < draft.startsOn) || (draft.endsOn && c.playsOn > draft.endsOn))) errors[at('session')] = e.sessionDay;
  else if ((c.startsAt.trim() && !isClock(c.startsAt)) || (c.endsAt.trim() && !isClock(c.endsAt))) errors[at('session')] = e.clock;
  else if (isClock(c.startsAt) && isClock(c.endsAt) && c.endsAt.trim() <= c.startsAt.trim()) errors[at('session')] = e.sessionOrder;
  if (c.prizes.some((p) => !p.place.trim() || (p.amount.trim() && !isWhole(p.amount)))) errors[at('prizes')] = e.prize;
  else if (Object.values(c.bounties).some((v) => v?.trim() && !isWhole(v))) errors[at('prizes')] = e.whole;
  if (c.reEntry) {
    const [places, back] = [isWhole(c.reEntry.places) ? wholeOf(c.reEntry.places) : 0, isWhole(c.reEntry.groups) ? wholeOf(c.reEntry.groups) : -1];
    if (places < 2 || places > 128 || back < 0 || back > 16 || (c.reEntry.fee.trim() && !isWhole(c.reEntry.fee))) errors[at('reEntry')] = e.whole;
    else if (back * 2 > places) errors[at('reEntry')] = e.groupsFit(places);
  }
  const groups = isWhole(c.groups) ? wholeOf(c.groups) : null;
  if ((c.groups.trim() && (groups === null || groups < 1 || groups > 32)) || (c.through.trim() && (!isWhole(c.through) || wholeOf(c.through) < 1 || wholeOf(c.through) > 16)) || (c.wildcards.trim() && !isWhole(c.wildcards)))
    errors[at('groups')] = e.whole;
  else if (groups !== null && limit !== null && groups * 2 > limit) errors[at('groups')] = e.groupsFit(limit);
  else if (groups !== null && limit !== null && isWhole(c.through) && wholeOf(c.through) > Math.floor(limit / groups)) errors[at('groups')] = e.throughFit(Math.floor(limit / groups));
  else if (isWhole(c.wildcards) && wholeOf(c.wildcards) > (groups ?? draft.format.groupCount)) errors[at('groups')] = e.wildcardsFit(groups ?? draft.format.groupCount);
  return errors;
}

/** A category's round scoring: the tournament's, with the category's own rounds over it; null when none differ. */
export function stageRulesOf(draft: Pick<WizardDraft, 'stageRules'>, own: StageRules | null = null): StageRules | null {
  const merged = { ...(draft.stageRules ?? {}), ...(own ?? {}) };
  return Object.keys(merged).length > 0 ? merged : null;
}

/** A category's handbook fields as the contract keeps them; only what is set, so a plain category stays plain. */
function handbookFields(draft: WizardDraft, c: CategoryItem) {
  const whole = (text: string) => (isWhole(text) ? wholeOf(text) : null);
  const stages = stageRulesOf(draft, c.stageRules);
  const rated = c.ceiling.trim() !== '' || c.floor.trim() !== '';
  return {
    ...(whole(c.minEntries) !== null ? { minEntries: whole(c.minEntries) } : {}),
    ...(whole(c.groups) !== null ? { groupCount: whole(c.groups) } : {}),
    ...(whole(c.through) !== null ? { qualifiersPerGroup: whole(c.through) } : {}),
    ...(whole(c.wildcards) !== null ? { wildcards: whole(c.wildcards) } : {}),
    ...(c.third ? { thirdPlace: c.third } : {}),
    ...(stages ? { stageRules: stages } : {}),
    ...(ceilingOf(c.floor) ? { ratingFloor: ceilingOf(c.floor) } : {}),
    ...(rated && c.ratingSource === 'dupr' ? { ratingSource: 'dupr' as const } : {}),
    ...(ageOf(c.pairAge) && c.discipline !== 'singles' ? { pairAge: ageOf(c.pairAge) } : {}),
    ...(c.ageOn && (c.minAge.trim() || c.maxAge.trim() || c.pairAge.trim()) ? { ageOn: c.ageOn } : {}),
    ...(c.prizes.length > 0
      ? { prizes: c.prizes.map((p) => ({ place: p.place.trim(), amountPaise: whole(p.amount) === null ? null : (whole(p.amount) ?? 0) * 100, ...(p.note.trim() ? { note: p.note.trim() } : {}) })) }
      : {}),
    ...(Object.values(c.bounties).some((v) => (whole(v ?? '') ?? 0) > 0)
      ? { bounties: Object.fromEntries(ROUND_KEYS.flatMap((k) => ((whole(c.bounties[k] ?? '') ?? 0) > 0 ? [[k, (whole(c.bounties[k] ?? '') ?? 0) * 100]] : []))) }
      : {}),
    ...(c.invited ? { isInvitational: true } : {}),
    ...(c.reEntry ? { reEntry: { places: whole(c.reEntry.places) ?? 8, feePaise: (whole(c.reEntry.fee) ?? 0) * 100, groupCount: whole(c.reEntry.groups) ?? 0, ...(c.reEntry.note.trim() ? { note: c.reEntry.note.trim() } : {}) } } : {}),
    ...(c.playsOn ? { playsOn: c.playsOn } : {}),
    ...(isClock(c.startsAt) ? { startsAt: c.startsAt.trim() } : {}),
    ...(isClock(c.endsAt) ? { endsAt: c.endsAt.trim() } : {}),
    ...(whole(c.earlyFee) !== null && c.earlyUntil ? { earlyFee: { feePaise: (whole(c.earlyFee) ?? 0) * 100, until: c.earlyUntil } } : {}),
  };
}

/** The first step with an error, for Publish. */
export function firstBadStep(draft: WizardDraft, today?: string): number | null {
  for (const s of [1, 2, 3, 4]) if (Object.keys(validateStep(draft, s, today)).length > 0) return s;
  return null;
}

/** A category's rules: the tournament's, with its own scoring, target and best of when it has them. */
export function finalRules(
  draft: Pick<WizardDraft, 'rules' | 'golden'> & { goldenAt?: string; sport?: SportKey },
  override: Override | null,
): ScoringRules {
  const target = override?.target ?? draft.rules.target;
  const timeoutsPerGame =
    override && override.target !== draft.rules.target && (draft.sport ?? 'pickleball') === 'pickleball'
      ? timeoutsForTarget(target)
      : draft.rules.timeoutsPerGame;
  const { goldenPointAt: _ignored, ...base } = draft.rules;
  return {
    ...base,
    ...(override ?? {}),
    target,
    timeoutsPerGame,
    // Win by 2 (the rulebook) unless the organiser typed another lead.
    winBy: draft.rules.winBy ?? 2,
    ...(draft.golden ? { goldenPointAt: goldenFor(draft, target) } : {}),
  };
}

/** The golden point of a game to `target`: as typed for the tournament's own target, else one below it. */
export function goldenFor(draft: Pick<WizardDraft, 'rules' | 'golden'> & { goldenAt?: string; sport?: SportKey }, target: number): number {
  const typed = /^\d{1,2}$/.test((draft.goldenAt ?? '').trim()) ? Number(draft.goldenAt) : NaN;
  const fallback = goldenDefault(draft.sport ?? 'pickleball', target) ?? target - 1;
  return target === draft.rules.target && typed >= Math.min(fallback, target - 1) && typed <= target + 10 ? typed : fallback;
}

/** An instant for a venue date and time: `2026-12-13`, `09:00` is 03:30 UTC. */
export const venueInstant = (date: string, time: string) =>
  new Date(`${date}T${time}:00${IST}`).toISOString();
/** The venue date of an instant. */
export const venueDate = (instant: string) =>
  new Date(Date.parse(instant) + 330 * 60_000).toISOString().slice(0, 10);

/**
 * The public rules lines (`extraRules`) the players read on the Rules tab: third place, the minimum rest (both
 * also in the format, D-C27) and the golden point when it is chosen.
 */
export function extraRulesOf(
  draft: Pick<WizardDraft, 'thirdPlace' | 'restMinutes' | 'format'> &
    Partial<Pick<WizardDraft, 'golden' | 'goldenAt' | 'rules' | 'categories' | 'ownRules' | 'sport' | 'deuce'>>,
): { label: string; text: string }[] {
  const lines: { label: string; text: string }[] = [];
  const r = oc.rulesLines;
  const sport = draft.sport ?? 'pickleball';
  if (draft.golden && draft.rules && sport !== 'pickleball') {
    const at = goldenFor({ rules: draft.rules, golden: true, goldenAt: draft.goldenAt ?? '', sport }, draft.rules.target);
    lines.push({ label: sportRulesLines.goldenLabel(sport), text: sportRulesLines.golden(sport, at) });
  } else if (draft.golden && draft.rules) {
    const targets = [
      draft.rules.target,
      ...(draft.categories ?? []).flatMap((c) =>
        c.isOffered && c.override ? [c.override.target] : [],
      ),
    ];
    const distinct = [...new Set(targets)];
    const rules = draft.rules;
    const at = (t: number) => goldenFor({ rules, golden: true, goldenAt: draft.goldenAt ?? '' }, t);
    lines.push({
      label: r.goldenLabel,
      text:
        distinct.length === 1
          ? r.golden(at(rules.target))
          : distinct.map((t) => r.goldenTo(at(t), t)).join(' '),
    });
  }
  if ((sport === 'tennis' || sport === 'padel') && draft.deuce) lines.push({ label: sportRulesLines.deuceLabel, text: sportRulesLines.deuce[draft.deuce] });
  if (draft.format.stage !== 'rr' && draft.thirdPlace !== 'none')
    lines.push({ label: r.thirdPlaceLabel, text: r.thirdPlace[draft.thirdPlace] });
  const rest = wholeOf(draft.restMinutes);
  if (Number.isFinite(rest) && rest > 0) lines.push({ label: r.restLabel, text: r.rest(rest) });
  for (const own of draft.ownRules ?? []) if (own.label.trim() && own.text.trim()) lines.push({ label: own.label.trim(), text: own.text.trim() });
  return lines;
}

/** The labels of the rules lines the builder derives; every other line is the organiser's own. */
const derivedLabels = (): string[] => [
  oc.rulesLines.thirdPlaceLabel,
  oc.rulesLines.restLabel,
  oc.rulesLines.goldenLabel,
  sportRulesLines.deuceLabel,
  sportRulesLines.goldenLabel('badminton'),
  sportRulesLines.goldenLabel('tennis'),
];

const tieMatch = (key: TieKey): LeagueTieMatch => ({
  ...TIE[key],
  name: oc.categories.league.tieNames[key],
});

/** A category played in pairs is offered (a league's entries are teams and players, never pairs). */
export const hasPairs = (draft: Pick<WizardDraft, 'type' | 'categories'>): boolean =>
  draft.type !== 'league' && draft.categories.some((c) => c.isOffered && c.discipline !== 'singles' && !(c.formatId && PARTNER_FORMAT_IDS.includes(c.formatId)));

/**
 * The form as it follows the categories: the partner fields are asked when a doubles category is offered (in any
 * type of tournament), and never when every category is singles; partner requests likewise.
 */
export function syncedForm(draft: Pick<WizardDraft, 'type' | 'categories' | 'form'>): FormItem {
  const pairs = hasPairs(draft);
  const has = draft.form.fields.some((f) => f.key === 'partner');
  const without = draft.form.fields.filter((f) => f.key !== 'partner');
  const at = without.findIndex((f) => f.key === 'rules');
  const fields = pairs
    ? has
      ? draft.form.fields
      : [...without.slice(0, at < 0 ? without.length : at), field('partner', 'required', true), ...(at < 0 ? [] : without.slice(at))]
    : without;
  // A limit needs its answer: a DUPR limit asks for the DUPR ID, an age limit for the date of birth.
  const on = draft.type === 'league' ? [] : draft.categories.filter((c) => c.isOffered);
  const need = new Set<FormFieldKey>([
    ...(on.some((c) => c.ratingSource === 'dupr' && (c.ceiling.trim() || c.floor.trim())) ? (['dupr'] as const) : []),
    ...(on.some((c) => c.minAge.trim() || c.maxAge.trim() || c.pairAge.trim()) ? (['dob'] as const) : []),
  ]);
  const asked = fields.some((f) => need.has(f.key) && f.state !== 'required') ? fields.map((f) => (need.has(f.key) ? { ...f, state: 'required' as const } : f)) : fields;
  const controls = pairs ? draft.form.controls : { ...draft.form.controls, allowsPartnerRequests: false };
  return asked === draft.form.fields && controls === draft.form.controls ? draft.form : { ...draft.form, fields: asked, controls };
}

export function toForm(form: FormItem): FormInput {
  const c = form.controls;
  return {
    fields: form.fields,
    questions: form.questions,
    controls: {
      opensAt: venueInstant(c.opensOn, OPEN_TIME),
      closesAt: venueInstant(c.closesOn, CLOSE_TIME),
      closedByOrganiserAt: null,
      approval: c.approval,
      whenFull: c.whenFull,
      collectsFee: c.collectsFee,
      refundPolicy: c.refundPolicy,
      allowsPartnerRequests: c.allowsPartnerRequests,
      partnerHoldHours: 48,
    },
  };
}

const optionalWhole = (text: string): number | null => (/^\d{1,6}$/.test(text.trim()) ? wholeOf(text) : null);
/** A fee as typed in whole rupees, in paise; blank is free. */
const feeOf = (text: string): number => (optionalWhole(text) ?? 0) * 100;
/** A tie match's places as typed ("AB", "C"), kept only when every letter is one of the league's `count` categories. */
const placesOf = (text: string, count: number): Tier[] | undefined => {
  const used = TIER_IDS.slice(0, count) as readonly string[];
  const letters = text.split('');
  return letters.length > 0 && letters.every((l) => used.includes(l)) ? (letters as Tier[]) : undefined;
};
/** A builder tie match as the contract's: ids made safe, places only when the squads are tiered. */
export const tieOf = (item: TieItem, tiered: boolean, tierCount: number = 3): LeagueTieMatch => {
  const tiers = tiered ? placesOf(item.tiers, tierCount) : undefined;
  const target = /^\d{1,2}$/.test((item.target ?? '').trim()) && Number(item.target) > 0 ? Number(item.target) : null;
  const own = { ...(target !== null ? { target } : {}), ...(item.scoring ? { scoring: item.scoring } : {}) };
  return {
    id: item.id,
    name: item.name.trim() || item.id,
    category: item.category,
    players: item.players,
    ...(tiers && tiers.length === item.players ? { tiers } : {}),
    ...(Object.keys(own).length > 0 ? { rules: own } : {}),
    ...(item.stages ? { stages: item.stages } : {}),
  };
};

/** The squads' category counts as the contract's: row 1 is A, row 2 B ... ; a blank count is 0. */
function squadTiers(rows: readonly TierRow[], n: (text: string, fallback: number) => number): NonNullable<NonNullable<LeagueSettings['squadRules']>['tiers']> {
  const out: Partial<Record<Tier, number>> = {};
  rows.forEach((r, i) => {
    const id = TIER_IDS[i];
    if (id) out[id] = n(r.count, 0);
  });
  return { A: 0, ...out };
}

/**
 * The league's settings: the plain ones, then each production field only when it differs from a plain league,
 * so a plain league's payload is what it always was.
 */
function leagueSettings(draft: WizardDraft, league: LeagueItem, plan: (typeof PLAYOFF_PLANS)[number]): LeagueSettings {
  const n = (text: string, fallback: number) => optionalWhole(text) ?? fallback;
  const groups = league.groupCount;
  const playoffTeamCount =
    plan === 'none' ? 0 : plan === 'seeded' ? league.playoffTeams : plan === 'page' ? 4 : plan === 'cross_groups' ? Math.min(32, groups * 2) : plan === 'second_groups' ? Math.min(32, groups * league.secondThrough * (league.secondSilver ? 2 : 1)) : 10;
  const squadRules = {
    minMen: n(league.minMen, 0),
    minWomen: n(league.minWomen, 0),
    minVeterans: n(league.minVeterans, 0),
    veteranAge: optionalWhole(league.veteranAge),
    tiers: league.tiered ? squadTiers(league.tierRows, n) : null,
    ...(league.tiered && league.tierRows.some((r, i) => r.name.trim() && r.name.trim() !== TIER_IDS[i])
      ? { tierNames: Object.fromEntries(league.tierRows.map((r, i) => [TIER_IDS[i], r.name.trim()]).filter(([id, name]) => name && name !== id)) as Partial<Record<Tier, string>> }
      : {}),
  };
  const hasSquadRules = squadRules.minMen + squadRules.minWomen + squadRules.minVeterans > 0 || squadRules.tiers !== null;
  const stageRules = (text: string, noCap: boolean) => {
    const target = optionalWhole(text) ?? draft.rules.target;
    return { target, goldenPointAt: noCap || !draft.golden ? null : goldenFor(draft, target) };
  };
  const trump = n(league.trump, 0);
  const mixedAdvantage = n(league.mixedAdvantage, 0);
  const playerFee = optionalWhole(league.playerFee);
  // "Per tie won" with a sweep bonus or a trump still writes the points (else the bonus would be lost).
  const basis = league.pointsBasis ?? (n(league.sweepBonus, 0) > 0 || trump > 0 ? 'tie' : null);
  return {
    teamCount: league.teamCount,
    squadMin: wholeOf(league.squadMin),
    squadMax: wholeOf(league.squadMax),
    tieMatches: league.customTies ? league.customTies.map((t) => tieOf(t, league.tiered, league.tierRows.length)) : league.tieMatches.map(tieMatch),
    lineupWindowMinutes: Math.min(240, Math.max(5, n(league.lineupWindow, 30))),
    playoffTeamCount: Math.min(32, playoffTeamCount),
    ...(groups > 1 ? { groupCount: groups, tableMode: league.tableMode } : {}),
    ...(league.playoffPlan && plan !== 'none' ? { playoffPlan: plan } : {}),
    ...(plan === 'second_groups' ? { secondStage: { qualifiersPerGroup: league.secondThrough, groupsPerCup: league.secondGroups, hasSilver: league.secondSilver } } : {}),
    ...(basis
      ? {
          points: {
            basis,
            tieWin: draft.format.pointsPerWin,
            tieDraw: 1,
            matchWin: n(league.matchWin, 3),
            closeLoss: n(league.closeLoss, 0),
            closeMargin: n(league.closeMargin, 2),
            sweepBonus: n(league.sweepBonus, 0),
            trump,
          },
        }
      : {}),
    ...(league.tieBreaks === 'matches_points' ? { tieBreaks: 'matches_points' as const } : {}),
    ...(league.onePlayerOneMatch ? { onePlayerOneMatch: true } : {}),
    ...(league.lineupFinal ? { lineupFinal: true } : {}),
    ...(league.stopAtMajority && plan !== 'none' ? { stopAtMajority: true } : {}),
    ...(mixedAdvantage > 0 ? { mixedAdvantage: Math.min(5, mixedAdvantage) } : {}),
    ...(league.semiTarget ? { semiFinalRules: stageRules(league.semiTarget, false) } : {}),
    ...(league.finalTarget || league.finalNoCap ? { finalRules: stageRules(league.finalTarget, league.finalNoCap) } : {}),
    ...(hasSquadRules ? { squadRules } : {}),
    ...(playerFee !== null && playerFee > 0 ? { playerFeePaise: playerFee * 100 } : {}),
  };
}

/** The builder's fields from stored league settings (a copied tournament). */
function extrasFrom(settings: Partial<LeagueSettings>): LeagueExtras {
  const plain = plainLeague();
  const known = (m: Omit<LeagueTieMatch, 'name'>) => TIE_KEYS.some((k) => TIE[k].category === m.category && TIE[k].players === m.players) && !m.tiers && !m.rules && !m.stages;
  const ties = settings.tieMatches ?? [];
  const p = settings.points;
  const str = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));
  return {
    ...plain,
    customTies: ties.length > 0 && !ties.every(known) ? ties.map((t) => ({ id: t.id, name: t.name, category: t.category, players: t.players, tiers: (t.tiers ?? []).join(''), target: str(t.rules?.target), scoring: t.rules?.scoring ?? null, stages: t.stages ?? null })) : null,
    playerFee: settings.playerFeePaise ? String(Math.round(settings.playerFeePaise / 100)) : '',
    minMen: str(settings.squadRules?.minMen || null),
    minWomen: str(settings.squadRules?.minWomen || null),
    minVeterans: str(settings.squadRules?.minVeterans || null),
    veteranAge: str(settings.squadRules?.veteranAge ?? 50),
    tiered: !!settings.squadRules?.tiers || ties.some((t) => t.tiers),
    tierRows: settings.squadRules?.tiers
      ? leagueTiers(settings.squadRules).map((t) => ({ name: t.name, count: str(t.need) }))
      : defaultTierRows(),
    groupCount: settings.groupCount ?? 1,
    tableMode: settings.tableMode ?? 'per_group',
    playoffPlan: settings.playoffPlan ?? null,
    ...(settings.secondStage
      ? { secondThrough: settings.secondStage.qualifiersPerGroup, secondGroups: settings.secondStage.groupsPerCup, secondSilver: settings.secondStage.hasSilver }
      : {}),
    playoffTeams: Math.min(32, Math.max(2, settings.playoffTeamCount ?? 4)),
    pointsBasis: p?.basis ?? null,
    matchWin: str(p?.matchWin ?? 3),
    closeLoss: str(p?.closeLoss ?? 0),
    closeMargin: str(p?.closeMargin ?? 2),
    sweepBonus: str(p?.sweepBonus ?? 0),
    trump: str(p?.trump ?? 0),
    mixedAdvantage: str(settings.mixedAdvantage ?? 0),
    tieBreaks: settings.tieBreaks ?? 'official',
    onePlayerOneMatch: settings.onePlayerOneMatch ?? false,
    lineupFinal: settings.lineupFinal ?? false,
    lineupWindow: str(settings.lineupWindowMinutes ?? 30),
    stopAtMajority: settings.stopAtMajority ?? false,
    semiTarget: str(settings.semiFinalRules?.target),
    finalTarget: str(settings.finalRules?.target),
    finalNoCap: settings.finalRules ? settings.finalRules.goldenPointAt === null : false,
  };
}

/**
 * The payload of a draft that is not finished yet, for previews and summaries: entry dates not chosen yet read
 * as the tournament's (or today's) so nothing throws; never sent.
 */
export function draftPayload(draft: WizardDraft): TournamentDraft {
  const day = (text: string) => (/^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null);
  const fallback = day(draft.startsOn) ?? '2026-01-01';
  const c = draft.form.controls;
  return toPayload({ ...draft, form: { ...draft.form, controls: { ...c, opensOn: day(c.opensOn) ?? fallback, closesOn: day(c.closesOn) ?? fallback } } });
}

/**
 * The stored type of what was built: any mix of singles, doubles and mixed events is one tournament. It is kept as
 * 'singles' only when every event is played by single players (the word players filter by); a sport played in pairs is 'doubles'.
 */
export function storedType(draft: Pick<WizardDraft, 'type' | 'sport' | 'categories'>): TournamentType {
  if (draft.type === 'league') return 'league';
  const on = draft.categories.filter((c) => c.isOffered);
  const singles = on.length > 0 && on.every((c) => c.discipline === 'singles' && !(c.formatId && PARTNER_FORMAT_IDS.includes(c.formatId)));
  return singles && sportOf(draft.sport).hasSingles ? 'singles' : 'doubles';
}

/** What `tournaments.create` takes. Call only when `validateStep(draft, 5)` is empty. */
export function toPayload(draft: WizardDraft): TournamentDraft {
  const league = draft.type === 'league' ? draft.league : null;
  const playoffs = draft.format.stage === 'rr_playoffs';
  const rest = wholeOf(draft.restMinutes);
  const extras = {
    thirdPlace: draft.format.stage === 'rr' || (league && league.playoffPlan) ? ('none' as const) : draft.thirdPlace,
    minRestMinutes: Number.isFinite(rest) ? Math.min(MAX_REST, Math.max(0, rest)) : 10,
  };
  const plan = league ? (league.playoffPlan ?? (playoffs ? 'seeded' : 'none')) : 'none';
  const format: Format = league
    ? { ...draft.format, ...extras, stage: league.playoffPlan ? (plan === 'none' ? 'rr' : 'rr_playoffs') : draft.format.stage, groupCount: 1, qualifiersPerGroup: plan !== 'none' ? 4 : 1 }
    : { ...draft.format, ...extras };
  const categories: TournamentDraft['categories'] = league
    ? [
        {
          name: 'Team league',
          discipline: 'team',
          eligibility: 'open',
          maxEntries: league.teamCount,
          feePaise: feeOf(league.fee),
          feeUnit: 'team',
          isOffered: true,
          rules: finalRules(draft, null),
          formatId: league.formatId,
          ...(stageRulesOf(draft) ? { stageRules: stageRulesOf(draft) } : {}),
          ...(draft.leaguePrizes.length > 0 ? { prizes: handbookFields(draft, { ...PLAIN_ITEM, prizes: draft.leaguePrizes }).prizes } : {}),
        },
        // With a player fee, players register on their own (a captain who plays registers here too).
        ...(wholeOf(league.playerFee) > 0
          ? [
              {
                name: leagueWizard.playerCategory,
                discipline: 'singles' as const,
                eligibility: 'open' as const,
                maxEntries: Math.min(512, league.teamCount * Math.max(1, wholeOf(league.squadMax))),
                feePaise: wholeOf(league.playerFee) * 100,
                feeUnit: 'player' as const,
                isOffered: true,
                rules: finalRules(draft, null),
              },
            ]
          : []),
      ]
    : draft.categories
        .filter((c) => c.isOffered)
        .map((c) => ({
          name: c.name.trim(),
          discipline: c.discipline,
          eligibility: c.eligibility,
          // Blank: no limit (the contract's ceiling).
          maxEntries: c.limit.trim() ? Math.min(NO_ENTRY_LIMIT, wholeOf(c.limit)) : NO_ENTRY_LIMIT,
          feePaise: feeOf(c.fee),
          feeUnit: c.feeUnit,
          isOffered: true,
          // Players who change partners every round play doubles matches.
          rules: { ...finalRules(draft, c.override), ...(c.formatId && PARTNER_FORMAT_IDS.includes(c.formatId) ? { format: 'doubles' as const } : { format: c.discipline === 'singles' ? ('singles' as const) : ('doubles' as const) }) },
          ratingCeiling: ceilingOf(c.ceiling) ?? null,
          ageGroup: ageGroupOf(c),
          formatId: c.formatId,
          formatRounds: /^\d+$/.test(c.rounds.trim()) && Number(c.rounds) >= 1 ? Math.min(30, Number(c.rounds)) : null,
          ...handbookFields(draft, c),
        }));
  return {
    clientId: draft.clientId,
    name: draft.name.trim(),
    sport: draft.sport,
    type: storedType(draft),
    startsOn: draft.startsOn,
    endsOn: draft.endsOn,
    venueName: draft.venueName.trim(),
    courtCount: draft.courtCount,
    format,
    league: league ? leagueSettings(draft, league, plan) : null,
    categories,
    form: toForm(syncedForm(draft)),
    coverPhotoId: draft.coverPhotoId,
    galleryIds: draft.galleryIds,
    promoVideo: draft.promoVideo,
    isFeatured: draft.isFeatured,
  };
}

/** A category item with nothing set, for the fields a league shares with a category (its prizes). */
const PLAIN_ITEM: CategoryItem = category('', '', 'team', 'open', 0, 0, 'team');

/** The form as the builder holds it, from a stored form. */
export function formItemOf(form: RegistrationForm): FormItem {
  const c = form.controls;
  return {
    fields: form.fields,
    questions: form.questions,
    controls: {
      opensOn: venueDate(c.opensAt),
      closesOn: venueDate(c.closesAt),
      approval: c.approval,
      whenFull: c.whenFull,
      collectsFee: c.collectsFee,
      refundPolicy: c.refundPolicy,
      allowsPartnerRequests: c.allowsPartnerRequests,
    },
  };
}

type Source = {
  name: string;
  sport?: SportKey;
  type: TournamentType;
  venue: { name: string };
  courtCount: number;
  format: Format;
  league: (Partial<LeagueSettings> & {
    teamCount: number;
    squadMin: number;
    squadMax: number;
    tieMatches: readonly (Omit<LeagueTieMatch, 'name'> & { name?: string })[];
  }) | null;
  extraRules: readonly { label: string; text: string }[];
  categories: readonly (Pick<
    Category,
    | 'name'
    | 'discipline'
    | 'eligibility'
    | 'maxEntries'
    | 'feePaise'
    | 'feeUnit'
    | 'isOffered'
    | 'rules'
  > &
    Partial<
      Pick<
        Category,
        | 'ratingCeiling' | 'ageGroup' | 'formatId' | 'formatRounds' | 'groupCount' | 'qualifiersPerGroup' | 'wildcards' | 'thirdPlace' | 'stageRules' | 'ratingFloor'
        | 'ratingSource' | 'ageOn' | 'pairAge' | 'minEntries' | 'prizes' | 'bounties' | 'reEntry' | 'isInvitational' | 'playsOn' | 'startsAt' | 'endsAt' | 'earlyFee'
      >
    > & { reEntryOf?: string | null })[];
};

const prizeItems = (prizes: Category['prizes']) => (prizes ?? []).map((p) => ({ place: p.place, amount: p.amountPaise === null ? '' : String(Math.round(p.amountPaise / 100)), note: p.note ?? '' }));
const sameJson = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** What the builder builds: a second chance is made on the Draw tab from the results, so it is not among them. */
const built = <T extends Pick<Source, 'categories'>>(source: T): T => ({ ...source, categories: source.categories.filter((c) => !c.reEntryOf) });

/**
 * ORG-072: a new draft from a tournament, on step 2 with "(copy)" after the name. Categories, fees, format and the
 * form are kept; the dates (and the entry dates) and the photos are cleared, and nothing of its entries comes along.
 */
export function draftFromTournament(
  from: Source,
  form: RegistrationForm,
  clientId: string,
): WizardDraft {
  const source = built(from);
  const base = createDraft(source.type, clientId, '', source.sport ?? 'pickleball');
  const deuceText = source.extraRules.find((l) => l.label === sportRulesLines.deuceLabel)?.text;
  const deuce = (['advantage', 'golden', 'star'] as const).find((d) => sportRulesLines.deuce[d] === deuceText) ?? base.deuce;
  const first = source.categories[0]?.rules ?? base.rules;
  const rules: ScoringRules = { ...first, goldenPointAt: undefined };
  const overrideOf = (r: ScoringRules): Override | null =>
    r.scoring === first.scoring && r.target === first.target && r.bestOf === first.bestOf
      ? null
      : { scoring: r.scoring, target: r.target, bestOf: r.bestOf };
  // Rounds scored the same way in every category are the tournament's (step 4); else each category keeps its own.
  const sharedStages = source.categories.length > 0 && source.categories.every((c) => c.discipline === 'singles' && source.type === 'league' ? true : sameJson(c.stageRules, source.categories[0]?.stageRules));
  const third = source.extraRules.find((l) => l.label === oc.rulesLines.thirdPlaceLabel)?.text;
  const rest = source.extraRules
    .find((l) => l.label === oc.rulesLines.restLabel)
    ?.text.match(/\d+/)?.[0];
  const item = formItemOf(form);
  const tieKey = (m: Omit<LeagueTieMatch, 'name'>) =>
    TIE_KEYS.find((k) => TIE[k].category === m.category && TIE[k].players === m.players);
  return {
    ...base,
    step: 1,
    name: `${source.name} (copy)`.slice(0, 80),
    venueName: source.venue.name,
    courtCount: source.courtCount,
    format: source.format,
    stageRules: sharedStages ? (source.categories[0]?.stageRules ?? null) : null,
    leaguePrizes: source.type === 'league' ? prizeItems(source.categories[0]?.prizes) : [],
    rules,
    deuce,
    golden: first.goldenPointAt !== undefined,
    goldenAt: first.goldenPointAt !== undefined && first.goldenPointAt !== first.target - 1 ? String(first.goldenPointAt) : '',
    ownRules: source.extraRules.filter((l) => !derivedLabels().includes(l.label)),
    thirdPlace:
      source.format.thirdPlace && source.format.thirdPlace !== 'none'
        ? source.format.thirdPlace
        : third === oc.rulesLines.thirdPlace.match
          ? 'match'
          : third === oc.rulesLines.thirdPlace.consolation
            ? 'consolation'
            : 'none',
    restMinutes:
      source.format.minRestMinutes !== undefined
        ? String(source.format.minRestMinutes)
        : (rest ?? '0'),
    categories:
      source.type === 'league'
        ? []
        : source.categories.map((c, i) => ({
            key: `c${i + 1}`,
            name: c.name,
            discipline: c.discipline,
            eligibility: c.eligibility,
            limit: c.maxEntries >= NO_ENTRY_LIMIT ? '' : String(c.maxEntries),
            fee: String(Math.round(c.feePaise / 100)),
            feeUnit: c.feeUnit,
            isOffered: c.isOffered,
            override: overrideOf(c.rules),
            ceiling: c.ratingCeiling ? c.ratingCeiling.toFixed(2) : '',
            minAge: c.ageGroup?.minAge ? String(c.ageGroup.minAge) : '',
            maxAge: c.ageGroup?.maxAge ? String(c.ageGroup.maxAge) : '',
            formatId: c.formatId ?? null,
            rounds: c.formatRounds ? String(c.formatRounds) : '',
            id: null,
            minEntries: c.minEntries ? String(c.minEntries) : '',
            groups: c.groupCount ? String(c.groupCount) : '',
            through: c.qualifiersPerGroup ? String(c.qualifiersPerGroup) : '',
            wildcards: c.wildcards === null || c.wildcards === undefined ? '' : String(c.wildcards),
            third: c.thirdPlace ?? null,
            stageRules: sharedStages ? null : (c.stageRules ?? null),
            floor: c.ratingFloor ? c.ratingFloor.toFixed(2) : '',
            ratingSource: c.ratingSource ?? 'flexon',
            pairAge: c.pairAge ? String(c.pairAge) : '',
            ageOn: c.ageOn ?? '',
            prizes: prizeItems(c.prizes),
            invited: c.isInvitational ?? false,
            bounties: Object.fromEntries(Object.entries(c.bounties ?? {}).map(([k, v]) => [k, String(Math.round((v ?? 0) / 100))])),
            reEntry: c.reEntry ? { places: String(c.reEntry.places), fee: c.reEntry.feePaise > 0 ? String(Math.round(c.reEntry.feePaise / 100)) : '', groups: String(c.reEntry.groupCount), note: c.reEntry.note ?? '' } : null,
            // A copy has new dates: its sessions keep their times, not their days.
            playsOn: '',
            startsAt: c.startsAt ?? '',
            endsAt: c.endsAt ?? '',
            earlyFee: c.earlyFee ? String(Math.round(c.earlyFee.feePaise / 100)) : '',
            earlyUntil: '',
          })),
    league:
      source.type === 'league' && source.league
        ? {
            teamCount: source.league.teamCount,
            fee: String(Math.round((source.categories[0]?.feePaise ?? 0) / 100)),
            squadMin: String(source.league.squadMin),
            squadMax: String(source.league.squadMax),
            tieMatches: source.league.tieMatches.flatMap((m) => tieKey(m) ?? []),
            formatId: (['mlp_team', 'team_custom', 'team_knockout'] as const).find((f) => f === source.categories[0]?.formatId) ?? 'team_custom',
            ...extrasFrom({ ...source.league, tieMatches: source.league.tieMatches.map((m) => ({ ...m, name: m.name ?? m.id })) }),
          }
        : base.league,
    form: { ...item, controls: { ...item.controls, opensOn: '', closesOn: '' } },
  };
}

/**
 * Production: the builder's draft for editing a published tournament: everything as it stands (name, dates,
 * photos, entry dates), each category tied to the one it saves to.
 */
export function draftForEdit(
  from: Source & {
    id: string;
    startsOn: string;
    endsOn: string;
    coverPhoto: { id: string } | null;
    gallery: readonly { id: string }[];
    promoVideo?: WizardDraft['promoVideo'];
    isFeatured?: boolean;
    categories: readonly (Source['categories'][number] & { id: string })[];
  },
  form: RegistrationForm,
): WizardDraft {
  const source = built(from);
  const copy = draftFromTournament(source, form, source.id.length >= 8 ? source.id : `edit-${source.id}`);
  return {
    ...copy,
    name: source.name,
    startsOn: source.startsOn,
    endsOn: source.endsOn,
    coverPhotoId: source.coverPhoto?.id ?? null,
    galleryIds: source.gallery.map((g) => g.id),
    promoVideo: source.promoVideo ?? null,
    isFeatured: source.isFeatured ?? false,
    categories: copy.categories.map((c, i) => ({ ...c, id: source.categories[i]?.id ?? null, playsOn: source.categories[i]?.playsOn ?? '', earlyUntil: source.categories[i]?.earlyFee?.until ?? '' })),
    form: formItemOf(form),
    editing: {
      id: source.id,
      leagueCategoryId: source.type === 'league' ? (source.categories[0]?.id ?? null) : null,
      playerCategoryId: source.type === 'league' ? (source.categories[source.categories.findIndex((c) => c.discipline !== 'team')]?.id ?? null) : null,
    },
  };
}

/**
 * A league's categories when saving: the team category keeps its id; the player registration keeps its id, and stays
 * (switched off) when the player fee is cleared, so its entries are kept.
 */
function leagueCategories(made: TournamentDraft['categories'], editing: WizardDraft['editing']) {
  const [team, players] = made;
  const playerId = editing?.playerCategoryId ?? null;
  return [
    ...(team ? [{ ...team, ...(editing?.leagueCategoryId ? { id: editing.leagueCategoryId } : {}) }] : []),
    ...(players ? [{ ...players, ...(playerId ? { id: playerId } : {}) }] : []),
    ...(!players && playerId && team ? [{ ...team, name: leagueWizard.playerCategory, discipline: 'singles' as const, feeUnit: 'player' as const, feePaise: 0, formatId: null, isOffered: false, id: playerId }] : []),
  ];
}

/**
 * Production: what saving an edited tournament sends: the details, format and league (`tournaments.update`), the
 * category list with each category's id (`tournaments.saveCategories`; a category no longer offered stays, off)
 * and the entry form (`tournaments.updateForm`).
 */
export function toEditPayloads(draft: WizardDraft) {
  const payload = toPayload(draft);
  const editing = draft.editing;
  const { clientId: _client, type: _type, sport: _sport, categories: _categories, form, ...rest } = payload;
  const patch = { ...rest, extraRules: extraRulesOf(draft) };
  const every = toPayload({ ...draft, categories: draft.categories.map((c) => ({ ...c, isOffered: true })) }).categories;
  const categories =
    draft.type === 'league'
      ? leagueCategories(payload.categories, editing)
      : draft.categories.flatMap((c, i) => {
          const made = every[i];
          if (!made || (!c.isOffered && !c.id)) return [];
          return [{ ...made, isOffered: c.isOffered, ...(c.id ? { id: c.id } : {}) }];
        });
  return { patch, categories, form };
}
