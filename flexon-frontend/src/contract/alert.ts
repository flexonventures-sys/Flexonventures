import { z } from 'zod';

import { InstantSchema, LocalDateSchema, PaiseSchema, PhoneSchema } from './common';
import { EntryStateSchema } from './entry';
import {
  AlertIdSchema,
  CategoryIdSchema,
  CourtNumberSchema,
  EntryIdSchema,
  MatchIdSchema,
  MessageIdSchema,
  PaymentIdSchema,
  TeamIdSchema,
  TieIdSchema,
  TournamentIdSchema,
  UserIdSchema,
} from './ids';
import { RefundStatusSchema } from './payment';
import { RoundSchema } from './round';
import { PairSchema, SideSchema } from './rules';

const SlotSchema = z.object({ startsAt: InstantSchema, court: CourtNumberSchema });

/**
 * What an alert says, as data: the views write the sentence from `src/copy` so it can be translated and so
 * times are formatted once. Every alert is caused by a real event (C-14).
 */
export const AlertBodySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('schedule_change'), matchId: MatchIdSchema, round: RoundSchema, from: SlotSchema, to: SlotSchema }),
  z.object({ kind: z.literal('court_change'), matchId: MatchIdSchema, round: RoundSchema, from: SlotSchema, to: SlotSchema }),
  z.object({ kind: z.literal('entries_closing'), closesAt: InstantSchema, placesLeft: z.number().int().min(0) }),
  z.object({ kind: z.literal('match_starting'), matchId: MatchIdSchema, round: RoundSchema, at: SlotSchema }),
  z.object({ kind: z.literal('game_won'), matchId: MatchIdSchema, winner: SideSchema, games: z.array(PairSchema) }),
  z.object({ kind: z.literal('result'), matchId: MatchIdSchema, winner: SideSchema, games: z.array(PairSchema), isWalkover: z.boolean(), isCorrection: z.boolean().optional() }),
  z.object({ kind: z.literal('schedule_published') }),
  z.object({ kind: z.literal('entry_update'), entryId: EntryIdSchema, status: EntryStateSchema }),
  z.object({ kind: z.literal('tie_moved'), tieId: TieIdSchema, from: SlotSchema, to: SlotSchema }),
  z.object({ kind: z.literal('lineup_window'), tieId: TieIdSchema, opensAt: InstantSchema, closesAt: InstantSchema }),
  z.object({ kind: z.literal('lineup_rejected'), tieId: TieIdSchema, reason: z.string() }),
  /** The tie started with no lineup, or a picked player left the squad and the lineup has a gap again. */
  z.object({ kind: z.literal('lineup_incomplete'), tieId: TieIdSchema, reason: z.enum(['missing', 'player_removed']) }),
  /** A refund was sent or declined (state machine 5). */
  z.object({ kind: z.literal('refund_update'), entryId: EntryIdSchema, status: RefundStatusSchema, amountPaise: PaiseSchema }),
  /** Step six: the results are published and the champions are on the tournament. */
  z.object({ kind: z.literal('results_published') }),
  /** ORG-074: the organiser's own words to the entered players and followers. */
  z.object({ kind: z.literal('announcement'), message: z.string().max(500) }),
  /** ORG-076: the tournament was postponed or its dates changed. */
  z.object({
    kind: z.literal('tournament_dates'),
    from: z.object({ startsOn: LocalDateSchema, endsOn: LocalDateSchema }),
    to: z.object({ startsOn: LocalDateSchema, endsOn: LocalDateSchema }),
  }),
]);
export type AlertBody = z.infer<typeof AlertBodySchema>;
export const AlertKindSchema = z.enum(AlertBodySchema.options.map((o) => o.shape.kind.value));

export const AlertLinkSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('match'), matchId: MatchIdSchema }),
  z.object({ type: z.literal('tournament'), tournamentId: TournamentIdSchema }),
  z.object({ type: z.literal('entry'), entryId: EntryIdSchema }),
  z.object({ type: z.literal('tie'), tieId: TieIdSchema }),
]);

/** `audience` is the view the alert belongs to: the Play bell lists `player`, the owner view lists `owner`. */
export const AlertSchema = z.object({
  id: AlertIdSchema,
  userId: UserIdSchema,
  audience: z.enum(['player', 'owner']),
  tournamentId: TournamentIdSchema.nullable(),
  tournamentName: z.string().nullable(),
  categoryName: z.string().nullable(),
  body: AlertBodySchema,
  link: AlertLinkSchema.nullable(),
  isRead: z.boolean(),
  createdAt: InstantSchema,
});
export type Alert = z.infer<typeof AlertSchema>;

/** A followed tournament is the whole tournament (`all`) or chosen categories. */
export const TournamentFollowSchema = z.object({
  tournamentId: TournamentIdSchema,
  categories: z.union([z.literal('all'), z.array(CategoryIdSchema).min(1)]),
});
export const FollowsSchema = z.object({
  userId: UserIdSchema,
  matchIds: z.array(MatchIdSchema),
  tournaments: z.array(TournamentFollowSchema),
});
export type Follows = z.infer<typeof FollowsSchema>;

export const FollowInputSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('match'), matchId: MatchIdSchema }),
  z.object({
    type: z.literal('tournament'),
    tournamentId: TournamentIdSchema,
    categories: TournamentFollowSchema.shape.categories,
    /** `add` (the default) adds to what is followed; `set` makes the follow exactly these categories, so narrowing is one call. */
    mode: z.enum(['add', 'set']).optional(),
  }),
]);
export const UnfollowInputSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('match'), matchId: MatchIdSchema }),
  z.object({ type: z.literal('tournament'), tournamentId: TournamentIdSchema }),
]);
/**
 * Questions-log 12: `isFirstFollow` is true once per person, on the follow that took them from following
 * nothing ever to following something. The view asks for notification permission at that moment.
 */
export const FollowResultSchema = z.object({ follows: FollowsSchema, isFirstFollow: z.boolean() });

/** Follows a visitor made before logging in, kept on the device, handed over once at login. */
export const MergeFollowsInputSchema = FollowsSchema.pick({ matchIds: true, tournaments: true });

export const AlertFilterSchema = z.object({
  audience: AlertSchema.shape.audience.optional(),
  isRead: z.boolean().optional(),
});

/** A browser push subscription (Push API); null switches push off for this device. */
export const PushSubscriptionInputSchema = z.object({
  subscription: z
    .object({ endpoint: z.url().max(1000), p256dh: z.string().max(200), auth: z.string().max(100) })
    .nullable(),
});

export const MarkReadInputSchema = z.object({ alertIds: z.union([z.literal('all'), z.array(AlertIdSchema).min(1)]) });
export const UnreadCountSchema = z.object({ unread: z.number().int().min(0) });

/**
 * C-22: transactional messages (not alerts) leave through one outbox. The body is never readable through
 * the API because it can hold a login code or a PIN.
 */
export const MessageKindSchema = z.enum([
  'login_code',
  'court_pin',
  'receipt',
  'invoice',
  'entry_confirmation',
  /** PLAY-032 step 5: the entry is in and waits for the partner or the organiser's review. */
  'entry_received',
  'partner_link',
  'owner_invite',
  'player_invite',
  'refund',
  /** SEC-17: a player's login mobile was changed by an organiser; sent to the old and the new number. */
  'login_changed',
]);
export const MessageChannelSchema = z.enum(['whatsapp', 'sms', 'email']);
export const OutboxMessageSchema = z.object({
  id: MessageIdSchema,
  kind: MessageKindSchema,
  channel: MessageChannelSchema,
  /** Masked: "+91 •••••• 2345" or "o••@flexonventures.in". */
  sentTo: z.string(),
  status: z.enum(['queued', 'sent', 'failed']),
  entryId: EntryIdSchema.nullable(),
  paymentId: PaymentIdSchema.nullable(),
  teamId: TeamIdSchema.nullable(),
  createdAt: InstantSchema,
});
export type OutboxMessage = z.infer<typeof OutboxMessageSchema>;

/** Ask for one transactional message to be sent again. Codes and PINs have their own methods. */
export const NotifyInputSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('receipt'), paymentId: PaymentIdSchema, channel: MessageChannelSchema }),
  z.object({ kind: z.literal('invoice'), paymentId: PaymentIdSchema, channel: MessageChannelSchema }),
  z.object({ kind: z.literal('entry_confirmation'), entryId: EntryIdSchema, channel: MessageChannelSchema }),
  z.object({ kind: z.literal('partner_link'), entryId: EntryIdSchema }),
  z.object({ kind: z.literal('owner_invite'), teamId: TeamIdSchema }),
  z.object({ kind: z.literal('player_invite'), teamId: TeamIdSchema, mobile: PhoneSchema }),
]);
