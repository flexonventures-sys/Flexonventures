import { useEffect, useState } from 'react';

import { useApi } from '@/api/hooks';
import type { RealtimeStatus } from '@/contract';

/** The realtime connection as the client reports it: `connected`, `reconnecting` or `offline`. */
export function useConnection(): RealtimeStatus {
  const client = useApi();
  const [status, setStatus] = useState<RealtimeStatus>('connected');
  useEffect(() => client.realtime.onStatus(setStatus), [client]);
  return status;
}
