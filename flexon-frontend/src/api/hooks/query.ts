/**
 * The three hooks every read and write goes through, typed by `apiSpec`:
 * `useApiQuery('matches', 'get', { matchId })`, `useApiInfiniteQuery('matches', 'list', filter)` and
 * `useApiMutation('entries', 'create')`. While a query is mounted it listens to its realtime channels;
 * events patch the cache where they carry the new value (scores, unread counts) and refetch otherwise (D-09).
 */
import {
  type InfiniteData,
  type QueryClient,
  type UseInfiniteQueryResult,
  type UseMutationOptions,
  type UseMutationResult,
  type UseQueryOptions,
  type UseQueryResult,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect } from 'react';

import type { ApiError, ApiErrorCode, ChannelEvent, ChannelName, MatchState, Result, Session } from '../../contract';
import type { ApiClient, ApiNamespace } from '../client';

import { type InputOf, type OutputOf, type PagedName, QUIET_WRITES, type ReadName, STALE_AFTER, type WriteName, channelsFor, queryKeys } from './keys';
import { useApi } from './provider';

/** A refusal as hooks report it: `error.code`, `error.field`, `error.params`, typed, never a bare string. */
export class ApiFailure extends Error {
  readonly code: ApiErrorCode;
  readonly field: string | undefined;
  readonly params: ApiError['params'];
  constructor(readonly error: ApiError) {
    super(error.message);
    this.name = 'ApiFailure';
    this.code = error.code;
    this.field = error.field;
    this.params = error.params;
  }
}
/** The data of a result, or its typed failure thrown for the query cache to hold. */
export function unwrap<T>(result: Result<T>): T {
  if (result.ok) return result.data;
  throw new ApiFailure(result.error);
}

type AnyMethod = (input: unknown) => Promise<Result<unknown>>;
/** One method by name. The adapter checks the input against its schema, so the call itself is untyped here. */
export const callApi = <T>(client: ApiClient, namespace: ApiNamespace, method: string, input: unknown): Promise<T> => {
  const fn = (client[namespace] as unknown as Record<string, AnyMethod | undefined>)[method];
  if (!fn) return Promise.reject(new ApiFailure({ code: 'not_implemented', message: `${namespace}.${method} is not in this adapter` }));
  return fn(input).then((result) => unwrap(result) as T);
};

// ---------- realtime to cache ----------

type Scored = { id?: string; score?: MatchState; eventCount?: number; status?: string };
const patchMatch = (match: Scored | null | undefined, matchId: string, patch: Scored) => (match && match.id === matchId ? { ...match, ...patch } : match);

/** Puts a live score into every cached match, list of matches and court that shows it. */
function patchScore(queries: QueryClient, matchId: string, patch: Scored): void {
  queries.setQueriesData<Scored>({ queryKey: queryKeys.method('matches', 'get') }, (match) => patchMatch(match, matchId, patch) ?? undefined);
  type Listed = { items?: Scored[]; pages?: { items: Scored[] }[] };
  const inItems = (items: Scored[]) => items.map((m) => patchMatch(m, matchId, patch) ?? m);
  queries.setQueriesData<Listed>({ queryKey: queryKeys.method('matches', 'list') }, (list) =>
    list?.pages ? { ...list, pages: list.pages.map((p) => ({ ...p, items: inItems(p.items) })) } : list?.items ? { ...list, items: inItems(list.items) } : list,
  );
  type Court = { current: Scored | null; scorer: (Scored & { matchId: string }) | null };
  queries.setQueriesData<Court>({ queryKey: queryKeys.method('scoring', 'getCourt') }, (court) =>
    court ? { ...court, current: patchMatch(court.current, matchId, patch) ?? null, scorer: court.scorer?.matchId === matchId ? { ...court.scorer, ...patch } : court.scorer } : court,
  );
}

/** What one realtime event does to the cache. `key` is the query that heard it. */
export function applyRealtime(queries: QueryClient, key: readonly unknown[], event: ChannelEvent<ChannelName>): void {
  if (event.type === 'score') {
    patchScore(queries, event.matchId, { score: event.score, eventCount: event.eventCount });
    // The feed and the stats are the log itself: read again.
    if (key[1] === 'getFeed' || key[1] === 'getStats') void queries.invalidateQueries({ queryKey: key });
    return;
  }
  if (event.type === 'match') {
    patchScore(queries, event.matchId, { score: event.score });
    const cached = queries.getQueryData<Scored>(queryKeys.of('matches', 'get', { matchId: event.matchId }));
    if (!cached || cached.status === event.status) return;
  }
  if (event.type === 'alert' || event.type === 'read') queries.setQueriesData<{ unread: number }>({ queryKey: queryKeys.method('alerts', 'getUnreadCount') }, (count) => (count ? { unread: event.unread } : count));
  void queries.invalidateQueries({ queryKey: key });
}

function useLive(key: readonly unknown[], namespace: ApiNamespace, input: unknown, isOn: boolean): void {
  const client = useApi();
  const queries = useQueryClient();
  const session = useQuery<Session | null>({ queryKey: queryKeys.session, queryFn: () => callApi(client, 'auth', 'getSession', undefined), staleTime: Infinity }).data ?? null;
  const names = isOn ? channelsFor(namespace, input, session).join(' ') : '';
  const keyText = JSON.stringify(key);
  useEffect(() => {
    if (!names) return undefined;
    const heard = JSON.parse(keyText) as unknown[];
    const stops = (names.split(' ') as ChannelName[]).map((name) => client.realtime.subscribe(name, (event) => applyRealtime(queries, heard, event)));
    return () => stops.forEach((stop) => stop());
  }, [client, queries, names, keyText]);
}

// ---------- reads ----------

type QueryOptions<T> = Omit<UseQueryOptions<T, ApiFailure>, 'queryKey' | 'queryFn'> & {
  /** Listen to the query's realtime channels while it is mounted. Default true. */
  live?: boolean;
};
/** Methods with no input take none; the rest take theirs. */
type Args<I, O> = undefined extends I ? [input?: I, options?: O] : [input: I, options?: O];

export function useApiQuery<N extends ApiNamespace, K extends ReadName<N>>(namespace: N, method: K, ...[input, options]: Args<InputOf<N, K>, QueryOptions<OutputOf<N, K>>>): UseQueryResult<OutputOf<N, K>, ApiFailure> {
  const client = useApi();
  const { live = true, ...rest } = options ?? {};
  const queryKey = queryKeys.of(namespace, method, input);
  useLive(queryKey, namespace, input, live && rest.enabled !== false);
  return useQuery<OutputOf<N, K>, ApiFailure>({ ...rest, queryKey, queryFn: () => callApi(client, namespace, method, input) });
}

type PageOf<N extends ApiNamespace, K extends PagedName<N>> = OutputOf<N, K>;
type Filter<N extends ApiNamespace, K extends PagedName<N>> = Omit<InputOf<N, K>, 'cursor'>;

/** A list that grows: `data.pages[n].items`, `fetchNextPage()`, `hasNextPage`. */
export function useApiInfiniteQuery<N extends ApiNamespace, K extends PagedName<N>>(namespace: N, method: K, input: Filter<N, K>, options: { enabled?: boolean; live?: boolean } = {}): UseInfiniteQueryResult<InfiniteData<PageOf<N, K>, string | null>, ApiFailure> {
  const client = useApi();
  const queryKey = [...queryKeys.method(namespace, method as unknown as ReadName<N>), input, 'pages'] as const;
  useLive(queryKey, namespace, input, options.live !== false && options.enabled !== false);
  return useInfiniteQuery<PageOf<N, K>, ApiFailure, InfiniteData<PageOf<N, K>, string | null>, readonly unknown[], string | null>({
    queryKey,
    enabled: options.enabled ?? true,
    initialPageParam: null,
    queryFn: ({ pageParam }) => callApi(client, namespace, method, pageParam === null ? input : { ...input, cursor: pageParam }),
    getNextPageParam: (last) => (last as { nextCursor: string | null }).nextCursor,
  });
}

// ---------- writes ----------

type Snapshot = [key: readonly unknown[], data: unknown][];
/**
 * Writes whose result is certain enough to show before the answer (the state machines allow them at any
 * time and they are safe to repeat). Each returns what it changed, to put back if the write is refused.
 */
const OPTIMISTIC: Record<string, (queries: QueryClient, input: unknown) => Snapshot> = {
  'alerts.markRead': (queries, input) => {
    const { alertIds } = input as { alertIds: 'all' | string[] };
    const before: Snapshot = [...queries.getQueriesData({ queryKey: queryKeys.namespace('alerts') })];
    const isHit = (id: string) => alertIds === 'all' || alertIds.includes(id);
    type Listed = { items?: { id: string; isRead: boolean }[]; pages?: { items: { id: string; isRead: boolean }[] }[] };
    const read = (items: { id: string; isRead: boolean }[]) => items.map((a) => (isHit(a.id) ? { ...a, isRead: true } : a));
    queries.setQueriesData<Listed>({ queryKey: queryKeys.method('alerts', 'list') }, (list) => (list?.pages ? { ...list, pages: list.pages.map((p) => ({ ...p, items: read(p.items) })) } : list?.items ? { ...list, items: read(list.items) } : list));
    if (alertIds === 'all') queries.setQueriesData<{ unread: number }>({ queryKey: queryKeys.method('alerts', 'getUnreadCount') }, (count) => (count ? { unread: 0 } : count));
    return before;
  },
  'alerts.follow': (queries, input) => setFollowed(queries, input, true),
  'alerts.unfollow': (queries, input) => setFollowed(queries, input, false),
};
function setFollowed(queries: QueryClient, input: unknown, isFollowed: boolean): Snapshot {
  const target = input as { type: 'match'; matchId: string } | { type: 'tournament'; tournamentId: string };
  const key = target.type === 'match' ? queryKeys.of('matches', 'get', { matchId: target.matchId }) : queryKeys.of('tournaments', 'get', { tournamentId: target.tournamentId });
  const before = queries.getQueryData(key);
  if (before === undefined) return [];
  queries.setQueryData(key, { ...(before as object), isFollowed });
  return [[key, before]];
}

type MutationOptions<T, I> = Omit<UseMutationOptions<T, ApiFailure, I, Snapshot>, 'mutationFn' | 'onMutate'>;

/**
 * A write. `mutateAsync(input)` resolves to the data or rejects with an `ApiFailure`; `error.code` and
 * `error.field` are there for the form. On success everything the write can have changed is refetched.
 */
export function useApiMutation<N extends ApiNamespace, K extends WriteName<N>>(namespace: N, method: K, options: MutationOptions<OutputOf<N, K>, InputOf<N, K>> = {}): UseMutationResult<OutputOf<N, K>, ApiFailure, InputOf<N, K>, Snapshot> {
  const client = useApi();
  const queries = useQueryClient();
  const id = `${namespace}.${method}`;
  return useMutation<OutputOf<N, K>, ApiFailure, InputOf<N, K>, Snapshot>({
    ...options,
    mutationFn: (input) => callApi(client, namespace, method, input),
    onMutate: (input) => OPTIMISTIC[id]?.(queries, input) ?? [],
    onError: (error, input, before, context) => {
      before?.forEach(([key, data]) => queries.setQueryData(key, data));
      return options.onError?.(error, input, before, context);
    },
    onSuccess: (data, input, before, context) => {
      if (!QUIET_WRITES.has(id)) for (const stale of STALE_AFTER[namespace]) void queries.invalidateQueries({ queryKey: queryKeys.namespace(stale) });
      return options.onSuccess?.(data, input, before, context);
    },
  });
}

/** Listens to one channel while mounted, for what no query covers (a toast for a new alert, a referee told to stop). */
export function useChannel<C extends ChannelName>(channel: C | null, handler: (event: ChannelEvent<C>) => void, onError?: (error: ApiError) => void): void {
  const client = useApi();
  useEffect(() => (channel ? client.realtime.subscribe(channel, handler, onError) : undefined), [client, channel, handler, onError]);
}
