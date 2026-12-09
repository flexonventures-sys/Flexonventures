import { View, type StyleProp, type ViewStyle } from 'react-native';

import { motion, useReducedMotion } from '@/theme';

import { cx } from '../cx';
import { AnimatedView } from './animated';
import { cssEasing } from './easing';

export type SlidingIndicatorProps = {
  /** The selected position, 0-based. */
  index: number;
  /** How many equal slots the track has. */
  count: number;
  /** Classes of the track box: its vertical position and the inset (`top-1 bottom-1 left-1 right-1`). */
  trackClassName?: string;
  /** Classes of the moving piece (colour, radius, shadow). */
  className?: string;
  /** Classes of a bar inside the moving piece, for an indicator narrower than its slot (`mx-[30%]` is a share of the slot). */
  innerClassName?: string;
  /** Style of the inner bar (a slanted end). */
  innerStyle?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * The thumb of a segmented control, the bar over the active tab, the underline
 * under a tab: one piece that slides between equal slots (260 ms, ease out).
 * It sizes itself in percentages, so it needs no measuring and renders
 * correctly in the static export.
 */
export function SlidingIndicator({
  index,
  count,
  trackClassName,
  className,
  innerClassName,
  innerStyle,
  testID,
}: SlidingIndicatorProps) {
  const reduced = useReducedMotion();
  const slots = Math.max(1, count);
  return (
    <View pointerEvents="none" aria-hidden className={cx('absolute', trackClassName)}>
      <AnimatedView
        testID={testID}
        className={cx('h-full', className)}
        style={{
          width: `${100 / slots}%`,
          transform: [{ translateX: `${Math.min(Math.max(index, 0), slots - 1) * 100}%` }],
          transitionProperty: 'transform',
          transitionDuration: reduced ? 0 : motion.duration.medium,
          transitionTimingFunction: cssEasing.out,
        }}
      >
        {innerClassName ? <View className={cx('h-full', innerClassName)} style={innerStyle} /> : null}
      </AnimatedView>
    </View>
  );
}
