/** Production: the words of the six racquet sports, in the builder, the Rules tab and the scoring views. */
import type { SportKey } from '@/contract';
import type { ScoringRules } from '@/contract/rules';

export const sportNames: Record<SportKey, string> = {
  pickleball: 'Pickleball',
  padel: 'Padel',
  badminton: 'Badminton',
  tennis: 'Tennis',
  table_tennis: 'Table tennis',
  squash: 'Squash',
};

/** One line on each sport in the builder's sport picker. */
export const sportDetail: Record<SportKey, string> = {
  pickleball: 'Games to 11, 15 or 21. Side-out or rally scoring.',
  padel: 'Pairs only. Sets of games, tie-break at 6–6, golden or star point.',
  badminton: 'Games to 21, rally scoring, capped at 30.',
  tennis: 'Sets of games, tie-break at 6–6, match tie-break option.',
  table_tennis: 'Games to 11, best of 5 or 7, serve changes every 2 points.',
  squash: 'Games to 11, point-a-rally, best of 5.',
};

/** What one "game" of the scoring engine is called in a sport: a set in tennis and padel. */
export const unitWord = (sport: SportKey | undefined, n = 1): string => {
  const set = sport === 'tennis' || sport === 'padel';
  return set ? (n === 1 ? 'set' : 'sets') : n === 1 ? 'game' : 'games';
};
export const UnitWord = (sport: SportKey | undefined, n = 1): string => {
  const w = unitWord(sport, n);
  return w.charAt(0).toUpperCase() + w.slice(1);
};
/** What the referee taps for: points, or games in tennis and padel. */
export const scoreWord = (sport: SportKey | undefined, n = 2): string => {
  const games = sport === 'tennis' || sport === 'padel';
  return games ? (n === 1 ? 'game' : 'games') : n === 1 ? 'point' : 'points';
};

export const sportBuilder = {
  sportLabel: 'Sport',
  sportLocked: 'The sport cannot change after publishing.',
  pairsOnly: (sport: string) => `${sport} is played in pairs: singles is not offered.`,
  target: (sport: SportKey) => (sport === 'tennis' || sport === 'padel' ? 'Games to win a set' : sport === 'pickleball' ? 'Games to' : 'Points to win a game'),
  targetOption: (sport: SportKey, n: number) =>
    sport === 'tennis' || sport === 'padel' ? (n === 4 ? '4 (short)' : n === 8 ? '8 (pro set)' : String(n)) : String(n),
  bestOf: (sport: SportKey) => (sport === 'tennis' || sport === 'padel' ? 'Sets' : 'Best of'),
  bestOfOption: (sport: SportKey, n: number) => (sport === 'tennis' || sport === 'padel' ? (n === 1 ? '1 set' : `Best of ${n}`) : String(n)),
  winBy: (sport: SportKey) => (sport === 'tennis' || sport === 'padel' ? 'Winning a set' : 'Winning a game'),
  winBy2: (sport: SportKey) => (sport === 'tennis' || sport === 'padel' ? 'Advantage set (win by 2 games)' : 'Win by 2'),
  golden: (sport: SportKey) => (sport === 'badminton' ? 'Capped' : sport === 'tennis' || sport === 'padel' ? 'Tie-break' : 'Golden point'),
  goldenNote: (sport: SportKey, at: number) =>
    sport === 'badminton'
      ? `At ${at}–${at} the next point wins the game (capped at ${at + 1}).`
      : sport === 'tennis' || sport === 'padel'
        ? `At ${at}–${at} a tie-break decides the set (scored as one game, ${at + 1}–${at}).`
        : `At ${at}–${at} the next point wins the game.`,
  goldenAt: (sport: SportKey) => (sport === 'badminton' ? 'Last point at (each)' : sport === 'tennis' || sport === 'padel' ? 'Tie-break at (games each)' : 'Golden point at (each)'),
  deciding: 'Deciding set',
  decidingFull: 'A full set',
  goldenAtHint: (n: number) => `Empty: ${n}–${n}.`,
  decidingHint: 'Points in a match tie-break; 0 plays a full set.',
  decidingTo: (n: number) => `Match tie-break to ${n}`,
  decidingNote: 'The referee scores the match tie-break in points, win by 2.',
  deuce: 'At deuce (40–40)',
  deuceNames: { advantage: 'Advantage', golden: 'Golden point', star: 'Star point' } as const,
  timeoutsNote: (sport: SportKey) =>
    sport === 'pickleball'
      ? 'Preset from the game length: 2 for games to 11 or 15, 3 for games to 21.'
      : sport === 'table_tennis'
        ? 'Table tennis allows one time-out a match; set 1 to give each side one a game.'
        : 'Most events play without time-outs in this sport; breaks between games are always allowed.',
  scoreUnitNote: (sport: SportKey) =>
    sport === 'tennis' || sport === 'padel'
      ? 'The referee scores games: each tap is a game won, and a set is one "game" of the score sheet.'
      : '',
  recommended: (sport: string) => `Popular in ${sport}`,
};

/** Tennis and padel matches: the engine's games are sets (the serve passes every game). */
export const isSetScored = (rules: Pick<ScoringRules, 'serveEvery'>): boolean => rules.serveEvery === 1;
/** "game" or "set" for a match's rules. */
export const unitOf = (rules: Pick<ScoringRules, 'serveEvery'>): 'game' | 'set' => (isSetScored(rules) ? 'set' : 'game');

/** A match's format in words from its rules alone (the scoring views do not know the sport). */
export function matchFormatLine(rules: Pick<ScoringRules, 'bestOf' | 'target' | 'scoring' | 'winBy' | 'goldenPointAt' | 'decidingTarget' | 'serveEvery'>): string | null {
  if (isSetScored(rules)) return sportScoringLine('tennis', rules);
  if (rules.scoring === 'rally' && rules.goldenPointAt !== undefined && rules.goldenPointAt >= rules.target) return sportScoringLine('badminton', rules);
  return null;
}

/** The derived Rules tab lines a sport adds. */
export const sportRulesLines = {
  deuceLabel: 'Deuce',
  deuce: {
    advantage: 'Advantage: a game at 40–40 goes on until a side is two points ahead.',
    golden: 'Golden point: at 40–40 the next point wins the game; the receivers choose the side.',
    star: 'Star point: two advantage points at 40–40, then a golden point decides the game.',
  },
  goldenLabel: (sport: SportKey) => (sport === 'badminton' ? 'Cap' : sport === 'tennis' || sport === 'padel' ? 'Tie-break' : 'Golden point'),
  golden: (sport: SportKey, at: number) =>
    sport === 'badminton'
      ? `At ${at}–${at} the next point wins the game (capped at ${at + 1}).`
      : sport === 'tennis' || sport === 'padel'
        ? `A tie-break at ${at}–${at} in every set.`
        : `Golden point at ${at}–${at}.`,
};

/**
 * The scoring line of a category on the Rules tab, in the sport's words. Pickleball keeps its own lines (play copy).
 * "Best of 3 games to 21, rally scoring, win by 2, capped at 30"; "Best of 3 sets of 6 games, tie-break at 6–6,
 * a match tie-break to 10 in place of the deciding set".
 */
export function sportScoringLine(sport: SportKey, rules: Pick<ScoringRules, 'bestOf' | 'target' | 'winBy' | 'goldenPointAt' | 'decidingTarget'>): string {
  const g = rules.goldenPointAt;
  if (sport === 'tennis' || sport === 'padel') {
    const sets = rules.bestOf === 1 ? '1 set' : `Best of ${rules.bestOf} sets`;
    const tie = g === undefined ? 'advantage sets (win by 2 games)' : `tie-break at ${g}–${g}`;
    const deciding = rules.decidingTarget !== undefined && rules.bestOf > 1 ? `, a match tie-break to ${rules.decidingTarget} in place of the deciding set` : '';
    return `${sets} of ${rules.target} games, ${tie}${deciding}`;
  }
  const games = rules.bestOf === 1 ? '1 game' : `Best of ${rules.bestOf} games`;
  const cap = g === undefined ? '' : sport === 'badminton' ? `, capped at ${g + 1}` : `, golden point at ${g}–${g}`;
  return `${games} to ${rules.target}, rally scoring, win by ${rules.winBy}${cap}`;
}
