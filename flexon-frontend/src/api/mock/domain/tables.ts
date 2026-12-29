/**
 * Group tables, league tables and brackets, all computed from confirmed results by the engines (C-15, C-30),
 * and the one place that moves winners on: `syncBracket` writes what the bracket says into the stored matches.
 */
import { type Category, type CategoryStage, type Draw, type LeagueTieMatch, type Match, type Round, type RoundKey, type Side, type Tie, type Tournament, channels, formatInfo } from '../../../contract';
import type { Bracket, BracketMatch, LeagueRow, ScoringRules, StandingRow, StandingsMatch } from '../../../contract/rules';
import { PARTNER_FORMATS, type PlayedRound, advance, bestPlaced, groupKnockout, placeQualifiers, playoffTeams, resolvePlayoffs, roundsStandings, secondStageQualifiers, seededKnockout, setSlot } from '../../../lib/draw';
import { knockoutRoundKey, rulesForRound, withRoundRules } from '../../../lib/scoring';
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

/** Production: the group each team was drawn into, read from its round-robin ties; empty with one group. */
export function leagueGroups(db: Db, tournamentId: string): string[][] {
  const groups: string[][] = [];
  for (const tie of db.ties) {
    if (tie.tournamentId !== tournamentId || tie.stage !== 'round_robin' || tie.group === undefined || tie.group === null) continue;
    const members = (groups[tie.group] ??= []);
    for (const id of [tie.teamAId, tie.teamBId]) if (id && !members.includes(id)) members.push(id);
  }
  return groups.map((g) => g ?? []);
}

/**
 * The league table from completed round-robin ties. Teams are in it once their entry is confirmed. `only`
 * keeps one group's teams and ties (a group's table). Production: the league's points system and tie-break
 * preset apply; the rows that go through follow the playoff plan (each group's top two, or the cups' places).
 */
export function leagueTable(db: Db, tournament: Tournament, only?: readonly string[], second?: { cup: string; group: number }): LeagueRow[] {
  const league = tournament.league;
  const teams = db.teams.filter((t) => t.tournamentId === tournament.id && (!only || only.includes(t.id)));
  // A team that withdrew after playing stays in the table, last, with its ties counted for nobody (15.B.4.a).
  const hasPlayed = (teamId: string) => db.ties.some((t) => (t.teamAId === teamId || t.teamBId === teamId) && t.status === 'completed');
  const status = (entryId: string) => db.entries.find((e) => e.id === entryId)?.status;
  const removed = teams.filter((t) => status(t.entryId) === 'withdrawn' && hasPlayed(t.id)).map((t) => t.id);
  const teamIds = [...teams.filter((t) => status(t.entryId) === 'confirmed').map((t) => t.id), ...removed];
  const trumpOf = (tieId: string, teamId: string) => db.lineups.find((l) => l.tieId === tieId && l.teamId === teamId)?.trumpMatchId ?? null;
  const ties = db.ties.flatMap((tie) => {
    // `second`: a group of the second group stage, counted from its own ties alone.
    const counts = second ? tie.stage === 'second_group' && (tie.cup ?? 'main') === second.cup && tie.group === second.group : tie.stage === 'round_robin';
    if (tie.tournamentId !== tournament.id || !counts || tie.status !== 'completed' || !tie.teamAId || !tie.teamBId) return [];
    const matches = tie.matchIds.flatMap((id) => db.matches.find((m) => m.id === id) ?? []).filter((m) => m.result);
    return [
      {
        id: tie.id,
        sides: [tie.teamAId, tie.teamBId] as [string, string],
        matches: matches.flatMap((m) => m.result ?? []),
        specIds: matches.map((m) => m.tieMatchId ?? ''),
        trumps: [trumpOf(tie.id, tie.teamAId), trumpOf(tie.id, tie.teamBId)] as [string | null, string | null],
      },
    ];
  });
  const plan = league?.playoffPlan ?? 'seeded';
  const stage = league?.secondStage;
  const qualifiers = !league ? 0 : second ? (stage && stage.groupsPerCup === 1 ? 2 : 1) : plan === 'second_groups' ? (only ? (stage?.qualifiersPerGroup ?? 2) * (stage?.hasSilver ? 2 : 1) : 0) : plan === 'cross_groups' ? (only ? 2 : 0) : only && plan !== 'seeded' ? 0 : playoffTeams(plan, league.playoffTeamCount);
  return leagueStandings(teamIds, ties, {
    pointsPerWin: tournament.format.pointsPerWin,
    qualifiers,
    removed,
    ...(league?.points ? { points: league.points } : {}),
    ...(league?.tieBreaks ? { tieBreaks: league.tieBreaks } : {}),
  });
}

/** Production: each group's table, Group A first; empty when the league plays as one group. */
export function leagueGroupTables(db: Db, tournament: Tournament): { group: number; rows: LeagueRow[] }[] {
  return leagueGroups(db, tournament.id).map((members, group) => ({ group, rows: leagueTable(db, tournament, members) }));
}

/** Production: the tables of the second group stage (each cup's groups), from its ties; empty when there is none. */
export function secondGroupTables(db: Db, tournament: Tournament): { cup: 'main' | 'gold' | 'silver'; group: number; isComplete: boolean; rows: LeagueRow[] }[] {
  const groups = new Map<string, { cup: 'main' | 'gold' | 'silver'; group: number; ties: Tie[] }>();
  for (const tie of db.ties) {
    if (tie.tournamentId !== tournament.id || tie.stage !== 'second_group' || tie.group === undefined || tie.group === null) continue;
    const cup = tie.cup ?? 'main';
    const key = `${cup}:${tie.group}`;
    const found = groups.get(key) ?? { cup, group: tie.group, ties: [] };
    found.ties.push(tie);
    groups.set(key, found);
  }
  return [...groups.values()]
    .sort((a, b) => (a.cup === b.cup ? a.group - b.group : a.cup < b.cup ? -1 : 1))
    .map(({ cup, group, ties }) => {
      const members = [...new Set(ties.flatMap((t) => [t.teamAId, t.teamBId]).filter((id): id is NonNullable<typeof id> => id !== null))];
      return { cup, group, isComplete: ties.every((t) => t.status === 'completed'), rows: leagueTable(db, tournament, members, { cup, group }) };
    });
}

/**
 * The rules of one tie match: the league's, played as singles for a one-player match. Production: semi-finals
 * and finals may play to another target, with or without a golden point (null: win by 2, no cap).
 */
export function tieMatchRules(tournament: Tournament, category: Pick<Category, 'rules' | 'stageRules'>, stage: Tie['stage'], spec: Pick<LeagueTieMatch, 'players' | 'rules'>): ScoringRules {
  const older = stage === 'final' ? tournament.league?.finalRules : stage === 'semi_final' ? tournament.league?.semiFinalRules : undefined;
  const key: RoundKey = stage === 'round_robin' ? 'group' : stage === 'eliminator' ? 'qualifier' : stage;
  const ofRound = rulesForRound(category.rules, category.stageRules?.[key] ? category.stageRules : older ? { [key]: older } : null, key);
  return { ...withRoundRules(ofRound, spec.rules), format: spec.players === 1 ? 'singles' : 'doubles' };
}

/**
 * Production: scoring changed after the matches were made reaches every match that has not started ("after the
 * rain, the rest of the event is one game to 11"); a match that is live or over keeps what it was played with.
 */
export function refreshRules(db: Db, tournament: Tournament, category: Category): void {
  const bracket = tournament.type === 'league' ? EMPTY_BRACKET : bracketOf(db, tournament, category);
  for (const match of db.matches) {
    if (match.categoryId !== category.id || !notStarted(match) || match.rules.startPoints) continue;
    const tie = match.tieId ? db.ties.find((t) => t.id === match.tieId) : undefined;
    const spec = tie ? tournament.league?.tieMatches.find((m) => m.id === match.tieMatchId) : undefined;
    match.rules = tie && spec ? tieMatchRules(tournament, category, tie.stage, spec) : { ...rulesOfMatch(category, bracket, match), format: match.rules.format };
  }
}

/**
 * Production: who goes on from a knockout tie: more matches, then games, then points (`tieResult`); level on all
 * three (possible with an even number of matches), the team placed higher in the league, so the playoffs never stall.
 */
export function knockoutWinner(db: Db, tournament: Tournament, tie: Tie): Side | null {
  const { winner } = tieResult(resultsOfTie(db, tie));
  if (winner !== null || !tie.teamAId || !tie.teamBId) return winner;
  const order = leagueTable(db, tournament).map((row) => row.id);
  return order.indexOf(tie.teamAId) <= order.indexOf(tie.teamBId) ? 0 : 1;
}

/** Which round's scoring a bracket match plays: its place from the final; the third-place match has its own. */
export function roundKeyOfSlot(bracket: Bracket, slotId: string): RoundKey | null {
  if (bracket.thirdPlace?.id === slotId) return 'third_place';
  const round = bracket.rounds.findIndex((r) => r.some((m) => m.id === slotId));
  // A consolation match plays the category's scoring.
  return round === -1 ? null : knockoutRoundKey(bracket.rounds.length - 1 - round);
}

/** The scoring a match of an individual event is played with: its round's own, else its category's. */
export function rulesOfMatch(category: Category, bracket: Bracket, match: { round: Pick<Round, 'kind'>; bracketMatchId: string | null }): ScoringRules {
  const key = match.bracketMatchId ? roundKeyOfSlot(bracket, match.bracketMatchId) : match.round.kind === 'group' ? 'group' : null;
  return rulesForRound(category.rules, category.stageRules, key);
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
    // Production: playoffs made from a plan are shown from their ties (cups, qualifiers), not as one bracket.
    if (ties.some((t) => t.sources)) return EMPTY_BRACKET;
    const first = ties.filter((t) => t.bracketMatchId?.startsWith('r1')).sort((a, b) => (a.bracketMatchId ?? '') < (b.bracketMatchId ?? '') ? -1 : 1);
    const order = [...first.map((t) => entryOfTeam(db, t.teamAId)), ...[...first].reverse().map((t) => entryOfTeam(db, t.teamBId))];
    if (order.length < 2 || order.some((id) => id === null)) return EMPTY_BRACKET;
    let bracket = seededKnockout(order as string[]);
    for (const slot of allMatches(bracket)) {
      const tie = ties.find((t) => t.bracketMatchId === slot.id);
      const winner = tie && tie.status === 'completed' ? knockoutWinner(db, tournament, tie) : null;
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
    const wildcards = Math.min(draw.wildcards ?? 0, draw.groupCount);
    // The best next-placed entries are known once every group is over.
    const best = wildcards > 0 && tables.every((t) => t.isComplete) ? bestPlaced(tables.map((t) => t.rows), draw.qualifiersPerGroup + 1) : [];
    bracket = placeQualifiers(groupKnockout(draw.groupCount, draw.qualifiersPerGroup, { ...options, wildcards }), rankings, best);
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

/**
 * A league's playoffs: the winner of each completed semi-final tie takes its place in the final (C-19).
 * Production: playoff ties made from a plan name their sides (`sources`): places in the tables once every
 * round-robin tie is completed, and the winner or loser of each completed playoff tie.
 */
export function syncPlayoffs(ctx: Ctx, tournament: Tournament): void {
  const { db } = ctx;
  const category = tournament.categories[0];
  if (!category) return;
  const ties = playoffTies(db, tournament.id);
  const planned = ties.filter((t) => t.sources);
  if (planned.length > 0) {
    const roundRobin = db.ties.filter((t) => t.tournamentId === tournament.id && t.stage === 'round_robin');
    const tables = roundRobin.length > 0 && roundRobin.every((t) => t.status === 'completed')
      ? { league: leagueTable(db, tournament).filter((r) => !r.removed).map((r) => r.id), groups: leagueGroupTables(db, tournament).map((g) => g.rows.filter((r) => !r.removed).map((r) => r.id)) }
      : null;
    const stage = tournament.league?.secondStage;
    if (tables && stage && tournament.league?.playoffPlan === 'second_groups') {
      Object.assign(tables, {
        qualifiers: secondStageQualifiers(tables, stage),
        second: new Map(secondGroupTables(db, tournament).filter((g) => g.isComplete).map((g) => [`${g.cup}:${g.group}`, g.rows.filter((r) => !r.removed).map((r) => r.id)])),
      });
    }
    const outcomes = new Map<string, { winner: string; loser: string }>();
    for (const tie of planned) {
      if (tie.status !== 'completed' || !tie.teamAId || !tie.teamBId || !tie.bracketMatchId) continue;
      const winner = knockoutWinner(db, tournament, tie);
      if (winner === null) continue;
      outcomes.set(tie.bracketMatchId, { winner: winner === 0 ? tie.teamAId : tie.teamBId, loser: winner === 0 ? tie.teamBId : tie.teamAId });
    }
    const sides = resolvePlayoffs(planned.flatMap((t) => (t.bracketMatchId && t.sources ? [{ key: t.bracketMatchId, sources: t.sources }] : [])), tables, outcomes);
    for (const tie of planned) {
      const [a, b] = sides.get(tie.bracketMatchId ?? '') ?? [null, null];
      if (tie.status !== 'scheduled' || (tie.teamAId === a && tie.teamBId === b)) continue;
      const [teamA, teamB] = [db.teams.find((t) => t.id === a), db.teams.find((t) => t.id === b)];
      tie.teamAId = teamA?.id ?? null;
      tie.teamBId = teamB?.id ?? null;
      for (const match of db.matches.filter((m) => m.tieId === tie.id)) {
        match.sides[0].entryId = teamA?.entryId ?? null;
        match.sides[1].entryId = teamB?.entryId ?? null;
      }
      emit(ctx, channels.tournament(tournament.id), { type: 'schedule', tournamentId: tournament.id });
    }
    return;
  }
  const bracket = bracketOf(db, tournament, category);
  for (const slot of allMatches(bracket)) {
    const tie = ties.find((t) => t.bracketMatchId === slot.id);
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
