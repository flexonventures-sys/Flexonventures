/** The set-up in words, shared by the wizard's Review, its live preview and the tournament Overview. */
import type { Format, ScoringRules, TournamentType } from '@/contract';
import { oc } from '@/copy/organiser-create';
import { formatInr } from '@/lib/money';

export const rupees = (paise: number) => formatInr(paise, { wholeRupees: true });
export const feeText = (paise: number, unit: 'player' | 'pair' | 'team') =>
  `${rupees(paise)} per ${unit}`;

export function stageText(
  format: Pick<Format, 'stage' | 'groupCount' | 'qualifiersPerGroup'>,
  type: TournamentType,
): string {
  const name = oc.format.stages[format.stage];
  return oc.summary.stage(
    name,
    format.groupCount,
    format.qualifiersPerGroup,
    format.stage === 'groups' && type !== 'league',
  );
}

/** "Best of 3 to 11, side-out scoring. Golden point at 10–10". */
export function rulesText(
  rules: Pick<ScoringRules, 'bestOf' | 'target' | 'scoring' | 'goldenPointAt'>,
): string {
  const base = oc.summary.rules(rules.bestOf, rules.target, oc.format.scoringNames[rules.scoring]);
  return rules.goldenPointAt !== undefined
    ? `${base}. ${oc.summary.golden(rules.goldenPointAt)}`
    : base;
}

/** The scoring of the first category, then one line for each category that plays its own (C-17). */
export function scoringLines(
  categories: readonly { name: string; rules: ScoringRules }[],
): string[] {
  const first = categories[0];
  if (!first) return [];
  const same = (r: ScoringRules) => rulesText(r) === rulesText(first.rules);
  return [
    rulesText(first.rules),
    ...categories
      .filter((c) => !same(c.rules))
      .map((c) => oc.summary.categoryRules(c.name, rulesText(c.rules))),
  ];
}
