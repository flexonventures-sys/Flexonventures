import { useEffect, useRef } from 'react';
import { Pressable, View } from 'react-native';
import type { CSSAnimationKeyframes } from 'react-native-reanimated';

import { kit } from '@/copy/en';
import { breakpoints, motion, useReducedMotion } from '@/theme';

import { Icon, type IconName } from './art/Icon';
import { cx } from './cx';
import { AnimatedView } from './motion/animated';
import { cssEasing } from './motion/easing';
import { Text } from './Text';

const rise: CSSAnimationKeyframes = {
  from: { transform: [{ translateY: 8 }], opacity: 0 },
  to: { transform: [{ translateY: 0 }], opacity: 1 },
};

/** How far up `ToastLayer` puts a toast: on phones over the tab bar (60 px and its hairline) with a gap; from lg there is none. */
export const toastLift = (width: number) => (width >= breakpoints.lg ? 24 : 76);

/** A toast with a close control and no action goes by itself after this long. */
export const TOAST_MS = 6000;

export type ToastTone = 'default' | 'ok' | 'live';

export type ToastProps = {
  message: string;
  tone?: ToastTone;
  icon?: IconName;
  /** One action, such as Undo. It must do something real. */
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
  testID?: string;
};

/**
 * A short confirmation on the dark slab. Announced politely. It sits in a `ToastLayer`; with `onDismiss` and no
 * action it goes by itself after `TOAST_MS`. It never replaces doing the action.
 */
export function Toast({ message, tone = 'default', icon, actionLabel, onAction, onDismiss, testID }: ToastProps) {
  const reduced = useReducedMotion();
  const dismiss = useRef(onDismiss);
  useEffect(() => {
    dismiss.current = onDismiss;
  });
  const timed = Boolean(onDismiss) && !actionLabel;
  useEffect(() => {
    if (!timed) return undefined;
    const t = setTimeout(() => dismiss.current?.(), TOAST_MS);
    return () => clearTimeout(t);
  }, [timed, message]);
  const glyph: IconName | undefined = icon ?? (tone === 'ok' ? 'tick' : tone === 'live' ? 'warn' : undefined);
  return (
    <AnimatedView
      testID={testID}
      role="status"
      aria-live="polite"
      className="min-h-[48px] w-full max-w-[460px] flex-row items-center gap-2.5 rounded-pill bg-slab py-1 pl-4 pr-1"
      style={reduced ? undefined : { animationName: rise, animationDuration: motion.duration.medium, animationTimingFunction: cssEasing.out }}
    >
      {glyph ? (
        <View className={cx('h-6 w-6 items-center justify-center rounded-full', tone === 'ok' ? 'bg-ok-fill' : tone === 'live' ? 'bg-live-fill' : 'bg-slab-3')}>
          <Icon name={glyph} size={14} tone="on-slab" strokeWidth={3} />
        </View>
      ) : null}
      <Text variant="label" tone="on-slab" className="min-w-0 flex-1 py-2 text-[14px]">
        {message}
      </Text>
      {actionLabel && onAction ? (
        <Pressable role="button" accessibilityLabel={actionLabel} onPress={onAction} className="min-h-[44px] justify-center rounded-pill px-3">
          <Text variant="label-strong" tone="ball" className="text-[14px]">
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
      {onDismiss ? (
        <Pressable role="button" accessibilityLabel={kit.toast.dismiss} onPress={onDismiss} className="h-11 w-11 items-center justify-center rounded-full">
          <Icon name="x" size={18} tone="on-slab-muted" />
        </Pressable>
      ) : null}
    </AnimatedView>
  );
}
