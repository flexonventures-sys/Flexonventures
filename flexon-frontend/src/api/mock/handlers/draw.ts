/** Draws, group tables and brackets, one for each category (SYS-016 to SYS-018). */
import type { z } from 'zod';

import { type BracketMatchViewSchema, type Category, type Draw, DrawSchema, MatchSchema, TIE_BREAK_ORDER, type Tournament, categoryStructure, channels, formatInfo } from '../../../contract';
import type { BracketMatch } from '../../../contract/rules';
import { PARTNER_FORMATS, makeGroups, nextRound, swapEntries } from '../../../lib/draw';
import { type Ctx, audit, categoryOf, emit, entryOf, fail, isOnCourt, isOrganiser, need, nextNumber } from '../ctx';
import { voidMatch } from '../domain/play';
import { makeSecondChance, secondChanceOf } from '../domain/second-chance';
import { venueInstant } from '../time';
import { EMPTY_BRACKET, bracketOf, downstreamOf, drawOf, groupTables, playedRounds, playoffTies, roundOfSlot, stageOf, syncBracket } from '../domain/tables';
import { entryNameById, phaseOf } from '../views';

import { placeCategory } from './schedule';
import type { Handlers } from './types';

/** Others see a draw once it is confirmed; organisers see the draft too. */
const visibleDraw = (ctx: Ctx, categoryId: string): Draw | null => {
  const draw = drawOf(ctx.db, categoryId);
  return draw && (draw.status === 'confirmed' || isOrganiser(ctx)) ? draw : null;
};
const drawView = (ctx: Ctx, draw: Draw) => ({ ...draw, names: Object.fromEntries(draw.groups.flat().map((id) => [id, entryNameById(ctx.db, id) ?? id])) });
const draftOf = (ctx: Ctx, categoryId: string): Draw => {
  const draw = drawOf(ctx.db, categoryId);
  return draw?.status === 'draft' ? draw : fail('invalid_state', draw ? 'The draw is confirmed and can no longer change' : 'Make the draw first');
};
const confirmedEntries = (ctx: Ctx, categoryId: string) => ctx.db.entries.filter((e) => e.categoryId === categoryId && e.status === 'confirmed');

function standingsOf(ctx: Ctx, tournament: Tournament, category: Category) {
  const draw = visibleDraw(ctx, category.id);
  return {
    tournamentId: tournament.id,
    categoryId: category.id,
    pointsPerWin: tournament.format.pointsPerWin,
    qualifiersPerGroup: draw?.qualifiersPerGroup ?? tournament.format.qualifiersPerGroup,
    tieBreakOrder: TIE_BREAK_ORDER,
    groups: draw ? groupTables(ctx.db, tournament, draw).map((table) => ({ ...table, rows: table.rows.map((row) => ({ ...row, name: entryNameById(ctx.db, row.id) ?? row.id })) })) : [],
  };
}

function bracketView(ctx: Ctx, tournament: Tournament, category: Category) {
  const { db } = ctx;
  const isShown = tournament.type === 'league' || visibleDraw(ctx, category.id) !== null;
  const bracket = isShown ? bracketOf(db, tournament, category) : EMPTY_BRACKET;
  const card = (slot: BracketMatch): z.input<typeof BracketMatchViewSchema> => {
    const names: [string | null, string | null] = [entryNameById(db, slot.slots[0].entryId), entryNameById(db, slot.slots[1].entryId)];
    const tie = tournament.type === 'league' ? playoffTies(db, tournament.id).find((t) => t.bracketMatchId === slot.id) : undefined;
    if (tie) return { ...slot, matchId: null, tieId: tie.id, matchRound: { kind: 'tie', group: null, number: tie.round }, names, status: tie.status, games: [], scheduledAt: tie.startsAt, court: tie.court };
    const match = db.matches.find((m) => m.categoryId === category.id && m.bracketMatchId === slot.id);
    return {
      ...slot,
      matchId: match?.id ?? null,
      tieId: null,
      matchRound: match?.round ?? roundOfSlot(slot.round, bracket.rounds.length, slot.index),
      names,
      status: match?.status ?? 'scheduled',
      games: match?.result?.games ?? [],
      scheduledAt: match?.scheduledAt ?? null,
      court: match?.court ?? null,
    };
  };
  return {
    tournamentId: tournament.id,
    categoryId: category.id,
    rounds: bracket.rounds.map((round) => round.map(card)),
    thirdPlace: bracket.thirdPlace ? card(bracket.thirdPlace) : null,
    consolation: (bracket.consolation ?? []).map((round) => round.map(card)),
  };
}

export const draw: Handlers<'draw'> = {
  get: (input, ctx) => {
    categoryOf(ctx.db, input.categoryId);
    const found = visibleDraw(ctx, input.categoryId);
    return found ? drawView(ctx, found) : null;
  },

  generate: (input, ctx) => {
    const { db } = ctx;
    const { tournament, category } = categoryOf(db, input.categoryId);
    if (tournament.type === 'league') fail('invalid_state', "A league's draw is its ties: make them from the league view");
    if (phaseOf(ctx, tournament.id) !== 'closed') fail('invalid_state', 'Close entries before making the draw');
    if (drawOf(db, category.id)?.status === 'confirmed') fail('invalid_state', 'The draw is confirmed and can no longer change');
    const entered = confirmedEntries(ctx, category.id);
    if (entered.length < 2) fail('invalid_state', 'A draw needs at least two confirmed entries', undefined, { entries: entered.length });
    const order = db.runtime.seeds[category.id];
    const seedOf = (entry: (typeof entered)[number]) => (order ? order.indexOf(entry.id) + 1 || undefined : (entry.seed ?? undefined));
    // A pure knockout is one list in seeding order; the bracket is made from it. A round-by-round format is one
    // list too: its rounds are paired from the results.
    const stage = stageOf(tournament, category);
    const groupCount = stage === 'ko' || stage === 'rounds' ? 1 : input.groupCount;
    if (entered.length < groupCount * 2) fail('invalid_state', 'There are not enough entries for that many groups', undefined, { entries: entered.length });
    const seeded = entered.map((e) => ({ id: e.id, seed: seedOf(e) }));
    // Round-by-round formats keep the seeding order: the first round is paired from it.
    const groups =
      stage === 'rounds'
        ? [[...seeded].sort((a, b) => (a.seed ?? Infinity) - (b.seed ?? Infinity)).map((e) => e.id)]
        : makeGroups(seeded, groupCount, nextNumber(db, 'draw') * 104729);
    // G-16: the category's own third place, its format's or the tournament's, for a draw that does not say.
    const structure = categoryStructure(tournament.format, category);
    const thirdPlace = stage === 'ko' || stage === 'groups' ? (input.thirdPlace ?? structure.thirdPlace) : undefined;
    const wildcards = stage === 'groups' ? Math.min(groupCount, input.wildcards ?? structure.wildcards) : 0;
    if (stage === 'groups') {
      // Everyone who should go through must exist in every group (a wildcard comes from the place after them).
      const smallest = Math.min(...groups.map((g) => g.length));
      if (input.qualifiersPerGroup > smallest) fail('invalid_state', `The smallest group has ${smallest} entries: fewer can go through from each`, 'qualifiersPerGroup', { entries: smallest });
      if (wildcards > 0 && groups.filter((g) => g.length > input.qualifiersPerGroup).length < wildcards) fail('invalid_state', 'There are not enough next-placed entries for that many extra places', 'wildcards');
    }
    const made = DrawSchema.parse({ tournamentId: tournament.id, categoryId: category.id, groupCount, qualifiersPerGroup: input.qualifiersPerGroup, ...(wildcards > 0 ? { wildcards } : {}), groups, manualOrder: [], status: 'draft', ...(thirdPlace ? { thirdPlace } : {}), generatedAt: ctx.at, confirmedAt: null });
    db.draws = [...db.draws.filter((d) => d.categoryId !== category.id), made];
    audit(ctx, 'draw_edit', { tournamentId: tournament.id, after: { category: category.name, groups: groupCount } });
    return drawView(ctx, made);
  },

  setSeeds: (input, ctx) => {
    const { db } = ctx;
    const { tournament, category } = categoryOf(db, input.categoryId);
    if (drawOf(db, category.id)?.status === 'confirmed') fail('invalid_state', 'The draw is confirmed: the seed order can no longer change');
    const entered = confirmedEntries(ctx, category.id);
    if (new Set(input.entryIds).size !== input.entryIds.length || input.entryIds.some((id) => !entered.some((e) => e.id === id))) fail('validation', 'Seeds must be confirmed entries of this category, each once', 'entryIds');
    const before = db.runtime.seeds[category.id] ?? entered.filter((e) => e.seed !== null).sort((a, b) => (a.seed ?? 0) - (b.seed ?? 0)).map((e) => e.id);
    db.runtime.seeds[category.id] = input.entryIds;
    for (const entry of entered) {
      entry.seed = input.entryIds.indexOf(entry.id) + 1 || null;
      entry.updatedAt = ctx.at;
    }
    // ORG-071: the history names who reseeded, and entry reads show the new seeds.
    audit(ctx, 'draw_edit', { tournamentId: tournament.id, before: { category: category.name, seeds: before }, after: { category: category.name, seeds: input.entryIds } });
    emit(ctx, channels.tournament(tournament.id), { type: 'updated', tournamentId: tournament.id });
    const found = drawOf(db, category.id);
    return found ? drawView(ctx, found) : null;
  },

  swap: (input, ctx) => {
    const { tournament } = categoryOf(ctx.db, input.categoryId);
    const found = draftOf(ctx, input.categoryId);
    const [a, b] = [found.groups[input.a.group]?.[input.a.index], found.groups[input.b.group]?.[input.b.index]];
    if (!a || !b) fail('validation', 'There is no entry in that place of the draw', a ? 'b' : 'a');
    found.groups = DrawSchema.shape.groups.parse(swapEntries(found.groups, a, b));
    audit(ctx, 'draw_edit', { tournamentId: tournament.id, after: { swapped: [a, b] } });
    return drawView(ctx, found);
  },

  confirm: (input, ctx) => {
    const { tournament, category } = categoryOf(ctx.db, input.categoryId);
    const found = drawOf(ctx.db, category.id) ?? fail('invalid_state', 'Make the draw first');
    if (found.status === 'confirmed') return drawView(ctx, found);
    if (phaseOf(ctx, tournament.id) !== 'closed') fail('invalid_state', 'Close entries before confirming the draw');
    found.status = 'confirmed';
    found.confirmedAt = ctx.at;
    audit(ctx, 'draw_confirm', { tournamentId: tournament.id, after: { category: category.name } });
    emit(ctx, channels.tournament(tournament.id), { type: 'draw', tournamentId: tournament.id, categoryId: category.id });
    emit(ctx, channels.tournament(tournament.id), { type: 'updated', tournamentId: tournament.id });
    return drawView(ctx, found);
  },

  getStandings: (input, ctx) => {
    const { tournament, category } = categoryOf(ctx.db, input.categoryId);
    return standingsOf(ctx, tournament, category);
  },

  setManualOrder: (input, ctx) => {
    const { tournament, category } = categoryOf(ctx.db, input.categoryId);
    const found = need(drawOf(ctx.db, category.id), 'draw for this category');
    const drawn = found.groups.flat();
    if (input.entryIds.some((id) => !drawn.includes(id))) fail('validation', 'The order may only name entries of this draw', 'entryIds');
    found.manualOrder = input.entryIds;
    audit(ctx, 'draw_edit', { tournamentId: tournament.id, after: { manualOrder: input.entryIds } });
    syncBracket(ctx, category.id);
    emit(ctx, channels.tournament(tournament.id), { type: 'standings', tournamentId: tournament.id, categoryId: category.id });
    return standingsOf(ctx, tournament, category);
  },

  getBracket: (input, ctx) => {
    const { tournament, category } = categoryOf(ctx.db, input.categoryId);
    return bracketView(ctx, tournament, category);
  },

  setKnockoutSide: (input, ctx) => {
    const { db } = ctx;
    const { tournament, category } = categoryOf(db, input.categoryId);
    const stored = (bracketMatchId: string) => db.matches.find((m) => m.categoryId === category.id && m.bracketMatchId === bracketMatchId);
    const match = stored(input.bracketMatchId) ?? fail('invalid_state', 'There is no such knockout match yet: publish the schedule first');
    const entry = entryOf(db, input.entryId);
    if (entry.categoryId !== category.id || entry.status !== 'confirmed') fail('validation', 'Only a confirmed entry of this category can be placed', 'entryId');
    // A result that depended on the slot no longer stands, here and in every round it fed.
    const affected = [match, ...downstreamOf(bracketOf(db, tournament, category), input.bracketMatchId).flatMap((id) => stored(id) ?? [])];
    if (affected.some(isOnCourt)) fail('invalid_state', 'A match that depends on this slot is live');
    for (const played of affected.filter((m) => m.status === 'completed')) voidMatch(ctx, played);
    match.sides[input.side] = { entryId: entry.id, playerIds: [...entry.playerIds], source: null };
    syncBracket(ctx, category.id);
    audit(ctx, 'draw_edit', { tournamentId: tournament.id, matchId: match.id, after: { bracketMatchId: input.bracketMatchId, side: input.side, entryId: entry.id } });
    emit(ctx, channels.tournament(tournament.id), { type: 'schedule', tournamentId: tournament.id });
    emit(ctx, channels.tournament(tournament.id), { type: 'standings', tournamentId: tournament.id, categoryId: category.id });
    return bracketView(ctx, tournament, category);
  },

  getSecondChance: (input, ctx) => {
    const { category, made, isReady, out } = secondChanceOf(ctx.db, input.categoryId);
    return { categoryId: category.id, isReady, madeCategoryId: made?.id ?? null, candidates: out.map(({ entry: _entry, ...c }) => c) };
  },

  makeSecondChance: (input, ctx) => {
    const { tournament, category } = makeSecondChance(ctx, input.categoryId, input.entryIds);
    const matchCount = placeCategory(ctx, tournament, category);
    tournament.updatedAt = ctx.at;
    audit(ctx, 'draw_confirm', { tournamentId: tournament.id, after: { category: category.name, matches: matchCount } });
    for (const type of ['draw', 'standings'] as const) emit(ctx, channels.tournament(tournament.id), { type, tournamentId: tournament.id, categoryId: category.id });
    emit(ctx, channels.tournament(tournament.id), { type: 'schedule', tournamentId: tournament.id });
    emit(ctx, channels.tournament(tournament.id), { type: 'updated', tournamentId: tournament.id });
    return { categoryId: category.id, matchCount };
  },

  nextRound: (input, ctx) => {
    const { db } = ctx;
    const { tournament, category } = categoryOf(db, input.categoryId);
    if (stageOf(tournament, category) !== 'rounds' || !category.formatId) fail('invalid_state', 'This category is not played round by round');
    const found = drawOf(db, category.id);
    if (found?.status !== 'confirmed') fail('invalid_state', 'Confirm the draw first');
    if (tournament.schedulePublishedAt === null) fail('invalid_state', 'Publish the schedule first');
    const format = category.formatId;
    const entries = found.groups.flat().filter((id) => db.entries.find((e) => e.id === id)?.status === 'confirmed');
    const plan = nextRound({ format, entries, played: playedRounds(db, category), rounds: category.formatRounds ?? formatInfo(format).rounds ?? null, seed: nextNumber(db, 'draw') * 7919 });
    if (!plan.ok) {
      const why = { pending: 'Finish every match of this round first', complete: 'Every round of this format is played', too_few: PARTNER_FORMATS.includes(format) ? 'This format needs at least four players' : 'A round needs at least two entries' }[plan.reason];
      fail('invalid_state', why, undefined, { reason: plan.reason });
    }
    const partner = PARTNER_FORMATS.includes(format);
    const entryById = (id: string) => need(db.entries.find((e) => e.id === id), `entry ${id}`);
    const rules = partner ? { ...category.rules, format: 'doubles' as const } : category.rules;
    // Each wave fills the courts; the round starts now (to the next 5 minutes) or when the last round's matches end,
    // and never before the first match time of the tournament's first day (a round made in advance).
    const minutes = tournament.format.matchMinutes;
    const step = 5 * 60_000;
    const lastStart = Math.max(0, ...db.matches.filter((m) => m.categoryId === category.id).map((m) => Date.parse(m.scheduledAt)));
    const opening = venueInstant(tournament.startsOn, tournament.format.firstMatchTime, tournament.venue.timeZone);
    const start = Math.max(Math.ceil(ctx.now / step) * step, opening, lastStart ? lastStart + minutes * 60_000 : 0);
    const courts = Math.max(1, tournament.courtCount);
    let number = db.matches.filter((m) => m.tournamentId === tournament.id).length;
    plan.matches.forEach((sides, i) => {
      const side = (ids: string[]) => {
        const picked = ids.map(entryById);
        return { entryId: (picked[0] as (typeof picked)[number]).id, playerIds: picked.flatMap((e) => e.playerIds).slice(0, 2), source: null };
      };
      db.matches.push(
        MatchSchema.parse({
          id: `${tournament.id}-m${String((number += 1)).padStart(3, '0')}`,
          tournamentId: tournament.id,
          categoryId: category.id,
          tieId: null,
          tieMatchId: null,
          round: { kind: 'round', group: null, number: plan.round },
          bracketMatchId: null,
          court: (i % courts) + 1,
          scheduledAt: new Date(start + Math.floor(i / courts) * minutes * 60_000).toISOString(),
          status: 'scheduled',
          sides: [side(sides[0]), side(sides[1])],
          rules,
          firstServer: 0,
          calledAt: null,
          startedAt: null,
          completedAt: null,
          result: null,
          movedFrom: null,
          corrections: [],
        }),
      );
    });
    audit(ctx, 'draw_edit', { tournamentId: tournament.id, after: { category: category.name, round: plan.round, matches: plan.matches.length } });
    emit(ctx, channels.tournament(tournament.id), { type: 'schedule', tournamentId: tournament.id });
    emit(ctx, channels.tournament(tournament.id), { type: 'standings', tournamentId: tournament.id, categoryId: category.id });
    return { categoryId: category.id, round: plan.round, matchCount: plan.matches.length, byes: plan.byes.map((id) => entryNameById(db, id) ?? id) };
  },
};
