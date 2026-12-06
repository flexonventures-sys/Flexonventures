import { z } from 'zod';

import { InstantSchema, PhoneSchema, UrlSchema, EmailSchema } from './common';
import { CourtNumberSchema, EntryIdSchema, MatchIdSchema, MediaIdSchema, PlayerIdSchema, TeamIdSchema, TieIdSchema, TournamentIdSchema, UserIdSchema } from './ids';
import { MatchStatusSchema } from './match';
import {
  FeeStateSchema,
  LeagueRowSchema,
  LineupPicksSchema,
  LineupStatusSchema,
  PlaysInSchema,
  TieBreakSchema,
  TieResultSchema,
  WindowStateSchema,
} from './rules';
import { CrestSchema, TeamRefSchema } from './team-ref';

export const SquadMemberSchema = z.object({
  playerId: PlayerIdSchema,
  /** Decides which tie matches the player may be picked for; everyone may play mixed. */
  playsIn: PlaysInSchema,
  /** The player confirms on WhatsApp; only confirmed players are eligible for a lineup. */
  inviteStatus: z.enum(['sent', 'confirmed']),
  invitedAt: InstantSchema,
  confirmedAt: InstantSchema.nullable(),
});
export type SquadMember = z.infer<typeof SquadMemberSchema>;

/** The owner logs in with this mobile (L-11). `userId` is null until their first login. */
export const TeamOwnerSchema = z.object({
  userId: UserIdSchema.nullable(),
  name: z.string().min(1).max(80),
  mobile: PhoneSchema,
  /** Production: the owner's email, so they can log in by email code and get the invite by email. */
  email: EmailSchema.nullable().optional(),
});

export const TeamSchema = z.object({
  id: TeamIdSchema,
  tournamentId: TournamentIdSchema,
  /** The team's place in the league: fee, approval and waitlist live on this entry. */
  entryId: EntryIdSchema,
  name: TeamRefSchema.shape.name,
  crest: CrestSchema,
  owner: TeamOwnerSchema.nullable(),
  /** The organiser's access switch: off pauses the owner's login. */
  isAccessOn: z.boolean(),
  squad: z.array(SquadMemberSchema),
  createdAt: InstantSchema,
  updatedAt: InstantSchema,
});
export type Team = z.infer<typeof TeamSchema>;

/** `owner.mobile` and squad mobiles are sent only to the team's owner and to organisers; others get null. */
export const TeamViewSchema = TeamSchema.extend({
  owner: TeamOwnerSchema.extend({ mobile: PhoneSchema.nullable() }).nullable(),
  squad: z.array(
    SquadMemberSchema.extend({
      name: z.string(),
      photoUrl: UrlSchema.nullable(),
      mobile: PhoneSchema.nullable(),
      isInNextLineup: z.boolean(),
    }),
  ),
  squadMin: z.number().int(),
  squadMax: z.number().int(),
  /** Audit question 17: due before the first tie; nothing is blocked. Null when the league collects no fee. */
  feeState: FeeStateSchema.nullable(),
});
export type TeamView = z.infer<typeof TeamViewSchema>;

/** A tie has the statuses of a match: scheduled until its first match starts, completed when its last one is confirmed. */
export const TieStatusSchema = MatchStatusSchema;

/**
 * A league tie: one match per `league.tieMatches` entry, played in `matchIds` order on one court. A playoff
 * tie (C-19) is made before its teams are known: a team id is null until the tie that feeds it is completed,
 * and `bracketMatchId` is its place in the draw engine's bracket ("r1m1", "r2m1").
 */
export const TieSchema = z.object({
  id: TieIdSchema,
  tournamentId: TournamentIdSchema,
  round: z.number().int().min(1),
  stage: z.enum(['round_robin', 'semi_final', 'final']),
  bracketMatchId: z.string().max(20).nullable(),
  teamAId: TeamIdSchema.nullable(),
  teamBId: TeamIdSchema.nullable(),
  startsAt: InstantSchema,
  court: CourtNumberSchema,
  status: TieStatusSchema,
  movedFrom: z.object({ startsAt: InstantSchema, court: CourtNumberSchema, movedAt: InstantSchema }).nullable(),
  matchIds: z.array(MatchIdSchema),
});
export type Tie = z.infer<typeof TieSchema>;

/**
 * A tie as the owner, the organiser and the public read it. `window` is the lineup window at the moment of
 * the read, in three states (research 4.7): `not_open` (opens at), `open` (countdown), `closed` (what stands).
 */
export const TieViewSchema = TieSchema.extend({
  teamA: TeamRefSchema.nullable(),
  teamB: TeamRefSchema.nullable(),
  window: WindowStateSchema,
  /** Matches, games and points won by each team, from the league engine; null until a match is confirmed. */
  result: TieResultSchema.nullable(),
});
export type TieView = z.infer<typeof TieViewSchema>;

export const TieFilterSchema = z.object({
  tournamentId: TournamentIdSchema.optional(),
  teamId: TeamIdSchema.optional(),
  status: TieStatusSchema.optional(),
});

/** The stored lineup: tie match id to the players picked for it. C-25: valid at once, editable until the start. */
export const LineupSchema = z.object({
  tieId: TieIdSchema,
  teamId: TeamIdSchema,
  picks: LineupPicksSchema,
  submittedAt: InstantSchema,
  submittedBy: UserIdSchema,
  /** Set when the organiser sent it back while the window was open; cleared by the next submit. */
  rejectedAt: InstantSchema.nullable(),
  rejectedReason: z.string().max(200).nullable(),
  /** Set when an organiser approved it (C-25 oversight); cleared by the next submit. */
  approvedAt: InstantSchema.nullable().default(null),
  approvedBy: UserIdSchema.nullable().default(null),
  /**
   * Tie matches whose pick was taken out because the player left the squad (audit question 32): the lineup is
   * incomplete until the owner submits again. Empty when complete.
   */
  clearedMatchIds: z.array(z.string().max(40)).default([]),
});
export type Lineup = z.infer<typeof LineupSchema>;

/**
 * The owner's "Next tie" view in one read. `standing` is where the team's lineup stands (not open, to
 * submit, submitted, locked, missing). `opponentLineup` stays null until the tie starts (L-13).
 */
export const NextTieSchema = z.object({
  tie: TieViewSchema.nullable(),
  standing: LineupStatusSchema.nullable(),
  lineup: LineupSchema.nullable(),
  opponentLineup: LineupSchema.nullable(),
});

/** Moves the whole tie; its matches and its lineup window move with it (L-10, C-26). */
export const MoveTieInputSchema = z.object({
  tieId: TieIdSchema,
  startsAt: InstantSchema,
  court: CourtNumberSchema,
  reason: z.string().max(200).optional(),
});

export const TeamRefInputSchema = z.object({ teamId: TeamIdSchema });
export const TieTeamInputSchema = z.object({ tieId: TieIdSchema, teamId: TeamIdSchema });
/** A refused lineup answers `lineup_invalid` with the tie match id in `field` and the engine's code in `params.reason`. */
export const SubmitLineupInputSchema = LineupSchema.pick({ tieId: true, teamId: true, picks: true });
export const RejectLineupInputSchema = TieTeamInputSchema.extend({ reason: z.string().min(3).max(200) });
/** The teams a player owns, found by the player's account or the mobile the organiser registered. */
export const OwnedTeamsInputSchema = z.object({ playerId: PlayerIdSchema });

/** C-30: computed from tie results by the league engine. */
export const LeagueTableSchema = z.object({
  tournamentId: TournamentIdSchema,
  playoffTeamCount: z.number().int().min(0),
  pointsPerWin: z.number().int(),
  /** The tie-break order in use (D-21), for the Rules tab; a withdrawn team is listed last with `removed` set. */
  tieBreakOrder: z.array(TieBreakSchema),
  rows: z.array(LeagueRowSchema.extend({ team: TeamRefSchema })),
});

const OwnerInputSchema = TeamOwnerSchema.pick({ name: true, mobile: true, email: true });
export const CreateTeamInputSchema = z.object({
  tournamentId: TournamentIdSchema,
  name: TeamSchema.shape.name,
  owner: OwnerInputSchema.nullable(),
});
export const UpdateTeamInputSchema = z.object({
  teamId: TeamIdSchema,
  name: TeamSchema.shape.name.optional(),
  crest: CrestSchema.optional(),
});
export const AssignOwnerInputSchema = z.object({ teamId: TeamIdSchema, owner: OwnerInputSchema });
export const SetTeamAccessInputSchema = z.object({ teamId: TeamIdSchema, isAccessOn: z.boolean() });
export const AddSquadPlayerInputSchema = z.object({
  teamId: TeamIdSchema,
  name: z.string().min(1).max(80),
  mobile: PhoneSchema,
  playsIn: PlaysInSchema,
  photoUrl: UrlSchema.nullable(),
  /** A `squad_photo` uploaded for this team (D-25); it wins over `photoUrl`. */
  photoId: MediaIdSchema.nullable().optional(),
});
/** "Only the player can change their number": no mobile here. */
export const UpdateSquadPlayerInputSchema = z.object({
  teamId: TeamIdSchema,
  playerId: PlayerIdSchema,
  name: z.string().min(1).max(80).optional(),
  playsIn: PlaysInSchema.optional(),
  photoUrl: UrlSchema.nullable().optional(),
  /** A `squad_photo` uploaded for this team (D-25), or null to take the photo away; it wins over `photoUrl`. */
  photoId: MediaIdSchema.nullable().optional(),
});
export const SquadPlayerRefInputSchema = z.object({ teamId: TeamIdSchema, playerId: PlayerIdSchema });
/** The link in the WhatsApp invite; the token is the only secret. */
export const SquadInviteTokenInputSchema = z.object({ token: z.string().min(16).max(200) });
