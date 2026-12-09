import { View } from 'react-native';

import { cx } from './cx';
import { Text } from './Text';

export type StatTileProps = {
  label: string;
  value: string | number;
  /** A short note under the value: "+0.12 this month". */
  note?: string;
  noteTone?: 'muted' | 'ok' | 'live';
  /** On the dark slab (player feature card). */
  onSlab?: boolean;
  /** Draw the number in ball yellow (a rating). */
  highlight?: boolean;
  /** In a row of three inside a card: no minimum width and less padding, so a phone fits all three. */
  compact?: boolean;
  testID?: string;
};

/** One big number with its label: player stats, money totals. */
export function StatTile({ label, value, note, noteTone = 'muted', onSlab = false, highlight = false, compact = false, testID }: StatTileProps) {
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={`${label}: ${value}${note ? `, ${note}` : ''}`}
      className={cx(
        'justify-between',
        compact ? 'min-w-0 flex-1 px-2 py-2' : 'min-w-[120px] flex-1 p-4',
        onSlab ? 'bg-slab-2' : 'bg-surface shadow-card',
      )}
    >
      <Text variant="meta" tone={onSlab ? 'on-slab-muted' : 'muted'}>
        {label}
      </Text>
      {/* The number sits at the foot, so tiles in a row line their numbers up whatever their labels wrap to. */}
      <View>
        <Text
          variant="stamp"
          tone={highlight ? (onSlab ? 'ball' : 'court') : onSlab ? 'on-slab' : 'default'}
          className="mt-1.5"
        >
          {value}
        </Text>
        {note ? (
          <Text variant="meta" tone={onSlab && noteTone === 'muted' ? 'on-slab-muted' : noteTone} className="mt-1">
            {note}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
