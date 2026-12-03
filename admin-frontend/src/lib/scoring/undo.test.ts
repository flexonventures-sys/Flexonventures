import type { MatchEvent, ScoringRules } from '@/contract/rules';

import {
  DOUBLES,
  SINGLES,
  endChange,
  gameForfeit,
  gameSetup,
  log,
  matchForfeit,
  penalty,
  retire,
  rules,
  script,
  setup,
  timeout,
} from '../testing/events';

import { describeUndo, describeUndoTo, replay, undo, undoTo } from './index';

const names = ['Sen / Mehta', 'Rao / Nair'] as const;
const before = (events: readonly MatchEvent[], r: ScoringRules = DOUBLES) => replay(events.slice(0, -1), r).final;
const after = (events: readonly MatchEvent[], r: ScoringRules = DOUBLES) => replay(undo(events), r).final;

/** A 3–0–2, side out, B 2–3–1: B has points to lose to a technical foul. */
const toB231 = ['000', '1', '11'] as const;

describe('undo takes back the last event of any kind', () => {
  it('a rally, as before', () => {
    expect(undo(log('010'))).toEqual(log('01'));
  });

  it('Case 3-22: a time-out recorded by mistake is taken back and not charged', () => {
    const events = script('00', timeout(1));
    expect(undo(events)).toEqual(events.slice(0, 2));
    expect(after(events)).toMatchObject({ timeoutsLeft: [2, 2], timeouts: [], activeTimeout: null, call: '2–0–2' });
    expect(after(events).timeoutsUsed.standard).toEqual([0, 0]);
  });

  it('21.A: a time-out after the last rally is undone first; the rally stays until the next undo', () => {
    const events = log('01a');
    expect(undo(events)).toEqual(log('01'));
    expect(undo(undo(events))).toEqual(log('0'));
  });

  it('a log of time-outs only loses its last time-out', () => {
    expect(undo(log('ab'))).toEqual(log('a'));
  });

  it('21.C.3, 21.C.4: a medical time-out taken back is not charged, so the player still has one', () => {
    const events = script('0', timeout(0, 'medical', 1));
    expect(after(events).medicalTimeoutsLeft).toEqual([
      [1, 1],
      [1, 1],
    ]);
    expect(replay([...undo(events), ...script('0', timeout(0, 'medical', 1)).slice(1)], DOUBLES).final.note).toBe('timeout');
  });

  it.each(['referee', 'equipment', 'end_change', 'between_games'] as const)('21.B to 21.F: a %s time-out is taken back', (kind) => {
    const events = script('0', timeout(1, kind));
    expect(after(events)).toEqual(before(events));
    expect(after(events).timeoutsUsed[kind]).toEqual([0, 0]);
  });

  it('22.A: a verbal warning recorded in error is rescinded and leaves no record', () => {
    const events = script('0', penalty(1, 'verbal'));
    expect(after(events)).toMatchObject({ penalties: [], conduct: [{ verbal: 0 }, { verbal: 0 }] });
  });

  it('22.C: a technical warning taken back changes neither score nor server', () => {
    const events = script(...toB231, penalty(1, 'technical_warning', 'Delay of game'));
    expect(after(events)).toEqual(replay(script(...toB231), DOUBLES).final);
  });

  it('22.E.1: a technical foul taken back gives the offender its point back, server unchanged', () => {
    const events = script(...toB231, penalty(1, 'technical_foul'));
    expect(replay(events, DOUBLES).final.call).toBe('1–3–1');
    expect(after(events)).toMatchObject({ call: '2–3–1', server: 1, serverNumber: 1, penalties: [] });
  });

  it('22.E.1: a technical foul at nil taken back takes the opponent’s point away', () => {
    const events = script('00', penalty(1, 'technical_foul'));
    expect(replay(events, DOUBLES).final.call).toBe('3–0–2');
    expect(after(events).call).toBe('2–0–2');
  });

  it('22.D.7: undoing the second technical warning removes the technical foul it produced and its point change', () => {
    const events = script(...toB231, penalty(1, 'technical_warning'), '1', penalty(1, 'technical_warning'));
    const full = replay(events, DOUBLES).final;
    expect(full.penalties.map((p) => p.applied)).toEqual(['technical_warning', 'technical_foul']);
    expect(full.call).toBe('2–3–1');
    const back = after(events);
    expect(back).toMatchObject({ call: '3–3–1', server: 1 });
    expect(back.conduct[1]).toEqual({ verbal: 0, technicalWarnings: 1, technicalFouls: 0, gameForfeit: false });
    expect(back.penalties.map((p) => p.applied)).toEqual(['technical_warning']);
  });

  it('22.B: undoing a second verbal warning (counted as a technical warning) leaves the first verbal warning', () => {
    const events = script('0', penalty(0, 'verbal'), penalty(0, 'verbal'));
    expect(replay(events, DOUBLES).final.conduct[0]).toMatchObject({ verbal: 1, technicalWarnings: 1 });
    expect(after(events).conduct[0]).toMatchObject({ verbal: 1, technicalWarnings: 0 });
  });

  it('22.F.1: undoing the foul that forfeited the game reopens the game at its score', () => {
    const events = script(...toB231, penalty(1, 'technical_warning'), penalty(1, 'technical_foul'));
    const full = replay(events, DOUBLES).final;
    expect(full).toMatchObject({ games: [[11, 0]], gamesWon: [1, 0], gameNumber: 2 });
    expect(after(events)).toMatchObject({ games: [], gamesWon: [0, 0], gameNumber: 1, call: '2–3–1', forfeits: [] });
    expect(after(events).conduct[1].gameForfeit).toBe(false);
  });

  it('22.E: undoing a technical foul that ended the game takes the game back to game point', () => {
    const events = script('0'.repeat(10), penalty(1, 'technical_foul'));
    expect(replay(events, DOUBLES).final.games).toEqual([[11, 0]]);
    expect(after(events)).toMatchObject({ games: [], gamesWon: [0, 0], call: '10–0–2', endChangeDue: false });
  });

  it('22.I.7: undoing the second technical foul reopens a match it forfeited', () => {
    const events = script(...toB231, penalty(1, 'technical_foul'), penalty(1, 'technical_foul'));
    expect(replay(events, DOUBLES).final).toMatchObject({ matchOver: true, outcome: 'match_forfeit' });
    expect(after(events)).toMatchObject({ matchOver: false, winner: null, outcome: null, call: '1–3–1' });
    expect(after(events).conduct[1].technicalFouls).toBe(1);
  });

  it('21.B.7: an end change confirmed by mistake is taken back and is due again', () => {
    const events = script('0'.repeat(11), endChange());
    expect(replay(events, DOUBLES).final).toMatchObject({ ends: 1, endChangeDue: false });
    expect(after(events)).toMatchObject({ ends: 0, endChangeDue: true, gameNumber: 2, call: '0–0–2' });
  });

  it('undo across a game boundary after an end change: one event at a time, back into game 1', () => {
    const events = script('0'.repeat(11), endChange(), '1');
    const steps = [undo(events)];
    steps.push(undo(steps[0] as MatchEvent[]));
    steps.push(undo(steps[1] as MatchEvent[]));
    const states = steps.map((s) => replay(s, DOUBLES).final);
    expect(states.map((s) => [s.gameNumber, s.call, s.ends, s.endChangeDue])).toEqual([
      [2, '0–0–2', 1, false],
      [2, '0–0–2', 0, true],
      [1, '10–0–2', 0, false],
    ]);
    expect(states[2]).toMatchObject({ games: [], gamesWon: [0, 0] });
    steps.forEach((s, i) => expect(s).toEqual(events.slice(0, events.length - 1 - i)));
  });

  it('21.B.1: in the deciding game, undoing the end change at 6 and then the sixth point', () => {
    const events = script('0'.repeat(11), endChange(), '1'.repeat(11), endChange(), '0'.repeat(6), endChange());
    const full = replay(events, DOUBLES).final;
    expect(full).toMatchObject({ gameNumber: 3, call: '6–0–2', endChangePassed: true, endChangeDue: false, ends: 1 });
    const noChange = after(events);
    expect(noChange).toMatchObject({ call: '6–0–2', endChangePassed: true, endChangeDue: true, ends: 0 });
    expect(replay(undo(undo(events)), DOUBLES).final).toMatchObject({ call: '5–0–2', endChangePassed: false, endChangeDue: false });
  });

  it('17.C.4: a setup taken back before the first rally restores the default servers and ends', () => {
    const events = script(setup({ tossWinner: 1, choice: 'serve', firstServer: 1, ends: 1, startingServers: [1, 1] }));
    expect(after(events)).toEqual(replay([], DOUBLES).initial);
  });

  it('21.F.3: a change of starting server taken back', () => {
    const events = script('0'.repeat(11), gameSetup(1, 1));
    expect(replay(events, DOUBLES).final.servingPlayer).toBe(1);
    expect(after(events)).toEqual(replay(log('0'.repeat(11)), DOUBLES).final);
  });

  it('23.A: a retirement recorded by mistake is taken back and play goes on', () => {
    const events = script('000', retire(1));
    expect(after(events)).toMatchObject({ matchOver: false, outcome: null, call: '3–0–2' });
  });

  it('18.F, 22.K: a game or match forfeit recorded by mistake is taken back', () => {
    expect(after(script('0', gameForfeit(1)))).toMatchObject({ games: [], forfeits: [], call: '1–0–2' });
    expect(after(script('0', matchForfeit(1)))).toMatchObject({ matchOver: false, games: [], call: '1–0–2' });
  });

  it('a singles rally-scored match: the same rule', () => {
    const events = script('01', timeout(0));
    expect(after(events, SINGLES)).toEqual(replay(log('01'), SINGLES).final);
  });

  it('leaves an empty log empty and never changes the log it was given', () => {
    expect(undo([])).toEqual([]);
    const events = script('0', penalty(0, 'verbal'));
    undo(events);
    expect(events).toHaveLength(2);
  });
});

describe('describeUndo names what Undo removes', () => {
  const text = (events: readonly MatchEvent[], r: ScoringRules = DOUBLES) => describeUndo(events, r, names).text;

  it('nothing before the first event', () => {
    expect(describeUndo([], DOUBLES, names)).toEqual({ event: null, text: 'Nothing to undo' });
  });

  it('a rally by its winner and the call before it', () => {
    const events = log('0001');
    expect(describeUndo(events, DOUBLES, names)).toEqual({ event: events[3], text: 'Undo: rally to Rao / Nair at 3–0–2' });
    expect(text(log('0'))).toBe('Undo: rally to Sen / Mehta at 0–0–2');
  });

  it('a time-out by the side that took it, with its kind', () => {
    expect(text(script('0', timeout(0)))).toBe('Undo: time-out by Sen / Mehta');
    expect(text(log('0b'))).toBe('Undo: time-out by Rao / Nair');
    expect(text(script('0', timeout(1, 'medical', 0)))).toBe('Undo: medical time-out by Rao / Nair');
    expect(text(script('0', timeout(1, 'equipment')))).toBe('Undo: equipment time-out by Rao / Nair');
    expect(text(script('0', timeout(1, 'referee')))).toBe('Undo: referee time-out');
    expect(text(script('0', timeout(1, 'end_change')))).toBe('Undo: end change time-out');
    expect(text(script('0', timeout(0, 'between_games')))).toBe('Undo: time-out between games');
  });

  it('a penalty by its level and the side it was given to', () => {
    expect(text(script('0', penalty(1, 'technical_warning')))).toBe('Undo: technical warning to Rao / Nair');
    expect(text(script('0', penalty(0, 'verbal')))).toBe('Undo: verbal warning to Sen / Mehta');
    expect(text(script(...toB231, penalty(1, 'technical_foul')))).toBe('Undo: technical foul to Rao / Nair');
  });

  it('an escalated penalty says what it counted as (22.B, 22.D.7, 22.F.1, 22.I.7)', () => {
    expect(text(script('0', penalty(0, 'verbal'), penalty(0, 'verbal')))).toBe(
      'Undo: verbal warning to Sen / Mehta, counted as a technical warning',
    );
    expect(text(script(...toB231, penalty(1, 'technical_warning'), penalty(1, 'technical_warning')))).toBe(
      'Undo: technical warning to Rao / Nair, counted as a technical foul',
    );
    expect(text(script(...toB231, penalty(1, 'technical_warning'), penalty(1, 'technical_foul')))).toBe(
      'Undo: technical foul to Rao / Nair, counted as a game forfeit',
    );
    expect(text(script(...toB231, penalty(1, 'technical_foul'), penalty(1, 'technical_foul')))).toBe(
      'Undo: technical foul to Rao / Nair, counted as a match forfeit',
    );
  });

  it('a penalty logged after the match was over names only what was logged', () => {
    expect(text(script(retire(1), penalty(1, 'technical_foul')))).toBe('Undo: technical foul to Rao / Nair');
  });

  it('the other events', () => {
    expect(text(script('0'.repeat(11), endChange()))).toBe('Undo: end change');
    expect(text(script(setup()))).toBe('Undo: toss and starting servers');
    expect(text(script('0'.repeat(11), gameSetup(1, 0)))).toBe('Undo: starting servers of game 2');
    expect(text(script('0', retire(1)))).toBe('Undo: retirement of Rao / Nair');
    expect(text(script('0', gameForfeit(0)))).toBe('Undo: game forfeit by Sen / Mehta');
    expect(text(script('0', matchForfeit(1)))).toBe('Undo: match forfeit by Rao / Nair');
  });

  it('takes the first server from the options', () => {
    expect(describeUndo(log('1'), DOUBLES, names, { firstServer: 1 }).text).toBe('Undo: rally to Rao / Nair at 0–0–2');
  });
});

describe('undo to an event (Case 3-26)', () => {
  // A serves at 3–2–2, loses, but the referee taps A twice; B is warned and takes a time-out meanwhile.
  const wrong = script('000', '1', '11', '0', '0', '1', '0', penalty(1, 'technical_warning', 'Delay of game'), timeout(1), '0');
  const PENALTY = 10;
  const TIMEOUT = 11;

  it('chosen at a penalty: that penalty goes with every rally after it; the time-out stays', () => {
    const kept = undoTo(wrong, PENALTY);
    expect(kept).toEqual([...wrong.slice(0, PENALTY), wrong[TIMEOUT]]);
    const { final } = replay(kept, DOUBLES);
    expect(final.penalties).toEqual([]);
    expect(final.timeoutsLeft).toEqual([2, 1]);
  });

  it('chosen at a time-out: that time-out goes with every rally after it; the penalty before it stays', () => {
    const kept = undoTo(wrong, TIMEOUT);
    expect(kept).toEqual(wrong.slice(0, TIMEOUT));
    expect(replay(kept, DOUBLES).final).toMatchObject({ timeoutsLeft: [2, 2] });
  });

  it('chosen at a rally: penalties and time-outs taken meanwhile stay, as before', () => {
    expect(undoTo(wrong, 9).filter((e) => e.type !== 'rally')).toEqual([wrong[PENALTY], wrong[TIMEOUT]]);
  });

  it('names the chosen penalty or time-out and the rallies removed with it', () => {
    expect(describeUndoTo(wrong, PENALTY, DOUBLES, { names })).toEqual({
      rallies: 1,
      calls: ['5–2–2'],
      removed: 'technical warning to Rao / Nair',
      text: 'Remove technical warning to Rao / Nair and 1 rally: 5–2–2',
    });
    expect(describeUndoTo(script('0', timeout(1)), 1, DOUBLES, { names })).toEqual({
      rallies: 0,
      calls: [],
      removed: 'time-out by Rao / Nair',
      text: 'Remove time-out by Rao / Nair',
    });
  });

  it('names the sides "side A" and "side B" when no names are given', () => {
    expect(describeUndoTo(script('0', timeout(1)), 1, DOUBLES).text).toBe('Remove time-out by side B');
  });

  it('chosen at the first event of the log, a setup: it goes with every rally', () => {
    const events = script(setup({ firstServer: 0 }), '0', timeout(1));
    expect(undoTo(events, 0)).toEqual([events[2]]);
    expect(describeUndoTo(events, 0, DOUBLES, { names }).text).toBe('Remove toss and starting servers and 1 rally: 1–0–2');
  });

  it('chosen at a rally, names no other event', () => {
    expect(describeUndoTo(wrong, 9, DOUBLES, { names }).removed).toBeNull();
  });

  it('a game-ending technical foul chosen in a rally-scored game', () => {
    const r = rules({ scoring: 'rally', target: 15, bestOf: 1, format: 'singles' });
    const events = script('0'.repeat(14), penalty(1, 'technical_foul'));
    expect(describeUndoTo(events, 14, r, { names }).text).toBe('Remove technical foul to Rao / Nair');
    expect(replay(undoTo(events, 14), r).final.call).toBe('14–0');
  });
});
