import { z } from 'zod';

import { AlertSchema } from './alert';
import { AuditEntrySchema } from './audit';
import { InstantSchema } from './common';
import {
  AlertIdSchema,
  CategoryIdSchema,
  CourtNumberSchema,
  EnquiryIdSchema,
  MatchIdSchema,
  PaymentIdSchema,
  RefundIdSchema,
  ScorerLockIdSchema,
  TeamIdSchema,
  TieIdSchema,
  TournamentIdSchema,
} from './ids';
import { ConfirmedResultSchema, MatchSlotSchema, MatchStatusSchema, RefereeConnectionSchema, SuspensionSchema } from './match';
import { CourtStateSchema } from './organiser';
import { LineupStatusSchema, MatchEventSchema, MatchStateSchema, PlacesSchema, WindowStateSchema } from './rules';

/** `match:{matchId}`: everything the match centre and the scorer show. */
export const MatchChannelEventSchema = z.discriminatedUnion('type', [
  /** The log changed. `last` is the event that was added; null when a rally was undone. */
  z.object({
    type: z.literal('score'),
    matchId: MatchIdSchema,
    score: MatchStateSchema,
    eventCount: z.number().int().min(0),
    last: MatchEventSchema.nullable(),
  }),
  z.object({ type: z.literal('status'), matchId: MatchIdSchema, status: MatchStatusSchema, at: InstantSchema }),
  /** Confirmed, awarded as a walkover, or corrected. */
  z.object({ type: z.literal('result'), matchId: MatchIdSchema, result: ConfirmedResultSchema, isCorrection: z.boolean() }),
  z.object({ type: z.literal('moved'), matchId: MatchIdSchema, from: MatchSlotSchema, to: MatchSlotSchema }),
  /** The scoring device changed (REF-012): the new lock's opaque id, or null. Never a device id (SEC-04). */
  z.object({ type: z.literal('scorer'), matchId: MatchIdSchema, lockedBy: ScorerLockIdSchema.nullable() }),
  /** Play was suspended (`suspension`) or resumed (null) by the organiser (ORG-075). */
  z.object({ type: z.literal('suspension'), matchId: MatchIdSchema, suspension: SuspensionSchema.nullable() }),
]);
export type MatchChannelEvent = z.infer<typeof MatchChannelEventSchema>;

/** `court:{n}`: the match events of whatever is on the court, plus what is on it and what is next. */
export const CourtEventSchema = z.discriminatedUnion('type', [
  ...MatchChannelEventSchema.options,
  z.object({
    type: z.literal('assignment'),
    court: CourtNumberSchema,
    state: CourtStateSchema,
    matchId: MatchIdSchema.nullable(),
    nextMatchId: MatchIdSchema.nullable(),
  }),
]);
export type CourtEvent = z.infer<typeof CourtEventSchema>;

/** `tournament:{tournamentId}`: small signals; lists refetch or patch their cache. */
export const TournamentEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('updated'), tournamentId: TournamentIdSchema }),
  z.object({ type: z.literal('places'), tournamentId: TournamentIdSchema, categoryId: CategoryIdSchema, places: PlacesSchema }),
  z.object({ type: z.literal('draw'), tournamentId: TournamentIdSchema, categoryId: CategoryIdSchema }),
  z.object({ type: z.literal('schedule'), tournamentId: TournamentIdSchema }),
  z.object({ type: z.literal('standings'), tournamentId: TournamentIdSchema, categoryId: CategoryIdSchema }),
  z.object({
    type: z.literal('match'),
    tournamentId: TournamentIdSchema,
    matchId: MatchIdSchema,
    status: MatchStatusSchema,
    score: MatchStateSchema,
  }),
]);
export type TournamentEvent = z.infer<typeof TournamentEventSchema>;

/** `alerts:{userId}`: only that user may subscribe. */
export const AlertsEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('alert'), alert: AlertSchema, unread: z.number().int().min(0) }),
  z.object({ type: z.literal('read'), alertIds: z.array(AlertIdSchema), unread: z.number().int().min(0) }),
]);
export type AlertsEvent = z.infer<typeof AlertsEventSchema>;

/** `team:{teamId}`: the team's owner and organisers. Never carries the other team's lineup before the start. */
export const TeamEventSchema = z.discriminatedUnion('type', [
  /** The tie moved or its window changed state. */
  z.object({ type: z.literal('tie'), teamId: TeamIdSchema, tieId: TieIdSchema, window: WindowStateSchema }),
  z.object({ type: z.literal('lineup'), teamId: TeamIdSchema, tieId: TieIdSchema, standing: LineupStatusSchema }),
  z.object({ type: z.literal('squad'), teamId: TeamIdSchema }),
  z.object({ type: z.literal('access'), teamId: TeamIdSchema, isAccessOn: z.boolean() }),
  z.object({ type: z.literal('fee'), teamId: TeamIdSchema, paymentId: PaymentIdSchema }),
]);
export type TeamEvent = z.infer<typeof TeamEventSchema>;

/** `organiser:today` and `organiser:entries`: organisers only. */
export const OrganiserEventSchema = z.discriminatedUnion('type', [
  /** Something on the day board changed: refetch `organiser.getDayBoard`. */
  z.object({ type: z.literal('board') }),
  /** A court's scoring device sent a heartbeat, or missed three. */
  z.object({ type: z.literal('referee'), court: CourtNumberSchema, referee: RefereeConnectionSchema }),
  z.object({ type: z.literal('needs_you'), count: z.number().int().min(0) }),
  /** A new line of the activity log. */
  z.object({ type: z.literal('activity'), entry: AuditEntrySchema }),
  z.object({ type: z.literal('review'), reviewCount: z.number().int().min(0) }),
  z.object({ type: z.literal('payment'), paymentId: PaymentIdSchema }),
  z.object({ type: z.literal('refund'), refundId: RefundIdSchema }),
  z.object({ type: z.literal('enquiry'), enquiryId: EnquiryIdSchema }),
  /**
   * SEC-02, SEC-03: wrong PINs on a court. Sent when a device's login for the court locks (`lockedUntil`), and at
   * every `CODE_POLICY.pinAlertEvery` wrong PINs from all devices that day (`lockedUntil` null). A live
   * session is never ended by it; a new PIN (`setup.setPin`) clears every lock of the court.
   */
  z.object({ type: z.literal('pin_lockout'), court: CourtNumberSchema, failedToday: z.number().int().min(1), lockedUntil: InstantSchema.nullable() }),
]);
export type OrganiserEvent = z.infer<typeof OrganiserEventSchema>;

/**
 * `site:home`: the FLEXON home's businesses changed (`home`, D-31; `site.getHome` reads them again), or its sliding
 * text did (`ticker`, D-35; `site.getTicker` reads it again), or Live on PLAY did (`streams`; `site.getLiveStreams` reads it again).
 */
export const SiteEventSchema = z.discriminatedUnion('type', [z.object({ type: z.literal('home') }), z.object({ type: z.literal('ticker') }), z.object({ type: z.literal('streams') })]);
export type SiteEvent = z.infer<typeof SiteEventSchema>;

/** Event schema by channel prefix (the part before the colon). */
export const channelEventSchemas = {
  match: MatchChannelEventSchema,
  court: CourtEventSchema,
  tournament: TournamentEventSchema,
  alerts: AlertsEventSchema,
  team: TeamEventSchema,
  organiser: OrganiserEventSchema,
  site: SiteEventSchema,
} as const;
export type ChannelPrefix = keyof typeof channelEventSchemas;

/**
 * Who may subscribe, and what the name looks like. Printed in docs/api-contract.md.
 *
 * SEC-05: every channel is read-only for clients. Events come only from the backend: database changes
 * (`postgres_changes`, `realtime.broadcast_changes` in a trigger) or a broadcast sent server-side by an Edge
 * Function with `realtime.send`. Every channel is a private Realtime channel (`config: { private: true }`);
 * RLS on `realtime.messages` gives `select` by topic as `access` says and has no `insert` policy for `anon` or
 * `authenticated`, so a client cannot send on any topic, public ones included. The web app still checks every
 * payload against `channelEventSchemas` before a handler sees it.
 */
export const channelCatalogue: { [P in ChannelPrefix]: { pattern: string; access: string; backend: string } } = {
  match: {
    pattern: 'match:{matchId}',
    access: 'Anyone may listen (`select` for `anon` and `authenticated` on topics `match:%`). Nobody may send.',
    backend: 'Private channel. Broadcast by the `submit-score` and `confirm-result` Edge Functions (`realtime.send`) and a trigger on `matches` (`realtime.broadcast_changes`). `scorer` carries the lock id, never a device id.',
  },
  court: {
    pattern: 'court:{courtNumber}',
    access: "Anyone may listen (`select` on topics `court:%`); a referee's scorer listens to its own court. Nobody may send.",
    backend: 'Private channel. Broadcast server-side like `match`; `assignment` from a trigger on `matches` (status, court, called_at).',
  },
  tournament: {
    pattern: 'tournament:{tournamentId}',
    access: 'Anyone may listen (`select` on topics `tournament:%`). Nobody may send.',
    backend: 'Private channel. Broadcast from triggers on `entries`, `draws`, `matches` (`realtime.broadcast_changes`).',
  },
  alerts: {
    pattern: 'alerts:{userId}',
    access: 'That user only (`select` where the topic is `alerts:` and `auth.uid()`). Nobody may send.',
    backend: 'Postgres changes on `alerts`, RLS `user_id = auth.uid()`.',
  },
  team: {
    pattern: 'team:{teamId}',
    access: "The team's owner, and organisers. Nobody may send.",
    backend: 'Private channel; `select` on `realtime.messages` when `teams.owner_user_id = auth.uid()` or the organiser role. Broadcast from triggers and Edge Functions only.',
  },
  organiser: {
    pattern: 'organiser:today | organiser:entries',
    access: 'Organisers only. Nobody may send.',
    backend: 'Private channel; `select` on `realtime.messages` for the organiser role. `referee` comes from the `heartbeat` Edge Function (presence is not used: a client could fake it), `pin_lockout` from `referee-login`.',
  },
  site: {
    pattern: 'site:home',
    access: 'Anyone may listen (`select` for `anon` and `authenticated` on the topic `site:home`). Nobody may send.',
    backend: 'Private channel. `home` from a trigger on `site_businesses` (`realtime.broadcast_changes`) after `site.updateBusiness` or `site.reorderBusinesses`; `ticker` from a trigger on `site_ticker_items` after `site.updateTickerSettings`; `streams` from a trigger on `site_live_streams` after `site.updateLiveStreamSettings`.',
  },
};

export type ChannelName =
  | `match:${string}`
  | `court:${number}`
  | `tournament:${string}`
  | `alerts:${string}`
  | `team:${string}`
  | 'organiser:today'
  | 'organiser:entries'
  | 'site:home';

export type ChannelEvent<C extends ChannelName> = C extends `${infer P}:${string}`
  ? P extends ChannelPrefix
    ? z.infer<(typeof channelEventSchemas)[P]>
    : never
  : never;

/** Build channel names here so a typo cannot subscribe to nothing. */
export const channels = {
  match: (matchId: string): `match:${string}` => `match:${matchId}`,
  court: (court: number): `court:${number}` => `court:${court}`,
  tournament: (tournamentId: string): `tournament:${string}` => `tournament:${tournamentId}`,
  alerts: (userId: string): `alerts:${string}` => `alerts:${userId}`,
  team: (teamId: string): `team:${string}` => `team:${teamId}`,
  organiserToday: 'organiser:today',
  organiserEntries: 'organiser:entries',
  siteHome: 'site:home',
} as const;

export type Unsubscribe = () => void;

/** The state of the realtime connection, for the referee's offline strip and the "reconnecting" hint. */
export const RealtimeStatusSchema = z.enum(['connected', 'reconnecting', 'offline']);
export type RealtimeStatus = z.infer<typeof RealtimeStatusSchema>;
