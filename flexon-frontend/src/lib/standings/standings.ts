import type { Pair, Side, StandingRow, StandingsMatch, StandingsOptions } from '@/contract/rules';

import { buildTable } from './table';

const otherSide = (side: Side): Side => (side === 0 ? 1 : 0);

export const sumGames = (games: readonly Pair[]): Pair =>
  games.reduce<Pair>((sum, g) => [sum[0] + g[0], sum[1] + g[1]], [0, 0]);

/**
 * The table of a group (or of a round robin) from its finished matches, in
 * the official order of 15.B.4 (D-21). A walkover or forfeit counts like any
 * other result: a win and the straight games at nil it was recorded with
 * (C-27, 22.K). A side that withdrew (23.B) and the entries in
 * `options.removed` leave the table (15.B.4.a). Entries that have not played
 * are listed with zeros, so an unfinished round robin still has a table.
 */
export function standings(
  entryIds: readonly string[],
  matches: readonly StandingsMatch[],
  options: StandingsOptions = {},
): StandingRow[] {
  const contests = matches.map((m) => ({
    sides: m.sides,
    winner: m.result.winner,
    matches: [0, 0] as Pair,
    games: m.result.gamesWon,
    points: sumGames(m.result.games),
    withdrew: m.result.outcome === 'withdrawn' ? otherSide(m.result.winner) : null,
  }));
  return buildTable(entryIds, contests, options).map((row) => ({
    id: row.id,
    rank: row.rank,
    played: row.played,
    won: row.won,
    lost: row.lost,
    gamesFor: row.gamesFor,
    gamesAgainst: row.gamesAgainst,
    gameDiff: row.gameDiff,
    pointsFor: row.pointsFor,
    pointsAgainst: row.pointsAgainst,
    pointDiff: row.pointDiff,
    tablePoints: row.tablePoints,
    qualifies: row.qualifies,
    decidedBy: row.decidedBy,
    removed: row.removed,
  }));
}
