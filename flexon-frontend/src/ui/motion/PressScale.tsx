import { useState, type ReactNode } from 'react';
import type { GestureResponderEvent, PressableProps, StyleProp, ViewStyle } from 'react-native';

import { motion, useReducedMotion } from '@/theme';

import { AnimatedPressable } from './animated';
import { cssEasing } from './easing';

export type PressScaleProps = Omit<PressableProps, 'style' | 'children'> & {
  children?: ReactNode;
  className?: string;
  style?: StyleProp<ViewStyle>;
  /** Scale while pressed: 0.97 for controls (token), 0.975 for cards. */
  scaleTo?: number;
};

/**
 * A Pressable that shrinks a little while pressed (130 ms, ease out), so every
 * card and button confirms the touch. Instant under reduced motion.
 */
export function PressScale({
  scaleTo = motion.pressScale,
  className,
  style,
  onPressIn,
  onPressOut,
  disabled,
  children,
  ...rest
}: PressScaleProps) {
  const [pressed, setPressed] = useState(false);
  const reduced = useReducedMotion();
  const scale = pressed && !disabled && !reduced ? scaleTo : 1;

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(event: GestureResponderEvent) => {
        setPressed(true);
        onPressIn?.(event);
      }}
      onPressOut={(event: GestureResponderEvent) => {
        setPressed(false);
        onPressOut?.(event);
      }}
      className={className}
      style={[
        {
          transform: [{ scale }],
          transitionProperty: 'transform',
          transitionDuration: reduced ? 0 : motion.duration.press,
          transitionTimingFunction: cssEasing.out,
        },
        style,
      ]}
    >
      {children}
    </AnimatedPressable>
  );
}
