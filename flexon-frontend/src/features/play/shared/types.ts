import type { OutputOf } from '@/api/hooks';

/** Read shapes as the hooks return them; screens never import the contract. */
export type TournamentView = OutputOf<'tournaments', 'get'>;
export type CategoryView = TournamentView['categories'][number];
export type MatchView = OutputOf<'matches', 'get'>;
export type PlayerView = OutputOf<'players', 'get'>;
export type AlertItem = OutputOf<'alerts', 'list'>['items'][number];
export type Round = MatchView['round'];
export type BracketView = OutputOf<'draw', 'getBracket'>;
export type BracketMatchView = BracketView['rounds'][number][number];
export type TieView = OutputOf<'teams', 'listTies'>['items'][number];
