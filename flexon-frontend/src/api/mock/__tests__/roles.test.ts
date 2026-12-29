/**
 * The role matrix (HRD-001): every method is called as every role, and the mock answers as the role matrix
 * of `docs/api-contract.md` says, which is written from each method's access list and comment. Then the row
 * rules of those comments: own entries, own team, own court.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createMemoryStorage } from '../../../storage/memory';
import { type ApiNamespace, type MethodSpec, apiSpec } from '../../client';
import { buildSeed } from '../seed';

import { AARAV, NEW_MOBILE, NOON, ORGANISER_EMAIL, TANVI, type TestClient, type TestMock, codeOf, createHub, createTestMock, draft, loginWithCode, must, photo } from './harness';

type RoleName = 'visitor' | 'player' | 'owner' | 'referee' | 'organiser';
const ROLES: RoleName[] = ['visitor', 'player', 'owner', 'referee', 'organiser'];

const seed = buildSeed(new Date(NOON));
const mobileOf = (playerId: string) => seed.contacts.find((c) => c.playerId === playerId)?.mobile ?? '';
const methods = (Object.keys(apiSpec) as ApiNamespace[]).flatMap((ns) => Object.entries<MethodSpec>(apiSpec[ns]).map(([name, spec]) => ({ ns, name, id: `${ns}.${name}`, spec })));

/** The role matrix as the generated doc prints it. */
const doc = readFileSync(join(__dirname, '../../../../docs/api-contract.md'), 'utf8');
const matrix = new Map(
  [...doc.slice(doc.indexOf('## Role matrix'), doc.indexOf('## Realtime')).matchAll(/^\| `([\w.]+)` \| (yes|no) \| (yes|no) \| (yes|no) \| (yes|no) \| (yes|no) \|$/gm)].map((row) => [row[1] ?? '', row.slice(2).map((cell) => cell === 'yes')]),
);

interface Made {
  requestId: string;
  orderId: string;
  /** The link of an invite sent to Aarav Sen's mobile: the partner's own row. */
  partnerToken: string;
}

const SLOT = { scheduledAt: '2026-09-30T12:00:00.000Z', court: 4 };
const rally = { type: 'rally' as const, winner: 0 as const, clientId: 'phone-1:m101:55', seq: 55, at: NOON };

/**
 * A valid input for every method. Where a comment gives a row rule, the input is the caller's own row:
 * Aarav Sen's entry and payment as a player, Salt Lake Smashers as an owner, Court 1 as a referee.
 */
function inputsFor(role: RoleName, made: Made): Record<string, unknown> {
  const mine = role === 'owner' ? { entryId: 'league1-e108', paymentId: 'pay-0108' } : { entryId: 'diwali-e057', paymentId: 'pay-0057' };
  const page = { limit: 5 };
  return {
    'auth.getSession': undefined,
    'auth.getLoginChannels': undefined,
    'auth.requestCode': { channel: 'whatsapp', role: 'player', mobile: TANVI },
    'auth.resendCode': { requestId: made.requestId },
    'auth.verifyCode': { requestId: made.requestId, code: '000000' },
    'auth.loginReferee': { court: 2, pin: '0000' },
    // Own row: the role the session already acts in (a referee and an organiser have no other).
    'auth.switchRole': { role: role === 'visitor' ? 'player' : role },
    'auth.logout': undefined,
    'tournaments.list': page,
    'tournaments.get': { tournamentId: 'kol26' },
    'tournaments.getForm': { tournamentId: 'diwali' },
    'tournaments.countByFormat': undefined,
    'tournaments.listSports': undefined,
    'tournaments.countBySport': undefined,
    'tournaments.newCaptainLink': { tournamentId: 'league1' },
    'tournaments.create': draft({ clientId: `wizard-${role}` }),
    'tournaments.update': { tournamentId: 'diwali', patch: { name: 'Diwali Doubles Bash' } },
    'tournaments.saveCategories': { tournamentId: 'diwali', categories: [{ name: 'Seniors', discipline: 'doubles', eligibility: 'open', maxEntries: 8, feePaise: 100_000, feeUnit: 'pair' }] },
    'tournaments.updateForm': { tournamentId: 'diwali', form: draft().form },
    'tournaments.setEntriesClosed': { tournamentId: 'diwali', isClosed: true },
    'tournaments.publishResults': { tournamentId: 'kol26' },
    'tournaments.cancel': { tournamentId: 'summer', reason: 'Checking who may cancel' },
    'tournaments.remove': { tournamentId: 'summer' },
    'tournaments.previewAnnouncement': { tournamentId: 'kol26', categoryIds: 'all', message: 'Checking who may preview' },
    'tournaments.announce': { tournamentId: 'kol26', categoryIds: 'all', message: 'Checking who may announce' },
    'entries.list': page,
    'entries.get': { entryId: mine.entryId },
    'entries.create': { tournamentId: 'diwali', categoryId: 'diwali-xdo', answers: { email: 'a@example.com', gender: 'M' }, partner: { name: 'Riya Kapoor', mobile: mobileOf('rk') }, wantsPartner: false, team: null, acceptsRules: true },
    'entries.withdraw': { entryId: mine.entryId },
    'entries.getPartnerInvite': { token: 'partner-seed-diwali-e089' },
    'entries.confirmPartner': { token: made.partnerToken },
    'entries.listPartnerRequests': { tournamentId: 'diwali' },
    'entries.addAtDesk': { tournamentId: 'diwali', categoryId: 'diwali-md35', players: [{ name: 'Om Rai', mobile: '+919876500011' }, { name: 'Dev Rai', mobile: '+919876500012' }], teamName: null, isPaidAtDesk: true },
    'entries.edit': { entryId: 'diwali-e058', status: 'waitlist' },
    'entries.decide': { entryIds: ['diwali-e077'], decision: 'approve' },
    'entries.promote': { entryId: 'diwali-e058' },
    'entries.pair': { entryId: 'diwali-e058', partnerEntryId: 'diwali-e059' },
    'entries.listReviews': page,
    'entries.getSummary': {},
    'entries.checkIn': { entryId: 'kol26-e001', isPresent: true },
    // Own row: the caller's own entry; no partner waits on it, so it is refused for the state, not for who asks.
    'entries.resendPartnerLink': { entryId: mine.entryId },
    'players.list': page,
    'players.get': { playerId: 'as' },
    'players.listResults': { playerId: 'as' },
    'players.listTournaments': { playerId: 'as' },
    'players.getMe': undefined,
    'players.updateMe': { club: 'Salt Lake PC' },
    'players.requestMobileChange': { mobile: '+919876500071' },
    // A login request, not this player's mobile change: `not_found`, which is not a refusal of who asks.
    'players.confirmMobileChange': { requestId: made.requestId, code: '000000' },
    'players.listAll': page,
    'players.update': { playerId: 'as', patch: { area: 'New Town' } },
    'players.create': { name: 'Asha Roy', mobile: '+919876500091', email: null, gender: 'F' },
    'players.changeMobile': { playerId: 'rk', mobile: '+919876500061', reason: 'Checking who may change it' },
    'teams.list': { tournamentId: 'league1' },
    'teams.get': { teamId: 'team-sls' },
    'teams.listMine': undefined,
    'teams.listOwnedBy': { playerId: 'as' },
    'teams.create': { tournamentId: 'league1', name: `Team of the ${role}`, owner: null },
    'teams.update': { teamId: 'team-sls', crest: { initials: 'SS', tone: 'ball' } },
    'teams.remove': { teamId: 'team-psp' },
    'teams.assignOwner': { teamId: 'team-psp', owner: { name: 'Anirban Mitra', mobile: mobileOf('anirban-mitra') } },
    'teams.setAccess': { teamId: 'team-hh', isAccessOn: true },
    'teams.addSquadPlayer': { teamId: 'team-sls', name: 'Rishi Kar', mobile: '+919876500041', playsIn: 'mens', photoUrl: null },
    'teams.updateSquadPlayer': { teamId: 'team-sls', playerId: 'nb', playsIn: 'mens' },
    'teams.removeSquadPlayer': { teamId: 'team-sls', playerId: 'pg' },
    'teams.confirmSquadInvite': { token: 'squad-seed-team-bb-zoya-khan' },
    'teams.listTies': { tournamentId: 'league1' },
    'teams.generateTies': { tournamentId: 'league1' },
    'teams.generatePlayoffs': { tournamentId: 'league1' },
    'teams.moveTie': { tieId: 'tie-04', startsAt: '2026-09-30T13:00:00.000Z', court: 2 },
    'teams.getNextTie': { teamId: 'team-sls' },
    'teams.getLineup': { tieId: 'tie-01', teamId: 'team-sls' },
    'teams.submitLineup': { tieId: 'tie-03', teamId: 'team-sls', picks: { md: ['as', 'km'], wd: ['ab', 'ir'], xd: ['nb', 'kp'] } },
    'teams.rejectLineup': { tieId: 'tie-01', teamId: 'team-sls', reason: 'Checking who may reject' },
    'teams.approveLineup': { tieId: 'tie-01', teamId: 'team-sls' },
    'teams.getTable': { tournamentId: 'league1' },
    'matches.list': page,
    'matches.get': { matchId: 'm101' },
    'matches.getFeed': { matchId: 'm101' },
    'matches.getStats': { matchId: 'm101' },
    'matches.listCourts': undefined,
    'matches.call': { matchId: 'm108' },
    // Court 1 is the referee's own court; it is busy, so the start itself is refused for a reason other than who asks.
    'matches.start': { matchId: 'm108', firstServer: 0 },
    'matches.move': { matchId: 'm110', ...SLOT },
    'matches.previewMove': { matchId: 'm110', ...SLOT },
    'matches.awardWalkover': { matchId: 'm108', winner: 0, reason: 'Checking who may award' },
    'matches.correctResult': { matchId: 'm092', games: [[11, 6], [11, 4]], reason: 'Checking who may correct' },
    // Not called: refused for the state, not for who asks.
    'matches.awardGameForfeit': { matchId: 'm108', side: 1, reason: 'Checking who may award' },
    'matches.awardMatchForfeit': { matchId: 'm108', side: 1, reason: 'Checking who may award' },
    // Not live or not called: refused for the state, not for who asks.
    'matches.suspend': { matchId: 'm108', reason: 'Checking who may suspend' },
    'matches.resume': { matchId: 'm108' },
    'matches.extendCall': { matchId: 'm108', extendedMinutes: 5 },
    'scoring.getCourt': { court: 1 },
    'scoring.describeUndoTo': { matchId: 'm101', from: 'm101:e53' },
    'scoring.claim': { matchId: 'm101', deviceId: 'phone-1' },
    'scoring.release': { matchId: 'm101', deviceId: 'phone-1' },
    'scoring.submit': { matchId: 'm101', deviceId: 'phone-1', events: [rally] },
    'scoring.confirm': { matchId: 'm101', deviceId: 'phone-1' },
    'scoring.heartbeat': { court: 1, deviceId: 'phone-1', queuedCount: 0 },
    'draw.get': { categoryId: 'kol26-md' },
    'draw.generate': { categoryId: 'diwali-md35', groupCount: 2, qualifiersPerGroup: 2 },
    'draw.setSeeds': { categoryId: 'diwali-md35', entryIds: ['diwali-e057'] },
    'draw.swap': { categoryId: 'diwali-md35', a: { group: 0, index: 0 }, b: { group: 1, index: 0 } },
    'draw.confirm': { categoryId: 'kol26-md' },
    'draw.getStandings': { categoryId: 'kol26-md' },
    'draw.setManualOrder': { categoryId: 'kol26-md', entryIds: [] },
    'draw.getBracket': { categoryId: 'kol26-md' },
    'draw.setKnockoutSide': { categoryId: 'kol26-xd35', bracketMatchId: 'r1m1', side: 0, entryId: 'kol26-e025' },
    'draw.nextRound': { categoryId: 'kol26-md' },
    'draw.getSecondChance': { categoryId: 'kol26-md' },
    'draw.makeSecondChance': { categoryId: 'kol26-md', entryIds: ['kol26-e001', 'kol26-e002'] },
    'schedule.getDraft': { tournamentId: 'diwali' },
    'schedule.build': { tournamentId: 'diwali', firstMatchTime: '09:00', matchMinutes: 30 },
    'schedule.moveSlot': { tournamentId: 'diwali', fixtureId: 'diwali-md35:g1r1m1', ...{ startsAt: SLOT.scheduledAt, court: 1 } },
    'schedule.publish': { tournamentId: 'kol26' },
    'alerts.list': page,
    'alerts.getUnreadCount': {},
    'alerts.markRead': { alertIds: 'all' },
    'alerts.getFollows': undefined,
    'alerts.follow': { type: 'match', matchId: 'm107' },
    'alerts.unfollow': { type: 'match', matchId: 'm107' },
    'alerts.mergeFollows': { matchIds: ['m105'], tournaments: [] },
    'alerts.setPush': { subscription: null },
    'alerts.notify': { kind: 'receipt', paymentId: mine.paymentId, channel: 'whatsapp' },
    'alerts.listOutbox': page,
    'payments.createOrder': { entryId: mine.entryId },
    'payments.getOrder': { orderId: made.orderId },
    'payments.pay': { orderId: made.orderId, method: 'upi' },
    'payments.cancelOrder': { orderId: made.orderId },
    'payments.list': page,
    'payments.get': { paymentId: mine.paymentId },
    'payments.getReceipt': { paymentId: mine.paymentId },
    'payments.getInvoice': { paymentId: mine.paymentId },
    'payments.recordDeskPayment': { entryId: 'league1-e112' },
    'payments.listRefunds': page,
    'payments.getRefundQuote': { entryId: mine.entryId },
    'payments.requestRefund': { paymentId: mine.paymentId, reason: 'Checking who may ask' },
    'payments.processRefund': { refundId: 'refund-0001' },
    'payments.declineRefund': { refundId: 'refund-0001', reason: 'Checking who may decline' },
    'setup.listCourts': undefined,
    'setup.upsertCourt': { court: 5, refereeName: 'M. Bose', refereeMobile: null },
    'setup.removeCourt': { court: 5 },
    'setup.setPin': { court: 4, pin: '4826' },
    'setup.updateStreams': { streams: [{ court: 4, streamUrl: null }] },
    'setup.getLoginCodes': undefined,
    'setup.updateLoginCodes': { channels: [{ channel: 'sms', isOn: true }] },
    'setup.getPayments': undefined,
    'setup.listOrganisers': undefined,
    'setup.addOrganiser': { name: 'R. Das', email: 'r.das@flexonventures.in' },
    // The organiser just added (the seed's own is u-org-1, the caller).
    'setup.removeOrganiser': { userId: 'u-org-2' },
    'enquiries.create': { clientId: `enquiry-${role}`, name: 'Rina Shah', mobile: NEW_MOBILE, email: 'rina@example.com', message: 'A court for our club, please.', pillar: 'venues' },
    'enquiries.list': page,
    'enquiries.markRead': { enquiryIds: 'all' },
    'audit.list': page,
    // Own row: the player's own entry photo, the owner's own squad, any tournament for the organiser.
    'media.upload': role === 'player' ? photo('entry_photo', 'as') : role === 'owner' ? photo('squad_photo', 'team-sls') : photo('tournament_cover', 'diwali'),
    // The photo the upload just made: methods run in order.
    'media.remove': { mediaId: 'media-0001' },
    'media.list': { ownerId: 'diwali', purpose: 'tournament_gallery' },
    'organiser.getDayBoard': {},
    'organiser.listNeedsYou': undefined,
    'system.now': undefined,
    'site.getHome': undefined,
    'site.updateBusiness': { key: 'events', title: 'FLEXON EVENTS', line: 'Tournament planning, leagues, competitions and sports events.', status: 'coming_soon', photoId: 'media-home-events' },
    'site.reorderBusinesses': { keys: ['builds', 'play', 'events', 'venues'] },
    'site.getTicker': undefined,
    'site.getTickerSettings': undefined,
    'site.getLiveStreams': undefined,
    'site.getLiveStreamSettings': undefined,
    'site.updateLiveStreamSettings': { isOn: true, streams: [{ id: 'live-court-1', title: 'Court 1 live', url: 'https://youtube.com/live/abcdefghijk', enabled: true }] },
    'guide.ask': { messages: [{ role: 'user', text: 'Badminton doubles, 4 groups, top 2 to a knockout, best of 3 to 21' }] },
    'site.updateTickerSettings': { items: [{ kind: 'fact', fact: 'live_courts', enabled: true }, { kind: 'fact', fact: 'matches_today', enabled: false }, { kind: 'fact', fact: 'upcoming', enabled: true }, { kind: 'fact', fact: 'entries_open', enabled: true }] },
  };
}

/** A mock logged in as the role, with an unpaid entry and its order that belong to it. */
async function setUp(role: RoleName): Promise<{ mock: TestMock; made: Made; login: () => Promise<unknown> }> {
  const mock = createTestMock();
  const { api } = mock;
  // An invite to Aarav Sen: Tanvi Shah enters Mixed doubles 3.0 with him and pays (D-C8: she is not in it yet).
  await mock.player(TANVI);
  const invited = await must(api.entries.create({ tournamentId: 'diwali', categoryId: 'diwali-xd30', answers: { email: 't@example.com', gender: 'F' }, partner: { name: 'Aarav Sen', mobile: AARAV }, wantsPartner: false, team: null, acceptsRules: true }));
  await must(api.payments.pay({ orderId: invited.order?.id ?? '', method: 'upi' }));
  const partnerToken = (await mock.controls.links.partner(invited.entry.id)) ?? '';
  // An order the player owns (a new entry of Aarav Sen), or the team fee of a team the owner owns.
  await mock.player(AARAV);
  const checkout = await must(api.entries.create({ tournamentId: 'diwali', categoryId: 'diwali-xd30', answers: { email: 'a@example.com', gender: 'M' }, partner: { name: 'Riya Kapoor', mobile: mobileOf('rk') }, wantsPartner: false, team: null, acceptsRules: true }));
  let orderId = checkout.order?.id ?? '';
  if (role === 'owner') {
    await mock.organiser();
    const team = await must(api.teams.create({ tournamentId: 'league1', name: 'Salt Lake Seconds', owner: { name: 'Aarav Sen', mobile: AARAV } }));
    await mock.owner(AARAV);
    orderId = (await must(api.payments.createOrder({ entryId: team.entryId }))).id;
  }
  const request = await must(api.auth.requestCode({ channel: 'email', role: 'player', email: 'someone@example.com' }));
  const login = { visitor: () => mock.as(null), player: () => mock.player(AARAV), owner: () => mock.owner(AARAV), referee: () => mock.referee(1), organiser: () => mock.organiser() }[role];
  await login();
  return { mock, made: { requestId: request.id, orderId, partnerToken }, login };
}

describe('the role matrix', () => {
  it('has a row in the doc and a valid input here for every method', () => {
    const inputs = inputsFor('organiser', { requestId: 'code-0001', orderId: 'ord-0001', partnerToken: 'partner-seed-diwali-e089' });
    expect(methods.map((m) => m.id).filter((id) => !matrix.has(id) || !(id in inputs))).toEqual([]);
    expect(methods.filter((m) => !m.spec.input.safeParse(inputs[m.id]).success).map((m) => m.id)).toEqual([]);
    expect(matrix.size).toBe(methods.length);
  });

  it.each(ROLES)('lets a %s call exactly the methods the matrix says', async (role) => {
    const { mock, made, login } = await setUp(role);
    const inputs = inputsFor(role, made);
    const wrong: string[] = [];
    for (const { ns, name, id } of methods) {
      const method = (mock.api as unknown as Record<string, Record<string, (input: unknown) => ReturnType<TestClient['auth']['logout']>>>)[ns]?.[name];
      const code = await codeOf(method?.(inputs[id]) ?? Promise.reject(new Error(`no ${id}`)));
      const isRefused = code === 'forbidden' || code === 'unauthenticated';
      const mayCall = matrix.get(id)?.[ROLES.indexOf(role)] ?? false;
      // Refused for who is asking, with the code for it; allowed means any other answer (the state may still say no).
      const isRight = mayCall ? !isRefused : code === (role === 'visitor' ? 'unauthenticated' : 'forbidden');
      if (!isRight) wrong.push(`${id}: ${code}`);
      // A login or a logout changes who this tab is: become the role again.
      if (ns === 'auth') await login();
    }
    expect(wrong).toEqual([]);
  });
});

describe('row rules: own entries, own team, own court', () => {
  it('a player reaches only their own entries, payments and orders', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.player(TANVI);
    // diwali-e057 is Aarav Sen's entry; pay-0057 is his payment.
    expect(await codeOf(api.entries.get({ entryId: 'diwali-e057' }))).toBe('forbidden');
    expect(await codeOf(api.entries.withdraw({ entryId: 'diwali-e057' }))).toBe('forbidden');
    expect(await codeOf(api.payments.get({ paymentId: 'pay-0057' }))).toBe('forbidden');
    expect(await codeOf(api.payments.getReceipt({ paymentId: 'pay-0057' }))).toBe('forbidden');
    expect(await codeOf(api.payments.createOrder({ entryId: 'diwali-e057' }))).toBe('forbidden');
    expect(await codeOf(api.payments.getRefundQuote({ entryId: 'diwali-e057' }))).toBe('forbidden');
    expect(await codeOf(api.alerts.notify({ kind: 'receipt', paymentId: 'pay-0057', channel: 'whatsapp' }))).toBe('forbidden');
    const mine = await must(api.entries.list({}));
    expect(mine.items.every((e) => e.playerIds.includes('ts' as never))).toBe(true);
    expect(mine.total).toBeGreaterThan(0);
    // The alerts of another person never come out, whatever is asked for.
    expect((await must(api.alerts.list({}))).items.every((a) => a.userId === 'u-ts')).toBe(true);
    // Public reads never carry a mobile.
    expect(JSON.stringify(await must(api.players.get({ playerId: 'as' })))).not.toContain('98300');
    expect((await must(api.teams.get({ teamId: 'team-sls' }))).owner?.mobile).toBeNull();
  });

  it('an owner reaches only their own team, and nothing while the organiser has paused access', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.owner(AARAV);
    expect((await must(api.teams.get({ teamId: 'team-sls' }))).owner?.mobile).toBe(AARAV);
    expect((await must(api.teams.get({ teamId: 'team-ntd' }))).squad.every((m) => m.mobile === null)).toBe(true);
    expect(await codeOf(api.teams.update({ teamId: 'team-ntd', name: 'Ours Now' }))).toBe('forbidden');
    expect(await codeOf(api.teams.getNextTie({ teamId: 'team-ntd' }))).toBe('forbidden');
    expect(await codeOf(api.teams.addSquadPlayer({ teamId: 'team-ntd', name: 'Spy', mobile: '+919876500051', playsIn: 'mens', photoUrl: null }))).toBe('forbidden');
    expect(await codeOf(api.teams.submitLineup({ tieId: 'tie-03', teamId: 'team-ntd', picks: {} }))).toBe('forbidden');
    expect(await codeOf(api.entries.get({ entryId: 'league1-e109' }))).toBe('forbidden');
    expect(await codeOf(api.payments.get({ paymentId: 'pay-0109' }))).toBe('forbidden');
    // An owner cannot move a tie or change its court (proposal §7, §12).
    expect(await codeOf(api.teams.moveTie({ tieId: 'tie-03', startsAt: '2026-09-30T10:00:00.000Z', court: 4 }))).toBe('forbidden');

    await mock.organiser();
    await must(api.teams.setAccess({ teamId: 'team-sls', isAccessOn: false }));
    await mock.as('owner');
    expect((await must(api.auth.getSession()))?.pausedTeamIds).toEqual(['team-sls']);
    expect(await codeOf(api.teams.getNextTie({ teamId: 'team-sls' }))).toBe('access_paused');
    expect(await must(api.teams.listMine())).toEqual([]);
    // SEC-06: a paused owner, an unregistered mobile and an email off the list get the same answer as anyone.
    // Dev Malhotra's only team is paused in the seed: he gets a code, and his session says paused.
    await mock.as(null);
    const paused = await must(api.auth.requestCode({ channel: 'whatsapp', role: 'owner', mobile: mobileOf('dm') }));
    const { code } = await must(api.auth.demoCodeHint({ kind: 'login_code', requestId: paused.id }));
    const devSession = await must(api.auth.verifyCode({ requestId: paused.id, code }));
    expect([devSession.role, devSession.teamIds, devSession.pausedTeamIds.length]).toEqual(['owner', [], 1]);
    await mock.as(null);
    const unknownOwner = await must(api.auth.requestCode({ channel: 'whatsapp', role: 'owner', mobile: TANVI }));
    const intruder = await must(api.auth.requestCode({ channel: 'email', role: 'organiser', email: 'intruder@example.com' }));
    for (const request of [unknownOwner, intruder]) {
      expect(Object.keys(request).sort()).toEqual(Object.keys(paused).sort());
      expect([request.attemptsLeft, request.resendsLeft, request.isNewAccount]).toEqual([paused.attemptsLeft, paused.resendsLeft, false]);
      // Nothing was sent, so no code ever matches.
      expect(await codeOf(api.auth.verifyCode({ requestId: request.id, code: '482913' }))).toBe('code_invalid');
    }
  });

  it('a referee scores only the live match on their own court', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.referee(1);
    const event = { ...rally, at: await mock.controls.clock.now() };
    // m102 is live on Court 2.
    for (const call of [
      api.scoring.getCourt({ court: 2 }),
      api.scoring.claim({ matchId: 'm102', deviceId: 'phone-1' }),
      api.scoring.submit({ matchId: 'm102', deviceId: 'phone-1', events: [{ ...event, clientId: 'phone-1:m102:17', seq: 17 }] }),
      api.scoring.confirm({ matchId: 'm102', deviceId: 'phone-1' }),
      api.scoring.heartbeat({ court: 2, deviceId: 'phone-1', queuedCount: 0 }),
      api.matches.start({ matchId: 'm106', firstServer: 0 }),
      api.matches.start({ matchId: 'm108', firstServer: 0, court: 4 }),
    ]) {
      expect(await codeOf<unknown>(call)).toBe('forbidden');
    }
    expect((await must(api.scoring.submit({ matchId: 'm101', deviceId: 'phone-1', events: [event] }))).eventCount).toBe(56);
    // A new PIN ends the session the old one started.
    await mock.organiser();
    await must(api.setup.setPin({ court: 1, pin: '7392' }));
    await mock.as('referee');
    expect(await must(api.auth.getSession())).toBeNull();
    expect(await codeOf(api.scoring.getCourt({ court: 1 }))).toBe('unauthenticated');
  });

  it('realtime: a channel the caller may not hear delivers nothing and reports forbidden', async () => {
    // Two tabs of one browser: Tanvi Shah's, and the organiser's, which makes the changes.
    const [channel, storage] = [createHub(), createMemoryStorage()];
    const mock = createTestMock({ channel, storage });
    const desk = createTestMock({ channel, storage });
    const { api } = mock;
    await mock.player(TANVI);
    const heard: string[] = [];
    const refused: string[] = [];
    for (const name of ['organiser:today', 'organiser:entries', 'team:team-sls', 'alerts:u-as', 'alerts:u-ts', 'match:m101'] as const) {
      api.realtime.subscribe(name, () => heard.push(name), (error) => refused.push(`${name} ${error.code}`));
    }
    await mock.controls.ready();
    await must(api.alerts.follow({ type: 'match', matchId: 'm101' }));
    // The second tab opens on what the first has saved.
    await mock.controls.flush();
    await desk.organiser();
    await must(desk.api.matches.move({ matchId: 'm110', ...SLOT }));
    await must(desk.api.teams.setAccess({ teamId: 'team-sls', isAccessOn: false }));
    await desk.controls.ticker.step(3);
    expect(refused.sort()).toEqual(['alerts:u-as forbidden', 'organiser:entries forbidden', 'organiser:today forbidden', 'team:team-sls forbidden']);
    // The match she follows scored a game point or a rally: her own alerts and the public match channel, nothing else.
    expect([...new Set(heard)].filter((name) => name !== 'alerts:u-ts')).toEqual(['match:m101']);
    // The organiser's tab hears its own channels.
    expect((await must(api.auth.getSession()))?.role).toBe('player');
    expect((await loginWithCode(desk.api, { channel: 'email', role: 'organiser', email: ORGANISER_EMAIL })).role).toBe('organiser');
  });
});
