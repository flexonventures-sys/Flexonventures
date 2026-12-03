import type { LeagueTie, MatchResult } from '@/contract/rules';

import { leagueStandings, tieResult } from './index';

type Games = [number, number][];

function result(games: Games): MatchResult {
  const wonA = games.filter((g) => g[0] > g[1]).length;
  const wonB = games.length - wonA;
  return { winner: wonA > wonB ? 0 : 1, games, gamesWon: [wonA, wonB], walkover: false };
}

const tie = (id: string, a: string, b: string, matches: Games[]): LeagueTie => ({
  id,
  sides: [a, b],
  matches: matches.map(result),
});

const W: Games = [[11, 5], [11, 5]];
const L: Games = [[5, 11], [5, 11]];

describe('tieResult', () => {
  it('gives the tie to the team that wins more matches', () => {
    // Men's doubles to A, women's doubles to B, mixed doubles to A in three games.
    const played = tie('t1', 'S', 'H', [
      [[11, 5], [11, 8]],
      [[5, 11], [9, 11]],
      [[11, 9], [8, 11], [11, 7]],
    ]);
    expect(tieResult(played.matches)).toEqual({
      matchesWon: [2, 1],
      gamesWon: [4, 3],
      points: [66, 62],
      winner: 0,
    });
  });

  it('gives it to side B when side B wins more matches', () => {
    expect(tieResult([result(L), result(L), result(W)]).winner).toBe(1);
  });

  it('level on matches: the team with more games wins', () => {
    const r = tieResult([result(W), result([[5, 11], [11, 5], [5, 11]])]);
    expect(r.matchesWon).toEqual([1, 1]);
    expect(r.gamesWon).toEqual([3, 2]);
    expect(r.winner).toBe(0);
  });

  it('level on matches and games: the team with more points wins', () => {
    const r = tieResult([result(W), result([[9, 11], [9, 11]])]);
    expect(r.gamesWon).toEqual([2, 2]);
    expect(r.points).toEqual([40, 32]);
    expect(r.winner).toBe(0);
    expect(tieResult([result([[11, 9], [11, 9]]), result(L)]).winner).toBe(1);
  });

  it('level on everything: a draw', () => {
    expect(tieResult([result(W), result(L)]).winner).toBeNull();
  });

  it('has no winner before any match is played', () => {
    expect(tieResult([])).toEqual({ matchesWon: [0, 0], gamesWon: [0, 0], points: [0, 0], winner: null });
  });
});

describe('leagueStandings', () => {
  it('builds a row from ties: 2 points a tie win, matches, games and points inside ties', () => {
    const rows = leagueStandings(
      ['S', 'H'],
      [
        tie('t1', 'S', 'H', [
          [[11, 5], [11, 8]],
          [[5, 11], [9, 11]],
          [[11, 9], [8, 11], [11, 7]],
        ]),
      ],
    );
    expect(rows[0]).toEqual({
      id: 'S', rank: 1, played: 1, won: 1, lost: 0, drawn: 0,
      matchesFor: 2, matchesAgainst: 1, matchDiff: 1,
      gamesFor: 4, gamesAgainst: 3, gameDiff: 1,
      pointsFor: 66, pointsAgainst: 62, pointDiff: 4,
      tablePoints: 2, qualifies: true, decidedBy: null, removed: false,
    });
    expect(rows[1]).toMatchObject({ id: 'H', played: 1, won: 0, lost: 1, matchDiff: -1, tablePoints: 0 });
  });

  it('reproduces a five-team table from tie results (C-30)', () => {
    const rows = leagueStandings(
      ['Smashers', 'Blasters', 'Dinks', 'Heat', 'Picklers'],
      [
        tie('t1', 'Smashers', 'Heat', [W, L, W]),
        tie('t2', 'Smashers', 'Blasters', [W, W, L]),
        tie('t3', 'Blasters', 'Heat', [W, W, W]),
        tie('t4', 'Dinks', 'Picklers', [W, L, W]),
      ],
    );
    expect(rows.map((r) => [r.id, r.played, r.won, r.lost, r.tablePoints])).toEqual([
      ['Smashers', 2, 2, 0, 4],
      ['Blasters', 2, 1, 1, 2],
      ['Dinks', 1, 1, 0, 2],
      // Level on 0 and not met yet: Picklers (points −12) sit above Heat (points −48).
      ['Picklers', 1, 0, 1, 0],
      ['Heat', 2, 0, 2, 0],
    ]);
  });

  it('splits level teams by head to head among all of them, then point difference (15.B.4, D-21)', () => {
    // A, B and C each win one tie: a cycle, so head to head breaks nothing.
    const rows = leagueStandings(
      ['A', 'B', 'C'],
      [tie('t1', 'A', 'B', [W, L, W]), tie('t2', 'B', 'C', [W, W, W]), tie('t3', 'C', 'A', [W, W, W])],
    );
    expect(rows.map((r) => r.tablePoints)).toEqual([2, 2, 2]);
    // Point difference over every game: B +24, C 0, A −24.
    expect(rows.map((r) => r.id)).toEqual(['B', 'C', 'A']);
    expect(rows.map((r) => r.decidedBy)).toEqual([null, 'point_difference', 'point_difference']);

    const two = leagueStandings(
      ['A', 'B', 'C'],
      [tie('t1', 'A', 'B', [W, L, W]), tie('t2', 'B', 'C', [W, W, W])],
    );
    expect(two.map((r) => r.id)).toEqual(['A', 'B', 'C']);
    expect(two[1]?.decidedBy).toBe('head_to_head');
  });

  it('no longer uses match or game difference: point difference decides (D-21)', () => {
    // A beat X 2–1 dropping a game; B beat Y 2–1 in straight games.
    const rows = leagueStandings(
      ['A', 'B', 'X', 'Y'],
      [
        tie('t1', 'A', 'X', [[[11, 5], [5, 11], [11, 5]], L, W]),
        tie('t2', 'B', 'Y', [W, L, W]),
      ],
    );
    expect(rows.slice(0, 2).map((r) => [r.id, r.matchDiff, r.gameDiff, r.pointDiff])).toEqual([
      ['B', 1, 2, 12],
      ['A', 1, 1, 6],
    ]);
    expect(rows[1]?.decidedBy).toBe('point_difference');
  });

  it('gives each team 1 point for a drawn tie, or what the league sets', () => {
    const drawn = [tie('t1', 'A', 'B', [W, L])];
    expect(leagueStandings(['A', 'B'], drawn).map((r) => [r.drawn, r.tablePoints])).toEqual([
      [1, 1],
      [1, 1],
    ]);
    expect(leagueStandings(['A', 'B'], drawn, { pointsPerDraw: 0 })[0]?.tablePoints).toBe(0);
  });

  it('sends the top 4 to the playoffs when the league says so (C-19)', () => {
    const rows = leagueStandings(['A', 'B', 'C', 'D', 'E'], [], { qualifiers: 4 });
    expect(rows.map((r) => r.qualifies)).toEqual([true, true, true, true, false]);
  });
});
