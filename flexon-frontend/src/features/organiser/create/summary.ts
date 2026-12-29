/** The set-up in words, shared by the wizard's Review, its live preview and the tournament Overview. */
import type { Format, ScoringRules, SportKey, TournamentType } from '@/contract';
import { oc } from '@/copy/organiser-create';
import { sportScoringLine } from '@/copy/sports';
import { formatInr } from '@/lib/money';

export const rupees = (paise: number) => formatInr(paise, { wholeRupees: true });
export const feeText = (paise: number, unit: 'player' | 'pair' | 'team') =>
  `${rupees(paise)} per ${unit}`;

export function stageText(
  format: Pick<Format, 'stage' | 'groupCount' | 'qualifiersPerGroup' | 'wildcards'>,
  type: TournamentType,
): string {
  const name = oc.format.stages[format.stage];
  return oc.summary.stage(
    name,
    format.groupCount,
    format.qualifiersPerGroup,
    format.stage === 'groups' && type !== 'league',
    format.wildcards ?? 0,
  );
}

/** "Best of 3 to 11, side-out scoring. Golden point at 10–10". */
export function rulesText(
  rules: Pick<ScoringRules, 'bestOf' | 'target' | 'scoring' | 'goldenPointAt' | 'winBy'> & Partial<Pick<ScoringRules, 'decidingTarget'>>,
  sport: SportKey = 'pickleball',
): string {
  if (sport !== 'pickleball') return sportScoringLine(sport, rules);
  const base = oc.summary.rules(rules.bestOf, rules.target, oc.format.scoringNames[rules.scoring]);
  return rules.goldenPointAt !== undefined
    ? `${base}. ${oc.summary.golden(rules.goldenPointAt)}`
    : base;
}

/**
 * The tournament's scoring (`base`; absent: the first category's), then one line for each category that plays
 * its own (C-17), named.
 */
export function scoringLines(
  categories: readonly { name: string; rules: ScoringRules }[],
  sport: SportKey = 'pickleball',
  base?: ScoringRules,
): string[] {
  const first = base ?? categories[0]?.rules;
  if (!first) return [];
  const same = (r: ScoringRules) => rulesText(r, sport) === rulesText(first, sport);
  return [
    rulesText(first, sport),
    ...categories
      .filter((c) => !same(c.rules))
      .map((c) => oc.summary.categoryRules(c.name, rulesText(c.rules, sport))),
  ];
}
