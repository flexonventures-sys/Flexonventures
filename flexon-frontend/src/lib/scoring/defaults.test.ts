import { log } from '../testing/events';

import { defaultRules, replay } from './index';

describe('defaultRules (L-10, C-18)', () => {
  it('doubles: side-out scoring from 0–0–2, games to 11, best of 3', () => {
    const doubles = defaultRules('doubles');
    expect(replay([], doubles).initial.call).toBe('0–0–2');
    const oneGame = replay(log('0'.repeat(11)), doubles).final;
    expect(oneGame.gamesWon).toEqual([1, 0]);
    expect(oneGame.matchOver).toBe(false);
    // Game 2: B serves, A wins the rally (side out), then A scores 11.
    expect(replay(log('0'.repeat(23)), doubles).final.matchOver).toBe(true);
  });

  it('singles: rally scoring, one game to 15', () => {
    const singles = defaultRules('singles');
    expect(replay(log('1'), singles).final.points).toEqual([0, 1]);
    expect(replay(log('0'.repeat(14)), singles).final.matchOver).toBe(false);
    expect(replay(log('0'.repeat(15)), singles).final.matchOver).toBe(true);
  });

  it('both are won by 2 with two 60-second timeouts a game', () => {
    for (const format of ['singles', 'doubles'] as const) {
      const r = defaultRules(format);
      expect(r.winBy).toBe(2);
      expect(replay(log('aaa'), r).final.timeouts).toHaveLength(2);
      expect(replay(log('a'), r).final.timeouts[0]?.seconds).toBe(60);
    }
  });
});
