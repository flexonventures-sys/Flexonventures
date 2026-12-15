/**
 * Who is logged in (L-11) and what they follow. The adapter holds the session; this hook also keeps the last
 * one it saw in `src/storage`, so a reload paints the right view at once and confirms it a moment later. The
 * mock keeps one session per tab (`client.tabId`), so the copy is kept per tab too: a tab never paints, or
 * clears the referee's court for, the session another tab saved.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { z } from 'zod';

import { type FollowInputSchema, type Follows, MergeFollowsInputSchema, type Session, SessionSchema, type UnfollowInputSchema } from '../../contract';
import type { Storage } from '../../storage';
import type { ApiClient } from '../client';
import { type Realm, currentRealm, inRealm, realmOf } from '../realm';

import { queryKeys } from './keys';
import { useApi, useDeviceStorage } from './provider';
import { type ApiFailure, callApi, useApiMutation } from './query';

const SESSION_KEY = 'api/session';
const FOLLOWS_KEY = 'api/follows';
type DeviceFollows = z.infer<typeof MergeFollowsInputSchema>;
const NO_FOLLOWS: DeviceFollows = { matchIds: [], tournaments: [] };

/** Where this client's copy of the session is kept: one for the browser, or one for each tab (the mock's). */
export const sessionCopyKey = (client: Pick<ApiClient, 'tabId'>, realm: Realm | null = currentRealm()): string => {
  const base = client.tabId ? `${SESSION_KEY}/tab/${client.tabId}` : SESSION_KEY;
  return realm ? `${base}/${realm}` : base;
};
const remember = (storage: Storage, key: string, session: Session | null) => (session ? storage.set(key, session) : storage.remove(key)).catch(() => undefined);

/** A saved copy whose `expiresAt` has passed is never shown (SEC-19): the session ended while the web app was closed. */
export const isCurrent = (session: Session | null | undefined, now = Date.now()): session is Session => !!session && Date.parse(session.expiresAt) > now;

const QueueOnDeviceSchema = z.object({ events: z.array(z.unknown()), setAside: z.array(z.unknown()) });
/**
 * SEC-23: what a referee leaves on a shared phone, cleared at logout and when the court's day ends: the court's
 * saved match (player names, rules), the pre-match drafts, and every rally queue that holds nothing unsent. A
 * queue with saved or set-aside events stays until it is sent or the organiser has seen it: never lose a rally.
 */
export async function clearRefereeDevice(storage: Storage): Promise<void> {
  const keys = await storage.keys().catch(() => [] as string[]);
  for (const key of keys) {
    if (key.startsWith('api/court-match/')) await storage.remove(key).catch(() => undefined);
    if (!key.startsWith('rally-queue/')) continue;
    const queue = await storage.get(key, QueueOnDeviceSchema).catch(() => null);
    if (queue && queue.events.length + queue.setAside.length === 0) await storage.remove(key).catch(() => undefined);
  }
  try {
    const local = (globalThis as { localStorage?: globalThis.Storage }).localStorage;
    if (!local) return;
    // The referee view's drafts on the device (`src/features/ref/device.ts`): all start `flexon-ref-`.
    const drafts = Array.from({ length: local.length }, (_, i) => local.key(i)).filter((key): key is string => key?.startsWith('flexon-ref-') === true);
    drafts.forEach((key) => local.removeItem(key));
  } catch {
    // A browser that blocks local storage has nothing kept there.
  }
}

/** Follows made on this device before logging in go to the account once, then leave the device (SYS-023). */
async function mergeDeviceFollows(client: ApiClient, storage: Storage): Promise<void> {
  const kept = await storage.get(FOLLOWS_KEY, MergeFollowsInputSchema).catch(() => null);
  if (!kept || kept.matchIds.length + kept.tournaments.length === 0) return;
  const merged = await client.alerts.mergeFollows(kept);
  if (merged.ok) await storage.remove(FOLLOWS_KEY).catch(() => undefined);
}

/**
 * Moving to another view (Play to the organiser view, say) reads the session again, and everything read as the
 * last view's login: each view has its own login. Give it the path of the page.
 */
export function useRealmReset(pathname: string): void {
  const queries = useQueryClient();
  const realm = realmOf(pathname);
  const last = useRef(realm);
  useEffect(() => {
    if (last.current === realm) return;
    last.current = realm;
    void queries.resetQueries();
  }, [realm, queries]);
}

export function useSession() {
  const client = useApi();
  const storage = useDeviceStorage();
  const queries = useQueryClient();
  const copyKey = sessionCopyKey(client);

  const query = useQuery<Session | null, ApiFailure>({
    queryKey: queryKeys.session,
    queryFn: async () => {
      const session = await callApi<Session | null>(client, 'auth', 'getSession', undefined);
      // The referee's day ended (or the PIN changed) while the web app was away: clear the court from the device.
      const saved = await storage.get(copyKey, SessionSchema).catch(() => null);
      if (saved?.role === 'referee' && session?.role !== 'referee') await clearRefereeDevice(storage);
      void remember(storage, copyKey, session);
      return session;
    },
    staleTime: Infinity,
  });

  useEffect(() => {
    // Until the adapter has answered, show the session this device saved last.
    void storage
      .get(copyKey, SessionSchema)
      .then((saved) => {
        if (isCurrent(saved) && queries.getQueryData(queryKeys.session) === undefined) queries.setQueryData(queryKeys.session, saved);
      })
      .catch(() => undefined);
  }, [storage, queries, copyKey]);

  /** A new session, or none: everything cached was read as someone else. */
  const becomes = useCallback(
    async (session: Session | null) => {
      const before = queries.getQueryData<Session | null>(queryKeys.session);
      if (before?.role === 'referee' && session?.role !== 'referee') await clearRefereeDevice(storage);
      queries.setQueryData(queryKeys.session, session);
      await remember(storage, copyKey, session);
      if (session?.role === 'player') await mergeDeviceFollows(client, storage);
      await queries.resetQueries({ predicate: (q) => q.queryKey[0] !== 'auth' });
    },
    [client, storage, queries, copyKey],
  );

  const requestCode = useApiMutation('auth', 'requestCode');
  const resendCode = useApiMutation('auth', 'resendCode');
  const verifyCode = useApiMutation('auth', 'verifyCode', { onSuccess: becomes });
  const loginReferee = useApiMutation('auth', 'loginReferee', { onSuccess: becomes });
  const switchRole = useApiMutation('auth', 'switchRole', { onSuccess: becomes });
  const logout = useApiMutation('auth', 'logout', { onSuccess: () => becomes(null) });

  return {
    /** Null when nobody is logged in to this view; undefined until that is known. Another view's login is never this view's. */
    session: inRealm(query.data),
    isLoading: query.isPending,
    /** The mock's demo helper (questions-log 9): absent on the real backend, so views show it only when it is there. */
    demoCodeHint: client.auth.demoCodeHint,
    requestCode,
    resendCode,
    verifyCode,
    loginReferee,
    switchRole,
    logout,
  };
}

type FollowInput = z.input<typeof FollowInputSchema>;
type UnfollowInput = z.input<typeof UnfollowInputSchema>;

/**
 * Follows for everyone: a player's are on their account; a visitor's are kept on the device and move to the
 * account at login. `follow` answers `isFirstFollow`: ask for notification permission then (questions-log 12).
 */
export function useFollows() {
  const client = useApi();
  const storage = useDeviceStorage();
  const queries = useQueryClient();
  const { session } = useSession();
  const isPlayer = session?.role === 'player';
  const key = isPlayer ? queryKeys.of('alerts', 'getFollows') : queryKeys.deviceFollows;

  const query = useQuery<DeviceFollows, ApiFailure>({
    queryKey: key,
    enabled: session !== undefined,
    queryFn: async () => (isPlayer ? callApi<Follows>(client, 'alerts', 'getFollows', undefined) : ((await storage.get(FOLLOWS_KEY, MergeFollowsInputSchema)) ?? NO_FOLLOWS)),
  });
  const follows = query.data ?? NO_FOLLOWS;

  const onServer = { follow: useApiMutation('alerts', 'follow'), unfollow: useApiMutation('alerts', 'unfollow') };
  const onDevice = useCallback(
    async (next: DeviceFollows) => {
      // Parsed on the way in, so the device holds only what the account will accept.
      const checked = MergeFollowsInputSchema.parse(next);
      await storage.set(FOLLOWS_KEY, checked);
      queries.setQueryData(queryKeys.deviceFollows, checked);
    },
    [storage, queries],
  );

  const follow = useCallback(
    async (input: FollowInput): Promise<{ isFirstFollow: boolean }> => {
      if (isPlayer) return onServer.follow.mutateAsync(input);
      // Read at the moment of the call, so two follows in a row never lose the first.
      const follows = queries.getQueryData<DeviceFollows>(queryKeys.deviceFollows) ?? NO_FOLLOWS;
      const isFirstFollow = follows.matchIds.length + follows.tournaments.length === 0;
      const others = follows.tournaments.filter((t) => input.type !== 'tournament' || t.tournamentId !== input.tournamentId);
      await onDevice(
        input.type === 'match'
          ? { ...follows, matchIds: [...new Set([...follows.matchIds, input.matchId])] as DeviceFollows['matchIds'] }
          : { ...follows, tournaments: [...others, { tournamentId: input.tournamentId, categories: input.categories }] as DeviceFollows['tournaments'] },
      );
      return { isFirstFollow };
    },
    [isPlayer, queries, onDevice, onServer.follow],
  );
  const unfollow = useCallback(
    async (input: UnfollowInput): Promise<void> => {
      if (isPlayer) return void (await onServer.unfollow.mutateAsync(input));
      const follows = queries.getQueryData<DeviceFollows>(queryKeys.deviceFollows) ?? NO_FOLLOWS;
      await onDevice(input.type === 'match' ? { ...follows, matchIds: follows.matchIds.filter((id) => id !== input.matchId) } : { ...follows, tournaments: follows.tournaments.filter((t) => t.tournamentId !== input.tournamentId) });
    },
    [isPlayer, queries, onDevice, onServer.unfollow],
  );

  return {
    follows,
    isLoading: query.isPending,
    isFollowingMatch: (matchId: string) => follows.matchIds.some((id) => id === matchId),
    followOf: (tournamentId: string) => follows.tournaments.find((t) => t.tournamentId === tournamentId) ?? null,
    follow,
    unfollow,
  };
}
