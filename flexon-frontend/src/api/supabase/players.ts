import type { PlayersApi } from '../client';

import { NotImplemented } from './not-implemented';

/** Public profiles, and the logged-in player's private details. */
export const players = {
  /**
   * Tables: `players`. View `player_views` adds form and the live match. Access: RLS select for anyone; contact
   * columns live in `player_contacts`, never here. Realtime: none.
   */
  list: () => {
    throw new NotImplemented('players.list');
  },
  /**
   * Tables: `players`. View `player_views`. Access: RLS select for anyone. Realtime: none.
   */
  get: () => {
    throw new NotImplemented('players.get');
  },
  /**
   * Tables: `matches` (completed), `entries`, `entry_players`. View `player_results`. Access: RLS select for anyone.
   * Realtime: none.
   */
  listResults: () => {
    throw new NotImplemented('players.listResults');
  },
  /**
   * Tables: `entries`, `entry_players`, `tournaments`, `matches`. View `player_tournaments`. Access: RLS select for
   * anyone. Realtime: none.
   */
  listTournaments: () => {
    throw new NotImplemented('players.listTournaments');
  },
  /**
   * Tables: `players`, `player_contacts`. Access: RLS: own rows (`user_id = auth.uid()`). Realtime: none.
   */
  getMe: () => {
    throw new NotImplemented('players.getMe');
  },
  /**
   * Tables: `players`, `player_contacts` (update). The mobile column is not updatable. `photoId` is checked against
   * `media` (`purpose = 'profile_photo'`, `owner_id` = the player) and stored as `players.photo_media_id`.
   * Access: RLS: own rows. Realtime: none.
   */
  updateMe: () => {
    throw new NotImplemented('players.updateMe');
  },
  /**
   * Edge Function: `request-mobile-change` checks no other `player_contacts.mobile` or `users.mobile` has the number
   * (`conflict`), then sends a code to it through Supabase Auth's phone change (`auth.updateUser({ phone })`) on the
   * player's channel, with `auth.requestCode`'s limits per number and per IP (`code_requests`). Access: the logged-in
   * player (`auth.uid()`). Realtime: none.
   */
  requestMobileChange: () => {
    throw new NotImplemented('players.requestMobileChange');
  },
  /**
   * Edge Function: `confirm-mobile-change` verifies the code (`auth.verifyOtp({ type: 'phone_change' })`, wrong codes
   * counted as at login), checks the number is still free (`conflict`), updates `player_contacts.mobile` and
   * `mobile_verified_at`, `users.mobile` and `teams.owner_mobile` of the old number, writes `audit_log` (`player_edit`)
   * and queues `login_changed` in `outbox` to both numbers and the email (SEC-17). Access: the logged-in player,
   * own request only. Realtime: none.
   */
  confirmMobileChange: () => {
    throw new NotImplemented('players.confirmMobileChange');
  },
  /**
   * View: `player_directory` (`players` joined with `player_contacts`), searched by name, mobile or area. Access: organiser
   * role only (`is_organiser()`); `player_contacts` has no other select policy. Realtime: none.
   */
  listAll: () => {
    throw new NotImplemented('players.listAll');
  },
  /**
   * Tables: `players`, `player_contacts` (only the fields sent), `users.name`; writes `audit_log` (`player_edit`) with
   * before and after. Access: organiser role (`is_organiser()`). Realtime: none.
   */
  update: () => {
    throw new NotImplemented('players.update');
  },
  /**
   * Edge Function: `create-player` checks no `player_contacts.mobile`/`users.mobile` or email has the values
   * (`conflict`), inserts `players`, `player_contacts` (unverified) and `users`, and writes `audit_log`
   * (`player_edit`). Access: organiser role (`is_organiser()`). Realtime: none.
   */
  create: () => {
    throw new NotImplemented('players.create');
  },
  /**
   * Edge Function: `change-mobile` checks no other `player_contacts.mobile` has the number (`conflict`), updates
   * `player_contacts.mobile`, `users.mobile` and the auth identity, ends that user's sessions, writes `audit_log`
   * (`player_edit`, reason), and queues `login_changed` in `outbox` to the old and the new number and the profile
   * email (SEC-17). Needs a fresh email code from the organiser first (SEC-11). Access: organiser role (`is_organiser()`). Realtime: none.
   */
  changeMobile: () => {
    throw new NotImplemented('players.changeMobile');
  },
} satisfies PlayersApi;
