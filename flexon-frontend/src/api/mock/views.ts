/**
 * What read methods return: the stored rows plus everything that is derived (score, places, entry state,
 * progress, windows). Every number here comes from an engine in `src/lib`; nothing is worked out twice.
 */
import type { z } from 'zod';

import type {
  Category,
  CategoryViewSchema,
  Entry,
  EntryViewSchema,
  IneligibleReason,
  Match,
  MatchEvent,
  MatchState,
  MatchViewSchema,
  Player,
  PlayerViewSchema,
  RefereeConnectionSchema,
  Side,
  Team,
  TeamRef,
  TeamViewSchema,
  Tie,
  TieViewSchema,
  Tournament,
  TournamentActionSchema,
  TournamentViewSchema,
} from '../../contract';
import { leagueTiers } from '../../contract/tournament';
import type { MatchResult, PlaceEntry } from '../../contract/rules';
import { entryOffer, entryPhase, places, tournamentProgress, waitlist } from '../../lib/entries';
import { pairName } from '../../lib/format';
import { feeAt, teamFeeState } from '../../lib/money';
import { replay } from '../../lib/scoring';
import { tieResult } from '../../lib/standings';
import { forfeitState, walkoverState, windowState } from '../../lib/window';

import { type Ctx, categoryOf, formOf, isOnCourt, isOrganiser, logOf, notStarted, ownsTeam, playerName } from './ctx';
import type { Db } from './db';
import { captainKeyOf, isInviteOnly, keyOpens } from './domain/invite';
import { mediaRefById, photoUrlOf } from './domain/media';
import { bountiesWon } from './domain/second-chance';
import { daysBetween, venueDate } from './time';

type In<S extends z.ZodType> = z.input<S>;

// ---------- score ----------

const replays = new WeakMap<readonly MatchEvent[], { firstServer: Side; state: MatchState }>();
/** The score of a match: the replay of its log (SYS-015). Kept by log, because a log is replaced, never changed. */
export function scoreOf(db: Db, match: Match): MatchState {
  const log = logOf(db, match.id);
  const known = replays.get(log);
  if (known && known.firstServer === match.firstServer) return known.state;
  const state = replay(log, match.rules, { firstServer: match.firstServer }).final;
  replays.set(log, { firstServer: match.firstServer, state });
  return state;
}

// ---------- names ----------

export const playerRef = (db: Db, id: string) => {
  const player = db.players.find((p) => p.id === id);
  return { id, name: player?.name ?? id, photoUrl: photoUrlOf(db, player?.photoUrl ?? null) };
};
export const teamRef = (db: Db, teamId: string | null): TeamRef | null => {
  const team = db.teams.find((t) => t.id === teamId);
  return team ? { id: team.id, name: team.name, crest: team.crest } : null;
};
/** "Sen / Mehta", or the team's name for a league entry. */
export const entryName = (db: Db, entry: Entry): string =>
  entry.teamId ? (db.teams.find((t) => t.id === entry.teamId)?.name ?? 'Team') : pairName(entry.playerIds.map((id) => playerName(db, id)));
export const entryNameById = (db: Db, entryId: string | null): string | null => {
  const entry = db.entries.find((e) => e.id === entryId);
  return entry ? entryName(db, entry) : null;
};

// ---------- entries and places ----------

/** Full years on `day` (`YYYY-MM-DD`; the IPA cut-off is 1 January, G-22), from a `YYYY-MM-DD` birth date. */
const ageOn = (dateOfBirth: string, day: string): number => Number(day.slice(0, 4)) - Number(dateOfBirth.slice(0, 4)) - (dateOfBirth.slice(5) <= day.slice(5) ? 0 : 1);

/**
 * Why these players may not enter the category together, or null: gender (C-16: a mixed pair is one man and
 * one woman), the rating ceiling for the higher-rated player (15.A.3.b) and the age group by date of birth on
 * 1 January of the year the tournament starts (15.A.3.c, 15.A.4). One player alone is checked as far as one can be.
 */
export function ineligibility(db: Db, categoryId: string, playerIds: readonly string[], startsOn?: string): IneligibleReason | null {
  const { tournament, category } = categoryOf(db, categoryId);
  const players = playerIds.map((id) => db.players.find((p) => p.id === id));
  const genders = players.map((p) => p?.gender);
  if (category.eligibility === 'men' && genders.some((g) => g !== 'M')) return 'men_only';
  if (category.eligibility === 'women' && genders.some((g) => g !== 'F')) return 'women_only';
  if (category.eligibility === 'mixed' && genders.length === 2 && genders[0] === genders[1]) return 'mixed_needs_man_and_woman';
  // Production: a DUPR limit is checked by the organiser (FLEXON holds no DUPR ratings), never by the Flexon rating.
  const byFlexon = category.ratingSource !== 'dupr';
  if (byFlexon && category.ratingFloor != null && Math.min(...players.map((p) => p?.rating ?? 0)) < category.ratingFloor) return 'rating_below_floor';
  if (byFlexon && category.ratingCeiling != null && Math.max(...players.map((p) => p?.rating ?? 0)) > category.ratingCeiling) return 'rating_above_ceiling';
  const group = category.ageGroup;
  const day = category.ageOn ?? `${(startsOn ?? tournament.startsOn).slice(0, 4)}-01-01`;
  if (category.pairAge != null) {
    const ages = playerIds.map((id) => db.contacts.find((c) => c.playerId === id)?.dateOfBirth);
    if (ages.some((born) => !born)) return 'date_of_birth_missing';
    // One partner this age or over, the other under it; a player alone always can be one of the two.
    if (ages.length === 2 && ages.filter((born) => ageOn(born ?? day, day) >= (category.pairAge ?? 0)).length !== 1) return 'pair_age_split';
  }
  if (group) {
    for (const id of playerIds) {
      const born = db.contacts.find((c) => c.playerId === id)?.dateOfBirth;
      if (!born) return 'date_of_birth_missing';
      const age = ageOn(born, day);
      if (group.minAge !== null && age < group.minAge) return 'age_below_minimum';
      if (group.maxAge !== null && age > group.maxAge) return 'age_above_maximum';
    }
  }
  return null;
}

/** The flag the clock sets when an entry's partner hold ends (D-18). */
export const holdEndedFlag = (entryId: string) => `hold-ended:${entryId}`;
/** A waitlisted entry whose partner hold ended and whose partner has still not confirmed (D-18). */
export const isHoldEnded = (db: Db, entry: Entry): boolean =>
  entry.status === 'waitlist' && db.runtime.flags[holdEndedFlag(entry.id)] === true && entry.partnerInvite?.confirmedAt === null;

/** The entries the places engine counts: an unpaid entry holds no place (open point 2). */
export const placeEntries = (db: Db, tournamentId: string): PlaceEntry[] =>
  db.entries.flatMap((e) => (e.tournamentId === tournamentId && e.status !== 'pending_payment' ? [{ id: e.id, categoryId: e.categoryId, status: e.status, paidAt: e.paidAt, createdAt: e.createdAt, isComplete: !isHoldEnded(db, e) }] : []));
export const limitOf = (category: Category) => ({ id: category.id, max: category.maxEntries });

export function phaseOf(ctx: Ctx, tournamentId: string) {
  const { controls } = formOf(ctx.db, tournamentId);
  return entryPhase(ctx.at, { opensAt: controls.opensAt, closesAt: controls.closesAt, closedByHand: controls.closedByOrganiserAt !== null });
}

/** ORG-070: a check-in counts on the venue day it was made. */
export function isCheckedIn(ctx: Ctx, entry: Pick<Entry, 'checkedInAt' | 'tournamentId'> | undefined): boolean {
  if (!entry?.checkedInAt) return false;
  const zone = ctx.db.tournaments.find((t) => t.id === entry.tournamentId)?.venue.timeZone ?? ctx.db.anchor.timeZone;
  return venueDate(entry.checkedInAt, zone) === venueDate(ctx.now, zone);
}

export function entryView(ctx: Ctx, entry: Entry): In<typeof EntryViewSchema> {
  const { db } = ctx;
  const { tournament, category } = categoryOf(db, entry.categoryId);
  const position = entry.status === 'waitlist' ? waitlist(placeEntries(db, tournament.id), category.id).findIndex((e) => e.id === entry.id) + 1 : 0;
  return {
    ...entry,
    players: entry.playerIds.map((id) => playerRef(db, id)),
    teamName: db.teams.find((t) => t.id === entry.teamId)?.name ?? null,
    tournamentName: tournament.name,
    categoryName: category.name,
    feePaise: feeAt(category, entry.createdAt),
    waitlistPosition: position > 0 ? position : null,
    tournamentStatus: tournament.status,
    mobiles: entry.playerIds.map((id) => (isOrganiser(ctx) ? (db.contacts.find((c) => c.playerId === id)?.mobile ?? null) : null)),
    isCheckedIn: isCheckedIn(ctx, entry),
  };
}

// ---------- matches ----------

export const followsOf = (ctx: Ctx) => ctx.db.follows.find((f) => f.userId === ctx.session?.userId);
export function isMatchFollowed(ctx: Ctx, match: Match): boolean {
  const follows = followsOf(ctx);
  if (!follows) return false;
  return (
    follows.matchIds.includes(match.id) ||
    follows.tournaments.some((t) => t.tournamentId === match.tournamentId && (t.categories === 'all' || t.categories.includes(match.categoryId)))
  );
}

export function matchView(ctx: Ctx, match: Match): In<typeof MatchViewSchema> {
  const { db } = ctx;
  const { tournament, category } = categoryOf(db, match.categoryId);
  const tie = db.ties.find((t) => t.id === match.tieId);
  const [teamA, teamB] = [teamRef(db, tie?.teamAId ?? null), teamRef(db, tie?.teamBId ?? null)];
  const court = db.courts.find((c) => c.number === match.court);
  const name = (side: Match['sides'][number]) => (side.playerIds.length > 0 ? pairName(side.playerIds.map((id) => playerName(db, id))) : entryNameById(db, side.entryId));
  return {
    ...match,
    tournamentName: tournament.name,
    categoryName: category.name,
    players: [match.sides[0].playerIds.map((id) => playerRef(db, id)), match.sides[1].playerIds.map((id) => playerRef(db, id))],
    sideNames: [name(match.sides[0]), name(match.sides[1])],
    teams: teamA && teamB ? [teamA, teamB] : null,
    score: scoreOf(db, match),
    eventCount: logOf(db, match.id).length,
    plannedMinutes: tournament.format.matchMinutes,
    refereeName: court?.refereeName ?? null,
    streamUrl: court?.streamUrl ?? null,
    walkover: notStarted(match) ? walkoverState(ctx.at, match.calledAt ?? match.scheduledAt, { afterMinutes: tournament.format.walkoverAfterMinutes }) : null,
    forfeit: lateArrivalOf(ctx, match),
    isFollowed: isMatchFollowed(ctx, match),
    checkIn: [isCheckedIn(ctx, db.entries.find((e) => e.id === match.sides[0].entryId)), isCheckedIn(ctx, db.entries.find((e) => e.id === match.sides[1].entryId))],
  };
}

/** D-22: the late-arrival clock of a called match, moved by the organiser's extension (16.M); null otherwise. */
export const lateArrivalOf = (ctx: Ctx, match: Match) =>
  match.status === 'called' && match.calledAt ? forfeitState(ctx.at, match.calledAt, match.rules, { extendedMinutes: match.callExtendedMinutes }) : null;

/** Live (or suspended) first, then by time (the Matches list, research 4.5). */
export const byLiveThenTime = (a: Match, b: Match): number =>
  Number(isOnCourt(b)) - Number(isOnCourt(a)) || Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt) || (a.id < b.id ? -1 : 1);

// ---------- courts ----------

/** Three missed heartbeats and a scoring device reads offline. */
export const HEARTBEAT_MS = 5000;
export function refereeConnection(ctx: Ctx, court: number): In<typeof RefereeConnectionSchema> {
  const seen = ctx.db.presence.find((p) => p.court === court);
  if (!seen) return { state: 'never', lastSeenAt: null, queuedCount: 0 };
  return { state: ctx.now - Date.parse(seen.lastSeenAt) > 3 * HEARTBEAT_MS ? 'offline' : 'online', lastSeenAt: seen.lastSeenAt, queuedCount: seen.queuedCount };
}

// ---------- league ----------

export const windowOf = (ctx: Ctx, tie: Tie) =>
  windowState(ctx.at, tie.startsAt, { openMinutes: ctx.db.tournaments.find((t) => t.id === tie.tournamentId)?.league?.lineupWindowMinutes ?? 30 });

export const resultsOfTie = (db: Db, tie: Tie): MatchResult[] => tie.matchIds.flatMap((id) => db.matches.find((m) => m.id === id)?.result ?? []);

export function tieView(ctx: Ctx, tie: Tie): In<typeof TieViewSchema> {
  const results = resultsOfTie(ctx.db, tie);
  return {
    ...tie,
    teamA: teamRef(ctx.db, tie.teamAId),
    teamB: teamRef(ctx.db, tie.teamBId),
    window: windowOf(ctx, tie),
    result: results.length > 0 ? tieResult(results) : null,
  };
}

export const tiesOfTeam = (db: Db, teamId: string): Tie[] =>
  db.ties.filter((t) => t.teamAId === teamId || t.teamBId === teamId).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
/** The tie a team plays next: the first one that is not over. */
export const nextTieOf = (db: Db, teamId: string): Tie | null => tiesOfTeam(db, teamId).find((t) => t.status !== 'completed') ?? null;

export const isEntryPaid = (db: Db, entry: Entry | undefined): boolean => {
  const payment = db.payments.find((p) => p.id === entry?.paymentId);
  return payment !== undefined && payment.status !== 'refunded';
};

export function teamView(ctx: Ctx, team: Team): In<typeof TeamViewSchema> {
  const { db } = ctx;
  const tournament = db.tournaments.find((t) => t.id === team.tournamentId);
  const mayReadContacts = isOrganiser(ctx) || ownsTeam(ctx, team.id);
  const next = nextTieOf(db, team.id);
  const picked = Object.values(db.lineups.find((l) => l.tieId === next?.id && l.teamId === team.id)?.picks ?? {}).flat();
  const mobileOf = (playerId: string) => db.contacts.find((c) => c.playerId === playerId)?.mobile ?? null;
  const first = tiesOfTeam(db, team.id)[0];
  const collectsFee = db.forms.find((f) => f.tournamentId === team.tournamentId)?.form.controls.collectsFee ?? false;
  return {
    ...team,
    owner: team.owner ? { ...team.owner, mobile: mayReadContacts ? team.owner.mobile : null } : null,
    squad: team.squad.map((member) => {
      const player = db.players.find((p) => p.id === member.playerId);
      return {
        ...member,
        name: player?.name ?? member.playerId,
        photoUrl: photoUrlOf(db, player?.photoUrl ?? null),
        mobile: mayReadContacts ? mobileOf(member.playerId) : null,
        isInNextLineup: picked.includes(member.playerId),
      };
    }),
    squadMin: tournament?.league?.squadMin ?? 0,
    squadMax: tournament?.league?.squadMax ?? 0,
    feeState: collectsFee ? teamFeeState(isEntryPaid(db, db.entries.find((e) => e.id === team.entryId)), ctx.at, first?.startsAt ?? null) : null,
    squadIssues: squadIssues(team, tournament?.league?.squadRules),
    group: db.ties.find((t) => t.stage === 'round_robin' && (t.teamAId === team.id || t.teamBId === team.id) && t.group !== undefined && t.group !== null)?.group ?? null,
  };
}

/** Production: what a squad lacks against the league's squad rules, counting confirmed players only. */
export function squadIssues(team: Team, rules: NonNullable<Tournament['league']>['squadRules'] | undefined): NonNullable<In<typeof TeamViewSchema>['squadIssues']> {
  if (!rules) return [];
  const confirmed = team.squad.filter((m) => m.inviteStatus === 'confirmed');
  const issues: NonNullable<In<typeof TeamViewSchema>['squadIssues']> = [];
  const check = (code: 'men' | 'women' | 'veterans', need: number, have: number) => {
    if (need > have) issues.push({ code, tier: null, need, have });
  };
  check('men', rules.minMen ?? 0, confirmed.filter((m) => m.playsIn === 'mens').length);
  check('women', rules.minWomen ?? 0, confirmed.filter((m) => m.playsIn === 'womens').length);
  check('veterans', rules.minVeterans ?? 0, confirmed.filter((m) => m.isVeteran).length);
  for (const { id: tier, need } of leagueTiers(rules)) {
    const have = confirmed.filter((m) => m.tier === tier).length;
    if (need !== have) issues.push({ code: 'tier', tier, need, have });
  }
  return issues;
}

// ---------- players ----------

/** A player's finished matches, newest first, each with the side they were on. */
export function resultsOf(db: Db, playerId: string): { match: Match; side: Side }[] {
  return db.matches
    .flatMap((match) => {
      if (!match.result) return [];
      const side: Side | null = match.sides[0].playerIds.some((id) => id === playerId) ? 0 : match.sides[1].playerIds.some((id) => id === playerId) ? 1 : null;
      return side === null ? [] : [{ match, side }];
    })
    .sort((a, b) => Date.parse(b.match.completedAt ?? b.match.scheduledAt) - Date.parse(a.match.completedAt ?? a.match.scheduledAt));
}

export function playerView(db: Db, player: Player): In<typeof PlayerViewSchema> {
  return {
    ...player,
    photoUrl: photoUrlOf(db, player.photoUrl),
    form: resultsOf(db, player.id)
      .slice(0, 5)
      .map(({ match, side }) => (match.result?.winner === side ? 'W' : 'L')),
    liveMatchId: db.matches.find((m) => isOnCourt(m) && m.sides.some((s) => s.playerIds.includes(player.id)))?.id ?? null,
  };
}

// ---------- tournaments ----------

const DISCIPLINE_TYPE = { singles: 'singles', doubles: 'doubles', mixed: 'doubles', team: 'league' } as const;
// A league's player registration is not a draw of its own: the league is one type.
export const disciplinesOf = (tournament: Tournament) =>
  tournament.type === 'league' ? ['league' as const] : [...new Set(tournament.categories.map((c) => DISCIPLINE_TYPE[c.discipline]))];

/** Step four is done when every offered category that has entries has a confirmed draw; a league, when its ties exist. */
export function isDrawDone(db: Db, tournament: Tournament): boolean {
  if (tournament.type === 'league') return db.ties.some((t) => t.tournamentId === tournament.id);
  const confirmed = (categoryId: string) => db.draws.some((d) => d.categoryId === categoryId && d.status === 'confirmed');
  const withEntries = tournament.categories.filter((c) => c.isOffered && db.entries.some((e) => e.categoryId === c.id && e.status === 'confirmed'));
  return withEntries.length > 0 && withEntries.every((c) => confirmed(c.id));
}

function actionOf(ctx: Ctx, tournament: Tournament, categories: In<typeof CategoryViewSchema>[], left: number): In<typeof TournamentActionSchema> {
  const { db, session } = ctx;
  const { controls } = formOf(db, tournament.id);
  if (session?.role === 'player' && session.playerId) {
    const me = session.playerId;
    const next = db.matches
      .filter((m) => m.tournamentId === tournament.id && m.status !== 'completed' && m.sides.some((s) => s.playerIds.includes(me)))
      .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))[0];
    if (next) {
      const other = next.sides[0].playerIds.includes(me) ? next.sides[1] : next.sides[0];
      return { kind: 'your_next_match', matchId: next.id, round: next.round, scheduledAt: next.scheduledAt, court: next.court, opponentNames: other.playerIds.map((id) => playerName(db, id)) };
    }
    const mine = db.entries
      .filter((e) => e.tournamentId === tournament.id && !['withdrawn', 'rejected'].includes(e.status) && (e.createdBy === session.userId || e.playerIds.includes(me)))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
    if (mine) return { kind: 'your_entry', entryId: mine.id, status: mine.status };
  }
  const phase = phaseOf(ctx, tournament.id);
  if (phase === 'not_open') return { kind: 'not_open', opensAt: controls.opensAt };
  const offers = categories.filter((c) => c.isOffered);
  const offer = offers.some((c) => c.offer === 'enter') ? 'enter' : offers.some((c) => c.offer === 'waitlist') ? 'waitlist' : null;
  const cheapest = [...offers].sort((a, b) => (a.feeNowPaise ?? a.feePaise) - (b.feeNowPaise ?? b.feePaise))[0];
  if (phase !== 'open' || !offer || !cheapest) return { kind: 'none' };
  // A league's player registration is the cheapest way in: its places go with its fee.
  const placesLeft = tournament.type === 'league' ? cheapest.places.left : left;
  return { kind: 'enter', offer, feeFromPaise: cheapest.feeNowPaise ?? cheapest.feePaise, feeUnit: cheapest.feeUnit, placesLeft, closesAt: controls.closesAt };
}

/** A league's captain link with its key, for the organiser to share; null with no team category or no key yet. */
function captainLink(db: Db, tournament: Tournament): string | null {
  const team = tournament.categories.find((c) => isInviteOnly(tournament, c));
  const key = captainKeyOf(db, tournament.id);
  return team && key ? `/play/enter/${encodeURIComponent(tournament.id)}?category=${encodeURIComponent(team.id)}&key=${key}` : null;
}

/** `inviteKey`: the key of a captain link, which opens a league's team registration to whoever has it. */
export function tournamentView(ctx: Ctx, tournament: Tournament, inviteKey?: string): In<typeof TournamentViewSchema> {
  const { db } = ctx;
  const organiser = isOrganiser(ctx);
  const opened = organiser || keyOpens(db, tournament.id, inviteKey);
  const { controls } = formOf(db, tournament.id);
  const phase = phaseOf(ctx, tournament.id);
  const counted = placeEntries(db, tournament.id);
  const me = ctx.session?.role === 'player' ? ctx.session.playerId : null;
  const byCategory = places(counted, tournament.categories.map(limitOf)).byCategory;
  // A league's places are its teams; player registrations are counted in their own category.
  const total = places(counted, tournament.categories.filter((c) => c.isOffered && (tournament.type !== 'league' || c.discipline === 'team')).map(limitOf)).total;
  const categories = tournament.categories.map((category) => {
    const place = byCategory[category.id] ?? { max: category.maxEntries, taken: 0, left: category.maxEntries, waitlisted: 0, isFull: false };
    const inviteOnly = isInviteOnly(tournament, category);
    // Without the captain link, a league's team registration reads as not offered: no row, fee or Enter for it.
    const isOffered = category.isOffered && (!inviteOnly || opened);
    return {
      ...category,
      isOffered,
      isInviteOnly: inviteOnly,
      feeNowPaise: feeAt(category, ctx.now),
      places: place,
      // Nobody enters a second chance by themselves: the organiser brings its entries back.
      offer: isOffered && !category.reEntryOf && !category.isInvitational ? entryOffer(phase, place.isFull, controls.whenFull) : ('closed' as const),
      ...(category.bounties ? { bountiesWon: bountiesWon(db, tournament, category) } : {}),
      // A league's standings and bracket are its ties (C-19): they exist once the ties are made.
      hasDraw: tournament.type === 'league' ? db.ties.some((t) => t.tournamentId === tournament.id) : db.draws.some((d) => d.categoryId === category.id && d.status === 'confirmed'),
      ineligibleReason: me ? ineligibility(db, category.id, [me], tournament.startsOn) : null,
    };
  });
  const champions = tournament.champions.map((champion) => ({
    ...champion,
    categoryName: tournament.categories.find((c) => c.id === champion.categoryId)?.name ?? '',
    players: champion.playerIds.map((id) => playerRef(db, id)),
    teamName: db.teams.find((t) => t.id === champion.teamId)?.name ?? null,
  }));
  const today = venueDate(ctx.now, tournament.venue.timeZone);
  const of = daysBetween(tournament.startsOn, tournament.endsOn) + 1;
  const { coverPhotoId, galleryIds, ...stored } = tournament;
  const cheapest = categories.filter((c) => c.isOffered).sort((a, b) => a.feeNowPaise - b.feeNowPaise)[0];
  const path = encodeURIComponent(tournament.id);
  return {
    ...stored,
    coverPhoto: mediaRefById(db, coverPhotoId),
    gallery: galleryIds.flatMap((id) => mediaRefById(db, id) ?? []),
    links: { page: `/play/t/${path}`, entry: `/play/enter/${path}`, captain: organiser ? captainLink(db, tournament) : null },
    share: { name: tournament.name, startsOn: tournament.startsOn, endsOn: tournament.endsOn, venueName: tournament.venue.name, feeFromPaise: cheapest?.feeNowPaise ?? null, feeUnit: cheapest?.feeUnit ?? null },
    categories,
    champions,
    places: total,
    entryPhase: phase,
    entriesOpenAt: controls.opensAt,
    entriesCloseAt: controls.closesAt,
    disciplines: disciplinesOf(tournament),
    day: tournament.status === 'live' ? { number: Math.min(of, Math.max(1, daysBetween(tournament.startsOn, today) + 1)), of } : null,
    progress: tournamentProgress({
      published: tournament.publishedAt !== null,
      entryPhase: phase,
      drawConfirmed: isDrawDone(db, tournament),
      schedulePublished: tournament.schedulePublishedAt !== null,
      resultsPublished: tournament.resultsPublishedAt !== null,
    }),
    liveMatchCount: db.matches.filter((m) => m.tournamentId === tournament.id && m.status === 'live').length,
    isFollowed: followsOf(ctx)?.tournaments.some((t) => t.tournamentId === tournament.id) ?? false,
    action: actionOf(ctx, tournament, categories, total.left),
  };
}
