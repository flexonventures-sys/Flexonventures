import { createContext, useContext } from 'react';
import { useReducedMotion as useDeviceReducedMotion } from 'react-native-reanimated';

import { motion, type DurationName } from './tokens';

type Durations = { [K in DurationName]: number };

/**
 * Forces reduced motion on or off for a subtree (the catalogue's motion switch,
 * tests). `null` follows the device setting.
 */
export const ReducedMotionContext = createContext<boolean | null>(null);

/** True when motion should be instant: the device asks for it, or a parent forces it. */
export function useReducedMotion(): boolean {
  const forced = useContext(ReducedMotionContext);
  const device = useDeviceReducedMotion();
  return forced ?? device;
}

const zero: Durations = {
  instant: 0,
  press: 0,
  fast: 0,
  medium: 0,
  roll: 0,
  serve: 0,
};

/**
 * Motion tokens that respect "reduce motion": every duration becomes 0 when it
 * is on. Use these for Reanimated timings. CSS transitions and animations on web
 * are already collapsed by the stylesheet.
 */
export function useMotion(): { reduced: boolean; duration: Durations } {
  const reduced = useReducedMotion();
  return { reduced, duration: reduced ? zero : { ...motion.duration } };
}
