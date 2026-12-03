import type { DrawEntry, GroupFixture, Groups, RoundRobinRound } from '@/contract/rules';

import { shuffle } from '../random';

/**
 * Splits entries into groups. Seeded entries come first in seed order,
 * unseeded ones follow in an order that depends only on `shuffleSeed`. They
 * are then dealt snake-wise (1, 2, 3, 4 then 8, 7, 6, 5 ...), as the
 * prototype does, so the top seeds land in different groups.
 */
export function makeGroups(
  entries: readonly DrawEntry[],
  groupCount: number,
  shuffleSeed: number,
): Groups {
  if (!Number.isInteger(groupCount) || groupCount < 1) {
    throw new RangeError('makeGroups: groupCount must be a whole number, 1 or more');
  }
  const seeded = entries
    .filter((e): e is DrawEntry & { seed: number } => e.seed !== undefined)
    .sort((x, y) => x.seed - y.seed);
  const unseeded = shuffle(
    entries.filter((e) => e.seed === undefined),
    shuffleSeed,
  );
  const groups: Groups = Array.from({ length: groupCount }, () => []);
  [...seeded, ...unseeded].forEach((entry, i) => {
    const row = Math.floor(i / groupCount);
    const column = row % 2 === 0 ? i % groupCount : groupCount - 1 - (i % groupCount);
    (groups[column] as string[]).push(entry.id);
  });
  return groups;
}

/** Tap to swap: the draw with two entries exchanged, in one group or across two. */
export function swapEntries(groups: Groups, entryA: string, entryB: string): Groups {
  const all = groups.flat();
  if (!all.includes(entryA) || !all.includes(entryB)) return groups.map((g) => [...g]);
  return groups.map((group) =>
    group.map((id) => (id === entryA ? entryB : id === entryB ? entryA : id)),
  );
}

/**
 * Round-robin rounds by the circle method: the first entry stays, the others
 * rotate. An odd number of entries gets a bye each round.
 */
export function roundRobin(entryIds: readonly string[]): RoundRobinRound[] {
  if (entryIds.length < 2) return [];
  let circle: (string | null)[] = entryIds.length % 2 === 0 ? [...entryIds] : [...entryIds, null];
  const size = circle.length;
  const rounds: RoundRobinRound[] = [];
  for (let round = 1; round < size; round++) {
    const matches: [string, string][] = [];
    let bye: string | null = null;
    for (let i = 0; i < size / 2; i++) {
      const a = circle[i] as string | null;
      const b = circle[size - 1 - i] as string | null;
      if (a !== null && b !== null) matches.push([a, b]);
      else bye = a ?? b;
    }
    rounds.push({ round, matches, bye });
    circle = [circle[0] as string | null, circle[size - 1] as string | null, ...circle.slice(1, size - 1)];
  }
  return rounds;
}

/** Every group match, round by round across the groups, with stable ids ("g1r2m1"). */
export function groupFixtures(groups: Groups): GroupFixture[] {
  const perGroup = groups.map((group) => roundRobin(group));
  const lastRound = Math.max(0, ...perGroup.map((rounds) => rounds.length));
  const fixtures: GroupFixture[] = [];
  for (let round = 1; round <= lastRound; round++) {
    perGroup.forEach((rounds, group) => {
      (rounds[round - 1]?.matches ?? []).forEach((sides, i) => {
        fixtures.push({ id: `g${group + 1}r${round}m${i + 1}`, group, round, sides });
      });
    });
  }
  return fixtures;
}
