import { View } from 'react-native';

import { Icon, type IconName } from './art/Icon';
import { cx } from './cx';
import { PressScale } from './motion/PressScale';
import { Text } from './Text';

export type RowProps = {
  title: string;
  meta?: string;
  icon?: IconName;
  /** A yellow icon tile for things that need attention. */
  attention?: boolean;
  onPress?: () => void;
  /** Hide the chevron for rows that do not navigate. */
  chevron?: boolean;
  /** Trailing content in place of the chevron (a number, a tag). */
  trailing?: React.ReactNode;
  accessibilityLabel?: string;
  testID?: string;
};

/** A list row: square icon tile, title and meta, chevron. "Needs you" items, settings. */
export function Row({ title, meta, icon, attention = false, onPress, chevron = true, trailing, accessibilityLabel, testID }: RowProps) {
  const body = (
    <>
      {icon ? (
        <View className={cx('h-11 w-11 items-center justify-center rounded-box', attention ? 'bg-ball' : 'bg-surface')}>
          <Icon name={icon} tone={attention ? 'on-ball' : 'text'} />
        </View>
      ) : null}
      <View className="min-w-0 flex-1">
        <Text variant="body-strong" className="leading-[20px]">
          {title}
        </Text>
        {meta ? (
          <Text variant="body-sm" tone="muted" className="text-[13px]">
            {meta}
          </Text>
        ) : null}
      </View>
      {trailing ?? (chevron && onPress ? <Icon name="chev" size={18} tone="muted" strokeWidth={2.4} /> : null)}
    </>
  );
  const cls = 'min-h-[64px] w-full flex-row items-center gap-3.5 border-b border-line-soft py-3';
  if (!onPress) {
    return (
      <View testID={testID} className={cls}>
        {body}
      </View>
    );
  }
  return (
    <PressScale
      testID={testID}
      role="button"
      accessibilityLabel={accessibilityLabel ?? (meta ? `${title}, ${meta}` : title)}
      onPress={onPress}
      scaleTo={0.975}
      className={cls}
    >
      {body}
    </PressScale>
  );
}
