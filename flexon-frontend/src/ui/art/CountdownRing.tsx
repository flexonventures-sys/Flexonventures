import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { kitStyle, useReducedMotion, useTheme } from '@/theme';

import { Text } from '../Text';
import { easing } from '../motion/easing';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const R = 56;
const C = 2 * Math.PI * R;

/** `1122` seconds -> `18:42`. */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

export type CountdownRingProps = {
  /** Seconds left. */
  secondsLeft: number;
  /** Length of the whole window in seconds (30 minutes for a lineup). */
  totalSeconds: number;
  /** Line under the time: "left to submit". */
  caption: string;
  /** Spoken label of the timer. */
  accessibilityLabel: string;
  size?: number;
};

/**
 * A ring that empties as a window closes; the arc ticks smoothly between
 * seconds (1 s linear), and jumps under reduced motion.
 */
export function CountdownRing({ secondsLeft, totalSeconds, caption, accessibilityLabel, size = 128 }: CountdownRingProps) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const fraction = totalSeconds > 0 ? Math.min(1, Math.max(0, secondsLeft / totalSeconds)) : 0;
  const offset = useSharedValue(C * (1 - fraction));

  useEffect(() => {
    const target = C * (1 - fraction);
    offset.value = reduced ? target : withTiming(target, { duration: 1000, easing: easing.linear });
  }, [fraction, reduced, offset]);

  const arc = useAnimatedProps(() => ({ strokeDashoffset: offset.value }));
  const time = formatCountdown(secondsLeft);

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 128 128" style={{ transform: [{ rotate: '-90deg' }] }} aria-hidden>
        <Circle cx={64} cy={64} r={R} fill="none" stroke={colors['slab-3']} strokeWidth={7} />
        <AnimatedCircle
          cx={64}
          cy={64}
          r={R}
          fill="none"
          stroke={colors.ball}
          strokeWidth={7}
          strokeLinecap="round"
          strokeDasharray={`${C} ${C}`}
          animatedProps={arc}
        />
      </Svg>
      <View className="absolute inset-0 items-center justify-center">
        <Text
          variant="num-lg"
          tone="ball"
          className={kitStyle.numerals === 'score' ? 'text-display-title' : 'font-display-black text-display-section-md leading-[36px]'}
          role="timer"
          accessibilityLabel={`${accessibilityLabel}: ${time}`}
        >
          {time}
        </Text>
        <Text variant="caption" tone="on-slab-muted" className="mt-0.5">
          {caption}
        </Text>
      </View>
    </View>
  );
}
