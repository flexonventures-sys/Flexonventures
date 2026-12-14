/**
 * Pure helpers of the referee views: labels from API shapes, the time-out clock and what a penalty's preview
 * means. Rules maths stays in `src/lib/scoring`; this only reads the
 * state the API and the rally queue return.
 */
import { roundCopyRef, scorerCopy } from '@/copy/ref';
import { matchFormatLine } from '@/copy/sports';
import type { MatchView, Round } from '@/contract';
import type { MatchState, PenaltyApplied, PenaltyLevel, ScoringRules, Side, TimeoutRecord } from '@/contract/rules';
import { summary, usesServerNumber } from '@/lib/scoring';

export const other = (side: Side): Side => (side === 0 ? 1 : 0);

/** "Quarter-final 1", "Group A". */
export function roundText(round: Round): string {
  switch (round.kind) {
    case 'group':
      return roundCopyRef.group(round.group);
    case 'knockout':
      return roundCopyRef.knockout;
    case 'quarter_final':
      return roundCopyRef.quarter(round.number);
    case 'semi_final':
      return roundCopyRef.semi(round.number);
    case 'final':
      return roundCopyRef.final;
    case 'tie':
      return roundCopyRef.tie(round.number);
    case 'round':
      return round.number === null ? 'Round' : `Round ${round.number}`;
  }
}

type Named = Pick<MatchView, 'sideNames' | 'players'>;

/** "Sen / Mehta", or "To be decided". */
export const sideName = (m: Pick<MatchView, 'sideNames'>, side: Side): string => m.sideNames[side] ?? scorerCopy.tbd;
/** Every player's full name: ["Aarav Sen", "Kabir Mehta"]; the short name when the players are unknown. */
export const fullNames = (m: Named, side: Side): string[] => {
  const names = m.players[side].map((p) => p.name);
  return names.length > 0 ? names : [sideName(m, side)];
};
/** "Aarav Sen and Kabir Mehta". */
export const fullLine = (m: Named, side: Side): string => fullNames(m, side).join(' and ');
/** One player's name, or the side's when the index is unknown (singles). */
export const playerName = (m: Named, side: Side, player: number | null | undefined): string => m.players[side][player ?? 0]?.name ?? sideName(m, side);

/** "Best of 3 games to 11, side-out scoring, win by 2". */
export const formatLine = (rules: Pick<ScoringRules, 'bestOf' | 'target' | 'scoring' | 'winBy'> & Partial<Pick<ScoringRules, 'goldenPointAt' | 'decidingTarget' | 'serveEvery'>>): string =>
  matchFormatLine(rules) ?? scorerCopy.format(rules.bestOf, rules.target, rules.scoring, rules.winBy);

/** "11–5", "11–5, 8–11": finished games, side A first; null before the first game ends. */
export const earlierGames = (score: Pick<MatchState, 'games' | 'matchOver'>): string | null => {
  const games = score.matchOver ? score.games.slice(0, -1) : score.games;
  return games.length > 0 ? games.map(([a, b]) => scorerCopy.pair(a, b)).join(', ') : null;
};

/** "Serving, second server", "Serving", "Receiving", or "Won" once the match is over. */
export function servingText(score: MatchState, rules: Pick<ScoringRules, 'scoring' | 'format'>, side: Side): string {
  if (score.matchOver) return score.winner === side ? scorerCopy.won : '';
  if (score.server !== side) return scorerCopy.receiving;
  return scorerCopy.serving(usesServerNumber(rules) ? score.serverNumber : null);
}

/** "Das won 15–7"; "Sen / Mehta won 2–0, 11–5, 11–8"; "…, Shah / Iyer retired". Null while live. */
export function resultLine(score: Pick<MatchState, 'winner' | 'games' | 'gamesWon' | 'outcome'>, rules: Pick<ScoringRules, 'bestOf'>, names: readonly [string, string]): string | null {
  if (score.winner === null) return null;
  if (rules.bestOf === 1 && (score.outcome === 'played' || score.outcome === 'retired' || score.outcome === null)) {
    const w = score.winner;
    const games = score.games.map((g) => scorerCopy.pair(g[w], g[other(w)])).join(', ');
    const retired = score.outcome === 'retired' ? `, ${names[other(w)]} retired` : '';
    return `${scorerCopy.wonLine(names[w], games)}${retired}`;
  }
  return summary({ winner: score.winner, games: score.games, gamesWon: score.gamesWon, outcome: score.outcome }, names);
}

/** Enough of a state to tell whether two states are the same point of the match. */
export const stateKey = (s: MatchState): string =>
  JSON.stringify([s.counted, s.points, s.games, s.gameNumber, s.server, s.serverNumber, s.ends, s.penalties.length, s.timeouts.length, s.matchOver, s.offCourt]);

export type ClockPhase = 'running' | 'warning' | 'time_in' | 'open';
/** The time-out clock: seconds left (or elapsed for one with no limit) and its phase (17.D.16: "15 seconds", "time in"). */
export function timeoutClock(active: Pick<TimeoutRecord, 'at' | 'seconds'>, nowMs: number): { seconds: number; phase: ClockPhase } {
  const elapsed = Math.max(0, Math.floor((nowMs - Date.parse(active.at)) / 1000));
  if (active.seconds === null) return { seconds: elapsed, phase: 'open' };
  const left = Math.max(0, active.seconds - elapsed);
  if (left === 0) return { seconds: 0, phase: 'time_in' };
  return { seconds: left, phase: left <= 15 ? 'warning' : 'running' };
}

/** `75` -> "1:15". */
export const clockText = (seconds: number): string => {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
};

/** Standard time-outs a side has used in this game, of the game's allowance. */
export const standardUsed = (score: Pick<MatchState, 'timeoutsLeft'>, rules: Pick<ScoringRules, 'timeoutsPerGame'>, side: Side) => ({
  used: Math.max(0, rules.timeoutsPerGame - score.timeoutsLeft[side]),
  of: rules.timeoutsPerGame,
});

/**
 * What a penalty would become and the call after it, from the rally queue's preview of the tap (`after`): the
 * engine's escalations (22.B to 22.I) are never written again here, and the preview works offline.
 */
export function penaltyEffect(score: MatchState, after: MatchState, level: PenaltyLevel): { applied: PenaltyApplied; call: string; changesScore: boolean } {
  const applied = after.penalties[after.penalties.length - 1]?.applied ?? level;
  const changesScore = stateKey({ ...after, penalties: score.penalties }) !== stateKey(score);
  return { applied, call: after.call, changesScore };
}

/** The side the ends step is about: the one that reached the end-change point (the leader). */
export const leaderOf = (score: Pick<MatchState, 'points'>): Side => (score.points[0] >= score.points[1] ? 0 : 1);

/** The phase the scorer is in, which decides the main panel. */
export type ScorerPhase = 'between_games' | 'end_change' | 'play' | 'over';
export function phaseOf(score: MatchState): ScorerPhase {
  if (score.matchOver) return 'over';
  if (score.endChangeDue && score.gameRallies === 0 && score.gameNumber > 1) return 'between_games';
  // The end-change point of this game was just reached (a missed change between games is only a reminder).
  // A change missed earlier is only a reminder ("Change ends now").
  if (score.endChangeDue && score.endChangePassed && score.gameRallies > 0 && Math.max(...score.points) === score.endChangeAt) return 'end_change';
  return 'play';
}
