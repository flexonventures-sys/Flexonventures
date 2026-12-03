/**
 * What the scorer asks of the device: a screen wake lock for the whole match (NEW-021), a clock that ticks
 * once a second while a countdown shows, and the pre-match check's choices kept through a reload (REF-013).
 */
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

type Sentinel = { release: () => Promise<void>; addEventListener?: (type: 'release', run: () => void) => void };
type WakeLockApi = { request: (type: 'screen') => Promise<Sentinel> };

/** `on` held, `refused` asked and refused, `unsupported` no API, `idle` not asked. */
export type WakeState = 'idle' | 'on' | 'refused' | 'unsupported';

/**
 * Holds a screen wake lock while `active`: asks once when the scorer opens, again whenever the tab is shown
 * (the browser drops it when the tab is hidden), and releases it when the match is confirmed or the scorer
 * closes. Never throws: a missing API or a refusal is a state the scorer shows advice for.
 */
export function useWakeLock(active: boolean): WakeState {
  const [state, setState] = useState<WakeState>('idle');
  const api = Platform.OS === 'web' ? (globalThis.navigator as { wakeLock?: WakeLockApi } | undefined)?.wakeLock : undefined;
  const supported = Boolean(api && typeof api.request === 'function');
  useEffect(() => {
    if (!active || !api || !supported || typeof document === 'undefined') return undefined;
    let held: Sentinel | null = null;
    let closed = false;
    const ask = async () => {
      if (closed || document.visibilityState !== 'visible') return;
      try {
        const lock = await api.request('screen');
        if (closed) return void lock.release().catch(() => undefined);
        held = lock;
        setState('on');
      } catch {
        if (!closed) setState('refused');
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void ask();
    };
    void ask();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      closed = true;
      document.removeEventListener('visibilitychange', onVisible);
      if (held) void held.release().catch(() => undefined);
      held = null;
    };
  }, [active, api, supported]);
  if (!active) return 'idle';
  if (Platform.OS === 'web' && !supported) return 'unsupported';
  return state;
}

/** The device's time, read again every second while `active` (countdowns). */
export function useTicker(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const first = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [active]);
  return now;
}

/** When a step (between games, change ends) first showed on this device, so its clock survives a re-render. */
const shownAt = new Map<string, number>();
/** Notes the moment a step first shows (call from an effect). */
export function markShown(key: string | null): void {
  if (key && !shownAt.has(key)) shownAt.set(key, Date.now());
}
export const shownAtOf = (key: string | null): number | null => (key ? (shownAt.get(key) ?? null) : null);

type Store = { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void; removeItem: (k: string) => void };
const local = (): Store | null => {
  try {
    return (globalThis as { localStorage?: Store }).localStorage ?? null;
  } catch {
    return null;
  }
};

/** A small draft kept on the device (the toss and starting servers before Start scoring). */
export function readDraft<T>(key: string, parse: (raw: unknown) => T | null): T | null {
  try {
    const raw = local()?.getItem(key);
    return raw ? parse(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}
export function writeDraft(key: string, value: unknown | null): void {
  try {
    if (value === null) local()?.removeItem(key);
    else local()?.setItem(key, JSON.stringify(value));
  } catch {
    // A device that cannot keep the draft only loses the choices on reload.
  }
}
