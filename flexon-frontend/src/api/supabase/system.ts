import type { SystemApi } from '../client';

import { NotImplemented } from './not-implemented';

/** The backend's clock. */
export const system = {
  /**
   * RPC: `server_clock()` answers `now()` and the venue's day in `app_settings.time_zone`. Access: anyone (no table
   * is read). Realtime: none; views read it again every few minutes and count from it.
   */
  now: () => {
    throw new NotImplemented('system.now');
  },
} satisfies SystemApi;
