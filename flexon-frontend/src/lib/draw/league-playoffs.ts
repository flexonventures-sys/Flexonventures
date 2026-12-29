import type { Cup, LeagueStage, PlayoffPlan, PlayoffSpec, TieSource } from '@/contract/rules';

import { roundRobin } from './groups';
import { groupKnockout, seededKnockout } from './knockout';

const rank = (r: number, group: number | null = null): TieSource => ({ type: 'rank', rank: r, group });
const second = (cup: Cup, group: number, place = 1): TieSource => ({ type: 'second', cup, group, rank: place });
const winner = (key: string): TieSource => ({ type: 'winner', key });
const loser = (key: string): TieSource => ({ type: 'loser', key });

/** The stage of a knockout round counted back from the final: final, semi-finals, quarter-finals. */
function knockoutStage(fromFinal: number): LeagueStage {
  return fromFinal === 0 ? 'final' : fromFinal === 1 ? 'semi_final' : 'quarter_final';
}
const KEY_PREFIX: Partial<Record<LeagueStage, string>> = { final: 'F', semi_final: 'SF', quarter_final: 'QF' };

/**
 * A knockout from first-round pairs: each round's winners meet in order (1 v 2, 3 v 4 ...). A pair with a
 * null side is a bye: the other side goes straight to the next round.
 */
function knockout(pairs: readonly (readonly [TieSource | null, TieSource | null])[], cup: Cup = 'main', prefix = ''): PlayoffSpec[] {
  const specs: PlayoffSpec[] = [];
  let size = 1;
  while (size < pairs.length) size *= 2;
  const rounds = Math.log2(size) + 1;
  let current: (TieSource | null)[] = [];
  let round = 0;
  let next = pairs.map((p) => [...p] as [TieSource | null, TieSource | null]);
  while (next.length > 0) {
    round += 1;
    const stage = knockoutStage(rounds - round);
    current = [];
    let index = 0;
    for (const [a, b] of next) {
      if (a === null || b === null) {
        current.push(a ?? b);
        continue;
      }
      index += 1;
      const base = KEY_PREFIX[stage] ?? 'K';
      const key = `${prefix}${base}${stage === 'final' ? '' : index}`;
      specs.push({ key, cup, stage, round, sources: [a, b] });
      current.push(winner(key));
    }
    if (current.length <= 1) break;
    next = [];
    for (let i = 0; i < current.length; i += 2) next.push([current[i] ?? null, current[i + 1] ?? null]);
  }
  return specs;
}

export interface SecondStage {
  /** From each group of the first stage: this many to the Gold (or only) cup, the same number to the Silver. */
  qualifiersPerGroup: number;
  groupsPerCup: number;
  hasSilver: boolean;
}

/** `count` seeds into groups, as the "Super 12" does it: 1, 2, 3, 4 across, then every later row backwards. */
export function secondGroupSeeds(count: number, groups: number): number[][] {
  const out: number[][] = Array.from({ length: groups }, () => []);
  for (let seed = 1; seed <= count; seed += 1) {
    const row = Math.floor((seed - 1) / groups);
    const column = (seed - 1) % groups;
    (out[row === 0 ? column : groups - 1 - column] as number[]).push(seed);
  }
  return out;
}

/** A second group stage and the knockout of its group winners, for one cup. */
function secondStageOf(cup: Cup, prefix: string, teams: number, wanted: number): PlayoffSpec[] {
  const groups = Math.max(1, Math.min(wanted, Math.floor(teams / 2)));
  const seeds = secondGroupSeeds(teams, groups);
  const specs: PlayoffSpec[] = [];
  let rounds = 0;
  seeds.forEach((members, group) => {
    let n = 0;
    for (const { round, matches } of roundRobin(members.map(String))) {
      rounds = Math.max(rounds, round);
      for (const [a, b] of matches) {
        n += 1;
        const key = `${prefix}G${String.fromCharCode(65 + group)}${n}`;
        specs.push({ key, cup, stage: 'second_group', round, group, sources: [{ type: 'qualifier', cup, rank: Number(a) }, { type: 'qualifier', cup, rank: Number(b) }] });
      }
    }
  });
  // Group winners by seed: A v D and B v C for four. One group: its first two play the final.
  const firsts = groups === 1 ? ([[second(cup, 0, 1), second(cup, 0, 2)]] as const) : (seededKnockout(Array.from({ length: groups }, (_, i) => String(i + 1))).rounds[0] ?? []).map((m) => {
    const at = (side: 0 | 1) => (m.slots[side].bye || m.slots[side].source.type !== 'seed' ? null : second(cup, m.slots[side].source.seed - 1));
    return [at(0), at(1)] as const;
  });
  return [...specs, ...knockout(firsts, cup, prefix).map((s) => ({ ...s, round: s.round + rounds }))];
}

/**
 * Production: the playoff ties of a league plan, in the order they are played. Each tie's sides name a place
 * in a table (`rank`, of a group or of the whole league) or the winner or loser of an earlier tie (`key`).
 *
 * - `seeded`: the top `teams` of the table; 1 v 4 and 2 v 3 for four (byes for the top seeds otherwise).
 * - `cross_groups`: two from each group: A1 v B2, B1 v A2, C1 v D2, D1 v C2, then the winners in that order.
 * - `page`: Qualifier 1 (1 v 2), Eliminator (3 v 4), Qualifier 2 (loser of Q1 v winner of E), Final.
 * - `gold_silver`: Gold Cup for places 1 to 6 (Q1 1 v 2, E1 3 v 5, E2 4 v 6, E3, Q2, Final) and Silver Cup
 *   for 7 to 10 (7 v 10, 8 v 9, final).
 * - `second_groups`: new groups from each group's top places (`second`), then a knockout of their winners.
 */
export function leaguePlayoffPlan(plan: PlayoffPlan, options: { teams: number; groupCount: number; second?: SecondStage | undefined }): PlayoffSpec[] {
  switch (plan) {
    case 'seeded': {
      if (options.teams < 2) return [];
      const bracket = seededKnockout(Array.from({ length: options.teams }, (_, i) => String(i + 1)));
      const first = bracket.rounds[0] ?? [];
      return knockout(first.map((m) => [m.slots[0].bye ? null : rank(m.slots[0].source.type === 'seed' ? m.slots[0].source.seed : 0), m.slots[1].bye ? null : rank(m.slots[1].source.type === 'seed' ? m.slots[1].source.seed : 0)] as const));
    }
    case 'cross_groups': {
      const groups = Math.max(1, options.groupCount);
      if (groups === 1) return knockout([[rank(1, 0), rank(2, 0)]]);
      // Three, five, six ... groups: every first, then every second, seeded with byes for the top seeds.
      if ((groups & (groups - 1)) !== 0) {
        const at = (s: { bye: boolean; source: { type: string; group?: number; position?: number } }) => (s.bye ? null : rank(s.source.position ?? 1, s.source.group ?? 0));
        return knockout((groupKnockout(groups, 2).rounds[0] ?? []).map((m) => [at(m.slots[0]), at(m.slots[1])] as const));
      }
      const pairs: [TieSource, TieSource][] = [];
      for (let g = 0; g + 1 < groups; g += 2) {
        pairs.push([rank(1, g), rank(2, g + 1)]);
        pairs.push([rank(1, g + 1), rank(2, g)]);
      }
      return knockout(pairs);
    }
    case 'page':
      return [
        { key: 'Q1', cup: 'main', stage: 'qualifier', round: 1, sources: [rank(1), rank(2)] },
        { key: 'E1', cup: 'main', stage: 'eliminator', round: 1, sources: [rank(3), rank(4)] },
        { key: 'Q2', cup: 'main', stage: 'qualifier', round: 2, sources: [loser('Q1'), winner('E1')] },
        { key: 'F', cup: 'main', stage: 'final', round: 3, sources: [winner('Q1'), winner('Q2')] },
      ];
    case 'gold_silver':
      return [
        { key: 'gold-Q1', cup: 'gold', stage: 'qualifier', round: 1, sources: [rank(1), rank(2)] },
        { key: 'gold-E1', cup: 'gold', stage: 'eliminator', round: 1, sources: [rank(3), rank(5)] },
        { key: 'gold-E2', cup: 'gold', stage: 'eliminator', round: 1, sources: [rank(4), rank(6)] },
        { key: 'silver-SF1', cup: 'silver', stage: 'semi_final', round: 1, sources: [rank(7), rank(10)] },
        { key: 'silver-SF2', cup: 'silver', stage: 'semi_final', round: 1, sources: [rank(8), rank(9)] },
        { key: 'gold-E3', cup: 'gold', stage: 'eliminator', round: 2, sources: [winner('gold-E1'), winner('gold-E2')] },
        { key: 'silver-F', cup: 'silver', stage: 'final', round: 2, sources: [winner('silver-SF1'), winner('silver-SF2')] },
        { key: 'gold-Q2', cup: 'gold', stage: 'qualifier', round: 3, sources: [loser('gold-Q1'), winner('gold-E3')] },
        { key: 'gold-F', cup: 'gold', stage: 'final', round: 4, sources: [winner('gold-Q1'), winner('gold-Q2')] },
      ];
    case 'second_groups': {
      const s = options.second ?? { qualifiersPerGroup: 2, groupsPerCup: 4, hasSilver: false };
      const teams = Math.max(1, options.groupCount) * s.qualifiersPerGroup;
      return s.hasSilver ? [...secondStageOf('gold', 'gold-', teams, s.groupsPerCup), ...secondStageOf('silver', 'silver-', teams, s.groupsPerCup)] : secondStageOf('main', '', teams, s.groupsPerCup);
    }
  }
}

/** How many teams a plan takes from the table (from each group for `cross_groups`). */
export function playoffTeams(plan: PlayoffPlan, teams: number): number {
  return plan === 'page' ? 4 : plan === 'gold_silver' ? 10 : plan === 'cross_groups' ? 2 : plan === 'second_groups' ? 0 : teams;
}

/** The places of the whole-league table that go to each cup; none for `cross_groups` (each group's top two go). */
export function playoffZones(plan: PlayoffPlan, teams: number): { cup: Cup; from: number; to: number }[] {
  if (plan === 'gold_silver') return [{ cup: 'gold', from: 1, to: 6 }, { cup: 'silver', from: 7, to: 10 }];
  if (plan === 'cross_groups' || plan === 'second_groups') return [];
  const n = playoffTeams(plan, teams);
  return n >= 2 ? [{ cup: 'main', from: 1, to: n }] : [];
}

export interface PlayoffTables {
  /** Team ids of the whole league's table, first place first. */
  league: readonly string[];
  /** Team ids of each group's table, Group A first. */
  groups: readonly (readonly string[])[];
  /** Each cup's qualifiers of the `second_groups` plan, best first in the whole table. */
  qualifiers?: Partial<Record<Cup, readonly string[]>>;
  /** The second group stage's tables that are complete, by cup and group ("gold:0"). */
  second?: ReadonlyMap<string, readonly string[]>;
}

/** The teams each cup of a second group stage takes: the first `n` of every group, then the next `n`, in table order. */
export function secondStageQualifiers(tables: Pick<PlayoffTables, 'league' | 'groups'>, stage: SecondStage): Partial<Record<Cup, string[]>> {
  const n = stage.qualifiersPerGroup;
  const take = (from: number) => {
    const picked = new Set(tables.groups.flatMap((g) => g.slice(from, from + n)));
    return tables.league.filter((id) => picked.has(id));
  };
  return stage.hasSilver ? { gold: take(0), silver: take(n) } : { main: take(0) };
}

/**
 * The teams of each playoff tie that are known: places from the tables (once the round robin is over) and
 * the winner or loser of every completed tie. A side not known yet is null.
 */
export function resolvePlayoffs(
  specs: readonly Pick<PlayoffSpec, 'key' | 'sources'>[],
  tables: PlayoffTables | null,
  outcomes: ReadonlyMap<string, { winner: string; loser: string }>,
): Map<string, [string | null, string | null]> {
  const sideOf = (source: TieSource): string | null => {
    if (source.type === 'rank') {
      if (!tables) return null;
      const table = source.group === null ? tables.league : tables.groups[source.group];
      return table?.[source.rank - 1] ?? null;
    }
    if (source.type === 'qualifier') return tables?.qualifiers?.[source.cup]?.[source.rank - 1] ?? null;
    if (source.type === 'second') return tables?.second?.get(`${source.cup}:${source.group}`)?.[source.rank - 1] ?? null;
    const outcome = outcomes.get(source.key);
    return outcome ? (source.type === 'winner' ? outcome.winner : outcome.loser) : null;
  };
  return new Map(specs.map((spec) => [spec.key, [sideOf(spec.sources[0]), sideOf(spec.sources[1])]]));
}
