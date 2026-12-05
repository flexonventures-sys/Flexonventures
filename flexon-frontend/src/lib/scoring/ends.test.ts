import { DOUBLES, SINGLES, endChange, gameForfeit, log, penalty, rules, script, setup } from '../testing/events';

import { endChangeAtFor, replay } from './index';

const g1 = '0'.repeat(11);
const g2 = '1'.repeat(11);

describe('end-change point from the target (21.B.1 to 21.B.3, 15.C.2.d)', () => {
  it.each([
    [7, 4],
    [11, 6],
    [15, 8],
    [21, 11],
  ])('a game to %i changes ends at %i', (target, at) => {
    expect(endChangeAtFor(target)).toBe(at);
  });
});

describe('ends during a one-game match or the deciding game (21.B)', () => {
  it('sets the end-change point of a one-game match and starts with side A at the referee left', () => {
    expect(replay([], SINGLES).initial).toMatchObject({
      ends: 0,
      endChangeAt: 8,
      endChangeDue: false,
      endChangePassed: false,
    });
  });

  it('takes the starting ends from the setup', () => {
    expect(replay(script(setup({ ends: 1 })), SINGLES).final.ends).toBe(1);
  });

  it('asks for the change when the first side reaches 8 in a game to 15 (21.B.2)', () => {
    expect(replay(log('0'.repeat(7)), SINGLES).final.endChangeDue).toBe(false);
    expect(replay(log('0'.repeat(8)), SINGLES).final).toMatchObject({ endChangeDue: true, endChangePassed: true, ends: 0 });
  });

  it('changes ends on the referee confirmation, with the same server and score (21.B.4)', () => {
    const before = replay(log('0'.repeat(8)), SINGLES).final;
    const { final } = replay(script('0'.repeat(8), endChange()), SINGLES);
    expect(final).toMatchObject({ note: 'end_change', ends: 1, endChangeDue: false });
    expect([final.points, final.server, final.call]).toEqual([before.points, before.server, before.call]);
  });

  it('a missed change stays due and is made when noticed, with no score change (21.B.7)', () => {
    expect(replay(log('0'.repeat(8) + '111'), SINGLES).final.endChangeDue).toBe(true);
    const { final } = replay(script('0'.repeat(8), '111', endChange()), SINGLES);
    expect(final).toMatchObject({ ends: 1, endChangeDue: false, points: [8, 3] });
  });

  it('a technical foul that takes away the end-change point does not undo the change (21.B.6)', () => {
    const { final } = replay(script('0'.repeat(8), endChange(), penalty(0, 'technical_foul'), '0'), SINGLES);
    expect(final).toMatchObject({ points: [8, 0], ends: 1, endChangeDue: false });
  });

  it('a technical foul point that reaches the end-change point asks for the change', () => {
    expect(replay(script('0'.repeat(7), penalty(1, 'technical_foul')), SINGLES).final).toMatchObject({
      points: [8, 0],
      endChangeDue: true,
    });
  });

  it('refuses an end change that is not due', () => {
    expect(replay(script(endChange()), SINGLES).final).toMatchObject({ note: 'refused', ends: 0 });
  });

  it('uses the end-change point of the rules, or none', () => {
    expect(replay(log('00000'), { ...SINGLES, endChangeAt: 5 }).final.endChangeDue).toBe(true);
    const never = replay(log('0'.repeat(14)), { ...SINGLES, endChangeAt: null }).final;
    expect([never.endChangeAt, never.endChangeDue]).toEqual([null, false]);
  });

  it('changes at 4 in a 7-point bad-weather game (15.C.2.d)', () => {
    const weather = rules({ scoring: 'rally', target: 7, bestOf: 1 });
    expect(replay(log('010101'), weather).final.endChangeDue).toBe(false);
    expect(replay(log('0101010'), weather).final.endChangeDue).toBe(true);
  });
});

describe('ends in a best of 3', () => {
  it('has no end change during game 1', () => {
    const { final } = replay(log('0'.repeat(10)), DOUBLES);
    expect([final.endChangeAt, final.endChangeDue]).toEqual([null, false]);
  });

  it('changes ends between games (21.F.2)', () => {
    expect(replay(log(g1), DOUBLES).final.endChangeDue).toBe(true);
    expect(replay(script(g1, endChange()), DOUBLES).final).toMatchObject({ ends: 1, endChangeDue: false });
  });

  it('two missed changes cancel out: the players are back where they should be', () => {
    expect(replay(log(g1 + g2), DOUBLES).final).toMatchObject({ ends: 0, endChangeDue: false });
  });

  it('changes at 6 in the deciding game (21.B.1)', () => {
    const { final } = replay(script(g1, endChange(), g2, endChange(), '000000'), DOUBLES);
    expect(final).toMatchObject({ gameNumber: 3, endChangeAt: 6, endChangeDue: true, ends: 0 });
  });

  it('has no end change in the deciding game when game 1 was forfeited for late arrival (21.B)', () => {
    const { final } = replay(script(gameForfeit(1), g2), DOUBLES);
    expect([final.gameNumber, final.endChangeAt]).toEqual([3, null]);
  });

  it('keeps it when game 1 was forfeited for another reason', () => {
    expect(replay(script(gameForfeit(1, 'other', 'Paddle'), g2), DOUBLES).final.endChangeAt).toBe(6);
  });
});
