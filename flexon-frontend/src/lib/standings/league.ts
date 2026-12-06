import type {
  LeaguePointsInput,
  LeagueRow,
  LeagueTie,
  MatchResult,
  Pair,
  Side,
  StandingsOptions,
  TieResult,
} from '@/contract/rules';

import { sumGames } from './standings';
import { buildTable } from './table';

const leader = (pair: Pair): Side | null => (pair[0] === pair[1] ? null : pair[0] > pair[1] ? 0 : 1);

/**
 * The result of a league tie from its matches. The winner is the team with
 * more matches; if they are level (only possible with an even number of
 * matches) more games, then more points; level on all three is a draw.
 */
export function tieResult(matches: readonly MatchResult[]): TieResult {
  const matchesWon: Pair = [0, 0];
  const gamesWon: Pair = [0, 0];
  let points: Pair = [0, 0];
  for (const match of matches) {
    matchesWon[match.winner] += 1;
    gamesWon[0] += match.gamesWon[0];
    gamesWon[1] += match.gamesWon[1];
    const scored = sumGames(match.games);
    points = [points[0] + scored[0], points[1] + scored[1]];
  }
  const winner = leader(matchesWon) ?? leader(gamesWon) ?? leader(points);
  return { matchesWon, gamesWon, points, winner };
}

/**
 * Production: the table points each team earns from a tie, by the league's
 * points system. `tie` basis: a win, a draw, nothing for a loss. `match`
 * basis: for each match, a win, a loss by `closeMargin` points or fewer
 * (over all its games), or nothing. Then, either way: winning every match
 * adds `sweepBonus`; a trump match won adds `trump`, lost takes it away
 * (when both teams trumped the same match the winner gains and the loser
 * loses, as two separate trumps).
 */
export function tiePoints(tie: Pick<LeagueTie, 'matches' | 'specIds' | 'trumps'>, points: LeaguePointsInput): Pair {
  const p = {
    basis: points.basis,
    tieWin: points.tieWin ?? 2,
    tieDraw: points.tieDraw ?? 1,
    matchWin: points.matchWin ?? 3,
    closeLoss: points.closeLoss ?? 0,
    closeMargin: points.closeMargin ?? 2,
    sweepBonus: points.sweepBonus ?? 0,
    trump: points.trump ?? 0,
  };
  const result = tieResult(tie.matches);
  const earned: Pair = [0, 0];
  if (p.basis === 'tie') {
    ([0, 1] as const).forEach((side) => {
      earned[side] = result.winner === null ? p.tieDraw : result.winner === side ? p.tieWin : 0;
    });
  } else {
    for (const match of tie.matches) {
      const scored = sumGames(match.games);
      const loser: Side = match.winner === 0 ? 1 : 0;
      earned[match.winner] += p.matchWin;
      if (!match.walkover && scored[match.winner] - scored[loser] <= p.closeMargin) earned[loser] += p.closeLoss;
    }
  }
  const total = tie.matches.length;
  ([0, 1] as const).forEach((side) => {
    if (total > 0 && p.sweepBonus > 0 && result.matchesWon[side] === total) earned[side] += p.sweepBonus;
    const trump = tie.trumps?.[side] ?? null;
    const at = trump === null ? -1 : (tie.specIds ?? []).indexOf(trump);
    const match = at === -1 ? undefined : tie.matches[at];
    if (match && p.trump > 0) earned[side] += match.winner === side ? p.trump : -p.trump;
  });
  return earned;
}

/**
 * The league table from finished ties (C-30). Two points a tie win by default.
 * Level teams follow the same official order as a group (15.B.4, D-21): head
 * to head in ties among all the level teams, then rally points over every
 * game of every tie; match and game difference are shown but not used.
 */
export function leagueStandings(
  teamIds: readonly string[],
  ties: readonly LeagueTie[],
  options: StandingsOptions & { points?: LeaguePointsInput } = {},
): LeagueRow[] {
  const { points, ...rest } = options;
  const contests = ties.map((tie) => {
    const result = tieResult(tie.matches);
    return {
      sides: tie.sides,
      winner: result.winner,
      matches: result.matchesWon,
      games: result.gamesWon,
      points: result.points,
      ...(points ? { tablePoints: tiePoints(tie, points) } : {}),
    };
  });
  return buildTable(teamIds, contests, rest);
}
