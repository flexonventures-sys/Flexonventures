import { useEffect, useRef, useState } from 'react';

import { useApiQuery } from '@/api/hooks';

/**
 * The backend's clock (`system.now`), ticking on the device between reads: the time-out clock and the
 * partner hold countdown count from it, never from the device's own clock, which may be wrong. Returns
 * null until the first read is in. `tick` is how often the value moves (ms); 0 reads once and stays.
 */
export function useServerNow(tick = 1000, enabled = true): number | null {
  const clock = useApiQuery('system', 'now', undefined, { enabled, live: false });
  const base = useRef<{ server: number; device: number } | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const at = clock.data?.now;
  useEffect(() => {
    if (!at) return;
    base.current = { server: Date.parse(at), device: Date.now() };
    setNow(base.current.server);
  }, [at]);
  useEffect(() => {
    if (!tick || !enabled) return;
    const t = setInterval(() => {
      const b = base.current;
      if (b) setNow(b.server + (Date.now() - b.device));
    }, tick);
    return () => clearInterval(t);
  }, [tick, enabled]);
  return now;
}
