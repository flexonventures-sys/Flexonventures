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

export type KVProps = { items: readonly KVItem[]; testID?: string };

const tones = { default: 'default', ok: 'ok', warn: 'warn', live: 'live' } as const;

/** The stat grid: one row of cells with hairlines, a label over a display number. */
export function KV({ items, testID }: KVProps) {
  return (
    <View testID={testID} className="flex-row border border-line">
      {items.map((item, i) => (
        <View
          key={item.label}
          accessible
          accessibilityLabel={`${item.label}: ${item.value}${item.unit ? ` ${item.unit}` : ''}`}
          className={cx('min-w-0 flex-1 pb-2.5 pl-2.5 pr-1.5 pt-[9px] md:px-3.5 md:pb-3.5 md:pt-3', i > 0 ? 'border-l border-line' : undefined)}
        >
          <Text variant="meta" tone="muted" numberOfLines={1} className="text-[12px]">
            {item.label}
          </Text>
          <View className="mt-[5px] flex-row flex-wrap items-end gap-1">
            {item.rolling ? (
              <RollingNumber value={item.value} variant="card" tone={tones[item.tone ?? 'default']} textClassName="md:text-[34px] md:leading-[34px]" />
            ) : (
              <Text variant="card" tone={tones[item.tone ?? 'default']} className="md:text-[34px] md:leading-[34px]">
                {item.value}
              </Text>
            )}
            {item.unit ? (
              <Text variant="meta" tone="muted" className="pb-[3px] text-[12px] leading-[12px]">
                {item.unit}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}
