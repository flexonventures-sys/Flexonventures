import type { OrganiserApi } from '../client';

import { NotImplemented } from './not-implemented';

/** The organiser's day board. */
export const organiser = {
  /**
   * Edge Function: `day-board` (the schedule engine's `daySummary` and the window engine's `walkoverState` over
   * `matches`, `courts`, `referee_presence`, `ties`, `lineups`, `entries`). Access: organiser role
   * (`is_organiser()`). Realtime: `organiser:today` (`board`, `referee`, `needs_you`).
   */
  getDayBoard: () => {
    throw new NotImplemented('organiser.getDayBoard');
  },
  /**
   * Edge Function: `day-board` with `only = needs_you`. Access: organiser role (`is_organiser()`). Realtime:
   * `organiser:today` (`needs_you`).
   */
  listNeedsYou: () => {
    throw new NotImplemented('organiser.listNeedsYou');
  },
} satisfies OrganiserApi;
