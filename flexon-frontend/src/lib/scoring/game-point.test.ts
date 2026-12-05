import type { MatchState, Pair, ScoringRules, Side } from '@/contract/rules';

import { DOUBLES, SINGLES, log, rules } from '../testing/events';

import { gamePoint, matchPoint, replay } from './index';

type At = { points: Pair; server: Side; gamesWon?: Pair; matchOver?: boolean };
const at = (r: ScoringRules, { points, server, gamesWon = [0, 0], matchOver = false }: At): MatchState => ({
  ...replay([], r).initial,
  points,
  server,
  gamesWon,
  matchOver,
});

describe('gamePoint: the sides the next rally can give the game to', () => {
  describe('side-out scoring (4.A): only the serving side can score, so only it is on game point', () => {
    it('10–4 with A serving: A; with B serving: nobody', () => {
      expect(gamePoint(at(DOUBLES, { points: [10, 4], server: 0 }), DOUBLES)).toEqual([0]);
      expect(gamePoint(at(DOUBLES, { points: [10, 4], server: 1 }), DOUBLES)).toEqual([]);
      expect(gamePoint(at(DOUBLES, { points: [4, 10], server: 1 }), DOUBLES)).toEqual([1]);
    });

    it('win by 2 (4.A.3): 10–10 is nobody’s game point; 11–10 is, for the side ahead and serving', () => {
      expect(gamePoint(at(DOUBLES, { points: [10, 10], server: 0 }), DOUBLES)).toEqual([]);
      expect(gamePoint(at(DOUBLES, { points: [11, 10], server: 0 }), DOUBLES)).toEqual([0]);
      expect(gamePoint(at(DOUBLES, { points: [10, 11], server: 0 }), DOUBLES)).toEqual([]);
      expect(gamePoint(at(DOUBLES, { points: [14, 15], server: 1 }), DOUBLES)).toEqual([1]);
    });

    it('below game point: nobody', () => {
      expect(gamePoint(at(DOUBLES, { points: [9, 0], server: 0 }), DOUBLES)).toEqual([]);
      expect(gamePoint(at(DOUBLES, { points: [0, 0], server: 0 }), DOUBLES)).toEqual([]);
    });

    it('from a real log: A serving at 10–0–2 is on game point, then B after a side out at 0–10–1 is not', () => {
      expect(gamePoint(replay(log('0'.repeat(10)), DOUBLES).final, DOUBLES)).toEqual([0]);
      expect(gamePoint(replay(log('0'.repeat(10) + '1'), DOUBLES).final, DOUBLES)).toEqual([]);
    });

    it('games to 15 and 21 use their target', () => {
      const to15 = rules({ target: 15 });
      const to21 = rules({ target: 21 });
      expect(gamePoint(at(to15, { points: [14, 3], server: 0 }), to15)).toEqual([0]);
      expect(gamePoint(at(to15, { points: [10, 3], server: 0 }), to15)).toEqual([]);
      expect(gamePoint(at(to21, { points: [20, 20], server: 0 }), to21)).toEqual([]);
      expect(gamePoint(at(to21, { points: [20, 19], server: 0 }), to21)).toEqual([0]);
    });

    it('golden point under side-out scoring (D-E21): still only the serving side', () => {
      const golden = rules({ goldenPointAt: 10 });
      expect(gamePoint(at(golden, { points: [10, 10], server: 1 }), golden)).toEqual([1]);
    });
  });

  describe('rally scoring (14.A): either side can win the rally and the point', () => {
    it('14–7 with B serving: A, the receiver, is on game point', () => {
      expect(gamePoint(at(SINGLES, { points: [14, 7], server: 1 }), SINGLES)).toEqual([0]);
      expect(gamePoint(at(SINGLES, { points: [7, 14], server: 0 }), SINGLES)).toEqual([1]);
    });

    it('win by 2: 14–14 nobody, 15–14 the side ahead whoever serves, 14–13 the side ahead', () => {
      expect(gamePoint(at(SINGLES, { points: [14, 14], server: 0 }), SINGLES)).toEqual([]);
      expect(gamePoint(at(SINGLES, { points: [15, 14], server: 1 }), SINGLES)).toEqual([0]);
      expect(gamePoint(at(SINGLES, { points: [14, 13], server: 1 }), SINGLES)).toEqual([0]);
    });

    it('golden point (IPA FAQ Q16): at 14–14 both sides are on game point', () => {
      const golden = { ...SINGLES, goldenPointAt: 14 };
      expect(gamePoint(at(golden, { points: [14, 14], server: 0 }), golden)).toEqual([0, 1]);
      expect(gamePoint(at(golden, { points: [13, 13], server: 0 }), golden)).toEqual([]);
    });

    it('win by 1 (15.C team play): at 14–14 both sides are on game point', () => {
      const byOne = { ...SINGLES, winBy: 1 };
      expect(gamePoint(at(byOne, { points: [14, 14], server: 0 }), byOne)).toEqual([0, 1]);
    });

    it('from a real log of singles: 14–0 to A', () => {
      expect(gamePoint(replay(log('0'.repeat(14)), SINGLES).final, SINGLES)).toEqual([0]);
    });
  });

  it('a finished match has no game point', () => {
    expect(gamePoint(at(SINGLES, { points: [14, 7], server: 0, matchOver: true }), SINGLES)).toEqual([]);
    expect(gamePoint(replay(log('0'.repeat(15)), SINGLES).final, SINGLES)).toEqual([]);
  });

  it('never names a side that would still trail after the point, whatever state it is given', () => {
    expect(gamePoint(at(SINGLES, { points: [1, 16], server: 0 }), SINGLES)).toEqual([1]);
  });
});

describe('matchPoint: game point in the game that decides the match', () => {
  it('best of 3: no match point in game 1; the side with a game won is on match point at its game point', () => {
    expect(matchPoint(at(DOUBLES, { points: [10, 4], server: 0 }), DOUBLES)).toEqual([]);
    expect(matchPoint(at(DOUBLES, { points: [10, 4], server: 0, gamesWon: [1, 0] }), DOUBLES)).toEqual([0]);
    expect(matchPoint(at(DOUBLES, { points: [4, 10], server: 1, gamesWon: [1, 0] }), DOUBLES)).toEqual([]);
  });

  it('the deciding game: whoever is on game point', () => {
    expect(matchPoint(at(DOUBLES, { points: [4, 10], server: 1, gamesWon: [1, 1] }), DOUBLES)).toEqual([1]);
  });

  it('one game: every game point is a match point', () => {
    expect(matchPoint(at(SINGLES, { points: [7, 14], server: 0 }), SINGLES)).toEqual([1]);
  });

  it('golden point in a deciding rally-scored game: both sides', () => {
    const golden = { ...SINGLES, goldenPointAt: 14 };
    expect(matchPoint(at(golden, { points: [14, 14], server: 1 }), golden)).toEqual([0, 1]);
  });

  it('best of 5 needs three games', () => {
    const bo5 = rules({ bestOf: 5 });
    expect(matchPoint(at(bo5, { points: [10, 0], server: 0, gamesWon: [1, 0] }), bo5)).toEqual([]);
    expect(matchPoint(at(bo5, { points: [10, 0], server: 0, gamesWon: [2, 0] }), bo5)).toEqual([0]);
  });

  it('a finished match has no match point', () => {
    expect(matchPoint(at(DOUBLES, { points: [10, 4], server: 0, gamesWon: [1, 1], matchOver: true }), DOUBLES)).toEqual([]);
  });
});
