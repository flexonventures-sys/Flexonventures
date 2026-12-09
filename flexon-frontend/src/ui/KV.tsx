import { View } from 'react-native';

import { cx } from './cx';
import { RollingNumber } from './motion/RollingNumber';
import { Text } from './Text';

export type KVItem = {
  label: string;
  value: string | number;
  /** Small unit after the value: "of 42", "PM". */
  unit?: string;
  tone?: 'default' | 'ok' | 'warn' | 'live';
  /** Roll the digits when the value changes. */
  rolling?: boolean;
};

export type KVProps = {
  items: readonly (KVItem & {
    /** How the value reads: a big figure, or words (a name, a status). Default: a figure when it looks like one. */
    kind?: 'number' | 'text';
  })[];
  /** The grid shares its row with a panel from lg: it keeps its narrow layout until xl. */
  besidePanel?: boolean;
  testID?: string;
};

const tones = { default: 'default', ok: 'ok', warn: 'warn', live: 'live' } as const;

/** A value that reads as a figure: a number, an amount, a time, a score, a percentage. */
export const isFigure = (value: string | number): boolean =>
  typeof value === 'number' || /^[\u20b9+\-\u2212]?\s?\d[\d,.:\s%\u2013\-\u2212/]*$/.test(value);

/**
 * The stat grid: cells with hairlines, a label over a big figure (or over words when the value is not a figure).
 * Up to two cells share one row; three stack on a phone and sit in a row from md; four make two rows of two on a
 * phone and one row from md.
 */
export function KV({ items, besidePanel = false, testID }: KVProps) {
  const many = items.length > 2;
  const three = items.length === 3;
  const four = items.length === 4;
  const layout = besidePanel
    ? three
      ? 'grid auto-rows-fr grid-cols-1 md:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3'
      : four
        ? 'grid auto-rows-fr grid-cols-2 md:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4'
        : 'flex-row flex-wrap'
    : four
      ? 'grid auto-rows-fr grid-cols-2 md:grid-cols-4'
      : 'flex-row flex-wrap';
  return (
    <View testID={testID} className={cx(layout, 'border-l border-t border-line')}>
      {items.map((item) => {
        const tone = tones[item.tone ?? 'default'];
        const figure = (item.kind ?? (isFigure(item.value) ? 'number' : 'text')) === 'number';
        return (
          <View
            key={item.label}
            accessible
            accessibilityLabel={`${item.label}: ${item.value}${item.unit ? ` ${item.unit}` : ''}`}
            className={cx(
              'min-w-0 border-b border-r border-line px-3 pb-3 pt-2 md:px-4 md:pb-4 md:pt-3',
              many ? cx(three ? 'basis-full' : 'grow basis-1/2', 'md:flex-1 md:basis-0') : 'flex-1',
            )}
          >
            <Text variant="meta" tone="muted" className="text-2xs">
              {item.label}
            </Text>
            <View className="mt-1 flex-row flex-wrap items-baseline gap-1">
              {item.rolling ? (
                <RollingNumber value={item.value} variant="num-card" tone={tone} textClassName="md:text-display-kv" />
              ) : figure ? (
                <Text variant="num-card" tone={tone} className="max-w-full md:text-display-kv">
                  {item.value}
                </Text>
              ) : (
                <Text variant="body-strong" tone={tone} className="max-w-full text-lg">
                  {item.value}
                </Text>
              )}
              {item.unit ? (
                <Text variant="meta" tone="muted" className="text-2xs leading-[12px]">
                  {item.unit}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
