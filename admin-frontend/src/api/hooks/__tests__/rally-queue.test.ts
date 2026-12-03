/**
 * State machine 6 on the referee's device: storage first, in order, once; Online, Offline with N saved,
 * Syncing, Synced; a conflict sets the saved rallies aside; confirm waits for an empty queue.
 */
import { z } from 'zod';

import type { Result } from '../../../contract';
import { createMemoryStorage } from '../../../storage/memory';
import type { ApiClient } from '../../client';
import { MINUTE, NOON, createHub, createTestMock, must } from '../../mock/__tests__/harness';
import { createRallyQueue } from '../rally-queue';
import { clearRefereeDevice } from '../session';

const MATCH = 'm101';
const DEVICE = 'ref-phone-1';

async function until(check: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !check(); i += 1) await new Promise((resolve) => setTimeout(resolve, 1));
  if (!check()) throw new Error('the queue did not settle');
}

async function setUp(wrap: (client: ApiClient) => ApiClient = (client) => client) {
  const [channel, shared] = [createHub(), createMemoryStorage()];
  const mock = createTestMock({ channel, storage: shared });
  await mock.referee(1);
  await mock.controls.flush();
  /** The organiser's desk: another tab, which stays online when the referee's device does not. */
  const desk = createTestMock({ channel, storage: shared });
  const device = createMemoryStorage();
  const later: (() => void)[] = [];
  const open = () => createRallyQueue({ client: wrap(mock.client), storage: device, matchId: MATCH, deviceId: DEVICE, now: () => NOON, schedule: (run) => void later.push(run) });
  const queue = open();
  await queue.start();
  const logLength = async () => (await desk.controls.snapshot.export()).db.logs[MATCH as never] as unknown as { seq: number }[];
  return { mock, desk, device, queue, open, later, logLength, state: () => queue.getState() };
}

describe('the offline rally queue', () => {
  it('scores online: saved, sent and accepted, with the score of the replay', async () => {
    const { mock, queue, state } = await setUp();
    const server = await must(mock.api.matches.get({ matchId: MATCH }));
    expect(state()).toMatchObject({ isReady: true, status: 'online', savedCount: 0, score: server.score, canConfirm: false, isReadOnly: false });
    const tapped = await queue.tap({ type: 'rally', winner: server.score.server });
    expect(tapped.ok).toBe(true);
    await until(() => state().savedCount === 0);
    const after = await must(mock.api.matches.get({ matchId: MATCH }));
    expect([after.eventCount, state().score, state().status]).toEqual([56, after.score, 'online']);
    await queue.tap({ type: 'timeout', side: 0 });
    await until(() => state().savedCount === 0);
    expect(state().score?.timeoutsLeft).toEqual((await must(mock.api.matches.get({ matchId: MATCH }))).score.timeoutsLeft);
  });

  it('keeps scoring offline, shows the count, survives a reload, and syncs once when the signal is back', async () => {
    const { mock, device, queue, open, later, logLength, state } = await setUp();
    mock.controls.network.setOffline(true);
    for (const winner of [0, 0, 1] as const) await queue.tap({ type: 'rally', winner });
    await until(() => state().status === 'offline');
    expect(state()).toMatchObject({ status: 'offline', savedCount: 3, canConfirm: false });
    // Viewers see nothing new: the public log is the accepted log.
    expect(await logLength()).toHaveLength(55);
    // Undo of a rally that was never sent takes it out of the queue; its number is used again.
    await queue.tap({ type: 'rally', winner: 1 });
    expect((await queue.undo()).ok).toBe(true);
    expect(state().savedCount).toBe(3);
    const shown = state().score;

    // The browser reloads while offline: the queue is read back from the device, with the same score and count.
    const reloaded = open();
    await reloaded.start();
    expect(reloaded.getState()).toMatchObject({ isReady: true, status: 'offline', savedCount: 3, score: shown });
    await reloaded.tap({ type: 'rally', winner: 0 });
    expect((await reloaded.confirm()).ok).toBe(false);

    // The signal is back: Syncing, then Synced with the number sent, then Online.
    mock.controls.network.setOffline(false);
    const seen: string[] = [];
    reloaded.subscribe(() => seen.push(reloaded.getState().status));
    await reloaded.retry();
    expect(reloaded.getState()).toMatchObject({ status: 'synced', savedCount: 0, sentCount: 4, error: null });
    expect(seen).toContain('syncing');
    later.forEach((run) => run());
    expect(reloaded.getState().status).toBe('online');
    // Applied once and in order: four more events, numbered 55 to 58.
    const log = await logLength();
    expect(log.slice(55).map((e) => e.seq)).toEqual([55, 56, 57, 58]);
    expect(reloaded.getState().score).toEqual((await must(mock.api.matches.get({ matchId: MATCH }))).score);
    // Sending the same queue again changes nothing.
    await reloaded.retry();
    expect(await logLength()).toHaveLength(59);
    expect(await device.keys('rally-queue/')).toEqual([`rally-queue/${MATCH}`]);
  });

  it('resends an event whose answer was lost, and undoes a sent event with an undo event, never by deletion', async () => {
    let lose = 1;
    const { mock, queue, logLength, state } = await setUp((client) => ({
      ...client,
      scoring: {
        ...client.scoring,
        submit: async (input) => {
          const answer = await client.scoring.submit(input);
          // Stored by the backend, but the answer never reaches the device.
          return lose-- > 0 ? ({ ok: false, error: { code: 'network', message: 'The answer was lost' } } satisfies Result<never>) : answer;
        },
      },
    }));
    const before = (await must(mock.api.matches.get({ matchId: MATCH }))).score;
    await queue.tap({ type: 'rally', winner: 0 });
    await until(() => state().status === 'offline');
    expect([state().savedCount, (await logLength()).length]).toEqual([1, 56]);
    // The referee undoes it. A send was tried, so it may be stored: an undo event with the next number is queued.
    await queue.undo();
    expect([state().savedCount, state().score]).toEqual([2, before]);
    await queue.retry();
    expect(state()).toMatchObject({ status: 'synced', savedCount: 0, sentCount: 2 });
    // The rally was skipped as already stored; the undo took it back.
    expect((await logLength()).length).toBe(55);
    expect((await must(mock.api.matches.get({ matchId: MATCH }))).score).toEqual(before);
  });

  it('sets the saved rallies aside when the organiser took the match over, and never applies them', async () => {
    const { mock, desk, queue, open, logLength, state } = await setUp();
    mock.controls.network.setOffline(true);
    await queue.tap({ type: 'rally', winner: 0 });
    await queue.tap({ type: 'rally', winner: 0 });
    await until(() => state().status === 'offline');
    await desk.organiser();
    await must(desk.api.scoring.claim({ matchId: MATCH, deviceId: 'desk-laptop', force: true }));
    await must(desk.api.scoring.submit({ matchId: MATCH, deviceId: 'desk-laptop', events: [{ type: 'rally', winner: 1, clientId: 'desk-laptop:m101:55', seq: 55, at: NOON }] }));

    mock.controls.network.setOffline(false);
    await mock.as('referee');
    await queue.retry();
    expect(state()).toMatchObject({ status: 'conflict', savedCount: 0, setAsideCount: 2, canConfirm: false });
    expect(state().error?.code).toBe('scorer_locked');
    expect((await queue.tap({ type: 'rally', winner: 0 })).ok).toBe(false);
    expect((await queue.confirm()).ok).toBe(false);
    // The organiser's rally is the only new one; the referee's two are kept on the device, not deleted.
    expect((await logLength()).map((e) => e.seq).slice(55)).toEqual([55]);
    const reopened = open();
    await reopened.start();
    expect(reopened.getState()).toMatchObject({ isReadOnly: true, setAsideCount: 2, savedCount: 0 });
  });

  it('keeps the queue when the PIN session ended, and goes on after the PIN is entered again', async () => {
    const { mock, desk, queue, state } = await setUp();
    mock.controls.network.setOffline(true);
    await queue.tap({ type: 'rally', winner: 0 });
    await until(() => state().status === 'offline');
    await desk.organiser();
    await must(desk.api.setup.setPin({ court: 1, pin: '4826' }));
    mock.controls.network.setOffline(false);
    await mock.as('referee');
    await queue.retry();
    expect(state()).toMatchObject({ status: 'offline', savedCount: 1 });
    expect(state().error?.code).toBe('unauthenticated');
    await must(mock.api.auth.loginReferee({ court: 1, pin: '4826' }));
    await queue.retry();
    expect(state()).toMatchObject({ status: 'synced', savedCount: 0, sentCount: 1, error: null });
  });

  it('refuses a tap the device cannot save, and offers Confirm only once the queue is empty and the match is over', async () => {
    const { mock, device, queue, state } = await setUp();
    const set = jest.spyOn(device, 'set').mockRejectedValueOnce(new Error('QuotaExceededError'));
    const before = state().score;
    const refused = await queue.tap({ type: 'rally', winner: 0 });
    expect([refused.ok, state().savedCount, state().score]).toEqual([false, 0, before]);
    set.mockRestore();

    // Side A wins every rally to the end of the match, the last few offline.
    for (let taps = 0; !state().score?.matchOver; taps += 1) {
      if (taps === 2) mock.controls.network.setOffline(true);
      await queue.tap({ type: 'rally', winner: 0 });
    }
    await until(() => state().status === 'offline');
    // The match is over on the device: no more taps, and Confirm waits for Synced.
    expect((await queue.tap({ type: 'rally', winner: 0 })).ok).toBe(false);
    expect(state().canConfirm).toBe(false);
    const early = await queue.confirm();
    expect(early.ok ? '' : early.error.code).toBe('invalid_state');
    mock.controls.network.setOffline(false);
    await queue.retry();
    expect(state()).toMatchObject({ status: 'synced', savedCount: 0, canConfirm: true });
    const done = await queue.confirm();
    expect(done.ok && done.data.status).toBe('completed');
  });

  it('keeps the saved log through an offline reload: Undo names and takes the last event of any kind, Undo to names queued rallies', async () => {
    const { mock, open, queue, state } = await setUp();
    mock.controls.network.setOffline(true);
    await queue.tap({ type: 'rally', winner: 0 });
    await queue.tap({ type: 'rally', winner: 1 });
    await queue.tap({ type: 'timeout', side: 0 });
    await until(() => state().status === 'offline');
    const reloaded = open();
    await reloaded.start();
    const after = reloaded.getState();
    expect([after.savedCount, after.saved.map((e) => e.type), after.log.length]).toEqual([3, ['rally', 'rally', 'timeout'], 58]);
    // D-E26: the time-out is the last event, so Undo names it and takes it, not the rally before it.
    expect(reloaded.describeUndo(['Sen / Mehta', 'Rao / Nair'])?.event.type).toBe('timeout');
    expect((await reloaded.undo()).ok).toBe(true);
    expect(reloaded.getState().saved.map((e) => e.type)).toEqual(['rally', 'rally']);
    const firstQueued = reloaded.getState().saved[0]?.clientId ?? '';
    expect(reloaded.describeUndoTo(firstQueued)?.removedCount).toBe(2);
  });

  it('previews a tap on the score the scorer shows, without saving it', async () => {
    const { queue, state } = await setUp();
    const shown = state().score;
    const foul = queue.preview({ type: 'penalty', side: 1, level: 'technical_foul', reason: 'Abuse of equipment' });
    expect(foul?.penalties.length).toBe((shown?.penalties.length ?? 0) + 1);
    expect([state().savedCount, state().score]).toEqual([0, shown]);
  });
});

describe('SEC-04, SEC-20, SEC-23: the queue on a shared or tampered phone', () => {
  it('numbers events with a random key, never the device id, and writes with the token its claim gave', async () => {
    const { mock, queue, state } = await setUp();
    await queue.tap({ type: 'rally', winner: 0 });
    await until(() => state().savedCount === 0);
    const [latest] = (await must(mock.api.matches.getFeed({ matchId: MATCH, limit: 1 }))).items;
    expect(latest?.event.clientId).toMatch(/^[0-9a-z]{8,}:55$/);
    expect(latest?.event.clientId).not.toContain(DEVICE);
    expect(queue.lockId()).toMatch(/^lock-/);
  });

  it('sets aside, and never sends, a saved queue that was edited on the device', async () => {
    const { mock, device, open } = await setUp();
    mock.controls.network.setOffline(true);
    const first = open();
    await first.start();
    for (const winner of [0, 1] as const) await first.tap({ type: 'rally', winner });
    // Someone with the phone swaps the order of the saved rallies.
    const saved = await device.get('rally-queue/m101', z.object({ events: z.array(z.object({ seq: z.number() }).passthrough()) }).passthrough());
    await device.set('rally-queue/m101', { ...saved, events: [...(saved?.events ?? [])].reverse() });
    mock.controls.network.setOffline(false);
    const reopened = open();
    await reopened.start();
    expect(reopened.getState()).toMatchObject({ status: 'conflict', savedCount: 0, setAsideCount: 2, error: { code: 'invalid_state' } });
  });

  it('clears the court from the device at logout, but keeps a queue that holds unsent rallies', async () => {
    const device = createMemoryStorage();
    await device.set('rally-queue/m101', { events: [], setAside: [] });
    await device.set('rally-queue/m102', { events: [{ seq: 1 }], setAside: [] });
    await device.set('rally-queue/m103', { events: [], setAside: [{ seq: 2 }] });
    await device.set('api/court-match/1', { id: 'm101' });
    await device.set('api/device-id', 'device-kept');
    await clearRefereeDevice(device);
    expect(await device.keys()).toEqual(['api/device-id', 'rally-queue/m102', 'rally-queue/m103']);
  });
});

describe('"Score on this phone instead" and the backend clock', () => {
  it('takes the scorer over with the court PIN; a wrong PIN changes nothing; the first phone sets its taps aside', async () => {
    const { mock, queue, state } = await setUp();
    const second = createRallyQueue({ client: mock.client, storage: createMemoryStorage(), matchId: MATCH, deviceId: 'ref-phone-2', now: () => NOON, schedule: () => undefined });
    await second.start();
    expect(second.getState()).toMatchObject({ isReady: true, isReadOnly: true, error: { code: 'scorer_locked' } });
    const { code: pin } = await must(mock.api.auth.demoCodeHint({ kind: 'court_pin', court: 1 }));
    const wrong = await second.takeOver(pin === '1357' ? '2468' : '1357');
    expect([wrong.ok || wrong.error.code, second.getState().isReadOnly]).toEqual(['pin_invalid', true]);
    const taken = await second.takeOver(pin);
    expect(taken.ok && taken.data).toMatchObject({ isReadOnly: false, status: 'online', error: null });
    expect((await second.tap({ type: 'rally', winner: 0 })).ok).toBe(true);
    await until(() => second.getState().savedCount === 0);
    expect((await must(mock.api.matches.get({ matchId: MATCH }))).eventCount).toBe(56);
    // The first phone's next tap meets the new lock: set aside, never sent.
    await queue.tap({ type: 'rally', winner: 1 });
    await until(() => state().status === 'conflict');
    expect([state().setAsideCount, (await must(mock.api.matches.get({ matchId: MATCH }))).eventCount]).toEqual([1, 56]);
  });

  it('stamps taps with the backend clock (system.now), also offline after a reload, and never before the last event', async () => {
    const mock = createTestMock();
    await mock.referee(1);
    const device = createMemoryStorage();
    const open = (now?: () => string) => createRallyQueue({ client: mock.client, storage: device, matchId: MATCH, deviceId: DEVICE, schedule: () => undefined, ...(now ? { now } : {}) });
    const near = (at: string | undefined) => Math.abs(Date.parse(at ?? '') - Date.parse(NOON)) < MINUTE;
    const online = open();
    await online.start();
    await online.tap({ type: 'rally', winner: 0 });
    expect(near(online.getState().log.at(-1)?.at)).toBe(true);
    online.release();
    mock.controls.network.setOffline(true);
    const reloaded = open();
    await reloaded.start();
    await reloaded.tap({ type: 'rally', winner: 0 });
    expect([reloaded.getState().status, near(reloaded.getState().saved.at(-1)?.at)]).toEqual(['offline', true]);
    // A clock behind the log never stamps a tap before the event it follows.
    const behind = open(() => '2026-09-30T00:00:00.000Z');
    await behind.start();
    const last = behind.getState().log.at(-1)?.at;
    await behind.tap({ type: 'rally', winner: 1 });
    expect(behind.getState().saved.at(-1)?.at).toBe(last);
  });
});
