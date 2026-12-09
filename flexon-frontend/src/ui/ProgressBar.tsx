import { View } from 'react-native';

import { cx } from './cx';
import { slantEnds } from './slant';
import { Text } from './Text';

export type ProgressBarProps = {
  /** 0 to 1. */
  value: number;
  /** The line under the bar: "50 of 80 places taken, closes 18 Oct". */
  label?: string;
  /** Spoken value when it differs from the label. */
  accessibilityLabel?: string;
  tone?: 'default' | 'ok' | 'court';
  testID?: string;
};

/** The places bar: a 6 px square track filled to the value. Static (D-19). */
export function ProgressBar({ value, label, accessibilityLabel, tone = 'default', testID }: ProgressBarProps) {
  const v = Math.min(1, Math.max(0, value));
  return (
    <View testID={testID}>
      <View
        accessible
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(v * 100)}
        accessibilityLabel={accessibilityLabel ?? label}
        className="h-1.5 overflow-hidden rounded-box bg-line"
      >
        <View
          className={cx('h-full', tone === 'ok' ? 'bg-ok-fill' : tone === 'court' ? 'bg-court' : 'bg-primary')}
          style={[{ width: `${v * 100}%` }, slantEnds(4)]}
        />
      </View>
      {label ? (
        <Text variant="meta" tone="muted" className="mt-2">
          {label}
        </Text>
      ) : null}
    </View>
  );
}
