import { forfeitState } from './index';

const CALLED = '2026-10-24T06:00:00.000Z'; // 11:30 AM IST
const after = (minutes: number, seconds = 0) => new Date(Date.parse(CALLED) + (minutes * 60 + seconds) * 1000).toISOString();
const BEST_OF_3 = { bestOf: 3 };
const ONE_GAME = { bestOf: 1 };

describe('late arrival counted from the call (18.F, D-22)', () => {
  it('offers nothing in the first 10 minutes after the call', () => {
    expect(forfeitState(after(9, 59), CALLED, BEST_OF_3)).toEqual({
      available: 'none',
      gameForfeitAt: after(10),
      matchForfeitAt: after(15),
      msLeft: 1000,
    });
  });

  it('a multi-game match: a game forfeit at 10 minutes (18.F.1), a match forfeit at 15 (18.F.2)', () => {
    expect(forfeitState(after(10), CALLED, BEST_OF_3)).toMatchObject({ available: 'game_forfeit', msLeft: 5 * 60_000 });
    expect(forfeitState(after(15), CALLED, BEST_OF_3)).toMatchObject({ available: 'match_forfeit', msLeft: 0 });
    expect(forfeitState(after(40), CALLED, BEST_OF_3).available).toBe('match_forfeit');
  });

  it('a one-game match: the game forfeit at 10 minutes is a match forfeit (18.F.1, 22.G.2)', () => {
    expect(forfeitState(after(9), CALLED, ONE_GAME)).toEqual({
      available: 'none',
      gameForfeitAt: null,
      matchForfeitAt: after(10),
      msLeft: 60_000,
    });
    expect(forfeitState(after(10), CALLED, ONE_GAME)).toMatchObject({ available: 'match_forfeit', msLeft: 0 });
  });

  it('moves both steps by the time the tournament director grants (16.M)', () => {
    expect(forfeitState(after(14), CALLED, BEST_OF_3, { extendedMinutes: 5 })).toMatchObject({
      available: 'none',
      gameForfeitAt: after(15),
      matchForfeitAt: after(20),
    });
  });

  it('takes other reporting times as settings', () => {
    const state = forfeitState(after(5), CALLED, BEST_OF_3, { gameForfeitMinutes: 5, matchForfeitMinutes: 8 });
    expect(state).toMatchObject({ available: 'game_forfeit', matchForfeitAt: after(8) });
  });

  it('counts the whole wait when asked before the call time', () => {
    expect(forfeitState(after(-2), CALLED, ONE_GAME).msLeft).toBe(12 * 60_000);
  });
});
