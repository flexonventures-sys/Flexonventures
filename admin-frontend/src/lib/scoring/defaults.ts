import type { MatchFormat, ScoringRules } from '@/contract/rules';

/**
 * The starting rules of a category (L-10, C-18), editable per category.
 * Doubles and league tie matches: best of 3 to 11, side-out scoring.
 * Singles: one game to 15, rally scoring. Every game is won by 2.
 */
export function defaultRules(format: MatchFormat): ScoringRules {
  const shared = { winBy: 2, timeoutsPerGame: 2, timeoutSeconds: 60 };
  return format === 'doubles'
    ? { scoring: 'sideout', target: 11, bestOf: 3, format, ...shared }
    : { scoring: 'rally', target: 15, bestOf: 1, format, ...shared };
}
