/**
 * The official rules through the API (D-21 to D-23): the called status and late-arrival forfeits, every event
 * kind on the scorer with the standard time-out allowance, "Undo to", standings with withdrawn entries and the
 * tie-break order, the consolation bracket, and the rest between matches in the schedule.
 */
import { TIE_BREAK_ORDER } from '../../../contract';

import { MINUTE, accounts, codeOf, createTestMock, draft, must, refusal } from './harness';

const ORDER = ['head_to_head', 'point_difference', 'head_to_head_point_difference', 'next_highest_point_difference', 'points_scored', 'manual'];

describe('called matches and late-arrival forfeits (D-22)', () => {
  it('calls a match, lists it as not started, and offers a game then a match forfeit, never by itself', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    await mock.organiser();
    await controls.clock.setVenueTime('12:30');
    const called = await must(api.matches.call({ matchId: 'm104' }));
    expect([called.status, called.calledAt, called.forfeit?.available]).toEqual(['called', await controls.clock.now(), 'none']);
    expect((await must(api.matches.call({ matchId: 'm104' }))).calledAt).toBe(called.calledAt);
    expect((await must(api.matches.list({ status: 'scheduled', court: 4 }))).items.map((m) => m.id)).toContain('m104');
    expect((await must(api.matches.list({ status: 'called' }))).items.map((m) => m.id)).toEqual(['m104']);
    expect(await refusal(api.matches.awardGameForfeit({ matchId: 'm104', side: 1, reason: 'Not here' }))).toMatchObject({ code: 'invalid_state' });
    // Not called: no late-arrival clock.
    expect(await codeOf(api.matches.awardMatchForfeit({ matchId: 'm110', side: 1, reason: 'Not here' }))).toBe('invalid_state');

    await controls.clock.advance(10 * MINUTE);
    const kinds = async () => (await must(api.organiser.listNeedsYou())).flatMap((i) => ('matchId' in i && i.matchId === 'm104' ? [i.kind] : []));
    expect(await kinds()).toEqual(['game_forfeit_available']);
    expect((await must(api.matches.get({ matchId: 'm104' }))).status).toBe('called');
    expect(await codeOf(api.matches.awardMatchForfeit({ matchId: 'm104', side: 1, reason: 'Not here' }))).toBe('invalid_state');
    await controls.clock.advance(5 * MINUTE);
    expect(await kinds()).toEqual(['match_forfeit_available']);
    const done = await must(api.matches.awardMatchForfeit({ matchId: 'm104', side: 1, reason: 'Jain / Pillai did not arrive' }));
    expect([done.status, done.result?.winner, done.result?.outcome, done.result?.games]).toEqual(['completed', 0, 'match_forfeit', [[11, 0], [11, 0]]]);
    expect((await must(api.audit.list({ matchId: 'm104', action: 'forfeit' }))).total).toBe(1);
  });

  it('a game forfeit starts the match from game 2 on its court; a one-game match takes a match forfeit only', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    await mock.organiser();
    await controls.clock.setVenueTime('12:30');
    await must(api.matches.call({ matchId: 'm104' }));
    await must(api.matches.call({ matchId: 'm107' }));
    await controls.clock.advance(10 * MINUTE);
    expect(await refusal(api.matches.awardGameForfeit({ matchId: 'm107', side: 0, reason: 'Not here' }))).toMatchObject({ code: 'invalid_state' });
    const live = await must(api.matches.awardGameForfeit({ matchId: 'm104', side: 1, reason: 'Not here' }));
    expect([live.status, live.score.gamesWon, live.score.gameNumber, live.forfeit]).toEqual(['live', [1, 0], 2, null]);
  });
});

describe('the scorer: every event kind, on own court', () => {
  async function referee() {
    const mock = createTestMock();
    await mock.referee(1);
    const state = await must(mock.api.scoring.claim({ matchId: 'm101', deviceId: 'phone-1' }));
    let seq = (state.lastSeq ?? -1) + 1;
    const at = await mock.controls.clock.now();
    // A refused event is not stored, so its number is used again.
    const send = async (event: Record<string, unknown>) => {
      const body = { ...event, clientId: `phone-1:m101:${seq}`, seq, at };
      const answer = await mock.api.scoring.submit({ matchId: 'm101', deviceId: 'phone-1', events: [body as never] });
      if (answer.ok) seq += 1;
      return answer;
    };
    return { mock, send, state };
  }

  it('counts only standard time-outs against the allowance, and takes penalties, refusing what is not due', async () => {
    const { mock, send, state } = await referee();
    let left = state.score.timeoutsLeft[1];
    for (; left > 0; left -= 1) await must(send({ type: 'timeout', side: 1 }));
    expect((await refusal(send({ type: 'timeout', side: 1 }))).code).toBe('invalid_state');
    // A medical or equipment time-out is not part of the allowance (21.A).
    await must(send({ type: 'timeout', side: 1, kind: 'medical', player: 0 }));
    await must(send({ type: 'timeout', side: 1, kind: 'equipment' }));
    const before = (await must(mock.api.matches.get({ matchId: 'm101' }))).score;
    const fouled = await must(send({ type: 'penalty', side: 1, level: 'technical_foul', reason: 'Abusive language' }));
    expect(fouled.score.points).not.toEqual(before.points);
    expect(fouled.score.penalties.length).toBeGreaterThan(0);
    // The match is under way: a setup now is refused, and nothing is kept.
    const count = fouled.eventCount;
    expect((await refusal(send({ type: 'setup', tossWinner: 0, choice: 'serve', firstServer: 0, ends: 0, startingServers: [0, 0] }))).code).toBe('invalid_state');
    expect((await must(mock.api.matches.get({ matchId: 'm101' }))).eventCount).toBe(count);
    await mock.organiser();
    expect((await must(mock.api.audit.list({ matchId: 'm101', action: 'penalty' }))).total).toBe(1);
    // Another court's referee may send none of it.
    await mock.referee(2);
    expect(await codeOf(mock.api.scoring.describeUndoTo({ matchId: 'm101', from: 'x' }))).toBe('forbidden');
  });

  it('describes and makes an "Undo to": the rallies from there go, the time-out stays', async () => {
    const { mock, send } = await referee();
    const feed = await must(mock.api.matches.getFeed({ matchId: 'm101', limit: 5 }));
    const rallies = feed.items.filter((i) => i.event.type === 'rally');
    const from = rallies[1]?.event.clientId ?? '';
    await must(send({ type: 'timeout', side: 0, kind: 'referee' }));
    const preview = await must(mock.api.scoring.describeUndoTo({ matchId: 'm101', from }));
    expect([preview.removedCount, preview.calls.length]).toEqual([2, 2]);
    expect(preview.text).toMatch(/2 rallies/);
    const before = await must(mock.api.matches.get({ matchId: 'm101' }));
    const after = await must(send({ type: 'undo_to', from }));
    // The undo itself is not an event of the log, as with a plain undo.
    expect(after.eventCount).toBe(before.eventCount - 2);
    // Back to the score after the rally before `from`.
    expect(after.score.call).toBe(rallies[2]?.state.call);
    expect(await codeOf(mock.api.scoring.describeUndoTo({ matchId: 'm101', from }))).toBe('not_found');
  });
});

describe('standings, brackets and the schedule', () => {
  it('give the tie-break order in use and list a withdrawn entry last, removed', async () => {
    const mock = createTestMock();
    const { api } = mock;
    expect(TIE_BREAK_ORDER).toEqual(ORDER);
    const table = await must(api.draw.getStandings({ categoryId: 'kol26-md' }));
    expect(table.tieBreakOrder).toEqual(ORDER);
    expect((await must(api.teams.getTable({ tournamentId: 'league1' }))).tieBreakOrder).toEqual(ORDER);
    const group = table.groups[0];
    const leaving = group?.rows[0]?.id ?? '';
    await mock.organiser();
    await must(api.entries.edit({ entryId: leaving, status: 'withdrawn', reason: 'Injured' }));
    const rows = (await must(api.draw.getStandings({ categoryId: 'kol26-md' }))).groups[0]?.rows ?? [];
    expect([rows[rows.length - 1]?.id, rows[rows.length - 1]?.removed, rows[rows.length - 1]?.qualifies]).toEqual([leaving, true, false]);
  });

  it('make a consolation bracket when the draw asks for one, and schedule it with the rest asked for', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    const cup = await must(api.tournaments.create(draft({ format: { stage: 'ko', groupCount: 1, qualifiersPerGroup: 1, matchMinutes: 30, pointsPerWin: 2, firstMatchTime: '09:00', walkoverAfterMinutes: 10 } })));
    const category = cup.categories[0]?.id ?? '';
    for (const n of [11, 13, 15, 17]) {
      await accounts(api, [[`Om ${n}`, `+9198765000${n}`], [`Dev ${n}`, `+9198765000${n + 1}`]]);
      await must(api.entries.addAtDesk({ tournamentId: cup.id, categoryId: category, players: [{ name: `Om ${n}`, mobile: `+9198765000${n}` }, { name: `Dev ${n}`, mobile: `+9198765000${n + 1}` }], teamName: null, isPaidAtDesk: true }));
    }
    await must(api.tournaments.setEntriesClosed({ tournamentId: cup.id, isClosed: true }));
    expect((await must(api.draw.generate({ categoryId: category, groupCount: 1, qualifiersPerGroup: 1, thirdPlace: 'consolation' }))).thirdPlace).toBe('consolation');
    await must(api.draw.confirm({ categoryId: category }));
    const bracket = await must(api.draw.getBracket({ categoryId: category }));
    expect([bracket.rounds.map((r) => r.length), bracket.consolation.flat().length > 0]).toEqual([[2, 1], true]);
    const built = await must(api.schedule.build({ tournamentId: cup.id, firstMatchTime: '09:00', matchMinutes: 30, minRestMinutes: 20 }));
    expect([built.minRestMinutes, built.slots.length]).toEqual([20, 3 + bracket.consolation.flat().length]);
  });
});
