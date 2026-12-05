import { DOUBLES, SINGLES, log, rules, script, timeout } from '../testing/events';

import { replay, timeoutSecondsFor, timeoutsForTarget } from './index';

const at = (i: number) => new Date(Date.UTC(2026, 8, 30, 5, 30, i * 36)).toISOString();

describe('standard time-outs per game from the target (21.A)', () => {
  it.each([
    [11, 2],
    [15, 2],
    [21, 3],
  ])('a game to %i gives %i', (target, allowance) => {
    expect(timeoutsForTarget(target)).toBe(allowance);
  });

  it('uses the allowance the rules give, so three in a game to 21', () => {
    const r = rules({ target: 21, timeoutsPerGame: 3 });
    expect(replay(log('aaa'), r).final.timeoutsLeft).toEqual([0, 3]);
    expect(replay(log('aaaa'), r).final.note).toBe('timeout_refused');
  });

  it('records a standard time-out with its kind and one minute (21.A.5)', () => {
    expect(replay(log('0a'), DOUBLES).final.timeouts).toEqual([
      { side: 0, at: at(1), game: 1, seconds: 60, kind: 'standard', player: null },
    ]);
  });

  it('charges a time-out taken between games to the next game (21.A.3)', () => {
    const { final } = replay(log('0'.repeat(11) + 'b'), DOUBLES);
    expect(final.timeouts[0]).toMatchObject({ side: 1, game: 2 });
    expect(final.timeoutsLeft).toEqual([2, 1]);
  });
});

describe('other kinds of time-out (21.B to 21.F)', () => {
  it.each([
    ['referee', null],
    ['equipment', null],
    ['end_change', 60],
    ['between_games', 120],
  ] as const)('a %s time-out lasts %s seconds and is not charged', (kind, seconds) => {
    const { final } = replay(script(timeout(1, kind)), DOUBLES);
    expect(final.timeouts[0]).toMatchObject({ kind, seconds, player: null });
    expect(final.timeoutsLeft).toEqual([2, 2]);
    expect(final.timeoutsUsed[kind]).toEqual([0, 1]);
  });

  it('gives each player one medical time-out of 15 minutes a match (21.C.3, 21.C.6)', () => {
    const { final } = replay(script(timeout(0, 'medical', 1)), DOUBLES);
    expect(final.timeouts[0]).toMatchObject({ kind: 'medical', player: 1, seconds: 900 });
    expect(final.medicalTimeoutsLeft).toEqual([
      [1, 0],
      [1, 1],
    ]);
    expect(final.timeoutsLeft).toEqual([2, 2]);
  });

  it('refuses a second medical time-out for the same player, in a later game too', () => {
    const { final } = replay(script(timeout(0, 'medical', 1), '0'.repeat(11), timeout(0, 'medical', 1)), DOUBLES);
    expect(final.note).toBe('timeout_refused');
    expect(final.timeoutsUsed.medical).toEqual([1, 0]);
  });

  it('lets the partner have their own medical time-out', () => {
    const { final } = replay(script(timeout(0, 'medical', 1), timeout(0, 'medical', 0)), DOUBLES);
    expect(final.medicalTimeoutsLeft[0]).toEqual([0, 0]);
  });

  it('takes the singles player when a medical time-out names nobody', () => {
    const { final } = replay(script(timeout(1, 'medical')), SINGLES);
    expect(final.medicalTimeoutsLeft).toEqual([[1], [0]]);
    expect(final.timeouts[0]?.player).toBe(0);
  });

  it('counts every kind used by each side over the match', () => {
    const { final } = replay(script('a', timeout(1, 'referee'), '0'.repeat(11), 'a'), DOUBLES);
    expect(final.timeoutsUsed).toEqual({
      standard: [2, 0],
      medical: [0, 0],
      referee: [0, 1],
      equipment: [0, 0],
      end_change: [0, 0],
      between_games: [0, 0],
    });
  });

  it('gives the length of every kind', () => {
    expect(
      (['standard', 'medical', 'referee', 'equipment', 'end_change', 'between_games'] as const).map((k) =>
        timeoutSecondsFor(k, DOUBLES),
      ),
    ).toEqual([60, 900, null, null, 60, 120]);
  });
});

describe('the time-out in progress', () => {
  it('is the last time-out until the next rally', () => {
    const during = replay(log('0a'), DOUBLES).final.activeTimeout;
    expect(during).toMatchObject({ side: 0, kind: 'standard', seconds: 60, at: at(1) });
    expect(replay(log('0a1'), DOUBLES).final.activeTimeout).toBeNull();
  });

  it('is not set by a refused time-out', () => {
    expect(replay(log('aaa0a'), DOUBLES).final.activeTimeout).toBeNull();
  });
});
