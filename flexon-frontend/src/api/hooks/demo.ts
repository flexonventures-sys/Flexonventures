/**
 * D-27: the mock's matchday controls for the Demo dock. Null on any other adapter: `__FLEXON_MOCK__` is set
 * only while the mock is the active one (`src/api/index.ts`), and this file imports nothing of the mock but types.
 * Not exported from `@/api/hooks`: import it from `@/api/hooks/demo`, and only from code that a Supabase build never
 * bundles (the Demo dock, behind the adapter check in `src/features/demo/index.tsx`), so no Supabase bundle names
 * `__FLEXON_MOCK__` (SEC-08).
 */
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import type { MockControls } from '../mock';

export type DemoControls = {
  controls: MockControls;
  /** Read everything again after the clock or the ticker moved. */
  refresh(): Promise<void>;
  /** Forget everything read, after a reset (every session ended). */
  forget(): Promise<void>;
};

export function useDemoControls(): DemoControls | null {
  const queries = useQueryClient();
  const refresh = useCallback(() => queries.invalidateQueries(), [queries]);
  const forget = useCallback(() => queries.resetQueries(), [queries]);
  const controls = globalThis.__FLEXON_MOCK__;
  return useMemo(
    () => (controls ? { controls, refresh, forget } : null),
    [controls, refresh, forget],
  );
}
