/**
 * The contract: every data shape of the web app as a Zod schema, with the types inferred from them (L-05).
 *
 * `rules.ts` holds the engine-facing schemas and belongs to the engine tester (D-10). The files here import
 * what they need from it and never copy it; the names below are the ones API callers meet, re-exported so
 * a view imports from `@/contract` only. Engines keep importing `@/contract/rules` directly.
 */
export * from './ids';
export * from './common';
export * from './errors';
export * from './round';
export * from './form';
export * from './media';
export * from './formats';
export * from './tournament';
export * from './player';
export * from './entry';
export * from './team-ref';
export * from './team';
export * from './match';
export * from './court';
export * from './draw';
export * from './schedule';
export * from './organiser';
export * from './alert';
export * from './payment';
export * from './auth';
export * from './audit';
export * from './enquiry';
export * from './site';
export * from './settings';
export * from './system';
export * from './realtime';
export * from './guide';

export {
  BracketMatchSchema,
  BracketSlotSchema,
  ClashSchema,
  DaySummarySchema,
  EntryOfferSchema,
  EntryPhaseSchema,
  EntryStatusSchema,
  EventNoteSchema,
  FeeStateSchema,
  ForfeitStateSchema,
  FullPolicySchema,
  LeagueRowSchema,
  LineupErrorCodeSchema,
  LineupPicksSchema,
  LineupStatusSchema,
  MatchEventSchema,
  MatchFormatSchema,
  MatchResultSchema,
  MatchStateSchema,
  MatchStatsSchema,
  MoneySummarySchema,
  PairSchema,
  PlacesSchema,
  PlaysInSchema,
  RallyEventSchema,
  RefundPolicySchema,
  ScheduleSlotSchema,
  ROUND_KEYS,
  RoundKeySchema,
  RoundRulesSchema,
  ScoringRulesSchema,
  StageRulesSchema,
  ScoringTypeSchema,
  SideSchema,
  SlotSourceSchema,
  StandingRowSchema,
  ThirdPlaceSchema,
  TieBreakSchema,
  TieMatchSpecSchema,
  TieResultSchema,
  TieSourceSchema,
  TierSchema,
  TIER_IDS,
  CupSchema,
  LeagueStageSchema,
  PlayoffPlanSchema,
  LeaguePointsSchema,
  TimeoutEventSchema,
  TimeoutRecordSchema,
  TournamentProgressSchema,
  WalkoverStateSchema,
  WindowPhaseSchema,
  WindowStateSchema,
} from './rules';
export type {
  BracketMatch,
  BracketSlot,
  Clash,
  DaySummary,
  EntryOffer,
  EntryPhase,
  EntryStatus,
  EventNote,
  FeeState,
  ForfeitState,
  FullPolicy,
  LeagueRow,
  LineupErrorCode,
  LineupPicks,
  LineupStatus,
  MatchEvent,
  MatchFormat,
  MatchResult,
  MatchState,
  MatchStats,
  MoneySummary,
  Pair,
  Places,
  PlaysIn,
  RallyEvent,
  RefundPolicy,
  ScheduleSlot,
  RoundKey,
  RoundRules,
  ScoringRules,
  ScoringType,
  StageRules,
  Side,
  SlotSource,
  StandingRow,
  ThirdPlace,
  TieBreak,
  TieMatchSpec,
  TieResult,
  TieSource,
  Tier,
  Cup,
  LeagueStage,
  PlayoffPlan,
  LeaguePoints,
  TimeoutEvent,
  TimeoutRecord,
  TournamentProgress,
  WalkoverState,
  WindowPhase,
  WindowState,
} from './rules';
