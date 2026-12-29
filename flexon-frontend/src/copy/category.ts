/**
 * Production: what a handbook sets for one category, in words: who may enter, its groups, the scoring of its
 * rounds, its session and its prizes. Shared by the builder's review, the organiser's Overview and FLEXON PLAY,
 * so the three always say the same.
 */
import { ROUND_KEYS, type Category, type RoundKey, type RoundRules, type ScoringRules, type SportKey, type StageRules } from '@/contract';
import { formatDate, formatInr } from '@/lib/category-format';
import { withRoundRules } from '@/lib/scoring';

import { sportScoringLine } from './sports';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** "18:30" as "6:30 PM". */
export const clock = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

export const roundKeyName: Record<RoundKey, string> = {
  group: 'Group matches',
  second_group: 'Second group stage',
  round_of_32: 'Round of 32 and earlier',
  round_of_16: 'Round of 16',
  qualifier: 'Qualifiers and eliminators',
  quarter_final: 'Quarter-finals',
  semi_final: 'Semi-finals',
  third_place: 'Third-place match',
  final: 'Final',
};

/** A match's scoring in one line, in its sport's words: "1 game to 15, side-out scoring, golden point at 14–14". */
export function scoringText(rules: ScoringRules, sport: SportKey = 'pickleball'): string {
  if (sport !== 'pickleball') return sportScoringLine(sport, rules);
  const games = rules.bestOf === 1 ? `1 game to ${rules.target}` : `Best of ${rules.bestOf} games to ${rules.target}`;
  const win = rules.goldenPointAt === undefined ? `win by ${rules.winBy}` : `golden point at ${rules.goldenPointAt}–${rules.goldenPointAt}`;
  return `${games}, ${rules.scoring === 'sideout' ? 'side-out' : 'rally'} scoring, ${win}`;
}

const sameRules = (a: RoundRules | undefined, b: RoundRules | undefined) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The rounds that play their own scoring, first round first; rounds in a row with the same scoring share a line. */
export function roundLines(rules: ScoringRules, stages: StageRules | null | undefined, sport: SportKey = 'pickleball'): { label: string; text: string }[] {
  const own = ROUND_KEYS.filter((k) => stages?.[k]);
  const out: { keys: RoundKey[]; rules: RoundRules }[] = [];
  for (const key of own) {
    const last = out[out.length - 1];
    if (last && sameRules(last.rules, stages?.[key])) last.keys.push(key);
    else out.push({ keys: [key], rules: stages?.[key] ?? {} });
  }
  return out.map((g) => ({ label: g.keys.map((k) => roundKeyName[k]).join(', '), text: scoringText(withRoundRules(rules, g.rules), sport) }));
}

type Who = Partial<Pick<Category, 'ratingCeiling' | 'ratingFloor' | 'ratingSource' | 'ageGroup' | 'ageOn' | 'pairAge'>>;
/** Who may enter by rating and age: "DUPR up to 3.50. Ages 35 and over on 1 Jan 2027". Empty when anyone may. */
export function eligibilityLine(c: Who): string {
  const [min, max] = [c.ageGroup?.minAge ?? null, c.ageGroup?.maxAge ?? null];
  const source = c.ratingSource === 'dupr' ? 'DUPR' : 'Rating';
  const rating =
    c.ratingFloor && c.ratingCeiling
      ? `${source} ${c.ratingFloor.toFixed(2)} to ${c.ratingCeiling.toFixed(2)}`
      : c.ratingCeiling
        ? `${source} up to ${c.ratingCeiling.toFixed(2)}`
        : c.ratingFloor
          ? `${source} ${c.ratingFloor.toFixed(2)} and above`
          : null;
  const age = min && max ? `Ages ${min} to ${max}` : min ? `Ages ${min} and over` : max ? `Ages up to ${max}` : null;
  const pair = c.pairAge ? `One partner ${c.pairAge} or over, the other under ${c.pairAge}` : null;
  const on = c.ageOn && (age || pair) ? ` on ${formatDate(c.ageOn)}` : '';
  return [rating, age ? `${age}${pair ? '' : on}` : null, pair ? `${pair}${on}` : null].filter(Boolean).join('. ');
}

/** "18 Oct, 6:00 PM to 8:30 PM"; empty without a session of its own. */
export function sessionLine(c: Partial<Pick<Category, 'playsOn' | 'startsAt' | 'endsAt'>>): string {
  const time = c.startsAt && c.endsAt ? `${clock(c.startsAt)} to ${clock(c.endsAt)}` : c.startsAt ? `from ${clock(c.startsAt)}` : c.endsAt ? `until ${clock(c.endsAt)}` : '';
  return [c.playsOn ? formatDate(c.playsOn) : '', time].filter(Boolean).join(', ');
}

/** "4 groups, top 2 and the 2 best third places go through". */
export function groupsLine(groups: number, through: number, wildcards = 0): string {
  const nth = ['', 'first', 'second', 'third', 'fourth', 'fifth'][through + 1] ?? `place ${through + 1}`;
  const extra = wildcards > 0 ? ` and the ${wildcards === 1 ? `best ${nth} place` : `${wildcards} best ${nth} places`}` : '';
  return `${plural(groups, 'group', 'groups')}, top ${through}${extra} go through`;
}

export const prizeText = (p: { amountPaise: number | null; note?: string | undefined }) => [p.amountPaise === null ? null : formatInr(p.amountPaise), p.note?.trim() || null].filter(Boolean).join(' · ');

export const categoryCopy = {
  prizes: 'Prizes',
  session: 'Plays',
  needs: (n: number, unit: string) => `Needs at least ${n} ${unit}`,
  early: (until: string, later: number) => `Early fee until ${formatDate(until)}, then ${formatInr(later)}`,
  duprNote: 'DUPR ratings are checked by the organiser from the DUPR ID on the entry form.',
  rounds: 'Scoring by round',
};
