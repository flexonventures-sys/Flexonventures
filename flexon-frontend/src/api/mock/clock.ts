/**
 * The mock backend's clock (D-04). This is the one module of the mock that reads the device's clock: every
 * handler, the ticker and the sweep take their time from here, so tests can freeze, set and advance it.
 */
import type { Instant } from '../../contract';

export interface ClockState {
  /** Mock time minus device time while the clock runs. */
  offsetMs: number;
  /** The instant the clock stands at while frozen, else null. */
  frozenAt: number | null;
}

export interface Clock {
  now(): number;
  iso(): Instant;
  /** The device's own clock: for timers, and for telling how long the web app was closed. */
  real(): number;
  state(): ClockState;
  restore(state: ClockState): void;
  /** Stops the clock, at `at` or where it stands. */
  freeze(at?: number): void;
  /** Moves the clock to `at`; it keeps running or stays frozen as it was. */
  set(at: number): void;
  advance(ms: number): void;
  /** Lets a frozen clock run again from where it stands. */
  resume(): void;
}

export function createClock(real: () => number = () => Date.now()): Clock {
  let offsetMs = 0;
  let frozenAt: number | null = null;
  const now = () => frozenAt ?? real() + offsetMs;
  return {
    now,
    iso: () => new Date(now()).toISOString(),
    real,
    state: () => ({ offsetMs, frozenAt }),
    restore: (state) => {
      ({ offsetMs, frozenAt } = state);
    },
    freeze: (at = now()) => {
      frozenAt = at;
    },
    set: (at) => {
      if (frozenAt === null) offsetMs = at - real();
      else frozenAt = at;
    },
    advance: (ms) => {
      if (frozenAt === null) offsetMs += ms;
      else frozenAt += ms;
    },
    resume: () => {
      if (frozenAt === null) return;
      offsetMs = frozenAt - real();
      frozenAt = null;
    },
  };
}
