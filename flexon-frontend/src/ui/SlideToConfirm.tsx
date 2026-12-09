import { useRef, useState } from 'react';
import { Platform, View, type AccessibilityActionEvent, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import type { CSSAnimationKeyframes } from 'react-native-reanimated';

import { kit } from '@/copy/en';
import { motion, useReducedMotion } from '@/theme';

import { Icon } from './art/Icon';
import { AnimatedView } from './motion/animated';
import { cssEasing } from './motion/easing';
import { Text } from './Text';

const KNOB = 52;
const PAD = 4;
/** Released past this fraction of the track, the slide confirms. */
export const CONFIRM_AT = 0.9;

const lockIn: CSSAnimationKeyframes = {
  from: { transform: [{ scale: 0.96 }], opacity: 0 },
  to: { transform: [{ scale: 1 }], opacity: 1 },
};

export type SlideToConfirmProps = {
  /** "Slide to confirm result". */
  label: string;
  onConfirm: () => void;
  /** After confirming: a green locked pill with this text ("Result locked"). */
  lockedLabel?: string;
  locked?: boolean;
  disabled?: boolean;
  /**
   * Keyboard and screen-reader path: Enter, Space and the activate action call this instead of stepping the
   * knob, so the screen can ask in a dialog (D-12). Without it they step and confirm at the end.
   */
  onKeyboardConfirm?: () => void;
  testID?: string;
};

/**
 * Drag the yellow knob to the end to confirm (released early, it springs back).
 * Keyboard and screen readers: Enter, Space or Right arrow steps it; the
 * activate action confirms at once.
 */
export function SlideToConfirm({ label, onConfirm, lockedLabel, locked = false, disabled = false, onKeyboardConfirm, testID }: SlideToConfirmProps) {
  const reduced = useReducedMotion();
  const [track, setTrack] = useState(0);
  const [fraction, setFraction] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef({ x: 0, f: 0 });
  const max = Math.max(1, track - KNOB - PAD * 2);

  const confirm = () => {
    setFraction(1);
    onConfirm();
  };

  const step = (to: number) => {
    const f = Math.min(1, to);
    setFraction(f);
    if (f >= 1) onConfirm();
  };

  if (locked) {
    return (
      <AnimatedView
        testID={testID}
        role="status"
        className="h-[60px] flex-1 flex-row items-center justify-center gap-3 rounded-pill bg-ok-fill"
        style={reduced ? undefined : { animationName: lockIn, animationDuration: motion.duration.fast, animationTimingFunction: cssEasing.out }}
      >
        <Icon name="lock" tone="on-ok" />
        <Text variant="body-strong" tone="on-ok" className="text-lg">
          {lockedLabel ?? label}
        </Text>
      </AnimatedView>
    );
  }

  const x = fraction * max;
  // The fill slides (a transform, not a width) so it stays on the compositor; it reaches the knob's far edge.
  const fill = fraction > 0 && track > 0 ? Math.min(0, ((x + KNOB + PAD) / track) * 100 - 100) : -100;
  const settle = !dragging && !reduced;
  const transition = settle
    ? { transitionDuration: motion.duration.medium, transitionTimingFunction: cssEasing.out }
    : { transitionDuration: 0 };

  return (
    <View
      testID={testID}
      onLayout={(e: LayoutChangeEvent) => setTrack(e.nativeEvent.layout.width)}
      className="relative h-[60px] flex-1 overflow-hidden rounded-pill border-[1.5px] border-slab-line bg-slab-2"
    >
      <AnimatedView
        aria-hidden
        className="absolute bottom-0 left-0 top-0 w-full rounded-pill bg-ball"
        style={{ transform: [{ translateX: `${fill}%` }], transitionProperty: 'transform', ...transition }}
      />
      <View aria-hidden className="absolute inset-0 items-center justify-center pl-11">
        <Text variant="body-strong" tone="on-slab">
          {label}
        </Text>
      </View>
      <AnimatedView
        testID={testID ? `${testID}-knob` : undefined}
        role="slider"
        accessible
        accessibilityLabel={label}
        accessibilityHint={kit.slide.hint}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(fraction * 100)}
        aria-disabled={disabled}
        focusable={!disabled}
        accessibilityActions={[{ name: 'activate' }, { name: 'increment' }]}
        onAccessibilityAction={(e: AccessibilityActionEvent) => {
          if (disabled) return;
          if (e.nativeEvent.actionName === 'activate') {
            if (onKeyboardConfirm) onKeyboardConfirm();
            else confirm();
          }
          if (e.nativeEvent.actionName === 'increment') step(fraction + 0.34);
        }}
        tabIndex={Platform.OS === 'web' && !disabled ? 0 : undefined}
        onKeyDown={(e) => {
          if (disabled) return;
          const key = e.nativeEvent.key;
          if (onKeyboardConfirm && (key === 'Enter' || key === ' ')) {
            e.preventDefault();
            onKeyboardConfirm();
          } else if (key === 'End') {
            e.preventDefault();
            step(1);
          } else if (key === 'ArrowRight' || key === 'Enter' || key === ' ') {
            e.preventDefault();
            step(fraction + 0.34);
          }
        }}
        onStartShouldSetResponder={() => !disabled}
        onMoveShouldSetResponder={() => !disabled}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e: GestureResponderEvent) => {
          start.current = { x: e.nativeEvent.pageX, f: fraction };
          setDragging(true);
        }}
        onResponderMove={(e: GestureResponderEvent) => {
          const f = start.current.f + (e.nativeEvent.pageX - start.current.x) / max;
          setFraction(Math.min(1, Math.max(0, f)));
        }}
        onResponderRelease={(e: GestureResponderEvent) => {
          setDragging(false);
          // Read from the release itself: a fast swipe can end before the last move has re-rendered.
          const f = start.current.f + (e.nativeEvent.pageX - start.current.x) / max;
          if (f >= CONFIRM_AT) confirm();
          else setFraction(0);
        }}
        onResponderTerminate={() => {
          setDragging(false);
          setFraction(0);
        }}
        className="absolute left-1 top-1 h-[52px] w-[52px] items-center justify-center rounded-full bg-ball"
        style={{ transform: [{ translateX: x }], transitionProperty: 'transform', cursor: 'grab', ...transition }}
      >
        <Icon name="arrow" size={24} tone="on-ball" strokeWidth={2.6} />
      </AnimatedView>
    </View>
  );
}
