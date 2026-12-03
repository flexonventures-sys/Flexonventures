/**
 * What the clock does by itself (the "system" rows of the state machines): entries open and close on their
 * dates, a partner hold ends, a lineup window opens, a tie starts, a walkover becomes available, a late
 * capture arrives. It runs before every call and on a timer, and does each thing once: everything is keyed
 * to the moment it falls due, between the last sweep and now.
 */
import { channels } from '../../../contract';
import { places } from '../../../lib/entries';
import { type Ctx, alertUsers, audit, emit, formOf, notStarted, ownerOf, tournamentFollowers } from '../ctx';
import { DAY, venueInstant } from '../time';
import { HEARTBEAT_MS, holdEndedFlag, lateArrivalOf, limitOf, placeEntries, windowOf } from '../views';

import { capture, emitPlaces, setStatus } from './entries';
import { SCORER_LOCK_MS, lockTie } from './play';

const SYSTEM = { role: 'system', userId: null, name: 'Flexon', court: null } as const;

/** Returns whether anything changed. */
export function sweep(ctx: Ctx): boolean {
  const { db, now } = ctx;
  const before = ctx.events.length;
  let changed = false;
  const since = Math.min(Date.parse(db.runtime.sweptAt), now);
  /** True when `at` fell due since the last sweep. */
  const due = (at: number | string) => {
    const ms = typeof at === 'number' ? at : Date.parse(at);
    return ms > since && ms <= now;
  };

  for (const tournament of db.tournaments) {
    if (tournament.publishedAt === null || tournament.status === 'completed' || tournament.status === 'cancelled') continue;
    const { controls } = formOf(db, tournament.id);
    const updated = () => emit(ctx, channels.tournament(tournament.id), { type: 'updated', tournamentId: tournament.id });
    if (due(controls.opensAt)) updated();
    if (controls.closedByOrganiserAt === null) {
      if (due(Date.parse(controls.closesAt) - DAY)) {
        const left = places(placeEntries(db, tournament.id), tournament.categories.filter((c) => c.isOffered).map(limitOf)).total.left;
        alertUsers(ctx, tournamentFollowers(db, tournament.id), {
          audience: 'player',
          tournamentId: tournament.id,
          body: { kind: 'entries_closing', closesAt: controls.closesAt, placesLeft: left },
          link: { type: 'tournament', tournamentId: tournament.id },
        });
      }
      if (due(controls.closesAt)) {
        // An entry that was never paid holds no place and is dropped when entries close (state machine 3).
        for (const entry of db.entries.filter((e) => e.tournamentId === tournament.id && e.status === 'pending_payment' && !e.teamId)) setStatus(ctx, entry, 'withdrawn');
        audit(ctx, 'entries_close', { tournamentId: tournament.id }, SYSTEM);
        updated();
      }
    }
    // Open point 11: the first day turns a tournament with a published schedule live.
    if (tournament.status === 'upcoming' && tournament.schedulePublishedAt !== null && now >= venueInstant(tournament.startsOn, '00:00', tournament.venue.timeZone)) {
      tournament.status = 'live';
      changed = true;
      updated();
    }
  }

  // A partner who has not confirmed within the hold: the entry goes to the waitlist and the place is free.
  for (const entry of db.entries) {
    if (entry.status !== 'pending_partner' || !entry.partnerInvite || entry.partnerInvite.confirmedAt !== null) continue;
    if (now < Date.parse(entry.partnerInvite.holdUntil)) continue;
    // D-18: the player hears it from the status alert; the organiser from "needs you".
    setStatus(ctx, entry, 'waitlist');
    db.runtime.flags[holdEndedFlag(entry.id)] = true;
    emitPlaces(ctx, entry);
    emit(ctx, channels.organiserToday, { type: 'board' });
  }

  for (const tie of db.ties) {
    if (tie.status === 'completed' || !tie.teamAId || !tie.teamBId) continue;
    const window = windowOf(ctx, tie);
    if (due(window.opensAt) && window.state === 'open') {
      alertUsers(ctx, [ownerOf(db, tie.teamAId), ownerOf(db, tie.teamBId)], {
        audience: 'owner',
        tournamentId: tie.tournamentId,
        body: { kind: 'lineup_window', tieId: tie.id, opensAt: window.opensAt, closesAt: window.closesAt },
        link: { type: 'tie', tieId: tie.id },
      });
      for (const teamId of [tie.teamAId, tie.teamBId]) emit(ctx, channels.team(teamId), { type: 'tie', teamId, tieId: tie.id, window });
    }
    if (window.state === 'closed') lockTie(ctx, tie);
  }

  const board = () => emit(ctx, channels.organiserToday, { type: 'board' });
  for (const match of db.matches) {
    if (!notStarted(match)) continue;
    // The board shows a match due to start, and a game or match forfeit as it becomes available (D-22).
    const forfeit = lateArrivalOf(ctx, match);
    if (due(match.scheduledAt) || (forfeit && ((forfeit.gameForfeitAt && due(forfeit.gameForfeitAt)) || due(forfeit.matchForfeitAt)))) board();
  }
  // The seed's scoring devices stand for referees at their courts: they keep sending heartbeats whether the
  // ticker is on or not, so a court reads offline only when a real device took it over and then went quiet.
  for (const seen of db.presence) {
    if (!seen.deviceId.startsWith('device-court-') || now - Date.parse(seen.lastSeenAt) <= 2 * HEARTBEAT_MS) continue;
    seen.lastSeenAt = ctx.at;
    changed = true;
  }
  for (const seen of db.presence) {
    if (!due(Date.parse(seen.lastSeenAt) + 3 * HEARTBEAT_MS + 1)) continue;
    emit(ctx, channels.organiserToday, { type: 'referee', court: seen.court, referee: { state: 'offline', lastSeenAt: seen.lastSeenAt, queuedCount: seen.queuedCount } });
    board();
  }
  for (const [matchId, lock] of Object.entries(db.runtime.scorers)) {
    if (now - Date.parse(lock.at) <= SCORER_LOCK_MS) continue;
    delete db.runtime.scorers[matchId];
    const match = db.matches.find((m) => m.id === matchId);
    if (match) emit(ctx, channels.match(match.id), { type: 'scorer', matchId: match.id, lockedBy: null });
  }

  // The gateway's late answer: the webhook captures a payment that was pending.
  const ready = db.runtime.pendingCaptures.filter((p) => Date.parse(p.at) <= now);
  db.runtime.pendingCaptures = db.runtime.pendingCaptures.filter((p) => Date.parse(p.at) > now);
  for (const pending of ready) {
    const order = db.orders.find((o) => o.id === pending.orderId);
    const entry = db.entries.find((e) => e.id === order?.entryId);
    if (order && entry && order.status === 'created') capture(ctx, entry, pending.method, order);
  }

  db.runtime.sweptAt = ctx.at;
  return changed || ctx.events.length > before;
}
