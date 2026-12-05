import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import type { CSSAnimationKeyframes } from 'react-native-reanimated';

import { kit } from '@/copy/en';
import { breakpoints, motion, useReducedMotion } from '@/theme';

import { Icon } from './art/Icon';
import { cx } from './cx';
import { AnimatedView } from './motion/animated';
import { cssEasing } from './motion/easing';
import { Text } from './Text';

const fromBottom: CSSAnimationKeyframes = {
  from: { transform: [{ translateY: '100%' }] },
  to: { transform: [{ translateY: '0%' }] },
};
const fromRight: CSSAnimationKeyframes = {
  from: { transform: [{ translateX: '100%' }] },
  to: { transform: [{ translateX: '0%' }] },
};
const fadeIn: CSSAnimationKeyframes = { from: { opacity: 0 }, to: { opacity: 1 } };

export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Pinned under the content: the sheet's main action. */
  footer?: ReactNode;
  /** `auto`: bottom sheet on phones, side panel from lg. `dialog`: centred from lg. */
  variant?: 'auto' | 'dialog';
  testID?: string;
};

/**
 * A modal sheet: slides up from the bottom on phones, in from the right (or
 * centred as a dialog) from lg. Square corners. Escape, the back button, the
 * close button and the backdrop all close it.
 */
export function Sheet({ visible, onClose, title, children, footer, variant = 'auto', testID }: SheetProps) {
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const wide = width >= breakpoints.lg;
  const mode = wide ? (variant === 'dialog' ? 'dialog' : 'side') : 'bottom';
  const enter = (frames: CSSAnimationKeyframes) =>
    reduced
      ? undefined
      : { animationName: frames, animationDuration: motion.duration.medium, animationTimingFunction: cssEasing.out };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View
        className={cx(
          'flex-1',
          mode === 'bottom' ? 'justify-end' : mode === 'side' ? 'flex-row justify-end' : 'items-center justify-center p-8',
        )}
      >
        <AnimatedView className="absolute inset-0 bg-ink/50" style={enter(fadeIn)}>
          <Pressable
            testID={testID ? `${testID}-backdrop` : undefined}
            accessibilityLabel={kit.sheet.close}
            role="button"
            onPress={onClose}
            className="flex-1"
          />
        </AnimatedView>
        <AnimatedView
          testID={testID}
          role="dialog"
          aria-modal
          accessibilityLabel={title}
          className={cx(
            'rounded-none bg-bg',
            mode === 'bottom' && 'max-h-[88%] w-full border-t border-line',
            mode === 'side' && 'h-full w-[420px] border-l border-line',
            mode === 'dialog' && 'max-h-[80%] w-full max-w-[520px] border border-line',
          )}
          style={enter(mode === 'side' ? fromRight : mode === 'bottom' ? fromBottom : fadeIn)}
        >
          {mode === 'bottom' ? <View className="mt-2 h-1 w-10 self-center rounded-pill bg-line" aria-hidden /> : null}
          <View className="flex-row items-center gap-2 py-2 pl-4 pr-1 md:pl-6">
            <Text variant="card" heading={2} className="flex-1">
              {title}
            </Text>
            <Pressable
              role="button"
              accessibilityLabel={kit.sheet.close}
              onPress={onClose}
              testID={testID ? `${testID}-close` : undefined}
              className="h-11 w-11 items-center justify-center rounded-full"
            >
              <Icon name="x" size={22} />
            </Pressable>
          </View>
          <ScrollView className="shrink" contentContainerClassName="px-4 pb-4 md:px-6">
            {children}
          </ScrollView>
          {footer ? <View className="border-t border-line px-4 py-3 md:px-6">{footer}</View> : null}
        </AnimatedView>
      </View>
    </Modal>
  );
}
