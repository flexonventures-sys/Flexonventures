import type { MatchesApi } from '../client';

import { NotImplemented } from './not-implemented';

/** Matches as everyone reads them, and the organiser's match control. */
export const matches = {
  /**
   * Tables: `matches`, `match_events`, `entries`, `players`, `teams`, `courts`, `follows`. RPC `match_views(filter,
   * cursor, limit)`; the score is the scoring engine's replay, kept in `matches.score_cache` by `submit-score`.
   * Access: RLS select for anyone. Realtime: `tournament:{tournamentId}` (`match`, `schedule`); `match:{matchId}`.
   */
  list: () => {
    throw new NotImplemented('matches.list');
  },
  /**
   * Tables: as `list`. RPC `match_view(id)`. Access: RLS select for anyone. Realtime: `match:{matchId}`.
   */
  get: () => {
    throw new NotImplemented('matches.get');
  },
  /**
   * Tables: `match_events` (ordered by `seq`); states from the scoring engine in the Edge Function `match-feed`.
   * Access: RLS select for anyone. Realtime: `match:{matchId}` (`score`).
   */
  getFeed: () => {
    throw new NotImplemented('matches.getFeed');
  },
  /**
   * Edge Function: `match-stats` (the scoring engine's `stats` over `match_events`). Access: anyone. Realtime:
   * `match:{matchId}` (`score`).
   */
  getStats: () => {
    throw new NotImplemented('matches.getStats');
  },
  /**
   * View: `courts_public` (number, stream link) over `courts`. Access: RLS select for anyone; the PIN hash is in
   * `court_pins`, which no client role can read. Realtime: none.
   */
  listCourts: () => {
    throw new NotImplemented('matches.listCourts');
  },
  /**
   * RPC: `call_match(id)` sets `status = 'called'` and `called_at`; writes `audit_log`. Access: organiser role (`is_organiser()`). Realtime:
   * `court:{courtNumber}` (`assignment`); `organiser:today` (`board`).
   */
  call: () => {
    throw new NotImplemented('matches.call');
  },
  /**
   * RPC: `start_match(id, first_server, court)` checks the court is free, both sides are known and, for a tie match,
   * both lineups are locked; copies lineup players to the sides; writes `audit_log`; alerts players and followers.
   * Access: the organiser role, or a referee whose `court` claim is the match's court. Realtime: `match:{matchId}`
   * (`status`); `court:{courtNumber}` (`assignment`); `tournament:{tournamentId}` (`match`); `organiser:today`
   * (`board`); `alerts:{userId}`.
   */
  start: () => {
    throw new NotImplemented('matches.start');
  },
  /**
   * Edge Function: `move-match` (the schedule engine's clash check) updates the slot, sets `moved_from`, moves the
   * whole tie for a tie match; writes `audit_log`; alerts players and followers. Access: organiser role
   * (`is_organiser()`). Realtime: `match:{matchId}` (`moved`); `court:{courtNumber}` (`assignment`);
   * `tournament:{tournamentId}` (`schedule`); `alerts:{userId}`.
   */
  move: () => {
    throw new NotImplemented('matches.move');
  },
  /**
   * Edge Function: `move-match` with `dry_run`: the same clash check, a count over `follows`, `entries` and
   * `teams.owner_user_id`, and the window engine for a tie match; it writes nothing. Access: organiser role
   * (`is_organiser()`). Realtime: none.
   */
  previewMove: () => {
    throw new NotImplemented('matches.previewMove');
  },
  /**
   * Edge Function: `award-walkover` (the scoring engine's `walkoverResult`) stores the result, advances the winner,
   * recomputes standings; writes `audit_log`. Access: organiser role (`is_organiser()`). Realtime: `match:{matchId}`
   * (`result`, `status`); `tournament:{tournamentId}` (`standings`); `alerts:{userId}`.
   */
  awardWalkover: () => {
    throw new NotImplemented('matches.awardWalkover');
  },
  /**
   * Edge Function: `correct-result` (the scoring engine's `resultFromGames`) appends to `matches.corrections`,
   * recomputes standings, bracket and ratings; writes `audit_log`. Access: organiser role (`is_organiser()`).
   * Realtime: `match:{matchId}` (`result`); `tournament:{tournamentId}` (`standings`); `alerts:{userId}`.
   */
  correctResult: () => {
    throw new NotImplemented('matches.correctResult');
  },
  /**
   * Edge Function: `award-forfeit` with `game`: checks `matches.status = 'called'` and the window engine's
   * `forfeitState` from `called_at`, starts the match and inserts a `game_forfeit` row in `match_events`; writes
   * `audit_log`. Access: organiser role (`is_organiser()`). Realtime: `match:{matchId}` (`status`, `score`);
   * `court:{courtNumber}` (`assignment`).
   */
  awardGameForfeit: () => {
    throw new NotImplemented('matches.awardGameForfeit');
  },
  /**
   * Edge Function: `award-forfeit` with `match`: the same check, a `match_forfeit` row in `match_events`, the
   * scoring engine's result stored and the winner advanced as `confirm-result` does, no rating change; writes
   * `audit_log`. Access: organiser role (`is_organiser()`). Realtime: `match:{matchId}` (`result`, `status`);
   * `tournament:{tournamentId}` (`standings`); `alerts:{userId}`.
   */
  awardMatchForfeit: () => {
    throw new NotImplemented('matches.awardMatchForfeit');
  },
  /**
   * RPC: `suspend_match(id, reason)` sets `matches.status = 'suspended'`, `suspended_at`, `suspended_reason`; writes
   * `audit_log` (`match_suspend`); `submit-score` refuses events while suspended. Access: organiser role (`is_organiser()`).
   * Realtime: `match:{matchId}` and `court:{n}` (`status`, `suspension`); `tournament:{tournamentId}` (`match`).
   */
  suspend: () => {
    throw new NotImplemented('matches.suspend');
  },
  /**
   * RPC: `resume_match(id)` sets `status = 'live'` and clears the suspension; writes `audit_log` (`match_resume`).
   * Access: organiser role (`is_organiser()`). Realtime: as `suspend`.
   */
  resume: () => {
    throw new NotImplemented('matches.resume');
  },
  /**
   * RPC: `extend_call(id, extended_minutes, reason)` sets `matches.call_extended_minutes` while `status = 'called'`;
   * the forfeit offers come from the window engine's `forfeitState` with `extendedMinutes`. Writes `audit_log`
   * (`call_extend`). Access: organiser role (`is_organiser()`). Realtime: `organiser:today` (`board`); `match:{matchId}`.
   */
  extendCall: () => {
    throw new NotImplemented('matches.extendCall');
  },
} satisfies MatchesApi;
