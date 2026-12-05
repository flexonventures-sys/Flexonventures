/**
 * The referee's scorer (L-12, state machine 6): one device at a time, idempotent events, confirm locks the result.
 * SEC-04: the lock is a server-made token bound to the session that claimed it. Everyone sees only an opaque lock
 * id; the device id is a label for the organiser and never leaves on a channel.
 */
import { type DeviceId, type Match, ScorerLockIdSchema, ScorerTokenSchema, channels } from '../../../contract';
import { describeUndoTo, resultOf } from '../../../lib/scoring';
import { type Ctx, audit, emit, fail, isOnCourt, logOf, matchOf, need, randomHex, requireCourt } from '../ctx';
import { applyScore, completeMatch, courtState, liveLock, scorerState } from '../domain/play';
import { matchView, refereeConnection, scoreOf } from '../views';

import { checkPin } from './auth';
import type { Handlers } from './types';

/** The calling session's secret, as the backend reads it from the session's token. */
const sessionKeyOf = (ctx: Ctx): string => (ctx.session ? ctx.sessionKey : null) ?? fail('unauthenticated', 'Log in first');

/** Gives the scorer of `match` to this device and session; a new device gets a new lock id, which is all the channel says. */
function hold(ctx: Ctx, match: Match, deviceId: DeviceId) {
  const sessionKey = sessionKeyOf(ctx);
  const before = ctx.db.runtime.scorers[match.id];
  const isSame = before !== undefined && before.deviceId === deviceId && before.sessionKey === sessionKey;
  const lock = {
    deviceId,
    at: ctx.at,
    lockId: before?.deviceId === deviceId ? before.lockId : ScorerLockIdSchema.parse(`lock-${randomHex(8)}`),
    token: isSame ? before.token : `scorer-${randomHex(16)}`,
    sessionKey,
  };
  ctx.db.runtime.scorers[match.id] = lock;
  if (liveLock(ctx, match.id) !== before || before?.lockId !== lock.lockId) emit(ctx, channels.match(match.id), { type: 'scorer', matchId: match.id, lockedBy: lock.lockId });
  return lock;
}

/**
 * A write to the scorer of `match`. With a token: it must be the lock's and the caller the session that claimed
 * it; a lock that went quiet is taken up again if nobody claimed it since. Without one: only while nobody holds it.
 */
function requireScorer(ctx: Ctx, match: Match, token: string | undefined): void {
  const lock = ctx.db.runtime.scorers[match.id];
  const locked = () => fail('scorer_locked', 'Another device is scoring this match', undefined, { matchId: match.id });
  if (token === undefined) {
    if (liveLock(ctx, match.id)) locked();
    return;
  }
  if (!lock || lock.token !== token || lock.sessionKey !== sessionKeyOf(ctx)) locked();
  else lock.at = ctx.at;
}

export const scoring: Handlers<'scoring'> = {
  getCourt: (input, ctx) => {
    requireCourt(ctx, input.court);
    const court = need(ctx.db.courts.find((c) => c.number === input.court), `court ${input.court}`);
    const { match, next } = courtState(ctx, court.number);
    // A suspended match is still the court's current match: the scorer shows it, stopped (ORG-075).
    const current = match && isOnCourt(match) ? match : null;
    // A match that is called to the court and not started is what comes next.
    const upcoming = match && !current ? match : next;
    return {
      court: court.number,
      refereeName: court.refereeName,
      current: current ? matchView(ctx, current) : null,
      scorer: current ? scorerState(ctx, current) : null,
      next: upcoming ? matchView(ctx, upcoming) : null,
    };
  },

  claim: (input, ctx) => {
    const match = matchOf(ctx.db, input.matchId);
    requireCourt(ctx, match.court);
    if (!isOnCourt(match)) fail('invalid_state', 'Only a live match can be scored');
    const held = liveLock(ctx, match.id);
    // The same device takes its own lock up again, also after a new PIN login on it (the PIN was proven again).
    if (held && held.deviceId !== input.deviceId) {
      const isOrganiser = ctx.session?.role === 'organiser';
      // A takeover: an organiser may; a referee must enter the court's PIN again, which counts like a login.
      if (!input.force || (!isOrganiser && input.pin === undefined)) fail('scorer_locked', 'Another device is scoring this match', undefined, { matchId: match.id });
      if (!isOrganiser) checkPin(ctx, need(ctx.db.courts.find((c) => c.number === match.court), `court ${match.court}`), input.pin ?? '');
      audit(ctx, 'scorer_takeover', { tournamentId: match.tournamentId, matchId: match.id, before: { device: held.deviceId }, after: { device: input.deviceId } });
    }
    const lock = hold(ctx, match, input.deviceId);
    return { ...scorerState(ctx, match), scorerToken: ScorerTokenSchema.parse(lock.token) };
  },

  release: (input, ctx) => {
    const match = matchOf(ctx.db, input.matchId);
    requireCourt(ctx, match.court);
    const lock = ctx.db.runtime.scorers[match.id];
    if (lock && input.scorerToken !== undefined && lock.token === input.scorerToken && lock.sessionKey === sessionKeyOf(ctx)) {
      delete ctx.db.runtime.scorers[match.id];
      emit(ctx, channels.match(match.id), { type: 'scorer', matchId: match.id, lockedBy: null });
    }
    return scorerState(ctx, match);
  },

  describeUndoTo: (input, ctx) => {
    const match = matchOf(ctx.db, input.matchId);
    requireCourt(ctx, match.court);
    const log = logOf(ctx.db, match.id);
    // D-E26: any event of the log can be the one to undo to.
    const index = log.findIndex((e) => e.clientId === input.from);
    if (index === -1) fail('not_found', 'There is no such event in this match');
    const { rallies, removed, calls, text } = describeUndoTo(log, index, match.rules, { firstServer: match.firstServer });
    return { removedCount: rallies + (removed === null ? 0 : 1), calls, text };
  },

  submit: (input, ctx) => {
    const match = matchOf(ctx.db, input.matchId);
    requireCourt(ctx, match.court);
    if (match.status === 'completed') fail('match_locked', 'The result is confirmed: only an organiser can correct it');
    requireScorer(ctx, match, input.scorerToken);
    applyScore(ctx, match, input.events);
    return scorerState(ctx, match);
  },

  confirm: (input, ctx) => {
    const match = matchOf(ctx.db, input.matchId);
    requireCourt(ctx, match.court);
    if (match.status === 'completed') return matchView(ctx, match);
    if (match.status === 'suspended') fail('invalid_state', 'Play is suspended: the organiser resumes it first', undefined, { reason: 'suspended' });
    if (match.status !== 'live') fail('invalid_state', 'Only a live match can be confirmed');
    const result = resultOf(scoreOf(ctx.db, match)) ?? fail('invalid_state', 'The match is not over yet');
    requireScorer(ctx, match, input.scorerToken);
    completeMatch(ctx, match, result, { action: 'confirm', by: ctx.session?.displayName ?? '' });
    return matchView(ctx, match);
  },

  heartbeat: (input, ctx) => {
    requireCourt(ctx, input.court);
    const { db } = ctx;
    db.presence = [...db.presence.filter((p) => p.court !== input.court), { court: input.court, deviceId: input.deviceId, lastSeenAt: ctx.at, queuedCount: input.queuedCount }];
    // Only the locks this device took in this session are kept alive (SEC-04).
    const sessionKey = sessionKeyOf(ctx);
    for (const lock of Object.values(db.runtime.scorers)) if (lock.deviceId === input.deviceId && lock.sessionKey === sessionKey) lock.at = ctx.at;
    emit(ctx, channels.organiserToday, { type: 'referee', court: input.court, referee: refereeConnection(ctx, input.court) });
    return { done: true };
  },
};
