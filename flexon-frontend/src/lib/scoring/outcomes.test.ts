import { DOUBLES, SINGLES, gameForfeit, log, matchForfeit, retire, rules, script } from '../testing/events';

import { replay, resultOf, summary, walkoverResult, withdrawalResult } from './index';

const g1 = '0'.repeat(11);
const NAMES = ['Sen / Mehta', 'Das / Roy'] as const;

describe('retirement (23.A.4)', () => {
  it('keeps finished games, gives the opponent a winning score in the game in progress and 11–0 in games not played', () => {
    // Game 1 to A 11–0. Game 2: B serves first and scores 7, side out, A scores 3; then B retires.
    const { final } = replay(script(g1, '1111111', '0', '000', retire(1, { reason: 'Hamstring' })), DOUBLES);
    expect(final).toMatchObject({
      note: 'retired',
      matchOver: true,
      winner: 0,
      outcome: 'retired',
      outcomeReason: 'Hamstring',
      games: [
        [11, 0],
        [11, 7],
      ],
      gamesWon: [2, 0],
      call: 'Final',
    });
  });

  it('writes the games not played at the target to nil', () => {
    const { final } = replay(script(g1, '00', retire(0)), DOUBLES);
    expect(final.games).toEqual([
      [11, 0],
      [1, 11],
      [0, 11],
    ]);
    expect([final.winner, final.gamesWon]).toEqual([1, [1, 2]]);
  });

  it('needs a two-point lead for the opponent past the target: 12–10 at 10–10', () => {
    const tenAll = '01'.repeat(10);
    const { final } = replay(script(tenAll, retire(1)), rules({ scoring: 'rally', target: 11, bestOf: 1, format: 'singles' }));
    expect(final.games).toEqual([[12, 10]]);
  });

  it('before the first serve gives every game at nil', () => {
    expect(replay(script(retire(0)), DOUBLES).final.games).toEqual([
      [0, 11],
      [0, 11],
    ]);
  });

  it('lets the partner play on alone; the retired player is off court (21.C.9, CD 17)', () => {
    const { final } = replay(script('00', retire(0, { player: 1, partnerContinues: true }), '0'), DOUBLES);
    expect(final).toMatchObject({ matchOver: false, offCourt: [[1], []], points: [3, 0] });
    expect(replay(script(retire(0, { player: 1, partnerContinues: true })), DOUBLES).final.note).toBe('player_retired');
  });

  it('ends the match when the partner left on court retires too', () => {
    const { final } = replay(
      script(retire(0, { player: 1, partnerContinues: true }), retire(0, { player: 0, partnerContinues: true })),
      DOUBLES,
    );
    expect(final).toMatchObject({ matchOver: true, winner: 1, outcome: 'retired', offCourt: [[1], []] });
  });

  it('treats "partner continues" in singles, or without a player, as a retirement of the side', () => {
    expect(replay(script(retire(1, { partnerContinues: true })), SINGLES).final.outcome).toBe('retired');
    expect(replay(script(retire(1, { partnerContinues: true })), DOUBLES).final.outcome).toBe('retired');
  });

  it('ignores rallies after the retirement', () => {
    expect(replay(script(retire(1), '1'), DOUBLES).final).toMatchObject({ note: 'ignored', winner: 0 });
  });
});

describe('game forfeit (22.F, 22.H) and match forfeit (22.I, 22.K)', () => {
  it('a game forfeit for late arrival writes game 1 at 11–0 and play goes on in game 2 (18.F.1, 22.G.1)', () => {
    const { final } = replay(script(gameForfeit(0)), DOUBLES);
    expect(final).toMatchObject({
      note: 'game_forfeit',
      games: [[0, 11]],
      gameNumber: 2,
      server: 1,
      gameFirstServer: 1,
      matchOver: false,
      forfeits: [{ game: 1, side: 0, cause: 'late_arrival', reason: 'Not at court 10 minutes after the call' }],
    });
  });

  it('drops the points of the game in progress and keeps the games before it', () => {
    const { final } = replay(script(g1, '1111', gameForfeit(0, 'other', 'Refused to play on')), DOUBLES);
    expect(final).toMatchObject({ games: [[11, 0], [0, 11]], gameNumber: 3, points: [0, 0] });
  });

  it('a game forfeit that decides a best of 3 ends the match as a game forfeit', () => {
    const { final } = replay(script(g1, gameForfeit(1, 'other', 'Refused to play on')), DOUBLES);
    expect(final).toMatchObject({ matchOver: true, winner: 0, outcome: 'game_forfeit', outcomeReason: 'Refused to play on' });
  });

  it('is a match forfeit in a one-game match (18.F.1, 22.G.2)', () => {
    expect(replay(script(gameForfeit(1)), SINGLES).final).toMatchObject({
      matchOver: true,
      outcome: 'match_forfeit',
      games: [[15, 0]],
    });
  });

  it('a match forfeit writes every game of the match at the target to nil (22.K)', () => {
    const { final } = replay(script('1'.repeat(11), '000', matchForfeit(1, 'equipment', 'Paddle not approved')), DOUBLES);
    expect(final).toMatchObject({
      note: 'match_forfeit',
      matchOver: true,
      winner: 0,
      outcome: 'match_forfeit',
      outcomeReason: 'Paddle not approved',
      games: [
        [11, 0],
        [11, 0],
      ],
      gamesWon: [2, 0],
      points: [11, 0],
    });
  });

  it('the late-arrival sequence: game forfeit at 10 minutes, match forfeit at 15 (18.F.1, 18.F.2)', () => {
    const { final } = replay(script(gameForfeit(1), matchForfeit(1)), DOUBLES);
    expect(final).toMatchObject({ winner: 0, outcome: 'match_forfeit', games: [[11, 0], [11, 0]] });
  });
});

describe('the result of a match decided off the scoreboard', () => {
  it('resultOf says how the match was decided', () => {
    expect(resultOf(replay(log('0'.repeat(15)), SINGLES).final)).toEqual({
      winner: 0,
      games: [[15, 0]],
      gamesWon: [1, 0],
      walkover: false,
      outcome: 'played',
      reason: null,
    });
    expect(resultOf(replay(script('000', retire(1)), SINGLES).final)).toMatchObject({
      outcome: 'retired',
      reason: 'Injury',
      walkover: false,
    });
  });

  it('a walkover is flagged as such', () => {
    expect(walkoverResult(0, SINGLES)).toMatchObject({ outcome: 'walkover', walkover: true });
  });

  it('a withdrawal writes every game of the match not played at 0–0 (23.B.4)', () => {
    expect(withdrawalResult(1, DOUBLES, 'Left the event')).toEqual({
      winner: 1,
      games: [
        [0, 0],
        [0, 0],
      ],
      gamesWon: [0, 0],
      walkover: true,
      outcome: 'withdrawn',
      reason: 'Left the event',
    });
  });

  it('summary names the outcome', () => {
    const retired = resultOf(replay(script(g1, '0', retire(1)), DOUBLES).final);
    expect(retired && summary(retired, NAMES)).toBe('Sen / Mehta won 2–0, 11–0, 11–0, Das / Roy retired');
    const forfeit = resultOf(replay(script(matchForfeit(1)), DOUBLES).final);
    expect(forfeit && summary(forfeit, NAMES)).toBe('Sen / Mehta won by forfeit');
    expect(summary(withdrawalResult(0, DOUBLES, 'Left'), NAMES)).toBe('Sen / Mehta won, Das / Roy withdrew');
    expect(summary(walkoverResult(1, DOUBLES), NAMES)).toBe('Das / Roy won by walkover');
  });
});

describe('resultOf a bare finished state', () => {
  it('reads a state with no outcome as played', () => {
    expect(resultOf({ winner: 1, games: [[3, 11]], gamesWon: [0, 1] })).toMatchObject({ outcome: 'played', reason: null });
  });
});
