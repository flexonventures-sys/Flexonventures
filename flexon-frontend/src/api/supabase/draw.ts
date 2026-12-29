import type { DrawApi } from '../client';

import { NotImplemented } from './not-implemented';

/** One draw a category: groups, standings and the knockout bracket. */
export const draw = {
  /**
   * Tables: `draws`, `entries`. Access: RLS select for anyone where `status = 'confirmed'`; drafts for the organiser
   * role. Realtime: `tournament:{tournamentId}` (`draw`).
   */
  get: () => {
    throw new NotImplemented('draw.get');
  },
  /**
   * Edge Function: `generate-draw` (the draw engine's `makeGroups` over confirmed entries and their seeds) upserts a
   * draft row in `draws` with `third_place` (`groupKnockout` and `seededKnockout` read it). Access: organiser role (`is_organiser()`). Realtime: `tournament:{tournamentId}` (`draw`).
   */
  generate: () => {
    throw new NotImplemented('draw.generate');
  },
  /**
   * RPC: `set_seeds(category_id, entry_ids)` updates `entries.seed`, refused once `draws.status = 'confirmed'`;
   * writes `audit_log` (`draw_edit`, seeds before and after). Access: organiser role (`is_organiser()`). Realtime:
   * `tournament:{tournamentId}` (`updated`).
   */
  setSeeds: () => {
    throw new NotImplemented('draw.setSeeds');
  },
  /**
   * Edge Function: `swap-draw` (the draw engine's `swapEntries`) on a draft row of `draws`. Access: organiser role
   * (`is_organiser()`). Realtime: `tournament:{tournamentId}` (`draw`).
   */
  swap: () => {
    throw new NotImplemented('draw.swap');
  },
  /**
   * RPC: `confirm_draw(category_id)` sets `status` and `confirmed_at`, builds the bracket; writes `audit_log`.
   * Access: organiser role (`is_organiser()`). Realtime: `tournament:{tournamentId}` (`draw`).
   */
  confirm: () => {
    throw new NotImplemented('draw.confirm');
  },
  /**
   * Edge Function: `standings` (the standings engine over completed `matches` of the category's groups, with
   * withdrawn `entries` as `removed`, and the engine's tie-break order). Access:
   * anyone, once the draw is confirmed. Realtime: `tournament:{tournamentId}` (`standings`).
   */
  getStandings: () => {
    throw new NotImplemented('draw.getStandings');
  },
  /**
   * Tables: `draws.manual_order` (update); `audit_log`. Access: organiser role (`is_organiser()`). Realtime:
   * `tournament:{tournamentId}` (`standings`).
   */
  setManualOrder: () => {
    throw new NotImplemented('draw.setManualOrder');
  },
  /**
   * Edge Function: `bracket` (the draw engine's bracket joined with `matches` or, for a league, `ties`). Access:
   * anyone, once the draw is confirmed. Realtime: `tournament:{tournamentId}` (`draw`, `match`).
   */
  getBracket: () => {
    throw new NotImplemented('draw.getBracket');
  },
  /**
   * Edge Function: `set-knockout-side` (the draw engine's `setSlot`) updates the side of the `matches` row, clears
   * results downstream; writes `audit_log` (`draw_edit`). Access: organiser role (`is_organiser()`). Realtime:
   * `tournament:{tournamentId}` (`draw`).
   */
  setKnockoutSide: () => {
    throw new NotImplemented('draw.setKnockoutSide');
  },
  /**
   * Production runs it in the FLEXON backend (`/api/v1/rpc`, the rounds engine `src/lib/draw/rounds.ts`): inserts the
   * round's `matches` rows; writes `audit_log` (`draw_edit`). Access: organiser role. Realtime: `tournament:{tournamentId}`.
   */
  nextRound: () => {
    throw new NotImplemented('draw.nextRound');
  },
  /** Production runs it in the FLEXON backend (`/api/v1/rpc`): reads `draws`, `matches` and `entries`. Access: organiser role. Realtime: `tournament:{tournamentId}` (`standings`). */
  getSecondChance: () => {
    throw new NotImplemented('draw.getSecondChance');
  },
  /**
   * Production runs it in the FLEXON backend (`/api/v1/rpc`): inserts the category, its `entries`, `draws` and `matches`
   * rows; writes `audit_log` (`draw_confirm`). Access: organiser role. Realtime: `tournament:{tournamentId}` (`draw`, `schedule`).
   */
  makeSecondChance: () => {
    throw new NotImplemented('draw.makeSecondChance');
  },
} satisfies DrawApi;
