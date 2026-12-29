/** The schedule: a draft from the confirmed draws, editable, then published as matches (SYS-019, D-C10). */
import type { z } from 'zod';

import { type Category, type DraftSlotSchema, MatchSchema, type MatchSide, type Round, ScheduleDraftSchema, type Tournament, channels } from '../../../contract';
import type { ScheduleFixture } from '../../../contract/rules';
import { groupFixtures } from '../../../lib/draw';
import { buildSchedule, findClashes, moveSlot } from '../../../lib/schedule';
import { type Ctx, alertUsers, audit, emit, fail, need, ownerOf, tournamentFollowers, tournamentOf, usersOfEntry } from '../ctx';
import { allMatches, bracketOf, drawOf, roundOfSlot, rulesOfMatch, stageOf, syncBracket } from '../domain/tables';
import { addDays, daysBetween, iso, venueInstant } from '../time';
import { entryNameById, isDrawDone } from '../views';

import type { Handlers } from './types';

/** Play ends at 9 PM at the venue unless the organiser typed another time (`format.dayEndsAt`). */
const DAY_END = '21:00';

type Draft = z.input<typeof ScheduleDraftSchema>;
type Slot = z.input<typeof DraftSlotSchema>;

interface Fixture extends ScheduleFixture {
  category: Category;
  round: Round;
  /** Order key: group rounds of every category first, then each knockout round. */
  stage: number;
  sides: [MatchSide, MatchSide];
  bracketMatchId: string | null;
  rules: Category['rules'];
}

/** A category's own session as two instants: its day (or any), from and until its times. */
function sessionOf(tournament: Tournament, category: Category): Pick<ScheduleFixture, 'notBefore' | 'notAfter'> {
  const zone = tournament.venue.timeZone;
  const day = category.playsOn ?? (category.startsAt || category.endsAt ? tournament.startsOn : null);
  if (!day) return {};
  return {
    notBefore: iso(venueInstant(day, category.startsAt ?? tournament.format.firstMatchTime, zone)),
    notAfter: iso(venueInstant(day, category.endsAt ?? dayEndOf(tournament), zone)),
  };
}
/** The latest a day's play goes on: the tournament's day end, or a category's session when that is later. */
const dayEndOf = (tournament: Tournament): string => tournament.format.dayEndsAt ?? DAY_END;

/** Every match of the tournament as the draws define it: group fixtures, then the knockout that follows. */
function fixturesOf(ctx: Ctx, tournament: Tournament): Fixture[] {
  const { db } = ctx;
  const playersOf = (entryId: string | null) => db.entries.find((e) => e.id === entryId)?.playerIds ?? [];
  const side = (entryId: string | null, source: MatchSide['source']): MatchSide => {
    const entry = db.entries.find((e) => e.id === entryId);
    return { entryId: entry?.id ?? null, playerIds: entry ? [...entry.playerIds] : [], source };
  };
  const fixtures: Fixture[] = [];
  for (const category of tournament.categories) {
    const draw = drawOf(db, category.id);
    if (!draw || draw.status !== 'confirmed') continue;
    const id = (key: string) => `${category.id}:${key}`;
    const stage = stageOf(tournament, category);
    // A round-by-round format's matches are made a round at a time (draw.nextRound), not here.
    if (stage === 'rounds') continue;
    const groups = stage === 'ko' ? [] : groupFixtures(draw.groups);
    const session = sessionOf(tournament, category);
    const bracket = bracketOf(db, tournament, category);
    for (const fixture of groups) {
      const [a, b] = fixture.sides;
      fixtures.push({ id: id(fixture.id), participants: [a, b, ...playersOf(a), ...playersOf(b)], after: [], category, round: { kind: 'group', group: fixture.group, number: null }, stage: fixture.round, sides: [side(a, null), side(b, null)], bracketMatchId: null, rules: rulesOfMatch(category, bracket, { round: { kind: 'group' }, bracketMatchId: null }), ...session });
    }
    for (const slot of allMatches(bracket)) {
      // A bye is not played: the entry opposite the empty slot is through.
      if (slot.slots.some((s) => s.bye)) continue;
      const feeders = slot.slots.flatMap((s) => (s.source.type === 'winner' || s.source.type === 'loser' ? [id(s.source.matchId)] : []));
      const [a, b] = [slot.slots[0], slot.slots[1]];
      fixtures.push({
        id: id(slot.id),
        participants: [a.entryId, b.entryId].flatMap((entryId) => (entryId ? [entryId, ...playersOf(entryId)] : [])),
        // A knockout match waits for what feeds it: its group stage, or the two matches before it.
        after: slot.round === 1 ? groups.map((g) => id(g.id)) : feeders,
        category,
        round: roundOfSlot(slot.round, bracket.rounds.length, slot.index),
        stage: 1000 + slot.round,
        sides: [side(a.entryId, a.source), side(b.entryId, b.source)],
        bracketMatchId: slot.id,
        rules: rulesOfMatch(category, bracket, { round: { kind: 'knockout' }, bracketMatchId: slot.id }),
        ...session,
      });
    }
  }
  return fixtures.sort((x, y) => x.stage - y.stage);
}

const daysOf = (tournament: Tournament, firstMatchTime: string) =>
  Array.from({ length: daysBetween(tournament.startsOn, tournament.endsOn) + 1 }, (_, i) => {
    const date = addDays(tournament.startsOn, i);
    const zone = tournament.venue.timeZone;
    // A category's session may start before the first match time or run past the day's end.
    const sessions = tournament.categories.filter((c) => c.isOffered && (c.playsOn ?? tournament.startsOn) === date);
    const from = [firstMatchTime, ...sessions.flatMap((c) => c.startsAt ?? [])].sort()[0] ?? firstMatchTime;
    const until = [dayEndOf(tournament), ...sessions.flatMap((c) => c.endsAt ?? [])].sort().at(-1) ?? DAY_END;
    return {
      startsAt: iso(venueInstant(date, from, zone)),
      endsAt: iso(venueInstant(date, until, zone)),
      ...(from !== firstMatchTime ? { openFrom: iso(venueInstant(date, firstMatchTime, zone)) } : {}),
      ...(until !== dayEndOf(tournament) ? { openUntil: iso(venueInstant(date, dayEndOf(tournament), zone)) } : {}),
    };
  });

/** A fixture as a match on a court. */
const matchOf = (tournament: Tournament, fixture: Fixture, number: number, court: number, startsAt: string) =>
  MatchSchema.parse({
    id: `${tournament.id}-m${String(number).padStart(3, '0')}`,
    tournamentId: tournament.id,
    categoryId: fixture.category.id,
    tieId: null,
    tieMatchId: null,
    round: fixture.round,
    bracketMatchId: fixture.bracketMatchId,
    court,
    scheduledAt: startsAt,
    status: 'scheduled',
    sides: fixture.sides,
    rules: fixture.rules,
    firstServer: 0,
    calledAt: null,
    startedAt: null,
    completedAt: null,
    result: null,
    movedFrom: null,
    corrections: [],
  });

/**
 * Production: puts the matches of a category made while the tournament is on (a second chance) on the first free court
 * from now, inside the playing hours when they fit, each after the matches that feed it. Returns how many.
 */
export function placeCategory(ctx: Ctx, tournament: Tournament, category: Category): number {
  const { db } = ctx;
  const step = 5 * 60_000;
  const length = tournament.format.matchMinutes * 60_000;
  const busy = db.matches
    .filter((m) => m.tournamentId === tournament.id && m.status !== 'completed')
    .map((m) => ({ court: m.court, from: Date.parse(m.scheduledAt), people: m.sides.flatMap((s) => s.playerIds as string[]) }));
  const days = daysOf(tournament, tournament.format.firstMatchTime).map((d) => [Date.parse(d.startsAt), Date.parse(d.endsAt)] as const);
  const first = Math.ceil(Math.max(ctx.now, days[0]?.[0] ?? 0) / step) * step;
  const endOf = new Map<string, number>();
  const fixtures = fixturesOf(ctx, tournament).filter((f) => f.category.id === category.id);
  let number = db.matches.filter((m) => m.tournamentId === tournament.id).length;
  for (const fixture of fixtures) {
    const people = fixture.sides.flatMap((s) => s.playerIds as string[]);
    const from = Math.max(first, ...(fixture.after ?? []).map((id) => endOf.get(id) ?? first));
    const freeCourt = (at: number) => {
      const same = busy.filter((b) => b.from < at + length && at < b.from + length);
      if (same.some((b) => b.people.some((p) => people.includes(p)))) return null;
      return Array.from({ length: Math.max(1, tournament.courtCount) }, (_, i) => i + 1).find((court) => !same.some((b) => b.court === court)) ?? null;
    };
    const search = (allowed: (at: number) => boolean) => {
      for (let at = from; at < from + 7 * 24 * 3_600_000; at += step) {
        const court = allowed(at) ? freeCourt(at) : null;
        if (court !== null) return { at, court };
      }
      return null;
    };
    const place = search((at) => days.some(([a, z]) => at >= a && at + length <= z)) ?? search(() => true) ?? { at: from, court: 1 };
    db.matches.push(matchOf(tournament, fixture, (number += 1), place.court, iso(place.at)));
    busy.push({ court: place.court, from: place.at, people });
    endOf.set(fixture.id, place.at + length);
  }
  syncBracket(ctx, category.id);
  return fixtures.length;
}

/** The clashes that stop a schedule from being published: a court or a person in two places at once. */
const blocking = (draft: Draft) => findClashes(draft.slots, { minRestMinutes: draft.minRestMinutes }).find((c) => c.type === 'court' || c.type === 'participant');

export const schedule: Handlers<'schedule'> = {
  getDraft: (input, ctx) => ctx.db.runtime.scheduleDrafts[tournamentOf(ctx.db, input.tournamentId).id] ?? null,

  build: (input, ctx) => {
    const { db } = ctx;
    const tournament = tournamentOf(db, input.tournamentId);
    if (tournament.type === 'league') fail('invalid_state', "A league's schedule is its ties");
    if (tournament.schedulePublishedAt !== null) fail('invalid_state', 'The schedule is already published: move matches one by one');
    if (!isDrawDone(db, tournament)) fail('invalid_state', 'Confirm the draw of every category first');
    const fixtures = fixturesOf(ctx, tournament);
    // G-14: the tournament's format sets the rest for a build that does not say (0 to 60 minutes; 10 when neither does).
    const minRestMinutes = input.minRestMinutes ?? tournament.format.minRestMinutes ?? 10;
    const built = buildSchedule(fixtures, { days: daysOf(tournament, input.firstMatchTime), matchMinutes: input.matchMinutes, courts: tournament.courtCount, minRestMinutes });
    const slots = built.slots.flatMap((slot): Slot[] => {
      const fixture = fixtures.find((f) => f.id === slot.fixtureId);
      return fixture ? [{ ...slot, categoryId: fixture.category.id, round: fixture.round, sideNames: [entryNameById(db, fixture.sides[0].entryId), entryNameById(db, fixture.sides[1].entryId)] }] : [];
    });
    const draft: Draft = { tournamentId: tournament.id, status: 'draft', firstMatchTime: input.firstMatchTime, matchMinutes: input.matchMinutes, minRestMinutes, slots, unscheduled: built.unscheduled, clashes: findClashes(slots, { minRestMinutes }) };
    db.runtime.scheduleDrafts[tournament.id] = ScheduleDraftSchema.parse(draft);
    return draft;
  },

  moveSlot: (input, ctx) => {
    const draft = ctx.db.runtime.scheduleDrafts[tournamentOf(ctx.db, input.tournamentId).id] ?? fail('invalid_state', 'Build the schedule first');
    const slot = need(draft.slots.find((s) => s.fixtureId === input.fixtureId), `match ${input.fixtureId} in the draft`);
    // D-E07: the move is always made; the clashes it causes are reported, never refused.
    const moved = moveSlot(draft.slots, slot.fixtureId, { startsAt: input.startsAt, court: input.court }, { minRestMinutes: draft.minRestMinutes }).slots.find((s) => s.fixtureId === slot.fixtureId);
    if (moved) Object.assign(slot, { court: moved.court, startsAt: moved.startsAt, endsAt: moved.endsAt });
    draft.clashes = findClashes(draft.slots, { minRestMinutes: draft.minRestMinutes });
    return draft;
  },

  publish: (input, ctx) => {
    const { db } = ctx;
    const tournament = tournamentOf(db, input.tournamentId);
    const published = () => ({ tournamentId: tournament.id, matchCount: db.matches.filter((m) => m.tournamentId === tournament.id).length, publishedAt: tournament.schedulePublishedAt ?? ctx.at });
    const draft = db.runtime.scheduleDrafts[tournament.id];
    if (tournament.schedulePublishedAt !== null && !draft) return published();
    if (tournament.type === 'league') {
      if (!db.ties.some((t) => t.tournamentId === tournament.id)) fail('invalid_state', 'Make the ties first');
    } else {
      if (!draft) fail('invalid_state', 'Build the schedule first');
      if (draft.unscheduled.length > 0) fail('invalid_state', `${draft.unscheduled.length} matches do not fit the tournament's days`, undefined, { unscheduled: draft.unscheduled.length });
      const clash = blocking(draft);
      if (clash) fail('schedule_clash', 'The draft has a court or a player in two places at once', undefined, { matchId: clash.fixtureIds[1], reason: clash.type === 'court' ? 'court' : 'player' });
      const fixtures = fixturesOf(ctx, tournament);
      let number = db.matches.filter((m) => m.tournamentId === tournament.id).length;
      for (const slot of [...draft.slots].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.court - b.court)) {
        const fixture = need(fixtures.find((f) => f.id === slot.fixtureId), `match ${slot.fixtureId}`);
        db.matches.push(matchOf(tournament, fixture, (number += 1), slot.court, slot.startsAt));
      }
      delete db.runtime.scheduleDrafts[tournament.id];
      for (const category of tournament.categories) syncBracket(ctx, category.id);
    }
    tournament.schedulePublishedAt = ctx.at;
    tournament.updatedAt = ctx.at;
    audit(ctx, 'schedule_publish', { tournamentId: tournament.id });
    emit(ctx, channels.tournament(tournament.id), { type: 'schedule', tournamentId: tournament.id });
    emit(ctx, channels.tournament(tournament.id), { type: 'updated', tournamentId: tournament.id });
    // Entered players and followers hear that the schedule is out; a league's owners hear it in the owner view.
    const entered = db.entries.filter((e) => e.tournamentId === tournament.id && e.status === 'confirmed');
    const alert = { tournamentId: tournament.id, body: { kind: 'schedule_published' as const }, link: { type: 'tournament' as const, tournamentId: tournament.id } };
    alertUsers(ctx, [...entered.filter((e) => !e.teamId).flatMap((e) => usersOfEntry(db, e)), ...tournamentFollowers(db, tournament.id)], { audience: 'player', ...alert });
    alertUsers(ctx, entered.map((e) => ownerOf(db, e.teamId)), { audience: 'owner', ...alert });
    return published();
  },
};
