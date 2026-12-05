import { z } from 'zod';

import { EmailSchema, InstantSchema, PhoneSchema } from './common';
import { PinSchema } from './court';
import { CodeRequestIdSchema, CourtNumberSchema, PlayerIdSchema, TeamIdSchema, UserIdSchema } from './ids';

export const RoleSchema = z.enum(['player', 'owner', 'organiser', 'referee']);
export type Role = z.infer<typeof RoleSchema>;

export const LoginChannelSchema = z.enum(['whatsapp', 'sms', 'email']);
export type LoginChannel = z.infer<typeof LoginChannelSchema>;

/**
 * Limits every adapter enforces (proposal §14; SEC-01 to SEC-03 of `docs/security-review.md`). Counts per
 * destination and per device run across requests: asking for a new code never gives fresh attempts, and only
 * a right code clears a destination's history.
 */
export const CODE_POLICY = {
  codeLength: 6,
  expiresInSeconds: 300,
  /** Wrong codes one request takes; a new request gets what is left of the destination's hourly allowance. */
  maxAttempts: 5,
  maxResends: 3,
  /** The first wait before another code; each unverified request in the hour doubles it, up to `resendMaxSeconds`. */
  resendAfterSeconds: 30,
  resendMaxSeconds: 900,
  /** Codes to one mobile or email that were not used to log in: at most this many an hour and a day. */
  requestsPerHour: 5,
  requestsPerDay: 10,
  /** Wrong codes to one destination in an hour, over all its requests; then it is locked for `destinationLockSeconds`. */
  failuresPerHour: 10,
  destinationLockSeconds: 3600,
  /** Unverified codes one device asks for in an hour, whatever the destination (the backend counts per IP too). */
  requestsPerDevicePerHour: 20,
  pinLength: 4,
  /** Wrong PINs from one device for one court before each lock. */
  pinMaxAttempts: 5,
  /** The locks after 5, 10, 15 and 20 or more wrong PINs, in seconds. The count is kept for the venue day. */
  pinLockSteps: [60, 300, 900, 3600],
  /** Organisers hear of every lock, and of every this many wrong PINs on one court from all devices together. */
  pinAlertEvery: 10,
} as const;

/** The lock after `failed` wrong PINs (a multiple of `pinMaxAttempts`), in seconds. */
export const pinLockSecondsAfter = (failed: number): number =>
  CODE_POLICY.pinLockSteps[Math.min(Math.max(1, Math.floor(failed / CODE_POLICY.pinMaxAttempts)), CODE_POLICY.pinLockSteps.length) - 1] ?? CODE_POLICY.pinLockSteps[0];

/**
 * How long a session lasts (SEC-11). It ends at `idleHours` after the last call, and at `absoluteDays` after the
 * login whatever happens; `Session.expiresAt` is the sooner of the two and moves on with use. A referee session
 * ends at midnight at the venue on the day it started (C-33), whatever these say.
 */
export const SESSION_POLICY = {
  organiser: { idleHours: 12, absoluteDays: 7 },
  owner: { idleHours: 72, absoluteDays: 14 },
  player: { idleHours: 30 * 24, absoluteDays: 30 },
} as const;

/**
 * L-11, C-21: players by WhatsApp, SMS or email (only the channels the organiser left on); team owners by
 * WhatsApp to the registered mobile; organisers by work email on the allow-list.
 *
 * `role` is the login the person chose. Left out (the one log-in entry of research 4.2), the backend goes
 * by what the mobile or email is registered as, and the session lists every role it may act in.
 */
export const RequestCodeInputSchema = z.discriminatedUnion('channel', [
  z.object({ channel: z.literal('whatsapp'), role: z.enum(['player', 'owner']).optional(), mobile: PhoneSchema }),
  z.object({ channel: z.literal('sms'), role: z.literal('player').optional(), mobile: PhoneSchema }),
  z.object({ channel: z.literal('email'), role: z.enum(['player', 'owner', 'organiser']).optional(), email: EmailSchema }),
]);
export type RequestCodeInput = z.infer<typeof RequestCodeInputSchema>;

/**
 * The answer to "send me a code". The code itself is never in any response. A wrong code answers
 * `code_invalid` with `params.attemptsLeft`; the resend timer and the limits come from this shape.
 * SEC-06: the answer has the same shape whether or not the mobile or email is registered for the role asked
 * for; an unregistered one is sent nothing, so the view says "if this is registered, a code is on its way".
 */
export const CodeRequestSchema = z.object({
  id: CodeRequestIdSchema,
  channel: LoginChannelSchema,
  /** Masked destination. */
  sentTo: z.string(),
  expiresAt: InstantSchema,
  resendAvailableAt: InstantSchema,
  attemptsLeft: z.number().int().min(0),
  resendsLeft: z.number().int().min(0),
  /**
   * No account has this mobile or email yet: ask for the name before the code, and send it with `verifyCode`.
   * Player logins only (D-C33); always false for an owner or organiser login, so it tells nothing about them.
   */
  isNewAccount: z.boolean().default(false),
});
export type CodeRequest = z.infer<typeof CodeRequestSchema>;

export const VerifyCodeInputSchema = z.object({
  requestId: CodeRequestIdSchema,
  code: z.string().regex(/^\d{6}$/),
  /**
   * A player's first login makes their profile: this is its name (entry step 2). Left out, the profile is
   * named after the masked mobile or email until `players.updateMe` sets it. Ignored for a known player.
   */
  name: z.string().trim().min(1).max(80).optional(),
});
export const ResendCodeInputSchema = z.object({ requestId: CodeRequestIdSchema });
/**
 * Every five wrong PINs from one device lock that court's login on that device for longer: 1, 5, 15, then 60
 * minutes (`too_many_attempts` with `params.retryAt`); the count is kept for the venue day. `pin_invalid`
 * answers `params.attemptsLeft` and `params.lockSeconds`, the lock that the last try would start.
 */
export const RefereeLoginInputSchema = z.object({ court: CourtNumberSchema, pin: PinSchema });
/** For one identity that holds two roles (a player who owns a team): pick the role to act in. */
export const SwitchRoleInputSchema = z.object({ role: z.enum(['player', 'owner', 'organiser']) });

/**
 * Questions-log 9: on the mock backend a labelled demo helper fills in the right login code or court PIN.
 * Only the mock adapter has `auth.demoCodeHint`; the Supabase adapter never offers it, so the helper is
 * not drawn there. This is the one response that carries a code, and it never leaves the mock.
 */
export const DemoCodeHintInputSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('login_code'), requestId: CodeRequestIdSchema }),
  z.object({ kind: z.literal('court_pin'), court: CourtNumberSchema }),
]);
export const DemoCodeHintSchema = z.object({ code: z.string().regex(/^\d{4,6}$/) });

/**
 * Who is using the web app right now, in one role. A referee has no user: only a court.
 * No token is exposed; the adapter keeps it.
 */
export const SessionSchema = z.object({
  role: RoleSchema,
  /** Every role this identity may act in; more than one shows the role switcher. */
  availableRoles: z.array(RoleSchema).min(1),
  userId: UserIdSchema.nullable(),
  displayName: z.string(),
  playerId: PlayerIdSchema.nullable(),
  /** Owner: the teams this mobile is registered for and may manage. */
  teamIds: z.array(TeamIdSchema),
  /** Teams this mobile is registered for whose access the organiser paused: the view says so; nothing of them is readable. */
  pausedTeamIds: z.array(TeamIdSchema),
  /** Referee: the one court they may score. */
  court: CourtNumberSchema.nullable(),
  startedAt: InstantSchema,
  expiresAt: InstantSchema,
});
export type Session = z.infer<typeof SessionSchema>;

/** An account. One person can be a player and an owner; organisers are on the allow-list (L-07). */
export const UserSchema = z.object({
  id: UserIdSchema,
  name: z.string(),
  roles: z.array(z.enum(['player', 'owner', 'organiser'])).min(1),
  playerId: PlayerIdSchema.nullable(),
  mobile: PhoneSchema.nullable(),
  email: EmailSchema.nullable(),
  createdAt: InstantSchema,
});
export type User = z.infer<typeof UserSchema>;

export const OrganiserAccountSchema = z.object({
  userId: UserIdSchema,
  name: z.string().min(1).max(80),
  email: EmailSchema,
  addedAt: InstantSchema,
});
export const AddOrganiserInputSchema = OrganiserAccountSchema.pick({ name: true, email: true });
export const RemoveOrganiserInputSchema = z.object({ userId: UserIdSchema });
