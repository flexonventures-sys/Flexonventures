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
  ScoringRulesSchema,
  TournamentDraftSchema,
  TournamentTypeSchema,
  type Category,
  type Discipline,
  type Eligibility,
  type FeeUnit,
  type FieldState,
  type FormFieldKey,
  type Format,
  type LeagueTieMatch,
  type RegistrationForm,
  type ScoringRules,
  type TournamentType,
} from '@/contract';
import { oc } from '@/copy/organiser-create';
import { defaultRules, timeoutsForTarget } from '@/lib/scoring';

/** IST has no daylight saving: entries open at 9:00 AM and close at 11:59 PM, venue time. */
const IST = '+05:30';
const OPEN_TIME = '09:00';
const CLOSE_TIME = '23:59';

const TieKeySchema = z.enum(['md', 'wd', 'xd', 'ms', 'ws']);
export type TieKey = z.infer<typeof TieKeySchema>;
const TIE: Record<TieKey, Omit<LeagueTieMatch, 'name'>> = {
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
});
export type CategoryItem = z.infer<typeof CategoryItemSchema>;

const LeagueItemSchema = z.object({
  teamCount: z.number().int().min(2).max(32),
  fee: z.string().max(9),
  squadMin: z.string().max(3),
  squadMax: z.string().max(3),
  tieMatches: z.array(TieKeySchema),
  /** Production: the team format from the Format Library. */
  formatId: z.enum(['mlp_team', 'team_custom', 'team_knockout']).default('team_custom'),
});
export type LeagueItem = z.infer<typeof LeagueItemSchema>;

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
  categories: z.array(CategoryItemSchema),
  league: LeagueItemSchema.nullable(),
  format: FormatSchema,
  /** The tournament's scoring; a category's `override` replaces scoring, target and best of. */
  rules: ScoringRulesSchema,
  /** D-23: golden point at one below the target, in place of win by 2. */
  golden: z.boolean(),
  thirdPlace: ThirdPlaceSchema,
  /** As typed, minutes. */
  restMinutes: z.string().max(4),
  form: FormItemSchema,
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

const category = (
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
  ceiling: '',
  minAge: '',
  maxAge: '',
  formatId: null,
  rounds: '',
});

function defaultsFor(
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
      categories: [
        category('ms', "Men's singles", 'singles', 'men', 32, 800, 'player'),
        category('ws', "Women's singles", 'singles', 'women', 16, 800, 'player'),
      ],
      league: null,
      format,
      rules: defaultRules('singles'),
      golden: false,
      thirdPlace: 'none',
    };
  }
  if (type === 'league') {
    return {
      categories: [],
      league: {
        teamCount: 8,
        fee: '9600',
        squadMin: '6',
        squadMax: '10',
        tieMatches: ['md', 'wd', 'xd'],
        formatId: 'team_custom',
      },
      format: {
        ...format,
        stage: 'rr',
        groupCount: 1,
        qualifiersPerGroup: 1,
        matchMinutes: 40,
        firstMatchTime: '17:00',
      },
      rules: defaultRules('doubles'),
      golden: false,
      thirdPlace: 'none',
    };
  }
  return {
    categories: [
      category('md', "Men's doubles", 'doubles', 'men', 24, 1400, 'pair'),
      category('wd', "Women's doubles", 'doubles', 'women', 16, 1400, 'pair'),
      category('xd', 'Mixed doubles', 'mixed', 'mixed', 24, 1400, 'pair'),
    ],
    league: null,
    format,
    rules: defaultRules('doubles'),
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
      collectsFee: true,
      refundPolicy: 'until_close',
      allowsPartnerRequests: type === 'doubles',
    },
  };
}

/** A new draft. `today` is the venue's date (entries open today by default). */
export function createDraft(type: TournamentType, clientId: string, today: string): WizardDraft {
  return {
    version: 1,
    clientId,
    step: 0,
    returnToReview: false,
    type,
    name: '',
    startsOn: '',
    endsOn: '',
    venueName: 'Flexon Arena, Salt Lake',
    courtCount: 4,
    coverPhotoId: null,
    galleryIds: [],
    promoVideo: null,
    ...defaultsFor(type),
    restMinutes: '10',
    form: defaultForm(type, today),
  };
}

/** Step 1: a new type resets the categories, the form and the stage to that type's defaults (ORG-013 step 3). */
export function setType(draft: WizardDraft, type: TournamentType): WizardDraft {
  if (draft.type === type) return draft;
  return {
    ...draft,
    type,
    ...defaultsFor(type),
    form: defaultForm(type, draft.form.controls.opensOn),
  };
}

const isWhole = (text: string) => /^\d{1,6}$/.test(text.trim());
const wholeOf = (text: string) => Number.parseInt(text.trim(), 10);
/** D-C27: the contract takes 0 to 60 minutes of rest. */
const MAX_REST = 60;
/** A typed rating ceiling: null when empty, undefined when not a rating from 2.00 to 6.00. */
export function ceilingOf(text: string): number | null | undefined {
  const t = text.trim();
  if (!t) return null;
  if (!/^\d(\.\d{1,2})?$/.test(t)) return undefined;
  const n = Number(t);
  return n >= 2 && n <= 6 ? n : undefined;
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

/** The errors of one step (empty when it may continue), keyed by field. */
export function validateStep(draft: WizardDraft, step: number): WizardErrors {
  const errors: WizardErrors = {};
  const e = oc.errors;
  if (step === 1) {
    if (!draft.name.trim()) errors.name = e.name;
    if (!draft.startsOn) errors.startsOn = e.startsOn;
    if (!draft.endsOn) errors.endsOn = e.endsOn;
    else if (draft.startsOn && draft.endsOn < draft.startsOn) errors.endsOn = e.endBeforeStart;
    if (!draft.venueName.trim()) errors.venueName = e.venue;
  }
  if (step === 2) {
    if (draft.type === 'league' && draft.league) {
      const l = draft.league;
      if (!isWhole(l.fee)) errors.leagueFee = e.fee;
      if (!isWhole(l.squadMin) || wholeOf(l.squadMin) < 1) errors.squadMin = e.squad;
      if (!isWhole(l.squadMax) || wholeOf(l.squadMax) < 1) errors.squadMax = e.squad;
      if (!errors.squadMin && !errors.squadMax && wholeOf(l.squadMin) > wholeOf(l.squadMax))
        errors.squadMin = e.squadOrder;
      if (l.tieMatches.length === 0) errors.tieMatches = e.tie;
    } else {
      if (!draft.categories.some((c) => c.isOffered)) errors.categories = e.noCategory;
      for (const c of draft.categories) {
        if (!c.isOffered) continue;
        if (!c.name.trim()) errors[`cat.${c.key}.name`] = e.categoryName;
        if (!isWhole(c.limit) || wholeOf(c.limit) < 1) errors[`cat.${c.key}.limit`] = e.limit;
        if (!isWhole(c.fee)) errors[`cat.${c.key}.fee`] = e.fee;
        const ceiling = ceilingOf(c.ceiling);
        if (ceiling === undefined) errors[`cat.${c.key}.ceiling`] = e.ceiling;
        const [min, max] = [ageOf(c.minAge), ageOf(c.maxAge)];
        if (min === undefined || max === undefined) errors[`cat.${c.key}.age`] = e.age;
        else if (min !== null && max !== null && min > max) errors[`cat.${c.key}.age`] = e.ageOrder;
      }
    }
  }
  if (step === 3) {
    const rest = draft.restMinutes.trim();
    if (!/^-?\d{1,4}$/.test(rest) || wholeOf(rest) < 0 || wholeOf(rest) > MAX_REST)
      errors.restMinutes = e.rest;
  }
  if (step === 4) {
    const { opensOn, closesOn } = draft.form.controls;
    if (!opensOn) errors.opensOn = e.opensOn;
    if (!closesOn) errors.closesOn = e.closesOn;
    else if (opensOn && closesOn <= opensOn) errors.closesOn = e.closeAfterOpen;
  }
  if (step === 5) for (const s of [1, 2, 3, 4]) Object.assign(errors, validateStep(draft, s));
  return errors;
}

/** The first step with an error, for Publish. */
export function firstBadStep(draft: WizardDraft): number | null {
  for (const s of [1, 2, 3, 4]) if (Object.keys(validateStep(draft, s)).length > 0) return s;
  return null;
}

/** A category's rules: the tournament's, with its own scoring, target and best of when it has them. */
export function finalRules(
  draft: Pick<WizardDraft, 'rules' | 'golden'>,
  override: Override | null,
): ScoringRules {
  const target = override?.target ?? draft.rules.target;
  const timeoutsPerGame =
    override && override.target !== draft.rules.target
      ? timeoutsForTarget(target)
      : draft.rules.timeoutsPerGame;
  const { goldenPointAt: _ignored, ...base } = draft.rules;
  return {
    ...base,
    ...(override ?? {}),
    target,
    timeoutsPerGame,
    winBy: 2,
    ...(draft.golden ? { goldenPointAt: target - 1 } : {}),
  };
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
    Partial<Pick<WizardDraft, 'golden' | 'rules' | 'categories'>>,
): { label: string; text: string }[] {
  const lines: { label: string; text: string }[] = [];
  const r = oc.rulesLines;
  if (draft.golden && draft.rules) {
    const targets = [
      draft.rules.target,
      ...(draft.categories ?? []).flatMap((c) =>
        c.isOffered && c.override ? [c.override.target] : [],
      ),
    ];
    const distinct = [...new Set(targets)];
    lines.push({
      label: r.goldenLabel,
      text:
        distinct.length === 1
          ? r.golden(draft.rules.target - 1)
          : distinct.map((t) => r.goldenTo(t - 1, t)).join(' '),
    });
  }
  if (draft.format.stage !== 'rr' && draft.thirdPlace !== 'none')
    lines.push({ label: r.thirdPlaceLabel, text: r.thirdPlace[draft.thirdPlace] });
  const rest = wholeOf(draft.restMinutes);
  if (Number.isFinite(rest) && rest > 0) lines.push({ label: r.restLabel, text: r.rest(rest) });
  return lines;
}

const tieMatch = (key: TieKey): LeagueTieMatch => ({
  ...TIE[key],
  name: oc.categories.league.tieNames[key],
});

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

/** What `tournaments.create` takes. Call only when `validateStep(draft, 5)` is empty. */
export function toPayload(draft: WizardDraft): TournamentDraft {
  const league = draft.type === 'league' ? draft.league : null;
  const playoffs = draft.format.stage === 'rr_playoffs';
  const rest = wholeOf(draft.restMinutes);
  const extras = {
    thirdPlace: draft.format.stage === 'rr' ? ('none' as const) : draft.thirdPlace,
    minRestMinutes: Number.isFinite(rest) ? Math.min(MAX_REST, Math.max(0, rest)) : 10,
  };
  const format: Format = league
    ? { ...draft.format, ...extras, groupCount: 1, qualifiersPerGroup: playoffs ? 4 : 1 }
    : { ...draft.format, ...extras };
  const categories: TournamentDraft['categories'] = league
    ? [
        {
          name: 'Team league',
          discipline: 'team',
          eligibility: 'open',
          maxEntries: league.teamCount,
          feePaise: wholeOf(league.fee) * 100,
          feeUnit: 'team',
          isOffered: true,
          rules: finalRules(draft, null),
          formatId: league.formatId,
        },
      ]
    : draft.categories
        .filter((c) => c.isOffered)
        .map((c) => ({
          name: c.name.trim(),
          discipline: c.discipline,
          eligibility: c.eligibility,
          maxEntries: wholeOf(c.limit),
          feePaise: wholeOf(c.fee) * 100,
          feeUnit: c.feeUnit,
          isOffered: true,
          // Players who change partners every round play doubles matches.
          rules: { ...finalRules(draft, c.override), ...(c.formatId && PARTNER_FORMAT_IDS.includes(c.formatId) ? { format: 'doubles' as const } : { format: c.discipline === 'singles' ? ('singles' as const) : ('doubles' as const) }) },
          ratingCeiling: ceilingOf(c.ceiling) ?? null,
          ageGroup: ageGroupOf(c),
          formatId: c.formatId,
          formatRounds: /^\d+$/.test(c.rounds.trim()) && Number(c.rounds) >= 1 ? Math.min(30, Number(c.rounds)) : null,
        }));
  return {
    clientId: draft.clientId,
    name: draft.name.trim(),
    type: draft.type,
    startsOn: draft.startsOn,
    endsOn: draft.endsOn,
    venueName: draft.venueName.trim(),
    courtCount: draft.courtCount,
    format,
    league: league
      ? {
          teamCount: league.teamCount,
          squadMin: wholeOf(league.squadMin),
          squadMax: wholeOf(league.squadMax),
          tieMatches: league.tieMatches.map(tieMatch),
          lineupWindowMinutes: 30,
          playoffTeamCount: playoffs ? 4 : 0,
        }
      : null,
    categories,
    form: toForm(draft.form),
    coverPhotoId: draft.coverPhotoId,
    galleryIds: draft.galleryIds,
    promoVideo: draft.promoVideo,
  };
}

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
  type: TournamentType;
  venue: { name: string };
  courtCount: number;
  format: Format;
  league: {
    teamCount: number;
    squadMin: number;
    squadMax: number;
    tieMatches: readonly Omit<LeagueTieMatch, 'name'>[];
  } | null;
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
    Partial<Pick<Category, 'ratingCeiling' | 'ageGroup' | 'formatId' | 'formatRounds'>>)[];
};

/**
 * ORG-072: a new draft from a tournament, on step 2 with "(copy)" after the name. Categories, fees, format and the
 * form are kept; the dates (and the entry dates) and the photos are cleared, and nothing of its entries comes along.
 */
export function draftFromTournament(
  source: Source,
  form: RegistrationForm,
  clientId: string,
): WizardDraft {
  const base = createDraft(source.type, clientId, '');
  const first = source.categories[0]?.rules ?? base.rules;
  const rules: ScoringRules = { ...first, goldenPointAt: undefined };
  const overrideOf = (r: ScoringRules): Override | null =>
    r.scoring === first.scoring && r.target === first.target && r.bestOf === first.bestOf
      ? null
      : { scoring: r.scoring, target: r.target, bestOf: r.bestOf };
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
    rules,
    golden: first.goldenPointAt !== undefined,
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
            limit: String(c.maxEntries),
            fee: String(Math.round(c.feePaise / 100)),
            feeUnit: c.feeUnit,
            isOffered: c.isOffered,
            override: overrideOf(c.rules),
            ceiling: c.ratingCeiling ? c.ratingCeiling.toFixed(2) : '',
            minAge: c.ageGroup?.minAge ? String(c.ageGroup.minAge) : '',
            maxAge: c.ageGroup?.maxAge ? String(c.ageGroup.maxAge) : '',
            formatId: c.formatId ?? null,
            rounds: c.formatRounds ? String(c.formatRounds) : '',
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
          }
        : base.league,
    form: { ...item, controls: { ...item.controls, opensOn: '', closesOn: '' } },
  };
}
