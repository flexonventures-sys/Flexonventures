/** Draws, group tables and brackets, one for each category (SYS-016 to SYS-018). */
import type { z } from 'zod';

import { type BracketMatchViewSchema, type Category, type Draw, DrawSchema, TIE_BREAK_ORDER, type Tournament, channels } from '../../../contract';
import type { BracketMatch } from '../../../contract/rules';
import { makeGroups, swapEntries } from '../../../lib/draw';
import { type Ctx, audit, categoryOf, emit, entryOf, fail, isOnCourt, isOrganiser, need, nextNumber } from '../ctx';
import { voidMatch } from '../domain/play';
import { EMPTY_BRACKET, bracketOf, downstreamOf, drawOf, groupTables, playoffTies, roundOfSlot, syncBracket } from '../domain/tables';
import { entryNameById, phaseOf } from '../views';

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
    // A pure knockout is one list in seeding order; the bracket is made from it.
    const groupCount = tournament.format.stage === 'ko' ? 1 : input.groupCount;
    if (entered.length < groupCount * 2) fail('invalid_state', 'There are not enough entries for that many groups', undefined, { entries: entered.length });
    const groups = makeGroups(entered.map((e) => ({ id: e.id, seed: seedOf(e) })), groupCount, nextNumber(db, 'draw') * 104729);
    // G-16: the tournament's format sets third place for a draw that does not say.
    const thirdPlace = input.thirdPlace ?? tournament.format.thirdPlace;
    const made = DrawSchema.parse({ tournamentId: tournament.id, categoryId: category.id, groupCount, qualifiersPerGroup: input.qualifiersPerGroup, groups, manualOrder: [], status: 'draft', ...(thirdPlace ? { thirdPlace } : {}), generatedAt: ctx.at, confirmedAt: null });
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
};
