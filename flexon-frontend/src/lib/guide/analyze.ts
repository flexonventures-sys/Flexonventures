/**
 * Production: IV-AI's offline reading of a tournament format (typed, or the text of a Word or text file). It
 * picks out what the builder needs (sport, type, categories, stage, scoring, league ties) and what the builder
 * cannot do. The live IV-AI asks a language model with the full builder knowledge; this is what answers when it
 * is not connected, and the facts both start from. Pure: text in, a plan out.
 */
import type { FormatId, SportKey, TournamentType } from '@/contract';

import { goldenDefault, sportRules, SPORTS } from '../sports';

export type GapKey =
  | 'timed_matches'
  | 'multi_sport'
  | 'online_payment'
  | 'ranking_points'
  | 'handicap'
  | 'best_over_9'
  | 'lets_and_faults'
  | 'pairs_only'
  | 'teams_over_64'
  | 'ties_over_15'
  | 'courts_over_24'
  | 'auction'
  | 'dupr_check'
  | 'toss_order'
  | 'tag_match'
  | 'promotion'
  | 'late_penalty'
  | 'discounts';

export type Plan = {
  sport: SportKey | null;
  type: TournamentType | null;
  /** Categories asked for, in order: `ms` men's singles, `wd` women's doubles, `xd` mixed, `os` open singles, `od` open doubles. */
  categories: ('ms' | 'ws' | 'md' | 'wd' | 'xd' | 'os' | 'od')[];
  ageGroups: string[];
  ratingCeiling: number | null;
  formatId: FormatId | null;
  stage: 'rr' | 'ko' | 'groups' | 'rr_playoffs' | null;
  groupCount: number | null;
  qualifiers: number | null;
  thirdPlace: 'match' | 'consolation' | null;
  target: number | null;
  bestOf: number | null;
  /** The final's own target, when the text gives one ("finals to 15"). */
  finalTarget: number | null;
  scoring: 'sideout' | 'rally' | null;
  golden: number | null;
  decidingTarget: number | null;
  deuce: 'advantage' | 'golden' | 'star' | null;
  teamCount: number | null;
  ties: string[];
  courts: number | null;
  feeRupees: number | null;
  approval: 'auto' | 'manual' | null;
  waitlist: boolean | null;
  gaps: GapKey[];
  /** Facts the text does not give that the builder needs. */
  missing: ('sport' | 'type' | 'dates' | 'venue')[];
};

const has = (text: string, re: RegExp) => re.test(text);
const num = (text: string, re: RegExp): number | null => {
  const m = text.match(re);
  return m?.[1] ? Number(m[1].replace(/,/g, '')) : null;
};

const SPORT_WORDS: [SportKey, RegExp][] = [
  ['table_tennis', /\btable[\s-]?tennis\b|\bping[\s-]?pong\b|\bittf\b|\btt\b/i],
  ['padel', /\bpadel\b|\bpaddle tennis\b|\bfip\b|\bpremier padel\b/i],
  ['badminton', /\bbadminton\b|\bshuttle(cock)?\b|\bbwf\b|\bbai\b/i],
  ['squash', /\bsquash\b|\bpsa\b|\bpar\s?11\b/i],
  ['pickleball', /\bpickle[\s-]?ball\b|\bdupr\b|\bkitchen\b|\bipa\b|\bside[\s-]?out\b/i],
  ['tennis', /\btennis\b|\baita\b|\bitf\b|\butr\b|\bdeuce\b/i],
];

const FORMAT_WORDS: [FormatId, RegExp][] = [
  ['americano', /\bamericano\b/i],
  ['mexicano', /\bmexicano\b/i],
  ['king_court', /\bking (or|\/) queen of the court\b|\bking of the court\b|\bqueen of the court\b/i],
  ['shootout', /\bshoot[\s-]?out\b|\bup (and|&) down the river\b/i],
  ['rotating', /\brotating partners?\b|\bmixer\b/i],
  ['scramble', /\bscramble\b|\brandom partners?\b/i],
  ['swiss', /\bswiss\b/i],
  ['ladder', /\bladder\b/i],
  ['compass', /\bcompass\b/i],
  ['box_league', /\bbox league\b|\bboxes\b/i],
  ['pools_double_elim', /\bpools?\b.*\bdouble[\s-]elim/i],
  ['double_elim', /\bdouble[\s-]elim(ination)?\b/i],
  ['consolation', /\bconsolation\b|\bplate (event|competition|draw)\b/i],
  ['pools_medal', /\bmedal round\b|\bbronze\b/i],
];

/** The sports' own names, in the order of `NAMED`. */
const NAMED_KEYS: SportKey[] = ['pickleball', 'padel', 'badminton', 'squash', 'table_tennis', 'tennis'];
/** Sports named outright, for "more than one sport" (hints such as "deuce" or "kitchen" do not count). */
const NAMED: RegExp[] = [/\bpickle[\s-]?ball\b/i, /\bpadel\b/i, /\bbadminton\b/i, /\bsquash\b/i, /\btable[\s-]?tennis\b|\bping[\s-]?pong\b/i, /(?<!table[\s-]?)\btennis\b/i];

function sportOf(text: string): SportKey | null {
  // A sport named outright, most often first, before any hint: a stray "TT" in a scanned page is not table tennis.
  const named = NAMED.map((re, i) => ({ key: NAMED_KEYS[i], times: [...text.matchAll(new RegExp(re.source, 'gi'))].length })).sort((a, b) => b.times - a.times)[0];
  if (named?.key && named.times > 0) return named.key;
  const found = SPORT_WORDS.filter(([, re]) => has(text, re)).map(([k]) => k);
  // "table tennis" also says "tennis".
  const unique = found.filter((k) => !(k === 'tennis' && found.includes('table_tennis')));
  return unique[0] ?? null;
}

export function analyzeFormat(raw: string): Plan {
  const text = raw.replace(/\s+/g, ' ');
  const sport = sportOf(text);
  const sports = NAMED.filter((re) => has(text, re)).length;
  const profile = sport ? SPORTS[sport] : null;
  const gaps = new Set<GapKey>();

  // Type and categories.
  const league = has(text, /\bleague\b.*\bteams?\b|\bteams?\b.*\b(ties?|squads?|franchise|owners?)\b|\bfranchise\b|\bauction\b|\bteam (event|championship|league)\b|\b(davis|thomas|uber|swaythling|corbillon) cup\b/i);
  const doubles = has(text, /\bdoubles\b|\bpairs?\b|\bmixed\b|\bpartners?\b/i);
  const singles = has(text, /\bsingles\b/i);
  // "League" and "teams" alone also describe pairs playing a group stage ("league matches", "16 teams").
  const pairsEvent = has(text, /\bdoubles\b[^.]{0,40}\b(tournament|format)\b/i) && !has(text, /\bties?\b|\bsquads?\b|\bfranchise|\bowners?\b|\bauction\b|\bteam (event|championship|league)\b|\blineups?\b/i);
  const partnerFormat = has(text, /\bamericano\b|\bmexicano\b|\bmixer\b|\brotating partners?\b|\bscramble\b|\bshoot[\s-]?out\b|\bking (or|\/) queen of the court\b/i);
  const type: TournamentType | null = league && !pairsEvent ? 'league' : doubles || partnerFormat ? 'doubles' : singles ? 'singles' : null;
  const categories: Plan['categories'] = [];
  if (has(text, /\bmen'?s singles\b|\bboys'? singles\b|\bms\b/i)) categories.push('ms');
  if (has(text, /\bwomen'?s singles\b|\bgirls'? singles\b|\bws\b/i)) categories.push('ws');
  if (has(text, /\bmen'?s doubles\b|\bboys'? doubles\b|\bmd\b/i)) categories.push('md');
  if (has(text, /\bwomen'?s doubles\b|\bgirls'? doubles\b|\bwd\b/i)) categories.push('wd');
  if (has(text, /\bmixed doubles\b|\bmixed\b|\bxd\b/i)) categories.push('xd');
  if (has(text, /\bopen singles\b/i)) categories.push('os');
  if (has(text, /\bopen doubles\b/i)) categories.push('od');
  const ageGroups = [...new Set((text.match(/\b(u[-\s]?\d{2}|under[-\s]\d{2}|\d{2}\s?\+|\d{2} and (over|above)|veterans?|seniors?|juniors?)\b/gi) ?? []).map((s) => s.toLowerCase()))].slice(0, 6);
  const ceiling = num(text, /\b(?:dupr|rating)[^0-9]{0,20}([2-6]\.\d{1,2})\b/i);

  // Stage and format.
  const formatId = FORMAT_WORDS.find(([, re]) => has(text, re))?.[0] ?? null;
  const groupWords = has(text, /\b(groups?|pools?|round[\s-]robin)\b/i);
  const knockout = has(text, /\bknock[\s-]?out\b|\bsemi[\s-]?finals?\b|\bquarter[\s-]?finals?\b|\bplay[\s-]?offs?\b|\belimination\b|\bbracket\b|\bfinals?\b/i);
  const stage: Plan['stage'] = type === 'league'
    ? knockout ? 'rr_playoffs' : 'rr'
    : groupWords && knockout ? 'groups' : groupWords ? 'rr' : knockout ? 'ko' : null;
  const groupCount = num(text, /\b(\d{1,2})\s+(?:groups|pools|boxes)\b/i) ?? (has(text, /\btwo (groups|pools)\b/i) ? 2 : has(text, /\bfour (groups|pools)\b/i) ? 4 : null);
  const qualifiers = num(text, /\btop\s+(\d)\s+(?:from|of|in)?\s*(?:each|every)?\s*(?:group|pool)/i) ?? (has(text, /\btop two\b/i) ? 2 : groupWords ? num(text, /\btop\s+(\d)\b(?!\s*\w*\s*(?:teams?|players?) (?:win|get))/i) : null);
  const thirdPlace = has(text, /\bthird[\s-]place\b|\b3rd[\s-]place\b|\bbronze\b/i) ? 'match' : has(text, /\bconsolation\b|\bplate\b/i) ? 'consolation' : null;

  // Scoring.
  const bestOf = num(text, /\bbest[\s-]of[\s-](\d)\b/i) ?? (has(text, /\bbest of three\b/i) ? 3 : has(text, /\bbest of five\b/i) ? 5 : has(text, /\bone game\b|\bsingle game\b/i) ? 1 : null);
  const target =
    num(text, /\b(?:games?|played|first)\s+to\s+(\d{1,2})\b/i) ??
    num(text, /\bto\s+(\d{1,2})\s+points\b/i) ??
    num(text, /\b(\d{1,2})[\s-]point (?:games?|rally)\b/i) ??
    (has(text, /\bpro[\s-]?set\b/i) ? 8 : has(text, /\bshort sets?\b|\bfast ?4\b/i) ? 4 : null);
  const finalTarget = num(text.replace(/\b(?:semi|quarter)[\s-]*finals?\b/gi, 'knockouts'), /\bfinals?\b[^.]{0,40}\b(?:to|of|at)\s+(\d{1,2})\s*(?:points?)?\b/i);
  const scoring = has(text, /\bside[\s-]?out\b/i) ? 'sideout' : has(text, /\brally[\s-]?(point )?scoring\b|\bpoint[\s-]a[\s-]rally\b|\bpar\b/i) ? 'rally' : null;
  const cap = num(text, /\bcap(?:ped)?\s+(?:at\s+)?(\d{2})\b/i);
  const goldenAt = num(text, /\bgolden point at\s+(\d{1,2})/i);
  const tiebreakAt = num(text, /\btie[\s-]?break at\s+(\d)\s*[-–]?\s*(?:all|\d)?/i);
  const golden = cap !== null ? cap - 1 : goldenAt ?? tiebreakAt ?? (has(text, /\btie[\s-]?break\b/i) && (sport === 'tennis' || sport === 'padel') ? goldenDefault(sport, target ?? 6) : null);
  const decidingTarget =
    num(text, /\b(?:super|match|champions)[\s-]?tie[\s-]?break(?:er)?\s+(?:to|of)\s+(\d{1,2})\b/i) ??
    (has(text, /\b(?:super|match|champions)[\s-]?tie[\s-]?break/i) ? 10 : null);
  const deuce = has(text, /\bstar point\b/i) ? 'star' : has(text, /\bno[\s-]?ad\b|\bgolden point at deuce\b|\bdeuce.{0,30}golden point\b|\bgolden point.{0,20}40/i) ? 'golden' : has(text, /\badvantage\b/i) ? 'advantage' : null;

  // League.
  // "6 groups of 4 teams" are 24 teams; else the largest "N teams" the text gives ("top 4 teams" is smaller).
  const groupOf = text.match(/\b(\d{1,2})\s+(?:groups?|pools?)\s*(?:of|x|×)\s*(\d{1,2})\s+teams?\b/i);
  const teamCount = groupOf ? Number(groupOf[1]) * Number(groupOf[2]) : [...text.matchAll(/\b(\d{1,3})\s+teams\b/gi)].reduce<number | null>((most, m) => Math.max(most ?? 0, Number(m[1])), null);
  const ties: string[] = [];
  const tieText = text.match(/\b(?:each|every) tie[^.]{0,160}/i)?.[0] ?? '';
  for (const [key, re] of [
    ["men's doubles", /men'?s doubles/i],
    ["women's doubles", /women'?s doubles/i],
    ['mixed doubles', /mixed/i],
    ["men's singles", /men'?s singles/i],
    ["women's singles", /women'?s singles/i],
  ] as const) {
    if (tieText && re.test(tieText)) ties.push(key);
  }
  const tieCount = num(text, /\b(\d)\s+(?:matches|rubbers|games)\s+(?:a|per|in each)\s+tie\b/i);

  // Entry.
  const courts = num(text, /\b(\d{1,2})\s+(?:courts?|tables)\b/i);
  const feeRupees = num(text, /(?:₹|rs\.?|inr)\s?(\d[\d,]{1,8})/i) ?? num(text, /\b(\d[\d,]{2,8})\s?(?:rupees|\/-)/i);
  const approval = has(text, /\bfirst[\s-]come[\s-]first[\s-]serve/i) ? 'auto' : has(text, /\bapprov(al|ed) by\b|\bscreen(ing|ed)\b/i) ? 'manual' : null;
  const waitlist = has(text, /\bwait[\s-]?list\b/i) ? true : null;

  // What the builder cannot do.
  if (has(text, /\b(\d{1,2})[\s-]?min(ute)?s?\s+(?:per\s+)?(?:match|game|round)s?\b.*\b(timed|time[\s-]limit|whoever leads|when the (bell|whistle|time))\b|\btimed (matches|games|rounds)\b/i)) gaps.add('timed_matches');
  if (sports > 1) gaps.add('multi_sport');
  if (has(text, /\bpay(ment)? online\b|\bupi\b|\brazorpay\b|\bpayment gateway\b/i)) gaps.add('online_payment');
  if (has(text, /\branking points\b|\bAITA points\b|\bBWF points\b|\bITTF points\b|\bdupr (?:points|update)\b/i)) gaps.add('ranking_points');
  if (!league && has(text, /\bhandicap\b/i)) gaps.add('handicap');
  if (bestOf !== null && bestOf > 9) gaps.add('best_over_9');
  if (has(text, /\blet\b|\bfoot[\s-]?fault\b|\bservice fault\b/i)) gaps.add('lets_and_faults');
  if (sport && profile && !profile.hasSingles && singles) gaps.add('pairs_only');
  if (teamCount !== null && teamCount > 64) gaps.add('teams_over_64');
  if (tieCount !== null && tieCount > 15) gaps.add('ties_over_15');
  if (courts !== null && courts > 24) gaps.add('courts_over_24');
  if (has(text, /\bauction\b|\bbidding\b|\bwallet\b/i)) gaps.add('auction');
  if (has(text, /\bdupr\b/i)) gaps.add('dupr_check');
  if (league && has(text, /\btoss winner\b|\btoss\b[^.]{0,60}\b(selects?|chooses?|order)\b/i)) gaps.add('toss_order');
  if (has(text, /\btag (match|game)/i)) gaps.add('tag_match');
  if (has(text, /\bpromotion (for|and|to)\b|\brelegat/i)) gaps.add('promotion');
  if (has(text, /\blate\b[^.]{0,80}\b(handicap|points?)\b/i)) gaps.add('late_penalty');
  if (has(text, /\bdiscount\b|\bcoupon\b|\bpromo code\b|\bcode\s*[-:]\s*[A-Z0-9]{4,}/i)) gaps.add('discounts');

  const missing: Plan['missing'] = [];
  if (!sport) missing.push('sport');
  if (!type) missing.push('type');
  if (!has(text, /\b\d{1,2}(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\b|\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/i)) missing.push('dates');
  if (!has(text, /\bvenue\b|\barena\b|\bclub\b|\bcourts? at\b|\bstadium\b|\bcomplex\b/i)) missing.push('venue');

  return {
    sport,
    type,
    categories,
    ageGroups,
    ratingCeiling: ceiling,
    formatId,
    stage,
    groupCount,
    qualifiers,
    thirdPlace,
    target,
    bestOf,
    finalTarget: finalTarget !== null && finalTarget !== target && finalTarget > 3 ? finalTarget : null,
    scoring: sport && sport !== 'pickleball' ? 'rally' : scoring,
    golden,
    decidingTarget,
    deuce,
    teamCount,
    ties,
    courts,
    feeRupees,
    approval,
    waitlist,
    gaps: [...gaps],
    missing,
  };
}

/** The scoring the builder will hold for a plan: what the text says, the sport's defaults for the rest. */
export function planRules(plan: Plan) {
  const sport = plan.sport ?? 'pickleball';
  const base = sportRules(sport, plan.type === 'singles' ? 'singles' : 'doubles');
  const profile = SPORTS[sport];
  const target = plan.target !== null && profile.targets.includes(plan.target) ? plan.target : base.target;
  const bestOf = plan.bestOf !== null && profile.bestOf.includes(plan.bestOf) ? plan.bestOf : base.bestOf;
  const golden = plan.golden ?? (profile.golden === 'cap' || profile.golden === 'tiebreak' ? goldenDefault(sport, target) : null);
  return {
    target,
    bestOf,
    scoring: profile.hasSideout ? (plan.scoring ?? base.scoring) : ('rally' as const),
    golden,
    decidingTarget: plan.decidingTarget !== null && profile.decidingTargets.includes(plan.decidingTarget) ? plan.decidingTarget : null,
    targetOffered: plan.target === null || profile.targets.includes(plan.target),
    bestOfOffered: plan.bestOf === null || profile.bestOf.includes(plan.bestOf),
  };
}
