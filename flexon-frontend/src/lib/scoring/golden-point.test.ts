import { log, retire, rules, script } from '../testing/events';

import { replay, resultFromGames } from './index';

const rally15 = rules({ scoring: 'rally', target: 15, bestOf: 1, format: 'singles' });

describe('golden point (IPA FAQ Q16; win by 1 for team play, 15.C)', () => {
  it('win by 1: at 14–14 the next rally wins the game', () => {
    const { final } = replay(log('01'.repeat(14) + '1'), { ...rally15, winBy: 1 });
    expect(final.games).toEqual([[14, 15]]);
  });

  it('golden point at 14–14 with win by 2 otherwise: 15–14 ends it', () => {
    const golden = { ...rally15, goldenPointAt: 14 };
    expect(replay(log('01'.repeat(14)), golden).final.matchOver).toBe(false);
    expect(replay(log('01'.repeat(14) + '0'), golden).final.games).toEqual([[15, 14]]);
  });

  it('a golden point past the target caps a win-by-2 game: to 11, golden at 14–14', () => {
    const capped = rules({ scoring: 'rally', target: 11, bestOf: 1, format: 'singles', goldenPointAt: 14 });
    expect(replay(log('01'.repeat(11) + '0'), capped).final.matchOver).toBe(false);
    expect(replay(log('01'.repeat(14) + '0'), capped).final.games).toEqual([[15, 14]]);
  });

  it('works under side-out scoring too: golden at 10–10 in a game to 11', () => {
    const sideout = rules({ format: 'singles', bestOf: 1, goldenPointAt: 10 });
    expect(replay(log('0'.repeat(10) + '1'.repeat(11) + '00'), sideout).final.games).toEqual([[11, 10]]);
  });

  it('a retirement at 14–14 gives the opponent 15 (23.A.4)', () => {
    expect(replay(script('01'.repeat(14), retire(1)), { ...rally15, goldenPointAt: 14 }).final.games).toEqual([[15, 14]]);
  });

  it('a corrected result accepts the golden-point score and refuses one the game could not reach', () => {
    const golden = { ...rally15, goldenPointAt: 14 };
    expect(resultFromGames([[15, 14]], golden).ok).toBe(true);
    expect(resultFromGames([[15, 13]], golden).ok).toBe(true);
    expect(resultFromGames([[16, 14]], golden)).toEqual({ ok: false, code: 'not_a_final_score', game: 1 });
    const capped = { ...golden, target: 11 };
    expect(resultFromGames([[13, 11]], capped).ok).toBe(true);
    expect(resultFromGames([[15, 14]], capped).ok).toBe(true);
    expect(resultFromGames([[16, 14]], capped).ok).toBe(false);
  });
});
