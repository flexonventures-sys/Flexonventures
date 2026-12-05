/** Matches as everyone reads them, and the organiser's match control (state machine 2). */
import { type Match, channels } from '../../../contract';
import type { MatchEvent } from '../../../contract/rules';
import { replay, resultFromGames, resultOf, stats, walkoverResult } from '../../../lib/scoring';
import { walkoverState } from '../../../lib/window';
import { type Ctx, actorOf, audit, emit, fail, includesText, logOf, matchOf, need, notStarted, page, requireCourt, tournamentOf } from '../ctx';
import { applyScore, completeMatch, correctMatch, emitCourt, moveMatch, previewMove, startMatch } from '../domain/play';
import { venueDate } from '../time';
import { byLiveThenTime, isMatchFollowed, lateArrivalOf, matchView, scoreOf } from '../views';

import type { Handlers } from './types';

/** D-22: what the late-arrival clock of a called match allows now; nothing is imposed by the clock itself. */
function lateArrival(ctx: Ctx, match: Match) {
  if (match.status !== 'called' || !match.calledAt) fail('invalid_state', 'Call the match to its court first: the late-arrival clock runs from the call');
  if (match.sides.some((side) => side.entryId === null)) fail('invalid_state', 'A side of this match is not decided yet');
  return need(lateArrivalOf(ctx, match), 'late-arrival clock');
}

/** Newest first: a finished match by when it finished, any other by when it is due. */
const byNewest = (a: Match, b: Match): number => Date.parse(b.completedAt ?? b.scheduledAt) - Date.parse(a.completedAt ?? a.scheduledAt) || (a.id < b.id ? 1 : -1);

/** Tells the match, its court, the tournament and the board that play stopped or went on (ORG-075). */
function emitSuspension(ctx: Ctx, match: Match): void {
  emit(ctx, channels.match(match.id), { type: 'status', matchId: match.id, status: match.status, at: ctx.at });
  emit(ctx, channels.match(match.id), { type: 'suspension', matchId: match.id, suspension: match.suspension });
  emit(ctx, channels.court(match.court), { type: 'suspension', matchId: match.id, suspension: match.suspension });
  emit(ctx, channels.tournament(match.tournamentId), { type: 'match', tournamentId: match.tournamentId, matchId: match.id, status: match.status, score: scoreOf(ctx.db, match) });
  emitCourt(ctx, match.court);
}
/** A late-arrival forfeit as an event of the match's log, in the organiser's name. */
const forfeitEvent = (ctx: Ctx, match: Match, type: 'game_forfeit' | 'match_forfeit', side: 0 | 1, reason: string, seq: number): MatchEvent => ({
  type,
  side,
  cause: 'late_arrival',
  reason,
  clientId: `organiser:${match.id}:${type}:${seq}`,
  seq,
  at: ctx.at,
});

export const matches: Handlers<'matches'> = {
  list: (input, ctx) => {
    const { db } = ctx;
    const zoneOf = (tournamentId: string) => db.tournaments.find((t) => t.id === tournamentId)?.venue.timeZone ?? db.anchor.timeZone;
    const found = db.matches
      .filter((m) => (input.tournamentId === undefined || m.tournamentId === input.tournamentId) && (input.categoryId === undefined || m.categoryId === input.categoryId))
      // `scheduled` is every match not started yet, called ones too, as before D-22; `called` is only those.
      .filter((m) => (input.status === undefined || (input.status === 'scheduled' ? notStarted(m) : m.status === input.status)) && (input.court === undefined || m.court === input.court) && (input.tieId === undefined || m.tieId === input.tieId))
      .filter((m) => input.playerId === undefined || m.sides.some((s) => s.playerIds.includes(input.playerId as (typeof s.playerIds)[number])))
      .filter((m) => input.day === undefined || venueDate(m.scheduledAt, zoneOf(m.tournamentId)) === input.day)
      .filter((m) => input.isFollowed === undefined || isMatchFollowed(ctx, m) === input.isFollowed)
      .sort(input.sort === 'newest' ? byNewest : byLiveThenTime);
    // The text filter reads names, so it runs on the views.
    const views = (input.query ? found.map((m) => matchView(ctx, m)).filter((v) => includesText(`${v.sideNames.join(' ')} ${v.teams?.map((t) => t.name).join(' ') ?? ''} ${v.id}`, input.query)) : null);
    if (views) return page(views, input);
    const { items, ...rest } = page(found, input);
    return { items: items.map((m) => matchView(ctx, m)), ...rest };
  },

  get: (input, ctx) => matchView(ctx, matchOf(ctx.db, input.matchId)),

  getFeed: (input, ctx) => {
    const match = matchOf(ctx.db, input.matchId);
    const log = logOf(ctx.db, match.id);
    const { states } = replay(log, match.rules, { firstServer: match.firstServer });
    const feed = log.flatMap((event, i) => {
      const state = states[i];
      return state ? [{ event, state }] : [];
    });
    return page(feed.reverse(), input);
  },

  getStats: (input, ctx) => {
    const match = matchOf(ctx.db, input.matchId);
    const log = logOf(ctx.db, match.id);
    const taken = log.filter((e) => e.type === 'timeout');
    const end = match.completedAt ? Date.parse(match.completedAt) : ctx.now;
    return {
      ...stats(log, match.rules, { firstServer: match.firstServer }),
      timeoutsTaken: [taken.filter((e) => e.side === 0).length, taken.filter((e) => e.side === 1).length],
      durationSeconds: match.startedAt ? Math.max(0, Math.round((end - Date.parse(match.startedAt)) / 1000)) : null,
    };
  },

  listCourts: (_input, ctx) => ctx.db.courts.map(({ number, streamUrl }) => ({ number, streamUrl })),

  call: (input, ctx) => {
    const match = matchOf(ctx.db, input.matchId);
    if (match.status === 'called') return matchView(ctx, match);
    if (match.status !== 'scheduled') fail('invalid_state', 'Only a scheduled match can be called');
    Object.assign(match, { status: 'called', calledAt: ctx.at } satisfies Partial<Match>);
    audit(ctx, 'match_call', { tournamentId: match.tournamentId, matchId: match.id, after: { court: match.court } });
    emit(ctx, channels.match(match.id), { type: 'status', matchId: match.id, status: 'called', at: ctx.at });
    emitCourt(ctx, match.court);
    return matchView(ctx, match);
  },

  start: (input, ctx) => {
    const match = matchOf(ctx.db, input.matchId);
    requireCourt(ctx, input.court ?? match.court);
    startMatch(ctx, match, input.firstServer, input.court);
    return matchView(ctx, match);
  },

  move: (input, ctx) => {
    const match = matchOf(ctx.db, input.matchId);
    moveMatch(ctx, match, { scheduledAt: input.scheduledAt, court: input.court }, input.reason);
    return matchView(ctx, match);
  },

  previewMove: (input, ctx) => previewMove(ctx, matchOf(ctx.db, input.matchId), { scheduledAt: input.scheduledAt, court: input.court }),

  awardWalkover: (input, ctx) => {
    const match = matchOf(ctx.db, input.matchId);
    if (match.status === 'completed') fail('match_locked', 'This match is already completed');
    if (match.sides.some((side) => side.entryId === null)) fail('invalid_state', 'A side of this match is not decided yet');
    if (notStarted(match)) {
      // C-27: available 10 minutes after the call (or the scheduled start), and never awarded by the clock.
      const afterMinutes = tournamentOf(ctx.db, match.tournamentId).format.walkoverAfterMinutes;
      const walkover = walkoverState(ctx.at, match.calledAt ?? match.scheduledAt, { afterMinutes });
      if (!walkover.eligible) fail('invalid_state', 'A walkover is not available yet', undefined, { eligibleAt: walkover.eligibleAt });
    }
    completeMatch(ctx, match, walkoverResult(input.winner, match.rules), { action: 'walkover', by: ctx.session?.displayName ?? '', reason: input.reason });
    return matchView(ctx, match);
  },

  awardGameForfeit: (input, ctx) => {
    const match = matchOf(ctx.db, input.matchId);
    const forfeit = lateArrival(ctx, match);
    if (match.rules.bestOf === 1) fail('invalid_state', 'In a one-game match a late side forfeits the match');
    if (forfeit.available === 'none') fail('invalid_state', 'A game forfeit is not available yet', undefined, { availableAt: forfeit.gameForfeitAt ?? forfeit.matchForfeitAt });
    // 18.F.1: the match goes on with game 1 to the side that was there; scoring continues from game 2.
    startMatch(ctx, match, input.side === 0 ? 1 : 0);
    applyScore(ctx, match, [forfeitEvent(ctx, match, 'game_forfeit', input.side, input.reason, 0)]);
    return matchView(ctx, match);
  },

  awardMatchForfeit: (input, ctx) => {
    const { db } = ctx;
    const match = matchOf(db, input.matchId);
    const forfeit = lateArrival(ctx, match);
    if (forfeit.available !== 'match_forfeit') fail('invalid_state', 'A match forfeit is not available yet', undefined, { availableAt: forfeit.matchForfeitAt });
    // 18.F.2: every game to the side that was there, as the engine writes it; no play, so no rating moves.
    const log = [forfeitEvent(ctx, match, 'match_forfeit', input.side, input.reason, 0)];
    const result = need(resultOf(replay(log, match.rules, { firstServer: match.firstServer }).final), 'forfeit result');
    db.logs[match.id] = log;
    completeMatch(ctx, match, result, { action: 'forfeit', by: actorOf(ctx).name, reason: input.reason });
    return matchView(ctx, match);
  },

  correctResult: (input, ctx) => {
    const match = matchOf(ctx.db, input.matchId);
    if (match.status !== 'completed') fail('invalid_state', 'Only a completed match can be corrected');
    // D-E12: only scores a game can end on under the category's rules, ending exactly when the match is won.
    const check = resultFromGames(input.games, match.rules);
    if (!check.ok) fail('validation', 'These game scores are not a result the rules allow', 'games', { reason: check.code, ...(check.game === null ? {} : { game: check.game }) });
    correctMatch(ctx, match, check.result, input.reason);
    emit(ctx, channels.organiserToday, { type: 'board' });
    return matchView(ctx, match);
  },

  suspend: (input, ctx) => {
    const match = matchOf(ctx.db, input.matchId);
    if (match.status === 'suspended') return matchView(ctx, match);
    if (match.status !== 'live') fail('invalid_state', 'Only a live match can be suspended');
    // 21.H: play stops where it is; the log, and with it the score, server and time-outs, is kept as it is.
    Object.assign(match, { status: 'suspended', suspension: { at: ctx.at, reason: input.reason } } satisfies Partial<Match>);
    audit(ctx, 'match_suspend', { tournamentId: match.tournamentId, matchId: match.id, tieId: match.tieId, reason: input.reason });
    emitSuspension(ctx, match);
    return matchView(ctx, match);
  },

  resume: (input, ctx) => {
    const match = matchOf(ctx.db, input.matchId);
    if (match.status === 'live') return matchView(ctx, match);
    if (match.status !== 'suspended') fail('invalid_state', 'Only a suspended match can be resumed');
    const reason = match.suspension?.reason ?? null;
    Object.assign(match, { status: 'live', suspension: null } satisfies Partial<Match>);
    audit(ctx, 'match_resume', { tournamentId: match.tournamentId, matchId: match.id, tieId: match.tieId, reason });
    emitSuspension(ctx, match);
    return matchView(ctx, match);
  },

  extendCall: (input, ctx) => {
    const match = matchOf(ctx.db, input.matchId);
    if (match.status !== 'called' || !match.calledAt) fail('invalid_state', 'Only a called match has a late-arrival clock to extend');
    if (match.callExtendedMinutes === input.extendedMinutes) return matchView(ctx, match);
    const before = { extendedMinutes: match.callExtendedMinutes };
    match.callExtendedMinutes = input.extendedMinutes;
    const forfeit = lateArrivalOf(ctx, match);
    audit(ctx, 'call_extend', { tournamentId: match.tournamentId, matchId: match.id, reason: input.reason ?? null, before, after: { extendedMinutes: input.extendedMinutes, gameForfeitAt: forfeit?.gameForfeitAt ?? null, matchForfeitAt: forfeit?.matchForfeitAt ?? null } });
    emit(ctx, channels.organiserToday, { type: 'board' });
    emit(ctx, channels.match(match.id), { type: 'status', matchId: match.id, status: match.status, at: ctx.at });
    return matchView(ctx, match);
  },
};
