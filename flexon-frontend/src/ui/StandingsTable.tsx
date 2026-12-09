import { View } from 'react-native';

import { kit } from '@/copy/en';

import { cx } from './cx';
import { Text } from './Text';

export type StandingsRow = {
  rank: number;
  team: string;
  played: number;
  won: number;
  lost: number;
  /** Point difference, signed: the official tie-break after head to head (D-21). */
  pointDiff: number;
  points: number;
  /** Goes through to the knockout: a green edge on the left. */
  qualifies?: boolean;
  /** The viewer's own team, in bold. */
  mine?: boolean;
};

export type StandingsTableProps = {
  title: string;
  rows: readonly StandingsRow[];
  testID?: string;
};

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

const cols: readonly { key: 'played' | 'won' | 'lost' | 'pointDiff' | 'points'; label: string; name?: string }[] = [
  { key: 'played', label: kit.standings.played },
  { key: 'won', label: kit.standings.won },
  { key: 'lost', label: kit.standings.lost },
  { key: 'pointDiff', label: kit.standings.pointDiff, name: kit.standings.pointDiffName },
  { key: 'points', label: kit.standings.points },
];

/**
 * A group or league table: rank, team, played, won, lost, point difference ("+/-", spoken "Point difference", the
 * same label in every table), points; qualifiers have a green edge. Small figures are in the text face.
 */
export function StandingsTable({ title, rows, testID }: StandingsTableProps) {
  const shown = cols;
  return (
    <View testID={testID} role="table" accessibilityLabel={title} className="border-t border-line">
      <View role="row" className="h-9 flex-row items-center border-b border-line pl-3">
        <Text role="columnheader" variant="meta" tone="muted" className="w-6">
          #
        </Text>
        <Text role="columnheader" variant="meta" tone="muted" className="flex-1">
          {kit.standings.team}
        </Text>
        {shown.map((c) => (
          <Text key={c.key} role="columnheader" variant="meta-strong" tone="muted" accessibilityLabel={c.name} className="w-8 text-right md:w-12">
            {c.label}
          </Text>
        ))}
      </View>
      {rows.map((row) => (
        <View
          key={row.team}
          role="row"
          accessibilityLabel={`${row.rank}. ${row.team}${row.qualifies ? `, ${kit.standings.qualifies}` : ''}`}
          className="min-h-[48px] flex-row items-center border-b border-line-soft pl-3"
        >
          <View className={cx('absolute bottom-0 left-0 top-0 w-1', row.qualifies ? 'bg-ok-fill' : undefined)} />
          <Text role="cell" variant="figure-xs" tone="muted" className="w-6">
            {row.rank}
          </Text>
          <Text role="cell" variant="body" numberOfLines={2} className={cx('min-w-0 flex-1 py-1 text-base leading-tight', row.mine && 'font-sans-bold')}>
            {row.team}
          </Text>
          {shown.map((c) => (
            <Text key={c.key} role="cell" variant={c.key === 'points' ? 'figure-sm' : 'figure-xs'} className="w-8 text-right md:w-12">
              {c.key === 'pointDiff' ? signed(row.pointDiff) : row[c.key]}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}
