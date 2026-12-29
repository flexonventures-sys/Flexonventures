/**
 * The typed client every view reads and writes through (L-05). `apiSpec` is the single list of methods:
 * each entry names its input schema, its output schema, who may call it and the error codes it adds.
 * The `ApiClient` type, the Supabase stub, the mock adapter and `docs/api-contract.md` all follow from it.
 *
 * Rules that hold for every method:
 * - It takes one input object (or nothing) and resolves to `Result<T>`: `{ ok: true, data }` or
 *   `{ ok: false, error: { code, message, field?, params? } }`. An adapter never throws for an expected failure.
 * - Input is checked against its schema first (`validation`). Any method can also answer `unauthenticated`,
 *   `forbidden`, `not_found`, `rate_limited`, `network` or `internal`; `errors` lists what a method adds.
 * - `access` is the role check; the comment on the method gives the row rule (own entries, own team, own
 *   court). The mock enforces both exactly as row-level security will.
 * - Lists that can grow take `cursor` and `limit` and return `{ items, nextCursor, total }`.
 * - Reads are safe to repeat. Writes say in their comment what makes a repeat safe.
 *
 * The comment above each entry is the method's documentation: it shows on hover and is printed in the doc.
 */
import { z } from 'zod';

import {
  AddOrganiserInputSchema,
  AddSquadPlayerInputSchema,
  AlertFilterSchema,
  AnnouncementInputSchema,
  AnnouncementResultSchema,
  AlertSchema,
  type ApiError,
  type ApiErrorCode,
  AssignOwnerInputSchema,
  AuditEntrySchema,
  AuditFilterSchema,
  BracketViewSchema,
  BuildScheduleInputSchema,
  CancelTournamentInputSchema,
  RemovedTournamentSchema,
  CategoryRefInputSchema,
  ChangeMobileInputSchema,
  CheckInInputSchema,
  type ChannelEvent,
  type ChannelName,
  ClaimScorerInputSchema,
  ConfirmMobileChangeInputSchema,
  CodeRequestSchema,
  CorrectResultInputSchema,
  CourtPublicSchema,
  CourtRefInputSchema,
  CourtSchema,
  CourtScorerSchema,
  CreateEnquiryInputSchema,
  CreateEntryInputSchema,
  CreateRefundInputSchema,
  CreateTeamInputSchema,
  DayBoardInputSchema,
  DayBoardSchema,
  ExtendCallInputSchema,
  DecideEntriesInputSchema,
  DecideEntriesResultSchema,
  DeclineRefundInputSchema,
  DemoCodeHintInputSchema,
  DemoCodeHintSchema,
  DeskEntryInputSchema,
  DoneSchema,
  DrawViewSchema,
  EditEntryInputSchema,
  EnquiryFilterSchema,
  EnquirySchema,
  EntriesSummarySchema,
  EntryCheckoutSchema,
  EntryFilterSchema,
  EntryRefInputSchema,
  EntryViewSchema,
  FeedItemSchema,
  FollowInputSchema,
  FollowResultSchema,
  FollowsSchema,
  ForfeitInputSchema,
  FormatCountSchema,
  GenerateDrawInputSchema,
  MakeSecondChanceInputSchema,
  NextRoundSchema,
  SecondChanceMadeSchema,
  SecondChanceSchema,
  GstInvoiceSchema,
  HeartbeatInputSchema,
  LeagueTableSchema,
  LineupSchema,
  LoginCodeSettingsSchema,
  MarkReadInputSchema,
  MatchFilterSchema,
  MatchRefInputSchema,
  MatchStatsViewSchema,
  MatchViewSchema,
  MediaFilterSchema,
  MediaRefInputSchema,
  MediaRefSchema,
  MergeFollowsInputSchema,
  MoneyScopeSchema,
  MoveMatchInputSchema,
  MovePreviewSchema,
  MoveSlotInputSchema,
  MoveTieInputSchema,
  MyProfileSchema,
  NeedsYouItemSchema,
  NextTieSchema,
  NotifyInputSchema,
  OrderRefInputSchema,
  OrderSchema,
  OrganiserAccountSchema,
  OutboxMessageSchema,
  PairEntriesInputSchema,
  PartnerInviteViewSchema,
  PartnerRequestFilterSchema,
  PartnerRequestSchema,
  PartnerTokenInputSchema,
  PayInputSchema,
  PaymentFilterSchema,
  PaymentRefInputSchema,
  PaymentSchema,
  PaymentsSetupSchema,
  PlayerFilterSchema,
  PlayerLoginChannelsSchema,
  PlayerRefInputSchema,
  PlayerResultSchema,
  PlayerTournamentSchema,
  PlayerViewSchema,
  ProcessRefundInputSchema,
  PublishedScheduleSchema,
  PushSubscriptionInputSchema,
  type RealtimeStatus,
  ReceiptSchema,
  RefereeLoginInputSchema,
  MarkEnquiriesReadInputSchema,
  NewEnquiryCountSchema,
  OwnedTeamsInputSchema,
  PlayerDirectoryFilterSchema,
  RefundFilterSchema,
  RefundQuoteSchema,
  RefundSchema,
  RefundViewSchema,
  RegistrationFormSchema,
  RejectLineupInputSchema,
  RemoveCourtInputSchema,
  RemoveOrganiserInputSchema,
  RequestCodeInputSchema,
  ResendCodeInputSchema,
  type Result,
  ReviewItemSchema,
  SaveCategoriesInputSchema,
  ScheduleDraftSchema,
  ScorerInputSchema,
  ScorerStateSchema,
  ServerClockSchema,
  SessionSchema,
  SetEntriesClosedInputSchema,
  SetKnockoutSideInputSchema,
  SetManualOrderInputSchema,
  SetPinInputSchema,
  SetSeedsInputSchema,
  SetTeamAccessInputSchema,
  SportSchema,
  SportCountSchema,
  GuideAskInputSchema,
  GuideReplySchema,
  SquadInviteTokenInputSchema,
  SquadPlayerRefInputSchema,
  StandingsSchema,
  StartMatchInputSchema,
  SubmitLineupInputSchema,
  SubmitScoreInputSchema,
  SuspendMatchInputSchema,
  SwapDrawInputSchema,
  SwitchRoleInputSchema,
  TeamRefInputSchema,
  TeamViewSchema,
  TieFilterSchema,
  TieTeamInputSchema,
  TieViewSchema,
  TournamentDraftSchema,
  TournamentFilterSchema,
  TournamentPatchSchema,
  TournamentGetInputSchema,
  TournamentRefInputSchema,
  GenerateTiesInputSchema,
  TournamentViewSchema,
  UnfollowInputSchema,
  UndoToInputSchema,
  UndoToPreviewSchema,
  UnreadCountSchema,
  type Unsubscribe,
  UpdateFormInputSchema,
  UpdateLoginCodeSettingsInputSchema,
  UpdateMyProfileInputSchema,
  RequestMobileChangeInputSchema,
  ReorderBusinessesInputSchema,
  BusinessSchema,
  SiteHomeSchema,
  SiteTickerSchema,
  SiteLiveStreamsSchema,
  LiveStreamSettingsSchema,
  UpdateLiveStreamSettingsInputSchema,
  TickerSettingsSchema,
  UpdateBusinessInputSchema,
  UpdateTickerSettingsInputSchema,
  UpdatePlayerInputSchema,
  CreatePlayerInputSchema,
  UpdateSquadPlayerInputSchema,
  UpdateStreamsInputSchema,
  UpdateTeamInputSchema,
  UploadMediaInputSchema,
  UpsertCourtInputSchema,
  VerifyCodeInputSchema,
  WalkoverInputSchema,
  WithdrawEntryInputSchema,
  pageOf,
  paged,
} from '../contract';

/** `anyone` includes people who are not logged in; `signed_in` is any of the four roles. */
export type Access = 'anyone' | 'signed_in' | 'player' | 'owner' | 'referee' | 'organiser';

export type MethodKind = 'read' | 'write';

export interface MethodSpec<I extends z.ZodType = z.ZodType, O extends z.ZodType = z.ZodType, K extends MethodKind = MethodKind> {
  kind: K;
  input: I;
  output: O;
  access: readonly Access[];
  errors: readonly ApiErrorCode[];
}

const spec =
  <K extends MethodKind>(kind: K) =>
  <I extends z.ZodType, O extends z.ZodType>(
    input: I,
    output: O,
    access: readonly Access[],
    errors: readonly ApiErrorCode[] = [],
  ): MethodSpec<I, O, K> => ({ kind, input, output, access, errors });
const read = spec('read');
const write = spec('write');

/** For methods that take nothing: call them with no argument. */
const None = z.void();
const anyone = ['anyone'] as const;
const organiser = ['organiser'] as const;
const player = ['player'] as const;
const owner = ['owner'] as const;
const ownerOrOrganiser = ['owner', 'organiser'] as const;
const scorer = ['referee', 'organiser'] as const;
const payer = ['player', 'owner', 'organiser'] as const;

export const apiSpec = {
  auth: {
    /** The current session, or null. Safe to call on every start: it reads what the adapter kept. */
    getSession: read(None, SessionSchema.nullable(), anyone),
    /** The login channels the organiser left on for players (C-21). Owners always use WhatsApp, organisers email. */
    getLoginChannels: read(None, PlayerLoginChannelsSchema, anyone),
    /**
     * Sends a six-digit code. Owner: the mobile must be registered for a team. Organiser: the email must be on the
     * allow-list. A mobile or email that is not answers the same shape and is sent nothing (SEC-06), so the view says
     * "if this is registered, a code is on its way"; a paused team's owner gets a code and the session says paused.
     * Asking again within the resend timer, or past `CODE_POLICY`'s limits per destination or device, answers
     * `rate_limited` with `params.retryAt`; a destination locked after too many wrong codes is `too_many_attempts`.
     * `not_registered` and `access_paused` are no longer answered (kept in the list for old callers).
     */
    requestCode: write(RequestCodeInputSchema, CodeRequestSchema, anyone, ['not_registered', 'access_paused', 'too_many_attempts']),
    /** Sends a new code for the same request, after the resend timer and at most three times. */
    resendCode: write(ResendCodeInputSchema, CodeRequestSchema, anyone, ['code_expired', 'too_many_attempts']),
    /**
     * Checks the code and starts the session. A wrong code answers `code_invalid` with `params.attemptsLeft`;
     * the request's last attempt ends it (`too_many_attempts`), and ten wrong codes to one destination in an hour,
     * over all its requests, lock it for an hour (`too_many_attempts` with `params.retryAt`). The session ends
     * after `SESSION_POLICY`'s idle and absolute limits for the role.
     */
    verifyCode: write(VerifyCodeInputSchema, SessionSchema, anyone, ['code_invalid', 'code_expired', 'too_many_attempts']),
    /**
     * Referee login: court and four-digit PIN. The session is tied to that court for the day (C-33). Every five
     * wrong PINs from one device lock the court on that device for 1, 5, 15, then 60 minutes, for the venue day;
     * organisers get `pin_lockout` on `organiser:today`.
     */
    loginReferee: write(RefereeLoginInputSchema, SessionSchema, anyone, ['pin_invalid', 'too_many_attempts']),
    /** Changes the role the session acts in, to another one in `availableRoles`. */
    switchRole: write(SwitchRoleInputSchema, SessionSchema, ['signed_in']),
    /** Ends the session. Safe to repeat. */
    logout: write(None, DoneSchema, anyone),
  },

  tournaments: {
    /** Every published tournament, newest first; each with places, entry state and the caller's action summary. */
    list: read(paged(TournamentFilterSchema.shape), pageOf(TournamentViewSchema), anyone),
    /**
     * One tournament with its categories (the shared category picker), places and the caller's action summary.
     * A league's team registration reads as not offered unless the caller is an organiser or sends the captain
     * link's `inviteKey`.
     */
    get: read(TournamentGetInputSchema, TournamentViewSchema, anyone),
    /** The registration form: entry step 2 is drawn from it (C-34), and the organiser's form builder edits it. */
    getForm: read(TournamentRefInputSchema, RegistrationFormSchema, anyone),
    /** How many tournaments each format has, for the format filter. */
    countByFormat: read(None, z.array(FormatCountSchema), anyone),
    /** The six racquet sports; every one runs tournaments (production, after L-09). */
    listSports: read(None, z.array(SportSchema), anyone),
    /** Production: how many published tournaments each sport has, for the sport switcher. */
    countBySport: read(None, z.array(SportCountSchema), anyone),
    /**
     * A new captain link (`links.captain`) for a league's team registration, which is never public; the old link
     * stops working. Organiser only.
     */
    newCaptainLink: write(TournamentRefInputSchema, TournamentViewSchema, organiser, ['invalid_state']),
    /**
     * Publishes a new tournament from the wizard's six steps; photos uploaded for the draft's `clientId` move to it.
     * Organiser only. Safe to repeat: the same `clientId` answers the tournament it made.
     */
    create: write(TournamentDraftSchema, TournamentViewSchema, organiser),
    /**
     * Changes details, format and photos after publishing; only the fields sent change. Photos stay free after
     * the event; a cover or gallery id must be a photo of this tournament for that purpose. Organiser only. Safe to repeat.
     */
    update: write(TournamentPatchSchema, TournamentViewSchema, organiser, ['invalid_state']),
    /** Replaces the category list. A category with entries cannot be removed (`conflict`). Organiser only. */
    saveCategories: write(SaveCategoriesInputSchema, TournamentViewSchema, organiser, ['conflict']),
    /** Saves the registration form and the entry controls (dates, approval, waitlist, refunds). Organiser only. */
    updateForm: write(UpdateFormInputSchema, RegistrationFormSchema, organiser),
    /**
     * Closes entries by hand, or reopens them (C-36). Reopening is refused once a draw is confirmed, and needs
     * a new `closesAt` when the closing date has passed; unconfirmed draws are discarded. Organiser only. Safe to repeat.
     */
    setEntriesClosed: write(SetEntriesClosedInputSchema, TournamentViewSchema, organiser, ['invalid_state']),
    /** Step six: publishes the results and sets the champions from the finals. Organiser only. */
    publishResults: write(TournamentRefInputSchema, TournamentViewSchema, organiser, ['invalid_state']),
    /** Cancels a tournament; paid entries get a refund request. Organiser only. */
    cancel: write(CancelTournamentInputSchema, TournamentViewSchema, organiser, ['invalid_state']),
    /**
     * Production: removes a tournament for good, with its categories, form, entries, teams, ties, draws and unplayed
     * matches. Refused once money was paid for it or a match has started (`invalid_state`): cancel it then, so the
     * refunds and records stay. Organiser only. Logged.
     */
    remove: write(TournamentRefInputSchema, RemovedTournamentSchema, organiser, ['invalid_state']),
    /** How many people `announce` with the same input would reach (ORG-074 preview); nothing is sent. Organiser only. */
    previewAnnouncement: read(AnnouncementInputSchema, AnnouncementResultSchema, organiser),
    /**
     * Sends the organiser's message as an alert to the entered players and followers of the tournament, or of
     * the chosen categories (ORG-074). In-site and browser alerts only; nothing goes to the outbox (C-22). Logged. Organiser only.
     */
    announce: write(AnnouncementInputSchema, AnnouncementResultSchema, organiser),
  },

  entries: {
    /** Player: own entries. Owner: the entries of own teams. Organiser: every entry, with filters. */
    list: read(paged(EntryFilterSchema.shape), pageOf(EntryViewSchema), payer),
    /** One entry. Player: own. Owner: own team's. Organiser: any. */
    get: read(EntryRefInputSchema, EntryViewSchema, payer),
    /**
     * Enters the logged-in player (and partner, or a new league team they will own, C-37). Answers the entry
     * and, when the tournament collects the fee, the order to pay. Entering the same category twice is
     * `duplicate_entry`: after a lost answer, `entries.list` has the entry the first call made.
     */
    create: write(CreateEntryInputSchema, EntryCheckoutSchema, player, [
      'entries_closed',
      'category_full',
      'duplicate_entry',
      'not_eligible',
    ]),
    /** Withdraws an entry; a refund follows the tournament's refund policy. Player: own. Owner: own team's. */
    withdraw: write(WithdrawEntryInputSchema, EntryViewSchema, ['player', 'owner'], ['invalid_state']),
    /** What the partner link shows before the partner logs in. Anyone with the link. */
    getPartnerInvite: read(PartnerTokenInputSchema, PartnerInviteViewSchema, anyone),
    /** The partner confirms with their own verified mobile; the pair is complete. After the hold the link is `invalid_state`. */
    confirmPartner: write(PartnerTokenInputSchema, EntryViewSchema, player, ['invalid_state', 'not_eligible', 'duplicate_entry']),
    /** "Partners wanted": players who asked the organiser for a partner, when the tournament allows it. */
    listPartnerRequests: read(paged(PartnerRequestFilterSchema.shape), pageOf(PartnerRequestSchema), anyone),
    /**
     * A desk sign-up, taken until the category's draw is confirmed. It may go past the category limit unless the
     * tournament closes a full category (`category_full`). An entry the category's eligibility does not admit is
     * `not_eligible` unless `allowException`, which is logged. Each player's mobile gets the confirmation. Organiser only.
     */
    addAtDesk: write(DeskEntryInputSchema, EntryViewSchema, organiser, ['duplicate_entry', 'invalid_state', 'category_full', 'not_eligible']),
    /** Changes the partner or the status of an entry; `withdrawn` with `refund` also creates the refund. Organiser only. */
    edit: write(EditEntryInputSchema, EntryViewSchema, organiser, ['invalid_state', 'duplicate_entry', 'category_full']),
    /**
     * Approves or rejects one entry or a selection. Each entry is decided by itself: the answer lists the ones
     * decided and, with its error (`category_full`, `invalid_state`), each one that could not be. A rejection
     * of a paid entry creates its refund. Organiser only. Safe to repeat.
     */
    decide: write(DecideEntriesInputSchema, DecideEntriesResultSchema, organiser),
    /** Gives a waitlisted entry the place that came free (audit question 19). Organiser only. */
    promote: write(EntryRefInputSchema, EntryViewSchema, organiser, ['invalid_state', 'category_full']),
    /** Makes a pair out of two players who asked for a partner. Organiser only. */
    pair: write(PairEntriesInputSchema, EntryViewSchema, organiser, ['invalid_state', 'not_eligible']),
    /** The "To review" list: entries, league teams and submitted lineups (C-25). Organiser only. */
    listReviews: read(paged(MoneyScopeSchema.shape), pageOf(ReviewItemSchema), organiser),
    /** The Entries tiles and bars for one tournament or all open ones (C-28). Organiser only. */
    getSummary: read(MoneyScopeSchema, EntriesSummarySchema, organiser),
    /**
     * Match-day check-in (ORG-070): marks an entry present at the desk today, or takes it back. It changes no
     * result and starts no clock; both are logged. Safe to repeat. Organiser only.
     */
    checkIn: write(CheckInInputSchema, EntryViewSchema, organiser, ['invalid_state']),
    /**
     * Sends the partner link of an entry that waits for its partner again (PLAY-046), to the mobile it went to;
     * the hold does not move. Then `partnerInvite.resendAvailableAt` is `PARTNER_LINK_RESEND_MINUTES` on, and a
     * resend before it is `rate_limited` with `params.retryAt`. Before the entry is paid, or once the partner
     * confirmed, it is `invalid_state`. Player: own entry. Organiser: any.
     */
    resendPartnerLink: write(EntryRefInputSchema, EntryViewSchema, ['player', 'organiser'], ['invalid_state']),
  },

  players: {
    /**
     * Public profiles, searchable by name and area. By rating or win rate, players with fewer than
     * `RATING_POLICY.ratedAfterMatches` completed matches (`stats.played`) come after every rated one (D-28).
     */
    list: read(paged(PlayerFilterSchema.shape), pageOf(PlayerViewSchema), anyone),
    /** One public profile with form and live match. Never mobile, email or date of birth. */
    get: read(PlayerRefInputSchema, PlayerViewSchema, anyone),
    /** A player's confirmed results, newest first. */
    listResults: read(paged(PlayerRefInputSchema.shape), pageOf(PlayerResultSchema), anyone),
    /** The tournaments a player entered, with the round reached. */
    listTournaments: read(paged(PlayerRefInputSchema.shape), pageOf(PlayerTournamentSchema), anyone),
    /** The logged-in player's own profile with private details. Player: own. */
    getMe: read(None, MyProfileSchema, player),
    /**
     * Changes the logged-in player's details; only the fields sent change. `photoId` sets a `profile_photo` of
     * theirs (another photo is `validation` on `photoId`). The mobile changes with `requestMobileChange`. Player: own.
     */
    updateMe: write(UpdateMyProfileInputSchema, MyProfileSchema, player),
    /**
     * PLAY-045: sends a code to the logged-in player's new mobile, with the limits of `auth.requestCode` for that
     * number and this device; resend with `auth.resendCode`. A mobile another player has is `conflict`; the player's
     * own is `validation`. Nothing changes until `confirmMobileChange`. Player: own.
     */
    requestMobileChange: write(RequestMobileChangeInputSchema, CodeRequestSchema, player, ['conflict', 'too_many_attempts']),
    /**
     * Checks the code sent by `requestMobileChange` (wrong codes count as at login) and makes the new mobile the
     * login, verified: the old number no longer logs in, a team registered to it moves to the new one, and both
     * numbers (and the email) hear of it (SEC-17); logged as `player_edit`. A request of another player, or a login
     * code, is `not_found`. Player: own.
     */
    confirmMobileChange: write(ConfirmMobileChangeInputSchema, MyProfileSchema, player, ['code_invalid', 'code_expired', 'too_many_attempts', 'conflict']),
    /** The organiser's players directory (ORG-064): every profile with its private details, by name, mobile or area. Organiser only. */
    listAll: read(paged(PlayerDirectoryFilterSchema.shape), pageOf(MyProfileSchema), organiser),
    /** Changes a player's details; only the fields sent change; the old and new values are logged. Organiser only. */
    update: write(UpdatePlayerInputSchema, MyProfileSchema, organiser, ['conflict']),
    /**
     * Makes a player account by hand (ORG-064): name, gender, and a mobile, an email or both, all unverified until
     * the player logs in with them, which opens this account. A mobile or email another account has is `conflict`.
     * Logged as `player_edit`. Organiser only.
     */
    create: write(CreatePlayerInputSchema, MyProfileSchema, organiser, ['conflict']),
    /**
     * Gives a player a new login mobile with a reason (ORG-064 step 4): the old number no longer logs in, and the
     * change is logged. A mobile another player has is `conflict`. Safe to repeat. Organiser only.
     */
    changeMobile: write(ChangeMobileInputSchema, MyProfileSchema, organiser, ['conflict']),
  },

  teams: {
    /** The teams of a league. Mobiles are null unless the caller is the team's owner or an organiser. */
    list: read(paged(TournamentRefInputSchema.shape), pageOf(TeamViewSchema), anyone),
    /** One team with its squad. Mobiles as in `list`. */
    get: read(TeamRefInputSchema, TeamViewSchema, anyone),
    /** The teams the logged-in owner's mobile is registered for. Owner: own teams. */
    listMine: read(None, z.array(TeamViewSchema), owner),
    /** The teams a player owns, by their account or the mobile the organiser registered (the players directory). Organiser only. */
    listOwnedBy: read(OwnedTeamsInputSchema, z.array(TeamViewSchema), organiser),
    /** Adds a team, with or without an owner. Organiser only. */
    create: write(CreateTeamInputSchema, TeamViewSchema, organiser, ['conflict', 'category_full']),
    /** Changes a team's name or crest. Owner: own team. Organiser: any. */
    update: write(UpdateTeamInputSchema, TeamViewSchema, ownerOrOrganiser, ['conflict', 'access_paused']),
    /** Removes a team that has not played. Organiser only. */
    remove: write(TeamRefInputSchema, DoneSchema, organiser, ['invalid_state']),
    /** Sets or replaces the owner; the owner logs in with this mobile. Organiser only. */
    assignOwner: write(AssignOwnerInputSchema, TeamViewSchema, organiser),
    /** The access switch: off pauses the owner's login. Organiser only. Safe to repeat. */
    setAccess: write(SetTeamAccessInputSchema, TeamViewSchema, organiser),
    /** Adds a player and sends the WhatsApp invite, within the league's squad limit. Owner: own team. Organiser: any. */
    addSquadPlayer: write(AddSquadPlayerInputSchema, TeamViewSchema, ownerOrOrganiser, ['squad_limit', 'conflict', 'access_paused']),
    /** Changes a squad player's name, photo or category. Owner: own team. Organiser: any. */
    updateSquadPlayer: write(UpdateSquadPlayerInputSchema, TeamViewSchema, ownerOrOrganiser, ['access_paused']),
    /** Removes a squad player and clears them from a submitted lineup (audit question 32). Owner: own team. Organiser: any. */
    removeSquadPlayer: write(SquadPlayerRefInputSchema, TeamViewSchema, ownerOrOrganiser, ['squad_limit', 'access_paused']),
    /** The player confirms the invite from its link and becomes eligible for lineups. Anyone with the link. */
    confirmSquadInvite: write(SquadInviteTokenInputSchema, TeamViewSchema, anyone, ['invalid_state']),
    /** A league's ties, or one team's fixtures, each with its lineup window as it stands now. */
    listTies: read(paged(TieFilterSchema.shape), pageOf(TieViewSchema), anyone),
    /**
     * Makes the round-robin ties once entries are closed: one round robin, or one in each group of the draw
     * (`groups`, or drawn at random) when the league plays in groups. Organiser only.
     */
    generateTies: write(GenerateTiesInputSchema, z.array(TieViewSchema), organiser, ['invalid_state', 'validation']),
    /**
     * Makes the playoff ties once every round-robin tie is completed (C-19), by the league's playoff plan: the
     * seeded top of the table (first v fourth and second v third, and the final they feed), group quarter-finals,
     * page playoffs, or Gold and Silver cups. Later ties fill in as the ties that feed them are completed. Organiser only.
     */
    generatePlayoffs: write(TournamentRefInputSchema, z.array(TieViewSchema), organiser, ['invalid_state']),
    /** Moves a tie; its matches and its lineup window move with it, and both owners are alerted. A taken court is `schedule_clash`. Organiser only. */
    moveTie: write(MoveTieInputSchema, TieViewSchema, organiser, ['invalid_state', 'schedule_clash']),
    /** The owner's "Next tie": the tie, the window state and own lineup. Owner: own team. Organiser: any. */
    getNextTie: read(TeamRefInputSchema, NextTieSchema, ownerOrOrganiser, ['access_paused']),
    /**
     * A team's lineup for a tie. Until the tie starts only that team's owner and organisers get it; everyone
     * else gets null (L-13). From the start it is public.
     */
    getLineup: read(TieTeamInputSchema, LineupSchema.nullable(), anyone),
    /** Submits or replaces the lineup while the window is open. Safe to repeat. Owner: own team. */
    submitLineup: write(SubmitLineupInputSchema, LineupSchema, owner, ['window_closed', 'lineup_invalid', 'access_paused']),
    /** Sends a lineup back while the window is open; the owner is alerted (C-25). Organiser only. */
    rejectLineup: write(RejectLineupInputSchema, LineupSchema, organiser, ['window_closed']),
    /**
     * Approves a submitted lineup (C-25 oversight): it leaves "To review" and is logged. An incomplete lineup (a
     * player left the squad) is `lineup_invalid`. Safe to repeat. Organiser only.
     */
    approveLineup: write(TieTeamInputSchema, LineupSchema, organiser, ['lineup_invalid', 'window_closed']),
    /** The league table, computed from tie results (C-30), with the tie-break order in use (D-21); a withdrawn team is listed last, `removed`. */
    getTable: read(TournamentRefInputSchema, LeagueTableSchema, anyone),
  },

  matches: {
    /** Matches by tournament, category, court, player, tie, day or "following"; live first, then by time. */
    list: read(paged(MatchFilterSchema.shape), pageOf(MatchViewSchema), anyone),
    /** One match with its score, players, stream and referee. */
    get: read(MatchRefInputSchema, MatchViewSchema, anyone),
    /** The rally feed, newest first: every event with the state after it. */
    getFeed: read(paged(MatchRefInputSchema.shape), pageOf(FeedItemSchema), anyone),
    /** Rallies won, points on serve, longest run, timeouts and duration. */
    getStats: read(MatchRefInputSchema, MatchStatsViewSchema, anyone),
    /** Courts with their stream link, for the referee login and the Watch view. Never a PIN. */
    listCourts: read(None, z.array(CourtPublicSchema), anyone),
    /** Calls a scheduled match to its court: status `called`, and the late-arrival clock starts (D-22). Organiser only. Safe to repeat. */
    call: write(MatchRefInputSchema, MatchViewSchema, organiser, ['invalid_state']),
    /**
     * Starts a match with the first server, on its own court or (`court`) on another free one. A court with a
     * live match is `conflict`; an undecided side or a missing lineup is `invalid_state`. Safe to repeat: a
     * match that is already live answers itself. Organiser: any match. Referee: a match on own court.
     */
    start: write(StartMatchInputSchema, MatchViewSchema, scorer, ['invalid_state', 'conflict']),
    /**
     * Moves a match to a new time or court and alerts players and followers. A court that is taken then, or a
     * player who is on another court then, is `schedule_clash` with the other match in `params.matchId`, and
     * nothing changes. Moving to the slot the match already has changes nothing. Organiser only.
     */
    move: write(MoveMatchInputSchema, MatchViewSchema, organiser, ['invalid_state', 'match_locked', 'schedule_clash']),
    /**
     * What `move` would do with the same input, without doing it: the clash that would refuse it, how many
     * people would be alerted, and for a league tie match the tie's new lineup window (C-26). Organiser only.
     */
    previewMove: read(MoveMatchInputSchema, MovePreviewSchema, organiser, ['invalid_state', 'match_locked']),
    /** Awards a walkover with a reason: straight games to the target at nil (C-27). Organiser only. */
    awardWalkover: write(WalkoverInputSchema, MatchViewSchema, organiser, ['invalid_state', 'match_locked']),
    /**
     * Late arrival (D-22, 18.F.1): `side` has not reported 10 minutes after the call, so it forfeits game 1 and the
     * match starts on its court from game 2. Only while the match is `called` and `forfeit.available` is not `none`;
     * a one-game match takes a match forfeit instead. A busy court is `conflict`. Organiser only.
     */
    awardGameForfeit: write(ForfeitInputSchema, MatchViewSchema, organiser, ['invalid_state', 'conflict']),
    /**
     * Late arrival (D-22, 18.F.2): `side` has not reported 15 minutes after the call (10 in a one-game match), so it
     * forfeits the match: every game to the other side, the result locked, no rating moves. Only while the match is
     * `called` and `forfeit.available` is `match_forfeit`. Organiser only.
     */
    awardMatchForfeit: write(ForfeitInputSchema, MatchViewSchema, organiser, ['invalid_state']),
    /** Corrects the games of a completed match with a reason; standings and bracket follow; the change is logged (L-12). Organiser only. */
    correctResult: write(CorrectResultInputSchema, MatchViewSchema, organiser, ['invalid_state']),
    /**
     * Stops play on a live match with a reason (ORG-075, 21.H): status `suspended`, the score, server and time-outs
     * kept; the scorer takes no tap and the result cannot be confirmed. Safe to repeat. Organiser only.
     */
    suspend: write(SuspendMatchInputSchema, MatchViewSchema, organiser, ['invalid_state']),
    /** Resumes a suspended match: `live` again from the same score, server and time-outs. Safe to repeat. Organiser only. */
    resume: write(MatchRefInputSchema, MatchViewSchema, organiser, ['invalid_state']),
    /**
     * Extends the late-arrival clock of a called match (D-22, 16.M): both forfeit steps move to `extendedMinutes`
     * after their usual time, and the extension is logged. Only while the match is `called`. Organiser only.
     */
    extendCall: write(ExtendCallInputSchema, MatchViewSchema, organiser, ['invalid_state']),
  },

  scoring: {
    /** What the scorer shows for a court: the match on it, the scorer lock and what is next. Referee: own court. Organiser: any. */
    getCourt: read(CourtRefInputSchema, CourtScorerSchema, scorer),
    /**
     * Takes the scorer of a live match for this device and answers `scorerToken`, which the device sends with
     * `submit`, `confirm` and `release` and keeps in memory only (SEC-04). The token is bound to this session; the
     * same device claiming again gets its lock back. Another device holding it is `scorer_locked`; `force` takes
     * it over for an organiser, and for a referee with the court's `pin` (a wrong one counts as at login). Referee: own court.
     */
    claim: write(ClaimScorerInputSchema, ScorerStateSchema, scorer, ['scorer_locked', 'invalid_state', 'pin_invalid', 'too_many_attempts']),
    /** Gives the scorer back, when `scorerToken` is the lock's. Safe to repeat. Referee: own court. */
    release: write(ScorerInputSchema, ScorerStateSchema, scorer),
    /**
     * What "Undo to" the rally `from` would remove (Case 3-26): the score calls that go and the sentence for the
     * confirm step. The scorer works the same out offline. Referee: own court. Organiser: any.
     */
    describeUndoTo: read(UndoToInputSchema, UndoToPreviewSchema, scorer),
    /**
     * Sends every event of the log (rallies, time-outs of any kind, setup, game setup, end change, penalty,
     * retirement, game and match forfeit) and undos, online or from the offline queue. Only standard time-outs
     * count against a game's allowance; an event the rules do not allow now is `invalid_state`. Idempotent: an event is stored
     * once per `clientId`, in `seq` order; the same `clientId` with another body is `idempotency_mismatch`.
     * A batch that skips a number is `sequence_gap` with the server's `params.lastSeq`: send again from the
     * event after it. Referee: own court. Organiser: any.
     */
    submit: write(SubmitScoreInputSchema, ScorerStateSchema, scorer, [
      'scorer_locked',
      'match_locked',
      'invalid_state',
      'idempotency_mismatch',
      'sequence_gap',
    ]),
    /** Confirms the result of a finished match and locks it (L-12). Safe to repeat. Referee: own court. */
    confirm: write(ScorerInputSchema, MatchViewSchema, scorer, ['invalid_state', 'scorer_locked']),
    /** The scorer's heartbeat with its queue size; the organiser's court board shows the connection from it. Referee: own court. */
    heartbeat: write(HeartbeatInputSchema, DoneSchema, ['referee']),
  },

  draw: {
    /** A category's draw, or null before one is made. Others see it once it is confirmed. */
    get: read(CategoryRefInputSchema, DrawViewSchema.nullable(), anyone),
    /** Makes a new draft draw from the confirmed entries and their seeds; `thirdPlace` adds a third-place match or a consolation bracket (15.B.2). Organiser only. */
    generate: write(GenerateDrawInputSchema, DrawViewSchema, organiser, ['invalid_state']),
    /** Sets the seeding order used by the next `generate`, and the entries' `seed`; logged. Refused once the draw is confirmed. Organiser only. Safe to repeat. */
    setSeeds: write(SetSeedsInputSchema, DrawViewSchema.nullable(), organiser, ['invalid_state']),
    /** Swaps two entries of a draft draw. Organiser only. */
    swap: write(SwapDrawInputSchema, DrawViewSchema, organiser, ['invalid_state']),
    /** Confirms the draw; standings and bracket appear. Organiser only. Safe to repeat. */
    confirm: write(CategoryRefInputSchema, DrawViewSchema, organiser, ['invalid_state']),
    /** Group tables computed from confirmed results (C-15), with the tie-break order in use (D-21); a withdrawn entry is listed last, `removed`. */
    getStandings: read(CategoryRefInputSchema, StandingsSchema, anyone),
    /** The organiser's order for entries nothing else separates (audit question 7). Organiser only. */
    setManualOrder: write(SetManualOrderInputSchema, StandingsSchema, organiser),
    /** The knockout bracket with names, scores, times and courts, and its third-place match or consolation rounds. */
    getBracket: read(CategoryRefInputSchema, BracketViewSchema, anyone),
    /** Puts an entry into a knockout slot by hand; a result that depended on the slot no longer stands. Organiser only. */
    setKnockoutSide: write(SetKnockoutSideInputSchema, BracketViewSchema, organiser, ['invalid_state']),
    /** Makes the next round of a round-by-round format (Swiss, King of the Court, Americano ...) from the confirmed results, as matches on the courts. Refused while a match of the last round is unfinished, and once the format is decided. Organiser only. */
    nextRound: write(CategoryRefInputSchema, NextRoundSchema, organiser, ['invalid_state']),
    /** Who may come back in a category's second chance, once its groups are over. Organiser only. */
    getSecondChance: read(CategoryRefInputSchema, SecondChanceSchema, organiser),
    /** Makes the second chance: a category with these entries again (their fee taken at the desk), its draw confirmed and its matches on free courts. Refused before the groups are over and when it exists. Organiser only. */
    makeSecondChance: write(MakeSecondChanceInputSchema, SecondChanceMadeSchema, organiser, ['invalid_state']),
  },

  schedule: {
    /** The schedule that is not published yet, with its clashes; null when there is none. Organiser only. */
    getDraft: read(TournamentRefInputSchema, ScheduleDraftSchema.nullable(), organiser),
    /** Builds a draft from the confirmed draws, with `minRestMinutes` between a player's matches (21.G; 10 when left out). Organiser only. Replaces the draft. */
    build: write(BuildScheduleInputSchema, ScheduleDraftSchema, organiser, ['invalid_state']),
    /** Moves one slot of the draft; clashes are reported, never refused. Organiser only. */
    moveSlot: write(MoveSlotInputSchema, ScheduleDraftSchema, organiser, ['invalid_state']),
    /**
     * Turns every slot into a match and alerts entered players and followers. Refused while the draft has a
     * court clash or a player on two courts at once (`schedule_clash`). Organiser only. Safe to repeat.
     */
    publish: write(TournamentRefInputSchema, PublishedScheduleSchema, organiser, ['invalid_state', 'schedule_clash']),
  },

  alerts: {
    /** The caller's alerts, newest first. Own alerts only. */
    list: read(paged(AlertFilterSchema.shape), pageOf(AlertSchema), ['player', 'owner']),
    /** The number on the bell. Own alerts only. */
    getUnreadCount: read(AlertFilterSchema.pick({ audience: true }), UnreadCountSchema, ['player', 'owner']),
    /** Marks alerts read. Safe to repeat. Own alerts only. */
    markRead: write(MarkReadInputSchema, UnreadCountSchema, ['player', 'owner']),
    /** What the caller follows: matches, tournaments and categories. */
    getFollows: read(None, FollowsSchema, player),
    /**
     * Follows a match, or a tournament (all of it or chosen categories). Safe to repeat. `isFirstFollow` is
     * true the first time this person follows anything: ask for notification permission then.
     */
    follow: write(FollowInputSchema, FollowResultSchema, player),
    /** Stops following. Safe to repeat. */
    unfollow: write(UnfollowInputSchema, FollowsSchema, player),
    /** Adds the follows a visitor made on this device before logging in to their account. Safe to repeat. */
    mergeFollows: write(MergeFollowsInputSchema, FollowsSchema, player),
    /** Saves this device's browser push subscription, or removes it with null. Safe to repeat. */
    setPush: write(PushSubscriptionInputSchema, DoneSchema, ['signed_in']),
    /**
     * Sends one transactional message again (C-22): receipt, invoice, entry confirmation, partner link,
     * owner or player invite. Player and owner: for own entries, payments and team. Organiser: any. A partner link
     * follows `entries.resendPartnerLink`'s rules (paid and waiting, then a 10-minute wait: `rate_limited`, `invalid_state`).
     */
    notify: write(NotifyInputSchema, OutboxMessageSchema, payer, ['invalid_state']),
    /** The messages that left, without their bodies. Organiser only. */
    listOutbox: read(paged({}), pageOf(OutboxMessageSchema), organiser),
  },

  payments: {
    /** Makes the order for an unpaid entry. Repeating it returns the open order. Player: own entry. Owner: own team's fee. */
    createOrder: write(EntryRefInputSchema, OrderSchema, payer, ['invalid_state', 'entries_closed', 'conflict']),
    /** One order with its status: read it again after `payment_pending`. Player and owner: own. Organiser: any. */
    getOrder: read(OrderRefInputSchema, OrderSchema, payer),
    /**
     * Pays an order with the chosen method and answers once the backend has verified the payment. A paid order
     * answers its payment again. `payment_pending`: the gateway has not answered yet; nothing is lost, read
     * the order again. The backend's verification, never this answer alone, marks an entry paid.
     */
    pay: write(PayInputSchema, PaymentSchema, payer, ['payment_failed', 'payment_cancelled', 'payment_pending', 'invalid_state']),
    /** Closes the pay sheet without paying. Safe to repeat. */
    cancelOrder: write(OrderRefInputSchema, OrderSchema, payer),
    /** Player and owner: own payments. Organiser: every payment, with filters. */
    list: read(paged(PaymentFilterSchema.shape), pageOf(PaymentSchema), payer),
    /** One payment. Player and owner: own. Organiser: any. */
    get: read(PaymentRefInputSchema, PaymentSchema, payer),
    /** The receipt of a payment. Player and owner: own. Organiser: any. */
    getReceipt: read(PaymentRefInputSchema, ReceiptSchema, payer),
    /** The GST invoice of a payment. Player and owner: own. Organiser: any. */
    getInvoice: read(PaymentRefInputSchema, GstInvoiceSchema, payer),
    /** Records a fee taken at the desk: an entry still in whose fee is unpaid (also one confirmed without paying online). Organiser only. */
    recordDeskPayment: write(EntryRefInputSchema, PaymentSchema, organiser, ['invalid_state']),
    /** Player and owner: own refunds. Organiser: every refund, with filters. */
    listRefunds: read(paged(RefundFilterSchema.shape), pageOf(RefundViewSchema), payer),
    /** What withdrawing an entry would give back now, under the tournament's refund policy. Player and owner: own entry. Organiser: any. */
    getRefundQuote: read(EntryRefInputSchema, RefundQuoteSchema, payer),
    /**
     * Asks for a refund; a payment has one open request at a time (`invalid_state`). Player and owner: own
     * payment, when the refund policy allows. Organiser: any.
     */
    requestRefund: write(CreateRefundInputSchema, RefundSchema, payer, ['refund_not_allowed', 'invalid_state']),
    /**
     * Sends the refund through the gateway, in full or (`amountPaise`) in part; never more than is left of the
     * payment. Organiser only. A processed refund answers itself again.
     */
    processRefund: write(ProcessRefundInputSchema, RefundSchema, organiser, ['invalid_state', 'payment_failed', 'refund_not_allowed']),
    /** Declines a refund request with a reason. Organiser only. */
    declineRefund: write(DeclineRefundInputSchema, RefundSchema, organiser, ['invalid_state']),
  },

  setup: {
    /** Courts with referee, stream and whether a PIN is set. Never the PIN. Organiser only. */
    listCourts: read(None, z.array(CourtSchema), organiser),
    /** Adds a court or changes its referee. Organiser only. Safe to repeat. */
    upsertCourt: write(UpsertCourtInputSchema, CourtSchema, organiser),
    /** Removes a court with no match left on it. Organiser only. */
    removeCourt: write(RemoveCourtInputSchema, DoneSchema, organiser, ['invalid_state']),
    /** Sets a court's PIN, or makes a new one and sends it to the referee's mobile (C-22). Organiser only. */
    setPin: write(SetPinInputSchema, CourtSchema, organiser),
    /** Saves the YouTube link of each court. Organiser only. Safe to repeat. */
    updateStreams: write(UpdateStreamsInputSchema, z.array(CourtSchema), organiser),
    /** The login code channels and their costs. Organiser only. */
    getLoginCodes: read(None, LoginCodeSettingsSchema, organiser),
    /** Switches player login channels on or off; at least one stays on (C-21). Organiser only. */
    updateLoginCodes: write(UpdateLoginCodeSettingsInputSchema, LoginCodeSettingsSchema, organiser),
    /** The payment gateway's state and fee rates. Never a key. Organiser only. */
    getPayments: read(None, PaymentsSetupSchema, organiser),
    /** The organiser allow-list (audit question 34). Organiser only. */
    listOrganisers: read(None, z.array(OrganiserAccountSchema), organiser),
    /** Adds a work email to the allow-list. Organiser only. */
    addOrganiser: write(AddOrganiserInputSchema, OrganiserAccountSchema, organiser, ['conflict']),
    /** Removes an organiser; the last one cannot be removed. Organiser only. */
    removeOrganiser: write(RemoveOrganiserInputSchema, DoneSchema, organiser, ['invalid_state']),
  },

  enquiries: {
    /** Sends an enquiry from Builds, Events or Venues (L-01). Anyone; limited per device. Safe to repeat: the same `clientId` is saved once. */
    create: write(CreateEnquiryInputSchema, EnquirySchema, anyone),
    /** The enquiries received, newest first; `isNew` until an organiser marks them read. Organiser only. */
    list: read(paged(EnquiryFilterSchema.shape), pageOf(EnquirySchema), organiser),
    /** Marks enquiries read, so they are no longer `isNew`; answers how many are still new. Safe to repeat. Organiser only. */
    markRead: write(MarkEnquiriesReadInputSchema, NewEnquiryCountSchema, organiser),
  },

  audit: {
    /** The activity log: every start, move, walkover, correction, approval and refund with who and when. Organiser only. */
    list: read(paged(AuditFilterSchema.shape), pageOf(AuditEntrySchema), organiser),
  },

  media: {
    /**
     * Stores one photo (D-25) for a purpose and an owner and answers it with its URL; resize it first with
     * `resizeImage` (`src/api/media`). JPEG, PNG or WebP only (`unsupported_type`, also when the bytes are not
     * the type they say), up to 8 MB (`too_large`). Covers and gallery photos: organiser only, for a tournament
     * or a wizard draft's `clientId`. Entry photos: the player for themselves (owner: own player id), or an
     * organiser. Squad photos: the team's owner for own team, or an organiser. Profile photos: the player for
     * themselves, or an organiser, for a player id. FLEXON home pictures (`site_photo`): organiser only, for a
     * business key (D-31). A photo is used by passing its id on.
     */
    upload: write(UploadMediaInputSchema, MediaRefSchema, payer, ['unsupported_type', 'too_large', 'access_paused']),
    /**
     * Deletes a photo and takes it off the tournament, gallery or player it was on. Who may: as `upload` for the
     * same photo. Safe to repeat: a photo already gone is `not_found`.
     */
    remove: write(MediaRefInputSchema, DoneSchema, payer, ['access_paused']),
    /**
     * An owner's photos, newest first. Tournament photos: anyone once the tournament is published (organisers
     * also drafts). Squad, profile and FLEXON home photos: anyone. Entry photos: the player themselves and organisers.
     */
    list: read(paged(MediaFilterSchema.shape), pageOf(MediaRefSchema), anyone),
  },

  organiser: {
    /**
     * The day board: the tiles and the "up next" queue of one tournament (the day's biggest unless one is
     * asked for), every court with its state, elapsed time and referee connection, and "needs you". Organiser only.
     */
    getDayBoard: read(DayBoardInputSchema, DayBoardSchema, organiser),
    /** Only the "needs you" list, for the badge. Organiser only. */
    listNeedsYou: read(None, z.array(NeedsYouItemSchema), organiser),
  },

  system: {
    /** The backend's clock and the venue's day: views count down and say "today" from this, not the device's clock. */
    now: read(None, ServerClockSchema, anyone),
  },

  site: {
    /** The FLEXON home's four businesses in the organiser's order (D-31): name, one line, status, picture, action label. Anyone, no login. */
    getHome: read(None, SiteHomeSchema, anyone),
    /**
     * Saves one business's fields and answers it. FLEXON PLAY stays `active` (it is the live product):
     * any other status for `play` is `play_status_locked`. A `photoId` must be a `site_photo` of this business
     * (`validation`, field `photoId`). Logged (`site_edit`) and told on `site:home`. Safe to repeat. Organiser only.
     */
    updateBusiness: write(UpdateBusinessInputSchema, BusinessSchema, organiser, ['play_status_locked']),
    /** Puts the four businesses in a new order (each key once) and answers the home. Logged (`site_edit`) and told on `site:home`. Safe to repeat. Organiser only. */
    reorderBusinesses: write(ReorderBusinessesInputSchema, SiteHomeSchema, organiser),
    /**
     * What the home's sliding text shows now (D-35), in the organiser's order: each message that is on and inside its
     * start and end (by the backend's clock), and each automatic fact that is switched on, worked out from FLEXON PLAY's
     * data (published tournaments only). `watch` names the tournaments to listen to. Anyone, no login.
     */
    getTicker: read(None, SiteTickerSchema, anyone),
    /** The sliding text as the organiser set it: every message (on or off, any time) and every fact switch, in order. Organiser only. */
    getTickerSettings: read(None, TickerSettingsSchema, organiser),
    /**
     * Saves the whole order of messages and fact switches and answers it. Each fact once, each message id once, at most
     * 20 messages of 1 to 120 characters, an end after its start (`validation` naming the field, as `items.2.endsAt`).
     * Logged (`ticker_edit`, before and after) and told on `site:home` (`ticker`). Safe to repeat: the same order is no
     * change and logs nothing. Organiser only.
     */
    updateTickerSettings: write(UpdateTickerSettingsInputSchema, TickerSettingsSchema, organiser),
    /**
     * Live on PLAY: the YouTube videos FLEXON PLAY's home plays now, in the organiser's order, each as a video id
     * (never the pasted link). Empty while the switch is off or no video is on. Anyone, no login.
     */
    getLiveStreams: read(None, SiteLiveStreamsSchema, anyone),
    /** Live on PLAY as the organiser set it: the switch and every video (on or off), in order. Organiser only. */
    getLiveStreamSettings: read(None, LiveStreamSettingsSchema, organiser),
    /**
     * Saves the switch and the whole list of videos and answers it. At most 6 videos, each id once, a title of 2 to 60
     * characters, a link YouTube can play (`validation` naming the field, as `streams.1.url`). Logged (`site_edit`,
     * before and after) and told on `site:home` (`streams`). Safe to repeat: the same list is no change. Organiser only.
     */
    updateLiveStreamSettings: write(UpdateLiveStreamSettingsInputSchema, LiveStreamSettingsSchema, organiser),
  },
  guide: {
    /**
     * Production: IV-AI, the Tournament Builder Guide. Takes the conversation (and a format file: Word or text as
     * text, a PDF as base64) and answers in Markdown what to pick on each step of the builder and what it cannot do.
     * Answered by the language model when the backend has one (`source: 'ai'`), else by FLEXON's own reading of
     * the text (`offline`). Stores nothing; safe to repeat. Organiser only.
     */
    ask: write(GuideAskInputSchema, GuideReplySchema, organiser),
  },
} as const satisfies Record<string, Record<string, MethodSpec>>;

/** Methods only the mock adapter has. The Supabase adapter never offers them. */
export const mockOnlySpec = {
  auth: {
    /** Questions-log 9: the right login code or court PIN for the labelled demo helper. Mock adapter only. */
    demoCodeHint: read(DemoCodeHintInputSchema, DemoCodeHintSchema, anyone),
  },
} as const satisfies Record<string, Record<string, MethodSpec>>;

type Method<S> = S extends MethodSpec<infer I, infer O>
  ? (input: z.output<I>) => Promise<Result<z.output<O>>>
  : never;
type Namespace<N> = { [K in keyof N]: Method<N[K]> };

export type ApiSpec = typeof apiSpec;
export type ApiNamespace = keyof ApiSpec;

/** Realtime: the one part of the client that is not request and response. */
export interface RealtimeApi {
  /**
   * Listens to a channel; every event is typed by the channel's name. Build names with `channels` from the
   * contract. Returns the function that stops listening. Who may listen is in `channelCatalogue`; a channel
   * the caller may not hear delivers nothing and reports `forbidden` to `onError`.
   */
  subscribe<C extends ChannelName>(
    channel: C,
    handler: (event: ChannelEvent<C>) => void,
    onError?: (error: ApiError) => void,
  ): Unsubscribe;
  /** Reports the connection state now and on every change. */
  onStatus(handler: (status: RealtimeStatus) => void): Unsubscribe;
}

export type AuthApi = Namespace<ApiSpec['auth']> & Partial<Namespace<(typeof mockOnlySpec)['auth']>>;
export type TournamentsApi = Namespace<ApiSpec['tournaments']>;
export type EntriesApi = Namespace<ApiSpec['entries']>;
export type PlayersApi = Namespace<ApiSpec['players']>;
export type TeamsApi = Namespace<ApiSpec['teams']>;
export type MatchesApi = Namespace<ApiSpec['matches']>;
export type ScoringApi = Namespace<ApiSpec['scoring']>;
export type DrawApi = Namespace<ApiSpec['draw']>;
export type ScheduleApi = Namespace<ApiSpec['schedule']>;
export type AlertsApi = Namespace<ApiSpec['alerts']>;
export type PaymentsApi = Namespace<ApiSpec['payments']>;
export type SetupApi = Namespace<ApiSpec['setup']>;
export type EnquiriesApi = Namespace<ApiSpec['enquiries']>;
export type AuditApi = Namespace<ApiSpec['audit']>;
export type MediaApi = Namespace<ApiSpec['media']>;
export type OrganiserApi = Namespace<ApiSpec['organiser']>;
export type SystemApi = Namespace<ApiSpec['system']>;
export type SiteApi = Namespace<ApiSpec['site']>;
export type GuideApi = Namespace<ApiSpec['guide']>;

export interface ApiClient {
  /** Which adapter this is. Views do not branch on it; demo helpers key off `auth.demoCodeHint` being there. */
  readonly adapter: 'mock' | 'supabase' | 'live';
  /**
   * Mock only: this tab's id, set because the mock keeps one session per tab (see `src/api/mock/README.md`), so the
   * hooks keep their copy of the session per tab too. Absent on Supabase, whose one session is every tab's.
   */
  readonly tabId?: string;
  readonly auth: AuthApi;
  readonly tournaments: TournamentsApi;
  readonly entries: EntriesApi;
  readonly players: PlayersApi;
  readonly teams: TeamsApi;
  readonly matches: MatchesApi;
  readonly scoring: ScoringApi;
  readonly draw: DrawApi;
  readonly schedule: ScheduleApi;
  readonly alerts: AlertsApi;
  readonly payments: PaymentsApi;
  readonly setup: SetupApi;
  readonly enquiries: EnquiriesApi;
  readonly audit: AuditApi;
  readonly media: MediaApi;
  readonly organiser: OrganiserApi;
  readonly system: SystemApi;
  readonly site: SiteApi;
  readonly guide: GuideApi;
  readonly realtime: RealtimeApi;
}
