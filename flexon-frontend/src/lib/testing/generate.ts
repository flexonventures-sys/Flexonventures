/** Test helpers only: a small seeded generator for property-style tests. */
import type { MatchEvent, ScoringRules } from '@/contract/rules';

import { createRandom } from '../random';

export interface Gen {
  /** A number in [0, 1). */
  next(): number;
  /** A whole number from `min` to `max`, both included. */
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
}

export function gen(seed: number): Gen {
  const next = createRandom(seed);
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  return {
    next,
    int,
    pick: <T>(items: readonly T[]) => items[int(0, items.length - 1)] as T,
  };
}

export function randomRules(g: Gen): ScoringRules {
  return {
    scoring: g.pick(['sideout', 'rally'] as const),
    target: g.pick([11, 15, 21]),
    winBy: 2,
    bestOf: g.pick([1, 3, 5]),
    format: g.pick(['singles', 'doubles'] as const),
    timeoutsPerGame: g.pick([0, 1, 2]),
    timeoutSeconds: 60,
  };
}

/** A random log. `timeoutRate` is the chance that an event is a timeout. */
export function randomLog(g: Gen, length: number, timeoutRate = 0): MatchEvent[] {
  const bias = 0.3 + g.next() * 0.4;
  const start = Date.UTC(2026, 8, 30, 5, 30, 0);
  return Array.from({ length }, (_, i): MatchEvent => {
    const base = { clientId: `g${i}`, seq: i, at: new Date(start + i * 20_000).toISOString() };
    if (g.next() < timeoutRate) return { type: 'timeout', side: g.pick([0, 1] as const), ...base };
    return { type: 'rally', winner: g.next() < bias ? 0 : 1, ...base };
  });
}

export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

/**
 * A random log with every kind of event: rallies most of the time, then
 * time-outs of every kind, penalties, end changes, starting-server changes, a
 * setup at the start, and now and then a retirement or forfeit.
 */
export function randomRichLog(g: Gen, length: number): MatchEvent[] {
  const bias = 0.3 + g.next() * 0.4;
  const start = Date.UTC(2026, 8, 30, 5, 30, 0);
  const side = () => g.pick([0, 1] as const);
  const player = () => g.pick([0, 1] as const);
  return Array.from({ length }, (_, i): MatchEvent => {
    const base = { clientId: `x${i}`, seq: i, at: new Date(start + i * 20_000).toISOString() };
    const roll = g.next();
    if (i === 0 && roll < 0.5) {
      const tossWinner = side();
      const choice = g.pick(['serve', 'receive', 'end', 'defer'] as const);
      const firstServer = choice === 'serve' ? tossWinner : choice === 'receive' ? (tossWinner === 0 ? 1 : 0) : side();
      return { type: 'setup', tossWinner, choice, firstServer, ends: side(), startingServers: [player(), player()], ...base };
    }
    if (roll < 0.8) return { type: 'rally', winner: g.next() < bias ? 0 : 1, ...base };
    if (roll < 0.86) {
      const kind = g.pick(['standard', 'standard', 'medical', 'referee', 'equipment', 'end_change', 'between_games'] as const);
      return { type: 'timeout', side: side(), kind, ...(kind === 'medical' ? { player: player() } : {}), ...base };
    }
    if (roll < 0.92) {
      const level = g.pick(['verbal', 'technical_warning', 'technical_foul'] as const);
      return { type: 'penalty', side: side(), level, reason: 'Conduct', ...base };
    }
    if (roll < 0.96) return { type: 'end_change', ...base };
    if (roll < 0.985) return { type: 'game_setup', startingServers: [player(), player()], ...base };
    const end = g.pick(['retirement', 'game_forfeit', 'game_forfeit', 'match_forfeit'] as const);
    if (end === 'retirement') {
      return { type: 'retirement', side: side(), reason: 'Injury', player: player(), partnerContinues: g.next() < 0.5, ...base };
    }
    return { type: end, side: side(), cause: g.pick(['late_arrival', 'conduct', 'other'] as const), reason: 'Forfeit', ...base };
  });
}
