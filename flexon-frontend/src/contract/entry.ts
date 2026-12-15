import { z } from 'zod';

import { InstantSchema, LocalDateSchema, PaiseSchema, PhoneSchema, TournamentStatusSchema } from './common';
import { ApiErrorSchema } from './errors';
import {
  CategoryIdSchema,
  EntryIdSchema,
  PaymentIdSchema,
  PlayerIdSchema,
  TeamIdSchema,
  TieIdSchema,
  TournamentIdSchema,
  UserIdSchema,
} from './ids';
import { PlayerRefSchema } from './player';
import { EntryStatusSchema } from './rules';

/**
 * The engine's six statuses plus `pending_payment`: the entry is made and its fee is not paid yet. Such an
 * entry holds no place; an adapter leaves it out before it calls the places engine. A player who asked for a
 * partner is `pending_partner` with `wantsPartner` set and no invite.
 */
export const EntryStateSchema = z.enum([...EntryStatusSchema.options, 'pending_payment']);
export type EntryState = z.infer<typeof EntryStateSchema>;

export const PartnerInviteSchema = z.object({
  name: z.string().min(1).max(80),
  mobile: PhoneSchema,
  holdUntil: InstantSchema,
  confirmedAt: InstantSchema.nullable(),
  /** PLAY-046: when the partner link may be sent again, `PARTNER_LINK_RESEND_MINUTES` after the last resend; null: now. */
  resendAvailableAt: InstantSchema.nullable().default(null),
});
/** PLAY-046: the wait after resending a partner link before it can be resent again. */
export const PARTNER_LINK_RESEND_MINUTES = 10;

/** The most answers one entry form takes (SEC-22): every field and question of the largest form, with room. */
export const ANSWERS_MAX = 40;

/**
 * One entry of one category: a player (singles), a pair (doubles, mixed) or a league team (`teamId`, no players).
 * A pair has one player until the partner confirms. `answers` is keyed by form field key or own question id.
 */
export const EntrySchema = z
  .object({
    id: EntryIdSchema,
    /** Shown to people as "#FX-2471". */
    number: z.string().regex(/^FX-\d{4,6}$/),
    tournamentId: TournamentIdSchema,
    categoryId: CategoryIdSchema,
    playerIds: z.array(PlayerIdSchema).max(2),
    teamId: TeamIdSchema.nullable(),
    seed: z.number().int().min(1).nullable(),
    status: EntryStateSchema,
    partnerInvite: PartnerInviteSchema.nullable(),
    wantsPartner: z.boolean(),
    /** SEC-22: at most `ANSWERS_MAX` answers, keyed as the form's fields and questions are (80 characters at most). */
    answers: z.record(z.string().min(1).max(80), z.string().max(500)).refine((answers) => Object.keys(answers).length <= ANSWERS_MAX, { message: 'Too many answers' }),
    acceptedRulesAt: InstantSchema.nullable(),
    paymentId: PaymentIdSchema.nullable(),
    /** When the fee was paid, online or at the desk; orders the waitlist (audit question 19). */
    paidAt: InstantSchema.nullable(),
    isPaidAtDesk: z.boolean(),
    /** ORG-070: when the entry was marked present at the desk; null when it is not checked in. A check-in counts on its own venue day. */
    checkedInAt: InstantSchema.nullable().default(null),
    createdBy: UserIdSchema,
    createdAt: InstantSchema,
    updatedAt: InstantSchema,
  })
  .refine((e) => (e.teamId === null) !== (e.playerIds.length === 0), {
    message: 'An entry is either a team or one or two players',
    path: ['playerIds'],
  });
export type Entry = z.infer<typeof EntrySchema>;

export const EntryViewSchema = EntrySchema.extend({
  players: z.array(PlayerRefSchema),
  teamName: z.string().nullable(),
  tournamentName: z.string(),
  categoryName: z.string(),
  feePaise: PaiseSchema,
  waitlistPosition: z.number().int().min(1).nullable(),
  /** The tournament's status, so a view knows whether Withdraw is still offered. */
  tournamentStatus: TournamentStatusSchema,
  /** The mobile of each player, in `players` order: organisers only (exports, the desk); null for everyone else. */
  mobiles: z.array(PhoneSchema.nullable()),
  /** ORG-070: checked in at the desk today (the venue's day). */
  isCheckedIn: z.boolean(),
});
export type EntryView = z.infer<typeof EntryViewSchema>;

export const EntryFilterSchema = z.object({
  tournamentId: TournamentIdSchema.optional(),
  categoryId: CategoryIdSchema.optional(),
  status: EntryStateSchema.optional(),
  playerId: PlayerIdSchema.optional(),
  /** Case-insensitive match on player names, the team name and the entry number; for organisers also a mobile. */
  query: z.string().max(60).optional(),
  /** Only entries with a match on this day at the venue (the check-in list). */
  matchDay: LocalDateSchema.optional(),
});
export const EntryRefInputSchema = z.object({ entryId: EntryIdSchema });

const PersonSchema = z.object({ name: z.string().min(1).max(80), mobile: PhoneSchema });

/**
 * Steps 1, 2, 4 and 5 of the entry flow in one write; step 3 is `auth.verifyCode`. A full category answers
 * with a `waitlist` entry when the tournament allows it, otherwise `category_full`. `answers.photo` is the id of
 * an `entry_photo` the player uploaded with `media.upload` (D-25).
 */
export const CreateEntryInputSchema = z.object({
  tournamentId: TournamentIdSchema,
  categoryId: CategoryIdSchema,
  answers: EntrySchema.shape.answers,
  partner: PersonSchema.nullable(),
  wantsPartner: z.boolean(),
  team: z.object({ name: z.string().min(2).max(60) }).nullable(),
  acceptsRules: z.literal(true),
  /** A league's team registration: the key of the captain link the organiser shared (`links.captain`). */
  inviteKey: z.string().max(64).optional(),
});
export type CreateEntryInput = z.infer<typeof CreateEntryInputSchema>;

export const WithdrawEntryInputSchema = z.object({ entryId: EntryIdSchema, reason: z.string().max(200).optional() });

/** A desk sign-up by the organiser. */
export const DeskEntryInputSchema = z.object({
  tournamentId: TournamentIdSchema,
  categoryId: CategoryIdSchema,
  /** Players by name and mobile: each mobile must belong to an existing account (`not_found` otherwise). */
  players: z.array(PersonSchema).max(2),
  /**
   * Existing player accounts, verified or made by the organiser and not yet verified; when sent, `players` is
   * ignored. A player already entered in the category is `duplicate_entry`.
   */
  playerIds: z.array(PlayerIdSchema).max(2).optional(),
  teamName: z.string().min(2).max(60).nullable(),
  isPaidAtDesk: z.boolean(),
  /**
   * ORG-077 step 4: the organiser confirmed an exception to the category's eligibility (gender, rating, age).
   * Without it a desk entry that breaks a rule is `not_eligible` with `params.reason`; with it the entry is taken
   * and the exception is logged.
   */
  allowException: z.boolean().optional(),
});
/** ORG-070: marks an entry present at the desk for today, or takes the check-in back. Both are logged. */
export const CheckInInputSchema = z.object({ entryId: EntryIdSchema, isPresent: z.boolean() });

export const EditEntryInputSchema = z.object({
  entryId: EntryIdSchema,
  partner: PersonSchema.optional(),
  status: z.enum(['confirmed', 'waitlist', 'withdrawn']).optional(),
  /** With `withdrawn`: also create the refund. */
  refund: z.boolean().optional(),
  reason: z.string().max(200).optional(),
});

/** Approve or reject one entry or a selection of them (research 4.6: batch mode). Each entry is decided by itself. */
export const DecideEntriesInputSchema = z.object({
  entryIds: z.array(EntryIdSchema).min(1).max(100),
  decision: z.enum(['approve', 'reject']),
  /** Needed for a rejection. */
  reason: z.string().min(3).max(200).optional(),
  /** With `reject`: also create the refund of a paid entry. */
  refund: z.boolean().optional(),
});

/** What `entries.decide` answers: the entries that were decided, and the ones that could not be, each with its reason. */
export const DecideEntriesResultSchema = z.object({
  decided: z.array(EntryViewSchema),
  failed: z.array(z.object({ entryId: EntryIdSchema, error: ApiErrorSchema })),
});

/** Makes one pair out of two players who each asked for a partner; the second entry is withdrawn into the first. */
export const PairEntriesInputSchema = z.object({ entryId: EntryIdSchema, partnerEntryId: EntryIdSchema });

/** The link a partner opens (C-22). The token is the only secret and is never listed anywhere. */
export const PartnerTokenSchema = z.string().min(16).max(200);
export const PartnerTokenInputSchema = z.object({ token: PartnerTokenSchema });
export const PartnerInviteViewSchema = z.object({
  entryId: EntryIdSchema,
  tournamentName: z.string(),
  categoryName: z.string(),
  invitedByName: z.string(),
  partnerName: z.string(),
  holdUntil: InstantSchema,
  isConfirmed: z.boolean(),
});

/** One row of "Partners wanted" on the tournament page: a player who asked the organiser for a partner. */
export const PartnerRequestSchema = z.object({
  entryId: EntryIdSchema,
  categoryId: CategoryIdSchema,
  categoryName: z.string(),
  player: PlayerRefSchema,
  rating: z.number(),
  area: z.string(),
  askedAt: InstantSchema,
});
export const PartnerRequestFilterSchema = z.object({
  tournamentId: TournamentIdSchema,
  categoryId: CategoryIdSchema.optional(),
});

/** One row of the organiser's "To review" list: an entry, a league team or a submitted lineup (C-25). */
export const ReviewItemSchema = z.object({
  kind: z.enum(['entry', 'team', 'lineup']),
  entryId: EntryIdSchema.nullable(),
  teamId: TeamIdSchema.nullable(),
  tieId: TieIdSchema.nullable(),
  tournamentId: TournamentIdSchema,
  tournamentName: z.string(),
  categoryName: z.string().nullable(),
  names: z.array(z.string()),
  opponentName: z.string().nullable(),
  amountPaise: PaiseSchema,
  at: InstantSchema,
});
export type ReviewItem = z.infer<typeof ReviewItemSchema>;
