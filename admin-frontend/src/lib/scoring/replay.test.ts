import { DOUBLES, SINGLES, log, rules } from '../testing/events';

import { applyEvent, firstServerOfGame, gamesNeeded, initialState, replay, undo } from './index';

describe('replay: start of a match', () => {
  it('opens side-out doubles at 0–0–2 with side A serving from the right', () => {
    const { initial, states, final } = replay([], DOUBLES);
    expect(states).toEqual([]);
    expect(final).toEqual(initial);
    expect(initial).toEqual({
      points: [0, 0],
      gamesWon: [0, 0],
      games: [],
      gameNumber: 1,
      server: 0,
      serverNumber: 2,
      serviceCourt: 'right',
      call: '0–0–2',
      sideOuts: [0, 0],
      gameOver: false,
      gameEnded: null,
      matchOver: false,
      winner: null,
      timeouts: [],
      timeoutsLeft: [2, 2],
      counted: 0,
      note: null,
      gameFirstServer: 0,
      startingServers: [0, 0],
      servingPlayer: 0,
      receivingPlayer: 0,
      courtSides: [
        ['right', 'left'],
        ['right', 'left'],
      ],
      offCourt: [[], []],
      setup: null,
      ends: 0,
      endChangeAt: null,
      endChangeDue: false,
      endChangePassed: false,
      gameRallies: 0,
      timeoutsUsed: {
        standard: [0, 0],
        medical: [0, 0],
        referee: [0, 0],
        equipment: [0, 0],
        end_change: [0, 0],
        between_games: [0, 0],
      },
      medicalTimeoutsLeft: [
        [1, 1],
        [1, 1],
      ],
      activeTimeout: null,
      penalties: [],
      conduct: [
        { verbal: 0, technicalWarnings: 0, technicalFouls: 0, gameForfeit: false },
        { verbal: 0, technicalWarnings: 0, technicalFouls: 0, gameForfeit: false },
      ],
      forfeits: [],
      outcome: null,
      outcomeReason: null,
    });
  });

  it('opens rally singles at 0–0 on server 1', () => {
    const { initial } = replay([], SINGLES);
    expect(initial.call).toBe('0–0');
    expect(initial.serverNumber).toBe(1);
  });

  it('lets side B serve first when the referee chose it', () => {
    const { initial } = replay([], DOUBLES, { firstServer: 1 });
    expect(initial.server).toBe(1);
    expect(initial.call).toBe('0–0–2');
  });
});

describe('replay: who serves first in later games', () => {
  it('alternates A, B, A when side A served first', () => {
    const afterGame1 = replay(log('0'.repeat(11)), DOUBLES).final;
    expect(afterGame1.server).toBe(1);
    // Game 2: B serves 0–0–2, A wins the rally (side out), then A scores 11.
    // Level it instead: B holds serve for 11 points.
    const afterGame2 = replay(log('0'.repeat(11) + '1'.repeat(11)), DOUBLES).final;
    expect(afterGame2.gamesWon).toEqual([1, 1]);
    expect(afterGame2.server).toBe(0);
    expect(afterGame2.gameNumber).toBe(3);
  });

  it('alternates B, A, B when side B served first', () => {
    const opts = { firstServer: 1 } as const;
    const afterGame1 = replay(log('1'.repeat(11)), DOUBLES, opts).final;
    expect(afterGame1.games).toEqual([[0, 11]]);
    expect(afterGame1.server).toBe(0);
    expect(afterGame1.call).toBe('0–0–2');
    const afterGame2 = replay(log('1'.repeat(11) + '0'.repeat(11)), DOUBLES, opts).final;
    expect(afterGame2.gamesWon).toEqual([1, 1]);
    expect(afterGame2.server).toBe(1);
  });
});

describe('replay: end of a game', () => {
  const rally11 = rules({ scoring: 'rally', target: 11, bestOf: 3, format: 'singles' });

  it('does not end a game at 11–10', () => {
    const { final } = replay(log('01'.repeat(10) + '0'), rally11);
    expect(final.points).toEqual([11, 10]);
    expect(final.gameOver).toBe(false);
    expect(final.games).toEqual([]);
  });

  it('ends it at 12–10 and reports the game that ended', () => {
    const { final } = replay(log('01'.repeat(10) + '00'), rally11);
    expect(final.games).toEqual([[12, 10]]);
    expect(final.gameOver).toBe(true);
    expect(final.gameEnded).toEqual({ number: 1, score: [12, 10], winner: 0 });
    expect(final.points).toEqual([0, 0]);
    expect(final.gameNumber).toBe(2);
    expect(final.matchOver).toBe(false);
  });

  it('clears the game-ended flag on the next rally', () => {
    const { final } = replay(log('01'.repeat(10) + '00' + '1'), rally11);
    expect(final.gameOver).toBe(false);
    expect(final.gameEnded).toBeNull();
  });

  it('runs past the target with no cap: 20–20 becomes 22–20', () => {
    const { final } = replay(log('01'.repeat(20) + '11'), rally11);
    expect(final.games).toEqual([[20, 22]]);
  });

  it('ends at 11–10 when the category plays win by 1', () => {
    const { final } = replay(log('01'.repeat(10) + '0'), { ...rally11, winBy: 1 });
    expect(final.games).toEqual([[11, 10]]);
  });
});

describe('replay: end of a match', () => {
  it('keeps the last game score, the winner and the game number', () => {
    const { final } = replay(log('0'.repeat(15)), SINGLES);
    expect(final.matchOver).toBe(true);
    expect(final.gameOver).toBe(true);
    expect(final.winner).toBe(0);
    expect(final.points).toEqual([15, 0]);
    expect(final.gameNumber).toBe(1);
    expect(final.call).toBe('Final');
  });

  it('ignores rallies after the end and says so', () => {
    const { final } = replay(log('0'.repeat(15) + '1'), SINGLES);
    expect(final.note).toBe('ignored');
    expect(final.counted).toBe(15);
    expect(final.points).toEqual([15, 0]);
    expect(final.winner).toBe(0);
  });

  it('needs three games in a best of 5', () => {
    const bo5 = rules({ scoring: 'rally', target: 11, bestOf: 5, format: 'singles' });
    expect(replay(log('0'.repeat(22)), bo5).final.matchOver).toBe(false);
    const done = replay(log('0'.repeat(33)), bo5).final;
    expect(done.matchOver).toBe(true);
    expect(done.gamesWon).toEqual([3, 0]);
  });
});

describe('replay: side-outs won', () => {
  it('counts the first-server exception and the second server to side-out', () => {
    // B takes the serve at once (first-server exception), scores 2, A wins two
    // rallies (second server, then side out) and scores.
    const { states } = replay(log('111000'), DOUBLES);
    expect(states.map((s) => s.sideOuts)).toEqual([
      [0, 1],
      [0, 1],
      [0, 1],
      [0, 1],
      [1, 1],
      [1, 1],
    ]);
  });

  it('counts a receiver point under rally scoring as a side-out', () => {
    const { final } = replay(log('0110'), rules({ scoring: 'rally', target: 21 }));
    expect(final.sideOuts).toEqual([1, 1]);
  });
});

describe('replay: which court the server serves from', () => {
  const courts = (script: string, r = DOUBLES) =>
    replay(log(script), r).states.map((s) => s.serviceCourt);

  it('singles, rally scoring: right on an even server score, left on an odd one', () => {
    expect(courts('011000', SINGLES)).toEqual(['left', 'left', 'right', 'right', 'left', 'right']);
  });

  it('singles, side-out scoring: follows the parity of the new server after a side-out', () => {
    const r = rules({ format: 'singles', bestOf: 1 });
    expect(courts('110001', r)).toEqual(['right', 'left', 'right', 'left', 'right', 'left']);
  });

  it('doubles, side-out scoring: right after a side-out, swaps on each point, partner serves from the other side', () => {
    expect(courts('111000')).toEqual(['right', 'left', 'right', 'left', 'right', 'left']);
  });

  it('doubles, rally scoring: right after a side out, swapping on each point (14.A.4; the prototype used parity, D-E15)', () => {
    expect(courts('0110', rules({ scoring: 'rally', target: 21 }))).toEqual([
      'left',
      'right',
      'left',
      'right',
    ]);
  });

  it('goes back to the right court when a new game starts', () => {
    expect(replay(log('0'.repeat(11)), DOUBLES).final.serviceCourt).toBe('right');
  });
});

describe('replay: timeouts', () => {
  it('logs a timeout with its side, game and length and changes nothing else', () => {
    const { final } = replay(log('00a'), DOUBLES);
    expect(final.timeouts).toEqual([
      { side: 0, at: '2026-09-30T05:31:12.000Z', game: 1, seconds: 60, kind: 'standard', player: null },
    ]);
    expect(final.timeoutsLeft).toEqual([1, 2]);
    expect(final.note).toBe('timeout');
    expect(final.points).toEqual([2, 0]);
    expect(final.call).toBe('2–0–2');
    expect(final.counted).toBe(2);
  });

  it('refuses a third timeout by one side in a game', () => {
    const { final } = replay(log('aab a'), DOUBLES);
    expect(final.note).toBe('timeout_refused');
    expect(final.timeouts.map((t) => t.side)).toEqual([0, 0, 1]);
    expect(final.timeoutsLeft).toEqual([0, 1]);
  });

  it('gives both sides their timeouts back in the next game', () => {
    const { final } = replay(log('aa' + '0'.repeat(11) + 'a'), DOUBLES);
    expect(final.timeoutsLeft).toEqual([1, 2]);
    expect(final.timeouts[2]).toMatchObject({ side: 0, game: 2 });
  });

  it('uses the allowance and length from the rules', () => {
    const { final } = replay(log('bb'), rules({ timeoutsPerGame: 1, timeoutSeconds: 90 }));
    expect(final.timeouts).toEqual([
      { side: 1, at: '2026-09-30T05:30:00.000Z', game: 1, seconds: 90, kind: 'standard', player: null },
    ]);
    expect(final.note).toBe('timeout_refused');
  });

  it('ignores a timeout after the match is over', () => {
    const { final } = replay(log('0'.repeat(15) + 'b'), SINGLES);
    expect(final.note).toBe('ignored');
    expect(final.timeouts).toEqual([]);
  });

  it('keeps the game-ended flag off after a timeout between games', () => {
    const { final } = replay(log('0'.repeat(11) + 'b'), DOUBLES);
    expect(final.gameOver).toBe(false);
    expect(final.gamesWon).toEqual([1, 0]);
  });
});

describe('undo', () => {
  it('removes the last rally', () => {
    expect(undo(log('010'))).toEqual(log('01'));
  });

  it('leaves an empty log empty', () => {
    expect(undo([])).toEqual([]);
  });

  it('does not change the log it was given', () => {
    const events = log('01');
    undo(events);
    expect(events).toHaveLength(2);
  });

  it('across a game boundary restores the previous game at 10–0–2', () => {
    const { final } = replay(undo(log('0'.repeat(11))), DOUBLES);
    expect(final.points).toEqual([10, 0]);
    expect(final.gamesWon).toEqual([0, 0]);
    expect(final.games).toEqual([]);
    expect(final.server).toBe(0);
    expect(final.call).toBe('10–0–2');
  });

  it('across the match boundary reopens the match at 10–0–1 in game 2', () => {
    // Game 1 to A 11–0; game 2: B serves, A wins the rally (side out), A scores 11.
    const won = log('0'.repeat(11) + '0' + '0'.repeat(11));
    expect(replay(won, DOUBLES).final.matchOver).toBe(true);

    const { final } = replay(undo(won), DOUBLES);
    expect(final.matchOver).toBe(false);
    expect(final.winner).toBeNull();
    expect(final.points).toEqual([10, 0]);
    expect(final.gamesWon).toEqual([1, 0]);
    expect(final.call).toBe('10–0–1');
  });
});

describe('the pieces of the fold, used on their own', () => {
  it('firstServerOfGame gives side A game 1 and side B game 2 unless the referee chose otherwise', () => {
    expect([0, 1, 2].map((game) => firstServerOfGame(game))).toEqual([0, 1, 0]);
    expect([0, 1, 2].map((game) => firstServerOfGame(game, { firstServer: 1 }))).toEqual([1, 0, 1]);
  });

  it('initialState with no options has side A serving', () => {
    expect(initialState(DOUBLES)).toEqual(replay([], DOUBLES).initial);
    expect(initialState(DOUBLES).server).toBe(0);
  });

  it('applyEvent with no options opens game 2 with side B serving', () => {
    const events = log('0'.repeat(11));
    const state = events.reduce((s, e) => applyEvent(s, e, DOUBLES), initialState(DOUBLES));
    expect(state).toMatchObject({ gameNumber: 2, server: 1, call: '0–0–2' });
  });

  it('gamesNeeded is 1, 2 and 3 for one game, best of 3 and best of 5', () => {
    expect([1, 3, 5].map((bestOf) => gamesNeeded({ bestOf }))).toEqual([1, 2, 3]);
  });
});
