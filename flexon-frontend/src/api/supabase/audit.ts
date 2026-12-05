import type { AuditApi } from '../client';

import { NotImplemented } from './not-implemented';

/** The append-only activity log. */
export const audit = {
  /**
   * Tables: `audit_log` (insert only, by triggers and functions; no update or delete policy). Access: organiser role
   * (`is_organiser()`). Realtime: `organiser:today` (`activity`).
   */
  list: () => {
    throw new NotImplemented('audit.list');
  },
} satisfies AuditApi;
