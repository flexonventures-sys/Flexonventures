/**
 * Production: the six racquet sports the tournament builder runs. Each sport says what the referee scores (points,
 * or games in tennis and padel, where a "game" of the engine is a set), which disciplines it has, the scoring
 * choices the builder offers and the rules a new category starts from. Pure data and functions.
 */
import type { FormatId, SportKey } from '@/contract';
import type { MatchFormat, ScoringRules } from '@/contract/rules';

export type SportProfile = {
  key: SportKey;
  /** `points`: a game is won on points (pickleball, badminton, table tennis, squash). `games`: tennis and padel,
   * where the referee scores games and the engine's "game" is a set. */
  unit: 'points' | 'games';
  /** Singles tournaments (and singles league matches) are offered. Padel is played in pairs only. */
  hasSingles: boolean;
  /** Side-out scoring is offered (pickleball only); every other sport scores every rally. */
  hasSideout: boolean;
  /** The targets the builder offers: points to win a game, or games to win a set. */
  targets: readonly number[];
  bestOf: readonly number[];
  timeouts: readonly number[];
  /** Deciding-game targets offered in place of a full deciding set (match tie-break); empty for none. */
  decidingTargets: readonly number[];
  /** The win-by choices: `golden` is the sport's cap, tie-break or golden point. */
  golden: 'golden_point' | 'cap' | 'tiebreak' | 'none';
  /** Formats from the Format Library that suit the sport, most used first. */
  formats: readonly FormatId[];
  /** In-game deuce rules (tennis and padel): written on the Rules tab, not scored. */
  deuce: readonly Deuce[];
};
export type Deuce = 'advantage' | 'golden' | 'star';

export const SPORT_KEYS: readonly SportKey[] = ['pickleball', 'padel', 'badminton', 'tennis', 'table_tennis', 'squash'];

export const SPORTS: Record<SportKey, SportProfile> = {
  pickleball: {
    key: 'pickleball',
    unit: 'points',
    hasSingles: true,
    hasSideout: true,
    targets: [11, 15, 21],
    bestOf: [1, 3, 5],
    timeouts: [0, 1, 2, 3],
    decidingTargets: [],
    golden: 'golden_point',
    formats: ['single_elim', 'pools_single_elim', 'round_robin', 'double_elim', 'pools_medal', 'americano', 'king_court', 'ladder'],
    deuce: [],
  },
  padel: {
    key: 'padel',
    unit: 'games',
    hasSingles: false,
    hasSideout: false,
    targets: [4, 6, 8],
    bestOf: [1, 3],
    timeouts: [0, 1],
    decidingTargets: [7, 10],
    golden: 'tiebreak',
    formats: ['americano', 'mexicano', 'pools_single_elim', 'single_elim', 'round_robin', 'king_court', 'box_league', 'consolation'],
    deuce: ['golden', 'star', 'advantage'],
  },
  badminton: {
    key: 'badminton',
    unit: 'points',
    hasSingles: true,
    hasSideout: false,
    targets: [11, 15, 21],
    bestOf: [1, 3, 5],
    timeouts: [0, 1, 2],
    decidingTargets: [],
    golden: 'cap',
    formats: ['single_elim', 'pools_single_elim', 'round_robin', 'pools_medal', 'double_elim', 'consolation', 'swiss', 'box_league'],
    deuce: [],
  },
  tennis: {
    key: 'tennis',
    unit: 'games',
    hasSingles: true,
    hasSideout: false,
    targets: [4, 6, 8],
    bestOf: [1, 3, 5],
    timeouts: [0, 1],
    decidingTargets: [7, 10],
    golden: 'tiebreak',
    formats: ['single_elim', 'pools_single_elim', 'round_robin', 'consolation', 'compass', 'box_league', 'ladder', 'swiss'],
    deuce: ['advantage', 'golden'],
  },
  table_tennis: {
    key: 'table_tennis',
    unit: 'points',
    hasSingles: true,
    hasSideout: false,
    targets: [11, 21],
    bestOf: [1, 3, 5, 7],
    timeouts: [0, 1],
    decidingTargets: [],
    golden: 'none',
    formats: ['pools_single_elim', 'single_elim', 'round_robin', 'swiss', 'double_elim', 'pools_medal', 'king_court', 'ladder'],
    deuce: [],
  },
  squash: {
    key: 'squash',
    unit: 'points',
    hasSingles: true,
    hasSideout: false,
    targets: [9, 11, 15],
    bestOf: [1, 3, 5],
    timeouts: [0, 1],
    decidingTargets: [],
    golden: 'none',
    formats: ['single_elim', 'box_league', 'consolation', 'compass', 'round_robin', 'pools_single_elim', 'ladder', 'swiss'],
    deuce: [],
  },
};

export const sportOf = (key: SportKey | undefined): SportProfile => SPORTS[key ?? 'pickleball'];

/** Badminton's cap: 30 in a game to 21, 21 in a game to 15, 15 in a game to 11 (the last point at cap - 1 all wins). */
const BADMINTON_CAP: Record<number, number> = { 21: 30, 15: 21, 11: 15 };

/**
 * The default golden score of a game to `target`: one below it in pickleball (D-23), the cap minus one in badminton
 * (29 all in a game to 21), the set's games each in tennis and padel (the tie-break at 6-6). Null: the sport has none.
 */
export function goldenDefault(sport: SportKey, target: number): number | null {
  const g = SPORTS[sport].golden;
  if (g === 'golden_point') return target - 1;
  if (g === 'cap') return (BADMINTON_CAP[target] ?? target + 9) - 1;
  if (g === 'tiebreak') return target;
  return null;
}

/** Serve passes every this many points (table tennis 2) or every game (tennis, padel); undefined: the rally's winner serves. */
const SERVE_EVERY: Partial<Record<SportKey, number>> = { table_tennis: 2, tennis: 1, padel: 1 };

/**
 * The rules a new category starts from. Pickleball keeps L-10 and C-18 (doubles best of 3 to 11 side-out, singles one
 * game to 15 rally). Badminton: best of 3 to 21, capped at 30 (BWF). Table tennis: best of 5 to 11 (ITTF). Squash: best
 * of 5 to 11, point-a-rally (PSA). Tennis: best of 3 sets of 6 games, tie-break at 6-6 (ITF). Padel: best of 3 sets of
 * 6 games, tie-break at 6-6 (FIP).
 */
export function sportRules(sport: SportKey, format: MatchFormat): ScoringRules {
  const base = { winBy: 2, format, timeoutSeconds: 60 } as const;
  const every = SERVE_EVERY[sport];
  const serve = every === undefined ? {} : { serveEvery: every };
  switch (sport) {
    case 'badminton':
      return { ...base, scoring: 'rally', target: 21, bestOf: 3, timeoutsPerGame: 0, goldenPointAt: 29 };
    case 'table_tennis':
      return { ...base, scoring: 'rally', target: 11, bestOf: 5, timeoutsPerGame: 1, endChangeAt: 5, ...serve };
    case 'squash':
      return { ...base, scoring: 'rally', target: 11, bestOf: 5, timeoutsPerGame: 0, endChangeAt: null };
    case 'tennis':
    case 'padel':
      return { ...base, scoring: 'rally', target: 6, bestOf: 3, timeoutsPerGame: 0, goldenPointAt: 6, endChangeAt: null, ...serve };
    default:
      return format === 'doubles'
        ? { ...base, scoring: 'sideout', target: 11, bestOf: 3, timeoutsPerGame: 2 }
        : { ...base, scoring: 'rally', target: 15, bestOf: 1, timeoutsPerGame: 2 };
  }
}

/** Whether the sport's own win-by rule (cap, tie-break) is on by default in the builder. */
export const goldenOnByDefault = (sport: SportKey) => SPORTS[sport].golden === 'cap' || SPORTS[sport].golden === 'tiebreak';

/** The fixed parts of a sport's rules the builder does not show: serve rotation and where the ends change. */
export function sportFixed(sport: SportKey): Pick<ScoringRules, 'serveEvery' | 'endChangeAt'> {
  const r = sportRules(sport, 'doubles');
  return {
    ...(r.serveEvery !== undefined ? { serveEvery: r.serveEvery } : {}),
    ...(r.endChangeAt !== undefined ? { endChangeAt: r.endChangeAt } : {}),
  };
}
