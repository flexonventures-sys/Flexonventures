import { createBuilder } from './builder';
import { seedAlerts } from './alerts';
import { seedDiwali } from './diwali';
import { seedHistory } from './history';
import { seedKolkata, seedPlayedTo21 } from './kolkata';
import { seedLeague } from './league';
import type { Seed } from './schema';
import { seedSite, seedSiteTicker } from './site';
import { seedVenue } from './venue';

export { SNAPSHOT_TIME, VENUE_TIME_ZONE, seedClock } from './clock';
export { SeedSchema, CourtRecordSchema, RefereePresenceSchema, BusinessRecordSchema } from './schema';
export type { Seed, CourtRecord, BusinessRecord } from './schema';
export { DEMO, hashPin } from './venue';

/**
 * The Kolkata dataset as one relational store. Deterministic: the same venue day gives the same seed.
 * Every date is an offset from the matchday of `now` (D-04): `now`'s calendar day at the venue is day 3
 * of the Kolkata Open, and the state is the one true at `anchor.snapshotAt` (12:06 PM that day).
 */
export function buildSeed(now: Date): Seed {
  const builder = createBuilder(now);
  seedVenue(builder);
  seedKolkata(builder);
  seedDiwali(builder);
  seedLeague(builder);
  seedHistory(builder);
  seedAlerts(builder);
  seedPlayedTo21(builder);
  seedSite(builder);
  seedSiteTicker(builder);
  return builder.seed;
}
