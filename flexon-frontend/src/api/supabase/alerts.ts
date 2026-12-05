import type { AlertsApi } from '../client';

import { NotImplemented } from './not-implemented';

/** In-site alerts, follows, push subscriptions and the outbox of transactional messages. */
export const alerts = {
  /**
   * Tables: `alerts`. Access: RLS: own rows (`user_id = auth.uid()`). Realtime: `alerts:{userId}`.
   */
  list: () => {
    throw new NotImplemented('alerts.list');
  },
  /**
   * Tables: `alerts` (count where not `is_read`). Access: RLS: own rows. Realtime: `alerts:{userId}`.
   */
  getUnreadCount: () => {
    throw new NotImplemented('alerts.getUnreadCount');
  },
  /**
   * Tables: `alerts.is_read` (update). Access: RLS: own rows. Realtime: `alerts:{userId}` (`read`).
   */
  markRead: () => {
    throw new NotImplemented('alerts.markRead');
  },
  /**
   * Tables: `follows`. Access: RLS: own rows. Realtime: none.
   */
  getFollows: () => {
    throw new NotImplemented('alerts.getFollows');
  },
  /**
   * RPC: `follow(input)` upserts `follows` and reads `users.first_followed_at` to answer `isFirstFollow`. Access:
   * RLS: own rows. Realtime: none.
   */
  follow: () => {
    throw new NotImplemented('alerts.follow');
  },
  /**
   * Tables: `follows` (delete). Access: RLS: own rows. Realtime: none.
   */
  unfollow: () => {
    throw new NotImplemented('alerts.unfollow');
  },
  /**
   * RPC: `merge_follows(match_ids, tournaments)` upserts `follows` for the caller. Access: RLS: own rows. Realtime:
   * none.
   */
  mergeFollows: () => {
    throw new NotImplemented('alerts.mergeFollows');
  },
  /**
   * Tables: `push_subscriptions` (upsert or delete by endpoint). Access: RLS: own rows. Realtime: none.
   */
  setPush: () => {
    throw new NotImplemented('alerts.setPush');
  },
  /**
   * Edge Function: `notify` inserts into `outbox`; a worker sends by WhatsApp, SMS or email and sets the status.
   * A `partner_link` goes through `resend-partner-link` (`entries.resendPartnerLink`'s checks and wait).
   * Access: own entries, payments and team for players and owners; anything for the organiser role. Realtime: none.
   */
  notify: () => {
    throw new NotImplemented('alerts.notify');
  },
  /**
   * View: `outbox_public` over `outbox`, without the body column. Access: organiser role (`is_organiser()`).
   * Realtime: none.
   */
  listOutbox: () => {
    throw new NotImplemented('alerts.listOutbox');
  },
} satisfies AlertsApi;
