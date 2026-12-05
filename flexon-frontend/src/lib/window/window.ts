import type {
  ForfeitState,
  LateArrivalOptions,
  LineupWindow,
  LineupWindowOptions,
  WalkoverOptions,
  WalkoverState,
  WindowState,
} from '@/contract/rules';

const MINUTE = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();

/**
 * The lineup window of a league tie (L-10): opens 30 minutes before the start
 * and closes at the start. It is always derived from the start, so it moves
 * when the tie moves.
 */
export function lineupWindow(tieStart: string, options: LineupWindowOptions = {}): LineupWindow {
  const closes = Date.parse(tieStart);
  return { opensAt: iso(closes - (options.openMinutes ?? 30) * MINUTE), closesAt: iso(closes) };
}

/**
 * Where the window stands at `now`: not open yet, open, or closed. `msLeft` is
 * the time left to submit ("18:42 left") and `progress` the share of the
 * window still left, which is the arc of the countdown ring.
 */
export function windowState(
  now: string,
  tieStart: string,
  options: LineupWindowOptions = {},
): WindowState {
  const window = lineupWindow(tieStart, options);
  const [at, opens, closes] = [Date.parse(now), Date.parse(window.opensAt), Date.parse(window.closesAt)];
  const msLeft = Math.max(0, closes - at);
  if (at >= closes) return { ...window, state: 'closed', msUntilOpen: 0, msLeft, progress: 0 };
  if (at < opens) return { ...window, state: 'not_open', msUntilOpen: opens - at, msLeft, progress: 1 };
  return { ...window, state: 'open', msUntilOpen: 0, msLeft, progress: msLeft / (closes - opens) };
}

/**
 * Walkover (L-10, C-27): the organiser may award it 10 minutes after the call.
 * `calledAt` is the moment the match was called, or its scheduled start.
 * Nothing is awarded automatically.
 */
export function walkoverState(
  now: string,
  calledAt: string,
  options: WalkoverOptions = {},
): WalkoverState {
  const eligibleAt = Date.parse(calledAt) + (options.afterMinutes ?? 10) * MINUTE;
  const msLeft = Math.max(0, eligibleAt - Date.parse(now));
  return { eligible: msLeft === 0, eligibleAt: iso(eligibleAt), msLeft };
}

/**
 * Late arrival (18.F, D-22), counted from the moment the match was called:
 * in a multi-game match a game forfeit is available 10 minutes after the call
 * (18.F.1) and a match forfeit at 15 (18.F.2); in a one-game match the game
 * forfeit at 10 is a match forfeit (22.G.2). `extendedMinutes` moves both
 * (16.M). Nothing is imposed automatically.
 */
export function forfeitState(
  now: string,
  calledAt: string,
  rules: { bestOf: number },
  options: LateArrivalOptions = {},
): ForfeitState {
  const { gameForfeitMinutes = 10, matchForfeitMinutes = 15, extendedMinutes = 0 } = options;
  const called = Date.parse(calledAt) + extendedMinutes * MINUTE;
  const at = Date.parse(now);
  const oneGame = rules.bestOf === 1;
  const gameAt = called + gameForfeitMinutes * MINUTE;
  const matchAt = oneGame ? gameAt : called + matchForfeitMinutes * MINUTE;
  const gameForfeitAt = oneGame ? null : iso(gameAt);
  if (at >= matchAt) return { available: 'match_forfeit', gameForfeitAt, matchForfeitAt: iso(matchAt), msLeft: 0 };
  if (!oneGame && at >= gameAt) {
    return { available: 'game_forfeit', gameForfeitAt, matchForfeitAt: iso(matchAt), msLeft: matchAt - at };
  }
  return { available: 'none', gameForfeitAt, matchForfeitAt: iso(matchAt), msLeft: gameAt - at };
}
