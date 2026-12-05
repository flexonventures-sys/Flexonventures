import { z } from 'zod';

/** Branded string ids: a `MatchId` cannot be passed where a `TeamId` is expected. Make one with `XIdSchema.parse(value)`. */
const id = <B extends string>(_brand: B) => z.string().min(1).max(80).brand<B>();

export const UserIdSchema = id('UserId');
export type UserId = z.infer<typeof UserIdSchema>;
export const PlayerIdSchema = id('PlayerId');
export type PlayerId = z.infer<typeof PlayerIdSchema>;
export const TournamentIdSchema = id('TournamentId');
export type TournamentId = z.infer<typeof TournamentIdSchema>;
export const CategoryIdSchema = id('CategoryId');
export type CategoryId = z.infer<typeof CategoryIdSchema>;
export const QuestionIdSchema = id('QuestionId');
export type QuestionId = z.infer<typeof QuestionIdSchema>;
export const EntryIdSchema = id('EntryId');
export type EntryId = z.infer<typeof EntryIdSchema>;
export const TeamIdSchema = id('TeamId');
export type TeamId = z.infer<typeof TeamIdSchema>;
export const TieIdSchema = id('TieId');
export type TieId = z.infer<typeof TieIdSchema>;
export const MatchIdSchema = id('MatchId');
export type MatchId = z.infer<typeof MatchIdSchema>;
export const AlertIdSchema = id('AlertId');
export type AlertId = z.infer<typeof AlertIdSchema>;
export const OrderIdSchema = id('OrderId');
export type OrderId = z.infer<typeof OrderIdSchema>;
export const PaymentIdSchema = id('PaymentId');
export type PaymentId = z.infer<typeof PaymentIdSchema>;
export const RefundIdSchema = id('RefundId');
export type RefundId = z.infer<typeof RefundIdSchema>;
export const AuditIdSchema = id('AuditId');
export type AuditId = z.infer<typeof AuditIdSchema>;
export const EnquiryIdSchema = id('EnquiryId');
export type EnquiryId = z.infer<typeof EnquiryIdSchema>;
export const MessageIdSchema = id('MessageId');
export type MessageId = z.infer<typeof MessageIdSchema>;
export const CodeRequestIdSchema = id('CodeRequestId');
export type CodeRequestId = z.infer<typeof CodeRequestIdSchema>;
/** A stored photo (D-25). */
export const MediaIdSchema = id('MediaId');
export type MediaId = z.infer<typeof MediaIdSchema>;
/**
 * One scoring device (an installation of the web app), stable across reloads. It holds the scorer lock of a
 * match. Not the `clientId` of a score event: that is the id of one event (see `rules.ts`).
 */
export const DeviceIdSchema = id('DeviceId');
export type DeviceId = z.infer<typeof DeviceIdSchema>;
/**
 * SEC-04: who holds a match's scorer, as everyone may see it: an opaque id of the lock, new each time the
 * scorer moves to another device. Never a device id.
 */
export const ScorerLockIdSchema = id('ScorerLockId');
export type ScorerLockId = z.infer<typeof ScorerLockIdSchema>;
/**
 * SEC-04: the secret that lets one device write to a match it holds. Made by the backend on `scoring.claim`,
 * bound to the session that claimed it, and given only to that caller; never sent on a channel or kept on the device.
 */
export const ScorerTokenSchema = z.string().min(20).max(120).brand<'ScorerToken'>();
export type ScorerToken = z.infer<typeof ScorerTokenSchema>;

/** Courts are numbered from 1 at the venue (L-07: one venue, one organiser). */
export const CourtNumberSchema = z.number().int().min(1).max(99);
export type CourtNumber = z.infer<typeof CourtNumberSchema>;
