import { DOUBLES, log, penalty, script, timeout } from '../testing/events';

import { describeUndoTo, replay, undo, undoTo, withoutEvent } from './index';

/**
 * Case 3-26 on the scorer: A serves at 3–2–2 and loses the rally, but the
 * referee taps A twice (4–2–2, 5–2–2) while B is warned and takes a time-out.
 */
const toA322 = ['000', '1', '11', '0', '0', '1'] as const;
const wrong = script(...toA322, '0', penalty(1, 'technical_warning', 'Delay of game'), timeout(1), '0');
const FIRST_WRONG = 9;

describe('undo to a rally (Case 3-26, 6.F.4)', () => {
  it('removes every rally from that point and keeps the penalties and time-outs taken meanwhile', () => {
    const kept = undoTo(wrong, FIRST_WRONG);
    expect(kept.map((e) => e.type)).toEqual([...'rrrrrrrrr'].map(() => 'rally').concat(['penalty', 'timeout']));
    const { final } = replay(kept, DOUBLES);
    expect(final).toMatchObject({ call: '3–2–2', server: 0, timeoutsLeft: [2, 1] });
    expect(final.conduct[1].technicalWarnings).toBe(1);
  });

  it('then the side out is made: B serves 2–3–1', () => {
    expect(replay([...undoTo(wrong, FIRST_WRONG), ...log('1')], DOUBLES).final.call).toBe('2–3–1');
  });

  it('names what it removes', () => {
    expect(describeUndoTo(wrong, FIRST_WRONG, DOUBLES)).toEqual({
      rallies: 2,
      calls: ['4–2–2', '5–2–2'],
      removed: null,
      text: 'Remove 2 rallies: 4–2–2, 5–2–2',
    });
  });

  it('names one rally, and a rally that ended a game by the game', () => {
    expect(describeUndoTo(log('0'.repeat(11)), 10, DOUBLES).text).toBe('Remove 1 rally: 11–0, game 1');
  });

  it('says when there is nothing to remove', () => {
    expect(describeUndoTo(log('01'), 2, DOUBLES)).toEqual({ rallies: 0, calls: [], removed: null, text: 'Nothing to remove' });
    expect(undoTo(log('01'), 2)).toEqual(log('01'));
  });

  it('refuses a position before the start of the log', () => {
    expect(() => undoTo(log('01'), -1)).toThrow(RangeError);
  });

  it('undo to the last rally keeps a time-out taken after it, where undo takes the time-out', () => {
    const events = log('0110a');
    expect(undoTo(events, 3)).toEqual([...events.slice(0, 3), events[4]]);
    expect(undo(events)).toEqual(events.slice(0, 4));
  });
});

describe('taking back one event of any kind', () => {
  it('removes a mistaken penalty and keeps every rally', () => {
    const events = script('00', penalty(0, 'technical_foul'), '0');
    expect(replay(withoutEvent(events, 'e2'), DOUBLES).final).toEqual(replay(log('000'), DOUBLES).final);
  });
});
