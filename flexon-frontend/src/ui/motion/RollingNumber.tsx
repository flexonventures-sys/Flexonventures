import { useState } from 'react';
import { Platform, View } from 'react-native';
import type { CSSAnimationKeyframes } from 'react-native-reanimated';

import { motion, useReducedMotion } from '@/theme';

import { Text, type TextTone, type TextVariant } from '../Text';
import { AnimatedView } from './animated';
import { cssEasing } from './easing';

export type RollDirection = 'up' | 'down';

/**
 * Which way digits roll: up when a value grows, down when it shrinks (an undo).
 * Non-numeric values (a score call such as `6-6-2`) roll up unless told otherwise.
 */
export function rollDirection(prev: string, next: string, override?: RollDirection): RollDirection {
  if (override) return override;
  const a = Number(prev);
  const b = Number(next);
  if (prev !== '' && next !== '' && Number.isFinite(a) && Number.isFinite(b) && b < a) return 'down';
  return 'up';
}

const keyframes: Record<RollDirection, { enter: CSSAnimationKeyframes; exit: CSSAnimationKeyframes }> = {
  up: {
    enter: { from: { transform: [{ translateY: '115%' }] }, to: { transform: [{ translateY: '0%' }] } },
    exit: { from: { transform: [{ translateY: '0%' }] }, to: { transform: [{ translateY: '-115%' }] } },
  },
  down: {
    enter: { from: { transform: [{ translateY: '-115%' }] }, to: { transform: [{ translateY: '0%' }] } },
    exit: { from: { transform: [{ translateY: '0%' }] }, to: { transform: [{ translateY: '115%' }] } },
  },
};

export type RollingNumberProps = {
  value: number | string;
  /** Force a direction, e.g. `down` for a score call after Undo. Numbers decide on their own. */
  direction?: RollDirection;
  variant?: TextVariant;
  tone?: TextTone;
  /** Classes for each digit's text (size overrides, colour). */
  textClassName?: string;
  /** Classes for the row (layout, a fill such as the yellow score box). */
  className?: string;
  /** Extra room above and below the digits so tall glyphs are not clipped (px). */
  clipPad?: number;
  /** Spoken value; defaults to the value itself. */
  accessibilityLabel?: string;
  testID?: string;
};

type RollState = { cur: string; old: string | null; dir: RollDirection; gen: number };

/**
 * A number whose changed digits roll: the old digit leaves and the new one
 * arrives from below (up) or above (down). Unchanged digits stay still. Under
 * reduced motion the value swaps instantly.
 */
export function RollingNumber({
  value,
  direction,
  variant = 'display-md',
  tone = 'default',
  textClassName,
  className,
  clipPad = 0,
  accessibilityLabel,
  testID,
}: RollingNumberProps) {
  const text = String(value);
  const reduced = useReducedMotion();
  const [state, setState] = useState<RollState>({ cur: text, old: null, dir: 'up', gen: 0 });

  // Derive the previous value during render (React's pattern for "previous props").
  if (state.cur !== text) {
    setState({ cur: text, old: state.cur, dir: rollDirection(state.cur, text, direction), gen: state.gen + 1 });
  }

  const { cur, old, dir, gen } = state.cur === text ? state : { ...state, cur: text, old: null };
  const frames = keyframes[dir];
  const chars = cur.split('');

  return (
    <View
      accessible
      // Web: a name on a plain div is prohibited and ignored by screen readers; `img` is the role for one value
      // drawn from parts (the digits below are hidden). Native reads the label from `accessible` alone.
      role={Platform.OS === 'web' ? 'img' : undefined}
      accessibilityLabel={accessibilityLabel ?? cur}
      testID={testID}
      className={className}
      style={{ flexDirection: 'row' }}
    >
      {chars.map((char, i) => {
        const fromRight = chars.length - 1 - i;
        const oldChar = old === null ? undefined : old[old.length - 1 - fromRight];
        const changed = !reduced && old !== null && oldChar !== char;
        return (
          <View
            key={changed ? `${fromRight}-${gen}` : `${fromRight}`}
            aria-hidden
            importantForAccessibility="no-hide-descendants"
            style={{ overflow: 'hidden', paddingVertical: clipPad, marginVertical: -clipPad }}
            testID={changed ? `roll-${dir}` : undefined}
          >
            {changed ? (
              <AnimatedView
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: clipPad,
                  animationName: frames.exit,
                  animationDuration: motion.duration.roll,
                  animationTimingFunction: cssEasing.out,
                  animationFillMode: 'both',
                }}
              >
                <Text variant={variant} tone={tone} className={textClassName}>
                  {oldChar ?? ' '}
                </Text>
              </AnimatedView>
            ) : null}
            <AnimatedView
              style={
                changed
                  ? {
                      animationName: frames.enter,
                      animationDuration: motion.duration.roll,
                      animationTimingFunction: cssEasing.out,
                      animationFillMode: 'both',
                    }
                  : undefined
              }
            >
              <Text variant={variant} tone={tone} className={textClassName}>
                {char}
              </Text>
            </AnimatedView>
          </View>
        );
      })}
    </View>
  );
}
