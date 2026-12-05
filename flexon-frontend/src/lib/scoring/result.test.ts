import { DOUBLES, SINGLES, log, rules } from '../testing/events';

import { replay, resultFromGames, resultOf, scoreCall, summary, walkoverResult } from './index';

describe('scoreCall', () => {
  it('puts the server first and adds the server number in side-out doubles', () => {
    const state = { points: [6, 4] as [number, number], server: 1 as const, serverNumber: 2 as const, matchOver: false };
    expect(scoreCall(state, DOUBLES)).toBe('4–6–2');
  });

  it('is two parts under rally scoring, in doubles too', () => {
    const state = { points: [7, 4] as [number, number], server: 0 as const, serverNumber: 1 as const, matchOver: false };
    expect(scoreCall(state, SINGLES)).toBe('7–4');
    expect(scoreCall(state, rules({ scoring: 'rally' }))).toBe('7–4');
  });

  it('is two parts in side-out singles', () => {
    const state = { points: [2, 1] as [number, number], server: 1 as const, serverNumber: 1 as const, matchOver: false };
    expect(scoreCall(state, rules({ format: 'singles' }))).toBe('1–2');
  });

  it('is "Final" once the match is over', () => {
    const state = { points: [11, 8] as [number, number], server: 0 as const, serverNumber: 1 as const, matchOver: true };
    expect(scoreCall(state, DOUBLES)).toBe('Final');
  });
});

describe('resultOf', () => {
  it('is null while the match is live', () => {
    expect(resultOf(replay(log('000'), DOUBLES).final)).toBeNull();
  });

  it('gives the winner, the games and the games won of a finished match', () => {
    const { final } = replay(log('0'.repeat(15)), SINGLES);
    expect(resultOf(final)).toEqual({
      winner: 0,
      games: [[15, 0]],
      gamesWon: [1, 0],
      walkover: false,
      outcome: 'played',
      reason: null,
    });
  });
});

describe('walkoverResult (C-27)', () => {
  it('gives side B straight games to 11 at nil in a best of 3', () => {
    expect(walkoverResult(1, DOUBLES)).toEqual({
      winner: 1,
      games: [
        [0, 11],
        [0, 11],
      ],
      gamesWon: [0, 2],
      walkover: true,
      outcome: 'walkover',
      reason: null,
    });
  });

  it('gives one game to 15 at nil in one-game singles, not the prototype 11–0, 11–0', () => {
    expect(walkoverResult(0, SINGLES)).toEqual({
      winner: 0,
      games: [[15, 0]],
      gamesWon: [1, 0],
      walkover: true,
      outcome: 'walkover',
      reason: null,
    });
  });

  it('gives three games in a best of 5 to 21', () => {
    const result = walkoverResult(0, rules({ target: 21, bestOf: 5 }));
    expect(result.games).toEqual([
      [21, 0],
      [21, 0],
      [21, 0],
    ]);
    expect(result.gamesWon).toEqual([3, 0]);
  });
});

describe('summary', () => {
  const names: [string, string] = ['Sen / Mehta', 'Rao / Nair'];

  it('names the winner, the games and each game score', () => {
    const result = { winner: 0 as const, games: [[11, 5], [11, 8]] as [number, number][], gamesWon: [2, 0] as [number, number] };
    expect(summary(result, names)).toBe('Sen / Mehta won 2–0, 11–5, 11–8');
  });

  it('writes every score from the winner side when side B wins', () => {
    const result = {
      winner: 1 as const,
      games: [[11, 5], [8, 11], [9, 11]] as [number, number][],
      gamesWon: [1, 2] as [number, number],
    };
    expect(summary(result, names)).toBe('Rao / Nair won 2–1, 5–11, 11–8, 11–9');
  });

  it('says walkover instead of scores', () => {
    expect(summary(walkoverResult(1, DOUBLES), names)).toBe('Rao / Nair won by walkover');
  });

  it('reads a finished replay state directly', () => {
    const { final } = replay(log('1'.repeat(16)), SINGLES);
    // B takes the serve on rally 1 and scores every rally: 0–15 after 15 rallies.
    expect(summary(final, ['Malhotra', 'Iyer'])).toBe('Iyer won 1–0, 15–0');
  });

  it('is null while the match is live', () => {
    expect(summary(replay(log('01'), SINGLES).final, names)).toBeNull();
  });
});

describe('resultFromGames: a corrected result from its game scores (audit question 5)', () => {
  it('builds the result of a best of 3 won 2–1', () => {
    expect(resultFromGames([[11, 5], [9, 11], [12, 10]], DOUBLES)).toEqual({
      ok: true,
      result: { winner: 0, games: [[11, 5], [9, 11], [12, 10]], gamesWon: [2, 1], walkover: false, outcome: 'played', reason: null },
    });
  });

  it('builds the result of one game to 15 won by side B', () => {
    expect(resultFromGames([[13, 15]], SINGLES)).toEqual({
      ok: true,
      result: { winner: 1, games: [[13, 15]], gamesWon: [0, 1], walkover: false, outcome: 'played', reason: null },
    });
  });

  it('accepts any score a game can end on: at the target, or two clear past it', () => {
    const ok = (score: [number, number]) => resultFromGames([score], rules({ bestOf: 1 })).ok;
    expect(ok([11, 0])).toBe(true);
    expect(ok([11, 9])).toBe(true);
    expect(ok([12, 10])).toBe(true);
    expect(ok([18, 20])).toBe(true);
  });

  const impossible: [[number, number], string][] = [
    [[11, 10], 'the lead is 1'],
    [[9, 7], 'nobody reached 11'],
    [[13, 10], 'the game was over at 12–10'],
    [[15, 9], 'the game was over at 11–9'],
    [[11, 11], 'level'],
  ];
  it.each(impossible)('refuses %j as a game score: %s', (score, _why) => {
    expect(resultFromGames([score], rules({ bestOf: 1 }))).toEqual({
      ok: false,
      code: 'not_a_final_score',
      game: 1,
    });
  });

  it('names the game that is wrong', () => {
    expect(resultFromGames([[11, 5], [11, 10]], DOUBLES)).toEqual({ ok: false, code: 'not_a_final_score', game: 2 });
  });

  it('refuses a game after the match was won', () => {
    expect(resultFromGames([[11, 5], [11, 8], [11, 3]], DOUBLES)).toEqual({
      ok: false,
      code: 'game_after_match_end',
      game: 3,
    });
  });

  it('refuses a list that leaves the match unfinished', () => {
    const unfinished = { ok: false, code: 'match_not_finished', game: null };
    expect(resultFromGames([[11, 5], [5, 11]], DOUBLES)).toEqual(unfinished);
    expect(resultFromGames([], DOUBLES)).toEqual(unfinished);
  });

  it('follows the category rules: 11–10 ends a game played win by 1, 12–11 cannot happen', () => {
    const winBy1 = rules({ bestOf: 1, winBy: 1 });
    expect(resultFromGames([[11, 10]], winBy1).ok).toBe(true);
    expect(resultFromGames([[12, 11]], winBy1).ok).toBe(false);
  });

  it('agrees with replay: every finished match it plays is accepted as it stands', () => {
    const final = replay(log('0'.repeat(11) + '1'.repeat(12) + '0'.repeat(13)), DOUBLES).final;
    expect(final.matchOver).toBe(true);
    expect(resultFromGames(final.games, DOUBLES)).toEqual({ ok: true, result: resultOf(final) });
  });
});
