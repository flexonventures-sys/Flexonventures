/**
 * A match from start to result (state machine 2): the start, the one scoring path every rally takes (a
 * referee's tap, an offline queue, the ticker), the result with everything that follows from it, and moves.
 */
import type { z } from 'zod';

import {
  type AuditEntry,
  type CourtStateSchema,
  type Match,
  type MatchState,
  type MovePreviewSchema,
  type ScoreEvent,
  type ScorerStateSchema,
  type Side,
  type Tie,
  channels,
  tieMatchesOf,
} from '../../../contract';
import type { MatchEvent, MatchResult, ScheduleSlot } from '../../../contract/rules';
import { rateMatch } from '../../../lib/rating';
import { moveSlot } from '../../../lib/schedule';
import { describeUndo, mergeQueue, replay, undo, undoTo, withdrawalResult } from '../../../lib/scoring';
import { lineupStatus } from '../../../lib/window';

import { type Ctx, actorOf, alertMatch, alertUsers, audit, emit, fail, followersOf, isOnCourt, logOf, notStarted, ownerOf, tournamentOf, usersOfPlayers } from '../ctx';
import type { Db } from '../db';
import { MINUTE, iso } from '../time';
import { scoreOf, windowOf } from '../views';

import { syncBracket, syncPlayoffs } from './tables';

type In<S extends z.ZodType> = z.input<S>;

/** A scorer that has not been heard from for this long has let go of its match (open point 8). */
export const SCORER_LOCK_MS = 60_000;

// ---------- courts ----------

export function courtState(ctx: Ctx, court: number): { state: In<typeof CourtStateSchema>; match: Match | null; next: Match | null } {
  const { db } = ctx;
  const waiting = db.matches.filter((m) => m.court === court && notStarted(m)).sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
  // A suspended match keeps its court (ORG-075): the board shows it where it stopped.
  const live = db.matches.find((m) => m.court === court && isOnCourt(m));
  if (live) return { state: scoreOf(db, live).matchOver ? 'awaiting_confirm' : 'live', match: live, next: waiting[0] ?? null };
  const called = waiting.find((m) => m.calledAt !== null);
  if (called) return { state: 'called', match: called, next: waiting.find((m) => m !== called) ?? null };
  return { state: 'free', match: null, next: waiting[0] ?? null };
}

/** Tells the court's channel and the organiser's board what is on a court now. */
export function emitCourt(ctx: Ctx, court: number): void {
  const { state, match, next } = courtState(ctx, court);
  emit(ctx, channels.court(court), { type: 'assignment', court, state, matchId: match?.id ?? null, nextMatchId: next?.id ?? null });
  emit(ctx, channels.organiserToday, { type: 'board' });
}

// ---------- league ties ----------

/**
 * The start of a tie (state machine 4): the last submitted lineup of each team stands, its players go onto
 * the tie's matches, and a team with no lineup is flagged as missing. Done once for each start time.
 */
export function lockTie(ctx: Ctx, tie: Tie): void {
  const { db } = ctx;
  const key = `tie-start:${tie.id}:${tie.startsAt}`;
  if (db.runtime.flags[key]) return;
  db.runtime.flags[key] = true;
  ([tie.teamAId, tie.teamBId] as const).forEach((teamId, side) => {
    if (!teamId) return;
    const lineup = db.lineups.find((l) => l.tieId === tie.id && l.teamId === teamId);
    for (const match of db.matches.filter((m) => m.tieId === tie.id && notStarted(m))) {
      const picked = lineup?.picks[match.tieMatchId ?? ''] ?? [];
      const target = match.sides[side as Side];
      target.playerIds = picked.flatMap((id) => db.players.find((p) => p.id === id)?.id ?? []);
    }
    if (!lineup) {
      alertUsers(ctx, [ownerOf(db, teamId)], {
        audience: 'owner',
        tournamentId: tie.tournamentId,
        body: { kind: 'lineup_incomplete', tieId: tie.id, reason: 'missing' },
        link: { type: 'tie', tieId: tie.id },
      });
    }
    emit(ctx, channels.team(teamId), { type: 'lineup', teamId, tieId: tie.id, standing: lineupStatus('closed', lineup !== undefined) });
  });
  applyMixedAdvantage(db, tie);
  emit(ctx, channels.organiserToday, { type: 'board' });
}

/**
 * Production (league handicap): in a doubles match of a mixed pair (a man and a woman) against a men's pair,
 * the men's pair starts `mixedAdvantage` points behind. Played as the mixed pair starting that many points up
 * in a game to `target + advantage` (a golden point moves with it), so the men's pair still needs the full
 * target plus the gap.
 */
function applyMixedAdvantage(db: Db, tie: Tie): void {
  const league = db.tournaments.find((t) => t.id === tie.tournamentId)?.league;
  const advantage = league?.mixedAdvantage ?? 0;
  if (advantage <= 0 || !tie.teamAId || !tie.teamBId) return;
  const genderOf = (teamId: string, playerId: string) => db.teams.find((t) => t.id === teamId)?.squad.find((m) => m.playerId === playerId)?.playsIn;
  for (const match of db.matches.filter((m) => m.tieId === tie.id && notStarted(m) && m.rules.format === 'doubles' && !m.rules.startPoints)) {
    const kinds = ([0, 1] as const).map((side) => {
      const teamId = side === 0 ? tie.teamAId : tie.teamBId;
      const genders = match.sides[side].playerIds.map((id) => genderOf(teamId ?? '', id));
      return genders.length === 2 && genders.includes('mens') && genders.includes('womens') ? 'mixed' : genders.length === 2 && genders.every((g) => g === 'mens') ? 'men' : 'other';
    });
    const mixedSide = kinds[0] === 'mixed' && kinds[1] === 'men' ? 0 : kinds[1] === 'mixed' && kinds[0] === 'men' ? 1 : null;
    if (mixedSide === null) continue;
    const { goldenPointAt, ...rules } = match.rules;
    match.rules = {
      ...rules,
      target: rules.target + advantage,
      startPoints: mixedSide === 0 ? [advantage, 0] : [0, advantage],
      ...(goldenPointAt !== undefined ? { goldenPointAt: goldenPointAt + advantage } : {}),
    };
  }
}

/**
 * Production: a playoff tie of a league that stops at a majority ends once a team has won more than half of
 * its matches; the matches not started yet are taken off the tie (they are not played).
 */
function stopAtMajority(db: Db, tie: Tie): void {
  const league = db.tournaments.find((t) => t.id === tie.tournamentId)?.league;
  if (!league?.stopAtMajority || tie.stage === 'round_robin' || tie.stage === 'second_group') return;
  const matches = tie.matchIds.flatMap((id) => db.matches.find((m) => m.id === id) ?? []);
  const won: [number, number] = [0, 0];
  for (const m of matches) if (m.status === 'completed' && m.result) won[m.result.winner] += 1;
  if (Math.max(...won) * 2 <= tieMatchesOf(league, tie.stage).length) return;
  const unplayed = matches.filter((m) => m.status === 'scheduled' || m.status === 'called');
  if (unplayed.length === 0) return;
  const gone = new Set(unplayed.map((m) => m.id as string));
  tie.matchIds = tie.matchIds.filter((id) => !gone.has(id));
  db.matches = db.matches.filter((m) => !gone.has(m.id));
}

// ---------- start ----------

export function startMatch(ctx: Ctx, match: Match, firstServer: Side, court: number = match.court): void {
  const { db } = ctx;
  if (isOnCourt(match)) return;
  if (match.status === 'completed') fail('invalid_state', 'This match is already completed');
  if (!db.courts.some((c) => c.number === court)) fail('not_found', `There is no court ${court}`);
  const busy = db.matches.find((m) => isOnCourt(m) && m.court === court);
  if (busy) fail('conflict', `Court ${court} has a live match`, 'court', { matchId: busy.id });
  const tournament = tournamentOf(db, match.tournamentId);
  const tie = db.ties.find((t) => t.id === match.tieId);
  if (tie) {
    if (ctx.now < Date.parse(tie.startsAt)) fail('invalid_state', 'The tie has not started: its lineups are still open');
    lockTie(ctx, tie);
  }
  const needed = tie ? (tournament.league?.tieMatches.find((m) => m.id === match.tieMatchId)?.players ?? 2) : match.rules.format === 'singles' ? 1 : 2;
  if (match.sides.some((side) => side.entryId === null || side.playerIds.length !== needed)) {
    fail('invalid_state', tie ? 'A lineup is missing for this match' : 'A side of this match is not decided yet');
  }
  if (court !== match.court) {
    const from = match.court;
    match.movedFrom = { scheduledAt: match.scheduledAt, court: from, movedAt: ctx.at };
    match.court = court;
    emitCourt(ctx, from);
  }
  Object.assign(match, { status: 'live', startedAt: ctx.at, calledAt: match.calledAt ?? ctx.at, firstServer } satisfies Partial<Match>);
  db.logs[match.id] = [];
  delete db.runtime.scoring[match.id];
  if (tournament.status === 'upcoming') {
    tournament.status = 'live';
    emit(ctx, channels.tournament(tournament.id), { type: 'updated', tournamentId: tournament.id });
  }
  if (tie && tie.status === 'scheduled') tie.status = 'live';
  audit(ctx, 'match_start', { tournamentId: match.tournamentId, matchId: match.id, tieId: match.tieId, after: { court, firstServer } });
  emit(ctx, channels.match(match.id), { type: 'status', matchId: match.id, status: 'live', at: ctx.at });
  emit(ctx, channels.tournament(match.tournamentId), { type: 'match', tournamentId: match.tournamentId, matchId: match.id, status: 'live', score: scoreOf(db, match) });
  emitCourt(ctx, court);
  alertMatch(ctx, match, { kind: 'match_starting', matchId: match.id, round: match.round, at: { startsAt: match.scheduledAt, court } });
}

// ---------- scoring ----------

/** The lock on the scorer of a match while it is alive (heard from within a minute), or null (REF-012). */
export function liveLock(ctx: Ctx, matchId: string) {
  const lock = ctx.db.runtime.scorers[matchId];
  return lock && ctx.now - Date.parse(lock.at) <= SCORER_LOCK_MS ? lock : null;
}
/** Whether a device holds the scorer of a match now. */
export const isHeld = (ctx: Ctx, matchId: string): boolean => liveLock(ctx, matchId) !== null;

const lastSeqOf = (log: readonly MatchEvent[]): number | null => (log.length === 0 ? null : Math.max(...log.map((e) => e.seq)));
function trackOf(db: Db, matchId: string) {
  const log = logOf(db, matchId);
  return (db.runtime.scoring[matchId] ??= { lastSeq: lastSeqOf(log), seen: Object.fromEntries(log.map((e) => [e.clientId, JSON.stringify(e)])) });
}

export function scorerState(ctx: Ctx, match: Match): In<typeof ScorerStateSchema> {
  const log = logOf(ctx.db, match.id);
  return {
    matchId: match.id,
    court: match.court,
    status: match.status,
    lockedBy: liveLock(ctx, match.id)?.lockId ?? null,
    score: scoreOf(ctx.db, match),
    eventCount: log.length,
    lastSeq: ctx.db.runtime.scoring[match.id]?.lastSeq ?? lastSeqOf(log),
  };
}

function emitScore(ctx: Ctx, match: Match, score: MatchState, eventCount: number, last: MatchEvent | null): void {
  const event = { type: 'score' as const, matchId: match.id, score, eventCount, last };
  emit(ctx, channels.match(match.id), event);
  emit(ctx, channels.court(match.court), event);
}

/**
 * The one scoring path (L-12, state machine 6). Each event is stored once per `clientId`, in `seq` order,
 * through the engine's `mergeQueue`; an event seen before is skipped; a batch that skips a number is refused.
 * A failure here undoes the whole batch, because the adapter's edge puts the store back.
 */
export function applyScore(ctx: Ctx, match: Match, events: readonly ScoreEvent[], actor: AuditEntry['actor'] = actorOf(ctx)): void {
  const { db } = ctx;
  if (match.status === 'completed') fail('match_locked', 'The result is confirmed: only an organiser can correct it');
  if (match.status === 'suspended') fail('invalid_state', 'Play is suspended: the organiser resumes it', undefined, { reason: 'suspended' });
  if (match.status !== 'live') fail('invalid_state', 'Only a live match can be scored');
  const track = trackOf(db, match.id);
  const options = { firstServer: match.firstServer };
  const refs = { tournamentId: match.tournamentId, matchId: match.id };
  let log = logOf(db, match.id);
  let state = scoreOf(db, match);
  const wasOver = state.matchOver;
  let applied = 0;
  // What the store holds if this batch fails: a refused batch keeps none of its events.
  const storedSeq = track.lastSeq ?? -1;
  for (const event of [...events].sort((a, b) => a.seq - b.seq)) {
    const body = JSON.stringify(event);
    const seen = track.seen[event.clientId];
    if (seen !== undefined) {
      if (seen !== body) fail('idempotency_mismatch', `Event ${event.clientId} was already stored with another body`, 'events');
      continue;
    }
    if (event.seq !== (track.lastSeq === null ? 0 : track.lastSeq + 1)) {
      fail('sequence_gap', `Send the events again from number ${storedSeq + 1}`, 'events', { lastSeq: storedSeq });
    }
    if (event.type === 'undo') {
      // D-E26: Undo takes back the last event of any kind; the device names the one it means.
      const last = describeUndo(log, match.rules, SIDE_LETTERS, options).event;
      if (last?.clientId !== event.undoes) fail('invalid_state', 'Only the last event can be undone', 'events');
      log = undo(log);
      state = replay(log, match.rules, options).final;
      audit(ctx, 'undo', { ...refs, after: { undoes: event.undoes } }, actor);
      emitScore(ctx, match, state, log.length, null);
    } else if (event.type === 'undo_to') {
      // Case 3-26, D-E26: the chosen event and every rally after it go; time-outs and penalties taken meanwhile stay.
      const index = log.findIndex((e) => e.clientId === event.from);
      if (index === -1) fail('invalid_state', 'There is no such event to undo to', 'events');
      log = undoTo(log, index);
      state = replay(log, match.rules, options).final;
      audit(ctx, 'undo', { ...refs, after: { undoesFrom: event.from } }, actor);
      emitScore(ctx, match, state, log.length, null);
    } else {
      if (state.matchOver) fail('invalid_state', 'The match is over: confirm the result, or undo the last rally', 'events');
      // Only standard time-outs count against the allowance of a game (21.A); the other kinds do not.
      if (event.type === 'timeout' && (event.kind ?? 'standard') === 'standard' && state.timeoutsLeft[event.side] === 0) fail('invalid_state', 'That side has no timeout left in this game', 'events');
      log = mergeQueue(log, [event]);
      state = replay(log, match.rules, options).final;
      // The engine refuses what the rules do not allow now (a setup after the first rally, an end change not due): nothing is kept.
      if (state.note === 'refused' || state.note === 'timeout_refused') fail('invalid_state', `The rules do not allow this ${event.type.replace('_', ' ')} now`, 'events');
      if (event.type === 'timeout') audit(ctx, 'timeout', { ...refs, after: { side: event.side, kind: event.kind ?? 'standard' } }, actor);
      if (event.type === 'penalty') audit(ctx, 'penalty', { ...refs, reason: event.reason, after: { side: event.side, level: event.level } }, actor);
      if (event.type === 'retirement') audit(ctx, 'retirement', { ...refs, reason: event.reason, after: { side: event.side } }, actor);
      if (event.type === 'game_forfeit' || event.type === 'match_forfeit') audit(ctx, 'forfeit', { ...refs, reason: event.reason, after: { side: event.side, kind: event.type, cause: event.cause } }, actor);
      emitScore(ctx, match, state, log.length, event);
      if (state.gameEnded && !state.matchOver) alertMatch(ctx, match, { kind: 'game_won', matchId: match.id, winner: state.gameEnded.winner, games: state.games });
    }
    track.seen[event.clientId] = body;
    track.lastSeq = event.seq;
    applied += 1;
  }
  if (applied === 0) return;
  db.logs[match.id] = log;
  emit(ctx, channels.tournament(match.tournamentId), { type: 'match', tournamentId: match.tournamentId, matchId: match.id, status: 'live', score: state });
  if (state.matchOver !== wasOver) emitCourt(ctx, match.court);
}

/** Names are not needed to know which event Undo takes; the engine wants them for its sentence. */
const SIDE_LETTERS = ['A', 'B'] as const;

// ---------- result ----------

const round2 = (value: number) => Math.round(value * 100) / 100;

/** Takes back what this match did to ratings and career totals, then applies its result as it stands now (SYS-029). */
function applyRatings(ctx: Ctx, match: Match, before: MatchResult | null): void {
  const { db } = ctx;
  const playersOf = (side: Side) => match.sides[side].playerIds.flatMap((id) => db.players.find((p) => p.id === id) ?? []);
  const sides = [playersOf(0), playersOf(1)] as const;
  for (const [playerId, change] of Object.entries(db.runtime.ratingMoves[match.id] ?? {})) {
    const player = db.players.find((p) => p.id === playerId);
    if (player) player.rating = Math.min(6, Math.max(2, round2(player.rating - change)));
  }
  delete db.runtime.ratingMoves[match.id];
  const count = (result: MatchResult | null, by: 1 | -1) => {
    if (!result || result.walkover || result.outcome === 'match_forfeit') return;
    ([0, 1] as const).forEach((side) =>
      sides[side].forEach((player) => {
        player.stats.played += by;
        if (result.winner === side) player.stats.won += by;
      }),
    );
  };
  count(before, -1);
  const result = match.result;
  count(result, 1);
  if (!result || result.walkover || result.outcome === 'match_forfeit' || sides[0].length === 0 || sides[1].length === 0) return;
  const next = rateMatch([sides[0].map((p) => p.rating), sides[1].map((p) => p.rating)], result);
  const moves: Record<string, number> = {};
  ([0, 1] as const).forEach((side) =>
    sides[side].forEach((player, i) => {
      const rating = next[side][i] ?? player.rating;
      moves[player.id] = round2(rating - player.rating);
      player.rating = rating;
    }),
  );
  db.runtime.ratingMoves[match.id] = moves;
}

/** Everything that follows from a result, a walkover or a correction: ratings, bracket, tie, table, alerts. */
function afterResult(ctx: Ctx, match: Match, before: MatchResult | null, isCorrection: boolean): void {
  const { db } = ctx;
  const result = match.result;
  if (!result) return;
  applyRatings(ctx, match, before);
  syncBracket(ctx, match.categoryId);
  const tie = db.ties.find((t) => t.id === match.tieId);
  if (tie) stopAtMajority(db, tie);
  if (tie && tie.matchIds.every((id) => db.matches.find((m) => m.id === id)?.status === 'completed')) {
    tie.status = 'completed';
    syncPlayoffs(ctx, tournamentOf(db, tie.tournamentId));
    for (const teamId of [tie.teamAId, tie.teamBId]) if (teamId) emit(ctx, channels.team(teamId), { type: 'tie', teamId, tieId: tie.id, window: windowOf(ctx, tie) });
  }
  emit(ctx, channels.match(match.id), { type: 'result', matchId: match.id, result, isCorrection });
  emit(ctx, channels.court(match.court), { type: 'result', matchId: match.id, result, isCorrection });
  emit(ctx, channels.tournament(match.tournamentId), { type: 'standings', tournamentId: match.tournamentId, categoryId: match.categoryId });
  emit(ctx, channels.tournament(match.tournamentId), { type: 'match', tournamentId: match.tournamentId, matchId: match.id, status: 'completed', score: scoreOf(db, match) });
  alertMatch(ctx, match, { kind: 'result', matchId: match.id, winner: result.winner, games: result.games, isWalkover: result.walkover, ...(isCorrection ? { isCorrection } : {}) });
}

/**
 * Puts a match back to "scheduled" for a hand edit of the bracket: its result no longer stands, so its log
 * and times go and what it did to ratings and career totals is taken back.
 */
export function voidMatch(ctx: Ctx, match: Match): void {
  const before = match.result;
  Object.assign(match, { status: 'scheduled', startedAt: null, completedAt: null, calledAt: null, result: null } satisfies Partial<Match>);
  applyRatings(ctx, match, before);
  delete ctx.db.logs[match.id];
  delete ctx.db.runtime.scoring[match.id];
  delete ctx.db.runtime.scorers[match.id];
  emit(ctx, channels.match(match.id), { type: 'status', matchId: match.id, status: 'scheduled', at: ctx.at });
}

/** Locks a result (L-12): a referee's confirm or an organiser's walkover. */
export function completeMatch(ctx: Ctx, match: Match, result: MatchResult, how: { action: 'confirm' | 'walkover' | 'forfeit' | 'entry_withdraw'; by: string; reason?: string; actor?: AuditEntry['actor'] }): void {
  match.status = 'completed';
  match.completedAt = ctx.at;
  match.result = { ...result, walkoverReason: how.reason ?? null, confirmedAt: ctx.at, confirmedBy: how.by };
  delete ctx.db.runtime.scorers[match.id];
  audit(ctx, how.action, { tournamentId: match.tournamentId, matchId: match.id, tieId: match.tieId, reason: how.reason ?? null, after: { winner: result.winner, games: result.games } }, how.actor);
  emit(ctx, channels.match(match.id), { type: 'status', matchId: match.id, status: 'completed', at: ctx.at });
  afterResult(ctx, match, null, false);
  emitCourt(ctx, match.court);
}

/**
 * ORG-067, 23.B.4: an entry withdrawn from a category in play gives up its matches that have not started: each is
 * completed as a withdrawal (0–0 games, the other side through, no rating moves), so it leaves the court board and
 * Up next and cannot be started. A match on court is left to the referee (retirement). Its table rows go (D-21).
 */
export function withdrawFromMatches(ctx: Ctx, entryId: string, reason: string): number {
  // shortcut: a knockout match whose other side is not decided yet keeps the withdrawn entry until it is; set the side by hand.
  const remaining = ctx.db.matches.filter((m) => notStarted(m) && m.sides.some((s) => s.entryId === entryId) && m.sides.every((s) => s.entryId !== null));
  for (const match of remaining) {
    const side = match.sides[0].entryId === entryId ? 0 : 1;
    completeMatch(ctx, match, withdrawalResult(side === 0 ? 1 : 0, match.rules, reason), { action: 'entry_withdraw', by: actorOf(ctx).name, reason });
  }
  return remaining.length;
}

/** An organiser's correction: the match stays completed, the old and new scores are kept, everything recomputes. */
export function correctMatch(ctx: Ctx, match: Match, result: MatchResult, reason: string): void {
  const before = match.result;
  if (!before || !ctx.session?.userId) return;
  match.corrections.push({ at: ctx.at, by: ctx.session.userId, byName: ctx.session.displayName, reason, before, after: result });
  match.result = { ...before, ...result, walkoverReason: null };
  audit(ctx, 'correct', { tournamentId: match.tournamentId, matchId: match.id, reason, before: { winner: before.winner, games: before.games }, after: { winner: result.winner, games: result.games } });
  afterResult(ctx, match, before, true);
}

// ---------- moves ----------

const slotOf = (db: Db, match: Match, startsAt = match.scheduledAt, court = match.court): ScheduleSlot => ({
  fixtureId: match.id,
  court,
  startsAt,
  endsAt: iso(Date.parse(startsAt) + tournamentOf(db, match.tournamentId).format.matchMinutes * MINUTE),
  participants: match.sides.flatMap((side) => [...(side.entryId ? [side.entryId] : []), ...side.playerIds]),
});

/** The match that makes a slot impossible: its court is taken then, or one of its players is on another court (D-C10). */
export function slotClash(db: Db, match: Match, to: { scheduledAt: string; court: number }, ignore: readonly string[] = []): { matchId: string; reason: 'court' | 'player' } | null {
  const others = db.matches.filter((m) => m.id !== match.id && m.status !== 'completed' && !ignore.includes(m.id));
  if (isOnCourt(match)) {
    const live = others.find((m) => isOnCourt(m) && m.court === to.court);
    return live ? { matchId: live.id, reason: 'court' } : null;
  }
  const { clashes } = moveSlot([slotOf(db, match), ...others.map((m) => slotOf(db, m))], match.id, { startsAt: to.scheduledAt, court: to.court });
  const clash = clashes.find((c) => c.type === 'court') ?? clashes.find((c) => c.type === 'participant');
  const other = clash?.fixtureIds.find((id) => id !== match.id);
  return clash && other ? { matchId: other, reason: clash.type === 'court' ? 'court' : 'player' } : null;
}

/** A tie as the slots its matches would take at a new start, and the first clash among them. */
function tieClash(db: Db, tie: Tie, to: { startsAt: string; court: number }) {
  const shift = Date.parse(to.startsAt) - Date.parse(tie.startsAt);
  for (const match of db.matches.filter((m) => m.tieId === tie.id && m.status !== 'completed')) {
    const clash = slotClash(db, match, { scheduledAt: iso(Date.parse(match.scheduledAt) + shift), court: to.court }, tie.matchIds);
    if (clash) return clash;
  }
  return null;
}

const tieOwners = (db: Db, tie: Tie): string[] => [ownerOf(db, tie.teamAId), ownerOf(db, tie.teamBId)].flatMap((id) => id ?? []);
/**
 * Who else hears of a tie move (state machine 2, Move): the players in it (picked for its matches, or confirmed in
 * either squad) and the followers of its matches, their categories or the league, in the Play view. An owner who
 * is also one of them hears it once in each view, so each view's alert list is complete.
 */
function tiePeople(db: Db, tie: Tie): string[] {
  const matches = db.matches.filter((m) => m.tieId === tie.id);
  const squads = db.teams.filter((t) => t.id === tie.teamAId || t.id === tie.teamBId).flatMap((t) => t.squad.filter((m) => m.inviteStatus === 'confirmed').map((m) => m.playerId));
  const people = [...usersOfPlayers(db, [...squads, ...matches.flatMap((m) => m.sides.flatMap((s) => s.playerIds))]), ...matches.flatMap((m) => followersOf(db, m))];
  return [...new Set(people)];
}

/** Moves a tie: its matches and its lineup window move with it; both owners, its players and its followers are alerted (L-10, C-26). */
export function moveTie(ctx: Ctx, tie: Tie, to: { startsAt: string; court: number }, reason?: string): void {
  const { db } = ctx;
  if (tie.status === 'completed') fail('invalid_state', 'This tie is already completed');
  if (tie.startsAt === to.startsAt && tie.court === to.court) return;
  if (!db.courts.some((c) => c.number === to.court)) fail('not_found', `There is no court ${to.court}`);
  const clash = tieClash(db, tie, to);
  if (clash) fail('schedule_clash', 'That slot is taken', clash.reason === 'court' ? 'court' : 'startsAt', clash);
  const from = { startsAt: tie.startsAt, court: tie.court };
  const shift = Date.parse(to.startsAt) - Date.parse(tie.startsAt);
  for (const match of db.matches.filter((m) => m.tieId === tie.id && m.status !== 'completed')) {
    const slot = { scheduledAt: match.scheduledAt, court: match.court };
    match.movedFrom = { ...slot, movedAt: ctx.at };
    match.scheduledAt = iso(Date.parse(match.scheduledAt) + shift);
    match.court = to.court;
    if (notStarted(match)) Object.assign(match, { status: 'scheduled', calledAt: null } satisfies Partial<Match>);
    emit(ctx, channels.match(match.id), { type: 'moved', matchId: match.id, from: slot, to: { scheduledAt: match.scheduledAt, court: match.court } });
  }
  tie.movedFrom = { ...from, movedAt: ctx.at };
  tie.startsAt = to.startsAt;
  tie.court = to.court;
  audit(ctx, 'tie_move', { tournamentId: tie.tournamentId, tieId: tie.id, reason: reason ?? null, before: from, after: to });
  alertUsers(ctx, tieOwners(db, tie), {
    audience: 'owner',
    tournamentId: tie.tournamentId,
    body: { kind: 'tie_moved', tieId: tie.id, from, to },
    link: { type: 'tie', tieId: tie.id },
  });
  alertUsers(ctx, tiePeople(db, tie), {
    audience: 'player',
    tournamentId: tie.tournamentId,
    body: { kind: 'tie_moved', tieId: tie.id, from, to },
    link: { type: 'tie', tieId: tie.id },
  });
  for (const teamId of [tie.teamAId, tie.teamBId]) if (teamId) emit(ctx, channels.team(teamId), { type: 'tie', teamId, tieId: tie.id, window: windowOf(ctx, tie) });
  emit(ctx, channels.tournament(tie.tournamentId), { type: 'schedule', tournamentId: tie.tournamentId });
  emitCourt(ctx, from.court);
  if (to.court !== from.court) emitCourt(ctx, to.court);
}

/** Where a move of this match would take its tie: the tie keeps the gaps between its matches. */
const tieTarget = (tie: Tie, match: Match, to: { scheduledAt: string; court: number }) => ({
  startsAt: iso(Date.parse(to.scheduledAt) - (Date.parse(match.scheduledAt) - Date.parse(tie.startsAt))),
  court: to.court,
});

/** Moves a match to a new time or court (state machine 2). The slot it already has changes nothing. */
export function moveMatch(ctx: Ctx, match: Match, to: { scheduledAt: string; court: number }, reason?: string): void {
  const { db } = ctx;
  if (match.status === 'completed') fail('match_locked', 'A completed match cannot be moved');
  const tie = db.ties.find((t) => t.id === match.tieId);
  if (tie) return moveTie(ctx, tie, tieTarget(tie, match, to), reason);
  if (match.scheduledAt === to.scheduledAt && match.court === to.court) return;
  if (!db.courts.some((c) => c.number === to.court)) fail('not_found', `There is no court ${to.court}`);
  if (isOnCourt(match) && match.scheduledAt !== to.scheduledAt) fail('invalid_state', 'A live match can only change court');
  const clash = slotClash(db, match, to);
  if (clash) fail('schedule_clash', 'That slot is taken', clash.reason === 'court' ? 'court' : 'scheduledAt', clash);
  const from = { scheduledAt: match.scheduledAt, court: match.court };
  match.movedFrom = { ...from, movedAt: ctx.at };
  match.scheduledAt = to.scheduledAt;
  match.court = to.court;
  if (notStarted(match)) Object.assign(match, { status: 'scheduled', calledAt: null } satisfies Partial<Match>);
  else if (db.runtime.scorers[match.id]) {
    // Scoring passes to the new court's referee.
    delete db.runtime.scorers[match.id];
    emit(ctx, channels.match(match.id), { type: 'scorer', matchId: match.id, lockedBy: null });
  }
  audit(ctx, 'move', { tournamentId: match.tournamentId, matchId: match.id, reason: reason ?? null, before: from, after: to });
  const moved = { type: 'moved' as const, matchId: match.id, from, to };
  emit(ctx, channels.match(match.id), moved);
  emit(ctx, channels.court(from.court), moved);
  emit(ctx, channels.tournament(match.tournamentId), { type: 'schedule', tournamentId: match.tournamentId });
  emitCourt(ctx, from.court);
  if (to.court !== from.court) emitCourt(ctx, to.court);
  const slots = { from: { startsAt: from.scheduledAt, court: from.court }, to: { startsAt: to.scheduledAt, court: to.court } };
  alertMatch(ctx, match, { kind: from.scheduledAt === to.scheduledAt ? 'court_change' : 'schedule_change', matchId: match.id, round: match.round, ...slots });
}

/** What `moveMatch` would do, without doing it. */
export function previewMove(ctx: Ctx, match: Match, to: { scheduledAt: string; court: number }): In<typeof MovePreviewSchema> {
  const { db } = ctx;
  if (match.status === 'completed') fail('match_locked', 'A completed match cannot be moved');
  const tie = db.ties.find((t) => t.id === match.tieId);
  if (tie) {
    const target = tieTarget(tie, match, to);
    const isChange = tie.startsAt !== target.startsAt || tie.court !== target.court;
    return {
      isChange,
      clash: isChange ? tieClash(db, tie, target) : null,
      alertCount: isChange ? new Set([...tieOwners(db, tie), ...tiePeople(db, tie)]).size : 0,
      tie: { tieId: tie.id, startsAt: target.startsAt, window: windowOf(ctx, { ...tie, startsAt: target.startsAt }) },
    };
  }
  const isChange = match.scheduledAt !== to.scheduledAt || match.court !== to.court;
  if (isOnCourt(match) && match.scheduledAt !== to.scheduledAt) fail('invalid_state', 'A live match can only change court');
  const people = new Set([...usersOfPlayers(db, match.sides.flatMap((s) => s.playerIds)), ...followersOf(db, match)]);
  return { isChange, clash: isChange ? slotClash(db, match, to) : null, alertCount: isChange ? people.size : 0, tie: null };
}

