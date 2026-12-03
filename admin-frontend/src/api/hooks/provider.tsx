/**
 * `ApiProvider`: the client and the query cache for every view below it. Mounted once in `app/_layout.tsx`.
 * Rendering it touches no storage, channel or network (static export): everything starts in effects.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, createContext, useContext, useEffect, useMemo, useState } from 'react';

import { type Storage, storage as deviceStorage } from '../../storage';
import type { ApiClient } from '../client';
import { api } from '../index';

import { ApiFailure } from './query';

interface ApiContext {
  client: ApiClient;
  storage: Storage;
}
const Context = createContext<ApiContext | null>(null);

/** Retry only what a second try can fix: a dropped connection, twice. A refusal is an answer. */
export const createQueryClient = (): QueryClient =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        retry: (failures, error) => error instanceof ApiFailure && error.code === 'network' && failures < 2,
      },
      mutations: { retry: false },
    },
  });

export function ApiProvider({ client = api, storage = deviceStorage, queryClient, children }: { client?: ApiClient; storage?: Storage; queryClient?: QueryClient; children: ReactNode }) {
  const [ownClient] = useState(createQueryClient);
  const queries = queryClient ?? ownClient;
  const value = useMemo(() => ({ client, storage }), [client, storage]);

  useEffect(() => {
    // After a gap in the connection every query may have missed events: read again (state machine 6, Synced).
    let wasDown = false;
    return client.realtime.onStatus((status) => {
      if (status !== 'connected') wasDown = true;
      else if (wasDown) {
        wasDown = false;
        void queries.invalidateQueries();
      }
    });
  }, [client, queries]);

  return (
    <QueryClientProvider client={queries}>
      <Context.Provider value={value}>{children}</Context.Provider>
    </QueryClientProvider>
  );
}

function useApiContext(): ApiContext {
  const value = useContext(Context);
  if (!value) throw new Error('useApi needs an <ApiProvider> above it');
  return value;
}
/** The client. Views use the hooks; this is for the few places a hook does not fit (a file download, a share link). */
export const useApi = (): ApiClient => useApiContext().client;
export const useDeviceStorage = (): Storage => useApiContext().storage;
