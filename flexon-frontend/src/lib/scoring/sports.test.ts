import { log, retire, script } from '../testing/events';
import { goldenDefault, sportRules, SPORTS, SPORT_KEYS } from '../sports';

import { gamePoint, replay, resultFromGames, rulesForGame, walkoverResult } from './index';

const games = (pairs: string[]) => pairs.join('');
/** A set of tennis won 6–`lost` by side `side` (games alternate so no side runs away early). */
const set = (side: 0 | 1, lost: number) => {
  const w = String(side);
  const l = String(1 - side);
  return (w + l).repeat(lost) + w.repeat(6 - lost);
};

describe('the six sports start from their own rules', () => {
  it('every sport has rules for singles and doubles that the engine takes', () => {
    for (const sport of SPORT_KEYS) {
      for (const format of ['singles', 'doubles'] as const) {
        const r = sportRules(sport, format);
        expect(r.target).toBeGreaterThan(0);
        expect(SPORTS[sport].targets).toContain(r.target);
        expect(SPORTS[sport].bestOf).toContain(r.bestOf);
      }
    }
  });

  it('pickleball keeps L-10 and C-18', () => {
    expect(sportRules('pickleball', 'doubles')).toMatchObject({ scoring: 'sideout', target: 11, bestOf: 3 });
    expect(sportRules('pickleball', 'singles')).toMatchObject({ scoring: 'rally', target: 15, bestOf: 1 });
  });

  it('the default golden score of each sport', () => {
    expect(goldenDefault('pickleball', 11)).toBe(10);
    expect(goldenDefault('badminton', 21)).toBe(29);
    expect(goldenDefault('badminton', 15)).toBe(20);
    expect(goldenDefault('tennis', 6)).toBe(6);
    expect(goldenDefault('padel', 4)).toBe(4);
    expect(goldenDefault('squash', 11)).toBeNull();
  });
});

describe('badminton: rally scoring to 21, capped at 30', () => {
  const rules = sportRules('badminton', 'singles');
  it('21–19 wins the game, 20–20 goes on to 22–20', () => {
    expect(replay(log('01'.repeat(19) + '0'), { ...rules, bestOf: 1 }).final.matchOver).toBe(false);
    expect(replay(log('01'.repeat(19) + '00'), { ...rules, bestOf: 1 }).final.games).toEqual([[21, 19]]);
    expect(replay(log('01'.repeat(20) + '00'), { ...rules, bestOf: 1 }).final.games).toEqual([[22, 20]]);
  });
  it('at 29–29 the next point wins 30–29', () => {
    expect(replay(log('01'.repeat(29) + '1'), { ...rules, bestOf: 1 }).final.games).toEqual([[29, 30]]);
  });
  it('the rally winner serves', () => {
    expect(replay(log('0001'), rules).final.server).toBe(1);
  });
  it('the desk takes 30–29 and refuses 31–29', () => {
    expect(resultFromGames([[30, 29], [21, 10]], rules).ok).toBe(true);
    expect(resultFromGames([[31, 29], [21, 10]], rules).ok).toBe(false);
  });
});

describe('table tennis: games to 11, serve every 2 points, every point from 10–10', () => {
  const rules = sportRules('table_tennis', 'singles');
  it('the serve passes every two points whoever wins them', () => {
    expect(replay(log('0'), rules).final.server).toBe(0);
    expect(replay(log('00'), rules).final.server).toBe(1);
    expect(replay(log('0000'), rules).final.server).toBe(0);
  });
  it('from 10–10 the serve passes every point and the game needs a 2-point lead', () => {
    const tenAll = '01'.repeat(10);
    expect(replay(log(tenAll), rules).final.server).toBe(0);
    expect(replay(log(tenAll + '1'), rules).final.server).toBe(1);
    expect(replay(log(tenAll + '10'), rules).final.server).toBe(0);
    expect(replay(log(tenAll + '00'), rules).final.games).toEqual([[12, 10]]);
  });
  it('best of 5: three games win the match', () => {
    const game = '0'.repeat(11);
    expect(replay(log(game + game), rules).final.matchOver).toBe(false);
    expect(replay(log(game + game + game), rules).final.winner).toBe(0);
  });
});

describe('squash: point-a-rally to 11, best of 5', () => {
  const rules = sportRules('squash', 'singles');
  it('11–9 wins, 10–10 needs two clear', () => {
    expect(replay(log('01'.repeat(9) + '00'), rules).final.games).toEqual([[11, 9]]);
    expect(replay(log('01'.repeat(10) + '0'), rules).final.games).toEqual([]);
  });
  it('the ends never change during a game', () => {
    expect(replay(log('0'.repeat(33) + '1'.repeat(33)), rules).final.endChangeDue).toBe(false);
  });
});

describe('tennis and padel: the referee scores games, each engine game is a set', () => {
  const tennis = sportRules('tennis', 'singles');
  it('6–4 wins a set; 5–5 goes on; 6–6 is decided by the tie-break, 7–6', () => {
    expect(replay(log(set(0, 4)), tennis).final.games).toEqual([[6, 4]]);
    expect(replay(log('01'.repeat(5) + '0'), tennis).final.games).toEqual([]);
    expect(replay(log('01'.repeat(5) + '00'), tennis).final.games).toEqual([[7, 5]]);
    expect(replay(log('01'.repeat(6) + '1'), tennis).final.games).toEqual([[6, 7]]);
  });
  it('the serve passes every game', () => {
    expect(replay(log('0'), tennis).final.server).toBe(1);
    expect(replay(log('01'), tennis).final.server).toBe(0);
  });
  it('best of 3 sets', () => {
    const final = replay(log(games([set(0, 3), set(1, 2), set(0, 1)])), tennis).final;
    expect(final.games).toEqual([[6, 3], [2, 6], [6, 1]]);
    expect(final.winner).toBe(0);
  });

  describe('a match tie-break to 10 in place of the third set', () => {
    const padel = { ...sportRules('padel', 'doubles'), decidingTarget: 10 };
    it('the deciding set is played to 10 points, win by 2, with no tie-break cap', () => {
      const oneAll = games([set(0, 3), set(1, 4)]);
      expect(rulesForGame(padel, [1, 1])).toMatchObject({ target: 10, winBy: 2 });
      expect(rulesForGame(padel, [1, 1]).goldenPointAt).toBeUndefined();
      expect(rulesForGame(padel, [1, 0]).target).toBe(6);
      expect(replay(log(oneAll + '01'.repeat(8) + '00'), padel).final.games).toEqual([[6, 3], [4, 6], [10, 8]]);
      expect(replay(log(oneAll + '01'.repeat(9) + '0'), padel).final.matchOver).toBe(false);
      expect(replay(log(oneAll + '01'.repeat(9) + '00'), padel).final.games.at(-1)).toEqual([11, 9]);
    });
    it('game point in the match tie-break', () => {
      const state = replay(log(games([set(0, 3), set(1, 4)]) + '0'.repeat(9)), padel).final;
      expect(gamePoint(state, padel)).toEqual([0]);
    });
    it('the desk takes 6–3, 4–6, 10–8 and refuses 6–3, 4–6, 6–4', () => {
      expect(resultFromGames([[6, 3], [4, 6], [10, 8]], padel).ok).toBe(true);
      expect(resultFromGames([[6, 3], [4, 6], [6, 4]], padel).ok).toBe(false);
    });
    it('a retirement in the second set gives the opponent the set and the match tie-break', () => {
      const final = replay(script(set(0, 3), '1', retire(0)), padel).final;
      expect(final.games).toEqual([[6, 3], [0, 6], [0, 10]]);
      expect(final.winner).toBe(1);
    });
    it('a walkover is straight sets', () => {
      expect(walkoverResult(0, padel).games).toEqual([[6, 0], [6, 0]]);
    });
  });
});
