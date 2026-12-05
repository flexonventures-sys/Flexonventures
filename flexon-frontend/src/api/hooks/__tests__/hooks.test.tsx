/**
 * The hooks views use, over the mock: typed reads and failures, realtime patching the cache, optimistic
 * writes, the session kept on the device, follows before and after login, and the scorer's queue.
 */
import { z } from 'zod';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { MergeFollowsInputSchema, SessionSchema } from '../../../contract';
import { createMemoryStorage } from '../../../storage/memory';
import { AARAV, type TestMock, createHub, createTabMemory, createTestMock, must } from '../../mock/__tests__/harness';
import { deviceIdOf } from '../rally-queue';
import { sessionCopyKey } from '../session';
import {
  ApiFailure,
  ApiProvider,
  createQueryClient,
  queryKeys,
  useApiInfiniteQuery,
  useApiMutation,
  useApiQuery,
  useCourtMatch,
  useFollows,
  useRallyQueue,
  useSession,
} from '..';

const made: ReturnType<typeof createQueryClient>[] = [];
// A query cache keeps timers for what it holds: let go of them, or the test run never ends.
afterEach(() => made.splice(0).forEach((queryClient) => queryClient.clear()));

function setUp(mock: TestMock = createTestMock()) {
  const storage = createMemoryStorage();
  const queryClient = createQueryClient();
  made.push(queryClient);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ApiProvider client={mock.client} storage={storage} queryClient={queryClient}>
      {children}
    </ApiProvider>
  );
  return { mock, storage, queryClient, wrapper };
}

describe('query keys', () => {
  it('are [namespace, method, input], with null for no input', () => {
    expect(queryKeys.of('matches', 'get', { matchId: 'm101' })).toEqual([
      'matches',
      'get',
      { matchId: 'm101' },
    ]);
    expect(queryKeys.of('auth', 'getSession')).toEqual(queryKeys.session);
    expect(queryKeys.method('matches', 'list')).toEqual(['matches', 'list']);
    expect(queryKeys.namespace('alerts')).toEqual(['alerts']);
  });
});

describe('reads', () => {
  it('answer typed data, and a typed failure with its code', async () => {
    const { wrapper } = setUp();
    const match = await renderHook(() => useApiQuery('matches', 'get', { matchId: 'm101' }), {
      wrapper,
    });
    await waitFor(() =>
      expect(match.result.current.data?.sideNames).toEqual(['Sen / Mehta', 'Rao / Nair']),
    );
    // Nobody is logged in: entries are not a visitor's to read.
    const entry = await renderHook(
      () => useApiQuery('entries', 'get', { entryId: 'diwali-e057' }),
      { wrapper },
    );
    await waitFor(() => expect(entry.result.current.error).toBeInstanceOf(ApiFailure));
    expect(entry.result.current.error?.code).toBe('unauthenticated');
    const missing = await renderHook(() => useApiQuery('matches', 'get', { matchId: 'nope' }), {
      wrapper,
    });
    await waitFor(() => expect(missing.result.current.error?.code).toBe('not_found'));
  });

  it('patch a live score into the cache from realtime, with no second read', async () => {
    const { mock, wrapper } = setUp();
    const reads = jest.spyOn(mock.client.matches, 'get');
    const match = await renderHook(() => useApiQuery('matches', 'get', { matchId: 'm102' }), {
      wrapper,
    });
    const list = await renderHook(
      () => useApiQuery('matches', 'list', { tournamentId: 'kol26', status: 'live' }),
      { wrapper },
    );
    await waitFor(() => expect(match.result.current.data?.eventCount).toBe(17));
    await waitFor(() => expect(list.result.current.data?.items).toHaveLength(3));
    await act(() => mock.controls.ticker.step(8));
    const server = await must(mock.api.matches.get({ matchId: 'm102' }));
    const readsSoFar = reads.mock.calls.length;
    await waitFor(() => expect(match.result.current.data?.score).toEqual(server.score));
    expect(match.result.current.data?.eventCount).toBe(server.eventCount);
    expect(list.result.current.data?.items.find((m) => m.id === 'm102')?.score).toEqual(
      server.score,
    );
    expect(reads.mock.calls.length).toBe(readsSoFar);
  });

  it('page a list that grows', async () => {
    const { wrapper } = setUp();
    const players = await renderHook(
      () => useApiInfiniteQuery('players', 'list', { limit: 30, sort: 'name' }),
      { wrapper },
    );
    await waitFor(() => expect(players.result.current.data?.pages).toHaveLength(1));
    expect(players.result.current.hasNextPage).toBe(true);
    await act(() => players.result.current.fetchNextPage().then(() => undefined));
    await act(() => players.result.current.fetchNextPage().then(() => undefined));
    await waitFor(() =>
      expect(players.result.current.data?.pages.flatMap((p) => p.items)).toHaveLength(68),
    );
    expect(players.result.current.hasNextPage).toBe(false);
  });
});

describe('the session and writes', () => {
  it('logs in, keeps the session on the device, shows a write at once and takes it back when it is refused', async () => {
    const { mock, storage, wrapper } = setUp();
    const hook = await renderHook(
      () => ({
        session: useSession(),
        unread: useApiQuery('alerts', 'getUnreadCount', {}),
        read: useApiMutation('alerts', 'markRead'),
      }),
      { wrapper },
    );
    await waitFor(() => expect(hook.result.current.session.session).toBeNull());
    expect(hook.result.current.session.demoCodeHint).toBeDefined();

    const request = await act(() =>
      hook.result.current.session.requestCode.mutateAsync({
        channel: 'whatsapp',
        role: 'player',
        mobile: AARAV,
      }),
    );
    const wrong = await act(() =>
      hook.result.current.session.verifyCode
        .mutateAsync({ requestId: request.id, code: '000000' })
        .catch((error: unknown) => error),
    );
    expect(wrong).toBeInstanceOf(ApiFailure);
    expect([(wrong as ApiFailure).code, (wrong as ApiFailure).params?.attemptsLeft]).toEqual([
      'code_invalid',
      4,
    ]);
    const { code } = await must(
      mock.api.auth.demoCodeHint({ kind: 'login_code', requestId: request.id }),
    );
    await act(() =>
      hook.result.current.session.verifyCode.mutateAsync({ requestId: request.id, code }),
    );
    await waitFor(() => expect(hook.result.current.session.session?.displayName).toBe('Aarav Sen'));
    expect((await storage.get(sessionCopyKey(mock.client), SessionSchema))?.role).toBe('player');
    // Everything read as a visitor is read again as Aarav Sen: his two unread alerts.
    await waitFor(() => expect(hook.result.current.unread.data?.unread).toBe(2));

    // Optimistic: the bell clears before the answer; a refusal puts the number back.
    mock.controls.network.failNext('alerts.markRead', 'internal');
    mock.controls.network.setLatency(40);
    let during: number | undefined;
    await act(async () => {
      const sent = hook.result.current.read.mutateAsync({ alertIds: 'all' }).catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 10));
      during = hook.result.current.unread.data?.unread;
      await sent;
    });
    mock.controls.network.setLatency(0);
    expect(during).toBe(0);
    await waitFor(() => expect(hook.result.current.unread.data?.unread).toBe(2));
    await act(() => hook.result.current.read.mutateAsync({ alertIds: 'all' }));
    await waitFor(() => expect(hook.result.current.unread.data?.unread).toBe(0));
    expect((await must(mock.api.alerts.getUnreadCount({}))).unread).toBe(0);

    await act(() => hook.result.current.session.logout.mutateAsync(undefined));
    await waitFor(() => expect(hook.result.current.session.session).toBeNull());
    expect(await storage.get(sessionCopyKey(mock.client), SessionSchema)).toBeNull();
  });

  it('keeps the session copy per tab: another role’s tab neither paints it nor clears the referee’s court', async () => {
    // Two tabs of one browser: one device storage and one mock store, each tab with its own session.
    const [channel, shared] = [createHub(), createMemoryStorage()];
    const wrap = (mock: TestMock) => {
      const queryClient = createQueryClient();
      made.push(queryClient);
      return function Tab({ children }: { children: ReactNode }) {
        return (
          <ApiProvider client={mock.client} storage={shared} queryClient={queryClient}>
            {children}
          </ApiProvider>
        );
      };
    };
    const refMock = createTestMock({ channel, storage: createMemoryStorage(), tabMemory: createTabMemory() });
    const ref = await renderHook(() => useSession(), { wrapper: wrap(refMock) });
    await waitFor(() => expect(ref.result.current.session).toBeNull());
    await act(() => ref.result.current.loginReferee.mutateAsync({ court: 1, pin: '2580' }));
    await waitFor(() => expect(ref.result.current.session?.role).toBe('referee'));
    // The referee's court is kept on the device.
    await shared.set('api/court-match/1', { matchId: 'm101' });

    const orgMock = createTestMock({ channel, storage: createMemoryStorage(), tabMemory: createTabMemory() });
    await orgMock.organiser();
    const seen: (string | null | undefined)[] = [];
    const org = await renderHook(
      () => {
        const { session } = useSession();
        seen.push(session === undefined ? undefined : (session?.role ?? null));
        return session;
      },
      { wrapper: wrap(orgMock) },
    );
    await waitFor(() => expect(org.result.current?.role).toBe('organiser'));
    // The organiser's tab never showed the referee's session, and the referee's court is still on the device.
    expect(seen.filter((role) => role !== undefined && role !== 'organiser')).toEqual([]);
    expect(await shared.get('api/court-match/1', z.object({ matchId: z.string() }))).toEqual({ matchId: 'm101' });
    expect((await shared.get(sessionCopyKey(refMock.client), SessionSchema))?.role).toBe('referee');
    expect((await shared.get(sessionCopyKey(orgMock.client), SessionSchema))?.role).toBe('organiser');
  });

  it('keeps a visitor’s follows on the device and moves them to the account at login', async () => {
    const { mock, storage, wrapper } = setUp();
    const hook = await renderHook(() => ({ session: useSession(), follows: useFollows() }), {
      wrapper,
    });
    await waitFor(() => expect(hook.result.current.follows.isLoading).toBe(false));
    const first = await act(() =>
      hook.result.current.follows.follow({ type: 'match', matchId: 'm104' }),
    );
    expect(first.isFirstFollow).toBe(true);
    await act(() =>
      hook.result.current.follows.follow({
        type: 'tournament',
        tournamentId: 'diwali',
        categories: 'all',
      }),
    );
    await waitFor(() => expect(hook.result.current.follows.isFollowingMatch('m104')).toBe(true));
    expect(hook.result.current.follows.followOf('diwali')?.categories).toBe('all');
    expect((await storage.get('api/follows', MergeFollowsInputSchema))?.matchIds).toEqual(['m104']);
    await act(() =>
      hook.result.current.follows.unfollow({ type: 'tournament', tournamentId: 'diwali' }),
    );

    // Tanvi Shah logs in: the follow is on her account and off the device.
    const request = await act(() =>
      hook.result.current.session.requestCode.mutateAsync({
        channel: 'whatsapp',
        role: 'player',
        mobile: '+919830040097',
      }),
    );
    const { code } = await must(
      mock.api.auth.demoCodeHint({ kind: 'login_code', requestId: request.id }),
    );
    await act(() =>
      hook.result.current.session.verifyCode.mutateAsync({ requestId: request.id, code }),
    );
    await waitFor(() => expect(hook.result.current.follows.follows.matchIds).toEqual(['m104']));
    expect((await must(mock.api.alerts.getFollows())).matchIds).toEqual(['m104']);
    expect(await storage.get('api/follows', MergeFollowsInputSchema)).toBeNull();
    await act(() => hook.result.current.follows.unfollow({ type: 'match', matchId: 'm104' }));
    await waitFor(() => expect(hook.result.current.follows.isFollowingMatch('m104')).toBe(false));
  });

  it('refetches what a write made stale', async () => {
    const mock = createTestMock();
    await mock.organiser();
    const { wrapper } = setUp(mock);
    const hook = await renderHook(
      () => ({
        match: useApiQuery('matches', 'get', { matchId: 'm110' }),
        move: useApiMutation('matches', 'move'),
      }),
      { wrapper },
    );
    await waitFor(() => expect(hook.result.current.match.data?.court).toBe(3));
    const clash = await act(() =>
      hook.result.current.move
        .mutateAsync({ matchId: 'm110', scheduledAt: '2026-09-30T08:30:00.000Z', court: 3 })
        .catch((error: unknown) => error),
    );
    expect([(clash as ApiFailure).code, (clash as ApiFailure).params?.matchId]).toEqual([
      'schedule_clash',
      'm107',
    ]);
    await act(() =>
      hook.result.current.move.mutateAsync({
        matchId: 'm110',
        scheduledAt: '2026-09-30T12:00:00.000Z',
        court: 4,
      }),
    );
    await waitFor(() => expect(hook.result.current.match.data?.court).toBe(4));
  });
});

describe('useRallyQueue', () => {
  it('gives the scorer its queue: online, offline with a count, synced', async () => {
    const mock = createTestMock();
    await mock.referee(1);
    const { wrapper } = setUp(mock);
    const scorer = await renderHook(() => useRallyQueue({ matchId: 'm101' }), { wrapper });
    await waitFor(() =>
      expect(scorer.result.current).toMatchObject({
        isReady: true,
        status: 'online',
        savedCount: 0,
      }),
    );
    await act(async () => void (await scorer.result.current.tap({ type: 'rally', winner: 0 })));
    await waitFor(() => expect(scorer.result.current.savedCount).toBe(0));
    expect((await must(mock.api.matches.get({ matchId: 'm101' }))).eventCount).toBe(56);

    await act(async () => mock.controls.network.setOffline(true));
    await waitFor(() => expect(scorer.result.current.status).toBe('offline'));
    await act(async () => void (await scorer.result.current.tap({ type: 'rally', winner: 1 })));
    await act(async () => void (await scorer.result.current.tap({ type: 'rally', winner: 1 })));
    expect(scorer.result.current).toMatchObject({
      status: 'offline',
      savedCount: 2,
      canConfirm: false,
    });
    // The connection is back: the queue is sent without anyone asking.
    await act(async () => mock.controls.network.setOffline(false));
    await waitFor(() =>
      expect(scorer.result.current).toMatchObject({
        status: 'synced',
        savedCount: 0,
        sentCount: 2,
      }),
    );
    expect((await must(mock.api.matches.get({ matchId: 'm101' }))).eventCount).toBe(58);
    await scorer.unmount();
  });

  it('makes one device id on a fresh device, so a reload keeps the saved rallies and the scorer (P0 regression)', async () => {
    const mock = createTestMock();
    await mock.referee(1);
    const { wrapper, storage } = setUp(mock);
    const claims = jest.spyOn(mock.client.scoring, 'claim');
    const first = await renderHook(() => useRallyQueue({ matchId: 'm101', court: 1 }), { wrapper });
    await waitFor(() =>
      expect(first.result.current).toMatchObject({ isReady: true, status: 'online' }),
    );
    await act(async () => mock.controls.network.setOffline(true));
    await waitFor(() => expect(first.result.current.status).toBe('offline'));
    await act(async () => void (await first.result.current.tap({ type: 'rally', winner: 0 })));
    await act(async () => void (await first.result.current.tap({ type: 'rally', winner: 1 })));
    await first.unmount();

    // The reload: the same device storage, a new scorer. Same id, so the queue is read back and the lock is its own.
    const kept = await storage.get('api/device-id', z.string());
    const second = await renderHook(() => useRallyQueue({ matchId: 'm101', court: 1 }), {
      wrapper,
    });
    await waitFor(() =>
      expect(second.result.current).toMatchObject({
        isReady: true,
        status: 'offline',
        savedCount: 2,
        isReadOnly: false,
      }),
    );
    await act(async () => mock.controls.network.setOffline(false));
    await waitFor(() =>
      expect(second.result.current).toMatchObject({
        status: 'synced',
        savedCount: 0,
        isReadOnly: false,
      }),
    );
    expect(new Set(claims.mock.calls.map(([input]) => input.deviceId))).toEqual(new Set([kept]));
    await second.unmount();
  });

  it('answers every concurrent caller with the one id it saved first', async () => {
    // The test environment's randomUUID is a constant, which would hide a second id: count instead.
    let made = 0;
    const uuid = jest
      .spyOn(globalThis.crypto, 'randomUUID')
      .mockImplementation(() => `0000-${(made += 1)}` as ReturnType<Crypto['randomUUID']>);
    const storage = createMemoryStorage();
    // Like IndexedDB: the value is read, then the answer arrives a little later, so every caller reads "none yet".
    const slow: typeof storage = {
      ...storage,
      get: async (key, schema) => {
        const value = await storage.get(key, schema);
        await new Promise((resolve) => setTimeout(resolve, 5));
        return value;
      },
    };
    const ids = await Promise.all([deviceIdOf(slow), deviceIdOf(slow), deviceIdOf(slow)]);
    expect(new Set(ids).size).toBe(1);
    expect(await storage.get('api/device-id', z.string())).toBe(ids[0]);
    uuid.mockRestore();
  });
});

describe('useCourtMatch', () => {
  it('keeps the court\'s match on the device, so the scorer opens after a reload with no signal', async () => {
    const mock = createTestMock();
    await mock.referee(1);
    const storage = createMemoryStorage();
    const mount = () => {
      const queryClient = createQueryClient();
      made.push(queryClient);
      const wrapper = ({ children }: { children: ReactNode }) => (
        <ApiProvider client={mock.client} storage={storage} queryClient={queryClient}>
          {children}
        </ApiProvider>
      );
      return renderHook(() => useCourtMatch(1), { wrapper });
    };
    const first = await mount();
    await waitFor(() => expect(first.result.current).toMatchObject({ isCached: false, match: { id: 'm101' } }));
    await first.unmount();
    // The reload: a new page, the same device, no signal.
    mock.controls.network.setOffline(true);
    const second = await mount();
    await waitFor(() => expect(second.result.current).toMatchObject({ isCached: true, match: { id: 'm101', status: 'live' } }));
    await second.unmount();
    mock.controls.network.setOffline(false);
  });
});

