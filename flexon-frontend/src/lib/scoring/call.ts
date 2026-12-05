import type { MatchState, ScoringRules } from '@/contract/rules';

/** The prototype joins scores with an en dash: "6–6–2". */
export const SCORE_DASH = '–';

type Callable = Pick<MatchState, 'points' | 'server' | 'serverNumber' | 'matchOver'>;

/** True when the call has a third part: side-out scoring in doubles. */
export function usesServerNumber(rules: Pick<ScoringRules, 'scoring' | 'format'>): boolean {
  return rules.scoring === 'sideout' && rules.format === 'doubles';
}

/**
 * The score call: server's points, receiver's points and, under side-out
 * scoring in doubles, the server number ("6–6–2"). Everything else is two
 * parts ("7–4"). A finished match calls "Final".
 */
export function scoreCall(state: Callable, rules: Pick<ScoringRules, 'scoring' | 'format'>): string {
  if (state.matchOver) return 'Final';
  const serving = state.points[state.server];
  const receiving = state.points[state.server === 0 ? 1 : 0];
  const parts = usesServerNumber(rules)
    ? [serving, receiving, state.serverNumber]
    : [serving, receiving];
  return parts.join(SCORE_DASH);
}
