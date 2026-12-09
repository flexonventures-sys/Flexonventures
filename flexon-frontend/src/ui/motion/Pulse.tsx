import type { CSSAnimationKeyframes } from 'react-native-reanimated';

import { useReducedMotion } from '@/theme';

import { cx } from '../cx';
import { AnimatedView } from './animated';

const pulse: CSSAnimationKeyframes = {
  '0%': { opacity: 1 },
  '50%': { opacity: 0.3 },
  '100%': { opacity: 1 },
};

export type PulseProps = {
  /** Size and colour classes; defaults to a 7 px dot in the current live colour. */
  className?: string;
  testID?: string;
};

/** The live dot: fades to 30% and back every 1.6 s. Still under reduced motion. */
export function Pulse({ className, testID }: PulseProps) {
  const reduced = useReducedMotion();
  return (
    <AnimatedView
      testID={testID}
      aria-hidden
      className={cx('h-[7px] w-[7px] rounded-full', className ?? 'bg-live-dot')}
      style={
        reduced
          ? undefined
          : {
              animationName: pulse,
              animationDuration: 1600,
              animationIterationCount: 'infinite',
              animationTimingFunction: 'ease-in-out',
            }
      }
    />
  );
}
