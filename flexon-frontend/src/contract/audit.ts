import { z } from 'zod';

import { InstantSchema, LocalDateSchema } from './common';
import { RoleSchema } from './auth';
import { AuditIdSchema, CourtNumberSchema, EntryIdSchema, MatchIdSchema, PaymentIdSchema, TeamIdSchema, TieIdSchema, TournamentIdSchema, UserIdSchema } from './ids';

/**
 * Rallies are their own log (the match's events); everything else that changes a result, a time or money
 * is here. This is also the organiser's activity log (research 4.6): views write the sentence from `action`.
 */
export const AuditActionSchema = z.enum([
  'match_call',
  'match_start',
  'scorer_takeover',
  'undo',
  'timeout',
  'confirm',
  'correct',
  'move',
  'walkover',
  // D-22, D-23: the referee's conduct and outcome events, and the organiser's late-arrival forfeits
  'penalty',
  'retirement',
  'forfeit',
  'entry_approve',
  'entry_reject',
  'entry_withdraw',
  'entry_edit',
  'entry_add',
  'waitlist_promote',
  'refund_request',
  'refund',
  'payment_desk',
  'pin_reset',
  'court_change',
  'access_change',
  'owner_assign',
  'squad_change',
  'team_edit',
  'lineup_submit',
  'lineup_reject',
  'tournament_publish',
  'tournament_edit',
  'tournament_cancel',
  'tournament_remove',
  'entries_close',
  'entries_reopen',
  'draw_confirm',
  'draw_edit',
  'ties_generate',
  'tie_move',
  'schedule_publish',
  'results_publish',
  'settings_change',
  // D-26 and the organiser's running tabs
  'announcement',
  'match_suspend',
  'match_resume',
  'call_extend',
  'check_in',
  'lineup_approve',
  'player_edit',
  'enquiry_read',
  // D-31: a business on the FLEXON home changed (name, line, status, picture, action) or the order did
  'site_edit',
  // D-35: the home's sliding text changed (its messages, fact switches or order)
  'ticker_edit',
]);
export type AuditAction = z.infer<typeof AuditActionSchema>;

export const ActorSchema = z.object({
  role: z.union([RoleSchema, z.literal('system')]),
  userId: UserIdSchema.nullable(),
  name: z.string(),
  court: CourtNumberSchema.nullable(),
});

export const AuditEntrySchema = z.object({
  id: AuditIdSchema,
  at: InstantSchema,
  actor: ActorSchema,
  action: AuditActionSchema,
  tournamentId: TournamentIdSchema.nullable(),
  matchId: MatchIdSchema.nullable(),
  tieId: TieIdSchema.nullable(),
  entryId: EntryIdSchema.nullable(),
  teamId: TeamIdSchema.nullable(),
  paymentId: PaymentIdSchema.nullable(),
  reason: z.string().nullable(),
  /** The values before and after, where the action changed something. Never a PIN or a code. */
  before: z.json().nullable(),
  after: z.json().nullable(),
});
export type AuditEntry = z.infer<typeof AuditEntrySchema>;

export const AuditFilterSchema = z.object({
  tournamentId: TournamentIdSchema.optional(),
  matchId: MatchIdSchema.optional(),
  entryId: EntryIdSchema.optional(),
  teamId: TeamIdSchema.optional(),
  action: AuditActionSchema.optional(),
  /** A day at the venue: the day's activity log. */
  day: LocalDateSchema.optional(),
});
