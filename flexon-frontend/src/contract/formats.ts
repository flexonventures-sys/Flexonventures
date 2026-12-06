import { z } from 'zod';

/**
 * Production: the Format Library, one format per category. Each format runs on one of the draw engine's
 * stages: `rr` (one table), `ko` (a seeded bracket), `groups` (groups, then a knockout), or `rounds`, where the
 * organiser makes one round at a time from the results so far (Swiss, King of the Court, Americano and the rest:
 * `src/lib/draw/rounds.ts`). Team formats are league tournaments (ties between teams with owners).
 */
export const FORMAT_IDS = [
  'single_elim',
  'double_elim',
  'compass',
  'consolation',
  'round_robin',
  'pools_single_elim',
  'pools_double_elim',
  'pools_medal',
  'rr_double_elim_flights',
  'swiss',
  'king_court',
  'shootout',
  'ladder',
  'rotating',
  'americano',
  'mexicano',
  'scramble',
  'mlp_team',
  'team_custom',
  'team_knockout',
  'box_league',
  'flex_league',
] as const;
export const FormatIdSchema = z.enum(FORMAT_IDS);
export type FormatId = z.infer<typeof FormatIdSchema>;

export type FormatFamily = 'elimination' | 'round_robin' | 'pools' | 'progressive' | 'social' | 'team' | 'league';
export type CategoryStage = 'rr' | 'ko' | 'groups' | 'rounds';

export interface FormatInfo {
  id: FormatId;
  family: FormatFamily;
  /** Who enters: a pair (or a singles player), one player who gets a new partner each round, or a team. */
  participant: 'pair' | 'player' | 'team';
  stage: CategoryStage;
  /** `groups` stage: the groups and how many go through; a knockout's third place. */
  groupCount?: 1 | 2 | 4;
  qualifiersPerGroup?: 1 | 2;
  thirdPlace?: 'none' | 'match' | 'consolation';
  /** `rounds` stage: rounds made when the category does not say. Null: until the format decides (double elimination). */
  rounds?: number | null;
}

export const FORMATS: readonly FormatInfo[] = [
  { id: 'single_elim', family: 'elimination', participant: 'pair', stage: 'ko', thirdPlace: 'match' },
  { id: 'double_elim', family: 'elimination', participant: 'pair', stage: 'rounds', rounds: null },
  { id: 'compass', family: 'elimination', participant: 'pair', stage: 'rounds', rounds: 3 },
  { id: 'consolation', family: 'elimination', participant: 'pair', stage: 'ko', thirdPlace: 'consolation' },
  { id: 'round_robin', family: 'round_robin', participant: 'pair', stage: 'rr' },
  { id: 'pools_single_elim', family: 'pools', participant: 'pair', stage: 'groups', groupCount: 2, qualifiersPerGroup: 2, thirdPlace: 'none' },
  { id: 'pools_double_elim', family: 'pools', participant: 'pair', stage: 'rounds', rounds: null },
  { id: 'pools_medal', family: 'pools', participant: 'pair', stage: 'groups', groupCount: 2, qualifiersPerGroup: 2, thirdPlace: 'match' },
  { id: 'rr_double_elim_flights', family: 'pools', participant: 'pair', stage: 'rounds', rounds: null },
  { id: 'swiss', family: 'progressive', participant: 'pair', stage: 'rounds', rounds: 5 },
  { id: 'king_court', family: 'progressive', participant: 'pair', stage: 'rounds', rounds: 6 },
  { id: 'shootout', family: 'progressive', participant: 'player', stage: 'rounds', rounds: 6 },
  { id: 'ladder', family: 'league', participant: 'pair', stage: 'rounds', rounds: 6 },
  { id: 'rotating', family: 'social', participant: 'player', stage: 'rounds', rounds: 7 },
  { id: 'americano', family: 'social', participant: 'player', stage: 'rounds', rounds: 7 },
  { id: 'mexicano', family: 'social', participant: 'player', stage: 'rounds', rounds: 6 },
  { id: 'scramble', family: 'social', participant: 'player', stage: 'rounds', rounds: 5 },
  { id: 'mlp_team', family: 'team', participant: 'team', stage: 'rr' },
  { id: 'team_custom', family: 'team', participant: 'team', stage: 'rr' },
  { id: 'team_knockout', family: 'team', participant: 'team', stage: 'ko' },
  { id: 'box_league', family: 'league', participant: 'pair', stage: 'groups', groupCount: 4, qualifiersPerGroup: 1, thirdPlace: 'none' },
  { id: 'flex_league', family: 'league', participant: 'pair', stage: 'rr' },
];

/** Formats where players enter on their own and get a new partner every round (doubles matches of single entries). */
export const PARTNER_FORMAT_IDS: readonly FormatId[] = ['shootout', 'rotating', 'americano', 'mexicano', 'scramble'];

export const formatInfo = (id: FormatId): FormatInfo => FORMATS.find((f) => f.id === id) ?? (FORMATS[0] as FormatInfo);
/** The formats a singles or doubles tournament's categories may use (team formats are league tournaments). */
export const CATEGORY_FORMATS = FORMATS.filter((f) => f.participant !== 'team');
export const TEAM_FORMATS = FORMATS.filter((f) => f.participant === 'team');

/** The stage a category plays: its format's, else the tournament's (`rr_playoffs` is groups then a knockout). */
export function categoryStage(tournamentStage: 'rr' | 'ko' | 'groups' | 'rr_playoffs', formatId?: FormatId | null): CategoryStage {
  if (formatId) return formatInfo(formatId).stage;
  return tournamentStage === 'rr_playoffs' ? 'groups' : tournamentStage;
}
