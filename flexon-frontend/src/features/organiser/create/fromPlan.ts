/**
 * Production: a builder draft filled from IV-AI's plan. Only what the plan gives is set; everything else is the
 * blank builder's. The organiser opens it at step 1, checks every step and publishes: nothing is made here.
 */
import type { BuilderPlan, PlanCategory, RoundRules, ScoringRules, SportKey, StageRules } from '@/contract';
import { ROUND_KEYS, formatInfo } from '@/contract';
import { goldenDefault, sportOf } from '@/lib/sports';

import { newCategoryItem, withFormat } from './combine';
import { createDraft, defaultTierRows, setSport, setType, WizardDraftSchema, type CategoryItem, type WizardDraft } from './draft';

type Scoring = NonNullable<BuilderPlan['scoring']>;
const has = <T,>(v: T | null | undefined): v is T => v !== null && v !== undefined;
const str = (v: number | null | undefined) => (has(v) ? String(v) : '');

/** A round's own scoring; the golden point of a target the plan does not give stays the category's. */
function roundOf(s: Scoring | null | undefined, sport: SportKey): RoundRules | null {
  if (!s) return null;
  const p = sportOf(sport);
  const out: RoundRules = {
    ...(has(s.target) ? { target: s.target } : {}),
    ...(has(s.bestOf) ? { bestOf: s.bestOf } : {}),
    ...(has(s.type) && p.hasSideout ? { scoring: s.type } : {}),
    ...(has(s.goldenAt) && p.golden !== 'none' ? { goldenPointAt: s.goldenAt === 0 ? null : s.goldenAt } : {}),
    ...(has(s.decidingTo) && p.decidingTargets.length > 0 ? { decidingTarget: s.decidingTo === 0 ? null : s.decidingTo } : {}),
  };
  return Object.keys(out).length > 0 ? out : null;
}
function roundsOf(rounds: BuilderPlan['roundScoring'], sport: SportKey): StageRules | null {
  const out: StageRules = {};
  for (const key of ROUND_KEYS) {
    const own = roundOf(rounds?.[key], sport);
    if (own) out[key] = own;
  }
  return Object.keys(out).length > 0 ? out : null;
}

const prizesOf = (prizes: PlanCategory['prizes']): CategoryItem['prizes'] => (prizes ?? []).map((p) => ({ place: p.place, amount: str(p.amount || null), note: p.note ?? '' }));

function categoryOf(c: PlanCategory, d: WizardDraft, index: number): CategoryItem {
  const pairsOnly = !sportOf(d.sport).hasSingles;
  const plays = pairsOnly ? 'doubles' : (c.plays ?? (/singles/i.test(c.name) ? 'singles' : 'doubles'));
  const who = c.who ?? (/mixed/i.test(c.name) ? 'mixed' : /\bwomen/i.test(c.name) ? 'women' : /\bmen/i.test(c.name) ? 'men' : 'open');
  const singles = plays === 'singles';
  const eligibility = singles && who === 'mixed' ? 'open' : who;
  const s = c.scoring;
  const differs = !!s && ((has(s.target) && s.target !== d.rules.target) || (has(s.bestOf) && s.bestOf !== d.rules.bestOf) || (has(s.type) && s.type !== d.rules.scoring));
  const item = newCategoryItem(
    {
      name: c.name,
      discipline: singles ? 'singles' : eligibility === 'mixed' ? 'mixed' : 'doubles',
      eligibility,
      feeUnit: singles ? 'player' : 'pair',
      limit: str(c.max),
      fee: str(c.fee),
      minEntries: str(c.min),
      ceiling: has(c.ratingMax) ? c.ratingMax.toFixed(2) : '',
      floor: has(c.ratingMin) ? c.ratingMin.toFixed(2) : '',
      minAge: str(c.ageMin),
      maxAge: str(c.ageMax),
      pairAge: singles ? '' : str(c.pairAge),
      ageOn: c.ageOn ?? '',
      groups: str(c.groups),
      through: str(c.through),
      wildcards: str(c.wildcards),
      third: c.thirdPlace ?? null,
      playsOn: c.day ?? '',
      startsAt: c.from ?? '',
      endsAt: c.until ?? '',
      earlyFee: has(c.earlyFee) && c.earlyUntil ? String(c.earlyFee) : '',
      earlyUntil: has(c.earlyFee) && c.earlyUntil ? c.earlyUntil : '',
      prizes: prizesOf(c.prizes),
      invited: c.invited ?? false,
      bounties: Object.fromEntries(Object.entries(c.winCash ?? {}).flatMap(([k, v]) => (v ? [[k, String(v)]] : []))),
      reEntry: c.secondChance && (c.secondChance.places || c.secondChance.fee) ? { places: str(c.secondChance.places) || '8', fee: str(has(c.secondChance.fee) ? c.secondChance.fee || null : c.fee), groups: str(c.secondChance.groups) || '0', note: c.secondChance.note ?? '' } : null,
      override: differs ? { scoring: sportOf(d.sport).hasSideout ? (s?.type ?? d.rules.scoring) : d.rules.scoring, target: s?.target ?? d.rules.target, bestOf: s?.bestOf ?? d.rules.bestOf } : null,
      stageRules: roundsOf(c.roundScoring, d.sport),
    },
    d.sport,
    index,
  );
  // Team formats belong to leagues; the rest go on a category.
  if (!c.format || formatInfo(c.format).participant === 'team') return item;
  return { ...withFormat(item, c.format), rounds: formatInfo(c.format).stage === 'rounds' ? str(c.rounds) : '' };
}

function leagueOf(plan: BuilderPlan, d: WizardDraft): WizardDraft {
  const l = plan.league;
  if (!d.league || !l) return d;
  const pairsOnly = !sportOf(d.sport).hasSingles;
  const tiers = l.tiers ?? null;
  const letters = 'ABCDEF'.slice(0, tiers?.length ?? 0);
  const matches = l.matches ?? null;
  const playoffs = l.playoffs ?? null;
  return {
    ...d,
    league: {
      ...d.league,
      teamCount: l.teams ?? d.league.teamCount,
      fee: str(l.teamFee),
      playerFee: str(l.playerFee),
      squadMin: str(l.squadMin ?? l.squadMax),
      squadMax: str(l.squadMax ?? l.squadMin),
      minMen: str(l.minMen || null),
      minWomen: str(l.minWomen || null),
      minVeterans: str(l.minVeterans || null),
      veteranAge: str(l.veteranAge) || d.league.veteranAge,
      tiered: !!tiers,
      tierRows: tiers ? tiers.map((t) => ({ name: t.name, count: str(t.count) })) : defaultTierRows(),
      customTies: matches
        ? matches.map((m, i) => {
            const players = pairsOnly ? 2 : m.players === 1 ? 1 : 2;
            // One letter for a pair means both players of that category.
            const given = m.tiers && m.tiers.length === 1 && players === 2 ? m.tiers + m.tiers : (m.tiers ?? '');
            const places = [...given].every((x) => letters.includes(x)) && given.length === players ? given : '';
            return { id: `m${i + 1}`, name: m.name, category: players === 1 && m.who === 'mixed' ? ('open' as const) : (m.who ?? 'open'), players, tiers: places, target: str(m.target), scoring: m.scoring ?? null, stages: m.stage ? [m.stage] : null };
          })
        : null,
      groupCount: l.groups ?? 1,
      tableMode: l.table ?? 'per_group',
      playoffPlan: playoffs,
      playoffTeams: l.playoffTeams ?? d.league.playoffTeams,
      secondThrough: l.secondThrough ?? 2,
      secondGroups: l.secondGroups ?? 4,
      secondSilver: l.secondSilver ?? false,
      pointsBasis: l.pointsBasis ?? null,
      matchWin: str(l.matchWin) || d.league.matchWin,
      closeLoss: str(l.closeLoss) || '0',
      closeMargin: str(l.closeMargin) || '2',
      sweepBonus: str(l.sweepBonus) || '0',
      trump: str(l.trump) || '0',
      mixedAdvantage: str(l.mixedAdvantage) || '0',
      tieBreaks: l.tieBreaks ?? 'official',
      onePlayerOneMatch: l.onePlayerOneMatch ?? false,
      lineupFinal: l.lineupFinal ?? false,
      lineupWindow: str(l.lineupWindow) || '30',
      stopAtMajority: l.stopOnceWon ?? false,
    },
    leaguePrizes: prizesOf(l.prizes),
    format: { ...d.format, stage: playoffs && playoffs !== 'none' ? 'rr_playoffs' : 'rr', pointsPerWin: l.tieWin ?? d.format.pointsPerWin },
  };
}

/** The builder's draft of a plan. A new `clientId` is given, so publishing it can never repeat an earlier one. */
export function draftFromPlan(plan: BuilderPlan, clientId: string, today: string): WizardDraft {
  const sport = plan.sport ?? 'pickleball';
  const wanted = plan.type ?? (plan.league ? 'league' : (plan.categories ?? []).some((c) => c.plays !== 'singles') ? 'doubles' : 'singles');
  const type = wanted === 'singles' && !sportOf(sport).hasSingles ? 'doubles' : wanted;
  let d = setType(setSport(createDraft('doubles', clientId, today), sport), type);
  const profile = sportOf(sport);
  const s = plan.scoring;
  const target = s?.target ?? d.rules.target;
  const rules: ScoringRules = {
    ...d.rules,
    target,
    ...(has(s?.bestOf) ? { bestOf: s.bestOf } : {}),
    ...(has(s?.type) && profile.hasSideout ? { scoring: s.type } : {}),
    ...(has(s?.decidingTo) && s.decidingTo > 0 && profile.decidingTargets.length > 0 ? { decidingTarget: s.decidingTo } : {}),
  };
  const golden = profile.golden === 'none' ? false : has(s?.goldenAt) ? s.goldenAt > 0 : d.golden;
  const startsOn = plan.startsOn && plan.startsOn >= today ? plan.startsOn : '';
  const endsOn = startsOn ? (plan.endsOn && plan.endsOn >= startsOn ? plan.endsOn : startsOn) : '';
  d = {
    ...d,
    name: plan.name ?? '',
    startsOn,
    endsOn,
    venueName: plan.venue ?? '',
    courtCount: plan.courts ?? d.courtCount,
    rules,
    golden,
    goldenAt: golden ? str(has(s?.goldenAt) && s.goldenAt > 0 ? s.goldenAt : goldenDefault(sport, target)) : '',
    deuce: plan.deuce && profile.deuce.includes(plan.deuce) ? plan.deuce : d.deuce,
    stageRules: roundsOf(plan.roundScoring, sport),
    thirdPlace: plan.thirdPlace ?? 'none',
    restMinutes: has(plan.restMinutes) ? String(plan.restMinutes) : d.restMinutes,
    ownRules: (plan.rules ?? []).map((r) => ({ label: r.label, text: r.text })),
    fromGuide: true,
    format: {
      ...d.format,
      ...(type !== 'league' && plan.stage ? { stage: plan.stage } : {}),
      ...(type !== 'league' && has(plan.groups) ? { groupCount: plan.groups } : {}),
      ...(type !== 'league' && has(plan.through) ? { qualifiersPerGroup: plan.through } : {}),
      ...(type !== 'league' && plan.wildcards ? { wildcards: plan.wildcards } : {}),
      ...(has(plan.matchMinutes) ? { matchMinutes: plan.matchMinutes } : {}),
      ...(plan.firstMatch ? { firstMatchTime: plan.firstMatch } : {}),
      ...(plan.dayEnds ? { dayEndsAt: plan.dayEnds } : {}),
      ...(has(plan.walkoverMinutes) ? { walkoverAfterMinutes: plan.walkoverMinutes } : {}),
    },
    form: {
      ...d.form,
      controls: {
        ...d.form.controls,
        opensOn: plan.entriesOpen && plan.entriesOpen >= today ? plan.entriesOpen : today,
        closesOn: plan.entriesClose && plan.entriesClose > today && (!startsOn || plan.entriesClose <= startsOn) ? plan.entriesClose : '',
        ...(plan.approval ? { approval: plan.approval } : {}),
        ...(plan.whenFull ? { whenFull: plan.whenFull } : {}),
      },
    },
  };
  const filled = type === 'league' ? leagueOf(plan, d) : { ...d, categories: (plan.categories ?? []).map((c, i) => categoryOf(c, d, i)) };
  // The draft on this device is read back through its schema: a plan can never leave one that does not open.
  const checked = WizardDraftSchema.safeParse(filled);
  return checked.success ? checked.data : d;
}

/** What a plan holds, in a few words, for the card that offers it. */
export function planFacts(plan: BuilderPlan): { categories: number; teams: number | null; rules: number; prizes: number } {
  const prizes = (plan.categories ?? []).reduce((sum, c) => sum + (c.prizes?.length ?? 0), 0) + (plan.league?.prizes?.length ?? 0);
  return { categories: plan.categories?.length ?? 0, teams: plan.league ? (plan.league.teams ?? null) : null, rules: plan.rules?.length ?? 0, prizes };
}
