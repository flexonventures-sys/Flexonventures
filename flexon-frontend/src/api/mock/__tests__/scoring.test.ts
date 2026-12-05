/**
 * Idempotent scoring (L-12, state machine 6, the backend's half): every event is applied once and in order,
 * whatever is sent twice, out of order or after a gap; one device scores at a time; a confirmed result is locked.
 */
import { MINUTE, NOON, type TestMock, codeOf, createTestMock, must, refusal } from './harness';

const DEVICE = 'ref-phone-1';
/** m101 is live on Court 1 with 55 events: numbers 0 to 54 (54 rallies and the change of ends after game 1). */
const MATCH = 'm101';
const rally = (seq: number, winner: 0 | 1 = 0) => ({ type: 'rally' as const, winner, clientId: `${DEVICE}:${MATCH}:${seq}`, seq, at: NOON });
const undoOf = (seq: number, undoes: number) => ({ type: 'undo' as const, undoes: `${DEVICE}:${MATCH}:${undoes}`, clientId: `${DEVICE}:${MATCH}:${seq}`, seq, at: NOON });
const timeout = (seq: number, side: 0 | 1) => ({ type: 'timeout' as const, side, clientId: `${DEVICE}:${MATCH}:${seq}`, seq, at: NOON });

async function scorer(): Promise<TestMock & { send: (...events: object[]) => ReturnType<TestMock['api']['scoring']['submit']> }> {
  const mock = createTestMock();
  await mock.referee(1);
  await must(mock.api.scoring.claim({ matchId: MATCH, deviceId: DEVICE }));
  const send = (...events: object[]) => mock.api.scoring.submit({ matchId: MATCH, deviceId: DEVICE, events: events as never });
  return { ...mock, send };
}

describe('idempotent scoring', () => {
  it('stores an event once however often it is sent, and applies a batch in sequence order', async () => {
    const { api, send } = await scorer();
    const heard: number[] = [];
    api.realtime.subscribe(`match:${MATCH}`, (event) => {
      if (event.type === 'score') heard.push(event.eventCount);
    });
    expect((await must(send(rally(55)))).lastSeq).toBe(55);
    // The answer was lost and the device sends it again: skipped, not applied twice.
    const again = await must(send(rally(55)));
    expect([again.eventCount, again.lastSeq]).toEqual([56, 55]);
    // Out of order inside a batch, with one already stored: applied as 56, 57, 58.
    const batch = await must(send(rally(58), rally(55), rally(57, 1), rally(56)));
    expect([batch.eventCount, batch.lastSeq]).toEqual([59, 58]);
    expect(heard).toEqual([56, 57, 58, 59]);
    // Every viewer reads the replay of the same log (invariant 4).
    const feed = await must(api.matches.getFeed({ matchId: MATCH, limit: 4 }));
    expect(feed.items.map((item) => item.event.seq)).toEqual([58, 57, 56, 55]);
    expect((await must(api.matches.get({ matchId: MATCH }))).score).toEqual(batch.score);
    expect(feed.items[0]?.state).toEqual(batch.score);
  });

  it('refuses a gap and a changed body, and then changes nothing at all', async () => {
    const { api, send } = await scorer();
    const before = await must(api.matches.get({ matchId: MATCH }));
    const gap = await refusal(send(rally(55), rally(57)));
    expect([gap.code, gap.params?.lastSeq]).toEqual(['sequence_gap', 54]);
    // The batch is all or nothing: 55 was not kept either, so the device sends again from the server's number.
    expect((await must(api.matches.get({ matchId: MATCH }))).eventCount).toBe(before.eventCount);
    await must(send(rally(55), rally(56)));
    expect((await refusal(send(rally(58)))).params?.lastSeq).toBe(56);
    // The same key with another body: the client must stop and report, never guess.
    expect((await refusal(send({ ...rally(56), winner: 1 }))).code).toBe('idempotency_mismatch');
    expect((await must(api.matches.get({ matchId: MATCH }))).eventCount).toBe(before.eventCount + 2);
    // A number that was already used, with a new key, is a gap too: the next number is 57.
    expect((await refusal(send({ ...rally(56), clientId: 'other-key' }))).code).toBe('sequence_gap');
  });

  it('undoes the last rally with an event of its own, also when the rally and its undo arrive together from the queue', async () => {
    const { api, send } = await scorer();
    const start = await must(api.matches.get({ matchId: MATCH }));
    const scored = await must(send(rally(55, start.score.server)));
    expect(scored.score).not.toEqual(start.score);
    const undone = await must(send(undoOf(56, 55)));
    expect([undone.score, undone.lastSeq]).toEqual([start.score, 56]);
    // Saved offline, then sent in one batch: a rally and the undo that takes it back.
    const queued = await must(send(rally(57, 1), undoOf(58, 57), rally(59, start.score.server)));
    expect([queued.score, queued.lastSeq]).toEqual([scored.score, 59]);
    // Only the last rally can be undone, and an undo is in the audit log.
    expect((await refusal(send(undoOf(60, 40)))).code).toBe('invalid_state');
    await expectUndoLogged(api);
  });

  it('gives each side two timeouts a game and refuses a third (D-E01)', async () => {
    const { api, send } = await scorer();
    const left = (await must(api.matches.get({ matchId: MATCH }))).score.timeoutsLeft[1];
    let seq = 55;
    for (let i = 0; i < left; i += 1) await must(send(timeout(seq++, 1)));
    expect((await must(api.matches.get({ matchId: MATCH }))).score.timeoutsLeft[1]).toBe(0);
    expect((await refusal(send(timeout(seq, 1)))).code).toBe('invalid_state');
    expect((await must(api.matches.getStats({ matchId: MATCH }))).timeoutsTaken[1]).toBeGreaterThanOrEqual(left);
  });

  it('lets one device score at a time, frees a silent device after a minute, and logs an organiser taking over', async () => {
    const mock = await scorer();
    const { api, controls, send } = mock;
    const mine = (await must(api.scoring.getCourt({ court: 1 }))).scorer?.lockedBy;
    expect(mine).toMatch(/^lock-/);
    expect((await refusal(api.scoring.claim({ matchId: MATCH, deviceId: 'ref-phone-2' }))).code).toBe('scorer_locked');
    expect(await codeOf(api.scoring.submit({ matchId: MATCH, deviceId: 'ref-phone-2', events: [{ ...rally(55), clientId: 'second' }] }))).toBe('scorer_locked');
    // A heartbeat keeps the lock; a minute of silence lets it go (open point 8).
    await controls.clock.advance(50_000);
    await must(api.scoring.heartbeat({ court: 1, deviceId: DEVICE, queuedCount: 2 }));
    await controls.clock.advance(50_000);
    expect((await must(api.scoring.getCourt({ court: 1 }))).scorer?.lockedBy).toBe(mine);
    await controls.clock.advance(MINUTE + 1000);
    expect((await must(api.scoring.getCourt({ court: 1 }))).scorer?.lockedBy).toBeNull();
    await must(api.scoring.claim({ matchId: MATCH, deviceId: DEVICE }));

    // The organiser takes over: the referee's saved rallies are refused, not applied (the organiser's change wins).
    await mock.organiser();
    expect(await codeOf(api.scoring.claim({ matchId: MATCH, deviceId: 'desk-laptop' }))).toBe('scorer_locked');
    const taken = await must(api.scoring.claim({ matchId: MATCH, deviceId: 'desk-laptop', force: true }));
    expect(taken.lockedBy).not.toBe(mine);
    expect((await must(api.audit.list({ matchId: MATCH, action: 'scorer_takeover' }))).total).toBe(1);
    await mock.as('referee');
    expect((await refusal(send(rally(55)))).code).toBe('scorer_locked');
  });

  it('takes no rally after the match is over, allows an undo until the result is confirmed, and locks it then', async () => {
    const mock = await scorer();
    const { api, send } = mock;
    let state = await must(api.scoring.getCourt({ court: 1 }));
    let seq = 55;
    expect(await codeOf(api.scoring.confirm({ matchId: MATCH, deviceId: DEVICE }))).toBe('invalid_state');
    while (!state.scorer?.score.matchOver) {
      await must(send(rally(seq++, 0)));
      state = await must(api.scoring.getCourt({ court: 1 }));
    }
    expect((await refusal(send(rally(seq, 0)))).code).toBe('invalid_state');
    // Undo after the match-winning rally (REF-005), then win it again.
    expect((await must(send(undoOf(seq, seq - 1)))).score.matchOver).toBe(false);
    expect((await must(send(rally(seq + 1, 0)))).score.matchOver).toBe(true);
    expect(await codeOf(api.scoring.confirm({ matchId: MATCH, deviceId: 'ref-phone-2' }))).toBe('scorer_locked');
    const done = await must(api.scoring.confirm({ matchId: MATCH, deviceId: DEVICE }));
    expect([done.status, done.result?.winner, done.result?.confirmedBy]).toEqual(['completed', 0, 'S. Ghosh']);
    // Late rallies from a queue are never applied on top of a completed match.
    expect((await refusal(send(rally(seq + 2, 1)))).code).toBe('match_locked');
    // The referee stays on the court and sees the next match (C-33).
    const next = await must(api.scoring.getCourt({ court: 1 }));
    expect([next.current, next.next?.id]).toEqual([null, 'm111']);
  });
});

/** The undo of the test above is in the audit log, which only an organiser reads. */
async function expectUndoLogged(api: TestMock['api']): Promise<void> {
  const request = await must(api.auth.requestCode({ channel: 'email', role: 'organiser', email: 'ops@flexonventures.in' }));
  const { code } = await must(api.auth.demoCodeHint({ kind: 'login_code', requestId: request.id }));
  await must(api.auth.verifyCode({ requestId: request.id, code }));
  expect((await must(api.audit.list({ matchId: MATCH, action: 'undo' }))).total).toBe(2);
}
