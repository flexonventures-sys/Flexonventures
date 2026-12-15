import { z } from 'zod';

import {
  AlertSchema,
  AuditEntrySchema,
  BusinessSchema,
  CourtNumberSchema,
  CourtSchema,
  DataUrlSchema,
  DeviceIdSchema,
  DrawSchema,
  EnquirySchema,
  EntrySchema,
  FollowsSchema,
  InstantSchema,
  LineupSchema,
  LocalDateSchema,
  LoginCodeSettingsSchema,
  MatchEventSchema,
  MatchIdSchema,
  MatchSchema,
  MediaIdSchema,
  MediaSchema,
  OrderSchema,
  OrganiserAccountSchema,
  OutboxMessageSchema,
  PaymentSchema,
  PaymentsSetupSchema,
  PlayerContactSchema,
  PlayerSchema,
  RefundSchema,
  TickerSettingsSchema,
  LiveStreamSettingsSchema,
  RegistrationFormSchema,
  TeamSchema,
  TieSchema,
  TimeZoneSchema,
  TournamentIdSchema,
  TournamentSchema,
  UserSchema,
} from '../../../contract';

/**
 * A court as the backend stores it: the read shape without `hasPin`, plus the hash. This is the only place a
 * PIN lives, and only as a hash; no read schema of the contract has either.
 */
export const CourtRecordSchema = CourtSchema.omit({ hasPin: true }).extend({ pinHash: z.string().nullable() });
export type CourtRecord = z.infer<typeof CourtRecordSchema>;

/** The last heartbeat of a court's scoring device. */
export const RefereePresenceSchema = z.object({
  court: CourtNumberSchema,
  deviceId: DeviceIdSchema,
  lastSeenAt: InstantSchema,
  queuedCount: z.number().int().min(0),
});

/** A business of the FLEXON home as the backend keeps it (D-31): the read shape with the picture's id instead of the picture. Order is the array's. */
export const BusinessRecordSchema = BusinessSchema.omit({ photo: true }).extend({ photoId: MediaIdSchema.nullable() });
export type BusinessRecord = z.infer<typeof BusinessRecordSchema>;

/** Everything the mock backend holds: one array per table, in the shapes of the contract. */
export const SeedSchema = z.object({
  /** The rolling matchday (D-04): the venue's calendar day, and the instant the snapshot below is true at. */
  anchor: z.object({ matchday: LocalDateSchema, timeZone: TimeZoneSchema, snapshotAt: InstantSchema }),
  users: z.array(UserSchema),
  organisers: z.array(OrganiserAccountSchema),
  players: z.array(PlayerSchema),
  contacts: z.array(PlayerContactSchema),
  tournaments: z.array(TournamentSchema),
  forms: z.array(z.object({ tournamentId: TournamentIdSchema, form: RegistrationFormSchema })),
  entries: z.array(EntrySchema),
  teams: z.array(TeamSchema),
  ties: z.array(TieSchema),
  lineups: z.array(LineupSchema),
  draws: z.array(DrawSchema),
  matches: z.array(MatchSchema),
  /** The event log of every match that has started, by match id. The score is its replay. */
  logs: z.record(MatchIdSchema, z.array(MatchEventSchema)),
  courts: z.array(CourtRecordSchema),
  presence: z.array(RefereePresenceSchema),
  follows: z.array(FollowsSchema),
  alerts: z.array(AlertSchema),
  orders: z.array(OrderSchema),
  payments: z.array(PaymentSchema),
  refunds: z.array(RefundSchema),
  outbox: z.array(OutboxMessageSchema),
  audit: z.array(AuditEntrySchema),
  enquiries: z.array(EnquirySchema),
  settings: z.object({ loginCodes: LoginCodeSettingsSchema, payments: PaymentsSetupSchema }),
  /** The FLEXON home's four businesses, in order (D-31). */
  site: z.array(BusinessRecordSchema),
  /** The home's sliding text as the organiser set it (D-35): messages and fact switches, in order. */
  siteTicker: TickerSettingsSchema,
  /** Live on PLAY: the YouTube videos PLAY's home plays. Optional: a store saved before it existed has none (off). */
  siteStreams: LiveStreamSettingsSchema.optional(),
  /** Uploaded photos (D-25). The seed's are the FLEXON home's four pictures (`seed/site.ts`); tournament tiles show the court art. */
  media: z.array(MediaSchema),
  /** The bytes of each photo as a data URL, by media id: one storage cell each, like a match log. */
  mediaData: z.record(MediaIdSchema, DataUrlSchema),
});
export type Seed = z.infer<typeof SeedSchema>;
