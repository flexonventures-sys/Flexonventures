/**
 * Makes the rally log of a match from its game scores, for seeded matches the prototype has no log for.
 * Deterministic: the same seed number gives the same log.
 *
 * It works backwards from a score to rallies, which the scoring engine does not do, so it walks the serve
 * itself (side-out, second server, rally scoring). `seed.test.ts` replays every log through the engine and
 * compares the result with the seeded score: that test is the guard.
 */
import type { MatchEvent, Pair, ScoringRules, Side } from '../../../contract';
import { applyEvent, initialState } from '../../../lib/scoring';

import { iso } from './clock';

export type Random = () => number;

/** The prototype's generator (a linear congruential one), so seeded numbers match its style. */
export function lcg(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const other = (side: Side): Side => (side === 0 ? 1 : 0);
const won = (mine: number, theirs: number, rules: ScoringRules) =>
  mine >= rules.target && mine - theirs >= rules.winBy;

/** The order the points of one game were scored in, ending on the winner's last point. */
function pointOrder(final: Pair, rules: ScoringRules, rand: Random): Side[] {
  const winner: Side = final[0] > final[1] ? 0 : 1;
  const left: [number, number] = [final[0], final[1]];
  left[winner] -= 1;
  const score: [number, number] = [0, 0];
  const order: Side[] = [];
  while (left[0] + left[1] > 0) {
    const ok = ([0, 1] as const).filter((side) => {
      if (left[side] === 0) return false;
      const next: [number, number] = [score[0], score[1]];
      next[side] += 1;
      return !won(next[side], next[other(side)], rules);
    });
    const share = left[0] / (left[0] + left[1]);
    const pick = ok.length === 1 ? ok[0] : rand() < share ? 0 : 1;
    if (pick === undefined) throw new RangeError(`rally seed: ${final.join('-')} is not a final score`);
    order.push(pick);
    score[pick] += 1;
    left[pick] -= 1;
  }
  return [...order, winner];
}

/** The winner of every rally of a match that ends on `games`. */
export function rallyWinners(
  games: readonly Pair[],
  rules: ScoringRules,
  firstServer: Side,
  rand: Random,
): Side[] {
  const sideOut = rules.scoring === 'sideout';
  const twoServers = sideOut && rules.format === 'doubles';
  const rallies: Side[] = [];
  games.forEach((final, gameIndex) => {
    let server: Side = gameIndex % 2 === 0 ? firstServer : other(firstServer);
    // Side-out doubles opens on the second server ("0-0-2"): the first rally lost on serve is a side-out.
    let serverNumber = twoServers ? 2 : 1;
    const loseServe = () => {
      rallies.push(other(server));
      if (twoServers && serverNumber === 1) serverNumber = 2;
      else {
        server = other(server);
        serverNumber = 1;
      }
    };
    for (const scorer of pointOrder(final, rules, rand)) {
      if (!sideOut) {
        rallies.push(scorer);
        continue;
      }
      // Now and then the serving side loses its serve first, so games have side-outs without points.
      if (server === scorer && rand() < 0.12) loseServe();
      while (server !== scorer) loseServe();
      rallies.push(scorer);
    }
  });
  return rallies;
}

/**
 * Rally events with times: 20 to 55 seconds a rally, counted from `startMs`. With `maxSpanMs` a long match
 * is played faster, so that it ends inside its slot and the court is free for the next match.
 */
export function rallyEvents(
  matchId: string,
  winners: readonly Side[],
  startMs: number,
  rand: Random,
  maxSpanMs = Infinity,
): { events: MatchEvent[]; endMs: number } {
  const gaps = winners.map(() => Math.round((20 + rand() * 35) * 1000));
  const total = gaps.reduce((sum, gap) => sum + gap, 60_000);
  const pace = Math.min(1, maxSpanMs / total);
  let at = startMs + Math.round(60_000 * pace);
  const events = winners.map((winner, seq): MatchEvent => {
    at += Math.round((gaps[seq] ?? 0) * pace);
    return { type: 'rally', winner, clientId: `${matchId}-${seq}`, seq, at: iso(at) };
  });
  return { events, endMs: at };
}

/** A believable score for the loser of a game to `rules.target`. */
export function gamesFor(winner: Side, straight: boolean, rules: ScoringRules, rand: Random): Pair[] {
  const needed = Math.ceil(rules.bestOf / 2);
  const game = (gameWinner: Side): Pair => {
    const close = rand() < 0.15;
    const high = close ? rules.target + 1 : rules.target;
    const low = close ? rules.target - 1 : 2 + Math.floor(rand() * (rules.target - 3));
    return gameWinner === 0 ? [high, low] : [low, high];
  };
  const order: Side[] = Array.from({ length: needed }, () => winner);
  if (!straight && needed > 1) order.splice(Math.floor(rand() * needed), 0, other(winner));
  return order.map(game);
}

/**
 * The log with the referee's end changes in it (21.B, 21.F.2): after every rally that leaves the players at the
 * wrong ends (a game won before the last, the end-change point of a one-game match or deciding game), an
 * `end_change` a few seconds later, before the next rally. The rules say where by the engine's `endChangeDue`.
 * Events are numbered again from 0 (`<matchId>-<seq>`).
 */
export function withEndChanges(matchId: string, events: readonly MatchEvent[], rules: ScoringRules, firstServer: Side): MatchEvent[] {
  let state = initialState(rules, { firstServer });
  const out: Omit<MatchEvent, 'seq' | 'clientId'>[] = [];
  events.forEach((event, i) => {
    out.push(event);
    state = applyEvent(state, event, rules);
    if (!state.endChangeDue || state.matchOver) return;
    const at = Date.parse(event.at);
    const next = events[i + 1];
    const gap = next ? Date.parse(next.at) - at : 20_000;
    const change: Omit<MatchEvent, 'seq' | 'clientId'> = { type: 'end_change', at: iso(at + Math.min(10_000, Math.floor(gap / 2))) };
    out.push(change);
    state = applyEvent(state, { ...change, clientId: 'end', seq: 0 } as MatchEvent, rules);
  });
  return out.map((event, seq) => ({ ...event, clientId: `${matchId}-${seq}`, seq }) as MatchEvent);
}
