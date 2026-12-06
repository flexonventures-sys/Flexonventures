import type { LeagueTie, MatchResult } from '@/contract/rules';

import { leagueStandings, tiePoints } from './index';

/** One game to 11 (or more), as complex team formats play each match. */
const game = (a: number, b: number): MatchResult => ({ winner: a > b ? 0 : 1, games: [[a, b]], gamesWon: a > b ? [1, 0] : [0, 1], walkover: false });
const SPECS = ['d1', 'd2', 'd3', 'd4', 's1'];
const tie = (id: string, a: string, b: string, scores: [number, number][], trumps?: [string | null, string | null]): LeagueTie => ({
  id,
  sides: [a, b],
  matches: scores.map(([x, y]) => game(x, y)),
  specIds: SPECS.slice(0, scores.length),
  ...(trumps ? { trumps } : {}),
});

describe('tiePoints: per tie (win 2, loss 0, 5-0 sweep +1)', () => {
  const points = { basis: 'tie' as const, tieWin: 2, tieDraw: 1, sweepBonus: 1 };
  it('gives 2 for a 3-2 win and nothing for the loss', () => {
    expect(tiePoints(tie('t', 'A', 'B', [[11, 5], [11, 9], [11, 3], [4, 11], [9, 11]]), points)).toEqual([2, 0]);
  });
  it('adds the bonus for a clean sweep', () => {
    expect(tiePoints(tie('t', 'A', 'B', [[5, 11], [9, 11], [3, 11], [4, 11], [9, 11]]), points)).toEqual([0, 3]);
  });
});

describe('tiePoints: per match (win 3, close loss 1, sweep +2, trump ±2)', () => {
  const points = { basis: 'match' as const, matchWin: 3, closeLoss: 1, closeMargin: 2, sweepBonus: 2, trump: 2 };
  it('gives 3 a match won and 1 for a loss by 2 points or fewer', () => {
    // A wins d1, d2 (11-9 is close for B), d3; B wins d4 by 13-11 (close for A) and s1 11-2.
    const t = tie('t', 'A', 'B', [[11, 5], [11, 9], [11, 3], [11, 13], [2, 11]]);
    expect(tiePoints(t, points)).toEqual([3 * 3 + 1, 2 * 3 + 1]);
  });
  it('adds 2 for a trump won and takes 2 for a trump lost; both trumping one match counts for each', () => {
    const scores: [number, number][] = [[11, 5], [5, 11], [11, 3], [4, 11], [11, 2]];
    expect(tiePoints(tie('t', 'A', 'B', scores, ['d1', 'd2']), points)).toEqual([9 + 2, 6 + 2]);
    expect(tiePoints(tie('t', 'A', 'B', scores, ['d2', 'd1']), points)).toEqual([9 - 2, 6 - 2]);
    expect(tiePoints(tie('t', 'A', 'B', scores, ['d1', 'd1']), points)).toEqual([9 + 2, 6 - 2]);
  });
  it('adds the sweep bonus for 5 out of 5', () => {
    expect(tiePoints(tie('t', 'A', 'B', [[11, 5], [11, 9], [11, 3], [11, 4], [11, 2]]), points)).toEqual([15 + 2, 1]);
  });
});

describe('leagueStandings with a points system and the matches-then-points tie-breaks', () => {
  it('ranks by league points, then matches won, point difference and fewer points against', () => {
    const points = { basis: 'tie' as const, tieWin: 2, sweepBonus: 1 };
    const ties = [
      tie('1', 'A', 'B', [[11, 5], [11, 9], [11, 3], [4, 11], [9, 11]]), // A 3-2
      tie('2', 'C', 'D', [[11, 5], [11, 9], [11, 3], [11, 4], [11, 9]]), // C 5-0 (+1)
      tie('3', 'B', 'C', [[11, 5], [11, 9], [11, 3], [4, 11], [9, 11]]), // B 3-2
      tie('4', 'D', 'A', [[11, 5], [11, 9], [11, 3], [4, 11], [9, 11]]), // D 3-2
    ];
    const rows = leagueStandings(['A', 'B', 'C', 'D'], ties, { points, tieBreaks: 'matches_points', qualifiers: 2 });
    expect(rows.map((r) => [r.id, r.tablePoints])).toEqual([
      ['C', 3],
      ['A', 2],
      ['B', 2],
      ['D', 2],
    ]);
    // A, B and D are level on 2: A has 5 matches won, B 5, D 3; A and B split on point difference.
    expect(rows[1]?.matchesFor).toBe(5);
    expect(rows[3]?.id).toBe('D');
    expect(rows[3]?.decidedBy).toBe('matches_won');
  });
});
