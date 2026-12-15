/**
 * Match summary lines (NEW-027): game lines, runs and turning points, written by rule from the rally log.
 * Pure: the same log always gives the same lines. No clock, no network, no text service.
 *
 * - A game line for every game that ended: "Game 1 to Sen / Mehta, 11–5", winner's score first.
 * - A run: rallies a side won in a row that gave it a point or the serve (a side out counts; a rally that only
 *   passed the serve to the second server does not count, and breaks the serving side's run). One item for
 *   each run of five or more, after its last rally: "5-point run for Rao / Nair, 4–0". Runs end with the game.
 * - A turning point: a side that trailed by three or more in the game takes the lead.
 * - The match line once the match is over, from the scoring engine's `summary`.
 */
import { matchWords } from '@/copy/play-match';
import type { MatchEvent, Pair, ReplayOptions, ScoringRules, Side } from '@/contract/rules';
import { replay, summary } from '@/lib/scoring';

export const RUN_MIN = 5;
export const LEAD_FROM = 3;

type Base = { afterIndex: number; text: string };
export type SummaryItem =
  | (Base & { kind: 'game'; game: number; winner: Side; score: Pair })
  | (Base & { kind: 'run'; side: Side; length: number; score: Pair })
  | (Base & { kind: 'lead'; side: Side; down: number; score: Pair })
  | (Base & { kind: 'match'; winner: Side });

const other = (s: Side): Side => (s === 0 ? 1 : 0);
const order: Record<SummaryItem['kind'], number> = { lead: 0, run: 1, game: 2, match: 3 };

/** Summary lines for a log. `afterIndex` is the index in `events` of the event the line follows. */
export function summarise(events: readonly MatchEvent[], rules: ScoringRules, names: readonly [string, string], opts: ReplayOptions = {}): SummaryItem[] {
  const matchCopy = matchWords(rules);
  const { states } = replay(events, rules, opts);
  const items: SummaryItem[] = [];
  let run: { side: Side; length: number; last: number; score: Pair } | null = null;
  let worst: Pair = [0, 0];
  let matchDone = false;

  const closeRun = () => {
    if (run && run.length >= RUN_MIN) {
      const { side, length, last, score } = run;
      items.push({ kind: 'run', afterIndex: last, side, length, score, text: matchCopy.summaryRun(length, names[side], score[side], score[other(side)]) });
    }
    run = null;
  };

  events.forEach((event, i) => {
    const state = states[i];
    if (!state || event.type !== 'rally' || state.note === 'ignored' || matchDone) return;
    const score: Pair = state.gameEnded ? state.gameEnded.score : state.points;
    const winner = event.winner;

    if (state.note === 'second_server') {
      if (run && run.side !== winner) closeRun();
    } else if (run && run.side === winner) {
      run = { ...run, length: run.length + 1, last: i, score };
    } else {
      closeRun();
      run = { side: winner, length: 1, last: i, score };
    }

    // Turning point: the side that was three or more down takes the lead.
    for (const s of [0, 1] as const) {
      const behind = score[other(s)] - score[s];
      if (behind > worst[s]) worst = s === 0 ? [behind, worst[1]] : [worst[0], behind];
    }
    const prev = i > 0 ? states[i - 1] : undefined;
    const before: Pair = prev && !prev.gameEnded ? prev.points : [0, 0];
    if (score[winner] > score[other(winner)] && before[winner] <= before[other(winner)] && worst[winner] >= LEAD_FROM) {
      items.push({ kind: 'lead', afterIndex: i, side: winner, down: worst[winner], score, text: matchCopy.summaryLead(names[winner], score[winner], score[other(winner)], worst[winner]) });
      worst = winner === 0 ? [0, worst[1]] : [worst[0], 0];
    }

    if (state.gameEnded) {
      closeRun();
      worst = [0, 0];
      const { number, winner: w, score: s } = state.gameEnded;
      items.push({ kind: 'game', afterIndex: i, game: number, winner: w, score: s, text: matchCopy.summaryGame(number, names[w], s[w], s[other(w)]) });
    }
    if (state.matchOver && state.winner !== null) {
      matchDone = true;
      const line = summary({ winner: state.winner, games: state.games, gamesWon: state.gamesWon }, names);
      if (line) items.push({ kind: 'match', afterIndex: i, winner: state.winner, text: line });
    }
  });
  closeRun();

  return items.sort((a, b) => a.afterIndex - b.afterIndex || order[a.kind] - order[b.kind]);
}
