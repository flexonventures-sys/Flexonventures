import { memo } from 'react';
import { View } from 'react-native';
import type { CSSAnimationKeyframes } from 'react-native-reanimated';

import { motion, useReducedMotion, useTheme } from '@/theme';

import { cx } from './cx';
import { AnimatedView } from './motion/animated';
import { cssEasing } from './motion/easing';
import { Text } from './Text';

export type RallyFeedRowProps = {
  /** The score call after the rally ("6-5-1"), or the game score on a game row ("11-9"). */
  call: string;
  /** "Rally to Sen / Mehta." or "Game 1 to Sen / Mehta". */
  text: string;
  /** "Point", "Side out", "Second server": shown muted after the text. */
  outcome?: string;
  /** "11:34 AM". */
  time: string;
  /** A game row is tinted and bold. */
  kind?: 'rally' | 'game';
  /** The newest row slides in with a short yellow highlight (260 ms). */
  isNew?: boolean;
  testID?: string;
};

/** One line of the rally feed: call in display type, what happened, the time. */
function RallyFeedRowView({ call, text, outcome, time, kind = 'rally', isNew = false, testID }: RallyFeedRowProps) {
  const reduced = useReducedMotion();
  const { colors } = useTheme();
  const game = kind === 'game';
  const drop: CSSAnimationKeyframes = {
    '0%': { opacity: 0, transform: [{ translateY: -10 }], backgroundColor: colors.ball },
    '40%': { opacity: 1, transform: [{ translateY: 0 }] },
    '100%': { backgroundColor: game ? colors.surface : 'transparent' },
  };
  return (
    <AnimatedView
      testID={testID}
      accessible
      accessibilityLabel={`${call}. ${text}${outcome ? ` ${outcome}.` : text.endsWith('.') ? '' : '.'} ${time}`}
      className={cx('flex-row items-baseline gap-2.5 border-b border-line-soft py-[11px]', game && '-mx-4 bg-surface px-4 md:-mx-6 md:px-6')}
      style={isNew && !reduced ? { animationName: drop, animationDuration: motion.duration.medium, animationTimingFunction: cssEasing.out } : undefined}
    >
      <Text variant="display-md" className="w-[66px] text-[22px] leading-[22px] tracking-[0.9px]">
        {call}
      </Text>
      <Text variant="body" className={cx('min-w-0 flex-1 text-[14.5px]', game && 'font-sans-bold')}>
        {text}
        {outcome ? (
          <Text variant="body" tone="muted" className="text-[14.5px]">
            {` ${outcome}`}
          </Text>
        ) : null}
      </Text>
      <View>
        <Text variant="meta" tone="muted" numeric className="text-[12.5px]">
          {time}
        </Text>
      </View>
    </AnimatedView>
  );
}

/** Memoised: every prop is a string or flag, so a new rally re-renders only the new row, not the whole feed. */
export const RallyFeedRow = memo(RallyFeedRowView);
