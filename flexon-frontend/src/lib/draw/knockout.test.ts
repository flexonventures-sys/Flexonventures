import type { Bracket, BracketMatch, BracketSlot, StandingRow } from '@/contract/rules';

import { deepFreeze } from '../testing/generate';

import { advance, advancers, groupKnockout, placeQualifiers, seededKnockout, setSlot } from './index';

const source = (slot: BracketSlot): string => {
  const s = slot.source;
  if (s.type === 'group') return `${'ABCDEFGH'[s.group]}${s.position}`;
  if (s.type === 'seed') return `S${s.seed}`;
  if (s.type === 'best') return `B${s.position}.${s.rank}`;
  return `${s.type === 'winner' ? 'W' : 'L'}(${s.matchId})`;
};
const to = (ref: BracketMatch['winnerTo']) => (ref ? `${ref.matchId}.${ref.side}` : '-');
/** "r1m1: A1 v B2 > r2m1.0": the shape of a bracket, without entries. */
const shape = (bracket: Bracket): string[] =>
  [...bracket.rounds.flat(), ...(bracket.thirdPlace ? [bracket.thirdPlace] : [])].map(
    (m) => `${m.id}: ${source(m.slots[0])} v ${source(m.slots[1])} > ${to(m.winnerTo)}`,
  );
/** "r1m1: p1 v p8": who is in each match; "?" unknown, "bye" a bye. */
const who = (bracket: Bracket): string[] =>
  [...bracket.rounds.flat(), ...(bracket.thirdPlace ? [bracket.thirdPlace] : [])].map((m) => {
    const name = (slot: BracketSlot) => slot.entryId ?? (slot.bye ? 'bye' : '?');
    const won = m.winner === null ? '' : ` [${m.slots[m.winner].entryId}]`;
    return `${m.id}: ${name(m.slots[0])} v ${name(m.slots[1])}${won}`;
  });
const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

describe('groupKnockout: group winners meet runners-up from another group', () => {
  it('4 groups, top 2: quarter-finals A1 v B2, C1 v D2, B1 v A2, D1 v C2', () => {
    expect(shape(groupKnockout(4, 2))).toEqual([
      'r1m1: A1 v B2 > r2m1.0',
      'r1m2: C1 v D2 > r2m1.1',
      'r1m3: B1 v A2 > r2m2.0',
      'r1m4: D1 v C2 > r2m2.1',
      'r2m1: W(r1m1) v W(r1m2) > r3m1.0',
      'r2m2: W(r1m3) v W(r1m4) > r3m1.1',
      'r3m1: W(r2m1) v W(r2m2) > -',
    ]);
  });

  it('2 groups, top 2: semi-finals A1 v B2, B1 v A2', () => {
    expect(shape(groupKnockout(2, 2))).toEqual([
      'r1m1: A1 v B2 > r2m1.0',
      'r1m2: B1 v A2 > r2m1.1',
      'r2m1: W(r1m1) v W(r1m2) > -',
    ]);
  });

  it('4 groups, top 1: semi-finals A1 v B1, C1 v D1', () => {
    expect(shape(groupKnockout(4, 1))).toEqual([
      'r1m1: A1 v B1 > r2m1.0',
      'r1m2: C1 v D1 > r2m1.1',
      'r2m1: W(r1m1) v W(r1m2) > -',
    ]);
  });

  it('2 groups, top 1: a final A1 v B1', () => {
    expect(shape(groupKnockout(2, 1))).toEqual(['r1m1: A1 v B1 > -']);
  });

  it('1 group, top 2: the top two play a final', () => {
    expect(shape(groupKnockout(1, 2))).toEqual(['r1m1: A1 v A2 > -']);
  });

  it('1 group, top 1: no knockout, the table decides', () => {
    expect(groupKnockout(1, 1)).toEqual({ rounds: [], thirdPlace: null });
  });

  it('starts with no entries, no winners and no byes', () => {
    const all = groupKnockout(4, 2).rounds.flat();
    expect(all.every((m) => m.winner === null)).toBe(true);
    expect(all.flatMap((m) => m.slots).every((s) => s.entryId === null && !s.bye)).toBe(true);
  });

  it('has no third-place match unless asked', () => {
    expect(groupKnockout(4, 2).thirdPlace).toBeNull();
  });

  it('adds a third-place match fed by the losing semi-finalists', () => {
    const bracket = groupKnockout(4, 2, { thirdPlace: true });
    expect(shape(bracket).at(-1)).toBe('third: L(r2m1) v L(r2m2) > -');
    expect(bracket.rounds[1]?.map((m) => to(m.loserTo))).toEqual(['third.0', 'third.1']);
    expect(bracket.rounds[0]?.every((m) => m.loserTo === null)).toBe(true);
  });

  it('has no third-place match when there are no semi-finals', () => {
    expect(groupKnockout(2, 1, { thirdPlace: true }).thirdPlace).toBeNull();
  });

  it('refuses group counts and qualifier counts it has no bracket for', () => {
    expect(() => groupKnockout(1.5, 2)).toThrow(RangeError);
    expect(() => groupKnockout(0, 2)).toThrow(RangeError);
    expect(() => groupKnockout(4, 0)).toThrow(RangeError);
    expect(() => groupKnockout(3, 2, { wildcards: 4 })).toThrow(RangeError);
  });
});

describe('placeQualifiers', () => {
  const tables = [
    ['a1', 'a2', 'a3'],
    ['b1', 'b2', 'b3'],
    ['c1', 'c2'],
    ['d1', 'd2'],
  ];

  it('puts each group position into its slot', () => {
    expect(who(placeQualifiers(groupKnockout(4, 2), tables)).slice(0, 4)).toEqual([
      'r1m1: a1 v b2',
      'r1m2: c1 v d2',
      'r1m3: b1 v a2',
      'r1m4: d1 v c2',
    ]);
  });

  it('leaves a slot open while its group has no table yet', () => {
    expect(who(placeQualifiers(groupKnockout(2, 2), [['a1', 'a2']]))).toEqual([
      'r1m1: a1 v ?',
      'r1m2: ? v a2',
      'r2m1: ? v ?',
    ]);
  });

  it('does not change the bracket it was given', () => {
    const empty = deepFreeze(groupKnockout(2, 2));
    placeQualifiers(empty, tables);
    expect(empty.rounds[0]?.[0]?.slots[0].entryId).toBeNull();
  });

  it('clears a result that was entered before the group table changed', () => {
    const first = placeQualifiers(groupKnockout(2, 2), tables);
    const played = advance(first, 'r1m1', 0);
    const corrected = placeQualifiers(played, [['a2', 'a1'], ['b1', 'b2']]);
    expect(who(corrected)).toEqual(['r1m1: a2 v b2', 'r1m2: b1 v a1', 'r2m1: ? v ?']);
  });
});

describe('advancers', () => {
  it('lists the entries that go through from each group table, in order', () => {
    const row = (id: string, rank: number, qualifies: boolean) =>
      ({ id, rank, qualifies }) as StandingRow;
    expect(
      advancers([
        [row('a1', 1, true), row('a2', 2, true), row('a3', 3, false)],
        [row('b1', 1, true), row('b2', 2, false)],
      ]),
    ).toEqual([['a1', 'a2'], ['b1']]);
  });
});

describe('seededKnockout', () => {
  it('8 entries: 1 v 8, 4 v 5, 2 v 7, 3 v 6, so seeds 1 and 2 can only meet in the final', () => {
    expect(who(seededKnockout(ids(8))).slice(0, 4)).toEqual([
      'r1m1: p1 v p8',
      'r1m2: p4 v p5',
      'r1m3: p2 v p7',
      'r1m4: p3 v p6',
    ]);
  });

  it('5 entries: the top three seeds get byes and are already in the semi-finals', () => {
    expect(who(seededKnockout(ids(5)))).toEqual([
      'r1m1: p1 v bye [p1]',
      'r1m2: p4 v p5',
      'r1m3: p2 v bye [p2]',
      'r1m4: p3 v bye [p3]',
      'r2m1: p1 v ?',
      'r2m2: p2 v p3',
      'r3m1: ? v ?',
    ]);
  });

  it('3 entries: seed 1 waits in the final', () => {
    expect(who(seededKnockout(ids(3)))).toEqual(['r1m1: p1 v bye [p1]', 'r1m2: p2 v p3', 'r2m1: p1 v ?']);
  });

  it('2 entries: a final', () => {
    expect(who(seededKnockout(ids(2)))).toEqual(['r1m1: p1 v p2']);
  });

  it('16 entries: a full first round of eight matches and four rounds', () => {
    const bracket = seededKnockout(ids(16));
    expect(bracket.rounds.map((r) => r.length)).toEqual([8, 4, 2, 1]);
    expect(who(bracket)[0]).toBe('r1m1: p1 v p16');
    expect(who(bracket)[7]).toBe('r1m8: p6 v p11');
  });

  it('fewer than 2 entries: nothing to play', () => {
    expect(seededKnockout(ids(1))).toEqual({ rounds: [], thirdPlace: null });
    expect(seededKnockout([])).toEqual({ rounds: [], thirdPlace: null });
  });

  it('remembers each slot seed', () => {
    expect(shape(seededKnockout(ids(4))).slice(0, 2)).toEqual([
      'r1m1: S1 v S4 > r2m1.0',
      'r1m2: S2 v S3 > r2m1.1',
    ]);
  });

  it('with a third-place match and a bye in a semi-final, the other loser is third unopposed', () => {
    const bracket = seededKnockout(ids(3), { thirdPlace: true });
    expect(who(bracket).at(-1)).toBe('third: bye v ?');
    expect(who(advance(bracket, 'r1m2', 0)).at(-1)).toBe('third: bye v p3');
  });
});

describe('advance: winners move on automatically', () => {
  it('puts the winner into the next round', () => {
    const bracket = advance(seededKnockout(ids(4)), 'r1m1', 1);
    expect(who(bracket)).toEqual(['r1m1: p1 v p4 [p4]', 'r1m2: p2 v p3', 'r2m1: p4 v ?']);
  });

  it('fills the final from both semi-finals and records its winner', () => {
    let bracket = seededKnockout(ids(4));
    bracket = advance(bracket, 'r1m1', 0);
    bracket = advance(bracket, 'r1m2', 1);
    bracket = advance(bracket, 'r2m1', 1);
    expect(who(bracket).at(-1)).toBe('r2m1: p1 v p3 [p3]');
  });

  it('sends the losers of the semi-finals to the third-place match', () => {
    let bracket = seededKnockout(ids(4), { thirdPlace: true });
    bracket = advance(bracket, 'r1m1', 0);
    bracket = advance(bracket, 'r1m2', 1);
    expect(who(bracket).slice(-2)).toEqual(['r2m1: p1 v p3', 'third: p4 v p2']);
    expect(who(advance(bracket, 'third', 1)).at(-1)).toBe('third: p4 v p2 [p2]');
  });

  it('is the same when the same result is entered twice', () => {
    const once = advance(seededKnockout(ids(4)), 'r1m1', 0);
    expect(advance(once, 'r1m1', 0)).toEqual(once);
  });

  it('a corrected result replaces the entry downstream and clears results that depended on it', () => {
    let bracket = seededKnockout(ids(8));
    bracket = advance(bracket, 'r1m1', 0);
    bracket = advance(bracket, 'r1m2', 0);
    bracket = advance(bracket, 'r1m3', 0);
    bracket = advance(bracket, 'r1m4', 0);
    bracket = advance(bracket, 'r2m1', 0);
    bracket = advance(bracket, 'r2m2', 0);
    bracket = advance(bracket, 'r3m1', 0);
    expect(who(bracket).slice(4)).toEqual([
      'r2m1: p1 v p4 [p1]',
      'r2m2: p2 v p3 [p2]',
      'r3m1: p1 v p2 [p1]',
    ]);

    // The organiser corrects quarter-final 1: p8 won it, not p1.
    const corrected = advance(bracket, 'r1m1', 1);
    expect(who(corrected).slice(4)).toEqual([
      'r2m1: p8 v p4',
      'r2m2: p2 v p3 [p2]',
      'r3m1: ? v p2',
    ]);
  });

  it('does not change the bracket it was given', () => {
    const bracket = deepFreeze(seededKnockout(ids(4)));
    advance(bracket, 'r1m1', 0);
    expect(bracket.rounds[0]?.[0]?.winner).toBeNull();
  });

  it('refuses a match that is not in the bracket', () => {
    expect(() => advance(seededKnockout(ids(4)), 'r9m9', 0)).toThrow(RangeError);
  });

  it('refuses a winner whose slot is still empty', () => {
    expect(() => advance(seededKnockout(ids(4)), 'r2m1', 0)).toThrow(RangeError);
  });
});

describe('setSlot: the bracket stays editable by hand', () => {
  it('puts an entry into a slot', () => {
    const bracket = setSlot(groupKnockout(2, 2), 'r1m1', 1, 'late');
    expect(who(bracket)[0]).toBe('r1m1: ? v late');
  });

  it('clears the result of that match and what it sent on', () => {
    let bracket = seededKnockout(ids(4));
    bracket = advance(bracket, 'r1m1', 0);
    bracket = advance(bracket, 'r1m2', 0);
    bracket = advance(bracket, 'r2m1', 0);
    expect(who(setSlot(bracket, 'r1m1', 1, 'sub'))).toEqual([
      'r1m1: p1 v sub',
      'r1m2: p2 v p3 [p2]',
      'r2m1: ? v p2',
    ]);
  });

  it('changes nothing when the entry is already there', () => {
    const bracket = advance(seededKnockout(ids(4)), 'r1m1', 0);
    expect(setSlot(bracket, 'r1m1', 0, 'p1')).toEqual(bracket);
  });

  it('turns a bye into a match when a late entry takes the empty slot', () => {
    const bracket = setSlot(seededKnockout(ids(3)), 'r1m1', 1, 'late');
    expect(who(bracket)).toEqual(['r1m1: p1 v late', 'r1m2: p2 v p3', 'r2m1: ? v ?']);
  });

  it('can empty a slot', () => {
    expect(who(setSlot(seededKnockout(ids(2)), 'r1m1', 0, null))).toEqual(['r1m1: ? v p2']);
  });

  it('refuses a match that is not in the bracket', () => {
    expect(() => setSlot(seededKnockout(ids(4)), 'nope', 0, 'x')).toThrow(RangeError);
  });
});
