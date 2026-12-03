import { View } from 'react-native';
import type { CSSAnimationKeyframes } from 'react-native-reanimated';

import { kit } from '@/copy/en';
import { motion, useReducedMotion } from '@/theme';

import { Icon } from './art/Icon';
import { cx } from './cx';
import { AnimatedView } from './motion/animated';
import { cssEasing } from './motion/easing';
import { PressScale } from './motion/PressScale';
import { Text } from './Text';

const slideDown: CSSAnimationKeyframes = {
  from: { transform: [{ translateY: '-100%' }] },
  to: { transform: [{ translateY: '0%' }] },
};

export type OfflineStripProps = {
  /** `offline`: rallies are being saved; `sent`: they just went out. */
  state: 'offline' | 'sent';
  /** How many rallies are saved (offline) or were sent. */
  count: number;
  testID?: string;
};

/** The full-width strip under the referee's header when the signal drops, and when saved rallies go out. */
export function OfflineStrip({ state, count, testID }: OfflineStripProps) {
  const reduced = useReducedMotion();
  const offline = state === 'offline';
  return (
    <View className="overflow-hidden">
      <AnimatedView
        testID={testID}
        accessible
        role="status"
        aria-live="polite"
        className={cx('flex-row items-center gap-2.5 px-4 py-[9px]', offline ? 'bg-ball' : 'bg-ok-fill')}
        style={reduced ? undefined : { animationName: slideDown, animationDuration: motion.duration.medium, animationTimingFunction: cssEasing.out }}
      >
        <Icon name={offline ? 'nowifi' : 'tick'} tone={offline ? 'on-ball' : 'on-ok'} />
        <Text variant="label" tone={offline ? 'on-ball' : 'on-ok'} className="min-w-0 flex-1 text-[13.5px] leading-[18px]">
          {offline ? (
            <>
              <Text variant="label-strong" tone="on-ball" className="text-[13.5px]">
                {kit.offline.title}
              </Text>
              {` ${kit.offline.saved(count)}`}
            </>
          ) : (
            kit.offline.sent(count)
          )}
        </Text>
      </AnimatedView>
    </View>
  );
}

export type ConnectionPillProps = {
  online: boolean;
  /** Text instead of Online or Offline: "Syncing", "Synced". The colours still follow `online`. */
  label?: string;
  /** Spoken label (what tapping does, if anything). */
  accessibilityLabel?: string;
  onPress?: () => void;
  testID?: string;
};

/** Online (green) or Offline (amber, hollow dot) pill for the dark referee header. */
export function ConnectionPill({ online, label, accessibilityLabel, onPress, testID }: ConnectionPillProps) {
  return (
    <PressScale
      testID={testID}
      role="button"
      accessibilityLabel={accessibilityLabel ?? label ?? (online ? kit.status.online : kit.status.offline)}
      onPress={onPress}
      disabled={!onPress}
      className={cx('min-h-[44px] flex-row items-center gap-[7px] rounded-pill px-3.5', online ? 'bg-online-fill' : 'bg-offline-fill')}
    >
      <View className={cx('h-2 w-2 rounded-full', online ? 'bg-online' : 'border-2 border-ball')} />
      <Text variant="label-strong" tone={online ? 'inherit' : 'ball'} className={cx('text-[13px]', online && 'text-online')}>
        {label ?? (online ? kit.status.online : kit.status.offline)}
      </Text>
    </PressScale>
  );
}
