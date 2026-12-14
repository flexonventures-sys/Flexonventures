import type { MatchState, Pair, ScoringRules, Side, TimeoutKind } from '@/contract/rules';

type GameRules = Pick<ScoringRules, 'target' | 'winBy' | 'goldenPointAt'>;

type DecidingRules = GameRules & { bestOf?: number; decidingTarget?: number | undefined };

/**
 * The rules of the game about to be played or being played, from the games each side has won: the deciding game
 * of a best-of match is played to `decidingTarget` (win by 2, no golden point) when the rules set one.
 */
export function rulesForGame<R extends DecidingRules>(rules: R, gamesWon: Pair): R {
  if (rules.decidingTarget === undefined || rules.bestOf === undefined || rules.bestOf === 1) return rules;
  const last = Math.ceil(rules.bestOf / 2) - 1;
  if (gamesWon[0] !== last || gamesWon[1] !== last) return rules;
  const { goldenPointAt: _golden, ...rest } = rules;
  return { ...rest, target: rules.decidingTarget, winBy: 2 } as R;
}

/** Games a side needs to win the match: 1 for one game, 2 for best of 3, 3 for best of 5. */
export function gamesNeeded(rules: Pick<ScoringRules, 'bestOf'>): number {
  return Math.ceil(rules.bestOf / 2);
}

/**
 * The score at which the ends change in a one-game match or deciding game
 * (21.B.1 to 21.B.3, 15.C.2.d): 4 for 7, 6 for 11, 8 for 15, 11 for 21, the
 * first score past half the target.
 */
export function endChangeAtFor(target: number): number {
  return Math.ceil(target / 2);
}

/** Standard time-outs a side has in each game (21.A): 2 for games to 11 and 15, 3 for games to 21. */
export function timeoutsForTarget(target: number): number {
  return target >= 21 ? 3 : 2;
}

const SECONDS: Record<Exclude<TimeoutKind, 'standard'>, number | null> = {
  medical: 15 * 60, // 21.C.6
  referee: null, // 21.D: as long as the circumstances need
  equipment: null, // 21.E.1: a reasonable time
  end_change: 60, // 21.B.5
  between_games: 2 * 60, // 21.F.1
};

/** The longest a time-out of a kind may last, in seconds; null when the referee decides. */
export function timeoutSecondsFor(kind: TimeoutKind, rules: Pick<ScoringRules, 'timeoutSeconds'>): number | null {
  return kind === 'standard' ? rules.timeoutSeconds : SECONDS[kind];
}

/**
 * True when a game ends on this score: the target with the winning lead, or a
 * point won from the golden-point score (IPA FAQ Q16).
 */
export function isGameWon(points: Pair, rules: GameRules): boolean {
  const high = Math.max(points[0], points[1]);
  const low = Math.min(points[0], points[1]);
  if (rules.goldenPointAt !== undefined && low >= rules.goldenPointAt && high > low) return true;
  return high >= rules.target && high - low >= rules.winBy;
}

/**
 * The fewest points that win a game against `loser` points (23.A.4: the
 * opponent of a retiring side "is awarded the required number of points").
 */
export function winningScore(loser: number, rules: GameRules): number {
  const golden = rules.goldenPointAt !== undefined && loser >= rules.goldenPointAt;
  return Math.max(rules.target, loser + (golden ? 1 : rules.winBy));
}

type PointState = Pick<MatchState, 'points' | 'server' | 'gamesWon' | 'matchOver'>;

/**
 * The sides on game point: the next rally they win ends the game. Under
 * side-out scoring only the serving side scores (4.A), so only it can be on
 * game point; under rally scoring either side can (14.A), and at a golden
 * point or with win by 1 both are. Empty once the match is over.
 */
export function gamePoint(state: PointState, all: GameRules & Pick<ScoringRules, 'scoring'> & Partial<Pick<ScoringRules, 'bestOf' | 'decidingTarget'>>): Side[] {
  if (state.matchOver) return [];
  const rules = rulesForGame(all, state.gamesWon);
  const sides: Side[] = rules.scoring === 'sideout' ? [state.server] : [0, 1];
  return sides.filter((side) => {
    const points: Pair = side === 0 ? [state.points[0] + 1, state.points[1]] : [state.points[0], state.points[1] + 1];
    return points[side] > points[side === 0 ? 1 : 0] && isGameWon(points, rules);
  });
}

/** The sides on match point: game point in a game that, won, wins them the match. */
export function matchPoint(state: PointState, rules: GameRules & Pick<ScoringRules, 'scoring' | 'bestOf'>): Side[] {
  return gamePoint(state, rules).filter((side) => state.gamesWon[side] + 1 >= gamesNeeded(rules));
}
