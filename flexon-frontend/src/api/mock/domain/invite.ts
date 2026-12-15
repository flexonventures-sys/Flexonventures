/**
 * A league's team (captain) registration is never public: it opens only from the link the organiser shares,
 * which carries the league's secret key (`db.runtime.captainKeys`). A new link makes the old one stop working.
 */
import type { Category, Tournament } from '../../../contract';
import { randomHex } from '../ctx';
import type { Db } from '../db';

export const isInviteOnly = (tournament: Tournament, category: Category): boolean => tournament.type === 'league' && category.discipline === 'team';

export const captainKeyOf = (db: Db, tournamentId: string): string | null => db.runtime.captainKeys?.[tournamentId] ?? null;

/** Whether `key` is the league's current captain key. */
export function keyOpens(db: Db, tournamentId: string, key: string | undefined): boolean {
  const current = captainKeyOf(db, tournamentId);
  return current !== null && typeof key === 'string' && key === current;
}

/** Makes (or replaces) the league's captain key: 128 random bits (SEC-18). */
export function newCaptainKey(db: Db, tournamentId: string): string {
  const key = randomHex(16);
  db.runtime.captainKeys = { ...(db.runtime.captainKeys ?? {}), [tournamentId]: key };
  return key;
}
