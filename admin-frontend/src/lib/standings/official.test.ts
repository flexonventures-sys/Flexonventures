import type { MatchResult, StandingsMatch } from '@/contract/rules';

import { withdrawalResult } from '../scoring';

import { rankAcrossPools, standings } from './index';

type Games = [number, number][];

function match(id: string, a: string, b: string, games: Games, over: Partial<MatchResult> = {}): StandingsMatch {
  const wonA = games.filter((g) => g[0] > g[1]).length;
  const wonB = games.length - wonA;
  return { id, sides: [a, b], result: { winner: wonA > wonB ? 0 : 1, games, gamesWon: [wonA, wonB], walkover: false, ...over } };
}
const one = (a: number, b: number): Games => [[a, b]];
const ids = (rows: { id: string }[]) => rows.map((r) => r.id);
const by = (rows: { decidedBy: string | null }[]) => rows.map((r) => r.decidedBy);

describe('15.B.4.b: head to head among all the tied teams', () => {
  // A, B and C win 2 each; among them A beat both, B beat C. E wins 3, D 1.
  const played = [
    match('ab', 'A', 'B', one(11, 9)),
    match('ac', 'A', 'C', one(11, 9)),
    match('ad', 'D', 'A', one(11, 0)),
    match('ae', 'E', 'A', one(11, 0)),
    match('bc', 'B', 'C', one(11, 0)),
    match('bd', 'B', 'D', one(11, 0)),
    match('be', 'E', 'B', one(11, 9)),
    match('cd', 'C', 'D', one(11, 0)),
    match('ce', 'C', 'E', one(11, 0)),
    match('de', 'E', 'D', one(11, 9)),
  ];

  it('ranks a three-way tie by head to head, even against a far better point difference', () => {
    const rows = standings(['A', 'B', 'C', 'D', 'E'], played);
    expect(ids(rows)).toEqual(['E', 'A', 'B', 'C', 'D']);
    expect(rows.slice(1, 4).map((r) => r.pointDiff)).toEqual([-18, 18, 9]);
    expect(by(rows)).toEqual([null, null, 'head_to_head', 'head_to_head', null]);
  });

  it('gives the same table whatever the order of the entries and matches', () => {
    expect(standings(['E', 'D', 'C', 'B', 'A'], [...played].reverse())).toEqual(standings(['A', 'B', 'C', 'D', 'E'], played));
  });
});

describe('15.B.4: "the method that succeeds in breaking the tie ranks all tied teams", again for those still tied', () => {
  // A, B, C and D win 3 each. Among them A won all three; B, C and D beat one another in a cycle.
  const played = [
    match('ab', 'A', 'B', one(11, 9)),
    match('ac', 'A', 'C', one(11, 9)),
    match('ad', 'A', 'D', one(11, 9)),
    match('bc', 'B', 'C', one(11, 9)),
    match('cd', 'C', 'D', one(11, 9)),
    match('db', 'D', 'B', one(11, 9)),
    match('ea', 'E', 'A', one(11, 0)),
    match('fa', 'F', 'A', one(11, 0)),
    match('be', 'B', 'E', one(11, 0)),
    match('bf', 'B', 'F', one(11, 0)),
    match('ce', 'C', 'E', one(11, 5)),
    match('cf', 'C', 'F', one(11, 5)),
    match('de', 'D', 'E', one(11, 8)),
    match('df', 'D', 'F', one(11, 8)),
    match('ef', 'E', 'F', one(11, 9)),
  ];

  it('a four-way tie: head to head puts A first, then point difference ranks the other three', () => {
    const rows = standings(['A', 'B', 'C', 'D', 'E', 'F'], played);
    expect(ids(rows)).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    expect(rows.slice(0, 4).map((r) => r.pointDiff)).toEqual([-16, 20, 10, 4]);
    expect(by(rows)).toEqual([null, 'head_to_head', 'point_difference', 'point_difference', null, null]);
  });

  it('two teams left level after point difference start again at head to head', () => {
    // A beat B 11–7, B beat C 11–8, C beat A 11–9: points A +2, B −1, C −1; B beat C.
    const rows = standings(['A', 'B', 'C'], [match('ab', 'A', 'B', one(11, 7)), match('bc', 'B', 'C', one(11, 8)), match('ca', 'C', 'A', one(11, 9))]);
    expect(ids(rows)).toEqual(['A', 'B', 'C']);
    expect(rows.map((r) => r.pointsFor)).toEqual([20, 18, 19]);
    expect(by(rows)).toEqual([null, 'point_difference', 'head_to_head']);
  });
});

describe('15.B.4.d to f', () => {
  it('d: point difference in the head-to-head games when the overall difference is level', () => {
    // A, B, C beat one another in a cycle and all beat X; overall +4 each.
    const rows = standings(
      ['A', 'B', 'C', 'X'],
      [
        match('ab', 'A', 'B', one(11, 7)),
        match('bc', 'B', 'C', one(11, 9)),
        match('ca', 'C', 'A', one(11, 9)),
        match('ax', 'A', 'X', one(11, 9)),
        match('bx', 'B', 'X', one(11, 5)),
        match('cx', 'C', 'X', one(11, 7)),
      ],
    );
    expect(rows.slice(0, 3).map((r) => [r.id, r.pointDiff])).toEqual([
      ['A', 4],
      ['C', 4],
      ['B', 4],
    ]);
    expect(by(rows).slice(0, 3)).toEqual([null, 'head_to_head_point_difference', 'head_to_head_point_difference']);
  });

  it('e: point difference against the team with the next-highest wins, before points scored', () => {
    // T beat A 11–3 and B 11–0; A and B never met and both have a point difference of 0.
    const rows = standings(
      ['T', 'A', 'B', 'Y', 'Z'],
      [
        match('ta', 'T', 'A', one(11, 3)),
        match('tb', 'T', 'B', one(11, 0)),
        match('ay', 'A', 'Y', one(11, 3)),
        match('bz', 'B', 'Z', [[11, 0], [0, 11], [11, 0]]),
      ],
    );
    expect(ids(rows).slice(0, 3)).toEqual(['T', 'A', 'B']);
    expect(rows.slice(1, 3).map((r) => [r.pointDiff, r.pointsFor])).toEqual([
      [0, 14],
      [0, 22],
    ]);
    expect(rows[2]?.decidedBy).toBe('next_highest_point_difference');
  });

  it('e counts the games against every team on the next-highest number of wins', () => {
    // T1 and T2 win 2; A and B win 1, never met, and both have a point difference of 0.
    // Against T1 alone A is better (−2 to −6); against T1 and T2 together B is (−8 to −10).
    const rows = standings(
      ['T1', 'T2', 'A', 'B', 'Y'],
      [
        match('t1a', 'T1', 'A', one(11, 9)),
        match('t2a', 'T2', 'A', one(11, 3)),
        match('t1b', 'T1', 'B', one(11, 5)),
        match('t2b', 'T2', 'B', one(11, 9)),
        match('ay', 'A', 'Y', one(11, 1)),
        match('by', 'B', 'Y', one(11, 3)),
      ],
    );
    expect(rows.slice(2, 4).map((r) => [r.id, r.pointDiff])).toEqual([
      ['B', 0],
      ['A', 0],
    ]);
    expect(rows[3]?.decidedBy).toBe('next_highest_point_difference');
  });
});

describe('15.B.4.a: withdrawn, retired or forfeited teams', () => {
  const played = [match('ac', 'A', 'C', one(11, 5)), match('ba', 'B', 'A', one(11, 5)), match('cb', 'C', 'B', one(11, 5))];

  it('take their results out of the table and cannot qualify', () => {
    const rows = standings(['A', 'B', 'C'], played, { removed: ['C'], qualifiers: 3 });
    expect(ids(rows)).toEqual(['B', 'A', 'C']);
    expect(rows.map((r) => [r.played, r.won, r.qualifies, r.removed])).toEqual([
      [1, 1, true, false],
      [1, 0, true, false],
      [0, 0, false, true],
    ]);
    expect(rows[2]?.decidedBy).toBeNull();
  });

  it('a team that withdrew from the bracket is removed by its result (23.B)', () => {
    const withdrawn = { id: 'cd', sides: ['C', 'D'] as [string, string], result: withdrawalResult(1, { bestOf: 1 }, 'Left the event') };
    const rows = standings(['A', 'B', 'C', 'D'], [...played, withdrawn]);
    expect(rows.find((r) => r.id === 'C')).toMatchObject({ removed: true, qualifies: false, played: 0 });
    expect(rows.find((r) => r.id === 'D')).toMatchObject({ removed: false, played: 0 });
  });

  it('removes side B when side B withdrew', () => {
    const withdrawn = { id: 'dc', sides: ['D', 'C'] as [string, string], result: withdrawalResult(0, { bestOf: 1 }, 'Left the event') };
    expect(standings(['A', 'B', 'C', 'D'], [...played, withdrawn]).find((r) => r.id === 'C')?.removed).toBe(true);
  });

  it('lists several removed teams by id at the bottom', () => {
    expect(ids(standings(['C', 'A', 'B'], played, { removed: ['C', 'A'] }))).toEqual(['B', 'A', 'C']);
  });
});

describe('ranking across pools (15.B.4.c, 15.B.4.f: not across pools of unequal size)', () => {
  const row = (id: string, won: number, pointDiff: number, pointsFor: number) => ({ id, won, pointDiff, pointsFor });

  it('compares matches won, then point difference and points scored when the pools are the same size', () => {
    const ranked = rankAcrossPools([
      { pool: 0, poolSize: 4, row: row('A2', 2, 5, 40) },
      { pool: 1, poolSize: 4, row: row('B2', 2, 9, 38) },
      { pool: 2, poolSize: 4, row: row('C2', 1, 20, 50) },
      { pool: 3, poolSize: 4, row: row('D2', 2, 9, 41) },
    ]);
    expect(ranked.map((r) => [r.id, r.decidedBy])).toEqual([
      ['D2', null],
      ['B2', 'points_scored'],
      ['A2', 'point_difference'],
      ['C2', null],
    ]);
  });

  it('uses only matches won, then the organiser, when the pools differ in size', () => {
    const ranked = rankAcrossPools(
      [
        { pool: 0, poolSize: 4, row: row('A2', 2, 5, 40) },
        { pool: 1, poolSize: 3, row: row('B2', 2, 9, 38) },
        { pool: 2, poolSize: 4, row: row('C2', 3, 0, 30) },
      ],
      { manualOrder: ['B2', 'A2'] },
    );
    expect(ranked.map((r) => [r.id, r.decidedBy])).toEqual([
      ['C2', null],
      ['B2', null],
      ['A2', 'manual'],
    ]);
    expect(rankAcrossPools([{ pool: 0, poolSize: 4, row: row('X', 1, 0, 0) }, { pool: 1, poolSize: 3, row: row('W', 1, 9, 9) }]).map((r) => [r.id, r.decidedBy])).toEqual([
      ['W', null],
      ['X', 'unresolved'],
    ]);
  });
});
