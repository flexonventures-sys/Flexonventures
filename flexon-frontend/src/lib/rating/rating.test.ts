import type { MatchResult } from '@/contract/rules';

import { walkoverResult } from '../scoring';
import { gen } from '../testing/generate';

import { expectedScore, rateMatch, sideRating } from './index';

const result = (games: [number, number][]): MatchResult => {
  const a = games.filter((g) => g[0] > g[1]).length;
  return { winner: a > games.length - a ? 0 : 1, games, gamesWon: [a, games.length - a], walkover: false };
};
const A_20 = result([[11, 5], [11, 8]]);
const A_21 = result([[11, 5], [8, 11], [11, 8]]);
const B_20 = result([[5, 11], [8, 11]]);

describe('sideRating: the pair average for doubles', () => {
  it('is the player rating in singles', () => {
    expect(sideRating([4.21])).toBe(4.21);
  });

  it('is the average of the two partners', () => {
    expect(sideRating([4.5, 3.5])).toBe(4);
  });
});

describe('expectedScore', () => {
  it('is even for equal ratings', () => {
    expect(expectedScore(4, 4)).toBe(0.5);
  });

  it('makes a player one full point higher a 10 to 1 favourite', () => {
    expect(expectedScore(5, 4)).toBeCloseTo(10 / 11, 10);
    expect(expectedScore(4, 5)).toBeCloseTo(1 / 11, 10);
  });

  it('takes the spread from the settings', () => {
    expect(expectedScore(4.5, 4, { spread: 0.5 })).toBeCloseTo(10 / 11, 10);
  });
});

describe('rateMatch: Elo-style on games, 2.00 to 6.00', () => {
  it('moves two equal players 0.05 apart after a 2–0 win', () => {
    expect(rateMatch([[4], [4]], A_20)).toEqual([[4.05], [3.95]]);
  });

  it('moves them less after a 2–1 win: the loser took a game', () => {
    expect(rateMatch([[4], [4]], A_21)).toEqual([[4.02], [3.98]]);
  });

  it('credits side B when side B wins', () => {
    expect(rateMatch([[4], [4]], B_20)).toEqual([[3.95], [4.05]]);
  });

  it('gives a favourite little for the win that was expected', () => {
    expect(rateMatch([[5], [4]], A_20)).toEqual([[5.01], [3.99]]);
  });

  it('moves both a lot after an upset', () => {
    expect(rateMatch([[5], [4]], B_20)).toEqual([[4.91], [4.09]]);
  });

  it('doubles: compares the pair averages and moves both partners by the same amount', () => {
    expect(rateMatch([[4.21, 3.79], [4.5, 3.5]], A_20)).toEqual([[4.26, 3.84], [4.45, 3.45]]);
  });

  it('takes K from the settings', () => {
    expect(rateMatch([[4], [4]], A_20, { k: 0.2 })).toEqual([[4.1], [3.9]]);
    expect(rateMatch([[4], [4]], A_20, { k: 0 })).toEqual([[4], [4]]);
  });

  it('never leaves the scale', () => {
    expect(rateMatch([[5.98], [5.98]], A_20)).toEqual([[6], [5.93]]);
    expect(rateMatch([[2.03], [2.03]], A_20)).toEqual([[2.08], [2]]);
  });

  it('takes the ends of the scale from the settings', () => {
    expect(rateMatch([[4.98], [1.02]], A_20, { min: 1, max: 5, spread: 100 })).toEqual([[5], [1]]);
  });

  it('changes nothing for a walkover: nobody played', () => {
    expect(rateMatch([[4.21], [3.9]], walkoverResult(0, { target: 11, bestOf: 3 }))).toEqual([[4.21], [3.9]]);
  });

  it('changes nothing for a result with no games', () => {
    const empty: MatchResult = { winner: 0, games: [], gamesWon: [0, 0], walkover: false };
    expect(rateMatch([[4.21], [3.9]], empty)).toEqual([[4.21], [3.9]]);
  });

  it('does not change the ratings it was given', () => {
    const before: [number[], number[]] = [[4.21, 3.79], [4.5, 3.5]];
    rateMatch(before, A_20);
    expect(before).toEqual([[4.21, 3.79], [4.5, 3.5]]);
  });

  it('always stays in 2.00 to 6.00 with two decimals, and a side that wins every game never drops', () => {
    const g = gen(8);
    const rating = () => g.int(200, 600) / 100;
    for (let i = 0; i < 300; i++) {
      const doubles = g.next() < 0.5;
      const before: [number[], number[]] = doubles ? [[rating(), rating()], [rating(), rating()]] : [[rating()], [rating()]];
      const sweep = g.next() < 0.5;
      const after = rateMatch(before, sweep ? A_20 : A_21);
      after.flat().forEach((r) => {
        expect(r).toBeGreaterThanOrEqual(2);
        expect(r).toBeLessThanOrEqual(6);
        expect(Math.round(r * 100) / 100).toBe(r);
      });
      if (!sweep) continue;
      after[0].forEach((r, j) => expect(r).toBeGreaterThanOrEqual(before[0][j] as number));
      after[1].forEach((r, j) => expect(r).toBeLessThanOrEqual(before[1][j] as number));
    }
  });
});
