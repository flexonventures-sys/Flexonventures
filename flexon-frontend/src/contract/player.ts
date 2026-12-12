import { z } from 'zod';

import { EmailSchema, GenderSchema, InstantSchema, LocalDateSchema, PhoneSchema, UrlSchema } from './common';
import { CategoryIdSchema, CodeRequestIdSchema, MatchIdSchema, MediaIdSchema, PlayerIdSchema, TournamentIdSchema } from './ids';
import { PairSchema, SideSchema } from './rules';
import { RoundSchema } from './round';

/** Career totals, kept by the backend as results are confirmed. */
export const PlayerStatsSchema = z.object({
  played: z.number().int().min(0),
  won: z.number().int().min(0),
  titles: z.number().int().min(0),
});

/** The public profile. Nothing here is private: mobile, email and date of birth live in `PlayerContact`. */
export const PlayerSchema = z.object({
  id: PlayerIdSchema,
  name: z.string().min(1).max(80),
  area: z.string().max(60),
  gender: GenderSchema,
  /** L-08, questions-log 11: Flexon rating, 2.00 to 6.00, calculated from results by the rating engine. */
  rating: z.number().min(2).max(6),
  /** L-08: optional text, never fetched from or sent to DUPR. */
  duprId: z.string().max(40).nullable(),
  photoUrl: UrlSchema.nullable(),
  stats: PlayerStatsSchema,
  isMobileVerified: z.boolean(),
  createdAt: InstantSchema,
});
export type Player = z.infer<typeof PlayerSchema>;

/**
 * D-28: the Flexon rating is calculated from a player's first match but shown only from `ratedAfterMatches`
 * completed matches (`stats.played`). Until then views say "Not rated yet", ranking lists put the player after
 * every rated one, and seeding treats them as unseeded (the organiser's order).
 */
export const RATING_POLICY = { ratedAfterMatches: 5 } as const;
export const isRated = (player: { stats: { played: number } }): boolean => player.stats.played >= RATING_POLICY.ratedAfterMatches;

export const TshirtSizeSchema = z.enum(['S', 'M', 'L', 'XL']);

/** Private details: readable by the player and by organisers only. */
export const PlayerContactSchema = z.object({
  playerId: PlayerIdSchema,
  /** Null for a player who has only ever logged in by email (L-11); entering a tournament verifies a mobile. */
  mobile: PhoneSchema.nullable(),
  mobileVerifiedAt: InstantSchema.nullable(),
  email: EmailSchema.nullable(),
  emailVerifiedAt: InstantSchema.nullable(),
  dateOfBirth: LocalDateSchema.nullable(),
  tshirtSize: TshirtSizeSchema.nullable(),
  club: z.string().max(80).nullable(),
  emergencyContact: z.string().max(120).nullable(),
  /**
   * Set by an organiser: the player is left out of public player lists (top players, the players page, search).
   * Their profile, entries and results are kept. Absent means shown.
   */
  isHidden: z.boolean().optional(),
  /**
   * Set only by the platform owner in the database: the account is kept (its login, profile and history still
   * work for the player), but it is left out of every list, the organiser's directory included. Absent means listed.
   */
  isArchived: z.boolean().optional(),
});
export type PlayerContact = z.infer<typeof PlayerContactSchema>;

/** The small shape used wherever a player is named. */
export const PlayerRefSchema = PlayerSchema.pick({ id: true, name: true, photoUrl: true });
export type PlayerRef = z.infer<typeof PlayerRefSchema>;

export const PlayerViewSchema = PlayerSchema.extend({
  /** Newest first, at most five. */
  form: z.array(z.enum(['W', 'L'])).max(5),
  liveMatchId: MatchIdSchema.nullable(),
});
export type PlayerView = z.infer<typeof PlayerViewSchema>;

export const PlayerFilterSchema = z.object({
  /** Case-insensitive match on name and area. */
  query: z.string().max(60).optional(),
  sort: z.enum(['win_rate', 'rating', 'name']).optional(),
});

export const PlayerRefInputSchema = z.object({ playerId: PlayerIdSchema });

export const PlayerResultSchema = z.object({
  matchId: MatchIdSchema,
  tournamentId: TournamentIdSchema,
  tournamentName: z.string(),
  categoryName: z.string(),
  round: RoundSchema,
  opponentNames: z.array(z.string()),
  isWin: z.boolean(),
  isWalkover: z.boolean(),
  /** Points of side A then side B, as played: the player's side is `side`. */
  side: SideSchema,
  games: z.array(PairSchema),
  playedAt: InstantSchema,
});

export const RoundReachedSchema = z.enum(['champion', 'final', 'semi_final', 'quarter_final', 'group', 'playing', 'entered']);
export const PlayerTournamentSchema = z.object({
  tournamentId: TournamentIdSchema,
  tournamentName: z.string(),
  categoryId: CategoryIdSchema,
  categoryName: z.string(),
  roundReached: RoundReachedSchema,
  startsOn: LocalDateSchema,
});

export const MyProfileSchema = z.object({ player: PlayerSchema, contact: PlayerContactSchema });

/** ORG-064: the organiser's directory, by name, mobile, email or area. */
export const PlayerDirectoryFilterSchema = z.object({ query: z.string().max(60).optional() });
/** ORG-064: the organiser changes a player's details; only the fields sent change. The mobile has its own method. */
export const UpdatePlayerInputSchema = z.object({
  playerId: PlayerIdSchema,
  /** The player's own fields, and `isHidden` (public player lists), which only an organiser sets. */
  patch: z.lazy(() => UpdateMyProfileInputSchema.extend({ isHidden: z.boolean().optional() })),
});
/**
 * ORG-064: the organiser makes a player account by hand, with a mobile, an email or both. Nothing is verified:
 * the mobile and email are proven when the player logs in with them, which opens this same account. A mobile or
 * email another account has is `conflict`, so one number is never two accounts.
 */
export const CreatePlayerInputSchema = z
  .object({
    name: PlayerSchema.shape.name,
    mobile: PhoneSchema.nullable(),
    email: EmailSchema.nullable(),
    gender: GenderSchema,
    area: PlayerSchema.shape.area.optional(),
    dateOfBirth: LocalDateSchema.nullable().optional(),
    club: z.string().max(80).nullable().optional(),
  })
  .refine((p) => p.mobile !== null || p.email !== null, { message: 'Give a mobile number or an email', path: ['mobile'] });
export type CreatePlayerInput = z.infer<typeof CreatePlayerInputSchema>;
/** ORG-064 step 4: a new login mobile for a player, with a reason; the old number no longer logs in. */
export const ChangeMobileInputSchema = z.object({ playerId: PlayerIdSchema, mobile: PhoneSchema, reason: z.string().trim().min(3).max(200) });
export type MyProfile = z.infer<typeof MyProfileSchema>;

/**
 * PLAY-045 steps 2 and 4: the logged-in player's new mobile, proven with a code sent to it. Left out, `channel` is
 * WhatsApp, or SMS when the organiser switched WhatsApp logins off. Resend with `auth.resendCode`.
 */
export const RequestMobileChangeInputSchema = z.object({ mobile: PhoneSchema, channel: z.enum(['whatsapp', 'sms']).optional() });
/** The code sent to the new mobile by `players.requestMobileChange`. */
export const ConfirmMobileChangeInputSchema = z.object({ requestId: CodeRequestIdSchema, code: z.string().regex(/^\d{6}$/) });

/** The mobile is the login and is not editable here: it changes with `players.requestMobileChange`. */
export const UpdateMyProfileInputSchema = z
  .object({
    name: PlayerSchema.shape.name,
    area: PlayerSchema.shape.area,
    gender: GenderSchema,
    duprId: PlayerSchema.shape.duprId,
    /** A URL kept as it is. To set an uploaded photo, send `photoId` instead (not both). */
    photoUrl: PlayerSchema.shape.photoUrl,
    /** PLAY-045: a `profile_photo` of this player uploaded with `media.upload`; null takes the photo off. Read back as `photoUrl`. */
    photoId: MediaIdSchema.nullable(),
    email: PlayerContactSchema.shape.email,
    dateOfBirth: PlayerContactSchema.shape.dateOfBirth,
    tshirtSize: PlayerContactSchema.shape.tshirtSize,
    club: PlayerContactSchema.shape.club,
    emergencyContact: PlayerContactSchema.shape.emergencyContact,
  })
  .partial();
