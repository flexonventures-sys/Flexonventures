/** The schedule: a draft from the confirmed draws, editable, then published as matches (SYS-019, D-C10). */
import type { z } from 'zod';

import { type Category, type DraftSlotSchema, MatchSchema, type MatchSide, type Round, ScheduleDraftSchema, type Tournament, channels } from '../../../contract';
import type { ScheduleFixture } from '../../../contract/rules';
import { groupFixtures } from '../../../lib/draw';
import { buildSchedule, findClashes, moveSlot } from '../../../lib/schedule';
import { type Ctx, alertUsers, audit, emit, fail, need, ownerOf, tournamentFollowers, tournamentOf, usersOfEntry } from '../ctx';
import { allMatches, bracketOf, drawOf, roundOfSlot, stageOf, syncBracket } from '../domain/tables';
import { addDays, daysBetween, iso, venueInstant } from '../time';
import { entryNameById, isDrawDone } from '../views';

import type { Handlers } from './types';

/** shortcut: play ends at 9 PM at the venue; give the wizard a field for it when a venue needs another hour. */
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
}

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
    for (const fixture of groups) {
      const [a, b] = fixture.sides;
      fixtures.push({ id: id(fixture.id), participants: [a, b, ...playersOf(a), ...playersOf(b)], after: [], category, round: { kind: 'group', group: fixture.group, number: null }, stage: fixture.round, sides: [side(a, null), side(b, null)], bracketMatchId: null });
    }
    const bracket = bracketOf(db, tournament, category);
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
      });
    }
  }
  return fixtures.sort((x, y) => x.stage - y.stage);
}

const daysOf = (tournament: Tournament, firstMatchTime: string) =>
  Array.from({ length: daysBetween(tournament.startsOn, tournament.endsOn) + 1 }, (_, i) => {
    const date = addDays(tournament.startsOn, i);
    const zone = tournament.venue.timeZone;
    return { startsAt: iso(venueInstant(date, firstMatchTime, zone)), endsAt: iso(venueInstant(date, DAY_END, zone)) };
  });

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
        db.matches.push(
          MatchSchema.parse({
            id: `${tournament.id}-m${String((number += 1)).padStart(3, '0')}`,
            tournamentId: tournament.id,
            categoryId: fixture.category.id,
            tieId: null,
            tieMatchId: null,
            round: fixture.round,
            bracketMatchId: fixture.bracketMatchId,
            court: slot.court,
            scheduledAt: slot.startsAt,
            status: 'scheduled',
            sides: fixture.sides,
            rules: fixture.category.rules,
            firstServer: 0,
            calledAt: null,
            startedAt: null,
            completedAt: null,
            result: null,
            movedFrom: null,
            corrections: [],
          }),
        );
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
