import type { TournamentsApi } from '../client';

import { NotImplemented } from './not-implemented';

/** Tournaments, their categories and their registration form. */
export const tournaments = {
  /**
   * Tables: `tournaments`, `categories`, `entries`, `follows`, `media`, `tournament_photos`. RPC
   * `tournament_views(filter, cursor, limit)` computes places, entry phase, the caller's action, the photo URLs
   * and the link paths. Access: RLS select for anyone where `published_at` is set.
   * Realtime: `tournament:{tournamentId}` (`updated`, `places`).
   */
  list: () => {
    throw new NotImplemented('tournaments.list');
  },
  /**
   * Tables: as `list`. RPC `tournament_view(id, invite_key)`. Access: RLS select for anyone where `published_at` is set.
   * A league's team category reads `is_offered = false` unless the caller is an organiser or `invite_key` matches
   * `captain_keys.key` (organiser-only table, never selectable by anyone else). Realtime: `tournament:{tournamentId}`.
   */
  get: () => {
    throw new NotImplemented('tournaments.get');
  },
  /**
   * Tables: `registration_forms`. Access: RLS select for anyone. Realtime: `tournament:{tournamentId}` (`updated`).
   */
  getForm: () => {
    throw new NotImplemented('tournaments.getForm');
  },
  /**
   * Tables: `tournaments`, `categories`. View `format_counts`. Access: RLS select for anyone. Realtime: none.
   */
  countByFormat: () => {
    throw new NotImplemented('tournaments.countByFormat');
  },
  /**
   * Tables: `tournaments` grouped by `sport` (published, not cancelled). Access: RLS select for anyone. Realtime: none.
   */
  countBySport: () => {
    throw new NotImplemented('tournaments.countBySport');
  },
  /**
   * Tables: `captain_keys` (tournament_id, key: `gen_random_bytes(16)` hex), `audit`. RPC
   * `new_captain_link(tournament_id)` replaces the key. Access: organisers only. Realtime: none.
   */
  newCaptainLink: () => {
    throw new NotImplemented('tournaments.newCaptainLink');
  },
  /**
   * Tables: `sports` (six fixed rows). Access: RLS select for anyone. Realtime: none.
   */
  listSports: () => {
    throw new NotImplemented('tournaments.listSports');
  },
  /**
   * RPC: `create_tournament(draft)` writes `tournaments`, `categories`, `registration_forms`, `tournament_photos`
   * and `audit_log` in one transaction, and moves the draft's `media` rows to the new tournament; unique on `tournaments.client_id`. Access: organiser role (`is_organiser()`). Realtime:
   * `tournament:{tournamentId}` (`updated`).
   */
  create: () => {
    throw new NotImplemented('tournaments.create');
  },
  /**
   * RPC: `update_tournament(id, patch)` refuses fields that are no longer free; sets `cover_photo_id` and the
   * ordered `tournament_photos(tournament_id, media_id, position)` rows (D-25); writes `audit_log`. Access:
   * organiser role (`is_organiser()`). Realtime: `tournament:{tournamentId}` (`updated`).
   */
  update: () => {
    throw new NotImplemented('tournaments.update');
  },
  /**
   * RPC: `save_categories(id, categories)`; a category with entries cannot be deleted (foreign key). Access:
   * organiser role (`is_organiser()`). Realtime: `tournament:{tournamentId}` (`updated`, `places`).
   */
  saveCategories: () => {
    throw new NotImplemented('tournaments.saveCategories');
  },
  /**
   * Tables: `registration_forms` (upsert), `audit_log`. Access: organiser role (`is_organiser()`). Realtime:
   * `tournament:{tournamentId}` (`updated`).
   */
  updateForm: () => {
    throw new NotImplemented('tournaments.updateForm');
  },
  /**
   * RPC: `set_entries_closed(id, is_closed, closes_at)` sets `registration_forms.closed_by_organiser_at`, deletes
   * unconfirmed `draws` on reopening; writes `audit_log`. Access: organiser role (`is_organiser()`). Realtime:
   * `tournament:{tournamentId}` (`updated`).
   */
  setEntriesClosed: () => {
    throw new NotImplemented('tournaments.setEntriesClosed');
  },
  /**
   * RPC: `publish_results(id)` checks every match is completed, sets `status`, `results_published_at` and
   * `champions`; alerts followers; writes `audit_log`. Access: organiser role (`is_organiser()`). Realtime:
   * `tournament:{tournamentId}` (`updated`); `alerts:{userId}`.
   */
  publishResults: () => {
    throw new NotImplemented('tournaments.publishResults');
  },
  /**
   * RPC: `cancel_tournament(id, reason)` sets `status`, creates `refunds` for paid entries; writes `audit_log`.
   * Access: organiser role (`is_organiser()`). Realtime: `tournament:{tournamentId}` (`updated`);
   * `organiser:entries` (`refund`).
   */
  cancel: () => {
    throw new NotImplemented('tournaments.cancel');
  },
  /**
   * RPC: `remove_tournament(id)` deletes the tournament and its rows (categories, form, entries, teams, ties,
   * draws, matches) when no order or payment names it and no match has started; writes `audit_log`.
   * Access: organiser role (`is_organiser()`). Realtime: `tournament:{tournamentId}` (`updated`).
   */
  remove: () => {
    throw new NotImplemented('tournaments.remove');
  },
  /**
   * RPC: `announcement_audience(tournament_id, category_ids)` counts the distinct users of `entries` (not withdrawn or
   * rejected) and `follows` of the tournament or the chosen categories. Access: organiser role (`is_organiser()`). Realtime: none.
   */
  previewAnnouncement: () => {
    throw new NotImplemented('tournaments.previewAnnouncement');
  },
  /**
   * Edge Function: `announce` inserts one `alerts` row (`kind = 'announcement'`) for each user of the same audience as
   * `previewAnnouncement`, sends browser push to their `push_subscriptions`, writes `audit_log` (`announcement`). Never
   * writes `outbox` (C-22). Access: organiser role (`is_organiser()`). Realtime: `alerts:{userId}` (`alert`).
   */
  announce: () => {
    throw new NotImplemented('tournaments.announce');
  },
} satisfies TournamentsApi;
