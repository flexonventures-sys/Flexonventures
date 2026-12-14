/**
 * Query keys and realtime channels, in one place. A key is `[namespace, method, input]`, straight from
 * `apiSpec`, so a method can never have two keys and a new method needs nothing added here.
 */
import type { z } from 'zod';

import { type ChannelName, type Session, channels } from '../../contract';
import type { ApiNamespace, ApiSpec, MethodKind, MethodSpec } from '../client';

type OfKind<N extends ApiNamespace, Kind extends MethodKind> = {
  [K in keyof ApiSpec[N]]: ApiSpec[N][K] extends MethodSpec<z.ZodType, z.ZodType, Kind> ? K : never;
}[keyof ApiSpec[N]] &
  string;
/** The methods of a namespace that read, and those that write. */
export type ReadName<N extends ApiNamespace> = OfKind<N, 'read'>;
export type WriteName<N extends ApiNamespace> = OfKind<N, 'write'>;

/**
 * Hooks take input as the schemas take it in (plain strings for ids, so a route param fits) and give back
 * what the schemas put out (D-C15). The adapter parses every input, which is what brands the ids.
 */
export type InputOf<N extends ApiNamespace, K extends keyof ApiSpec[N]> = ApiSpec[N][K] extends MethodSpec<infer I, z.ZodType> ? z.input<I> : never;
export type OutputOf<N extends ApiNamespace, K extends keyof ApiSpec[N]> = ApiSpec[N][K] extends MethodSpec<z.ZodType, infer O> ? z.output<O> : never;
/** The reads that answer one page of a list. */
export type PagedName<N extends ApiNamespace> = { [K in ReadName<N>]: OutputOf<N, K> extends { items: unknown[]; nextCursor: string | null } ? K : never }[ReadName<N>];

export const queryKeys = {
  /** Everything of a namespace: `invalidateQueries({ queryKey: queryKeys.namespace('matches') })`. */
  namespace: <N extends ApiNamespace>(namespace: N) => [namespace] as const,
  /** Every call of one method, whatever its input. */
  method: <N extends ApiNamespace, K extends ReadName<N>>(namespace: N, method: K) => [namespace, method] as const,
  /** One call. No input is `null`, so the key is the same however the hook was called. */
  of: <N extends ApiNamespace, K extends ReadName<N>>(namespace: N, method: K, input?: InputOf<N, K>) => [namespace, method, input ?? null] as const,
  session: ['auth', 'getSession', null] as const,
  /** The follows a visitor keeps on this device before logging in. */
  deviceFollows: ['alerts', 'getFollows', 'device'] as const,
};

/**
 * The channels a query listens to while it is mounted, from its input and from who is logged in. Only
 * channels the session may hear are asked for (`channelCatalogue`).
 */
export function channelsFor(namespace: ApiNamespace, input: unknown, session: Session | null): ChannelName[] {
  const of = (input ?? {}) as Record<string, unknown>;
  const found: ChannelName[] = [];
  const isOrganiser = session?.role === 'organiser';
  if (typeof of.matchId === 'string') found.push(channels.match(of.matchId));
  if (typeof of.tournamentId === 'string') found.push(channels.tournament(of.tournamentId));
  if (typeof of.court === 'number') found.push(channels.court(of.court));
  if (typeof of.teamId === 'string' && (isOrganiser || (session?.role === 'owner' && session.teamIds.some((id) => id === of.teamId)))) found.push(channels.team(of.teamId));
  if (namespace === 'alerts' && session?.userId) found.push(channels.alerts(session.userId));
  if (isOrganiser && ['organiser', 'audit', 'setup', 'matches'].includes(namespace)) found.push(channels.organiserToday);
  if (isOrganiser && ['organiser', 'entries', 'payments', 'enquiries'].includes(namespace)) found.push(channels.organiserEntries);
  if (namespace === 'site') found.push(channels.siteHome);
  return found;
}

/** What a successful write makes stale, by namespace. Realtime does the same for writes made elsewhere. */
export const STALE_AFTER: Record<ApiNamespace, readonly ApiNamespace[]> = {
  auth: [],
  tournaments: ['tournaments', 'entries', 'draw', 'schedule', 'matches', 'teams', 'payments', 'organiser', 'audit'],
  entries: ['entries', 'tournaments', 'payments', 'teams', 'players', 'alerts', 'organiser', 'audit'],
  players: ['players', 'entries', 'teams', 'audit'],
  teams: ['teams', 'matches', 'entries', 'tournaments', 'alerts', 'organiser', 'audit'],
  matches: ['matches', 'scoring', 'draw', 'teams', 'players', 'tournaments', 'alerts', 'organiser', 'audit'],
  scoring: ['matches', 'scoring', 'draw', 'teams', 'players', 'tournaments', 'organiser', 'audit'],
  // Seeds are on the entries (`seed`): a seeding change refreshes entry reads too (ORG-071).
  draw: ['draw', 'matches', 'tournaments', 'entries', 'audit'],
  schedule: ['schedule', 'matches', 'teams', 'tournaments', 'organiser', 'audit'],
  alerts: ['alerts'],
  payments: ['payments', 'entries', 'teams', 'tournaments', 'alerts', 'organiser', 'audit'],
  setup: ['setup', 'matches', 'organiser', 'audit'],
  enquiries: ['enquiries', 'audit'],
  audit: [],
  media: ['media', 'tournaments', 'teams', 'players', 'site'],
  organiser: [],
  system: [],
  site: ['site', 'audit'],
  guide: [],
};
/** Writes that happen many times a minute and are told by realtime: they make nothing stale by themselves. */
export const QUIET_WRITES: ReadonlySet<string> = new Set(['scoring.submit', 'scoring.heartbeat', 'scoring.claim', 'scoring.release', 'alerts.setPush', 'guide.ask']);
