import type { MatchResult, StandingsMatch } from '@/contract/rules';

import { shuffle } from '../random';
import { walkoverResult } from '../scoring';

import { standings } from './index';

/** A finished match from its game scores; the winner is the side with more games. */
function match(id: string, a: string, b: string, games: [number, number][]): StandingsMatch {
  const wonA = games.filter((g) => g[0] > g[1]).length;
  const wonB = games.length - wonA;
  const result: MatchResult = {
    winner: wonA > wonB ? 0 : 1,
    games,
    gamesWon: [wonA, wonB],
    walkover: false,
  };
  return { id, sides: [a, b], result };
}

const WIN20: [number, number][] = [[11, 5], [11, 5]];
const WIN21: [number, number][] = [[11, 5], [5, 11], [11, 5]];
const LOSE02: [number, number][] = [[5, 11], [5, 11]];

const order = (rows: { id: string }[]) => rows.map((r) => r.id);

describe('standings: one row per entry', () => {
  it('counts played, won, lost, games, points and table points from results', () => {
    const rows = standings(['A', 'B'], [match('m1', 'A', 'B', [[11, 5], [11, 8]])]);
    expect(rows).toEqual([
      {
        id: 'A', rank: 1, played: 1, won: 1, lost: 0,
        gamesFor: 2, gamesAgainst: 0, gameDiff: 2,
        pointsFor: 22, pointsAgainst: 13, pointDiff: 9,
        tablePoints: 2, qualifies: true, decidedBy: null, removed: false,
      },
      {
        id: 'B', rank: 2, played: 1, won: 0, lost: 1,
        gamesFor: 0, gamesAgainst: 2, gameDiff: -2,
        pointsFor: 13, pointsAgainst: 22, pointDiff: -9,
        tablePoints: 0, qualifies: true, decidedBy: null, removed: false,
      },
    ]);
  });

  it('credits side B when side B won', () => {
    const rows = standings(['A', 'B'], [match('m1', 'A', 'B', LOSE02)]);
    expect(order(rows)).toEqual(['B', 'A']);
    expect(rows[0]).toMatchObject({ won: 1, gamesFor: 2, pointsFor: 22, tablePoints: 2 });
  });

  it('gives 2 table points a win by default and takes another value', () => {
    const played = [match('m1', 'A', 'B', WIN20), match('m2', 'A', 'C', WIN20)];
    expect(standings(['A', 'B', 'C'], played)[0]?.tablePoints).toBe(4);
    expect(standings(['A', 'B', 'C'], played, { pointsPerWin: 3 })[0]?.tablePoints).toBe(6);
  });

  it('lists an entry that has not played yet with zeros', () => {
    const rows = standings(['A', 'B', 'C'], [match('m1', 'A', 'B', WIN20)]);
    expect(rows.find((r) => r.id === 'C')).toMatchObject({
      played: 0, won: 0, lost: 0, gameDiff: 0, pointDiff: 0, tablePoints: 0,
    });
    // C has lost nothing, so it sits above B on point difference (15.B.4.c).
    expect(order(rows)).toEqual(['A', 'C', 'B']);
  });

  it('is empty for no entries', () => {
    expect(standings([], [])).toEqual([]);
  });

  it('leaves out matches against an entry that is not in this table', () => {
    const rows = standings(['A', 'B'], [match('m1', 'A', 'Z', WIN20), match('m2', 'Z', 'B', WIN20)]);
    expect(rows.map((r) => r.played)).toEqual([0, 0]);
  });

  it('counts a walkover as a played match with straight games at nil (C-27)', () => {
    const rows = standings(
      ['A', 'B'],
      [{ id: 'm1', sides: ['A', 'B'], result: walkoverResult(1, { target: 11, bestOf: 3 }) }],
    );
    expect(rows[0]).toMatchObject({
      id: 'B', played: 1, won: 1, gamesFor: 2, gamesAgainst: 0, pointsFor: 22, pointsAgainst: 0, tablePoints: 2,
    });
    expect(rows[1]).toMatchObject({ id: 'A', played: 1, lost: 1, gameDiff: -2, pointDiff: -22 });
  });
});

describe('standings: who goes through', () => {
  const played = [
    match('m1', 'A', 'B', WIN20),
    match('m2', 'A', 'C', WIN20),
    match('m3', 'B', 'C', WIN20),
  ];

  it('flags the top 2 by default', () => {
    expect(standings(['A', 'B', 'C'], played).map((r) => r.qualifies)).toEqual([true, true, false]);
  });

  it('flags the top N asked for', () => {
    const rows = standings(['A', 'B', 'C'], played, { qualifiers: 1 });
    expect(rows.map((r) => r.qualifies)).toEqual([true, false, false]);
  });
});

describe('standings: two entries level on table points', () => {
  // A and B both win 2. B has the better game difference, but A beat B.
  const played = [
    match('m1', 'A', 'B', WIN21),
    match('m2', 'A', 'D', WIN21),
    match('m3', 'C', 'A', WIN20),
    match('m4', 'B', 'C', WIN20),
    match('m5', 'B', 'D', WIN20),
    match('m6', 'D', 'C', WIN20),
  ];

  it('are split by head to head before point difference (15.B.4.b)', () => {
    const rows = standings(['A', 'B', 'C', 'D'], played);
    expect(order(rows)).toEqual(['A', 'B', 'D', 'C']);
    expect(rows.map((r) => r.gameDiff)).toEqual([0, 3, -1, -2]);
    expect(rows.map((r) => r.decidedBy)).toEqual([null, 'head_to_head', null, 'head_to_head']);
  });

  it('fall to point difference when they have not met yet (C-15, 15.B.4.c)', () => {
    const rows = standings(
      ['J', 'Q', 'X', 'Y'],
      [match('m1', 'J', 'X', WIN21), match('m2', 'Q', 'Y', WIN20)],
    );
    expect(order(rows).slice(0, 2)).toEqual(['Q', 'J']);
    expect(rows[1]?.decidedBy).toBe('point_difference');
  });

  it('fall to point difference when they met twice and won one each', () => {
    const rows = standings(
      ['A', 'B'],
      [match('m1', 'A', 'B', WIN21), match('m2', 'B', 'A', WIN20)],
    );
    expect(order(rows)).toEqual(['B', 'A']);
    expect(rows[1]?.decidedBy).toBe('point_difference');
  });
});

describe('standings: three entries level on table points (15.B.4)', () => {
  it('a cycle in head to head falls to point difference over all games', () => {
    // A beat B 2–0, B beat C 2–1, C beat A 2–1: point differences A +6, C 0, B −6.
    const rows = standings(
      ['A', 'B', 'C'],
      [match('m1', 'A', 'B', WIN20), match('m2', 'B', 'C', WIN21), match('m3', 'C', 'A', WIN21)],
    );
    // Each won one of the three meetings, so head to head breaks nothing.
    expect(order(rows)).toEqual(['A', 'C', 'B']);
    expect(rows.map((r) => r.decidedBy)).toEqual([null, 'point_difference', 'point_difference']);
  });

  it('then uses point difference', () => {
    const rows = standings(
      ['A', 'B', 'C'],
      [
        match('m1', 'A', 'B', [[11, 5]]),
        match('m2', 'B', 'C', [[11, 9]]),
        match('m3', 'C', 'A', [[11, 8]]),
      ],
    );
    expect(rows.map((r) => [r.id, r.pointDiff])).toEqual([['A', 3], ['C', 1], ['B', -4]]);
    expect(rows[2]?.decidedBy).toBe('point_difference');
  });

  it('then uses points scored', () => {
    const rows = standings(
      ['A', 'B', 'C'],
      [
        match('m1', 'A', 'B', [[15, 13]]),
        match('m2', 'B', 'C', [[11, 9]]),
        match('m3', 'C', 'A', [[12, 10]]),
      ],
    );
    expect(rows.map((r) => [r.id, r.pointDiff, r.pointsFor])).toEqual([
      ['A', 0, 25],
      ['B', 0, 24],
      ['C', 0, 21],
    ]);
    expect(rows[1]?.decidedBy).toBe('points_scored');
  });

  const cycle = [
    match('m1', 'A', 'B', [[11, 5]]),
    match('m2', 'B', 'C', [[11, 5]]),
    match('m3', 'C', 'A', [[11, 5]]),
  ];

  it('then uses the organiser order when one is given', () => {
    const rows = standings(['A', 'B', 'C'], cycle, { manualOrder: ['C', 'A', 'B'] });
    expect(order(rows)).toEqual(['C', 'A', 'B']);
    expect(rows.map((r) => r.decidedBy)).toEqual([null, 'manual', 'manual']);
  });

  it('otherwise marks the rows unresolved and lists them by id', () => {
    const rows = standings(['C', 'B', 'A'], cycle);
    expect(order(rows)).toEqual(['A', 'B', 'C']);
    expect(rows.map((r) => r.decidedBy)).toEqual([null, 'unresolved', 'unresolved']);
  });

  it('stays unresolved for entries the organiser order does not name', () => {
    const rows = standings(['A', 'B', 'C'], cycle, { manualOrder: ['C'] });
    expect(rows.map((r) => r.decidedBy)).toEqual([null, 'unresolved', 'unresolved']);
  });

  it('lists an entry the organiser placed above those not placed yet, whatever the input order', () => {
    for (const ids of [['A', 'B', 'C'], ['C', 'B', 'A'], ['B', 'C', 'A']]) {
      expect(order(standings(ids, cycle, { manualOrder: ['C'] }))).toEqual(['C', 'A', 'B']);
      expect(order(standings(ids, cycle))).toEqual(['A', 'B', 'C']);
    }
  });
});

describe('standings: order of the input does not matter', () => {
  it('gives the same table for any order of entries, matches and sides', () => {
    const ids = ['A', 'B', 'C', 'D', 'E'];
    const scores: [number, number][][] = [WIN20, WIN21, LOSE02, [[11, 9], [9, 11], [9, 11]]];
    const played: StandingsMatch[] = [];
    ids.forEach((a, i) =>
      ids.slice(i + 1).forEach((b, j) => {
        played.push(match(`m${i}${j}`, a, b, scores[(i * 3 + j) % scores.length] as [number, number][]));
      }),
    );
    const flip = (m: StandingsMatch): StandingsMatch => ({
      id: m.id,
      sides: [m.sides[1], m.sides[0]],
      result: {
        winner: m.result.winner === 0 ? 1 : 0,
        games: m.result.games.map((g): [number, number] => [g[1], g[0]]),
        gamesWon: [m.result.gamesWon[1], m.result.gamesWon[0]],
        walkover: m.result.walkover,
      },
    });
    const expected = standings(ids, played);

    for (let seed = 1; seed <= 40; seed++) {
      const mixed = shuffle(played, seed).map((m, i) => ((i + seed) % 2 ? flip(m) : m));
      // A round robin left unfinished must be order-independent too.
      const cut = seed % 4;
      const some = (list: StandingsMatch[]) => list.filter((m) => !m.id.endsWith(String(cut)));
      expect(standings(shuffle(ids, seed), mixed)).toEqual(expected);
      expect(standings(shuffle(ids, seed), some(mixed))).toEqual(standings(ids, some(played)));
    }
  });
});
