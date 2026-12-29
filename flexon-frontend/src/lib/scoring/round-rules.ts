import type { RoundKey, RoundRules, ScoringRules, StageRules } from '@/contract/rules';

/**
 * Production: a round's own scoring on top of its category's. A golden point (cap, tie-break) that the round does
 * not set moves with the target: 14 in a game to 15 is 10 in a game to 11; null takes it away.
 */
export function withRoundRules(rules: ScoringRules, own: RoundRules | undefined): ScoringRules {
  if (!own) return rules;
  const { goldenPointAt, decidingTarget, ...base } = rules;
  const target = own.target ?? rules.target;
  const golden = own.goldenPointAt === undefined ? (goldenPointAt === undefined ? undefined : Math.max(1, goldenPointAt + target - rules.target)) : (own.goldenPointAt ?? undefined);
  const deciding = own.decidingTarget === undefined ? decidingTarget : (own.decidingTarget ?? undefined);
  return {
    ...base,
    target,
    scoring: own.scoring ?? rules.scoring,
    bestOf: own.bestOf ?? rules.bestOf,
    winBy: own.winBy ?? rules.winBy,
    timeoutsPerGame: own.timeoutsPerGame ?? rules.timeoutsPerGame,
    ...(golden === undefined ? {} : { goldenPointAt: golden }),
    ...(deciding === undefined ? {} : { decidingTarget: deciding }),
  };
}

/** The round a knockout match belongs to for its scoring, counted back from the final (0). */
export function knockoutRoundKey(fromFinal: number): RoundKey {
  return fromFinal <= 0 ? 'final' : fromFinal === 1 ? 'semi_final' : fromFinal === 2 ? 'quarter_final' : fromFinal === 3 ? 'round_of_16' : 'round_of_32';
}

/** The scoring of a round: the category's, with the round's own changes. */
export const rulesForRound = (rules: ScoringRules, stages: StageRules | null | undefined, key: RoundKey | null): ScoringRules =>
  key === null ? rules : withRoundRules(rules, stages?.[key]);
