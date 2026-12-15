import type { SiteApi } from '../client';

import { NotImplemented } from './not-implemented';

/** The FLEXON home's four businesses (D-31) and its sliding text (D-35). */
export const site = {
  /**
   * Tables: `site_businesses` ordered by `position`, with each `photo_media_id`'s public URL from the `site-media`
   * bucket. Access: anyone (`select` for `anon` and `authenticated`). Realtime: `site:home` (`home`).
   */
  getHome: () => {
    throw new NotImplemented('site.getHome');
  },
  /**
   * RPC `update_site_business(key, title, line, status, photo_id, action_label)` (security definer): refuses a status
   * other than `active` for `play` (`play_status_locked`, also a check constraint), checks the photo is a
   * `site_photo` of the key, updates the row and writes `audit_log` (`site_edit`, before and after).
   * Access: organiser role (`is_organiser()`). Realtime: `site:home` (`home`, from the table's trigger).
   */
  updateBusiness: () => {
    throw new NotImplemented('site.updateBusiness');
  },
  /**
   * RPC `reorder_site_businesses(keys)` (security definer): sets `position` for the four keys in one statement
   * (each key once) and writes `audit_log` (`site_edit`, the order before and after). Access: organiser role
   * (`is_organiser()`). Realtime: `site:home` (`home`, from the table's trigger).
   */
  reorderBusinesses: () => {
    throw new NotImplemented('site.reorderBusinesses');
  },
  /**
   * RPC `site_ticker()` (security definer, stable): reads `site_ticker_items` in `position` order, keeps messages that
   * are enabled and inside `starts_at` and `ends_at` by `now()`, and expands each enabled fact from published
   * tournaments (`tournaments`, `matches`, the entries summary). Access: anyone (`execute` for `anon` and
   * `authenticated`; the table itself is organiser only). Realtime: `site:home` (`ticker`), and each `watch`
   * tournament's `tournament:{id}` channel.
   */
  getTicker: () => {
    throw new NotImplemented('site.getTicker');
  },
  /**
   * Table: `site_ticker_items` ordered by `position`, every row. Access: organiser role (`select` with
   * `is_organiser()`). Realtime: `site:home` (`ticker`).
   */
  getTickerSettings: () => {
    throw new NotImplemented('site.getTickerSettings');
  },
  /**
   * RPC `update_site_ticker(items jsonb)` (security definer): checks the order (each fact once, messages unique, ends
   * after starts), replaces the rows of `site_ticker_items` in one statement, and writes `audit_log` (`ticker_edit`,
   * before and after) when anything changed. Access: organiser role (`is_organiser()`). Realtime: `site:home`
   * (`ticker`, from the table's trigger).
   */
  updateTickerSettings: () => {
    throw new NotImplemented('site.updateTickerSettings');
  },
  /**
   * RPC `site_live_streams()` (security definer, stable): reads `site_live_stream_settings.is_on` and, when on, the
   * enabled rows of `site_live_streams` in `position` order, each as its parsed `source` (video or channel id), never
   * the raw link. Access: anyone (`execute` for `anon` and `authenticated`; the tables are organiser only).
   * Realtime: `site:home` (`streams`).
   */
  getLiveStreams: () => {
    throw new NotImplemented('site.getLiveStreams');
  },
  /**
   * Tables: `site_live_stream_settings` (one row: `is_on`, `updated_at`) and `site_live_streams` ordered by `position`,
   * every row. Access: organiser role (`select` with `is_organiser()`). Realtime: `site:home` (`streams`).
   */
  getLiveStreamSettings: () => {
    throw new NotImplemented('site.getLiveStreamSettings');
  },
  /**
   * RPC `update_site_live_streams(is_on, streams jsonb)` (security definer): checks at most 6, ids unique, titles 2 to
   * 60 characters and each link a YouTube video or channel link, replaces the rows in one statement, and writes
   * `audit_log` (`site_edit`, before and after) when anything changed. Access: organiser role (`is_organiser()`).
   * Realtime: `site:home` (`streams`, from the tables' trigger).
   */
  updateLiveStreamSettings: () => {
    throw new NotImplemented('site.updateLiveStreamSettings');
  },
} satisfies SiteApi;
