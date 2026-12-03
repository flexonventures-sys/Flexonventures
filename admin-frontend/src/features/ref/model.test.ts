import type { MatchEvent, PenaltyLevel, Side } from '@/contract/rules';
import { applyEvent, defaultRules, replay } from '@/lib/scoring';

import { clockText, earlierGames, penaltyEffect, phaseOf, resultLine, servingText, timeoutClock } from './model';

const doubles = defaultRules('doubles');
const singles = defaultRules('singles');
const AT = '2026-10-24T06:40:00.000Z';
const rally = (winner: Side, i: number): MatchEvent => ({ type: 'rally', winner, clientId: `c${i}`, seq: i, at: AT });
const log = (winners: string, offset = 0) => [...winners].map((w, i) => rally(w === '1' ? 1 : 0, i + offset));

describe('timeoutClock', () => {
  const start = Date.parse(AT);
  it('counts down, warns at 15 seconds and says time in at the end', () => {
    expect(timeoutClock({ at: AT, seconds: 60 }, start + 10_000)).toEqual({ seconds: 50, phase: 'running' });
    expect(timeoutClock({ at: AT, seconds: 60 }, start + 45_000)).toEqual({ seconds: 15, phase: 'warning' });
    expect(timeoutClock({ at: AT, seconds: 60 }, start + 61_000)).toEqual({ seconds: 0, phase: 'time_in' });
  });
  it('counts up when the referee decides the length', () => {
    expect(timeoutClock({ at: AT, seconds: null }, start + 75_000)).toEqual({ seconds: 75, phase: 'open' });
    expect(clockText(75)).toBe('1:15');
  });
});

describe('penaltyEffect', () => {
  // `after` stands for the rally queue's preview of the tap (the engine's step on the state on screen).
  const effect = (events: MatchEvent[], side: Side, level: PenaltyLevel) => {
    const score = replay(events, doubles).final;
    const after = applyEvent(score, { type: 'penalty', side, level, reason: 'Delay of game', clientId: 'preview', seq: 0, at: AT }, doubles);
    return penaltyEffect(score, after, level);
  };
  it('says a second technical warning becomes a technical foul', () => {
    const events: MatchEvent[] = [...log('0000'), { type: 'penalty', side: 1, level: 'technical_warning', reason: 'Delay of game', clientId: 'p1', seq: 10, at: AT }];
    expect(effect(events, 0, 'technical_warning').applied).toBe('technical_warning');
    expect(effect(events, 1, 'technical_warning').applied).toBe('technical_foul');
  });
  it('gives the opponent a point for a technical foul at zero', () => {
    const preview = effect([], 1, 'technical_foul');
    expect(preview.changesScore).toBe(true);
    expect(preview.call).toBe('1–0–2');
  });
  it('a verbal warning leaves the score', () => {
    expect(effect([], 0, 'verbal').changesScore).toBe(false);
  });
});

describe('phases and labels', () => {
  it('asks for an end change at 6 in the deciding game', () => {
    // Game 1 to A 11–0, game 2 to B 11–0 (side-out: B must win the serve first).
    const g1 = log('00000000000');
    const g2 = log('1' + '1'.repeat(11), 11);
    const deciding = replay([...g1, ...g2], doubles).final;
    expect(deciding.gameNumber).toBe(3);
    const e = [...g1, ...g2];
    let s = replay(e, doubles).final;
    let i = 100;
    while (Math.max(...s.points) < 6) {
      e.push(rally(s.server, i++));
      s = replay(e, doubles).final;
    }
    expect(phaseOf(s)).toBe('end_change');
  });

  it('names serving and receiving, and the result of a one-game match', () => {
    const events = log('0'.repeat(15));
    const score = replay(events, singles).final;
    expect(score.matchOver).toBe(true);
    expect(resultLine(score, singles, ['Das', 'Kumar'])).toBe('Das won 15–0');
    expect(servingText(replay([], doubles).final, doubles, 0)).toBe('Serving, second server');
    expect(servingText(replay([], doubles).final, doubles, 1)).toBe('Receiving');
    expect(earlierGames({ games: [[11, 5]], matchOver: false })).toBe('11–5');
  });
});
