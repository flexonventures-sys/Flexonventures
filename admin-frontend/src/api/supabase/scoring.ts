import type { ScoringApi } from '../client';

import { NotImplemented } from './not-implemented';

/**
 * The referee's scorer: one device a match, idempotent score events.
 *
 * SEC-04: `scorer_locks` (match_id primary key, device_label, lock_id, token_hash, session_id, heard_at). The
 * lock is bound to the caller's session (the referee JWT's `jti`, Supabase Auth's `session_id` for an organiser),
 * never to the client's `deviceId`, which is only a label. Channels carry `lock_id`, an opaque value made per
 * device, never the device label or the token.
 */
export const scoring = {
  /**
   * Tables: `matches`, `scorer_locks`, `courts`. RPC `court_scorer(court)`. Access: a referee whose `court` claim
   * equals the court, or the organiser role. Realtime: `court:{courtNumber}`.
   */
  getCourt: () => {
    throw new NotImplemented('scoring.getCourt');
  },
  /**
   * Edge Function: `claim-scorer` upserts `scorer_locks`: a free lock (or one quiet for a minute), or the caller's
   * own device, gets a token (`gen_random_bytes(16)`, stored hashed, answered once in `scorerToken`) bound to the
   * session. Another device's live lock is `scorer_locked` unless `force`: the organiser role may; a referee must
   * send `pin`, checked and counted exactly as `referee-login` does. A takeover writes `audit_log`
   * (`scorer_takeover`). Access: the court's referee, or the organiser role. Realtime: `match:{matchId}` (`scorer`).
   */
  claim: () => {
    throw new NotImplemented('scoring.claim');
  },
  /**
   * Tables: `scorer_locks` (delete where `token_hash` matches `scorerToken` and `session_id` is the caller's).
   * Access: the court's referee, or the organiser role. Realtime: `match:{matchId}` (`scorer`).
   */
  release: () => {
    throw new NotImplemented('scoring.release');
  },
  /**
   * Edge Function: `describe-undo` (the scoring engine's `describeUndoTo` over `match_events`); writes nothing.
   * Access: the court's referee, or the organiser role. Realtime: none.
   */
  describeUndoTo: () => {
    throw new NotImplemented('scoring.describeUndoTo');
  },
  /**
   * Edge Function: `submit-score`. Checks the lock (SEC-04: `scorerToken` must hash to the lock's and the
   * session be the lock's; without a token only while nobody holds it), inserts `match_events` with the unique key `(match_id,
   * client_id)` and a body hash, refuses a gap in `seq`, replays the log with the scoring engine and stores
   * `matches.score_cache`; every event kind of the scoring engine is accepted, an event the replay refuses is
   * `invalid_state`, only standard time-outs count against a game's allowance, `undo_to` removes the rallies from
   * `from` on; undo, time-outs, penalties, retirements and forfeits write `audit_log`. SEC-20: every event is
   * replayed through the scoring engine and refused if the rules do not allow it, `client_id` is at most 120
   * characters, and the device's `at` decides nothing. Access: the court's referee, or the organiser role;
   * the device must hold the lock. Realtime: `match:{matchId}` (`score`); `court:{courtNumber}`;
   * `tournament:{tournamentId}` (`match`).
   */
  submit: () => {
    throw new NotImplemented('scoring.submit');
  },
  /**
   * Edge Function: `confirm-result` (the scoring, standings, draw and rating engines) stores the result once,
   * advances the winner, completes a tie, updates ratings; writes `audit_log`; alerts players and followers. Access:
   * the court's referee, or the organiser role; the caller must hold the lock as `submit` checks it. Realtime: `match:{matchId}`
   * (`result`, `status`); `court:{courtNumber}` (`assignment`); `tournament:{tournamentId}` (`standings`, `match`);
   * `alerts:{userId}`.
   */
  confirm: () => {
    throw new NotImplemented('scoring.confirm');
  },
  /**
   * Edge Function: `heartbeat` updates `referee_presence` (court, device label, queued_count, last_seen_at) and
   * `scorer_locks.heard_at` only for locks of the caller's session and device (SEC-04). Not Realtime presence: a
   * client could write presence for any court (SEC-05). Access: a referee whose `court` claim equals the court.
   * Realtime: `organiser:today` (`referee`).
   */
  heartbeat: () => {
    throw new NotImplemented('scoring.heartbeat');
  },
} satisfies ScoringApi;
