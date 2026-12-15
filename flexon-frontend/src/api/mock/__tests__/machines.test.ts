/**
 * One test for each state machine of `docs/state-machines.md` that the backend owns (1 to 5): the main path,
 * then the guards and edge cases, with the audit entry, the alert and the realtime event each transition names.
 * Machine 6 (the offline rally queue) is `scoring.test.ts` here and `hooks/__tests__/rally-queue.test.tsx`.
 */
import type { ChannelName } from '../../../contract';
import { buildSeed } from '../seed';

import { AARAV, KABIR, MINUTE, NOON, TANVI, type TestMock, accounts, codeOf, createTestMock, draft, must, playOut, refusal } from './harness';

const HOUR = 60 * MINUTE;
const seed = buildSeed(new Date(NOON));
const mobileOf = (playerId: string) => seed.contacts.find((c) => c.playerId === playerId)?.mobile ?? '';

/** Every event a channel delivers, as "channel type". */
function listen(mock: TestMock, names: readonly ChannelName[]): string[] {
  const heard: string[] = [];
  for (const name of names) mock.api.realtime.subscribe(name, (event: { type: string }) => heard.push(`${name} ${event.type}`));
  return heard;
}
const auditActions = async (mock: TestMock, filter: Record<string, string>) => (await must(mock.api.audit.list({ ...filter, limit: 100 }))).items.map((a) => a.action);
const alertKinds = async (mock: TestMock) => (await must(mock.api.alerts.list({ limit: 100 }))).items.map((a) => a.body.kind);

describe('state machine 1: tournament', () => {
  it('goes through the six steps in order, and refuses a step out of order', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    await mock.organiser();
    const opensAt = new Date(Date.parse(NOON) + HOUR).toISOString();
    const cup = await must(api.tournaments.create(draft({}, { opensAt })));
    const [category] = cup.categories;
    const categoryId = category?.id ?? '';
    const heard = listen(mock, [`tournament:${cup.id}`]);

    // Published, entries not open yet: listed at once, nobody can enter.
    expect([cup.status, cup.entryPhase, cup.progress.done, cup.action.kind]).toEqual(['upcoming', 'not_open', 1, 'not_open']);
    expect((await must(api.tournaments.list({ limit: 50 }))).items.some((t) => t.id === cup.id)).toBe(true);
    // The same draft sent again answers the tournament it made.
    expect((await must(api.tournaments.create(draft({}, { opensAt })))).id).toBe(cup.id);
    await mock.player(AARAV);
    const entering = { tournamentId: cup.id, categoryId, answers: {}, partner: { name: 'Kabir Mehta', mobile: KABIR }, wantsPartner: false, team: null, acceptsRules: true as const };
    expect(await codeOf(api.entries.create(entering))).toBe('entries_closed');

    // The clock opens entries: no audit entry, one `updated` event.
    await controls.clock.advance(HOUR + MINUTE);
    expect((await must(api.tournaments.get({ tournamentId: cup.id }))).entryPhase).toBe('open');
    expect(heard).toContain(`tournament:${cup.id} updated`);
    await mock.as('organiser');

    // A later step is refused while an earlier one is open.
    expect(await codeOf(api.draw.generate({ categoryId, groupCount: 1, qualifiersPerGroup: 1 }))).toBe('invalid_state');
    expect(await codeOf(api.schedule.build({ tournamentId: cup.id, firstMatchTime: '09:00', matchMinutes: 30 }))).toBe('invalid_state');
    expect(await codeOf(api.tournaments.publishResults({ tournamentId: cup.id }))).toBe('invalid_state');

    const pairs = [['Om Rai', '+919876500011', 'Dev Rai', '+919876500012'], ['Jai Sethi', '+919876500013', 'Ravi Sethi', '+919876500014']] as const;
    await accounts(api, pairs.flatMap(([a, am, b, bm]) => [[a, am], [b, bm]] as const));
    for (const [a, am, b, bm] of pairs) await must(api.entries.addAtDesk({ tournamentId: cup.id, categoryId, players: [{ name: a, mobile: am }, { name: b, mobile: bm }], teamName: null, isPaidAtDesk: true }));

    // Close, reopen (a closing date in the future), close again.
    expect((await must(api.tournaments.setEntriesClosed({ tournamentId: cup.id, isClosed: true }))).progress.done).toBe(3);
    expect((await must(api.tournaments.setEntriesClosed({ tournamentId: cup.id, isClosed: false }))).entryPhase).toBe('open');
    await must(api.tournaments.setEntriesClosed({ tournamentId: cup.id, isClosed: true }));
    await mock.as('player');
    expect(await codeOf(api.entries.create(entering))).toBe('entries_closed');
    await mock.as('organiser');

    // The draw: generated, confirmed, and from then on entries cannot reopen.
    expect(await codeOf(api.draw.confirm({ categoryId }))).toBe('invalid_state');
    await must(api.draw.generate({ categoryId, groupCount: 1, qualifiersPerGroup: 1 }));
    expect((await must(api.tournaments.get({ tournamentId: cup.id }))).progress.done).toBe(3);
    await must(api.draw.confirm({ categoryId }));
    expect(heard).toContain(`tournament:${cup.id} draw`);
    expect((await must(api.tournaments.get({ tournamentId: cup.id }))).progress.done).toBe(4);
    expect(await codeOf(api.tournaments.setEntriesClosed({ tournamentId: cup.id, isClosed: false }))).toBe('invalid_state');
    expect(await codeOf(api.draw.swap({ categoryId, a: { group: 0, index: 0 }, b: { group: 0, index: 1 } }))).toBe('invalid_state');
    // Groups and qualifiers are fixed once the draw is confirmed (ORG-024).
    expect(await codeOf(api.tournaments.update({ tournamentId: cup.id, patch: { format: { ...cup.format, groupCount: 2 } } }))).toBe('invalid_state');

    // The schedule: matches exist only once it is published.
    expect(await codeOf(api.schedule.publish({ tournamentId: cup.id }))).toBe('invalid_state');
    await must(api.schedule.build({ tournamentId: cup.id, firstMatchTime: '09:00', matchMinutes: 30 }));
    expect((await must(api.matches.list({ tournamentId: cup.id }))).total).toBe(0);
    expect((await must(api.schedule.publish({ tournamentId: cup.id }))).matchCount).toBe(1);
    expect(heard).toContain(`tournament:${cup.id} schedule`);
    const [match] = (await must(api.matches.list({ tournamentId: cup.id }))).items;
    expect([match?.status, (await must(api.tournaments.get({ tournamentId: cup.id }))).progress.done]).toEqual(['scheduled', 5]);

    // Results need every match completed; starting the first match turns the tournament live.
    const early = await refusal(api.tournaments.publishResults({ tournamentId: cup.id }));
    expect([early.code, early.params?.unfinished]).toEqual(['invalid_state', 1]);
    await must(api.matches.start({ matchId: match?.id ?? '', firstServer: 0, court: 4 }));
    expect((await must(api.tournaments.get({ tournamentId: cup.id }))).status).toBe('live');
    await playOut(mock, match?.id ?? '', 'desk-laptop');
    await must(api.scoring.confirm({ matchId: match?.id ?? '', deviceId: 'desk-laptop' }));
    const done = await must(api.tournaments.publishResults({ tournamentId: cup.id }));
    expect([done.status, done.progress.done, done.champions.length]).toEqual(['completed', 6, 1]);

    expect((await auditActions(mock, { tournamentId: cup.id })).filter((a) => /^(tournament|entries|draw_confirm|schedule|results)/.test(a)).reverse()).toEqual([
      'tournament_publish',
      'entries_close',
      'entries_reopen',
      'entries_close',
      'draw_confirm',
      'schedule_publish',
      'results_publish',
    ]);
  });

  it('refuses a draft that cannot be published, and a draw with fewer than two entries', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    expect((await refusal(api.tournaments.create(draft({ endsOn: '2026-10-09' })))).field).toBe('endsOn');
    expect(await codeOf(api.tournaments.create(draft({ categories: [] })))).toBe('validation');
    expect(await codeOf(api.tournaments.create(draft({}, { closesAt: '2026-09-28T00:00:00.000Z' })))).toBe('validation');
    const cup = await must(api.tournaments.create(draft()));
    await must(api.tournaments.setEntriesClosed({ tournamentId: cup.id, isClosed: true }));
    expect(await codeOf(api.draw.generate({ categoryId: cup.categories[0]?.id ?? '', groupCount: 1, qualifiersPerGroup: 1 }))).toBe('invalid_state');
    // A category with entries cannot be removed.
    expect(await codeOf(api.tournaments.saveCategories({ tournamentId: 'diwali', categories: draft().categories }))).toBe('conflict');
  });
});

describe('state machine 2: match', () => {
  it('starts, scores, confirms and moves the winner on; standings, ratings and alerts follow', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    const heard = listen(mock, ['match:m104', 'court:4', 'tournament:kol26', 'organiser:today']);

    // Start: the court must be free and both sides known.
    expect(await codeOf(api.matches.start({ matchId: 'm108', firstServer: 0 }))).toBe('conflict');
    expect(await codeOf(api.matches.start({ matchId: 'm125', firstServer: 0, court: 4 }))).toBe('invalid_state');
    const live = await must(api.matches.start({ matchId: 'm104', firstServer: 1 }));
    expect([live.status, live.firstServer, live.score.server]).toEqual(['live', 1, 1]);
    // Safe to repeat: a live match answers itself.
    expect((await must(api.matches.start({ matchId: 'm104', firstServer: 0 }))).firstServer).toBe(1);
    expect(heard).toEqual(expect.arrayContaining(['match:m104 status', 'court:4 assignment', 'tournament:kol26 match', 'organiser:today board', 'organiser:today activity']));
    expect((await auditActions(mock, { matchId: 'm104' }))[0]).toBe('match_start');

    // Only a finished match can be confirmed; then the result is locked.
    expect(await codeOf(api.scoring.confirm({ matchId: 'm104', deviceId: 'desk' }))).toBe('invalid_state');
    const ratingBefore = (await must(api.players.get({ playerId: 'aj' }))).rating;
    await playOut(mock, 'm104', 'desk');
    const board = await must(api.organiser.getDayBoard({}));
    expect(board.courts[3]?.state).toBe('awaiting_confirm');
    const result = await must(api.scoring.confirm({ matchId: 'm104', deviceId: 'desk' }));
    expect([result.status, result.result?.winner, result.result?.games]).toEqual(['completed', 0, [[11, 0], [11, 0]]]);
    expect(heard).toEqual(expect.arrayContaining(['match:m104 result', 'tournament:kol26 standings']));
    expect((await must(api.players.get({ playerId: 'aj' }))).rating).toBeGreaterThan(ratingBefore);
    expect(await codeOf(api.scoring.submit({ matchId: 'm104', deviceId: 'desk', events: [{ type: 'rally', winner: 1, clientId: 'late', seq: 99, at: NOON }] }))).toBe('match_locked');
    // Safe to repeat.
    expect((await must(api.scoring.confirm({ matchId: 'm104', deviceId: 'desk' }))).status).toBe('completed');

    // A knockout winner takes their place in the next round (SYS-018): m101 is quarter-final 1 of the men's doubles.
    await playOut(mock, 'm101', 'desk', 1);
    await must(api.scoring.confirm({ matchId: 'm101', deviceId: 'desk' }));
    expect((await must(api.matches.get({ matchId: 'm133' }))).sides[0].entryId).toBe('kol26-e005');
    // Aarav Sen played it and follows the category: one alert for the result, with the games.
    await mock.player(AARAV);
    const alerts = (await must(api.alerts.list({ limit: 100 }))).items;
    expect(alerts.filter((a) => a.body.kind === 'result' && a.link?.type === 'match' && a.link.matchId === 'm101')).toHaveLength(1);
    expect((await must(api.players.get({ playerId: 'as' }))).form[0]).toBe('L');
  });

  it('moves a match only into a free slot, and alerts once for each accepted move', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    const heard = listen(mock, ['match:m110', 'court:3', 'court:4']);
    // m107 is Court 3 at 2:00 PM; m110 moved onto it clashes on the court.
    const clash = await refusal(api.matches.move({ matchId: 'm110', scheduledAt: '2026-09-30T08:30:00.000Z', court: 3 }));
    expect([clash.code, clash.params?.matchId]).toEqual(['schedule_clash', 'm107']);
    expect((await must(api.matches.previewMove({ matchId: 'm110', scheduledAt: '2026-09-30T08:30:00.000Z', court: 3 }))).clash?.matchId).toBe('m107');
    // A player on two courts at once: Rohan Das plays m105 at 3:00 PM on Court 2.
    expect((await refusal(api.matches.move({ matchId: 'm110', scheduledAt: '2026-09-30T09:30:00.000Z', court: 4 }))).code).toBe('schedule_clash');
    expect(heard).toEqual([]);
    // The slot it already has: nothing changes, nobody is told.
    const same = await must(api.matches.move({ matchId: 'm110', scheduledAt: '2026-09-30T11:30:00.000Z', court: 3 }));
    expect([same.movedFrom, heard]).toEqual([null, []]);

    const moved = await must(api.matches.move({ matchId: 'm110', scheduledAt: '2026-09-30T12:00:00.000Z', court: 4, reason: 'Court 3 is wet' }));
    expect(moved.movedFrom).toMatchObject({ court: 3, scheduledAt: '2026-09-30T11:30:00.000Z' });
    expect(heard).toEqual(expect.arrayContaining(['match:m110 moved', 'court:3 assignment', 'court:4 assignment']));
    const [entry] = (await must(api.audit.list({ matchId: 'm110' }))).items;
    expect([entry?.action, entry?.reason, entry?.before, entry?.after]).toEqual(['move', 'Court 3 is wet', { scheduledAt: '2026-09-30T11:30:00.000Z', court: 3 }, { scheduledAt: '2026-09-30T12:00:00.000Z', court: 4 }]);
    // Rohan Das plays it: one alert for the move.
    await mock.player(mobileOf('rd'));
    expect((await alertKinds(mock)).filter((kind) => kind === 'schedule_change')).toHaveLength(1);
    // A completed match cannot be moved.
    await mock.as('organiser');
    expect(await codeOf(api.matches.move({ matchId: 'm092', scheduledAt: '2026-09-30T12:00:00.000Z', court: 1 }))).toBe('match_locked');
  });

  it('awards a walkover only once it is available, and only an organiser corrects a result', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    await mock.organiser();
    // m104 is due at 12:30 PM: a walkover is available 10 minutes later, and never awarded by the clock.
    expect((await must(api.matches.get({ matchId: 'm104' }))).walkover?.eligible).toBe(false);
    expect(await codeOf(api.matches.awardWalkover({ matchId: 'm104', winner: 0, reason: 'No show' }))).toBe('invalid_state');
    const heard = listen(mock, ['organiser:today']);
    await controls.clock.setVenueTime('12:41');
    expect(heard).toContain('organiser:today board');
    const waiting = await must(api.matches.get({ matchId: 'm104' }));
    expect([waiting.status, waiting.walkover?.eligible]).toEqual(['scheduled', true]);
    // D-22: "needs you" lists the late-arrival forfeits of called matches now, not walkovers.
    expect((await must(api.organiser.listNeedsYou())).some((i) => 'matchId' in i && i.matchId === 'm104')).toBe(false);
    expect(await codeOf(api.matches.awardWalkover({ matchId: 'm104', winner: 0, reason: '' }))).toBe('validation');
    const awarded = await must(api.matches.awardWalkover({ matchId: 'm104', winner: 1, reason: 'Jain / Pillai did not arrive' }));
    expect(awarded.result).toMatchObject({ winner: 1, walkover: true, games: [[0, 11], [0, 11]], walkoverReason: 'Jain / Pillai did not arrive' });
    expect((await auditActions(mock, { matchId: 'm104' }))[0]).toBe('walkover');
    // A walkover changes no rating (D-E11).
    expect((await must(api.players.get({ playerId: 'aj' }))).rating).toBe(seed.players.find((p) => p.id === 'aj')?.rating);

    // Corrections: organiser only, a reason, and a result the rules could produce (D-E12).
    await mock.referee(1);
    expect(await codeOf(api.matches.correctResult({ matchId: 'm092', games: [[11, 6], [11, 4]], reason: 'Wrong score' }))).toBe('forbidden');
    await mock.as('organiser');
    expect(await codeOf(api.matches.correctResult({ matchId: 'm092', games: [[11, 10], [11, 4]], reason: 'Wrong score' }))).toBe('validation');
    expect(await codeOf(api.matches.correctResult({ matchId: 'm105', games: [[11, 6], [11, 4]], reason: 'Not played yet' }))).toBe('invalid_state');
    const before = await must(api.matches.get({ matchId: 'm092' }));
    const events = listen(mock, ['match:m092']);
    const corrected = await must(api.matches.correctResult({ matchId: 'm092', games: [[11, 6], [11, 4]], reason: 'Second game was 11-4' }));
    expect(corrected.corrections[0]).toMatchObject({ reason: 'Second game was 11-4', byName: (await must(api.auth.getSession()))?.displayName, before: { games: before.result?.games }, after: { games: [[11, 6], [11, 4]] } });
    expect([corrected.status, events]).toEqual(['completed', ['match:m092 result']]);
    const [logged] = (await must(api.audit.list({ matchId: 'm092', action: 'correct' }))).items;
    expect(logged?.reason).toBe('Second game was 11-4');
  });

  it('puts the other side into the next round when a correction changes a knockout winner', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    await playOut(mock, 'm101', 'desk', 0);
    await must(api.scoring.confirm({ matchId: 'm101', deviceId: 'desk' }));
    expect((await must(api.matches.get({ matchId: 'm133' }))).sides[0].entryId).toBe('kol26-e001');
    const table = (await must(api.draw.getBracket({ categoryId: 'kol26-md' }))).rounds[1]?.[0]?.names[0];
    expect(table).toBe('Sen / Mehta');
    await must(api.matches.correctResult({ matchId: 'm101', games: [[9, 11], [9, 11]], reason: 'Sides were swapped on the sheet' }));
    expect((await must(api.matches.get({ matchId: 'm133' }))).sides[0].entryId).toBe('kol26-e005');
  });
});

describe('state machine 3: entry', () => {
  it('takes a pair from the entry form to confirmed: pay, partner link, review', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    const desk = listen(mock, ['tournament:diwali']);
    await mock.player(TANVI);
    const input = { tournamentId: 'diwali', categoryId: 'diwali-xd30', answers: { email: 'tanvi@example.com', gender: 'F' }, partner: { name: 'Aditya Jain', mobile: mobileOf('aj') }, wantsPartner: false, team: null, acceptsRules: true as const };
    // The organiser's required question must be answered (C-34).
    expect(await codeOf(api.entries.create({ ...input, answers: {} }))).toBe('validation');
    const placesBefore = (await must(api.tournaments.get({ tournamentId: 'diwali' }))).places.taken;
    const { entry, order } = await must(api.entries.create(input));
    expect([entry.status, entry.number.startsWith('FX-'), order?.amountPaise, order?.status]).toEqual(['pending_payment', true, 140_000, 'created']);
    expect(await codeOf(api.entries.create(input))).toBe('duplicate_entry');
    // An unpaid entry holds no place (open point 2).
    expect((await must(api.tournaments.get({ tournamentId: 'diwali' }))).places.taken).toBe(placesBefore);

    await must(api.payments.pay({ orderId: order?.id ?? '', method: 'upi' }));
    const paid = await must(api.entries.get({ entryId: entry.id }));
    expect([paid.status, paid.partnerInvite?.confirmedAt, Date.parse(paid.partnerInvite?.holdUntil ?? '') - Date.parse(NOON)]).toEqual(['pending_partner', null, 48 * HOUR]);
    expect((await must(api.tournaments.get({ tournamentId: 'diwali' }))).places.taken).toBe(placesBefore + 1);
    expect(desk).toContain('tournament:diwali places');
    // The link is the only secret: no read gives it, and the partner must hold the invited mobile.
    expect(JSON.stringify(paid)).not.toContain('partner-');
    const token = (await controls.links.partner(entry.id)) ?? '';
    expect(await codeOf(api.entries.confirmPartner({ token }))).toBe('forbidden');
    await mock.player(mobileOf('aj'));
    const pair = await must(api.entries.confirmPartner({ token }));
    expect([pair.status, pair.playerIds]).toEqual(['pending_review', ['ts', 'aj']]);

    // Manual approval: the organiser approves; both players are told.
    await mock.organiser();
    const { decided, failed } = await must(api.entries.decide({ entryIds: [entry.id, 'diwali-e057'], decision: 'approve' }));
    expect([decided.map((e) => e.status), failed.map((f) => f.error.code)]).toEqual([['confirmed', 'confirmed'], []]);
    expect(await auditActions(mock, { entryId: entry.id })).toContain('entry_approve');
    await mock.player(TANVI);
    expect((await must(api.alerts.list({ limit: 5 }))).items[0]?.body).toMatchObject({ kind: 'entry_update', entryId: entry.id, status: 'confirmed' });
    expect((await must(api.tournaments.get({ tournamentId: 'diwali' }))).action).toMatchObject({ kind: 'your_entry', entryId: entry.id, status: 'confirmed' });
  });

  it('rejects with a full refund, withdraws by the refund policy, and frees the place', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    // diwali-e077 waits for review, paid.
    expect(await codeOf(api.entries.decide({ entryIds: ['diwali-e077'], decision: 'reject' }))).toBe('validation');
    const { decided } = await must(api.entries.decide({ entryIds: ['diwali-e077'], decision: 'reject', reason: 'Rating too high for 3.5' }));
    expect(decided[0]?.status).toBe('rejected');
    const refunds = (await must(api.payments.listRefunds({ status: 'requested', limit: 50 }))).items;
    expect(refunds.find((r) => r.entryId === 'diwali-e077')).toMatchObject({ amountPaise: 140_000, reason: 'Rating too high for 3.5' });
    expect(await auditActions(mock, { entryId: 'diwali-e077' })).toEqual(expect.arrayContaining(['entry_reject', 'refund_request']));
    // A rejected entry cannot be approved afterwards.
    expect((await must(api.entries.decide({ entryIds: ['diwali-e077'], decision: 'approve' }))).failed[0]?.error.code).toBe('invalid_state');

    // Aarav Sen withdraws before entries close: "full refund until entries close" asks for all of it.
    await mock.player(AARAV);
    const taken = (await must(api.tournaments.get({ tournamentId: 'diwali' }))).categories.find((c) => c.id === 'diwali-md35')?.places.taken ?? 0;
    expect((await must(api.payments.getRefundQuote({ entryId: 'diwali-e057' }))).duePaise).toBe(140_000);
    expect((await must(api.entries.withdraw({ entryId: 'diwali-e057', reason: 'Travelling' }))).status).toBe('withdrawn');
    expect((await must(api.tournaments.get({ tournamentId: 'diwali' }))).categories.find((c) => c.id === 'diwali-md35')?.places.taken).toBe(taken - 1);
    expect((await must(api.payments.get({ paymentId: 'pay-0057' }))).status).toBe('refund_pending');
    expect(await codeOf(api.entries.withdraw({ entryId: 'diwali-e057' }))).toBe('invalid_state');
    // His partner is told; he is not alerted about his own action.
    await mock.player(KABIR);
    expect((await must(api.alerts.list({ limit: 5 }))).items[0]?.body).toMatchObject({ kind: 'entry_update', entryId: 'diwali-e057', status: 'withdrawn' });
  });

  it('starts a waitlist when a category is full, promotes the first in line, and ends a partner hold after 48 hours', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    await mock.organiser();
    const cup = await must(api.tournaments.create(draft({ categories: [{ ...draft().categories[0], name: "Men's doubles", discipline: 'doubles', eligibility: 'men', maxEntries: 2, feePaise: 100_000, feeUnit: 'pair' }] })));
    const categoryId = cup.categories[0]?.id ?? '';
    const deskPair = (n: number) => ({ tournamentId: cup.id, categoryId, players: [{ name: `Player ${n}A`, mobile: `+9198765010${n}1` }, { name: `Player ${n}B`, mobile: `+9198765010${n}2` }], teamName: null, isPaidAtDesk: true });
    await accounts(api, [1, 2, 3, 4].flatMap((n) => [[`Player ${n}A`, `+9198765010${n}1`], [`Player ${n}B`, `+9198765010${n}2`]] as const));
    const heard = listen(mock, ['organiser:entries', `tournament:${cup.id}`]);
    const first = await must(api.entries.addAtDesk(deskPair(1)));
    expect([first.status, first.isPaidAtDesk]).toEqual(['confirmed', true]);
    expect(heard).toEqual(expect.arrayContaining(['organiser:entries payment', `tournament:${cup.id} places`]));
    expect((await must(api.payments.list({ tournamentId: cup.id }))).items[0]).toMatchObject({ method: 'desk', gatewayFeePaise: 0 });
    expect(await codeOf(api.entries.addAtDesk(deskPair(1)))).toBe('duplicate_entry');

    // Aarav Sen takes the last place and invites Kabir Mehta, who never answers.
    await mock.player(AARAV);
    const held = await must(api.entries.create({ tournamentId: cup.id, categoryId, answers: {}, partner: { name: 'Kabir Mehta', mobile: KABIR }, wantsPartner: false, team: null, acceptsRules: true }));
    await must(api.payments.pay({ orderId: held.order?.id ?? '', method: 'card' }));
    expect((await must(api.tournaments.get({ tournamentId: cup.id }))).categories[0]).toMatchObject({ offer: 'waitlist', places: { left: 0, isFull: true } });

    // Full: the next entry joins the waitlist with a position and no order (open point 1).
    await mock.player(mobileOf('rd'));
    const waiting = await must(api.entries.create({ tournamentId: cup.id, categoryId, answers: {}, partner: { name: 'Aditya Jain', mobile: mobileOf('aj') }, wantsPartner: false, team: null, acceptsRules: true }));
    expect([waiting.entry.status, waiting.entry.waitlistPosition, waiting.order]).toEqual(['waitlist', 1, null]);
    await mock.as('organiser');
    expect(await codeOf(api.entries.promote({ entryId: waiting.entry.id }))).toBe('category_full');

    // 48 hours pass: the held place is freed and the payer is told.
    await controls.clock.advance(48 * HOUR + MINUTE);
    // The organiser's session ended after 12 idle hours (SEC-11): log in again.
    await mock.organiser();
    expect((await must(api.entries.get({ entryId: held.entry.id }))).status).toBe('waitlist');
    expect((await must(api.tournaments.get({ tournamentId: cup.id }))).categories[0]?.places).toMatchObject({ left: 1, waitlisted: 2 });
    await mock.player(AARAV);
    expect((await must(api.alerts.list({ limit: 5 }))).items[0]?.body).toMatchObject({ kind: 'entry_update', entryId: held.entry.id, status: 'waitlist' });
    await mock.as('organiser');
    // The entry that lost its hold cannot take the place while its partner is still missing: the organiser can
    // name a partner (ORG-030). D-18 (the skip itself) is the next test.
    expect((await refusal(api.entries.promote({ entryId: held.entry.id }))).code).toBe('invalid_state');
    await must(api.entries.edit({ entryId: held.entry.id, partner: { name: 'Dev Malhotra', mobile: mobileOf('dm') } }));
    const promoted = await must(api.entries.promote({ entryId: held.entry.id }));
    expect([promoted.status, promoted.playerIds]).toEqual(['confirmed', ['as', 'dm']]);
    expect(await auditActions(mock, { entryId: held.entry.id })).toEqual(expect.arrayContaining(['waitlist_promote', 'entry_edit']));
    // An unpaid entry that is promoted pays then (open point 1).
    await must(api.entries.edit({ entryId: first.id, status: 'withdrawn', reason: 'Injured', refund: true }));
    expect((await must(api.entries.promote({ entryId: waiting.entry.id }))).status).toBe('pending_payment');

    // "Close it" instead of a waitlist: a full category refuses.
    const strict = await must(api.tournaments.create(draft({ clientId: 'wizard-strict', name: 'Strict Cup', categories: [{ name: "Men's doubles", discipline: 'doubles', eligibility: 'men', maxEntries: 2, feePaise: 100_000, feeUnit: 'pair' }] }, { whenFull: 'close' })));
    const strictCategory = strict.categories[0]?.id ?? '';
    for (const n of [3, 4]) await must(api.entries.addAtDesk({ ...deskPair(n), tournamentId: strict.id, categoryId: strictCategory }));
    await mock.player(mobileOf('nb'));
    expect(await codeOf(api.entries.create({ tournamentId: strict.id, categoryId: strictCategory, answers: {}, partner: { name: 'Dev Malhotra', mobile: mobileOf('dm') }, wantsPartner: false, team: null, acceptsRules: true }))).toBe('category_full');
    // A women's category does not admit a men's pair.
    expect(await codeOf(api.entries.create({ tournamentId: 'diwali', categoryId: 'diwali-wd35', answers: { email: 'n@example.com', gender: 'M' }, partner: null, wantsPartner: true, team: null, acceptsRules: true }))).toBe('not_eligible');
  });

  it('D-18: skips an entry whose partner hold ended, keeps its position, alerts both sides, and offers it the next place once its partner confirms', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    await mock.organiser();
    const cup = await must(api.tournaments.create(draft({ categories: [{ ...draft().categories[0], name: "Men's doubles", discipline: 'doubles', eligibility: 'men', maxEntries: 2, feePaise: 100_000, feeUnit: 'pair' }] })));
    const categoryId = cup.categories[0]?.id ?? '';
    await accounts(api, [['Player 1A', '+919876501011'], ['Player 1B', '+919876501012']]);
    const first = await must(api.entries.addAtDesk({ tournamentId: cup.id, categoryId, players: [{ name: 'Player 1A', mobile: '+919876501011' }, { name: 'Player 1B', mobile: '+919876501012' }], teamName: null, isPaidAtDesk: true }));
    const enter = (partner: { name: string; mobile: string }) => api.entries.create({ tournamentId: cup.id, categoryId, answers: {}, partner, wantsPartner: false, team: null, acceptsRules: true });
    const position = async (entryId: string) => (await must(api.entries.get({ entryId }))).waitlistPosition;
    const hasHoldItem = async (entryId: string) => (await must(api.organiser.listNeedsYou())).some((i) => i.kind === 'partner_hold_ended' && i.entryId === entryId);

    // Aarav Sen takes the last place and invites Kabir Mehta; Rohan Das joins the waitlist behind him.
    await mock.player(AARAV);
    const held = await must(enter({ name: 'Kabir Mehta', mobile: KABIR }));
    await must(api.payments.pay({ orderId: held.order?.id ?? '', method: 'card' }));
    await mock.player(mobileOf('rd'));
    const waiting = await must(enter({ name: 'Aditya Jain', mobile: mobileOf('aj') }));
    await mock.as('organiser');
    expect(await hasHoldItem(held.entry.id)).toBe(false);

    // The hold ends: the player is alerted, the organiser gets a "needs you" item, and the entry stays first in line.
    await controls.clock.advance(48 * HOUR + MINUTE);
    await mock.organiser();
    expect(await hasHoldItem(held.entry.id)).toBe(true);
    expect([await position(held.entry.id), await position(waiting.entry.id)]).toEqual([1, 2]);
    await mock.player(AARAV);
    expect((await must(api.alerts.list({ limit: 5 }))).items[0]?.body).toMatchObject({ kind: 'entry_update', entryId: held.entry.id, status: 'waitlist' });

    // The freed place goes to the first complete entry: Rohan Das's, behind it.
    await mock.as('organiser');
    expect((await refusal(api.entries.promote({ entryId: held.entry.id }))).code).toBe('invalid_state');
    expect((await must(api.entries.promote({ entryId: waiting.entry.id }))).status).toBe('pending_payment');
    await mock.player(mobileOf('rd'));
    const order = await must(api.payments.createOrder({ entryId: waiting.entry.id }));
    await must(api.payments.pay({ orderId: order.id, method: 'upi' }));
    await mock.player(mobileOf('nb'));
    const later = await must(enter({ name: 'Dev Malhotra', mobile: mobileOf('dm') }));
    expect([later.entry.status, later.entry.waitlistPosition]).toEqual(['waitlist', 2]);

    // Kabir confirms while the category is full: the entry is complete, still first, and not offered a place yet.
    await mock.player(KABIR);
    const pair = await must(api.entries.confirmPartner({ token: (await controls.links.partner(held.entry.id)) ?? '' }));
    expect([pair.status, pair.playerIds, pair.waitlistPosition]).toEqual(['waitlist', ['as', 'km'], 1]);
    await mock.as('organiser');
    expect(await hasHoldItem(held.entry.id)).toBe(false);
    expect(await codeOf(api.entries.promote({ entryId: held.entry.id }))).toBe('category_full');

    // A place frees: it is offered to Aarav's entry first, not to the complete one behind it.
    await must(api.entries.edit({ entryId: first.id, status: 'withdrawn', reason: 'Injured', refund: true }));
    expect((await refusal(api.entries.promote({ entryId: later.entry.id }))).code).toBe('invalid_state');
    expect((await must(api.entries.promote({ entryId: held.entry.id }))).status).toBe('confirmed');
  });

  it('makes the entrant of a league team its owner once the organiser approves (C-37)', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    const league = await must(
      api.tournaments.create(
        draft(
          {
            clientId: 'wizard-league',
            name: 'Winter League',
            type: 'league',
            format: { stage: 'rr_playoffs', groupCount: 1, qualifiersPerGroup: 2, matchMinutes: 30, pointsPerWin: 2, firstMatchTime: '17:00', walkoverAfterMinutes: 10 },
            league: { teamCount: 4, squadMin: 2, squadMax: 6, tieMatches: [{ id: 'md', category: 'mens', players: 2, name: "Men's doubles" }], lineupWindowMinutes: 30, playoffTeamCount: 2 },
            categories: [{ name: 'Team league', discipline: 'team', eligibility: 'open', maxEntries: 4, feePaise: 500_000, feeUnit: 'team' }],
          },
          { approval: 'manual' },
        ),
      ),
    );
    await mock.player(TANVI);
    const inviteKey = new URL(league.links.captain ?? '', 'https://x.in').searchParams.get('key') ?? '';
    const made = await must(api.entries.create({ tournamentId: league.id, categoryId: league.categories[0]?.id ?? '', answers: {}, partner: null, wantsPartner: false, team: { name: 'Behala Blazers' }, acceptsRules: true, inviteKey }));
    await must(api.payments.pay({ orderId: made.order?.id ?? '', method: 'netbanking' }));
    expect((await must(api.entries.get({ entryId: made.entry.id }))).status).toBe('pending_review');
    // Not an owner yet: the role is not offered and a code for the owner view is not sent.
    expect((await must(api.auth.getSession()))?.availableRoles).toEqual(['player']);
    expect(await codeOf(api.auth.switchRole({ role: 'owner' }))).toBe('forbidden');
    await mock.as('organiser');
    expect((await must(api.entries.listReviews({ tournamentId: league.id }))).items[0]).toMatchObject({ kind: 'team', names: ['Behala Blazers'] });
    await must(api.entries.decide({ entryIds: [made.entry.id], decision: 'approve' }));
    const owner = await mock.owner(TANVI);
    expect(owner.teamIds).toHaveLength(1);
    expect((await must(api.teams.listMine()))[0]).toMatchObject({ name: 'Behala Blazers', isAccessOn: true, feeState: 'paid' });
  });
});

describe('state machine 4: lineup window', () => {
  const picks = { md: ['as', 'km'], wd: ['ab', 'ir'], xd: ['nb', 'kp'] };
  const tie = { tieId: 'tie-03', teamId: 'team-sls' };

  it('opens 30 minutes before the tie, takes a valid lineup, hides it from the other team and locks it at the start', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    await mock.organiser();
    await mock.owner(KABIR);
    await mock.owner(AARAV);
    const mine = listen(mock, ['team:team-sls']);

    // 12:10 PM: the tie is at 3:00 PM, so the window opens at 2:30 PM.
    const early = await must(api.teams.getNextTie({ teamId: 'team-sls' }));
    expect([early.tie?.id, early.tie?.window.state, early.standing]).toEqual(['tie-03', 'not_open', 'not_open']);
    expect((await refusal(api.teams.submitLineup({ ...tie, picks }))).code).toBe('window_closed');

    await controls.clock.setVenueTime('14:30:01');
    expect(mine).toContain('team:team-sls tie');
    expect((await must(api.alerts.list({ audience: 'owner', limit: 5 }))).items[0]?.body.kind).toBe('lineup_window');

    // A player in two doubles matches, a man in the women's doubles, a missing match: each is refused with its reason.
    expect((await refusal(api.teams.submitLineup({ ...tie, picks: { ...picks, wd: ['ab', 'as'] } }))).code).toBe('lineup_invalid');
    expect((await refusal(api.teams.submitLineup({ ...tie, picks: { md: ['as', 'km'] } }))).code).toBe('lineup_invalid');
    expect((await refusal(api.teams.submitLineup({ ...tie, picks: { ...picks, md: ['as', 'arnab-ghosh'] } }))).code).toBe('lineup_invalid');
    const submitted = await must(api.teams.submitLineup({ ...tie, picks }));
    expect([submitted.rejectedAt, submitted.picks]).toEqual([null, picks]);
    expect((await must(api.teams.getNextTie({ teamId: 'team-sls' }))).standing).toBe('submitted');
    expect(mine).toContain('team:team-sls lineup');
    // Changed and submitted again while the window is open.
    await controls.clock.advance(MINUTE);
    const again = await must(api.teams.submitLineup({ ...tie, picks: { ...picks, xd: ['aj', 'pg'] } }));
    expect(Date.parse(again.submittedAt)).toBeGreaterThan(Date.parse(submitted.submittedAt));

    // The other owner, a player and a visitor get nothing before the start; an organiser sees it.
    await mock.as(null);
    expect(await must(api.teams.getLineup(tie))).toBeNull();
    await mock.owner(KABIR);
    expect(await must(api.teams.getLineup(tie))).toBeNull();
    expect((await must(api.teams.getNextTie({ teamId: 'team-ntd' }))).opponentLineup).toBeNull();
    expect(await codeOf(api.teams.submitLineup({ ...tie, picks }))).toBe('forbidden');
    await mock.as('organiser');
    expect((await must(api.teams.getLineup(tie)))?.picks.xd).toEqual(['aj', 'pg']);
    expect((await must(api.entries.listReviews({ tournamentId: 'league1' }))).items.some((i) => i.kind === 'lineup' && i.tieId === 'tie-03')).toBe(true);

    // The organiser sends it back; the owner is alerted and resubmits.
    const rejected = await must(api.teams.rejectLineup({ ...tie, reason: 'Wrong pair listed' }));
    expect([rejected.rejectedAt, rejected.rejectedReason]).toEqual([await controls.clock.now(), 'Wrong pair listed']);
    await mock.as('owner');
    await mock.owner(AARAV);
    expect((await must(api.alerts.list({ audience: 'owner', limit: 5 }))).items[0]?.body.kind).toBe('lineup_rejected');
    expect((await must(api.teams.submitLineup({ ...tie, picks }))).rejectedReason).toBeNull();
    await mock.owner(KABIR);
    const theirs = { md: ['arnab-ghosh', 'sourav-dutta'], wd: ['shreya-ray', 'diya-bose'], xd: ['joy-paul', 'aditi-roy'] };
    await must(api.teams.submitLineup({ tieId: 'tie-03', teamId: 'team-ntd', picks: theirs }));

    // 3:00 PM: both lineups lock, each is shown to the other team, and the tie's matches take their players.
    await controls.clock.setVenueTime('15:00:01');
    expect((await refusal(api.teams.submitLineup({ tieId: 'tie-03', teamId: 'team-ntd', picks: theirs }))).code).toBe('window_closed');
    const locked = await must(api.teams.getNextTie({ teamId: 'team-ntd' }));
    expect([locked.standing, locked.opponentLineup?.picks.md]).toEqual(['locked', ['as', 'km']]);
    await mock.as(null);
    expect((await must(api.teams.getLineup(tie)))?.picks).toEqual(picks);
    expect((await must(api.matches.get({ matchId: 'l07' }))).sideNames).toEqual(['Sen / Mehta', 'Ghosh / Dutta']);
    await mock.as('organiser');
    expect(await codeOf(api.teams.rejectLineup({ ...tie, reason: 'Too late' }))).toBe('window_closed');
    expect((await must(api.matches.start({ matchId: 'l07', firstServer: 0 }))).status).toBe('live');
    expect(await auditActions(mock, { tieId: 'tie-03' })).toEqual(expect.arrayContaining(['lineup_submit', 'lineup_reject', 'match_start']));
  });

  it('moves with the tie, keeps a submitted lineup, and flags a missing one without a forfeit', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    await mock.organiser();
    await mock.owner(AARAV);
    await controls.clock.setVenueTime('14:40');
    await must(api.teams.submitLineup({ ...tie, picks }));

    // An owner cannot move a tie; the organiser moves it to 5:00 PM: the window is not open again yet.
    expect(await codeOf(api.teams.moveTie({ tieId: 'tie-03', startsAt: '2026-09-30T11:30:00.000Z', court: 4 }))).toBe('forbidden');
    await mock.as('organiser');
    const preview = await must(api.matches.previewMove({ matchId: 'l07', scheduledAt: '2026-09-30T11:30:00.000Z', court: 4 }));
    // Both owners, the players of both squads and the followers (state machine 2, Move): 16 accounts.
    expect([preview.tie?.window.opensAt, preview.alertCount]).toEqual(['2026-09-30T11:00:00.000Z', 16]);
    const moved = await must(api.matches.move({ matchId: 'l07', scheduledAt: '2026-09-30T11:30:00.000Z', court: 4, reason: 'Rain' }));
    expect(moved.scheduledAt).toBe('2026-09-30T11:30:00.000Z');
    expect((await must(api.matches.get({ matchId: 'l09' }))).scheduledAt).toBe('2026-09-30T12:50:00.000Z');
    await mock.as('owner');
    const kept = await must(api.teams.getNextTie({ teamId: 'team-sls' }));
    expect([kept.tie?.startsAt, kept.tie?.window.state, kept.lineup?.picks.md]).toEqual(['2026-09-30T11:30:00.000Z', 'not_open', ['as', 'km']]);
    expect((await must(api.alerts.list({ audience: 'owner', limit: 5 }))).items[0]?.body).toMatchObject({ kind: 'tie_moved', to: { startsAt: '2026-09-30T11:30:00.000Z', court: 4 } });
    expect((await refusal(api.teams.submitLineup({ ...tie, picks }))).code).toBe('window_closed');

    // The new window opens: editable again. A removed player is cleared from the lineup (audit question 32).
    await controls.clock.setVenueTime('16:31');
    await must(api.teams.submitLineup({ ...tie, picks }));
    await must(api.teams.removeSquadPlayer({ teamId: 'team-sls', playerId: 'kp' }));
    expect((await must(api.teams.getLineup(tie)))?.picks.xd).toEqual([]);
    expect((await must(api.alerts.list({ audience: 'owner', limit: 5 }))).items[0]?.body).toMatchObject({ kind: 'lineup_incomplete', reason: 'player_removed' });

    // Access paused during the window: the owner is refused, the lineup stands.
    await mock.as('organiser');
    await must(api.teams.setAccess({ teamId: 'team-sls', isAccessOn: false }));
    await mock.as('owner');
    expect(await codeOf(api.teams.submitLineup({ ...tie, picks }))).toBe('access_paused');

    // The start: New Town Dinks never submitted. Nothing is forfeited; the organiser is told and cannot start the tie's matches.
    await mock.as('organiser');
    await controls.clock.setVenueTime('17:00:01');
    const needs = await must(api.organiser.listNeedsYou());
    expect(needs.filter((i) => i.kind === 'lineup_missing').map((i) => (i.kind === 'lineup_missing' ? i.teamName : ''))).toEqual(['New Town Dinks']);
    expect((await must(api.teams.listTies({ teamId: 'team-ntd', limit: 50 }))).items.find((t) => t.id === 'tie-03')?.status).toBe('scheduled');
    expect(await codeOf(api.matches.start({ matchId: 'l07', firstServer: 0 }))).toBe('invalid_state');
    // One lineup missing: the one that was submitted stays hidden from the other team (open point 4).
    await mock.owner(KABIR);
    expect((await must(api.teams.getNextTie({ teamId: 'team-ntd' }))).opponentLineup).toBeNull();
  });
});

describe('state machine 5: payment', () => {
  const enter = async (mock: TestMock) => {
    await mock.player(TANVI);
    return must(mock.api.entries.create({ tournamentId: 'diwali', categoryId: 'diwali-xd30', answers: { email: 'tanvi@example.com', gender: 'F' }, partner: { name: 'Aditya Jain', mobile: mobileOf('aj') }, wantsPartner: false, team: null, acceptsRules: true }));
  };

  it('captures, fails, cancels and times out an order; only the capture marks the entry paid', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    const { entry, order } = await enter(mock);
    const orderId = order?.id ?? '';
    // The same request again answers the same open order.
    expect((await must(api.payments.createOrder({ entryId: entry.id }))).id).toBe(orderId);

    // The gateway refuses: nothing is charged, the order is closed, a retry makes a new order.
    controls.payments.setNextOutcome('failed');
    expect(await codeOf(api.payments.pay({ orderId, method: 'card' }))).toBe('payment_failed');
    expect((await must(api.payments.getOrder({ orderId }))).status).toBe('failed');
    expect(await codeOf(api.payments.pay({ orderId, method: 'card' }))).toBe('invalid_state');
    expect((await must(api.entries.get({ entryId: entry.id }))).status).toBe('pending_payment');
    const second = await must(api.payments.createOrder({ entryId: entry.id }));
    expect(second.id).not.toBe(orderId);

    // The person closes the checkout.
    expect((await must(api.payments.cancelOrder({ orderId: second.id }))).status).toBe('cancelled');
    expect((await must(api.payments.cancelOrder({ orderId: second.id }))).status).toBe('cancelled');
    const third = await must(api.payments.createOrder({ entryId: entry.id }));

    // No answer in time: the order stays `created`; the webhook captures it 20 seconds later, with nobody watching.
    controls.payments.setNextOutcome('pending');
    expect(await codeOf(api.payments.pay({ orderId: third.id, method: 'upi' }))).toBe('payment_pending');
    expect(await codeOf(api.payments.pay({ orderId: third.id, method: 'upi' }))).toBe('payment_pending');
    expect((await must(api.payments.getOrder({ orderId: third.id }))).status).toBe('created');
    expect((await must(api.payments.cancelOrder({ orderId: third.id }))).status).toBe('created');
    await controls.clock.advance(21_000);
    expect((await must(api.payments.getOrder({ orderId: third.id }))).status).toBe('paid');
    expect((await must(api.entries.get({ entryId: entry.id }))).status).toBe('pending_partner');

    // Idempotent: paying a paid order answers its payment; a new order for a paid entry is a conflict.
    const payment = await must(api.payments.pay({ orderId: third.id, method: 'upi' }));
    expect((await must(api.payments.pay({ orderId: third.id, method: 'card' }))).id).toBe(payment.id);
    expect(await codeOf(api.payments.createOrder({ entryId: entry.id }))).toBe('conflict');
    expect((await must(api.payments.list({ limit: 50 }))).items.filter((p) => p.entryId === entry.id)).toHaveLength(1);

    // 2% plus 18% GST on the fee (D-E09); a receipt and a GST invoice with their numbers; both sent (C-22).
    expect([payment.gatewayFeePaise, payment.method, payment.status]).toEqual([3304, 'upi', 'paid']);
    const receipt = await must(api.payments.getReceipt({ paymentId: payment.id }));
    const invoice = await must(api.payments.getInvoice({ paymentId: payment.id }));
    expect([receipt.receiptNumber, invoice.invoiceNumber]).toEqual([payment.receiptNumber, payment.invoiceNumber]);
    const [line] = invoice.lines;
    expect((line?.taxablePaise ?? 0) + (line?.cgstPaise ?? 0) + (line?.sgstPaise ?? 0)).toBe(140_000);
    await mock.organiser();
    const sent = (await must(api.alerts.listOutbox({ limit: 50 }))).items.filter((m) => m.paymentId === payment.id).map((m) => m.kind);
    expect(sent).toEqual(expect.arrayContaining(['receipt', 'invoice']));
  });

  it('refunds in full or in part, never more than was paid, and logs every request and refund', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    await mock.organiser();
    const heard = listen(mock, ['organiser:entries']);
    // The seeded request: Dev Malhotra's withdrawn entry, ₹1,400.
    controls.payments.setNextRefundOutcome('failed');
    expect(await codeOf(api.payments.processRefund({ refundId: 'refund-0001' }))).toBe('payment_failed');
    expect((await must(api.payments.listRefunds({ status: 'requested' }))).total).toBe(1);
    expect(await codeOf(api.payments.processRefund({ refundId: 'refund-0001', amountPaise: 150_000 }))).toBe('refund_not_allowed');
    const part = await must(api.payments.processRefund({ refundId: 'refund-0001', amountPaise: 50_000 }));
    expect([part.status, part.amountPaise]).toEqual(['processed', 50_000]);
    expect(await must(api.payments.get({ paymentId: 'pay-0075' }))).toMatchObject({ status: 'paid', refundedPaise: 50_000 });
    // A processed refund answers itself again.
    expect((await must(api.payments.processRefund({ refundId: 'refund-0001' }))).amountPaise).toBe(50_000);
    expect(heard).toContain('organiser:entries refund');

    // A further request: up to what is left, one open request at a time.
    expect(await codeOf(api.payments.requestRefund({ paymentId: 'pay-0075', amountPaise: 100_000, reason: 'More than is left' }))).toBe('refund_not_allowed');
    const rest = await must(api.payments.requestRefund({ paymentId: 'pay-0075', amountPaise: 90_000, reason: 'The rest' }));
    expect(await codeOf(api.payments.requestRefund({ paymentId: 'pay-0075', amountPaise: 10, reason: 'Twice' }))).toBe('invalid_state');
    expect((await must(api.payments.get({ paymentId: 'pay-0075' }))).status).toBe('refund_pending');
    const declined = await must(api.payments.declineRefund({ refundId: rest.id, reason: 'Already settled in cash' }));
    expect([declined.status, (await must(api.payments.get({ paymentId: 'pay-0075' }))).status]).toEqual(['declined', 'paid']);
    expect(await codeOf(api.payments.processRefund({ refundId: rest.id }))).toBe('invalid_state');
    const full = await must(api.payments.requestRefund({ paymentId: 'pay-0075', reason: 'Goodwill' }));
    await must(api.payments.processRefund({ refundId: full.id }));
    expect(await must(api.payments.get({ paymentId: 'pay-0075' }))).toMatchObject({ status: 'refunded', refundedPaise: 140_000 });
    expect((await auditActions(mock, { entryId: 'diwali-e075' })).filter((a) => a.startsWith('refund'))).toEqual(['refund', 'refund_request', 'refund', 'refund_request', 'refund', 'refund_request']);
    // The totals are sums over payments (C-28).
    const summary = await must(api.entries.getSummary({ tournamentId: 'diwali' }));
    expect(summary.money.refundedPaise).toBe(140_000);

    // The payer hears about each step; after entries close the policy gives nothing by itself.
    await mock.player(mobileOf('dm'));
    expect((await alertKinds(mock)).filter((kind) => kind === 'refund_update')).toHaveLength(3);
    await mock.player(AARAV);
    await controls.clock.set('2026-10-19T00:00:00.000Z');
    expect(await must(api.payments.getRefundQuote({ entryId: 'diwali-e057' }))).toMatchObject({ mode: 'none', duePaise: 0 });
    expect(await codeOf(api.payments.requestRefund({ paymentId: 'pay-0057', reason: 'Changed my mind' }))).toBe('refund_not_allowed');
  });

  it('takes a team fee from the owner and tells the team channel', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    const team = await must(api.teams.create({ tournamentId: 'league1', name: 'Salt Lake Seconds', owner: { name: 'Aarav Sen', mobile: AARAV } }));
    await mock.owner(AARAV);
    expect((await must(api.teams.get({ teamId: team.id }))).feeState).not.toBe('paid');
    const heard = listen(mock, [`team:${team.id}`]);
    const order = await must(api.payments.createOrder({ entryId: team.entryId }));
    expect(order.amountPaise).toBe(960_000);
    await must(api.payments.pay({ orderId: order.id, method: 'netbanking' }));
    expect(heard).toContain(`team:${team.id} fee`);
    expect((await must(api.teams.get({ teamId: team.id }))).feeState).toBe('paid');
    // Another owner cannot pay or read it.
    await mock.owner(KABIR);
    expect(await codeOf(api.payments.getOrder({ orderId: order.id }))).toBe('forbidden');
  });
});
