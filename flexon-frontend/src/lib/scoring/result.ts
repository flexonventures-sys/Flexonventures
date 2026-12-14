import type { GamesCheck, MatchResult, MatchState, Pair, ScoringRules, Side } from '@/contract/rules';

import { SCORE_DASH } from './call';
import { gamesNeeded } from './replay';
import { rulesForGame } from './game';

/** The result of a finished match, or null while it is live. This is what "Confirm result" stores. */
export function resultOf(
  state: Pick<MatchState, 'winner' | 'games' | 'gamesWon'> & Partial<Pick<MatchState, 'outcome' | 'outcomeReason'>>,
): MatchResult | null {
  if (state.winner === null) return null;
  return {
    winner: state.winner,
    games: state.games,
    gamesWon: state.gamesWon,
    walkover: false,
    outcome: state.outcome ?? 'played',
    reason: state.outcomeReason ?? null,
  };
}

/**
 * A walkover (C-27): the winner gets straight games to the category's target
 * at nil, flagged as a walkover. Best of 3 to 11 gives 11–0, 11–0; one game to
 * 15 gives 15–0.
 */
export function walkoverResult(
  winner: Side,
  rules: Pick<ScoringRules, 'target' | 'bestOf'>,
): MatchResult {
  const needed = gamesNeeded(rules);
  const game: Pair = winner === 0 ? [rules.target, 0] : [0, rules.target];
  return {
    winner,
    games: Array.from({ length: needed }, (): Pair => [game[0], game[1]]),
    gamesWon: winner === 0 ? [needed, 0] : [0, needed],
    walkover: true,
    outcome: 'walkover',
    reason: null,
  };
}

/**
 * A withdrawal from the bracket (23.B.4): every game of a match not played is
 * written 0–0 and the opponent goes through. In a round robin the withdrawn
 * side's results leave the table (15.B.4.a, `standings`).
 */
export function withdrawalResult(
  winner: Side,
  rules: Pick<ScoringRules, 'bestOf'>,
  reason: string,
): MatchResult {
  return {
    winner,
    games: Array.from({ length: gamesNeeded(rules) }, (): Pair => [0, 0]),
    gamesWon: [0, 0],
    walkover: true,
    outcome: 'withdrawn',
    reason,
  };
}

interface Summarised {
  winner: Side | null;
  games: readonly Pair[];
  gamesWon: Pair;
  walkover?: boolean;
  outcome?: MatchResult['outcome'] | null;
}

/**
 * One line for a finished match: "Sen / Mehta won 2–0, 11–5, 11–8". Every
 * score is written from the winner's side. Null while the match is live.
 */
export function summary(result: Summarised, names: readonly [string, string]): string | null {
  const { winner } = result;
  if (winner === null) return null;
  const loser: Side = winner === 0 ? 1 : 0;
  if (result.outcome === 'withdrawn') return `${names[winner]} won, ${names[loser]} withdrew`;
  if (result.outcome === 'match_forfeit') return `${names[winner]} won by forfeit`;
  if (result.walkover) return `${names[winner]} won by walkover`;
  const scores = [result.gamesWon, ...result.games].map(
    (pair) => `${pair[winner]}${SCORE_DASH}${pair[loser]}`,
  );
  const retired = result.outcome === 'retired' ? `, ${names[loser]} retired` : '';
  return `${names[winner]} won ${scores.join(', ')}${retired}`;
}

type FinalRules = Pick<ScoringRules, 'target' | 'winBy' | 'goldenPointAt'> & Partial<Pick<ScoringRules, 'decidingTarget'>>;

/**
 * True when a game can end on this score: at the target, or exactly the
 * winning lead past it; with a golden point, one point past the golden score
 * (IPA FAQ Q16).
 */
function isFinalScore(score: Pair, rules: FinalRules): boolean {
  const [high, low] = score[0] > score[1] ? score : [score[1], score[0]];
  const lead = high - low;
  const golden = rules.goldenPointAt;
  if (golden !== undefined && low >= golden) return low === golden && high === golden + 1 && high >= rules.target;
  if (high < rules.target || lead < rules.winBy) return false;
  return high === rules.target || (lead === rules.winBy && rules.winBy > 1);
}

/**
 * The result of a match from its game scores, for a correction by the
 * organiser (audit question 5) or a result entered at the desk. Every game
 * must be a score the rules allow a game to end on, and the list must end
 * exactly when one side has won the match.
 */
export function resultFromGames(
  games: readonly Pair[],
  rules: FinalRules & Pick<ScoringRules, 'bestOf'>,
): GamesCheck {
  const needed = gamesNeeded(rules);
  const gamesWon: Pair = [0, 0];
  for (const [i, score] of games.entries()) {
    if (Math.max(gamesWon[0], gamesWon[1]) === needed) {
      return { ok: false, code: 'game_after_match_end', game: i + 1 };
    }
    if (!isFinalScore(score, rulesForGame(rules, gamesWon))) return { ok: false, code: 'not_a_final_score', game: i + 1 };
    gamesWon[score[0] > score[1] ? 0 : 1] += 1;
  }
  if (Math.max(gamesWon[0], gamesWon[1]) < needed) {
    return { ok: false, code: 'match_not_finished', game: null };
  }
  return {
    ok: true,
    result: {
      winner: gamesWon[0] > gamesWon[1] ? 0 : 1,
      games: games.map((g): Pair => [g[0], g[1]]),
      gamesWon,
      walkover: false,
      outcome: 'played',
      reason: null,
    },
  };
}
