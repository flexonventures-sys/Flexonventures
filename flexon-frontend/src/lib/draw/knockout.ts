import type {
  Bracket,
  BracketMatch,
  BracketSlot,
  KnockoutOptions,
  Side,
  SlotSource,
  StandingRow,
  ThirdPlace,
} from '@/contract/rules';

type SlotRef = NonNullable<BracketMatch['winnerTo']>;
type MatchMaker = (round: number, index: number, slots: [BracketSlot, BracketSlot]) => BracketMatch;

const THIRD_PLACE_ID = 'third';

const slot = (source: SlotSource, entryId: string | null = null, bye = false): BracketSlot => ({
  entryId,
  source,
  bye,
});

const cloneMatch = (m: BracketMatch): BracketMatch => ({
  ...m,
  slots: [{ ...m.slots[0] }, { ...m.slots[1] }],
});

const cloneBracket = (bracket: Bracket): Bracket => ({
  rounds: bracket.rounds.map((round) => round.map(cloneMatch)),
  thirdPlace: bracket.thirdPlace ? cloneMatch(bracket.thirdPlace) : null,
  ...(bracket.consolation ? { consolation: bracket.consolation.map((round) => round.map(cloneMatch)) } : {}),
});

const allMatches = (bracket: Bracket): BracketMatch[] => [
  ...bracket.rounds.flat(),
  ...(bracket.thirdPlace ? [bracket.thirdPlace] : []),
  ...(bracket.consolation ?? []).flat(),
];

const thirdPlaceOf = (options: KnockoutOptions): ThirdPlace => {
  const asked = options.thirdPlace ?? false;
  if (asked === true) return 'match';
  return asked === false ? 'none' : asked;
};

const isConsolation = (match: BracketMatch) => match.id.startsWith('c');

function findMatch(bracket: Bracket, matchId: string): BracketMatch {
  const match = allMatches(bracket).find((m) => m.id === matchId);
  if (!match) throw new RangeError(`No match "${matchId}" in this bracket`);
  return match;
}

/**
 * Puts an entry into a slot. If that changes the slot, the match's result no
 * longer stands. In the consolation bracket an entry facing a bye goes
 * straight on.
 */
function place(bracket: Bracket, ref: SlotRef | null, entryId: string | null): void {
  if (!ref) return;
  const target = findMatch(bracket, ref.matchId);
  if (target.slots[ref.side].entryId === entryId) return;
  target.slots[ref.side].entryId = entryId;
  reset(bracket, target);
  const opposite = target.slots[ref.side === 0 ? 1 : 0];
  if (entryId !== null && opposite.bye && isConsolation(target)) {
    target.winner = ref.side;
    place(bracket, target.winnerTo, entryId);
  }
}

/**
 * The consolation bracket of 15.B.2: losers of the first round meet; after
 * each later round before the final its losers join the consolation winners
 * (from the other half, to avoid a rematch), with a round between to halve
 * the field when needed; the last two play for third. A loser's slot from a
 * first-round bye is a bye, and a match of two byes passes a bye on.
 */
function buildConsolation(rounds: readonly BracketMatch[][], match: MatchMaker): BracketMatch[][] {
  const main = rounds.slice(0, -1);
  const first = main[0];
  if (!first) return [];
  const isBye = (m: BracketMatch) => m.slots[0].bye || m.slots[1].bye;
  const loserOf = (m: BracketMatch, ref: SlotRef) => {
    m.loserTo = ref;
    return slot({ type: 'loser', matchId: m.id }, null, m.round === 1 && isBye(m));
  };
  const winnerOf = (m: BracketMatch, ref: SlotRef) => {
    m.winnerTo = ref;
    return slot({ type: 'winner', matchId: m.id }, null, m.slots[0].bye && m.slots[1].bye);
  };
  const consolation: BracketMatch[][] = [];
  const addRound = (pairs: number, makeSlots: (i: number, id: string) => [BracketSlot, BracketSlot]) => {
    const round = consolation.length + 1;
    const created = Array.from({ length: pairs }, (_, i) => {
      const id = `c${round}m${i + 1}`;
      return { ...match(round, i + 1, makeSlots(i, id)), id };
    });
    consolation.push(created);
    return created;
  };
  const reduce = (from: BracketMatch[]) =>
    addRound(from.length / 2, (i, id) => [
      winnerOf(from[2 * i] as BracketMatch, { matchId: id, side: 0 }),
      winnerOf(from[2 * i + 1] as BracketMatch, { matchId: id, side: 1 }),
    ]);

  let current = addRound(first.length / 2, (i, id) => [
    loserOf(first[2 * i] as BracketMatch, { matchId: id, side: 0 }),
    loserOf(first[2 * i + 1] as BracketMatch, { matchId: id, side: 1 }),
  ]);
  for (const losers of main.slice(1)) {
    if (current.length > losers.length) current = reduce(current);
    const from = current;
    current = addRound(losers.length, (i, id) => [
      winnerOf(from[i] as BracketMatch, { matchId: id, side: 0 }),
      loserOf(losers[losers.length - 1 - i] as BracketMatch, { matchId: id, side: 1 }),
    ]);
  }
  while (current.length > 1) current = reduce(current);
  return consolation;
}

/** Clears a match's result and takes back whoever it sent on, all the way down. */
function reset(bracket: Bracket, match: BracketMatch): void {
  if (match.winner === null) return;
  match.winner = null;
  place(bracket, match.winnerTo, null);
  place(bracket, match.loserTo, null);
}

/** Builds every round after the first, links the matches and resolves byes. */
function buildBracket(
  firstRound: readonly (readonly [BracketSlot, BracketSlot])[],
  options: KnockoutOptions,
): Bracket {
  const third = thirdPlaceOf(options);
  if (firstRound.length === 0) return { rounds: [], thirdPlace: null, ...(third === 'consolation' ? { consolation: [] } : {}) };

  const match: MatchMaker = (round, index, slots) => ({
    id: `r${round}m${index}`,
    round,
    index,
    slots,
    winner: null,
    winnerTo: null,
    loserTo: null,
  });

  const rounds: BracketMatch[][] = [firstRound.map((slots, i) => match(1, i + 1, [slots[0], slots[1]]))];
  for (let previous = rounds[0] as BracketMatch[]; previous.length > 1; ) {
    const round = rounds.length + 1;
    const next: BracketMatch[] = [];
    for (let i = 0; i < previous.length; i += 2) {
      const [first, second] = [previous[i] as BracketMatch, previous[i + 1] as BracketMatch];
      const created = match(round, i / 2 + 1, [
        slot({ type: 'winner', matchId: first.id }),
        slot({ type: 'winner', matchId: second.id }),
      ]);
      first.winnerTo = { matchId: created.id, side: 0 };
      second.winnerTo = { matchId: created.id, side: 1 };
      next.push(created);
    }
    rounds.push(next);
    previous = next;
  }

  const bracket: Bracket = { rounds, thirdPlace: null };
  if (third === 'consolation') bracket.consolation = buildConsolation(rounds, match);
  const semiFinals = rounds.length >= 2 ? (rounds[rounds.length - 2] as BracketMatch[]) : [];
  if (third === 'match' && semiFinals.length === 2) {
    const [first, second] = semiFinals as [BracketMatch, BracketMatch];
    const isBye = (m: BracketMatch) => m.slots[0].bye || m.slots[1].bye;
    bracket.thirdPlace = {
      ...match(rounds.length, 1, [
        slot({ type: 'loser', matchId: first.id }, null, isBye(first)),
        slot({ type: 'loser', matchId: second.id }, null, isBye(second)),
      ]),
      id: THIRD_PLACE_ID,
    };
    first.loserTo = { matchId: THIRD_PLACE_ID, side: 0 };
    second.loserTo = { matchId: THIRD_PLACE_ID, side: 1 };
  }

  // A bye: the entry opposite an empty slot is through without playing.
  for (const first of rounds[0] as BracketMatch[]) {
    const through: Side | null = first.slots[1].bye ? 0 : first.slots[0].bye ? 1 : null;
    if (through === null) continue;
    first.winner = through;
    place(bracket, first.winnerTo, first.slots[through].entryId);
  }
  return bracket;
}

const isPowerOfTwo = (n: number) => Number.isInteger(n) && n >= 1 && (n & (n - 1)) === 0;

/**
 * The knockout after a group stage (L-10, audit question 6): group winners
 * meet runners-up from another group, and the two qualifiers of a group are
 * in opposite halves.
 *
 * - 4 groups, top 2: quarter-finals A1 v B2, C1 v D2, B1 v A2, D1 v C2.
 * - 2 groups, top 2: semi-finals A1 v B2, B1 v A2.
 * - 4 groups, top 1: semi-finals A1 v B1, C1 v D1. 2 groups, top 1: a final.
 * - 1 group, top 2: a final. 1 group, top 1: no knockout, the table decides.
 *
 * Slots start empty; `placeQualifiers` fills them from the group tables.
 */
export function groupKnockout(
  groupCount: number,
  qualifiers: number,
  options: KnockoutOptions = {},
): Bracket {
  if (!isPowerOfTwo(groupCount)) {
    throw new RangeError('groupKnockout: groupCount must be 1, 2, 4 or another power of two');
  }
  if (qualifiers !== 1 && qualifiers !== 2) {
    throw new RangeError('groupKnockout: qualifiers must be 1 or 2');
  }
  const from = (group: number, position: number) => slot({ type: 'group', group, position });
  const pairs: [BracketSlot, BracketSlot][] = [];
  if (groupCount === 1) {
    if (qualifiers === 2) pairs.push([from(0, 1), from(0, 2)]);
  } else if (qualifiers === 1) {
    for (let g = 0; g < groupCount; g += 2) pairs.push([from(g, 1), from(g + 1, 1)]);
  } else {
    for (let g = 0; g < groupCount; g += 2) pairs.push([from(g, 1), from(g + 1, 2)]);
    for (let g = 0; g < groupCount; g += 2) pairs.push([from(g + 1, 1), from(g, 2)]);
  }
  return buildBracket(pairs, options);
}

/**
 * Fills the group slots from the group tables: `rankings[0]` is Group A's
 * entry ids from first place down. A slot whose group has no table yet stays
 * open. A slot that changes clears the results that depended on it.
 */
export function placeQualifiers(bracket: Bracket, rankings: readonly (readonly string[])[]): Bracket {
  const next = cloneBracket(bracket);
  for (const match of allMatches(next)) {
    ([0, 1] as const).forEach((side) => {
      const { source } = match.slots[side];
      if (source.type !== 'group') return;
      const entryId = rankings[source.group]?.[source.position - 1] ?? null;
      place(next, { matchId: match.id, side }, entryId);
    });
  }
  return next;
}

/** The entries that go through from each group table, first place first. */
export function advancers(tables: readonly (readonly StandingRow[])[]): string[][] {
  return tables.map((rows) => rows.filter((row) => row.qualifies).map((row) => row.id));
}

/** Seed numbers in bracket order: 1 v 8, 4 v 5, 2 v 7, 3 v 6 for eight. */
function seedOrder(size: number): number[] {
  let order = [1, 2];
  while (order.length < size) {
    const doubled = order.length * 2;
    order = order.flatMap((seed) => [seed, doubled + 1 - seed]);
  }
  return order;
}

/**
 * A pure knockout from a list in seed order (best first). The bracket is the
 * next power of two; the top seeds get the byes and are placed in round 2.
 */
export function seededKnockout(
  seededEntryIds: readonly string[],
  options: KnockoutOptions = {},
): Bracket {
  const entries = seededEntryIds.length;
  if (entries < 2) return { rounds: [], thirdPlace: null };
  let size = 2;
  while (size < entries) size *= 2;
  const seeds = seedOrder(size).map((seed) =>
    slot({ type: 'seed', seed }, seededEntryIds[seed - 1] ?? null, seed > entries),
  );
  const pairs: [BracketSlot, BracketSlot][] = [];
  for (let i = 0; i < size; i += 2) pairs.push([seeds[i] as BracketSlot, seeds[i + 1] as BracketSlot]);
  return buildBracket(pairs, options);
}

/**
 * Records the winner of a match and moves them on (the loser too, when a
 * third-place match or the consolation bracket waits for them). Entering another winner later replaces
 * the entry downstream and clears results that depended on the old one.
 */
export function advance(bracket: Bracket, matchId: string, winner: Side): Bracket {
  const next = cloneBracket(bracket);
  const match = findMatch(next, matchId);
  const entryId = match.slots[winner].entryId;
  if (entryId === null) {
    throw new RangeError(`Match "${matchId}" has no entry on side ${winner} to advance`);
  }
  match.winner = winner;
  place(next, match.winnerTo, entryId);
  place(next, match.loserTo, match.slots[winner === 0 ? 1 : 0].entryId);
  return next;
}

/**
 * Hand edit: puts an entry into a slot (or empties it with null). The match's
 * result and everything it sent on are cleared, because the matchup changed.
 */
export function setSlot(
  bracket: Bracket,
  matchId: string,
  side: Side,
  entryId: string | null,
): Bracket {
  const next = cloneBracket(bracket);
  const match = findMatch(next, matchId);
  if (match.slots[side].entryId === entryId) return next;
  match.slots[side].entryId = entryId;
  if (entryId !== null) match.slots[side].bye = false;
  reset(next, match);
  return next;
}
