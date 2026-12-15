import { View } from 'react-native';
import type { CSSAnimationKeyframes } from 'react-native-reanimated';

import { kit } from '@/copy/en';
import { motion, useReducedMotion } from '@/theme';

import { cx } from './cx';
import { AnimatedView } from './motion/animated';
import { cssEasing } from './motion/easing';
import type { Side } from './ScoreLines';
import { Text } from './Text';

const grow: CSSAnimationKeyframes = { from: { transform: [{ scaleY: 0 }] }, to: { transform: [{ scaleY: 1 }] } };

export type MomentumRally = {
  /** Who won the rally. */
  winner: Side;
  /** True when it scored a point (won on serve); false for a side out or second server. */
  point: boolean;
};

export type MomentumStripProps = {
  rallies: readonly MomentumRally[];
  /** Names for the legend. */
  a: string;
  b: string;
  /** The newest bar grows in. */
  animateLast?: boolean;
  /** The line under the strip; tennis and padel count games and breaks. Default: points and side outs. */
  legend?: string;
  testID?: string;
};

/**
 * Momentum: one bar per rally in two lanes around a net line, court blue above
 * for side A and text colour below for side B. A tall bar is a point.
 */
export function MomentumStrip({ rallies, a, b, animateLast = false, legend, testID }: MomentumStripProps) {
  const reduced = useReducedMotion();
  const pointsA = rallies.filter((r) => r.winner === 'a' && r.point).length;
  const pointsB = rallies.filter((r) => r.winner === 'b' && r.point).length;
  return (
    <View testID={testID}>
      <View
        accessible
        role="img"
        accessibilityLabel={`${kit.momentum.label(rallies.length)}: ${a} won ${rallies.filter((r) => r.winner === 'a').length} rallies and ${pointsA} points, ${b} won ${rallies.filter((r) => r.winner === 'b').length} rallies and ${pointsB} points`}
        className="relative mt-1.5 h-[72px] flex-row gap-1"
      >
        <View className="absolute left-0 right-0 top-1/2 -mt-px h-0.5 bg-line" />
        {rallies.map((r, i) => {
          const isNew = animateLast && i === rallies.length - 1 && !reduced;
          return (
            <View key={i} className="relative min-w-[3px] flex-1">
              <AnimatedView
                className={cx(
                  'absolute left-0 right-0 rounded-box',
                  r.winner === 'a' ? 'border border-court-mark bg-side-a' : 'bg-text',
                )}
                style={[
                  { height: r.point ? '46%' : '19%', transformOrigin: r.winner === 'a' ? 'bottom' : 'top' },
                  r.winner === 'a' ? { bottom: '54%' } : { top: '54%' },
                  isNew
                    ? { animationName: grow, animationDuration: motion.duration.medium, animationTimingFunction: cssEasing.out }
                    : null,
                ]}
              />
            </View>
          );
        })}
      </View>
      <View className="mt-2.5 flex-row flex-wrap gap-x-3.5 gap-y-1.5">
        <View className="flex-row items-center gap-1.5">
          <View className="h-2.5 w-2.5 rounded-box border border-court-mark bg-side-a" />
          <Text variant="meta" tone="muted">
            {a}
          </Text>
        </View>
        <View className="flex-row items-center gap-1.5">
          <View className="h-2.5 w-2.5 rounded-box bg-text" />
          <Text variant="meta" tone="muted">
            {b}
          </Text>
        </View>
        <Text variant="meta" tone="muted">
          {legend ?? kit.momentum.legend}
        </Text>
      </View>
    </View>
  );
}
