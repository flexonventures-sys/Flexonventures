import type { Instant, LocalDate } from '../../../contract';

export const VENUE_TIME_ZONE = 'Asia/Kolkata';
/** shortcut: India has one zone with no daylight saving, so the seed adds 5:30 itself; use the format engine if a venue elsewhere is ever seeded. */
const VENUE_OFFSET_MINUTES = 330;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** The time of the matchday at which the seeded state is exactly true: just after the newest alert (12:05 PM). */
export const SNAPSHOT_TIME = '12:06';

/**
 * The rolling matchday (D-04). Day 0 is the venue's calendar day of `now`: day 3 of the Kolkata Open.
 * Every date of the seed is a day offset from it plus a wall-clock time at the venue.
 */
export interface SeedClock {
  /** The venue's date `offset` days from the matchday. */
  day(offset: number): LocalDate;
  /** Milliseconds of a venue wall-clock time ("15:00") on the day `offset` days from the matchday. */
  ms(offset: number, time: string): number;
  /** The same as an ISO instant in UTC. */
  at(offset: number, time: string): Instant;
  snapshotMs: number;
}

export const iso = (ms: number): Instant => new Date(ms).toISOString();

export function seedClock(now: Date): SeedClock {
  const venueNow = new Date(now.getTime() + VENUE_OFFSET_MINUTES * MINUTE);
  const midnight = Date.UTC(venueNow.getUTCFullYear(), venueNow.getUTCMonth(), venueNow.getUTCDate());
  const ms = (offset: number, time: string) => {
    const [hours = 0, minutes = 0] = time.split(':').map(Number);
    return midnight + offset * DAY + (hours * 60 + minutes - VENUE_OFFSET_MINUTES) * MINUTE;
  };
  return {
    day: (offset) => new Date(midnight + offset * DAY).toISOString().slice(0, 10),
    ms,
    at: (offset, time) => iso(ms(offset, time)),
    snapshotMs: ms(0, SNAPSHOT_TIME),
  };
}
