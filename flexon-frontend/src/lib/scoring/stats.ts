import type {
  MatchEvent,
  MatchStats,
  Pair,
  ReplayOptions,
  ScoringRules,
  Side,
} from '@/contract/rules';

import { replay } from './replay';

/**
 * Who won each of the last `n` rallies, oldest first: the momentum strip of
 * the live tab (the prototype shows the last 24).
 */
export function momentum(events: readonly MatchEvent[], n = 24): Side[] {
  const winners = events.flatMap((event) => (event.type === 'rally' ? [event.winner] : []));
  return n <= 0 ? [] : winners.slice(-n);
}

/**
 * Match statistics from the log. Only rallies that counted are included, so
 * anything logged after the end of the match is left out.
 */
export function stats(
  events: readonly MatchEvent[],
  rules: ScoringRules,
  opts: ReplayOptions = {},
): MatchStats {
  const { states, final } = replay(events, rules, opts);
  const ralliesWon: Pair = [0, 0];
  const pointsOnServe: Pair = [0, 0];
  const longestRun: Pair = [0, 0];
  let runSide: Side | null = null;
  let run = 0;

  events.forEach((event, i) => {
    const note = states[i]?.note;
    if (event.type !== 'rally' || note === 'ignored') return;
    const side = event.winner;
    ralliesWon[side] += 1;
    if (note === 'point') pointsOnServe[side] += 1;
    run = side === runSide ? run + 1 : 1;
    runSide = side;
    longestRun[side] = Math.max(longestRun[side], run);
  });

  // Once the match is over the state keeps the last game's points: do not add them twice.
  const live: Pair = final.matchOver ? [0, 0] : final.points;
  const points = final.games.reduce<Pair>((sum, g) => [sum[0] + g[0], sum[1] + g[1]], live);

  return { ralliesWon, points, pointsOnServe, longestRun, sideOuts: final.sideOuts };
}
