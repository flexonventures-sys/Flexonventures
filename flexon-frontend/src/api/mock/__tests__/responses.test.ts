/**
 * Every method of the client, called so that it succeeds at least once, with every answer (success or
 * failure) parsed against the method's result schema. One walk through the Kolkata matchday in every role.
 */
import { resultOf } from '../../../contract';
import { type ApiNamespace, type MethodSpec, apiSpec, mockOnlySpec } from '../../client';
import { buildSeed } from '../seed';

import { AARAV, MINUTE, NEW_MOBILE, NOON, accounts, ORGANISER_EMAIL, TANVI, type TestClient, createTestMock, draft, loginWithCode, must, photo, playOut, refusal } from './harness';

const seed = buildSeed(new Date(NOON));
const mobileOf = (playerId: string) => seed.contacts.find((c) => c.playerId === playerId)?.mobile ?? '';

const specs = new Map<string, MethodSpec>([
  ...(Object.keys(apiSpec) as ApiNamespace[]).flatMap((ns) => Object.entries<MethodSpec>(apiSpec[ns]).map(([name, spec]): [string, MethodSpec] => [`${ns}.${name}`, spec])),
  ['auth.demoCodeHint', mockOnlySpec.auth.demoCodeHint],
]);

/** The client with every call checked against its schema and counted when it succeeds. */
function recording(api: TestClient, succeeded: Set<string>, misfits: string[]): TestClient {
  type Method = (input?: unknown) => Promise<{ ok: boolean }>;
  const wrap = (ns: string, methods: Record<string, Method>) =>
    Object.fromEntries(
      Object.entries(methods).map(([name, method]) => {
        const id = `${ns}.${name}`;
        const checked: Method = async (input) => {
          const result = await method(input);
          const spec = specs.get(id);
          if (!spec || !resultOf(spec.output).safeParse(result).success) misfits.push(id);
          if (result.ok) succeeded.add(id);
          return result;
        };
        return [name, checked];
      }),
    );
  const namespaces = Object.fromEntries(Object.keys(apiSpec).map((ns) => [ns, wrap(ns, (api as unknown as Record<string, Record<string, Method>>)[ns] ?? {})]));
  return { ...namespaces, realtime: api.realtime } as unknown as TestClient;
}

describe('the mock adapter: every response', () => {
  it('answers every method with a success that parses against its schema', async () => {
    const mock = createTestMock();
    const succeeded = new Set<string>();
    const misfits: string[] = [];
    const api = recording(mock.api, succeeded, misfits);
    const { controls } = mock;
    const at = (time: string) => controls.clock.setVenueTime(time);
    const now = () => controls.clock.now();

    // ---------- a visitor: everything public ----------
    expect(await must(api.auth.getSession())).toBeNull();
    expect((await must(api.auth.getLoginChannels())).channels).toEqual(['email', 'whatsapp']);
    expect((await must(api.tournaments.list({ status: 'live' }))).items.map((t) => t.id).sort()).toEqual(['kol26', 'league1']);
    expect((await must(api.tournaments.get({ tournamentId: 'diwali' }))).places).toMatchObject({ max: 80, taken: 50, left: 30 });
    expect((await must(api.tournaments.getForm({ tournamentId: 'diwali' }))).questions).toHaveLength(1);
    expect(await must(api.tournaments.countByFormat())).toEqual([
      { type: 'singles', tournamentCount: 2 },
      { type: 'doubles', tournamentCount: 4 },
      { type: 'league', tournamentCount: 1 },
    ]);
    expect((await must(api.tournaments.listSports())).filter((s) => s.isLive).map((s) => s.key)).toEqual(['pickleball', 'padel', 'badminton', 'tennis', 'table_tennis', 'squash']);
    expect((await must(api.tournaments.countBySport())).find((c) => c.sport === 'pickleball')?.tournamentCount).toBeGreaterThan(0);
    expect((await must(api.players.list({ query: 'salt' }))).total).toBe(3);
    expect((await must(api.players.get({ playerId: 'as' }))).liveMatchId).toBe('m101');
    expect((await must(api.players.listResults({ playerId: 'as', limit: 5 }))).items).toHaveLength(5);
    expect((await must(api.players.listTournaments({ playerId: 'vr' }))).items.some((t) => t.roundReached === 'champion')).toBe(true);
    expect((await must(api.teams.list({ tournamentId: 'league1' }))).items.every((t) => t.owner === null || t.owner.mobile === null)).toBe(true);
    expect((await must(api.teams.get({ teamId: 'team-sls' }))).squad).toHaveLength(8);
    expect((await must(api.teams.listTies({ teamId: 'team-sls' }))).total).toBe(4);
    expect((await must(api.teams.getLineup({ tieId: 'tie-01', teamId: 'team-sls' })))?.picks.md).toEqual(['as', 'km']);
    expect((await must(api.teams.getTable({ tournamentId: 'league1' }))).rows.map((r) => [r.team.name, r.tablePoints]).slice(0, 2)).toEqual([['Salt Lake Smashers', 2], ['New Town Dinks', 2]]);
    expect((await must(api.matches.list({ tournamentId: 'kol26', status: 'live' }))).items.map((m) => m.id)).toEqual(['m101', 'm102', 'm103']);
    expect((await must(api.matches.get({ matchId: 'm101' }))).sideNames).toEqual(['Sen / Mehta', 'Rao / Nair']);
    expect((await must(api.matches.getFeed({ matchId: 'm101', limit: 10 }))).total).toBe(55);
    expect((await must(api.matches.getStats({ matchId: 'm101' }))).ralliesWon.reduce((a, b) => a + b)).toBe(54);
    expect((await must(api.matches.listCourts())).map((c) => Object.keys(c))).toEqual(Array(4).fill(['number', 'streamUrl']));
    expect((await must(api.draw.get({ categoryId: 'kol26-md' })))?.status).toBe('confirmed');
    expect((await must(api.draw.getStandings({ categoryId: 'kol26-md' }))).groups).toHaveLength(4);
    expect((await must(api.draw.getBracket({ categoryId: 'kol26-md' }))).rounds.map((r) => r.length)).toEqual([4, 2, 1]);
    expect((await must(api.entries.listPartnerRequests({ tournamentId: 'diwali' }))).total).toBe(0);
    const enquiry = { clientId: 'enquiry-0001', name: 'Rina Shah', mobile: NEW_MOBILE, email: 'rina@example.com', message: 'A court for our club, please.', pillar: 'builds' as const };
    expect((await must(api.enquiries.create(enquiry))).id).toBe((await must(api.enquiries.create(enquiry))).id);

    // ---------- the organiser ----------
    const request = await must(api.auth.requestCode({ channel: 'email', role: 'organiser', email: ORGANISER_EMAIL }));
    await controls.clock.advance(31_000);
    await must(api.auth.resendCode({ requestId: request.id }));
    const { code } = await must(api.auth.demoCodeHint({ kind: 'login_code', requestId: request.id }));
    expect((await must(api.auth.verifyCode({ requestId: request.id, code }))).role).toBe('organiser');
    await at('12:10');

    expect((await must(api.setup.listCourts())).map((c) => c.hasPin)).toEqual([true, true, true, true]);
    await must(api.setup.upsertCourt({ court: 5, refereeName: 'M. Bose', refereeMobile: null }));
    expect((await must(api.setup.setPin({ court: 5, pin: '5381' }))).hasPin).toBe(true);
    await must(api.setup.removeCourt({ court: 5 }));
    await must(api.setup.updateStreams({ streams: [{ court: 4, streamUrl: 'https://youtube.com/live/flexon-court-4' }] }));
    expect((await must(api.setup.getLoginCodes())).channels).toHaveLength(3);
    await must(api.setup.updateLoginCodes({ channels: [{ channel: 'sms', isOn: true }] }));
    expect((await must(api.setup.getPayments())).mode).toBe('demo');
    const added = await must(api.setup.addOrganiser({ name: 'R. Das', email: 'r.das@flexonventures.in' }));
    expect(await must(api.setup.listOrganisers())).toHaveLength(2);
    await must(api.setup.removeOrganiser({ userId: added.userId }));
    expect((await must(api.enquiries.list({ isNew: true }))).total).toBe(1);
    expect((await must(api.enquiries.markRead({ enquiryIds: 'all' }))).newCount).toBe(0);
    expect((await must(api.system.now())).timeZone).toBe('Asia/Kolkata');
    // D-31: the FLEXON home's businesses.
    expect((await must(api.site.getHome())).businesses).toHaveLength(4);
    expect((await must(api.site.updateBusiness({ key: 'venues', title: 'FLEXON VENUES', line: 'Venue listings, court discovery, bookings and venue partnerships.', status: 'coming_soon', photoId: 'media-home-venues' }))).status).toBe('coming_soon');
    expect((await must(api.site.reorderBusinesses({ keys: ['builds', 'play', 'events', 'venues'] }))).businesses[0]?.key).toBe('builds');
    // D-35: the home's sliding text.
    expect((await must(api.site.getTicker())).items.at(-1)).toMatchObject({ type: 'message', id: 'seed-diwali-entries' });
    const ticker = await must(api.site.getTickerSettings());
    expect(ticker.items).toHaveLength(5);
    // Live on PLAY: off until an organiser saves a video.
    expect(await must(api.site.getLiveStreams())).toEqual({ streams: [] });
    expect((await must(api.site.getLiveStreamSettings())).isOn).toBe(false);
    expect((await must(api.site.updateLiveStreamSettings({ isOn: true, streams: [{ id: 'live-court-1' as never, title: 'Court 1 live', url: 'https://youtu.be/abcdefghijk', enabled: true }] }))).isOn).toBe(true);
    // Production: IV-AI answers offline in the mock.
    expect((await must(api.guide.ask({ messages: [{ role: 'user', text: 'Padel Americano, 16 players, golden point at deuce' }] }))).sport).toBe('padel');
    expect((await must(api.site.updateTickerSettings({ items: ticker.items.map((s) => (s.kind === 'fact' && s.fact === 'matches_today' ? { ...s, enabled: false } : s)) }))).updatedAt).not.toBeNull();
    expect((await must(api.audit.list({ action: 'move' }))).total).toBe(2);
    const board = await must(api.organiser.getDayBoard({}));
    expect([board.tournamentId, board.summary.played, board.summary.total, board.courts.map((c) => c.state)]).toEqual(['kol26', 19, 42, ['live', 'live', 'live', 'free']]);
    expect((await must(api.organiser.listNeedsYou())).map((i) => i.kind)).toEqual(['entry_review', 'entry_review']);
    expect((await must(api.entries.listReviews({}))).total).toBe(2);
    expect((await must(api.entries.getSummary({ tournamentId: 'diwali' }))).money.collectedPaise).toBe(51 * 140_000);
    expect((await must(api.entries.list({ tournamentId: 'diwali', status: 'pending_review' }))).total).toBe(2);
    expect((await must(api.entries.get({ entryId: 'diwali-e057' }))).number).toBe('FX-2471');
    expect((await must(api.entries.decide({ entryIds: ['diwali-e077'], decision: 'approve' }))).decided[0]?.status).toBe('confirmed');
    await accounts(api, [['Kiran Das', '+919876500016'], ['Uma Das', '+919876500017', 'F']]);
    const desk = await must(api.entries.addAtDesk({ tournamentId: 'diwali', categoryId: 'diwali-xdo', players: [{ name: 'Kiran Das', mobile: '+919876500016' }, { name: 'Uma Das', mobile: '+919876500017' }], teamName: null, isPaidAtDesk: false }));
    expect(desk.status).toBe('pending_payment');
    expect((await must(api.payments.recordDeskPayment({ entryId: desk.id }))).method).toBe('desk');
    // ORG-030: Aditya Jain becomes Aarav Sen's partner.
    expect((await must(api.entries.edit({ entryId: 'diwali-e057', partner: { name: 'Aditya Jain', mobile: mobileOf('aj') } }))).playerIds).toEqual(['as', 'aj']);
    await must(api.entries.edit({ entryId: 'diwali-e090', status: 'waitlist' }));
    expect((await must(api.entries.promote({ entryId: 'diwali-e090' }))).status).toBe('pending_review');

    const payment = (await must(api.payments.list({ tournamentId: 'diwali' }))).items[0];
    expect((await must(api.payments.get({ paymentId: 'pay-0057' }))).receiptNumber).toBe('FXR-0057');
    expect((await must(api.payments.getReceipt({ paymentId: 'pay-0057' }))).totalPaise).toBe(140_000);
    const invoice = await must(api.payments.getInvoice({ paymentId: 'pay-0057' }));
    expect(invoice.lines[0]).toMatchObject({ taxablePaise: 118_644, cgstPaise: 10_678, sgstPaise: 10_678 });
    expect((await must(api.payments.listRefunds({ status: 'requested' }))).total).toBe(1);
    expect((await must(api.payments.processRefund({ refundId: 'refund-0001' }))).status).toBe('processed');
    expect((await must(api.payments.getRefundQuote({ entryId: 'diwali-e057' }))).duePaise).toBe(140_000);
    const asked = await must(api.payments.requestRefund({ paymentId: payment?.id ?? '', amountPaise: 50_000, reason: 'Goodwill' }));
    expect((await must(api.payments.declineRefund({ refundId: asked.id, reason: 'Asked by mistake' }))).status).toBe('declined');
    expect((await must(api.alerts.listOutbox({}))).total).toBeGreaterThan(3);

    // A small tournament through its six steps.
    const cup = await must(api.tournaments.create(draft()));
    expect(cup.progress.done).toBe(2);
    await must(api.tournaments.update({ tournamentId: cup.id, patch: { name: 'Test Cup 2026' } }));
    // Its photos (D-25): a cover and a gallery photo, set, listed, and one taken away again.
    const cover = await must(api.media.upload(photo('tournament_cover', cup.id)));
    const shot = await must(api.media.upload(photo('tournament_gallery', cup.id)));
    expect((await must(api.tournaments.update({ tournamentId: cup.id, patch: { coverPhotoId: cover.id, galleryIds: [shot.id] } }))).gallery.map((p) => p.id)).toEqual([shot.id]);
    expect((await must(api.media.list({ ownerId: cup.id }))).items.map((p) => p.id)).toEqual([shot.id, cover.id]);
    await must(api.media.remove({ mediaId: shot.id }));
    const category = cup.categories[0];
    await must(api.tournaments.saveCategories({ tournamentId: cup.id, categories: draft().categories.map((c) => ({ ...c, id: category?.id, maxEntries: 8 })) }));
    await must(api.tournaments.updateForm({ tournamentId: cup.id, form: draft().form }));
    const pairs = [['Om Rai', '+919876500011', 'Dev Rai', '+919876500012'], ['Jai Sethi', '+919876500013', 'Ravi Sethi', '+919876500014']];
    await accounts(api, pairs.flatMap(([a, am, b, bm]) => [[a ?? '', am ?? ''], [b ?? '', bm ?? '']] as const));
    for (const [a, am, b, bm] of pairs) await must(api.entries.addAtDesk({ tournamentId: cup.id, categoryId: category?.id ?? '', players: [{ name: a ?? '', mobile: am ?? '' }, { name: b ?? '', mobile: bm ?? '' }], teamName: null, isPaidAtDesk: true }));
    expect((await must(api.tournaments.setEntriesClosed({ tournamentId: cup.id, isClosed: true }))).entryPhase).toBe('closed');
    const entered = (await must(api.entries.list({ tournamentId: cup.id }))).items.map((e) => e.id);
    await must(api.draw.setSeeds({ categoryId: category?.id ?? '', entryIds: entered }));
    const made = await must(api.draw.generate({ categoryId: category?.id ?? '', groupCount: 1, qualifiersPerGroup: 1 }));
    expect(made.groups).toEqual([entered]);
    expect((await must(api.draw.swap({ categoryId: category?.id ?? '', a: { group: 0, index: 0 }, b: { group: 0, index: 1 } }))).groups).toEqual([[...entered].reverse()]);
    await must(api.draw.confirm({ categoryId: category?.id ?? '' }));
    await must(api.draw.setManualOrder({ categoryId: category?.id ?? '', entryIds: entered }));
    const built = await must(api.schedule.build({ tournamentId: cup.id, firstMatchTime: '09:00', matchMinutes: 30 }));
    expect(built.slots).toHaveLength(1);
    await must(api.schedule.moveSlot({ tournamentId: cup.id, fixtureId: built.slots[0]?.fixtureId ?? '', startsAt: '2026-10-10T04:30:00.000Z', court: 2 }));
    expect((await must(api.schedule.getDraft({ tournamentId: cup.id })))?.slots[0]?.court).toBe(2);
    expect((await must(api.schedule.publish({ tournamentId: cup.id }))).matchCount).toBe(1);
    const cupMatch = (await must(api.matches.list({ tournamentId: cup.id }))).items[0];
    await must(api.matches.call({ matchId: cupMatch?.id ?? '' }));
    expect((await must(api.matches.start({ matchId: cupMatch?.id ?? '', firstServer: 0, court: 4 }))).status).toBe('live');
    await playOut({ api, controls }, cupMatch?.id ?? '', 'organiser-laptop');
    expect((await must(api.scoring.confirm({ matchId: cupMatch?.id ?? '', deviceId: 'organiser-laptop' }))).status).toBe('completed');
    expect((await must(api.tournaments.publishResults({ tournamentId: cup.id }))).champions).toHaveLength(1);
    const doomed = await must(api.tournaments.create(draft({ clientId: 'wizard-0002', name: 'Rained Off Cup' })));
    expect((await must(api.tournaments.cancel({ tournamentId: doomed.id, reason: 'Monsoon' }))).status).toBe('cancelled');
    expect((await must(api.tournaments.remove({ tournamentId: doomed.id }))).removed).toBe(true);

    // A round-by-round format (Format Library): Swiss rounds made one at a time from the results.
    const swissDraft = draft({ clientId: 'wizard-swiss-01', name: 'Swiss Night' });
    const swiss = await must(api.tournaments.create({ ...swissDraft, categories: swissDraft.categories.map((c) => ({ ...c, formatId: 'swiss' as const, formatRounds: 2 })) }));
    const swissCategory = swiss.categories[0]?.id ?? '';
    await accounts(api, [['Kabir Das', '+919876500021'], ['Neel Das', '+919876500022'], ['Ishan Roy', '+919876500023'], ['Arjun Roy', '+919876500024']]);
    for (const [a, am, b, bm] of [['Kabir Das', '+919876500021', 'Neel Das', '+919876500022'], ['Ishan Roy', '+919876500023', 'Arjun Roy', '+919876500024']]) await must(api.entries.addAtDesk({ tournamentId: swiss.id, categoryId: swissCategory, players: [{ name: a ?? '', mobile: am ?? '' }, { name: b ?? '', mobile: bm ?? '' }], teamName: null, isPaidAtDesk: true }));
    await must(api.tournaments.setEntriesClosed({ tournamentId: swiss.id, isClosed: true }));
    expect((await must(api.draw.generate({ categoryId: swissCategory, groupCount: 1, qualifiersPerGroup: 1 }))).groups).toHaveLength(1);
    await must(api.draw.confirm({ categoryId: swissCategory }));
    expect((await must(api.schedule.build({ tournamentId: swiss.id, firstMatchTime: '09:00', matchMinutes: 30 }))).slots).toHaveLength(0);
    await must(api.schedule.publish({ tournamentId: swiss.id }));
    expect(await must(api.draw.nextRound({ categoryId: swissCategory }))).toMatchObject({ round: 1, matchCount: 1, byes: [] });
    expect((await api.draw.nextRound({ categoryId: swissCategory })).ok).toBe(false);

    // Match control on the Kolkata Open.
    const preview = await must(api.matches.previewMove({ matchId: 'm110', scheduledAt: '2026-09-30T12:00:00.000Z', court: 4 }));
    expect(preview).toMatchObject({ isChange: true, clash: null, tie: null });
    expect((await must(api.matches.move({ matchId: 'm110', scheduledAt: '2026-09-30T12:00:00.000Z', court: 4, reason: 'Court 3 is wet' }))).court).toBe(4);
    expect((await must(api.matches.correctResult({ matchId: 'm092', games: [[11, 6], [11, 4]], reason: 'Second game was 11-4' }))).corrections).toHaveLength(1);
    expect((await must(api.draw.setKnockoutSide({ categoryId: 'kol26-xd35', bracketMatchId: 'r1m1', side: 0, entryId: 'kol26-e025' }))).rounds[0]?.[0]?.names[0]).toBe('Das / Roy');
    await at('12:41');
    expect((await must(api.matches.awardWalkover({ matchId: 'm104', winner: 0, reason: 'Qureshi / Gupta did not arrive' }))).result?.walkover).toBe(true);
    // Late arrival (D-22): called at 12:41, ten minutes on a game forfeit (best of 3) and a match forfeit (one game).
    expect((await must(api.matches.call({ matchId: 'm110' }))).status).toBe('called');
    await must(api.matches.call({ matchId: 'm107' }));
    await at('12:51');
    expect((await must(api.matches.awardGameForfeit({ matchId: 'm110', side: 1, reason: 'Not at the court' }))).score.gamesWon).toEqual([1, 0]);
    expect((await must(api.matches.awardMatchForfeit({ matchId: 'm107', side: 0, reason: 'Not at the court' }))).result?.outcome).toBe('match_forfeit');

    // D-26 and the running tabs: announcements, check-in, suspension, an extended call, the players directory.
    const announcement = { tournamentId: 'kol26', categoryIds: ['kol26-md'], message: 'Play resumes at 2:00 PM after the rain' };
    const audience = (await must(api.tournaments.previewAnnouncement(announcement))).recipientCount;
    expect(audience).toBeGreaterThan(0);
    expect(await must(api.tournaments.announce(announcement))).toEqual({ recipientCount: audience, isSent: true });
    const waiting = await must(api.matches.get({ matchId: 'm108' }));
    expect((await must(api.entries.checkIn({ entryId: waiting.sides[0].entryId ?? '', isPresent: true }))).isCheckedIn).toBe(true);
    expect((await must(api.matches.get({ matchId: 'm108' }))).checkIn).toEqual([true, false]);
    expect((await must(api.matches.suspend({ matchId: 'm101', reason: 'Rain' }))).status).toBe('suspended');
    expect((await must(api.matches.resume({ matchId: 'm101' }))).status).toBe('live');
    await must(api.matches.call({ matchId: 'm108' }));
    expect((await must(api.matches.extendCall({ matchId: 'm108', extendedMinutes: 5, reason: 'Stuck in traffic' }))).callExtendedMinutes).toBe(5);
    const kiran = (await must(api.players.listAll({ query: 'Kiran Das' }))).items[0];
    expect(kiran?.contact.mobile).toBe('+919876500016');
    expect((await must(api.players.update({ playerId: 'as', patch: { area: 'New Town' } }))).player.area).toBe('New Town');
    expect((await must(api.players.changeMobile({ playerId: kiran?.player.id ?? '', mobile: '+919876500018', reason: 'New number' }))).contact.mobile).toBe('+919876500018');
    expect((await must(api.teams.listOwnedBy({ playerId: 'as' }))).map((t) => t.name)).toEqual(['Salt Lake Smashers']);

    // The league: its captain link is private, and a new one replaces the old.
    const firstLink = (await must(api.tournaments.get({ tournamentId: 'league1' }))).links.captain;
    expect((await must(api.tournaments.newCaptainLink({ tournamentId: 'league1' }))).links.captain).not.toBe(firstLink);
    const team = await must(api.teams.create({ tournamentId: 'league1', name: 'Behala Bangers', owner: { name: 'Nita Roy', mobile: '+919876500021' } }));
    expect((await must(api.teams.update({ teamId: team.id, name: 'Behala Blazers' }))).name).toBe('Behala Blazers');
    await must(api.teams.assignOwner({ teamId: 'team-psp', owner: { name: 'Anirban Mitra', mobile: mobileOf('anirban-mitra') } }));
    expect((await must(api.teams.setAccess({ teamId: 'team-hh', isAccessOn: true }))).isAccessOn).toBe(true);
    await must(api.teams.remove({ teamId: team.id }));
    expect((await must(api.teams.moveTie({ tieId: 'tie-04', startsAt: '2026-09-30T13:00:00.000Z', court: 2 }))).movedFrom?.court).toBe(1);
    // A second league, to make ties and playoffs from nothing.
    const leagueDraft = draft(
      {
        clientId: 'wizard-0003',
        name: 'Winter League',
        type: 'league',
        startsOn: '2026-10-01',
        endsOn: '2026-10-03',
        format: { stage: 'rr_playoffs', groupCount: 1, qualifiersPerGroup: 4, matchMinutes: 30, pointsPerWin: 2, firstMatchTime: '17:00', walkoverAfterMinutes: 10 },
        league: { teamCount: 4, squadMin: 2, squadMax: 6, tieMatches: [{ id: 'md', category: 'mens', players: 2, name: "Men's doubles" }], lineupWindowMinutes: 30, playoffTeamCount: 2 },
        categories: [{ name: 'Team league', discipline: 'team', eligibility: 'open', maxEntries: 4, feePaise: 500_000, feeUnit: 'team' }],
      },
      { approval: 'manual', refundPolicy: 'organiser_decides' },
    );
    const league = await must(api.tournaments.create(leagueDraft));
    for (const name of ['Garia Giants', 'Lake Town Lobs']) await must(api.teams.create({ tournamentId: league.id, name, owner: null }));
    await must(api.tournaments.setEntriesClosed({ tournamentId: league.id, isClosed: true }));
    const [tie] = await must(api.teams.generateTies({ tournamentId: league.id }));
    expect(tie?.matchIds).toHaveLength(1);
    expect((await must(api.schedule.publish({ tournamentId: league.id }))).matchCount).toBe(1);
    await controls.clock.set('2026-10-01T11:45:00.000Z');
    // A day later: the organiser's session ended after 12 idle hours (SEC-11).
    await mock.organiser();
    await must(api.matches.awardWalkover({ matchId: tie?.matchIds[0] ?? '', winner: 0, reason: 'No lineup from Lake Town Lobs' }));
    const [final] = await must(api.teams.generatePlayoffs({ tournamentId: league.id }));
    expect([final?.stage, final?.teamA?.name, final?.teamB?.name]).toEqual(['final', 'Garia Giants', 'Lake Town Lobs']);
    await at('14:41:18');

    // ---------- a player ----------
    await mock.player(AARAV);
    expect((await must(api.players.getMe())).contact.mobile).toBe(AARAV);
    expect((await must(api.players.updateMe({ club: 'Salt Lake PC' }))).contact.club).toBe('Salt Lake PC');
    expect((await must(api.alerts.list({}))).total).toBeGreaterThanOrEqual(3);
    const unread = await must(api.alerts.getUnreadCount({}));
    expect((await must(api.alerts.markRead({ alertIds: 'all' }))).unread).toBe(0);
    expect(unread.unread).toBeGreaterThan(0);
    expect((await must(api.alerts.getFollows())).tournaments).toHaveLength(2);
    expect((await must(api.alerts.follow({ type: 'match', matchId: 'm107' }))).isFirstFollow).toBe(false);
    expect((await must(api.alerts.unfollow({ type: 'match', matchId: 'm107' }))).matchIds).toEqual([]);
    expect((await must(api.alerts.mergeFollows({ matchIds: ['m105', 'gone'], tournaments: [] }))).matchIds).toEqual(['m105']);
    await must(api.alerts.setPush({ subscription: { endpoint: 'https://push.example.com/abc', p256dh: 'key', auth: 'auth' } }));
    expect((await must(api.alerts.notify({ kind: 'receipt', paymentId: 'pay-0057', channel: 'whatsapp' }))).kind).toBe('receipt');
    expect((await must(api.payments.list({}))).total).toBe(6);
    // PLAY-045: a profile photo.
    const face = await must(api.media.upload(photo('profile_photo', 'as')));
    expect((await must(api.players.updateMe({ photoId: face.id }))).player.photoUrl).toBe(face.url);

    // Tanvi Shah enters Mixed doubles 3.0 with Aditya Jain: pay, then the partner confirms from the link.
    await mock.player(TANVI);
    const checkout = await must(api.entries.create({ tournamentId: 'diwali', categoryId: 'diwali-xd30', answers: { email: 'tanvi@example.com', gender: 'F' }, partner: { name: 'Aditya Jain', mobile: mobileOf('aj') }, wantsPartner: false, team: null, acceptsRules: true }));
    expect([checkout.entry.status, checkout.order?.amountPaise]).toEqual(['pending_payment', 140_000]);
    expect((await must(api.payments.createOrder({ entryId: checkout.entry.id }))).id).toBe(checkout.order?.id);
    expect((await must(api.payments.getOrder({ orderId: checkout.order?.id ?? '' }))).status).toBe('created');
    expect((await must(api.payments.cancelOrder({ orderId: checkout.order?.id ?? '' }))).status).toBe('cancelled');
    const retry = await must(api.payments.createOrder({ entryId: checkout.entry.id }));
    expect((await must(api.payments.pay({ orderId: retry.id, method: 'upi' }))).gatewayFeePaise).toBe(3304);
    const token = (await controls.links.partner(checkout.entry.id)) ?? '';
    expect((await must(api.entries.getPartnerInvite({ token }))).partnerName).toBe('Aditya Jain');
    expect((await must(api.entries.resendPartnerLink({ entryId: checkout.entry.id }))).partnerInvite?.resendAvailableAt).toBe(new Date(Date.parse(await now()) + 10 * MINUTE).toISOString());
    await mock.player(mobileOf('aj'));
    expect((await must(api.entries.confirmPartner({ token }))).status).toBe('pending_review');
    await mock.player(TANVI);
    expect((await must(api.entries.withdraw({ entryId: checkout.entry.id, reason: 'Travelling' }))).status).toBe('withdrawn');

    // Two players ask for a partner; the organiser pairs them.
    const seekers: string[] = [];
    for (const [mobile, name] of [['+919876500031', 'Arun Paul'], ['+919876500032', 'Bimal Paul']] as const) {
      await mock.player(mobile, name);
      const asking = await must(api.entries.create({ tournamentId: 'diwali', categoryId: 'diwali-md35', answers: { email: 'p@example.com', gender: 'M' }, partner: null, wantsPartner: true, team: null, acceptsRules: true }));
      await must(api.payments.pay({ orderId: asking.order?.id ?? '', method: 'card' }));
      seekers.push(asking.entry.id);
    }
    await mock.as('organiser');
    expect((await must(api.entries.listPartnerRequests({ tournamentId: 'diwali' }))).total).toBe(2);
    expect((await must(api.entries.pair({ entryId: seekers[0] ?? '', partnerEntryId: seekers[1] ?? '' }))).players).toHaveLength(2);

    // ---------- a team owner, inside the lineup window (2:41:18 PM, walkthrough p.24) ----------
    await mock.player(AARAV);
    expect((await must(api.auth.switchRole({ role: 'owner' }))).teamIds).toEqual(['team-sls']);
    expect((await must(api.teams.listMine())).map((t) => t.name)).toEqual(['Salt Lake Smashers']);
    const next = await must(api.teams.getNextTie({ teamId: 'team-sls' }));
    expect([next.tie?.id, next.standing, Math.round((next.tie?.window.msLeft ?? 0) / 1000)]).toEqual(['tie-03', 'to_submit', 18 * 60 + 42]);
    const squad = await must(api.teams.addSquadPlayer({ teamId: 'team-sls', name: 'Rishi Kar', mobile: '+919876500041', playsIn: 'mens', photoUrl: null }));
    const rishi = squad.squad.find((m) => m.name === 'Rishi Kar')?.playerId ?? '';
    await must(api.teams.updateSquadPlayer({ teamId: 'team-sls', playerId: rishi, name: 'Rishi Kar Jr' }));
    const invite = (await controls.links.squadInvite('team-sls', rishi)) ?? '';
    expect((await must(api.teams.confirmSquadInvite({ token: invite }))).squad.find((m) => m.playerId === rishi)?.inviteStatus).toBe('confirmed');
    await must(api.teams.removeSquadPlayer({ teamId: 'team-sls', playerId: rishi }));
    const picks = { md: ['as', 'km'], wd: ['ab', 'ir'], xd: ['nb', 'kp'] };
    expect((await must(api.teams.submitLineup({ tieId: 'tie-03', teamId: 'team-sls', picks }))).picks).toEqual(picks);
    await mock.as('organiser');
    expect((await must(api.teams.approveLineup({ tieId: 'tie-03', teamId: 'team-sls' }))).approvedAt).not.toBeNull();
    expect((await must(api.teams.rejectLineup({ tieId: 'tie-03', teamId: 'team-sls', reason: 'Wrong pair listed' }))).rejectedReason).toBe('Wrong pair listed');

    // ---------- a referee: court and PIN, own court only ----------
    const pin = await must(api.auth.demoCodeHint({ kind: 'court_pin', court: 1 }));
    expect((await must(api.auth.loginReferee({ court: 1, pin: pin.code }))).court).toBe(1);
    const court = await must(api.scoring.getCourt({ court: 1 }));
    expect([court.current?.id, court.scorer?.lastSeq]).toEqual(['m101', 54]);
    await must(api.scoring.heartbeat({ court: 1, deviceId: 'ref-phone-1', queuedCount: 0 }));
    expect((await must(api.scoring.claim({ matchId: 'm101', deviceId: 'ref-phone-1' }))).lockedBy).toMatch(/^lock-/);
    const rally = { type: 'rally' as const, winner: 0 as const, clientId: 'ref-phone-1:m101:55', seq: 55, at: await now() };
    expect((await must(api.scoring.submit({ matchId: 'm101', deviceId: 'ref-phone-1', events: [rally] }))).eventCount).toBe(56);
    expect((await must(api.scoring.describeUndoTo({ matchId: 'm101', from: rally.clientId }))).removedCount).toBe(1);
    expect((await must(api.scoring.release({ matchId: 'm101', deviceId: 'ref-phone-1' }))).lockedBy).toBeNull();
    expect((await refusal(api.scoring.getCourt({ court: 2 }))).code).toBe('forbidden');
    await must(api.auth.logout());
    expect(await must(api.auth.getSession())).toBeNull();
    await loginWithCode(api, { channel: 'whatsapp', mobile: NEW_MOBILE }, 'Rina Shah');
    // PLAY-045: the new player moves to another mobile with a code sent to it.
    const change = await must(api.players.requestMobileChange({ mobile: '+919876543219' }));
    const { code: changeCode } = await must(api.auth.demoCodeHint({ kind: 'login_code', requestId: change.id }));
    expect((await must(api.players.confirmMobileChange({ requestId: change.id, code: changeCode }))).contact.mobile).toBe('+919876543219');
    await controls.clock.advance(MINUTE);

    // Production: a second chance, once the groups are over (after everything else: it moves the clock).
    await mock.organiser();
    const bash = draft({ clientId: 'wizard-second-1', name: 'Bounty Night' });
    const night = await must(api.tournaments.create({ ...bash, format: { ...bash.format, stage: 'groups' }, categories: bash.categories.map((c) => ({ ...c, bounties: { group: 25_000 }, reEntry: { places: 2, feePaise: 0, groupCount: 0 } })) }));
    const nightCategory = night.categories[0]?.id ?? '';
    const people = Array.from({ length: 8 }, (_, i) => [`Bounty ${'ABCDEFGH'[i]}`, `+91987650077${i}`] as [string, string]);
    await accounts(api, people);
    for (let i = 0; i < 8; i += 2) await must(api.entries.addAtDesk({ tournamentId: night.id, categoryId: nightCategory, players: people.slice(i, i + 2).map(([name, mobile]) => ({ name, mobile })), teamName: null, isPaidAtDesk: true }));
    await must(api.tournaments.setEntriesClosed({ tournamentId: night.id, isClosed: true }));
    await must(api.draw.generate({ categoryId: nightCategory, groupCount: 1, qualifiersPerGroup: 2 }));
    await must(api.draw.confirm({ categoryId: nightCategory }));
    await must(api.schedule.build({ tournamentId: night.id, firstMatchTime: '09:00', matchMinutes: 30 }));
    await must(api.schedule.publish({ tournamentId: night.id }));
    await controls.clock.set('2026-10-12T16:00:00.000Z');
    await mock.organiser();
    for (const m of (await must(api.matches.list({ tournamentId: night.id, limit: 100 }))).items.filter((x) => x.round.kind === 'group')) await must(api.matches.awardWalkover({ matchId: m.id, winner: 0, reason: 'Test result' }));
    const back = await must(api.draw.getSecondChance({ categoryId: nightCategory }));
    expect(back).toMatchObject({ isReady: true, madeCategoryId: null });
    expect((await must(api.draw.makeSecondChance({ categoryId: nightCategory, entryIds: back.candidates.map((c) => c.entryId) }))).matchCount).toBe(1);

    expect(misfits).toEqual([]);
    expect([...specs.keys()].filter((id) => !succeeded.has(id))).toEqual([]);
    expect(specs.size).toBe(171);
  });
});
