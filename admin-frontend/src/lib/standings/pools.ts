import type { StandingRow, TieBreak } from '@/contract/rules';

import { type Criterion, rankTied } from './table';

export interface PoolRow {
  /** 0-based pool (group) index. */
  pool: number;
  /** Entries in that pool. */
  poolSize: number;
  row: Pick<StandingRow, 'id' | 'won' | 'pointDiff' | 'pointsFor'>;
}

export interface PoolRank {
  id: string;
  pool: number;
  /** 1-based place among the rows compared. */
  rank: number;
  decidedBy: TieBreak | null;
}

type Item = PoolRow & { id: string };

/**
 * Ranks entries from different pools against each other, for example the
 * best runners-up: matches won, then point difference (15.B.4.c) and points
 * scored (15.B.4.f), which the rulebook does not apply across pools of unequal
 * size; then the organiser's order. Head-to-head measures cannot apply: the
 * entries never met.
 */
export function rankAcrossPools(rows: readonly PoolRow[], options: { manualOrder?: readonly string[] } = {}): PoolRank[] {
  const equalPools = (group: readonly Item[]) => group.every((item) => item.poolSize === group[0]?.poolSize);
  const when =
    (name: TieBreak, value: (item: Item) => number): Criterion<Item> =>
      [name, (group) => (item) => (equalPools(group) ? value(item) : 0)];
  const criteria = [when('point_difference', (i) => i.row.pointDiff), when('points_scored', (i) => i.row.pointsFor)];
  const items: Item[] = rows.map((r) => ({ ...r, id: r.row.id }));
  const ranked: PoolRank[] = [];
  for (const won of [...new Set(items.map((i) => i.row.won))].sort((a, b) => b - a)) {
    const level = items.filter((i) => i.row.won === won);
    for (const { item, by } of rankTied(level, criteria, options.manualOrder ?? [])) {
      ranked.push({ id: item.id, pool: item.pool, rank: ranked.length + 1, decidedBy: by });
    }
  }
  return ranked;
}
