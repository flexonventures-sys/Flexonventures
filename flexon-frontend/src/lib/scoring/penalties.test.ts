import { DOUBLES, SINGLES, log, penalty, script, setup } from '../testing/events';

import { replay } from './index';

const at = (i: number) => new Date(Date.UTC(2026, 8, 30, 5, 30, i * 36)).toISOString();
const TW = 'technical_warning';
const TF = 'technical_foul';

/** Side B serves first; B scores 8; side out; A loses twice: B serves 8–0–1 (Case 6-22). */
const toB801 = [setup({ tossWinner: 1, choice: 'serve', firstServer: 1 }), '1'.repeat(8), '0', '1'] as const;

describe('warnings (22.B, 22.C)', () => {
  it('records a verbal warning with no effect on the score or the server', () => {
    const before = replay(log('00'), DOUBLES).final;
    const { final } = replay(script('00', penalty(1, 'verbal', 'Profanity', 1)), DOUBLES);
    expect(final).toMatchObject({ note: 'penalty', points: before.points, server: 0, call: before.call });
    expect(final.penalties).toEqual([
      { side: 1, level: 'verbal', applied: 'verbal', reason: 'Profanity', player: 1, game: 1, at: at(2) },
    ]);
    expect(final.conduct[1]).toEqual({ verbal: 1, technicalWarnings: 0, technicalFouls: 0, gameForfeit: false });
  });

  it('gives a technical warning for a second verbal warning: one verbal warning a match (22.B)', () => {
    const { final } = replay(script(penalty(0, 'verbal'), penalty(0, 'verbal')), DOUBLES);
    expect(final.penalties.map((p) => p.applied)).toEqual(['verbal', TW]);
    expect(final.conduct[0]).toMatchObject({ verbal: 1, technicalWarnings: 1 });
  });

  it('a technical warning changes no score and no server (22.C.1, 22.C.2)', () => {
    const { final } = replay(script('0', penalty(0, TW)), DOUBLES);
    expect(final).toMatchObject({ note: 'penalty', points: [1, 0], server: 0, serverNumber: 2 });
  });

  it('may be assessed before the first serve (22.A)', () => {
    expect(replay(script(penalty(1, TW)), DOUBLES).final.conduct[1].technicalWarnings).toBe(1);
  });
});

describe('technical fouls and the score (22.E)', () => {
  it('takes a point from the offender; the server stays and moves to the position of the new score', () => {
    const { final } = replay(script('000', penalty(0, TF)), SINGLES);
    expect(final).toMatchObject({ note: 'technical_foul', points: [2, 0], server: 0, call: '2–0', serviceCourt: 'right' });
  });

  it('gives the opponent a point when the offender has zero (22.E.1)', () => {
    expect(replay(script('000', penalty(1, TF)), SINGLES).final).toMatchObject({ points: [4, 0], call: '4–0' });
  });

  it('before the first serve: 0–1–2 with the starting server on the right (22.A, 22.E.1)', () => {
    expect(replay(script(penalty(0, TF)), DOUBLES).final).toMatchObject({
      points: [0, 1],
      server: 0,
      servingPlayer: 0,
      serviceCourt: 'right',
      call: '0–1–2',
    });
  });

  it('Case 6-22 scenario one: side out first, then the foul: B1 serves 9–0–1 from the left', () => {
    const before = replay(script(...toB801, '1'), DOUBLES).final;
    expect(before).toMatchObject({ call: '8–0–1', servingPlayer: 0, serviceCourt: 'right' });
    const { final } = replay(script(...toB801, '1', penalty(0, TF, 'Paddle abuse')), DOUBLES);
    expect(final).toMatchObject({ call: '9–0–1', server: 1, servingPlayer: 0, serviceCourt: 'left' });
  });

  it('Case 6-22 scenario two: the foul first, then the side out: B2 serves 9–0–1 from the right', () => {
    const fouled = replay(script(...toB801, penalty(0, TF, 'Extreme profanity')), DOUBLES).final;
    expect(fouled.call).toBe('0–9–2');
    const { final } = replay(script(...toB801, penalty(0, TF, 'Extreme profanity'), '1'), DOUBLES);
    expect(final).toMatchObject({ call: '9–0–1', server: 1, servingPlayer: 1, serviceCourt: 'right' });
  });

  it('ends the game when the adjustment gives a winning score, whoever was serving (22.E.1)', () => {
    const { final } = replay(script('0'.repeat(10), '1', penalty(1, TF)), DOUBLES);
    expect(final).toMatchObject({ gameOver: true, gameEnded: { number: 1, score: [11, 0], winner: 0 }, gameNumber: 2 });
  });

  it('is ignored once the match is over (22.A.2: the tournament director deals with it)', () => {
    const { final } = replay(script('0'.repeat(15), penalty(1, TF)), SINGLES);
    expect(final).toMatchObject({ note: 'ignored', penalties: [], points: [15, 0] });
  });
});

describe('escalation (22.D.7, 22.F.1, 22.I.7)', () => {
  const applied = (...levels: ('verbal' | typeof TW | typeof TF)[]) =>
    replay(script('000', ...levels.map((level) => penalty(0, level))), DOUBLES).final;

  it('a second technical warning is a technical foul (22.D.7)', () => {
    const final = applied(TW, TW);
    expect(final.penalties.map((p) => p.applied)).toEqual([TW, TF]);
    expect(final.points).toEqual([2, 0]);
    expect(final.conduct[0]).toEqual({ verbal: 0, technicalWarnings: 2, technicalFouls: 1, gameForfeit: false });
  });

  it.each([
    ['a technical warning then a technical foul', [TW, TF]],
    ['a technical foul then a technical warning', [TF, TW]],
    ['three technical warnings', [TW, TW, TW]],
  ] as const)('%s forfeit the game (22.F.1)', (_name, levels) => {
    const final = applied(...levels);
    expect(final.penalties.at(-1)?.applied).toBe('game_forfeit');
    expect(final).toMatchObject({
      note: 'game_forfeit',
      games: [[0, 11]],
      gamesWon: [0, 1],
      gameNumber: 2,
      points: [0, 0],
      server: 1,
      matchOver: false,
      forfeits: [{ game: 1, side: 0, cause: 'conduct' }],
    });
    expect(final.conduct[0].gameForfeit).toBe(true);
  });

  it.each([
    ['a second technical foul', [TF, TF]],
    ['a foul after a warning that became a foul', [TW, TW, TF]],
    ['a technical warning after a conduct game forfeit', [TW, TF, TW]],
    ['a technical foul after a conduct game forfeit', [TF, TW, TF]],
  ] as const)('%s forfeits the match (22.I.7)', (_name, levels) => {
    const final = applied(...levels);
    expect(final.penalties.at(-1)?.applied).toBe('match_forfeit');
    expect(final).toMatchObject({
      note: 'match_forfeit',
      matchOver: true,
      winner: 1,
      outcome: 'match_forfeit',
      games: [
        [0, 11],
        [0, 11],
      ],
      gamesWon: [0, 2],
    });
  });

  it('a verbal warning after a conduct game forfeit stays a verbal warning', () => {
    expect(applied(TW, TF, 'verbal').penalties.at(-1)?.applied).toBe('verbal');
  });

  it('a one-game match is forfeited by a conduct game forfeit (22.G.2)', () => {
    const { final } = replay(script(penalty(1, TW), penalty(1, TF)), SINGLES);
    expect(final).toMatchObject({ matchOver: true, winner: 0, outcome: 'match_forfeit', games: [[15, 0]] });
  });
});
