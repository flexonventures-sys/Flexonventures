import type { EntriesApi } from '../client';

import { NotImplemented } from './not-implemented';

/** Entries, partner invites, the review list and the Entries tiles. */
export const entries = {
  /**
   * Tables: `entries`, `entry_players`, `players`, `teams`, `categories`. RPC `entry_views(filter, cursor, limit)`.
   * Access: RLS: a player's own entries (`created_by = auth.uid()` or a row in `entry_players`), an owner's team
   * entries (`owns_team(team_id)`), every row for the organiser role (`is_organiser()`). Realtime:
   * `organiser:entries` (`review`).
   */
  list: () => {
    throw new NotImplemented('entries.list');
  },
  /**
   * Tables: as `list`. Access: RLS as `list`. Realtime: none.
   */
  get: () => {
    throw new NotImplemented('entries.get');
  },
  /**
   * Edge Function: `create-entry`. Checks the entry phase, the category's places (row lock on `categories`),
   * duplicates (unique on `entry_players(category_id, player_id)` while the entry holds a place), eligibility and,
   * when the form asks for a photo, that `answers.photo` is the caller's own `entry_photo` row in `media`;
   * inserts `entries`, `partner_invites` and, when the fee is collected, `orders` (Razorpay order). Access: player
   * role; the entry is the caller's. Realtime: `tournament:{tournamentId}` (`places`).
   */
  create: () => {
    throw new NotImplemented('entries.create');
  },
  /**
   * RPC: `withdraw_entry(id, reason)` sets the status, creates the `refunds` row the policy gives, writes
   * `audit_log`, alerts the partner. Access: RLS: own entry, or own team's for an owner. Realtime:
   * `tournament:{tournamentId}` (`places`); `organiser:entries` (`refund`); `alerts:{userId}`.
   */
  withdraw: () => {
    throw new NotImplemented('entries.withdraw');
  },
  /**
   * RPC: `partner_invite(token)` (security definer) reads `partner_invites` by the hash of the token. Access: anyone
   * holding the token. Realtime: none.
   */
  getPartnerInvite: () => {
    throw new NotImplemented('entries.getPartnerInvite');
  },
  /**
   * RPC: `confirm_partner(token)` checks the hold, the caller's verified mobile against the invite and duplicates;
   * adds the `entry_players` row and moves the entry on. Access: player role; the caller's mobile must be the
   * invited one. Realtime: `organiser:entries` (`review`); `alerts:{userId}`.
   */
  confirmPartner: () => {
    throw new NotImplemented('entries.confirmPartner');
  },
  /**
   * Tables: `entries` (where `wants_partner`), `players`. View `partner_requests` with no contact fields. Access:
   * RLS select for anyone, only while `registration_forms.allows_partner_requests`. Realtime:
   * `tournament:{tournamentId}` (`updated`).
   */
  listPartnerRequests: () => {
    throw new NotImplemented('entries.listPartnerRequests');
  },
  /**
   * RPC: `add_desk_entry(input)` checks the category's eligibility (gender, `rating_ceiling`, `age_group`; an
   * `allow_exception` is logged) and `registration_forms.when_full = 'close'`, inserts `players` as needed, `entries`,
   * `entry_players` and, when paid, a `payments` row with the method `desk`; queues a confirmation in `outbox` for
   * each player's mobile; writes `audit_log`. Access:
   * organiser role (`is_organiser()`). Realtime: `tournament:{tournamentId}` (`places`).
   */
  addAtDesk: () => {
    throw new NotImplemented('entries.addAtDesk');
  },
  /**
   * RPC: `edit_entry(input)` changes the partner or the status, creates the refund when asked; writes `audit_log`;
   * alerts the players. Access: organiser role (`is_organiser()`). Realtime: `tournament:{tournamentId}` (`places`);
   * `alerts:{userId}`.
   */
  edit: () => {
    throw new NotImplemented('entries.edit');
  },
  /**
   * RPC: `decide_entries(ids, decision, reason, refund)` decides each row in its own savepoint, creates `teams` for
   * an approved league entry (C-37) and `refunds` for a rejected paid one; writes `audit_log`; queues confirmations
   * in `outbox`. Access: organiser role (`is_organiser()`). Realtime: `organiser:entries` (`review`, `refund`);
   * `tournament:{tournamentId}` (`places`); `alerts:{userId}`.
   */
  decide: () => {
    throw new NotImplemented('entries.decide');
  },
  /**
   * RPC: `promote_entry(id)` checks a place is free and the entry is first on the waitlist; writes `audit_log`.
   * Access: organiser role (`is_organiser()`). Realtime: `tournament:{tournamentId}` (`places`); `alerts:{userId}`.
   */
  promote: () => {
    throw new NotImplemented('entries.promote');
  },
  /**
   * RPC: `pair_entries(entry_id, partner_entry_id)` merges two entries that asked for a partner; writes `audit_log`.
   * Access: organiser role (`is_organiser()`). Realtime: `tournament:{tournamentId}` (`places`); `alerts:{userId}`.
   */
  pair: () => {
    throw new NotImplemented('entries.pair');
  },
  /**
   * View: `review_items` over `entries` (pending review), `teams` and `lineups` (submitted, tie not started).
   * Access: organiser role (`is_organiser()`). Realtime: `organiser:entries` (`review`).
   */
  listReviews: () => {
    throw new NotImplemented('entries.listReviews');
  },
  /**
   * RPC: `entries_summary(tournament_id)` sums `payments` and counts `entries` by category for the scope. Access:
   * organiser role (`is_organiser()`). Realtime: `organiser:entries` (`payment`, `refund`, `review`).
   */
  getSummary: () => {
    throw new NotImplemented('entries.getSummary');
  },
  /**
   * RPC: `check_in(entry_id, is_present)` sets or clears `entries.checked_in_at`; writes `audit_log` (`check_in`).
   * Access: organiser role (`is_organiser()`). Realtime: `organiser:today` (`board`); `tournament:{tournamentId}` (`updated`).
   */
  checkIn: () => {
    throw new NotImplemented('entries.checkIn');
  },
  /**
   * Edge Function: `resend-partner-link` checks the entry waits for its partner (`status = 'pending_partner'`, or the
   * hold ended on the waitlist) and `entries.partner_resend_at` has passed (`rate_limited` with `retryAt`), sets it
   * 10 minutes on, and inserts the `partner_link` into `outbox` to `partner_invite_mobile`; the link token is not
   * changed. Access: the entry's maker or a player in it (`entry_players.player_id = my_player_id()` or
   * `created_by = auth.uid()`), or `is_organiser()`. Realtime: none.
   */
  resendPartnerLink: () => {
    throw new NotImplemented('entries.resendPartnerLink');
  },
} satisfies EntriesApi;
