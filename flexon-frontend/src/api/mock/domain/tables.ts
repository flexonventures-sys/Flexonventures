/**
 * Group tables, league tables and brackets, all computed from confirmed results by the engines (C-15, C-30),
 * and the one place that moves winners on: `syncBracket` writes what the bracket says into the stored matches.
 */
import { type Category, type CategoryStage, type Draw, type Match, type Round, type Side, type Tie, type Tournament, channels, formatInfo } from '../../../contract';
import type { Bracket, BracketMatch, LeagueRow, StandingRow, StandingsMatch } from '../../../contract/rules';
import { PARTNER_FORMATS, type PlayedRound, advance, groupKnockout, placeQualifiers, roundsStandings, seededKnockout, setSlot } from '../../../lib/draw';
import { leagueStandings, standings, tieResult } from '../../../lib/standings';

import { type Ctx, categoryOf, emit, notStarted } from '../ctx';
import type { Db } from '../db';
import { resultsOfTie } from '../views';

export const EMPTY_BRACKET: Bracket = { rounds: [], thirdPlace: null };

/** The stage a category plays: its format from the Format Library, else the tournament's stage. */
export function stageOf(tournament: Tournament, category: Category): CategoryStage {
  if (category.formatId) return formatInfo(category.formatId).stage;
  return tournament.format.stage === 'rr_playoffs' ? 'groups' : tournament.format.stage;
}

/** A round-by-round category's matches as the rounds engine reads them: each side as entry ids. */
export function playedRounds(db: Db, category: Category): PlayedRound[] {
  const partner = !!category.formatId && PARTNER_FORMATS.includes(category.formatId);
  const entries = db.entries.filter((e) => e.categoryId === category.id && e.status !== 'rejected');
  const entriesOf = (side: Match['sides'][number]): string[] =>
    partner ? side.playerIds.flatMap((p) => entries.find((e) => e.playerIds.includes(p))?.id ?? []) : side.entryId ? [side.entryId] : [];
  const matches = db.matches.filter((m) => m.categoryId === category.id && m.round.kind === 'round').sort((a, b) => (a.id < b.id ? -1 : 1));
  const index = new Map<number, number>();
  return matches.map((m) => {
    const round = m.round.number ?? 1;
    const at = index.get(round) ?? 0;
    index.set(round, at + 1);
    const sum = (side: 0 | 1) => (m.result?.games ?? []).reduce((total, game) => total + game[side], 0);
    return {
      round,
      index: at,
      sides: [entriesOf(m.sides[0]), entriesOf(m.sides[1])],
      winner: m.status === 'completed' && m.result ? m.result.winner : null,
      points: [sum(0), sum(1)],
      games: m.result ? [m.result.gamesWon[0], m.result.gamesWon[1]] : [0, 0],
    };
  });
}

/** The one table of a round-by-round category, in the shape of a group table. */
export function roundsTable(db: Db, tournament: Tournament, category: Category, draw: Draw): GroupTable {
  const entryIds = draw.groups.flat();
  const rows = roundsStandings(category.formatId ?? 'swiss', entryIds, playedRounds(db, category)).map(
    (row): StandingRow => ({
      ...row,
      gameDiff: row.gamesFor - row.gamesAgainst,
      pointDiff: row.pointsFor - row.pointsAgainst,
      tablePoints: row.won * tournament.format.pointsPerWin,
      qualifies: false,
      decidedBy: null,
      removed: isWithdrawn(db, row.id),
    }),
  );
  return { group: 0, isComplete: false, rows };
}

export const drawOf = (db: Db, categoryId: string): Draw | undefined => db.draws.find((d) => d.categoryId === categoryId);
export const knockoutMatches = (db: Db, categoryId: string): Match[] => db.matches.filter((m) => m.categoryId === categoryId && m.bracketMatchId !== null);
export const groupMatches = (db: Db, categoryId: string, group: number): Match[] =>
  db.matches.filter((m) => m.categoryId === categoryId && m.round.kind === 'group' && m.round.group === group);

const finished = (matches: readonly Match[]): StandingsMatch[] =>
  matches.flatMap((m) => {
    const [a, b] = [m.sides[0].entryId, m.sides[1].entryId];
    return m.result && a && b ? [{ id: m.id, sides: [a, b] as [string, string], result: m.result }] : [];
  });

export interface GroupTable {
  group: number;
  /** Every pair of the group has a confirmed result. */
  isComplete: boolean;
  rows: StandingRow[];
}

export function groupTables(db: Db, tournament: Tournament, draw: Draw): GroupTable[] {
  const category = tournament.categories.find((c) => c.id === draw.categoryId);
  if (category && stageOf(tournament, category) === 'rounds') return [roundsTable(db, tournament, category, draw)];
  return draw.groups.map((entryIds, group) => {
    const played = finished(groupMatches(db, draw.categoryId, group)).filter((m) => m.sides.every((id) => entryIds.some((e) => e === id)));
    return {
      group,
      isComplete: entryIds.length >= 2 && played.length >= (entryIds.length * (entryIds.length - 1)) / 2,
      // 15.B.4.a: a withdrawn entry is listed last and its results count for nobody.
      rows: standings(entryIds, played, { pointsPerWin: tournament.format.pointsPerWin, qualifiers: draw.qualifiersPerGroup, manualOrder: draw.manualOrder, removed: entryIds.filter((id) => isWithdrawn(db, id)) }),
    };
  });
}

/** The league table from completed round-robin ties. Teams are in it once their entry is confirmed. */
export function leagueTable(db: Db, tournament: Tournament): LeagueRow[] {
  const teams = db.teams.filter((t) => t.tournamentId === tournament.id);
  // A team that withdrew after playing stays in the table, last, with its ties counted for nobody (15.B.4.a).
  const hasPlayed = (teamId: string) => db.ties.some((t) => (t.teamAId === teamId || t.teamBId === teamId) && t.status === 'completed');
  const status = (entryId: string) => db.entries.find((e) => e.id === entryId)?.status;
  const removed = teams.filter((t) => status(t.entryId) === 'withdrawn' && hasPlayed(t.id)).map((t) => t.id);
  const teamIds = [...teams.filter((t) => status(t.entryId) === 'confirmed').map((t) => t.id), ...removed];
  const ties = db.ties.flatMap((tie) =>
    tie.tournamentId === tournament.id && tie.stage === 'round_robin' && tie.status === 'completed' && tie.teamAId && tie.teamBId
      ? [{ id: tie.id, sides: [tie.teamAId, tie.teamBId] as [string, string], matches: resultsOfTie(db, tie) }]
      : [],
  );
  return leagueStandings(teamIds, ties, { pointsPerWin: tournament.format.pointsPerWin, qualifiers: tournament.league?.playoffTeamCount ?? 0, removed });
}

export const playoffTies = (db: Db, tournamentId: string): Tie[] => db.ties.filter((t) => t.tournamentId === tournamentId && t.stage !== 'round_robin');
const entryOfTeam = (db: Db, teamId: string | null): string | null => db.teams.find((t) => t.id === teamId)?.entryId ?? null;

export const allMatches = (bracket: Bracket): BracketMatch[] => [...bracket.rounds.flat(), ...(bracket.thirdPlace ? [bracket.thirdPlace] : []), ...(bracket.consolation ?? []).flat()];
const isWithdrawn = (db: Db, entryId: string) => db.entries.find((e) => e.id === entryId)?.status === 'withdrawn';

/**
 * The bracket of a category as the draw engine builds it, with everything that is known put in: group
 * qualifiers once their group is over, sides set by hand, and the winner of every confirmed match moved on.
 * A match that is live or completed keeps the sides it was played with (state machine 2, open point 12).
 */
export function bracketOf(db: Db, tournament: Tournament, category: Category): Bracket {
  if (tournament.type === 'league') {
    // The playoffs are ties (C-19). The seeding is read back from the first-round ties: 1 v 4 and 2 v 3.
    const ties = playoffTies(db, tournament.id);
    const first = ties.filter((t) => t.bracketMatchId?.startsWith('r1')).sort((a, b) => (a.bracketMatchId ?? '') < (b.bracketMatchId ?? '') ? -1 : 1);
    const order = [...first.map((t) => entryOfTeam(db, t.teamAId)), ...[...first].reverse().map((t) => entryOfTeam(db, t.teamBId))];
    if (order.length < 2 || order.some((id) => id === null)) return EMPTY_BRACKET;
    let bracket = seededKnockout(order as string[]);
    for (const slot of allMatches(bracket)) {
      const tie = ties.find((t) => t.bracketMatchId === slot.id);
      const winner = tie && tie.status === 'completed' ? tieResult(resultsOfTie(db, tie)).winner : null;
      if (winner !== null) bracket = advance(bracket, slot.id, winner);
    }
    return bracket;
  }
  const draw = drawOf(db, category.id);
  const stage = stageOf(tournament, category);
  if (!draw || stage === 'rr' || stage === 'rounds') return EMPTY_BRACKET;
  let bracket: Bracket;
  // G-16: a third-place match or a consolation bracket (15.B.2), as the draw was made.
  const options = { thirdPlace: draw.thirdPlace ?? 'none' };
  if (stage === 'ko') bracket = seededKnockout(draw.groups.flat(), options);
  else {
    const tables = groupTables(db, tournament, draw);
    const rankings = tables.map((t) => (t.isComplete ? t.rows.map((row) => row.id) : []));
    bracket = placeQualifiers(groupKnockout(draw.groupCount, draw.qualifiersPerGroup === 1 ? 1 : 2, options), rankings);
  }
  const stored = knockoutMatches(db, category.id);
  for (const round of [...bracket.rounds, ...(bracket.thirdPlace ? [[bracket.thirdPlace]] : []), ...(bracket.consolation ?? [])]) {
    for (const { id } of round) {
      const match = stored.find((m) => m.bracketMatchId === id);
      if (!match) continue;
      ([0, 1] as const).forEach((side) => {
        const { entryId, source } = match.sides[side];
        // By hand (no source), or played: the stored side is the fact.
        if ((source === null && entryId) || !notStarted(match)) bracket = setSlot(bracket, id, side, entryId);
      });
      const winner: Side | undefined = match.result?.winner;
      const slots = allMatches(bracket).find((m) => m.id === id)?.slots;
      if (winner !== undefined && slots?.[winner].entryId) bracket = advance(bracket, id, winner);
    }
  }
  return bracket;
}

/** Where a bracket match sits, as a stored match's round: the last round is the final. */
export function roundOfSlot(round: number, totalRounds: number, index: number): Round {
  const fromFinal = totalRounds - round;
  if (fromFinal <= 0) return { kind: 'final', group: null, number: null };
  return { kind: fromFinal === 1 ? 'semi_final' : fromFinal === 2 ? 'quarter_final' : 'knockout', group: null, number: index };
}

/** Every bracket match that the winner of `matchId` feeds, in order. */
export function downstreamOf(bracket: Bracket, matchId: string): string[] {
  const ids: string[] = [];
  for (let next = allMatches(bracket).find((m) => m.id === matchId)?.winnerTo; next; next = allMatches(bracket).find((m) => m.id === next?.matchId)?.winnerTo) ids.push(next.matchId);
  return ids;
}

/**
 * Writes the bracket into the stored matches (SYS-018): a scheduled match gets the entries its slots now hold;
 * a side set by hand stays. Called after every result, correction, walkover and hand edit.
 */
export function syncBracket(ctx: Ctx, categoryId: string): void {
  const { db } = ctx;
  const { tournament, category } = categoryOf(db, categoryId);
  if (tournament.type === 'league') return;
  const bracket = bracketOf(db, tournament, category);
  let changed = false;
  for (const slot of allMatches(bracket)) {
    const match = db.matches.find((m) => m.categoryId === categoryId && m.bracketMatchId === slot.id);
    if (!match || !notStarted(match)) continue;
    ([0, 1] as const).forEach((side) => {
      const stored = match.sides[side];
      const entryId = slot.slots[side].entryId;
      if (stored.source === null || stored.entryId === entryId) return;
      const entry = db.entries.find((e) => e.id === entryId);
      stored.entryId = entry?.id ?? null;
      stored.playerIds = entry ? [...entry.playerIds] : [];
      changed = true;
    });
  }
  if (changed) emit(ctx, channels.tournament(tournament.id), { type: 'schedule', tournamentId: tournament.id });
}

/** A league's playoffs: the winner of each completed semi-final tie takes its place in the final (C-19). */
export function syncPlayoffs(ctx: Ctx, tournament: Tournament): void {
  const { db } = ctx;
  const category = tournament.categories[0];
  if (!category) return;
  const bracket = bracketOf(db, tournament, category);
  for (const slot of allMatches(bracket)) {
    const tie = playoffTies(db, tournament.id).find((t) => t.bracketMatchId === slot.id);
    if (!tie || tie.status !== 'scheduled') continue;
    const teamOf = (side: Side) => db.teams.find((t) => t.entryId === slot.slots[side].entryId) ?? null;
    const [a, b] = [teamOf(0), teamOf(1)];
    if (tie.teamAId === (a?.id ?? null) && tie.teamBId === (b?.id ?? null)) continue;
    tie.teamAId = a?.id ?? null;
    tie.teamBId = b?.id ?? null;
    for (const match of db.matches.filter((m) => m.tieId === tie.id)) {
      match.sides[0].entryId = a?.entryId ?? null;
      match.sides[1].entryId = b?.entryId ?? null;
    }
    emit(ctx, channels.tournament(tournament.id), { type: 'schedule', tournamentId: tournament.id });
  }
}
