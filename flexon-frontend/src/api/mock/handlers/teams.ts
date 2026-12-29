/** League teams, squads, ties and lineups (state machine 4, L-13). */
import { type Lineup, LineupSchema, MATCHES_POINTS_ORDER, MatchSchema, TIE_BREAK_ORDER, type Team, type Tie, TieSchema, type Tournament, channels, tieMatchesOf } from '../../../contract';
import { leaguePlayoffPlan, makeGroups, playoffZones, roundRobin, seededKnockout } from '../../../lib/draw';
import { buildSchedule } from '../../../lib/schedule';
import { canRemoveFromSquad, lineupStatus, removeFromLineup, validateLineup } from '../../../lib/window';
import { type Ctx, alertUsers, audit, contactOf, emit, entryOf, fail, isOrganiser, need, nextId, nextNumber, nextToken, notify, ownerOf, ownsTeam, page, requireTeamAccess, teamOf, tieOf, tournamentOf } from '../ctx';
import { emitReviews, findOrCreatePlayer, isOver, newTeamEntry } from '../domain/entries';
import { squadPhoto } from '../domain/media';
import { moveTie } from '../domain/play';
import { leagueGroupTables, leagueTable, playoffTies, secondGroupTables, syncPlayoffs, tieMatchRules } from '../domain/tables';
import { MINUTE, addDays, daysBetween, iso, venueInstant } from '../time';
import { nextTieOf, phaseOf, teamRef, teamView, tieView, tiesOfTeam, windowOf } from '../views';

import type { Handlers } from './types';

/** shortcut: league days end at 10 PM at the venue, until the wizard has a field for it. */
const DAY_END = '22:00';

const leagueOf = (ctx: Ctx, tournamentId: string): { tournament: Tournament; league: NonNullable<Tournament['league']> } => {
  const tournament = tournamentOf(ctx.db, tournamentId);
  return tournament.league ? { tournament, league: tournament.league } : fail('validation', 'This tournament is not a league', 'tournamentId');
};
const lineupOf = (ctx: Ctx, tieId: string, teamId: string): Lineup | undefined => ctx.db.lineups.find((l) => l.tieId === tieId && l.teamId === teamId);
const hasStarted = (ctx: Ctx, tie: Tie) => ctx.now >= Date.parse(tie.startsAt);
const squadChanged = (ctx: Ctx, team: Team) => {
  team.updatedAt = ctx.at;
  emit(ctx, channels.team(team.id), { type: 'squad', teamId: team.id });
};
const nameTaken = (ctx: Ctx, tournamentId: string, name: string, exceptId?: string) =>
  ctx.db.teams.some((t) => t.tournamentId === tournamentId && t.id !== exceptId && t.name.toLowerCase() === name.trim().toLowerCase() && !isOver(entryOf(ctx.db, t.entryId)));

/** Takes a player out of every lineup that is not locked yet (audit question 32) and tells the owner. */
function clearFromLineups(ctx: Ctx, team: Team, playerId: string): void {
  for (const lineup of ctx.db.lineups.filter((l) => l.teamId === team.id)) {
    const tie = ctx.db.ties.find((t) => t.id === lineup.tieId);
    if (!tie || hasStarted(ctx, tie)) continue;
    const { picks, clearedMatchIds } = removeFromLineup(lineup.picks, playerId);
    if (clearedMatchIds.length === 0) continue;
    lineup.picks = picks;
    // The lineup has a gap again: incomplete until the owner submits again, and no longer approved.
    lineup.clearedMatchIds = [...new Set([...lineup.clearedMatchIds, ...clearedMatchIds])];
    lineup.approvedAt = null;
    lineup.approvedBy = null;
    alertUsers(ctx, [ownerOf(ctx.db, team.id)], { audience: 'owner', tournamentId: team.tournamentId, body: { kind: 'lineup_incomplete', tieId: tie.id, reason: 'player_removed' }, link: { type: 'tie', tieId: tie.id } });
    emit(ctx, channels.team(team.id), { type: 'lineup', teamId: team.id, tieId: tie.id, standing: lineupStatus(windowOf(ctx, tie).state, true) });
  }
}

/** One tie with a match for each of the league's tie matches, one after the other on one court. */
function addTie(
  ctx: Ctx,
  tournament: Tournament,
  fields: { round: number; stage: Tie['stage']; bracketMatchId: string | null; teamAId: string | null; teamBId: string | null; startsAt: string; court: number; group?: number | null; cup?: Tie['cup']; sources?: Tie['sources'] },
): Tie {
  const { db } = ctx;
  const category = need(tournament.categories[0], 'league category');
  const id = nextId(db, 'tie', 'tie', 2);
  const entryIdOf = (teamId: string | null) => db.teams.find((t) => t.id === teamId)?.entryId ?? null;
  const matches = (tournament.league ? tieMatchesOf(tournament.league, fields.stage) : []).map((spec, i) =>
    MatchSchema.parse({
      id: `l${String(nextNumber(db, 'leagueMatch') + 100).padStart(3, '0')}`,
      tournamentId: tournament.id,
      categoryId: category.id,
      tieId: id,
      tieMatchId: spec.id,
      round: { kind: 'tie', group: fields.group ?? null, number: fields.round },
      bracketMatchId: null,
      court: fields.court,
      scheduledAt: iso(Date.parse(fields.startsAt) + i * tournament.format.matchMinutes * MINUTE),
      status: 'scheduled',
      sides: [
        { entryId: entryIdOf(fields.teamAId), playerIds: [], source: null },
        { entryId: entryIdOf(fields.teamBId), playerIds: [], source: null },
      ],
      rules: tieMatchRules(tournament, category, fields.stage, spec),
      firstServer: 0,
      calledAt: null,
      startedAt: null,
      completedAt: null,
      result: null,
      movedFrom: null,
      corrections: [],
    }),
  );
  db.matches.push(...matches);
  const tie = TieSchema.parse({ ...fields, id, tournamentId: tournament.id, status: 'scheduled', movedFrom: null, matchIds: matches.map((m) => m.id) });
  db.ties.push(tie);
  return tie;
}

/**
 * Production: the playoff ties of the league's plan, scheduled after the round robin (the next day of the
 * event if there is one, else after the last tie): a tie waits for the ties that feed it. Sides fill in
 * from the tables at once and from results later (`syncPlayoffs`).
 */
function planPlayoffs(ctx: Ctx, tournament: Tournament, league: NonNullable<Tournament['league']>, roundRobinTies: readonly Tie[]): Tie[] {
  const { db } = ctx;
  const plan = league.playoffPlan ?? 'seeded';
  const groupCount = league.groupCount ?? 1;
  const second = league.secondStage;
  const specs = leaguePlayoffPlan(plan, { teams: league.playoffTeamCount, groupCount, second });
  if (specs.length === 0) fail('invalid_state', 'This league plays no playoffs');
  const confirmed = db.teams.filter((t) => t.tournamentId === tournament.id && entryOf(db, t.entryId).status === 'confirmed').length;
  const needed = plan === 'gold_silver' ? 10 : plan === 'page' ? 4 : plan === 'cross_groups' ? groupCount * 2 : plan === 'second_groups' ? groupCount * (second?.qualifiersPerGroup ?? 2) * (second?.hasSilver ? 2 : 1) : league.playoffTeamCount;
  if (confirmed < needed) fail('invalid_state', 'There are not enough teams for the playoffs');
  const zone = tournament.venue.timeZone;
  const longest = Math.max(...specs.map((s) => tieMatchesOf(league, s.stage).length), 1);
  const tieMs = tournament.format.matchMinutes * tieMatchesOf(league, 'round_robin').length * MINUTE;
  const lastEnd = Math.max(...roundRobinTies.map((t) => Date.parse(t.startsAt) + tieMs));
  const lastDay = roundRobinTies.map((t) => t.startsAt).sort().at(-1) ?? tournament.endsOn;
  const lastDate = lastDay.slice(0, 10);
  const total = daysBetween(tournament.startsOn, tournament.endsOn) + 1;
  const dates = Array.from({ length: total }, (_, i) => addDays(tournament.startsOn, i)).filter((d) => d > lastDate);
  const days = (dates.length > 0 ? dates : [tournament.endsOn]).map((date, i) => {
    const opens = Date.parse(iso(venueInstant(date, tournament.format.firstMatchTime, zone)));
    return { startsAt: iso(dates.length > 0 || i > 0 ? opens : Math.max(opens, lastEnd)), endsAt: iso(venueInstant(date, tournament.format.dayEndsAt ?? DAY_END, zone)) };
  });
  // Ties of a later round wait for the ties that feed them; the placeholders keep two ties of one team apart.
  const feeds = (spec: (typeof specs)[number]) =>
    spec.sources.flatMap((s) =>
      s.type === 'rank' || s.type === 'qualifier' ? [] : s.type === 'second' ? specs.filter((x) => x.stage === 'second_group' && x.cup === s.cup && x.group === s.group).map((x) => x.key) : [s.key],
    );
  const whoIs = (spec: (typeof specs)[number], side: 0 | 1) => {
    const s = spec.sources[side];
    return s.type === 'qualifier' ? `${s.cup}:${s.rank}` : `${spec.key}:${side}`;
  };
  const { slots, unscheduled } = buildSchedule(
    specs.map((spec) => ({ id: spec.key, participants: [whoIs(spec, 0), whoIs(spec, 1)], after: feeds(spec) })),
    { days, matchMinutes: tournament.format.matchMinutes * longest, courts: tournament.courtCount, minRestMinutes: 0 },
  );
  if (unscheduled.length > 0) fail('invalid_state', `${unscheduled.length} playoff ties do not fit the league's days`, undefined, { unscheduled: unscheduled.length });
  const lastRound = Math.max(...roundRobinTies.map((t) => t.round));
  const made = specs.flatMap((spec) => {
    const slot = slots.find((s) => s.fixtureId === spec.key);
    return slot
      ? [addTie(ctx, tournament, { round: lastRound + spec.round, stage: spec.stage, bracketMatchId: spec.key, teamAId: null, teamBId: null, startsAt: slot.startsAt, court: slot.court, cup: spec.cup, sources: spec.sources, group: spec.group ?? null })]
      : [];
  });
  syncPlayoffs(ctx, tournament);
  audit(ctx, 'ties_generate', { tournamentId: tournament.id, after: { playoffs: made.length, plan } });
  emit(ctx, channels.tournament(tournament.id), { type: 'schedule', tournamentId: tournament.id });
  for (const tie of made) for (const teamId of [tie.teamAId, tie.teamBId]) if (teamId) emit(ctx, channels.team(teamId), { type: 'tie', teamId, tieId: tie.id, window: windowOf(ctx, tie) });
  return made;
}

export const teams: Handlers<'teams'> = {
  list: (input, ctx) => {
    const found = ctx.db.teams.filter((t) => t.tournamentId === input.tournamentId && !isOver(entryOf(ctx.db, t.entryId)));
    const { items, ...rest } = page(found, input);
    return { items: items.map((t) => teamView(ctx, t)), ...rest };
  },

  get: (input, ctx) => teamView(ctx, teamOf(ctx.db, input.teamId)),

  listMine: (_input, ctx) => ctx.db.teams.filter((t) => ownsTeam(ctx, t.id)).map((t) => teamView(ctx, t)),

  listOwnedBy: (input, ctx) => {
    const { db } = ctx;
    const player = need(db.players.find((p) => p.id === input.playerId), `player ${input.playerId}`);
    const user = db.users.find((u) => u.playerId === player.id);
    const mobile = db.contacts.find((c) => c.playerId === player.id)?.mobile ?? null;
    return db.teams.filter((t) => t.owner && ((user && t.owner.userId === user.id) || (mobile !== null && t.owner.mobile === mobile))).map((t) => teamView(ctx, t));
  },

  create: (input, ctx) => {
    const { db } = ctx;
    const { tournament, league } = leagueOf(ctx, input.tournamentId);
    const category = need(tournament.categories[0], 'league category');
    if (nameTaken(ctx, tournament.id, input.name)) fail('conflict', 'A team with this name is already in the league', 'name');
    if (db.teams.filter((t) => t.tournamentId === tournament.id && !isOver(entryOf(db, t.entryId))).length >= league.teamCount) fail('category_full', 'The league has all its teams');
    // A team the organiser adds is in: its fee stays due until it is paid (audit question 17).
    const owner = input.owner ? { userId: db.users.find((u) => u.mobile === input.owner?.mobile)?.id ?? null, ...input.owner } : null;
    const { team, entry } = newTeamEntry(ctx, { tournamentId: tournament.id, categoryId: category.id, status: 'confirmed' }, input.name.trim(), owner, owner !== null);
    if (owner) notify(ctx, { kind: 'owner_invite', channel: 'whatsapp', to: owner.mobile, teamId: team.id });
    audit(ctx, 'team_edit', { tournamentId: tournament.id, teamId: team.id, entryId: entry.id, after: { name: team.name } });
    emit(ctx, channels.tournament(tournament.id), { type: 'updated', tournamentId: tournament.id });
    return teamView(ctx, team);
  },

  update: (input, ctx) => {
    const team = teamOf(ctx.db, input.teamId);
    requireTeamAccess(ctx, team);
    if (input.name !== undefined && nameTaken(ctx, team.tournamentId, input.name, team.id)) fail('conflict', 'A team with this name is already in the league', 'name');
    const before = { name: team.name, crest: team.crest };
    team.name = input.name?.trim() ?? team.name;
    team.crest = input.crest ?? team.crest;
    audit(ctx, 'team_edit', { tournamentId: team.tournamentId, teamId: team.id, before, after: { name: team.name, crest: team.crest } });
    squadChanged(ctx, team);
    return teamView(ctx, team);
  },

  remove: (input, ctx) => {
    const { db } = ctx;
    const team = teamOf(db, input.teamId);
    const ties = tiesOfTeam(db, team.id);
    if (ties.some((t) => t.status !== 'scheduled')) fail('invalid_state', 'This team has played and cannot be removed');
    const gone = new Set(ties.flatMap((t) => t.matchIds));
    db.matches = db.matches.filter((m) => !gone.has(m.id));
    db.ties = db.ties.filter((t) => !ties.includes(t));
    db.lineups = db.lineups.filter((l) => l.teamId !== team.id);
    const entry = entryOf(db, team.entryId);
    if (!isOver(entry)) entry.status = 'withdrawn';
    team.isAccessOn = false;
    audit(ctx, 'team_edit', { tournamentId: team.tournamentId, teamId: team.id, before: { name: team.name }, after: { removed: true } });
    emit(ctx, channels.tournament(team.tournamentId), { type: 'schedule', tournamentId: team.tournamentId });
    return { done: true };
  },

  assignOwner: (input, ctx) => {
    const team = teamOf(ctx.db, input.teamId);
    const before = team.owner ? { name: team.owner.name } : null;
    team.owner = { userId: ctx.db.users.find((u) => u.mobile === input.owner.mobile)?.id ?? null, ...input.owner };
    team.isAccessOn = true;
    notify(ctx, input.owner.email ? { kind: 'owner_invite', channel: 'email', to: input.owner.email, teamId: team.id } : { kind: 'owner_invite', channel: 'whatsapp', to: input.owner.mobile, teamId: team.id });
    audit(ctx, 'owner_assign', { tournamentId: team.tournamentId, teamId: team.id, before, after: { name: input.owner.name } });
    emit(ctx, channels.team(team.id), { type: 'access', teamId: team.id, isAccessOn: true });
    squadChanged(ctx, team);
    return teamView(ctx, team);
  },

  setAccess: (input, ctx) => {
    const team = teamOf(ctx.db, input.teamId);
    if (team.isAccessOn === input.isAccessOn) return teamView(ctx, team);
    team.isAccessOn = input.isAccessOn;
    team.updatedAt = ctx.at;
    audit(ctx, 'access_change', { tournamentId: team.tournamentId, teamId: team.id, before: { isAccessOn: !input.isAccessOn }, after: { isAccessOn: input.isAccessOn } });
    emit(ctx, channels.team(team.id), { type: 'access', teamId: team.id, isAccessOn: input.isAccessOn });
    return teamView(ctx, team);
  },

  addSquadPlayer: (input, ctx) => {
    const { db } = ctx;
    const team = teamOf(db, input.teamId);
    requireTeamAccess(ctx, team);
    const { league } = leagueOf(ctx, team.tournamentId);
    if (team.squad.length >= league.squadMax) fail('squad_limit', `The league allows ${league.squadMin} to ${league.squadMax} players`, undefined, { min: league.squadMin, max: league.squadMax });
    const player = findOrCreatePlayer(ctx, input, input.playsIn === 'womens' ? 'F' : 'M');
    const other = db.teams.find((t) => t.tournamentId === team.tournamentId && t.squad.some((m) => m.playerId === player.id));
    if (other) fail('conflict', `${player.name} is already in ${other.id === team.id ? 'this squad' : other.name}`, 'mobile');
    if (input.photoUrl) player.photoUrl = input.photoUrl;
    if (input.photoId) player.photoUrl = squadPhoto(ctx, team.id, input.photoId);
    team.squad.push({ playerId: player.id, playsIn: input.playsIn, inviteStatus: 'sent', invitedAt: ctx.at, confirmedAt: null, ...(input.tier !== undefined ? { tier: input.tier } : {}), ...(input.isVeteran !== undefined ? { isVeteran: input.isVeteran } : {}) });
    db.runtime.squadTokens[nextToken(db, 'squad')] = { teamId: team.id, playerId: player.id };
    // The WhatsApp invite: the player confirms from its link and only then counts for a lineup.
    notify(ctx, { kind: 'player_invite', channel: 'whatsapp', to: input.mobile, teamId: team.id });
    audit(ctx, 'squad_change', { tournamentId: team.tournamentId, teamId: team.id, after: { added: player.name } });
    squadChanged(ctx, team);
    return teamView(ctx, team);
  },

  updateSquadPlayer: (input, ctx) => {
    const team = teamOf(ctx.db, input.teamId);
    requireTeamAccess(ctx, team);
    const member = need(team.squad.find((m) => m.playerId === input.playerId), 'squad player');
    const player = need(ctx.db.players.find((p) => p.id === member.playerId), 'player');
    if (input.name !== undefined) player.name = input.name;
    if (input.photoUrl !== undefined) player.photoUrl = input.photoUrl;
    if (input.photoId !== undefined) player.photoUrl = input.photoId === null ? null : squadPhoto(ctx, team.id, input.photoId);
    const playsInChanged = input.playsIn !== undefined && input.playsIn !== member.playsIn;
    const tierChanged = input.tier !== undefined && input.tier !== (member.tier ?? null);
    const veteranChanged = input.isVeteran !== undefined && input.isVeteran !== (member.isVeteran ?? false);
    if (input.playsIn !== undefined) member.playsIn = input.playsIn;
    if (input.tier !== undefined) member.tier = input.tier;
    if (input.isVeteran !== undefined) member.isVeteran = input.isVeteran;
    // The matches they were picked for may no longer admit them.
    if (playsInChanged || tierChanged || veteranChanged) clearFromLineups(ctx, team, player.id);
    audit(ctx, 'squad_change', { tournamentId: team.tournamentId, teamId: team.id, after: { changed: player.name } });
    squadChanged(ctx, team);
    return teamView(ctx, team);
  },

  removeSquadPlayer: (input, ctx) => {
    const { db } = ctx;
    const team = teamOf(db, input.teamId);
    requireTeamAccess(ctx, team);
    const member = need(team.squad.find((m) => m.playerId === input.playerId), 'squad player');
    const { league } = leagueOf(ctx, team.tournamentId);
    const seasonStarted = db.ties.some((t) => t.tournamentId === team.tournamentId && hasStarted(ctx, t));
    if (!canRemoveFromSquad(team.squad.length, league.squadMin, seasonStarted)) fail('squad_limit', `The league allows ${league.squadMin} to ${league.squadMax} players`, undefined, { min: league.squadMin, max: league.squadMax });
    team.squad = team.squad.filter((m) => m !== member);
    for (const [token, target] of Object.entries(db.runtime.squadTokens)) if (target.teamId === team.id && target.playerId === member.playerId) delete db.runtime.squadTokens[token];
    clearFromLineups(ctx, team, member.playerId);
    audit(ctx, 'squad_change', { tournamentId: team.tournamentId, teamId: team.id, after: { removed: member.playerId } });
    squadChanged(ctx, team);
    return teamView(ctx, team);
  },

  confirmSquadInvite: (input, ctx) => {
    const target = need(ctx.db.runtime.squadTokens[input.token], 'invite for this link');
    const team = teamOf(ctx.db, target.teamId);
    const member = team.squad.find((m) => m.playerId === target.playerId) ?? fail('invalid_state', 'This invite is no longer open');
    if (member.inviteStatus === 'sent') {
      member.inviteStatus = 'confirmed';
      member.confirmedAt = ctx.at;
      const contact = contactOf(ctx.db, member.playerId);
      contact.mobileVerifiedAt ??= ctx.at;
      squadChanged(ctx, team);
    }
    return teamView(ctx, team);
  },

  listTies: (input, ctx) => {
    const found = ctx.db.ties
      .filter((t) => (input.tournamentId === undefined || t.tournamentId === input.tournamentId) && (input.status === undefined || t.status === input.status))
      .filter((t) => input.teamId === undefined || t.teamAId === input.teamId || t.teamBId === input.teamId)
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.court - b.court);
    const { items, ...rest } = page(found, input);
    return { items: items.map((t) => tieView(ctx, t)), ...rest };
  },

  generateTies: (input, ctx) => {
    const { db } = ctx;
    const { tournament, league } = leagueOf(ctx, input.tournamentId);
    if (phaseOf(ctx, tournament.id) !== 'closed') fail('invalid_state', 'Close entries before making the ties');
    if (db.ties.some((t) => t.tournamentId === tournament.id)) fail('invalid_state', 'The ties are already made');
    const teamIds = db.teams.filter((t) => t.tournamentId === tournament.id && entryOf(db, t.entryId).status === 'confirmed').map((t) => t.id);
    if (teamIds.length < 2) fail('invalid_state', 'A league needs at least two confirmed teams');
    // Production: the group draw, as the organiser made it (or spun it), else at random; one group plays everyone.
    const groupCount = league.groupCount ?? 1;
    let groups: string[][];
    if (input.groups) {
      const drawn = input.groups.flat().map(String);
      if (groupCount > 1 && input.groups.length !== groupCount) fail('validation', `Draw the teams into ${groupCount} groups`, 'groups');
      if (drawn.length !== teamIds.length || new Set(drawn).size !== drawn.length || drawn.some((id) => !teamIds.some((t) => t === id))) fail('validation', 'Every confirmed team must be in exactly one group', 'groups');
      groups = input.groups.map((g) => g.map(String));
    } else if (groupCount > 1) {
      if (teamIds.length < groupCount * 2) fail('invalid_state', `${groupCount} groups need at least ${groupCount * 2} confirmed teams`);
      groups = makeGroups(teamIds.map((id) => ({ id })), groupCount, ctx.now % 2147483647);
    } else groups = [teamIds];
    const grouped = groups.length > 1;
    // Groups take turns in blocks that fill the courts: with 4 courts and groups of 4, groups A and B play their rounds first, then C and D.
    const perRound = Math.max(1, Math.floor(Math.max(...groups.map((g) => g.length)) / 2));
    const block = grouped ? Math.max(1, Math.floor(tournament.courtCount / perRound)) : 1;
    const fixtures = groups
      .flatMap((members, group) =>
        roundRobin(members).flatMap((round) => round.matches.map(([a, b], i) => ({ id: `g${group + 1}r${round.round}t${i + 1}`, round: round.round, group, a, b, i }))),
      )
      .sort((x, y) => Math.floor(x.group / block) - Math.floor(y.group / block) || x.round - y.round || x.group - y.group || x.i - y.i);
    const zone = tournament.venue.timeZone;
    const days = Array.from({ length: daysBetween(tournament.startsOn, tournament.endsOn) + 1 }, (_, i) => {
      const date = addDays(tournament.startsOn, i);
      return { startsAt: iso(venueInstant(date, tournament.format.firstMatchTime, zone)), endsAt: iso(venueInstant(date, tournament.format.dayEndsAt ?? DAY_END, zone)) };
    });
    // The schedule engine places the ties: a tie takes as long as its matches, and no team is on two courts at once.
    const { slots, unscheduled } = buildSchedule(
      fixtures.map((f) => ({ id: f.id, participants: [f.a, f.b] })),
      { days, matchMinutes: tournament.format.matchMinutes * tieMatchesOf(league, 'round_robin').length, courts: tournament.courtCount, ...(grouped ? { minRestMinutes: tournament.format.minRestMinutes ?? 0 } : {}) },
    );
    if (unscheduled.length > 0) fail('invalid_state', `${unscheduled.length} ties do not fit the league's days`, undefined, { unscheduled: unscheduled.length });
    const made = fixtures.flatMap((fixture) => {
      const slot = slots.find((s) => s.fixtureId === fixture.id);
      return slot ? [addTie(ctx, tournament, { round: fixture.round, stage: 'round_robin', bracketMatchId: null, teamAId: fixture.a, teamBId: fixture.b, startsAt: slot.startsAt, court: slot.court, group: grouped ? fixture.group : null })] : [];
    });
    audit(ctx, 'ties_generate', { tournamentId: tournament.id, after: { ties: made.length } });
    emit(ctx, channels.tournament(tournament.id), { type: 'schedule', tournamentId: tournament.id });
    for (const tie of made) for (const teamId of [tie.teamAId, tie.teamBId]) if (teamId) emit(ctx, channels.team(teamId), { type: 'tie', teamId, tieId: tie.id, window: windowOf(ctx, tie) });
    return made.map((t) => tieView(ctx, t));
  },

  generatePlayoffs: (input, ctx) => {
    const { db } = ctx;
    const { tournament, league } = leagueOf(ctx, input.tournamentId);
    const roundRobinTies = db.ties.filter((t) => t.tournamentId === tournament.id && t.stage === 'round_robin');
    if (league.playoffPlan) {
      if (roundRobinTies.length === 0 || roundRobinTies.some((t) => t.status !== 'completed')) fail('invalid_state', 'Every round-robin tie must be completed first');
      if (playoffTies(db, tournament.id).length > 0) fail('invalid_state', 'The playoffs are already made');
      return planPlayoffs(ctx, tournament, league, roundRobinTies).map((t) => tieView(ctx, t));
    }
    if (league.playoffTeamCount < 2 || roundRobinTies.length === 0 || roundRobinTies.some((t) => t.status !== 'completed')) fail('invalid_state', 'Every round-robin tie must be completed first');
    if (playoffTies(db, tournament.id).length > 0) fail('invalid_state', 'The playoffs are already made');
    const top = leagueTable(db, tournament).slice(0, league.playoffTeamCount).map((row) => row.id);
    if (top.length < league.playoffTeamCount) fail('invalid_state', 'There are not enough teams for the playoffs');
    // First v fourth and second v third, then the final they feed (C-19): the draw engine's seeded bracket.
    const bracket = seededKnockout(top);
    const zone = tournament.venue.timeZone;
    const lastRound = Math.max(...roundRobinTies.map((t) => t.round));
    const made = bracket.rounds.flatMap((round, r) =>
      round.map((slot, i) => {
        const date = addDays(tournament.endsOn, r - (bracket.rounds.length - 1));
        return addTie(ctx, tournament, {
          round: lastRound + r + 1,
          stage: r === bracket.rounds.length - 1 ? 'final' : 'semi_final',
          bracketMatchId: slot.id,
          teamAId: slot.slots[0].entryId,
          teamBId: slot.slots[1].entryId,
          startsAt: iso(venueInstant(date, tournament.format.firstMatchTime, zone)),
          court: (i % tournament.courtCount) + 1,
        });
      }),
    );
    audit(ctx, 'ties_generate', { tournamentId: tournament.id, after: { playoffs: made.length } });
    emit(ctx, channels.tournament(tournament.id), { type: 'schedule', tournamentId: tournament.id });
    return made.map((t) => tieView(ctx, t));
  },

  moveTie: (input, ctx) => {
    const tie = tieOf(ctx.db, input.tieId);
    moveTie(ctx, tie, { startsAt: input.startsAt, court: input.court }, input.reason);
    return tieView(ctx, tie);
  },

  getNextTie: (input, ctx) => {
    const team = teamOf(ctx.db, input.teamId);
    requireTeamAccess(ctx, team);
    const tie = nextTieOf(ctx.db, team.id);
    if (!tie) return { tie: null, standing: null, lineup: null, opponentLineup: null };
    const lineup = lineupOf(ctx, tie.id, team.id) ?? null;
    const other = lineupOf(ctx, tie.id, (tie.teamAId === team.id ? tie.teamBId : tie.teamAId) ?? '') ?? null;
    // L-13 and open point 4: the other lineup shows once the tie has started and both are locked; an organiser sees both.
    const isShown = isOrganiser(ctx) || (hasStarted(ctx, tie) && lineup !== null);
    return { tie: tieView(ctx, tie), standing: lineupStatus(windowOf(ctx, tie).state, lineup !== null), lineup, opponentLineup: isShown ? other : null };
  },

  getLineup: (input, ctx) => {
    const tie = tieOf(ctx.db, input.tieId);
    const team = teamOf(ctx.db, input.teamId);
    const lineup = lineupOf(ctx, tie.id, team.id) ?? null;
    if (isOrganiser(ctx) || ownsTeam(ctx, team.id)) return lineup;
    const otherId = tie.teamAId === team.id ? tie.teamBId : tie.teamAId;
    const bothIn = lineup !== null && lineupOf(ctx, tie.id, otherId ?? '') !== undefined;
    return hasStarted(ctx, tie) && bothIn ? lineup : null;
  },

  submitLineup: (input, ctx) => {
    const { db } = ctx;
    const tie = tieOf(db, input.tieId);
    const team = teamOf(db, input.teamId);
    requireTeamAccess(ctx, team);
    if (tie.teamAId !== team.id && tie.teamBId !== team.id) fail('forbidden', 'This team does not play in the tie');
    const window = windowOf(ctx, tie);
    if (window.state !== 'open') fail('window_closed', window.state === 'closed' ? 'The tie has started: the lineup is locked' : 'The lineup window is not open yet', undefined, { opensAt: window.opensAt, closesAt: window.closesAt });
    const { league } = leagueOf(ctx, tie.tournamentId);
    // Production: "final once submitted"; a lineup the organiser sent back, or with a gap, can be submitted again.
    const before = lineupOf(ctx, tie.id, team.id);
    if (league.lineupFinal && before && before.rejectedAt === null && before.clearedMatchIds.length === 0) fail('lineup_invalid', 'Lineups are final once submitted', undefined, { reason: 'final' });
    const squad = team.squad.map((m) => ({ id: m.playerId, playsIn: m.playsIn, eligible: m.inviteStatus === 'confirmed', isVeteran: m.isVeteran ?? false, tier: m.tier ?? null }));
    const [problem] = validateLineup(input.picks, squad, tieMatchesOf(league, tie.stage), { onePlayerOneMatch: league.onePlayerOneMatch ?? false });
    if (problem) fail('lineup_invalid', 'This lineup cannot be submitted', problem.matchId, { reason: problem.code, ...(problem.playerId ? { playerId: problem.playerId } : {}) });
    const trumpMatchId = input.trumpMatchId ?? null;
    if (trumpMatchId !== null) {
      const spec = league.tieMatches.find((m) => m.id === trumpMatchId);
      if (!league.points?.trump) fail('lineup_invalid', 'This league plays no trump match', 'trumpMatchId', { reason: 'trump' });
      if (!spec || spec.players !== 2) fail('lineup_invalid', 'The trump must be one of the doubles matches', 'trumpMatchId', { reason: 'trump' });
    }
    const lineup = LineupSchema.parse({ tieId: tie.id, teamId: team.id, picks: input.picks, submittedAt: ctx.at, submittedBy: ctx.session?.userId, rejectedAt: null, rejectedReason: null, approvedAt: null, approvedBy: null, clearedMatchIds: [], trumpMatchId });
    db.lineups = [...db.lineups.filter((l) => !(l.tieId === tie.id && l.teamId === team.id)), lineup];
    audit(ctx, 'lineup_submit', { tournamentId: tie.tournamentId, tieId: tie.id, teamId: team.id });
    // Only this team's channel hears of it: nothing reaches the other team before the start.
    emit(ctx, channels.team(team.id), { type: 'lineup', teamId: team.id, tieId: tie.id, standing: 'submitted' });
    emitReviews(ctx);
    return lineup;
  },

  rejectLineup: (input, ctx) => {
    const tie = tieOf(ctx.db, input.tieId);
    const lineup = need(lineupOf(ctx, tie.id, input.teamId), 'lineup');
    if (windowOf(ctx, tie).state !== 'open') fail('window_closed', 'A lineup can be sent back only while its window is open');
    lineup.rejectedAt = ctx.at;
    lineup.rejectedReason = input.reason;
    lineup.approvedAt = null;
    lineup.approvedBy = null;
    audit(ctx, 'lineup_reject', { tournamentId: tie.tournamentId, tieId: tie.id, teamId: lineup.teamId, reason: input.reason });
    alertUsers(ctx, [ownerOf(ctx.db, lineup.teamId)], { audience: 'owner', tournamentId: tie.tournamentId, body: { kind: 'lineup_rejected', tieId: tie.id, reason: input.reason }, link: { type: 'tie', tieId: tie.id } });
    emit(ctx, channels.team(lineup.teamId), { type: 'lineup', teamId: lineup.teamId, tieId: tie.id, standing: 'submitted' });
    emitReviews(ctx);
    return lineup;
  },

  approveLineup: (input, ctx) => {
    const tie = tieOf(ctx.db, input.tieId);
    const lineup = need(lineupOf(ctx, tie.id, input.teamId), 'lineup');
    if (lineup.approvedAt !== null) return lineup;
    if (windowOf(ctx, tie).state === 'closed') fail('window_closed', 'The tie has started: its lineup stands as it is');
    if (lineup.rejectedAt !== null) fail('lineup_invalid', 'This lineup was sent back: the owner submits it again first', undefined, { reason: 'rejected' });
    if (lineup.clearedMatchIds.length > 0) fail('lineup_invalid', 'A picked player left the squad: the owner submits the lineup again first', lineup.clearedMatchIds[0], { reason: 'player_removed' });
    lineup.approvedAt = ctx.at;
    lineup.approvedBy = ctx.session?.userId ?? null;
    audit(ctx, 'lineup_approve', { tournamentId: tie.tournamentId, tieId: tie.id, teamId: lineup.teamId });
    emit(ctx, channels.team(lineup.teamId), { type: 'lineup', teamId: lineup.teamId, tieId: tie.id, standing: 'submitted' });
    emitReviews(ctx);
    return lineup;
  },

  getTable: (input, ctx) => {
    const { tournament, league } = leagueOf(ctx, input.tournamentId);
    const withTeams = (rows: ReturnType<typeof leagueTable>) =>
      rows.flatMap((row) => {
        const team = teamRef(ctx.db, row.id);
        return team ? [{ ...row, team }] : [];
      });
    const perGroup = (league.groupCount ?? 1) > 1 && league.tableMode !== 'combined';
    const points = league.points;
    return {
      tournamentId: tournament.id,
      playoffTeamCount: league.playoffTeamCount,
      pointsPerWin: tournament.format.pointsPerWin,
      tieBreakOrder: league.tieBreaks === 'matches_points' ? MATCHES_POINTS_ORDER : TIE_BREAK_ORDER,
      rows: withTeams(leagueTable(ctx.db, tournament)),
      ...(league.playoffPlan === 'second_groups' ? { secondGroups: secondGroupTables(ctx.db, tournament).map((g) => ({ cup: g.cup, group: g.group, rows: withTeams(g.rows) })) } : {}),
      groups: perGroup ? leagueGroupTables(ctx.db, tournament).map((g) => ({ group: g.group, rows: withTeams(g.rows) })) : [],
      zones: league.playoffPlan ? playoffZones(league.playoffPlan, league.playoffTeamCount) : league.playoffTeamCount >= 2 ? [{ cup: 'main' as const, from: 1, to: league.playoffTeamCount }] : [],
      ...(points
        ? { points: { basis: points.basis, tieWin: points.tieWin, tieDraw: points.tieDraw, matchWin: points.matchWin, closeLoss: points.closeLoss, closeMargin: points.closeMargin, sweepBonus: points.sweepBonus, trump: points.trump } }
        : {}),
    };
  },
};
