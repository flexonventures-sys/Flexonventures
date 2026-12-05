import { Easing, cubicBezier } from 'react-native-reanimated';

import { motion } from '@/theme';

const [o1, o2, o3, o4] = motion.easing.out;
const [i1, i2, i3, i4] = motion.easing.inOut;
const [s1, s2, s3, s4] = motion.easing.spring;

/** Easing presets for `withTiming` (worklet animations). */
export const easing = {
  /** Entering, pressing, sliding indicators: fast start, soft landing. */
  out: Easing.bezier(o1, o2, o3, o4),
  /** On-screen movement from one place to another (panel wipe). */
  inOut: Easing.bezier(i1, i2, i3, i4),
  /** Small overshoot: chips, flags, the serving ball. */
  spring: Easing.bezier(s1, s2, s3, s4),
  linear: Easing.linear,
} as const;

/** The same presets for Reanimated's CSS transitions and keyframe animations. */
export const cssEasing = {
  out: cubicBezier(o1, o2, o3, o4),
  inOut: cubicBezier(i1, i2, i3, i4),
  spring: cubicBezier(s1, s2, s3, s4),
} as const;
