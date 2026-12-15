import { View } from 'react-native';
import type { CSSAnimationKeyframes } from 'react-native-reanimated';

import { motion, useReducedMotion } from '@/theme';

import { Icon } from './art/Icon';
import { cx } from './cx';
import { AnimatedView } from './motion/animated';
import { cssEasing } from './motion/easing';
import { PressScale } from './motion/PressScale';
import { Text } from './Text';
import { WithInfo } from './Info';

const popIn: CSSAnimationKeyframes = {
  from: { transform: [{ scale: 0.8 }], opacity: 0 },
  to: { transform: [{ scale: 1 }], opacity: 1 },
};

export type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  /** Show a tick when selected (lineup picks); the tick pops in. */
  tick?: boolean;
  /** Small trailing note, e.g. "Coming soon". */
  note?: string;
  accessibilityLabel?: string;
  testID?: string;
};

/** A toggle pill: filters, lineup picks. Selected is solid text colour. */
export function Chip(props: ChipProps) {
  return (
    <WithInfo id={props.testID} title={props.label}>
      <ChipBody {...props} />
    </WithInfo>
  );
}

function ChipBody({ label, selected = false, onPress, disabled = false, tick = false, note, accessibilityLabel, testID }: ChipProps) {
  const reduced = useReducedMotion();
  return (
    <PressScale
      testID={testID}
      role="button"
      aria-pressed={selected}
      aria-disabled={disabled}
      accessibilityLabel={accessibilityLabel ?? (note ? `${label}, ${note}` : label)}
      disabled={disabled}
      onPress={onPress}
      className={cx(
        'min-h-[44px] flex-row items-center gap-1.5 self-start rounded-pill border-control px-4',
        selected ? 'border-primary bg-primary' : 'border-outline',
        disabled ? 'opacity-50' : undefined,
      )}
    >
      {tick && selected ? (
        <AnimatedView
          style={
            reduced
              ? undefined
              : { animationName: popIn, animationDuration: motion.duration.fast, animationTimingFunction: cssEasing.out }
          }
        >
          <Icon name="tick" size={16} tone="on-primary" strokeWidth={3} />
        </AnimatedView>
      ) : null}
      <Text variant="label" tone="inherit" className={cx(selected ? 'text-on-primary' : 'text-text')}>
        {label}
      </Text>
      {note ? (
        <View>
          <Text variant="caption" tone="inherit" className={cx('font-sans-semibold', selected ? 'text-on-primary' : 'text-muted')}>
            {note}
          </Text>
        </View>
      ) : null}
    </PressScale>
  );
}
