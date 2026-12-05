import { DOUBLES, SINGLES, gameSetup, log, rules, script, setup } from '../testing/events';

import { replay } from './index';

const RALLY_DOUBLES = rules({ scoring: 'rally', target: 21 });

describe('toss and starting servers (17.C.4, 17.C.5)', () => {
  it('names the serving and receiving players and where everyone stands before any setup', () => {
    const { initial } = replay([], DOUBLES);
    expect(initial).toMatchObject({
      startingServers: [0, 0],
      servingPlayer: 0,
      receivingPlayer: 0,
      courtSides: [
        ['right', 'left'],
        ['right', 'left'],
      ],
      offCourt: [[], []],
      setup: null,
      gameFirstServer: 0,
    });
  });

  it('has one player a side in singles', () => {
    expect(replay([], SINGLES).initial.courtSides).toEqual([['right'], ['right']]);
  });

  it('records the toss and gives the serve, the ends and the starting servers it names', () => {
    const { final } = replay(
      script(setup({ tossWinner: 1, choice: 'receive', firstServer: 0, ends: 1, startingServers: [1, 0] })),
      DOUBLES,
    );
    expect(final).toMatchObject({
      note: 'setup',
      setup: { tossWinner: 1, choice: 'receive' },
      server: 0,
      gameFirstServer: 0,
      serverNumber: 2,
      call: '0–0–2',
      ends: 1,
      startingServers: [1, 0],
      servingPlayer: 1,
      receivingPlayer: 0,
      courtSides: [
        ['left', 'right'],
        ['right', 'left'],
      ],
    });
  });

  it('wins over the firstServer option', () => {
    const { final } = replay(script(setup({ tossWinner: 1, choice: 'serve', firstServer: 1 })), DOUBLES, {
      firstServer: 0,
    });
    expect(final.server).toBe(1);
  });

  it('may be corrected by a second setup before the first rally', () => {
    const { final } = replay(script(setup(), setup({ tossWinner: 1, choice: 'serve', firstServer: 1 })), DOUBLES);
    expect(final).toMatchObject({ note: 'setup', server: 1 });
  });

  it('is refused once a rally has been played', () => {
    const before = replay(log('0'), DOUBLES).final;
    const { final } = replay(script('0', setup({ firstServer: 1, tossWinner: 1 })), DOUBLES);
    expect(final).toEqual({ ...before, note: 'refused' });
  });

  it.each([
    ['serve', 1, 0],
    ['receive', 0, 0],
  ] as const)('is refused when the choice "%s" contradicts the first server', (choice, tossWinner, firstServer) => {
    expect(replay(script(setup({ choice, tossWinner, firstServer })), DOUBLES).final.note).toBe('refused');
  });

  it.each(['end', 'defer'] as const)('leaves the first server open after the choice "%s"', (choice) => {
    expect(replay(script(setup({ choice, tossWinner: 0, firstServer: 1 })), DOUBLES).final.server).toBe(1);
  });

  it('passes the first serve of the next game to the other side (21.F.2)', () => {
    const { final } = replay(script(setup({ tossWinner: 1, firstServer: 1 }), '1'.repeat(11)), DOUBLES);
    expect(final).toMatchObject({ gameNumber: 2, server: 0, gameFirstServer: 0, servingPlayer: 0 });
  });
});

describe('positions follow the score and the starting server (5.B.3)', () => {
  const states = replay(script(setup({ startingServers: [0, 1] }), '01100'), DOUBLES).states.slice(1);
  const view = (i: number) => {
    const s = states[i];
    return s && [s.server, s.serverNumber, s.servingPlayer, s.serviceCourt, s.receivingPlayer, s.courtSides];
  };

  it('A scores: the starting server moves to the left and serves to the left court', () => {
    expect(view(0)).toEqual([0, 2, 0, 'left', 0, [['left', 'right'], ['left', 'right']]]);
  });

  it('first-server exception: side out to B, whose starting server is on the right at 0', () => {
    expect(view(1)).toEqual([1, 1, 1, 'right', 1, [['left', 'right'], ['left', 'right']]]);
  });

  it('B scores: B1 moves left and serves to A0 on the left', () => {
    expect(view(2)).toEqual([1, 1, 1, 'left', 0, [['left', 'right'], ['right', 'left']]]);
  });

  it('second server: B0 serves from where they stand (5.B.6)', () => {
    expect(view(3)).toEqual([1, 2, 0, 'right', 1, [['left', 'right'], ['right', 'left']]]);
  });

  it('side out to A at 1: the player on the right, A1, is the first server (5.B.2)', () => {
    expect(view(4)).toEqual([0, 1, 1, 'right', 0, [['left', 'right'], ['right', 'left']]]);
  });

  it('singles: the server stands by their own score and the receiver where the serve goes (5.A.1)', () => {
    const { states } = replay(log('011'), SINGLES);
    expect(states.map((s) => s.courtSides)).toEqual([
      [['left'], ['left']],
      [['left'], ['left']],
      [['right'], ['right']],
    ]);
    expect(states.every((s) => s.servingPlayer === 0 && s.receivingPlayer === 0)).toBe(true);
  });
});

describe('rally scoring in doubles (14.A.4)', () => {
  it('after a side out the player on the right for the new score serves, from the right', () => {
    const { states } = replay(log('0110'), RALLY_DOUBLES);
    expect(states.map((s) => [s.servingPlayer, s.serviceCourt])).toEqual([
      [0, 'left'],
      [1, 'right'],
      [1, 'left'],
      [0, 'right'],
    ]);
  });
});

describe('changing the starting server between games (21.F.3, Case 3-24)', () => {
  it('keeps the starting servers into the next game unless they are changed', () => {
    const { final } = replay(script(setup({ startingServers: [1, 1] }), '0'.repeat(11)), DOUBLES);
    expect(final).toMatchObject({ gameNumber: 2, server: 1, servingPlayer: 1, startingServers: [1, 1] });
  });

  it('takes a new starting server for the coming game', () => {
    const { final } = replay(script('0'.repeat(11), gameSetup(0, 1)), DOUBLES);
    expect(final).toMatchObject({
      note: 'game_setup',
      startingServers: [0, 1],
      servingPlayer: 1,
      courtSides: [
        ['right', 'left'],
        ['left', 'right'],
      ],
    });
  });

  it('is refused once a rally of the game has been played', () => {
    const before = replay(log('0'.repeat(11) + '1'), DOUBLES).final;
    const { final } = replay(script('0'.repeat(11), '1', gameSetup(1, 1)), DOUBLES);
    expect(final).toEqual({ ...before, note: 'refused' });
  });
});
