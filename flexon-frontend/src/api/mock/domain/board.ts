/** The organiser's day (research 4.6): every court with what is on it, and what waits for a decision. */
import type { z } from 'zod';

import type { Match, NeedsYouItemSchema } from '../../../contract';

import { type Ctx, isOnCourt } from '../ctx';
import { entryName, isHoldEnded, lateArrivalOf, refereeConnection } from '../views';

import { courtState } from './play';

type Item = z.input<typeof NeedsYouItemSchema>;

export const isDecided = (match: Match): boolean => match.sides.every((side) => side.entryId !== null);

export function needsYou(ctx: Ctx): Item[] {
  const { db, now } = ctx;
  const items: Item[] = [];
  for (const entry of db.entries.filter((e) => e.status === 'pending_review')) {
    items.push({ kind: 'entry_review', id: `entry_review:${entry.id}`, since: entry.updatedAt, entryId: entry.id, tournamentId: entry.tournamentId, names: [entryName(db, entry)] });
  }
  for (const entry of db.entries.filter((e) => isHoldEnded(db, e))) {
    items.push({ kind: 'partner_hold_ended', id: `partner_hold_ended:${entry.id}`, since: entry.partnerInvite?.holdUntil ?? entry.updatedAt, entryId: entry.id, tournamentId: entry.tournamentId, names: [entryName(db, entry)] });
  }
  for (const court of db.courts) {
    const { state, match, next } = courtState(ctx, court.number);
    const referee = refereeConnection(ctx, court.number);
    if (match && isOnCourt(match) && referee.state === 'offline' && referee.lastSeenAt) {
      items.push({ kind: 'referee_offline', id: `referee_offline:${court.number}`, since: referee.lastSeenAt, court: court.number, refereeName: court.refereeName, matchId: match.id, queuedCount: referee.queuedCount });
    }
    if (state === 'free' && next && isDecided(next) && Date.parse(next.scheduledAt) <= now) {
      items.push({ kind: 'court_idle', id: `court_idle:${court.number}`, since: next.scheduledAt, court: court.number, nextMatchId: next.id });
    }
  }
  for (const tie of db.ties) {
    if (tie.status === 'completed' || now < Date.parse(tie.startsAt)) continue;
    for (const teamId of [tie.teamAId, tie.teamBId]) {
      const team = db.teams.find((t) => t.id === teamId);
      if (!team || db.lineups.some((l) => l.tieId === tie.id && l.teamId === team.id)) continue;
      items.push({ kind: 'lineup_missing', id: `lineup_missing:${tie.id}:${team.id}`, since: tie.startsAt, tieId: tie.id, teamId: team.id, teamName: team.name, startsAt: tie.startsAt });
    }
  }
  // D-22: a called side that has not reported; the organiser decides, nothing is automatic.
  for (const match of db.matches) {
    const forfeit = isDecided(match) ? lateArrivalOf(ctx, match) : null;
    if (!forfeit) continue;
    const since = forfeit.available === 'match_forfeit' ? forfeit.matchForfeitAt : forfeit.gameForfeitAt;
    if (forfeit.available !== 'none' && since) items.push({ kind: `${forfeit.available}_available`, id: `${forfeit.available}_available:${match.id}`, since, matchId: match.id, court: match.court });
  }
  return items.sort((a, b) => Date.parse(a.since) - Date.parse(b.since));
}
