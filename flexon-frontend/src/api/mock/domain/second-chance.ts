/**
 * Production: the second chance ("re-entry bracket") of a category, and the cash won for every match won. Once the
 * groups are over, the organiser picks who of those knocked out comes back; they become a category of their own that
 * points at the first (`reEntryOf`), with its draw confirmed and its matches put on courts that are free.
 */
import { type Category, CategorySchema, DrawSchema, type Entry, type RoundKey, type Tournament } from '../../../contract';
import { makeGroups } from '../../../lib/draw';
import { type Ctx, categoryOf, fail, nextNumber } from '../ctx';
import type { Db } from '../db';
import { entryNameById } from '../views';

import { capture, confirmEntry, newEntry } from './entries';
import { allMatches, bracketOf, drawOf, groupTables, roundKeyOfSlot, stageOf } from './tables';

export type SecondChanceCandidate = { entryId: string; name: string; group: number; rank: number };
type Found = { tournament: Tournament; category: Category; made: Category | null; isReady: boolean; out: (SecondChanceCandidate & { entry: Entry })[] };

/** Who may come back: drawn into a group, still in, and not through to the knockout. Best first. */
export function secondChanceOf(db: Db, categoryId: string): Found {
  const { tournament, category } = categoryOf(db, categoryId);
  const made = tournament.categories.find((c) => c.reEntryOf === category.id) ?? null;
  const draw = drawOf(db, category.id);
  if (!category.reEntry || stageOf(tournament, category) !== 'groups' || draw?.status !== 'confirmed') return { tournament, category, made, isReady: false, out: [] };
  const tables = groupTables(db, tournament, draw);
  if (tables.length === 0 || !tables.every((t) => t.isComplete)) return { tournament, category, made, isReady: false, out: [] };
  const through = new Set(allMatches(bracketOf(db, tournament, category)).flatMap((m) => m.slots.flatMap((s) => s.entryId ?? [])));
  const rows = tables.flatMap((t) => t.rows.map((r) => ({ ...r, group: t.group })));
  const out = rows
    .filter((r) => !through.has(r.id))
    .sort((a, b) => a.rank - b.rank || b.tablePoints - a.tablePoints || b.pointDiff - a.pointDiff)
    .flatMap((r) => {
      const entry = db.entries.find((e) => e.id === r.id && e.status === 'confirmed');
      return entry ? [{ entryId: entry.id, name: entryNameById(db, entry.id) ?? entry.number, group: r.group, rank: r.rank, entry }] : [];
    });
  return { tournament, category, made, isReady: true, out };
}

/** Makes the second-chance category with its entries and its confirmed draw; the caller puts its matches on court. */
export function makeSecondChance(ctx: Ctx, categoryId: string, entryIds: readonly string[]): { tournament: Tournament; category: Category } {
  const { db } = ctx;
  const { tournament, category, made, isReady, out } = secondChanceOf(db, categoryId);
  const rules = category.reEntry ?? fail('invalid_state', 'This category has no second chance');
  if (made) fail('invalid_state', 'The second chance is already made');
  if (tournament.schedulePublishedAt === null) fail('invalid_state', 'Publish the schedule first');
  if (!isReady) fail('invalid_state', 'Every group match must be over first');
  const back = out.filter((c) => entryIds.includes(c.entryId));
  if (new Set(entryIds).size !== entryIds.length || back.length !== entryIds.length) fail('validation', 'Only entries knocked out in the groups can come back, each once', 'entryIds');
  const least = Math.max(2, rules.groupCount * 2);
  if (back.length < least) fail('validation', `Pick at least ${least}`, 'entryIds', { least });
  if (back.length > rules.places) fail('validation', `There are ${rules.places} places`, 'entryIds', { places: rules.places });

  let n = tournament.categories.length + 1;
  while (tournament.categories.some((c) => c.id === `${tournament.id}-c${n}`)) n += 1;
  const { group: groupWin, ...laterWins } = category.bounties ?? {};
  const { bounties: _wins, reEntry: _own, prizes: _prizes, minEntries: _min, earlyFee: _early, playsOn: _day, startsAt: _from, endsAt: _to, wildcards: _wild, thirdPlace: _third, ...same } = category;
  const second = CategorySchema.parse({
    ...same,
    id: `${tournament.id}-c${n}`,
    name: `${category.name.slice(0, 64)} second chance`,
    maxEntries: rules.places,
    feePaise: rules.feePaise,
    formatId: rules.groupCount > 0 ? 'pools_single_elim' : 'single_elim',
    formatRounds: null,
    groupCount: rules.groupCount > 0 ? rules.groupCount : null,
    qualifiersPerGroup: rules.groupCount > 0 ? 2 : null,
    thirdPlace: 'none',
    reEntryOf: category.id,
    ...(category.bounties ? { bounties: rules.groupCount > 0 && groupWin ? { ...laterWins, group: groupWin } : laterWins } : {}),
  });
  tournament.categories.push(second);

  const entered = back.map(({ entry }, i) => {
    const again = newEntry(ctx, { tournamentId: tournament.id, categoryId: second.id, playerIds: [...entry.playerIds], teamId: null, status: 'pending_payment', seed: i + 1 });
    if (second.feePaise > 0) capture(ctx, again, 'desk', null);
    if (again.status !== 'confirmed') confirmEntry(ctx, again);
    return again;
  });
  const seeded = entered.map((e, i) => ({ id: e.id, seed: i + 1 }));
  const groups = rules.groupCount > 0 ? makeGroups(seeded, rules.groupCount, nextNumber(db, 'draw') * 104729) : [seeded.map((e) => e.id)];
  db.draws.push(
    DrawSchema.parse({ tournamentId: tournament.id, categoryId: second.id, groupCount: groups.length, qualifiersPerGroup: rules.groupCount > 0 ? 2 : 1, groups, manualOrder: [], status: 'confirmed', thirdPlace: 'none', generatedAt: ctx.at, confirmedAt: ctx.at }),
  );
  return { tournament, category: second };
}

export type BountyWon = { entryId: string; name: string; wins: number; amountPaise: number };

/** The cash each entry has won for its matches so far, most first; undefined when the category pays none. */
export function bountiesWon(db: Db, tournament: Tournament, category: Category): BountyWon[] | undefined {
  const paid = category.bounties;
  if (!paid || Object.keys(paid).length === 0) return undefined;
  const played = db.matches.filter((m) => m.categoryId === category.id && m.status === 'completed' && m.result);
  if (played.length === 0) return [];
  const bracket = bracketOf(db, tournament, category);
  const won = new Map<string, BountyWon>();
  for (const match of played) {
    const winner = match.result?.winner;
    const entryId = winner === 0 || winner === 1 ? match.sides[winner].entryId : null;
    const key: RoundKey | null = match.bracketMatchId ? roundKeyOfSlot(bracket, match.bracketMatchId) : match.round.kind === 'group' ? 'group' : null;
    const amount = key ? (paid[key] ?? 0) : 0;
    if (!entryId || amount === 0) continue;
    const row = won.get(entryId) ?? { entryId, name: entryNameById(db, entryId) ?? entryId, wins: 0, amountPaise: 0 };
    won.set(entryId, { ...row, wins: row.wins + 1, amountPaise: row.amountPaise + amount });
  }
  return [...won.values()].sort((a, b) => b.amountPaise - a.amountPaise || a.name.localeCompare(b.name));
}
