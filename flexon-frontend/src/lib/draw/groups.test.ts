import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { DrawEntry } from '@/contract/rules';

import { groupFixtures, makeGroups, roundRobin, swapEntries } from './index';

const seeded = (n: number): DrawEntry[] =>
  Array.from({ length: n }, (_, i) => ({ id: `s${i + 1}`, seed: i + 1 }));

describe('makeGroups: seeds spread snake-wise', () => {
  it('deals 18 seeds into 4 groups of 5, 5, 4, 4', () => {
    expect(makeGroups(seeded(18), 4, 1)).toEqual([
      ['s1', 's8', 's9', 's16', 's17'],
      ['s2', 's7', 's10', 's15', 's18'],
      ['s3', 's6', 's11', 's14'],
      ['s4', 's5', 's12', 's13'],
    ]);
  });

  it('deals 8 seeds into 2 groups: A gets 1, 4, 5, 8', () => {
    expect(makeGroups(seeded(8), 2, 1)).toEqual([
      ['s1', 's4', 's5', 's8'],
      ['s2', 's3', 's6', 's7'],
    ]);
  });

  it('keeps one group in seed order', () => {
    expect(makeGroups(seeded(5), 1, 1)).toEqual([['s1', 's2', 's3', 's4', 's5']]);
  });

  it('handles an odd number of entries', () => {
    expect(makeGroups(seeded(5), 2, 1)).toEqual([
      ['s1', 's4', 's5'],
      ['s2', 's3'],
    ]);
  });

  it('reads seeds from the seed number, not the list order', () => {
    const entries: DrawEntry[] = [
      { id: 'third', seed: 3 },
      { id: 'top', seed: 1 },
      { id: 'second', seed: 2 },
      { id: 'fourth', seed: 4 },
    ];
    expect(makeGroups(entries, 2, 1)).toEqual([
      ['top', 'fourth'],
      ['second', 'third'],
    ]);
  });

  it('leaves groups empty when there are fewer entries than groups', () => {
    expect(makeGroups(seeded(2), 4, 1)).toEqual([['s1'], ['s2'], [], []]);
  });

  it('refuses a group count below 1', () => {
    expect(() => makeGroups(seeded(4), 0, 1)).toThrow(RangeError);
  });

  it('reproduces the prototype draw for 1, 2 and 4 groups', () => {
    const file = join(__dirname, '../../../reference/prototype-data/organiser.json');
    const data = JSON.parse(readFileSync(file, 'utf8')) as {
      derived: { draw: Record<'groups1' | 'groups2' | 'groups4', string[][]> };
    };
    const pairs = data.derived.draw.groups1[0] as string[];
    expect(pairs).toHaveLength(18);
    const entries = pairs.map((id, i) => ({ id, seed: i + 1 }));
    expect(makeGroups(entries, 1, 9)).toEqual(data.derived.draw.groups1);
    expect(makeGroups(entries, 2, 9)).toEqual(data.derived.draw.groups2);
    expect(makeGroups(entries, 4, 9)).toEqual(data.derived.draw.groups4);
  });
});

describe('makeGroups: unseeded entries', () => {
  const entries: DrawEntry[] = [
    { id: 's1', seed: 1 },
    { id: 's2', seed: 2 },
    ...Array.from({ length: 10 }, (_, i) => ({ id: `u${i + 1}` })),
  ];

  it('puts the seeds first and spreads them across groups', () => {
    for (const shuffleSeed of [1, 2, 3, 4, 5]) {
      const groups = makeGroups(entries, 2, shuffleSeed);
      expect(groups[0]?.[0]).toBe('s1');
      expect(groups[1]?.[0]).toBe('s2');
    }
  });

  it('places every entry exactly once in groups of equal size', () => {
    const groups = makeGroups(entries, 4, 7);
    expect(groups.map((g) => g.length)).toEqual([3, 3, 3, 3]);
    expect(groups.flat().sort()).toEqual(entries.map((e) => e.id).sort());
  });

  it('gives the same draw for the same shuffle seed', () => {
    expect(makeGroups(entries, 4, 2026)).toEqual(makeGroups(entries, 4, 2026));
  });

  it('gives another draw for another shuffle seed', () => {
    const draws = [11, 12, 13, 14].map((s) => JSON.stringify(makeGroups(entries, 4, s)));
    expect(new Set(draws).size).toBeGreaterThan(1);
  });
});

describe('swapEntries (tap to swap)', () => {
  const groups = [
    ['a', 'b', 'c'],
    ['d', 'e', 'f'],
  ];

  it('swaps two entries across groups', () => {
    expect(swapEntries(groups, 'a', 'e')).toEqual([
      ['e', 'b', 'c'],
      ['d', 'a', 'f'],
    ]);
  });

  it('swaps two entries inside one group', () => {
    expect(swapEntries(groups, 'a', 'c')[0]).toEqual(['c', 'b', 'a']);
  });

  it('does not change the groups it was given', () => {
    swapEntries(groups, 'a', 'e');
    expect(groups[0]).toEqual(['a', 'b', 'c']);
  });

  it('changes nothing when an entry is not in the draw or both are the same', () => {
    expect(swapEntries(groups, 'a', 'zz')).toEqual(groups);
    expect(swapEntries(groups, 'b', 'b')).toEqual(groups);
  });
});

describe('roundRobin (circle method)', () => {
  const pairKey = (m: readonly [string, string]) => [...m].sort().join('+');

  it('plays four entries in three rounds, the first one fixed', () => {
    expect(roundRobin(['A', 'B', 'C', 'D'])).toEqual([
      { round: 1, matches: [['A', 'D'], ['B', 'C']], bye: null },
      { round: 2, matches: [['A', 'C'], ['D', 'B']], bye: null },
      { round: 3, matches: [['A', 'B'], ['C', 'D']], bye: null },
    ]);
  });

  it('gives each of three entries one bye', () => {
    expect(roundRobin(['A', 'B', 'C'])).toEqual([
      { round: 1, matches: [['B', 'C']], bye: 'A' },
      { round: 2, matches: [['A', 'C']], bye: 'B' },
      { round: 3, matches: [['A', 'B']], bye: 'C' },
    ]);
  });

  it('is one match for two entries and nothing for fewer', () => {
    expect(roundRobin(['A', 'B'])).toEqual([{ round: 1, matches: [['A', 'B']], bye: null }]);
    expect(roundRobin(['A'])).toEqual([]);
    expect(roundRobin([])).toEqual([]);
  });

  it.each([3, 4, 5, 6, 7, 8, 9])('for %i entries: every pair meets once, nobody plays twice in a round', (n) => {
    const ids = Array.from({ length: n }, (_, i) => `e${i}`);
    const rounds = roundRobin(ids);
    expect(rounds).toHaveLength(n % 2 === 0 ? n - 1 : n);

    const meetings = rounds.flatMap((r) => r.matches.map(pairKey));
    expect(meetings).toHaveLength((n * (n - 1)) / 2);
    expect(new Set(meetings).size).toBe(meetings.length);

    rounds.forEach((r) => {
      const busy = [...r.matches.flat(), ...(r.bye === null ? [] : [r.bye])];
      expect([...busy].sort()).toEqual([...ids].sort());
    });
    const byes = rounds.flatMap((r) => (r.bye === null ? [] : [r.bye]));
    expect(byes.sort()).toEqual(n % 2 === 0 ? [] : [...ids].sort());
  });
});

describe('groupFixtures', () => {
  it('lists every group round by round with stable ids', () => {
    expect(
      groupFixtures([
        ['a1', 'a2', 'a3'],
        ['b1', 'b2'],
      ]),
    ).toEqual([
      { id: 'g1r1m1', group: 0, round: 1, sides: ['a2', 'a3'] },
      { id: 'g2r1m1', group: 1, round: 1, sides: ['b1', 'b2'] },
      { id: 'g1r2m1', group: 0, round: 2, sides: ['a1', 'a3'] },
      { id: 'g1r3m1', group: 0, round: 3, sides: ['a1', 'a2'] },
    ]);
  });

  it('has n(n-1)/2 matches for each group', () => {
    const groups = makeGroups(seeded(18), 4, 1);
    expect(groupFixtures(groups)).toHaveLength(10 + 10 + 6 + 6);
  });
});
