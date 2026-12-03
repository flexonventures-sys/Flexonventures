import { z } from 'zod';

import { InstantSchema, LocalDateSchema, TimeZoneSchema } from './common';

/**
 * The backend's clock: views count down and say "today" from this, never from the device's clock, which may
 * be wrong. `venueDate` is the day at the venue (`timeZone`) at `now`.
 */
export const ServerClockSchema = z.object({ now: InstantSchema, venueDate: LocalDateSchema, timeZone: TimeZoneSchema });
export type ServerClock = z.infer<typeof ServerClockSchema>;
