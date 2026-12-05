import type { AuthApi } from '../client';

import { NotImplemented } from './not-implemented';

/**
 * Supabase Auth for players, owners and organisers; a signed court token for referees.
 *
 * Sessions (SEC-11, SEC-19): Supabase's 1-hour access token with refresh-token rotation and reuse detection.
 * `SESSION_POLICY` (contract) is enforced server-side: the `session_guard()` SQL function, called by every RLS
 * policy of the organiser and owner roles, refuses a JWT whose `auth.sessions` row was created more than
 * `absoluteDays` ago or refreshed more than `idleHours` ago (Supabase's "Time-box user sessions" and "Inactivity
 * timeout" settings hold the player limits project-wide). Before `players.changeMobile`, `payments.processRefund`,
 * `setup.addOrganiser` and `setup.removeOrganiser` the Edge Function asks for a fresh email code (reauthentication).
 * Tokens live where supabase-js keeps them (web storage): the CSP of `security-headers.conf` (SEC-09) is what
 * keeps them from injected script. Nothing token-like goes in the `api/session` copy, and the web app ignores a
 * copy whose `expiresAt` has passed (`src/api/hooks/session.ts`).
 */
export const auth = {
  /**
   * Tables: `users`, `teams` (owner mobile), `organisers`. Supabase Auth `getSession()` plus one select for roles
   * and teams; a referee session is the court token kept in session storage, with `exp` at venue midnight. A
   * token past `exp`, or past `SESSION_POLICY` for its role, answers null. Access: the caller's own row (`id =
   * auth.uid()`). Realtime: none.
   */
  getSession: () => {
    throw new NotImplemented('auth.getSession');
  },
  /**
   * Tables: `settings` (key `login_codes`). Access: RLS select for anyone, through the view `player_login_channels`
   * that shows only the channels that are on. Realtime: none.
   */
  getLoginChannels: () => {
    throw new NotImplemented('auth.getLoginChannels');
  },
  /**
   * Edge Function: `request-code` (Supabase Auth OTP by SMS or email; WhatsApp through the provider). Checks
   * `teams.owner_mobile` for owners, `organisers.email` for organisers, `settings.login_codes` for players.
   * SEC-06: an unregistered owner mobile or organiser email answers the same `CodeRequest` (same fields, same
   * timing: do the lookup and a dummy insert either way) and nothing is sent; `isNewAccount` is only ever true
   * for a player login. SEC-01, rate limits in `code_requests` (one row per request: `destination_hash`, `ip`,
   * `requested_at`, `verified_at`, `failed`; the code only as a hash): per destination at most
   * `CODE_POLICY.requestsPerHour` and `requestsPerDay` requests not followed by a login; the wait before the next
   * doubles from 30 s up to 15 minutes; an unverified request blocks the next until its resend time even with no
   * attempts left; per IP at most `requestsPerDevicePerHour` (and a bot challenge, Cloudflare Turnstile or
   * hCaptcha, after 3 from one IP); a destination in `code_locks` answers `too_many_attempts`. Supabase Auth's
   * own OTP rate limits stay on as well. Access: anyone; the function decides. Realtime: none.
   */
  requestCode: () => {
    throw new NotImplemented('auth.requestCode');
  },
  /**
   * Edge Function: `request-code` with the request id; counts resends in `code_requests`, each doubling the wait
   * (SEC-01). Request ids are UUID v4 (SEC-18). Access: anyone holding the request id. Realtime: none.
   */
  resendCode: () => {
    throw new NotImplemented('auth.resendCode');
  },
  /**
   * Edge Function: `verify-code` (Supabase Auth `verifyOtp`), compares the code hash in constant time, counts
   * failures per request and per destination across requests (SEC-01: a new request gets only what is left of
   * `CODE_POLICY.failuresPerHour`; reaching it writes `code_locks` for `destinationLockSeconds`); a right code
   * sets `verified_at`, which clears the destination's history. Creates `users` and `players` rows on a first
   * login. Access: anyone holding the request id. Realtime: none.
   */
  verifyCode: () => {
    throw new NotImplemented('auth.verifyCode');
  },
  /**
   * Edge Function: `referee-login`. Compares the PIN with `court_pins.pin_hash` (pgcrypto `crypt(pin,
   * gen_salt('bf'))`), counts failures in `court_pin_attempts` (court, IP, venue day, failed, locked_until) and
   * signs a JWT with the claims `court` and `jti` (the session id a scorer lock binds to) that lasts the venue day.
   * SEC-02, SEC-03, server-side rate limit: every `CODE_POLICY.pinMaxAttempts` misses from one IP lock that
   * court for that IP for `pinLockSteps` (1, 5, 15, then 60 minutes); the count is kept for the venue day and
   * a lock never resets it; a right PIN resets that IP's count. Other IPs and live sessions are untouched, so a
   * stranger cannot lock the referee out. Every lock, and every `pinAlertEvery` misses on a court from all IPs,
   * sends `pin_lockout` on `organiser:today`. `court_pins` is readable by no role. Access: anyone. Realtime:
   * `organiser:today` (`pin_lockout`).
   */
  loginReferee: () => {
    throw new NotImplemented('auth.loginReferee');
  },
  /**
   * Tables: `users.active_role`. Update, then refresh the session so the JWT carries the role. Access: own row, and
   * only to a role the user holds. Realtime: none.
   */
  switchRole: () => {
    throw new NotImplemented('auth.switchRole');
  },
  /**
   * Supabase Auth `signOut()`; for a referee, the court token is dropped and the session's `scorer_locks` deleted
   * (SEC-23; the web app clears the device's court data once its queue is empty). Access: anyone. Realtime:
   * `match:{matchId}` (`scorer`, null) for each lock released.
   */
  logout: () => {
    throw new NotImplemented('auth.logout');
  },
} satisfies AuthApi;
