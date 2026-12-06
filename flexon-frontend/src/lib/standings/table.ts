import type { Pair, Side, StandingsOptions, TieBreak } from '@/contract/rules';

/** One finished contest between two table entries, whatever it is made of. */
export interface Contest {
  sides: readonly [string, string];
  /** Null for a drawn league tie. */
  winner: Side | null;
  matches: Pair;
  games: Pair;
  points: Pair;
  /** The side that withdrew from the event in this contest (23.B), if any. */
  withdrew?: Side | null;
  /** Production: table points each side earned here, when the league does not give them per win. */
  tablePoints?: Pair;
}

export interface Tally {
  id: string;
  played: number;
  won: number;
  lost: number;
  drawn: number;
  matchesFor: number;
  matchesAgainst: number;
  matchDiff: number;
  gamesFor: number;
  gamesAgainst: number;
  gameDiff: number;
  pointsFor: number;
  pointsAgainst: number;
  pointDiff: number;
  tablePoints: number;
}

export type Ranked = Tally & { rank: number; qualifies: boolean; decidedBy: TieBreak | null; removed: boolean };

/**
 * A tie-break: its name and, for a group of tied entries, the value of each
 * entry (higher is better). It breaks the tie when the values are not all equal.
 */
export type Criterion<T> = readonly [name: TieBreak, value: (group: readonly T[]) => (item: T) => number];

export interface Placed<T> {
  item: T;
  /** What put this entry below the one above it inside the tied group; null for the first. */
  by: TieBreak | null;
}

/**
 * Ranks entries level on matches won (15.B.4): the first criterion that
 * separates any of them ranks all of them; entries still level after it are
 * ranked again from the first criterion, among themselves only. What nothing
 * separates goes to the organiser's order, then by id (`unresolved`).
 */
export function rankTied<T extends { id: string }>(
  group: readonly T[],
  criteria: readonly Criterion<T>[],
  manualOrder: readonly string[],
): Placed<T>[] {
  if (group.length <= 1) return group.map((item) => ({ item, by: null }));
  for (const [name, valueIn] of criteria) {
    const value = valueIn(group);
    const levels = [...new Set(group.map(value))].sort((a, b) => b - a);
    if (levels.length === 1) continue;
    return levels.flatMap((level, i) =>
      rankTied(
        group.filter((item) => value(item) === level),
        criteria,
        manualOrder,
      ).map((placed, k) => (k === 0 ? { item: placed.item, by: i === 0 ? null : name } : placed)),
    );
  }
  const manual = (item: T) => {
    const at = manualOrder.indexOf(item.id);
    return at === -1 ? Number.POSITIVE_INFINITY : at;
  };
  const sorted = [...group].sort((x, y) => manual(x) - manual(y) || (x.id < y.id ? -1 : 1));
  return sorted.map((item, i) => {
    const above = sorted[i - 1];
    if (!above) return { item, by: null };
    const both = Number.isFinite(manual(above)) && Number.isFinite(manual(item));
    return { item, by: both ? 'manual' : 'unresolved' };
  });
}

const blank = (id: string): Tally => ({
  id,
  played: 0,
  won: 0,
  lost: 0,
  drawn: 0,
  matchesFor: 0,
  matchesAgainst: 0,
  matchDiff: 0,
  gamesFor: 0,
  gamesAgainst: 0,
  gameDiff: 0,
  pointsFor: 0,
  pointsAgainst: 0,
  pointDiff: 0,
  tablePoints: 0,
});

/**
 * Builds a ranked table (D-21). Order: table points (matches won); then the
 * official tie-breaks of 15.B.4.b to f among the level entries (`rankTied`);
 * then the organiser's order. Entries withdrawn, retired or forfeited from the
 * event (15.B.4.a) are listed last, with none of their results counted for
 * anyone, and never qualify. The result does not depend on the order of the inputs.
 */
export function buildTable(
  ids: readonly string[],
  contests: readonly Contest[],
  options: StandingsOptions,
): Ranked[] {
  const { pointsPerWin = 2, pointsPerDraw = 1, qualifiers = 2, manualOrder = [], removed = [], tieBreaks = 'official' } = options;
  const known = new Set(ids);
  const out = new Set(removed.filter((id) => known.has(id)));
  for (const contest of contests) {
    const quitter = contest.withdrew === undefined || contest.withdrew === null ? null : contest.sides[contest.withdrew];
    if (quitter !== null && known.has(quitter)) out.add(quitter);
  }
  const tallies = new Map(ids.filter((id) => !out.has(id)).map((id) => [id, blank(id)]));
  // A contest against an entry outside this table, or a removed one, does not count.
  const counted = contests.filter((c) => tallies.has(c.sides[0]) && tallies.has(c.sides[1]));

  for (const contest of counted) {
    ([0, 1] as const).forEach((side) => {
      const row = tallies.get(contest.sides[side]) as Tally;
      const other: Side = side === 0 ? 1 : 0;
      row.played += 1;
      if (contest.winner === null) row.drawn += 1;
      else if (contest.winner === side) row.won += 1;
      else row.lost += 1;
      row.matchesFor += contest.matches[side];
      row.matchesAgainst += contest.matches[other];
      row.gamesFor += contest.games[side];
      row.gamesAgainst += contest.games[other];
      row.pointsFor += contest.points[side];
      row.pointsAgainst += contest.points[other];
      if (contest.tablePoints) row.tablePoints += contest.tablePoints[side];
      else row.tablePoints += contest.winner === null ? pointsPerDraw : contest.winner === side ? pointsPerWin : 0;
    });
  }
  for (const row of tallies.values()) {
    row.matchDiff = row.matchesFor - row.matchesAgainst;
    row.gameDiff = row.gamesFor - row.gamesAgainst;
    row.pointDiff = row.pointsFor - row.pointsAgainst;
    // A trump lost can take a team below zero; the table shows no less than nothing.
    row.tablePoints = Math.max(0, row.tablePoints);
  }

  /** Sums, for each entry, `score` over its contests against the entries `against` names. */
  const against = (scoreOf: (contest: Contest, side: Side) => number, opponents: (id: string) => boolean) => {
    const totals = new Map<string, number>();
    for (const contest of counted) {
      ([0, 1] as const).forEach((side) => {
        const [me, them] = [contest.sides[side], contest.sides[side === 0 ? 1 : 0]];
        if (opponents(them)) totals.set(me, (totals.get(me) ?? 0) + scoreOf(contest, side));
      });
    }
    return (row: Tally) => totals.get(row.id) ?? 0;
  };
  const record = (contest: Contest, side: Side) => (contest.winner === null ? 0 : contest.winner === side ? 1 : -1);
  const margin = (contest: Contest, side: Side) => contest.points[side] - contest.points[side === 0 ? 1 : 0];
  const among = (group: readonly Tally[]) => {
    const members = new Set(group.map((row) => row.id));
    return (id: string) => members.has(id);
  };
  /** The entries with the next-highest number of wins above the group (15.B.4.e); none for the top group. */
  const nextHighest = (group: readonly Tally[]) => {
    const level = (group[0] as Tally).tablePoints;
    const above = [...tallies.values()].map((r) => r.tablePoints).filter((p) => p > level);
    const next = Math.min(...above);
    return (id: string) => (tallies.get(id) as Tally).tablePoints === next;
  };

  const official: readonly Criterion<Tally>[] = [
    ['head_to_head', (group) => against(record, among(group))],
    ['point_difference', () => (row) => row.pointDiff],
    ['head_to_head_point_difference', (group) => against(margin, among(group))],
    ['next_highest_point_difference', (group) => against(margin, nextHighest(group))],
    ['points_scored', () => (row) => row.pointsFor],
  ];
  // Production preset: matches won inside ties, point difference, fewer points conceded; then the organiser's decider.
  const matchesPoints: readonly Criterion<Tally>[] = [
    ['matches_won', () => (row) => row.matchesFor],
    ['point_difference', () => (row) => row.pointDiff],
    ['fewer_points_against', () => (row) => -row.pointsAgainst],
  ];
  const criteria = tieBreaks === 'matches_points' ? matchesPoints : official;

  const byPoints = new Map<number, Tally[]>();
  for (const row of tallies.values()) {
    byPoints.set(row.tablePoints, [...(byPoints.get(row.tablePoints) ?? []), row]);
  }
  const ranked: Ranked[] = [];
  for (const points of [...byPoints.keys()].sort((a, b) => b - a)) {
    for (const { item, by } of rankTied(byPoints.get(points) as Tally[], criteria, manualOrder)) {
      ranked.push({ ...item, rank: ranked.length + 1, qualifies: ranked.length < qualifiers, decidedBy: by, removed: false });
    }
  }
  for (const id of [...out].sort()) {
    ranked.push({ ...blank(id), rank: ranked.length + 1, qualifies: false, decidedBy: null, removed: true });
  }
  return ranked;
}
