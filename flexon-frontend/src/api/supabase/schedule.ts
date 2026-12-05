import type { ScheduleApi } from '../client';

import { NotImplemented } from './not-implemented';

/** The draft schedule and its publication. */
export const schedule = {
  /**
   * Tables: `schedule_drafts` (one row a tournament, slots as JSON). Access: organiser role (`is_organiser()`).
   * Realtime: none.
   */
  getDraft: () => {
    throw new NotImplemented('schedule.getDraft');
  },
  /**
   * Edge Function: `build-schedule` (the draw engine's fixtures, then the schedule engine's `buildSchedule`)
   * with `minRestMinutes`, replaces the row in `schedule_drafts`; `findClashes` uses the same rest. Access: organiser role (`is_organiser()`). Realtime: none.
   */
  build: () => {
    throw new NotImplemented('schedule.build');
  },
  /**
   * Edge Function: `move-slot` (the schedule engine's `moveSlot`) updates `schedule_drafts` and returns the clashes.
   * Access: organiser role (`is_organiser()`). Realtime: none.
   */
  moveSlot: () => {
    throw new NotImplemented('schedule.moveSlot');
  },
  /**
   * RPC: `publish_schedule(tournament_id)` inserts one `matches` row a slot (unique on `(tournament_id,
   * fixture_id)`), sets `schedule_published_at`; alerts entered players and followers; writes `audit_log`. Access:
   * organiser role (`is_organiser()`). Realtime: `tournament:{tournamentId}` (`schedule`); `alerts:{userId}`.
   */
  publish: () => {
    throw new NotImplemented('schedule.publish');
  },
} satisfies ScheduleApi;
