import type { MatchEvent, MatchState, PenaltyApplied, ReplayOptions, ScoringRules, TimeoutKind } from '@/contract/rules';

import { SCORE_DASH } from './call';
import { applyEvent, replay } from './replay';

/**
 * "Undo to …" (Case 3-26, 6.F.4): the log without the event at `index` and
 * every rally after it. Penalties, time-outs and every other event logged
 * meanwhile stay, as the casebook rules: "any time-outs taken during the same
 * period remain charged". Chosen at a penalty or time-out, that event goes too.
 */
export function undoTo(events: readonly MatchEvent[], index: number): MatchEvent[] {
  if (!Number.isInteger(index) || index < 0) throw new RangeError(`undoTo: no position ${index} in the log`);
  return events.filter((event, i) => i < index || (i > index && event.type !== 'rally'));
}

/** The log without one event, whatever its kind: how a mistaken penalty or time-out is taken back. */
export function withoutEvent(events: readonly MatchEvent[], clientId: string): MatchEvent[] {
  return events.filter((event) => event.clientId !== clientId);
}

/** The two sides' names, side A first ("Sen / Mehta"). */
export type SideNames = readonly [string, string];
const NO_NAMES: SideNames = ['side A', 'side B'];

const TIMEOUT_LABEL: Record<TimeoutKind, (by: string) => string> = {
  standard: (by) => `time-out by ${by}`,
  medical: (by) => `medical time-out by ${by}`,
  equipment: (by) => `equipment time-out by ${by}`,
  referee: () => 'referee time-out',
  end_change: () => 'end change time-out',
  between_games: () => 'time-out between games',
};

const PENALTY_LABEL: Record<PenaltyApplied, string> = {
  verbal: 'verbal warning',
  technical_warning: 'technical warning',
  technical_foul: 'technical foul',
  game_forfeit: 'game forfeit',
  match_forfeit: 'match forfeit',
};

/**
 * An event in words, from the states before and after it. A rally is named by
 * its winner and the call it was played at; a penalty by what it counted as
 * when that differs from what was logged (22.B, 22.D.7, 22.F.1, 22.I.7).
 */
function eventLabel(event: MatchEvent, prior: MatchState, next: MatchState, names: SideNames): string {
  switch (event.type) {
    case 'rally':
      return `rally to ${names[event.winner]} at ${prior.call}`;
    case 'timeout':
      return TIMEOUT_LABEL[event.kind ?? 'standard'](names[event.side]);
    case 'penalty': {
      const logged = `${PENALTY_LABEL[event.level]} to ${names[event.side]}`;
      const record = next.penalties.length > prior.penalties.length ? next.penalties[next.penalties.length - 1] : undefined;
      return record && record.applied !== event.level ? `${logged}, counted as a ${PENALTY_LABEL[record.applied]}` : logged;
    }
    case 'end_change':
      return 'end change';
    case 'setup':
      return 'toss and starting servers';
    case 'game_setup':
      return `starting servers of game ${prior.gameNumber}`;
    case 'retirement':
      return `retirement of ${names[event.side]}`;
    case 'game_forfeit':
      return `game forfeit by ${names[event.side]}`;
    case 'match_forfeit':
      return `match forfeit by ${names[event.side]}`;
  }
}

export interface UndoLastDescription {
  /** The event Undo removes, or null on an empty log. */
  event: MatchEvent | null;
  /** "Undo: technical warning to Rao / Nair", "Undo: rally to Sen / Mehta at 6–5–2". */
  text: string;
}

/** What `undo(events)` removes, named for the Undo button (D-12). */
export function describeUndo(
  events: readonly MatchEvent[],
  rules: ScoringRules,
  names: SideNames,
  opts: ReplayOptions = {},
): UndoLastDescription {
  const event = events[events.length - 1];
  if (!event) return { event: null, text: 'Nothing to undo' };
  const prior = replay(events.slice(0, -1), rules, opts).final;
  const next = applyEvent(prior, event, rules, opts);
  return { event, text: `Undo: ${eventLabel(event, prior, next, names)}` };
}

export interface UndoDescription {
  /** Rallies the undo removes. */
  rallies: number;
  /** The call after each removed rally; a rally that ended a game is named by the game. */
  calls: string[];
  /** The chosen event when it is not a rally ("technical warning to Rao / Nair"), else null. */
  removed: string | null;
  /** "Remove 2 rallies: 4–3–2, 5–3–2", "Remove time-out by Rao / Nair and 1 rally: 5–2–2". */
  text: string;
}

/** What `undoTo(events, index)` removes, for the confirm step of the scorer (D-12). */
export function describeUndoTo(
  events: readonly MatchEvent[],
  index: number,
  rules: ScoringRules,
  opts: ReplayOptions & { names?: SideNames } = {},
): UndoDescription {
  const { initial, states } = replay(events, rules, opts);
  const chosen = events[index];
  const prior = states[index - 1] ?? initial;
  const removed =
    chosen && chosen.type !== 'rally'
      ? eventLabel(chosen, prior, applyEvent(prior, chosen, rules, opts), opts.names ?? NO_NAMES)
      : null;
  const calls = events.flatMap((event, i) => {
    const state = states[i];
    if (i < index || event.type !== 'rally' || !state) return [];
    const ended = state.gameEnded;
    if (!ended) return [state.call];
    const loser = ended.winner === 0 ? 1 : 0;
    return [`${ended.score[ended.winner]}${SCORE_DASH}${ended.score[loser]}, game ${ended.number}`];
  });
  const noun = calls.length === 1 ? 'rally' : 'rallies';
  const rallies = calls.length === 0 ? '' : `${calls.length} ${noun}: ${calls.join(', ')}`;
  const parts = [removed, rallies].filter((part): part is string => Boolean(part));
  const text = parts.length === 0 ? 'Nothing to remove' : `Remove ${parts.join(' and ')}`;
  return { rallies: calls.length, calls, removed, text };
}
