/**
 * The Supabase adapter: a stub (L-05, L-06). Every method of `ApiClient` is here with its signature and a
 * comment that names the tables, RPC or Edge Function it will use, the access rule (row-level security) and
 * the realtime channel that carries its changes. Each one throws `NotImplemented` with its own name;
 * `resolving` turns that into the client's typed `not_implemented` error.
 *
 * No key, URL or token belongs in this folder: the project URL and the publishable key come from
 * `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` at build time; every secret stays in Edge Functions.
 * Rules maths (scoring, standings, draw, schedule, windows, money) is `src/lib`, shared with the Edge Functions.
 */
import type { ApiClient } from '../client';

import { alerts } from './alerts';
import { audit } from './audit';
import { auth } from './auth';
import { draw } from './draw';
import { enquiries } from './enquiries';
import { entries } from './entries';
import { matches } from './matches';
import { media } from './media';
import { resolving } from './not-implemented';
import { organiser } from './organiser';
import { payments } from './payments';
import { players } from './players';
import { realtime } from './realtime';
import { schedule } from './schedule';
import { scoring } from './scoring';
import { setup } from './setup';
import { guide } from './guide';
import { site } from './site';
import { system } from './system';
import { teams } from './teams';
import { tournaments } from './tournaments';

export { NotImplemented } from './not-implemented';

export const supabaseClient: ApiClient = {
  adapter: 'supabase',
  auth: resolving(auth),
  tournaments: resolving(tournaments),
  entries: resolving(entries),
  players: resolving(players),
  teams: resolving(teams),
  matches: resolving(matches),
  scoring: resolving(scoring),
  draw: resolving(draw),
  schedule: resolving(schedule),
  alerts: resolving(alerts),
  payments: resolving(payments),
  setup: resolving(setup),
  enquiries: resolving(enquiries),
  audit: resolving(audit),
  media: resolving(media),
  organiser: resolving(organiser),
  system: resolving(system),
  site: resolving(site),
  guide: resolving(guide),
  realtime,
};
