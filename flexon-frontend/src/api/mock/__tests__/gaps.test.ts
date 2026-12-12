/**
 * The API gaps the screen builders reported (docs/api-gaps.md): each test is one item, against the mock as
 * row-level security will enforce it.
 */
import { createMemoryStorage } from '../../../storage/memory';

import { AARAV, KABIR, MINUTE, NEW_MOBILE, TANVI, accounts, codeOf, createHub, createTestMock, draft, must, photo, playOut, refusal } from './harness';

const DEVICE = 'ref-phone-1';
const rally = async (mock: ReturnType<typeof createTestMock>, matchId: string, seq: number, extra: Record<string, unknown> = { type: 'rally', winner: 0 }) =>
  mock.api.scoring.submit({ matchId, deviceId: DEVICE, events: [{ ...extra, clientId: `${DEVICE}:${matchId}:${seq}`, seq, at: await mock.controls.clock.now() } as never] });

describe('organiser: operations', () => {
  it('ORG-075: suspends and resumes a live match with score, server and time-outs kept; no tap or confirm meanwhile', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.referee(1);
    await mock.organiser();
    const before = await must(api.matches.get({ matchId: 'm101' }));
    const suspended = await must(api.matches.suspend({ matchId: 'm101', reason: 'Rain' }));
    expect([suspended.status, suspended.suspension?.reason, suspended.score]).toEqual(['suspended', 'Rain', before.score]);
    expect((await must(api.matches.suspend({ matchId: 'm101', reason: 'Rain' }))).suspension?.at).toBe(suspended.suspension?.at);
    // The court stays taken and the board shows the match where it stopped.
    expect((await must(api.organiser.getDayBoard({}))).courts[0]?.match?.status).toBe('suspended');
    await mock.as('referee');
    expect((await must(api.scoring.getCourt({ court: 1 }))).current?.status).toBe('suspended');
    expect(await refusal(rally(mock, 'm101', 55))).toMatchObject({ code: 'invalid_state', params: { reason: 'suspended' } });
    expect(await codeOf(api.scoring.confirm({ matchId: 'm101', deviceId: DEVICE }))).toBe('invalid_state');
    expect(await codeOf(api.matches.resume({ matchId: 'm101' }))).toBe('forbidden');
    await mock.as('organiser');
    const resumed = await must(api.matches.resume({ matchId: 'm101' }));
    expect([resumed.status, resumed.suspension, resumed.score.server, resumed.score.timeoutsLeft]).toEqual(['live', null, before.score.server, before.score.timeoutsLeft]);
    expect((await must(api.audit.list({ matchId: 'm101' }))).items.slice(0, 2).map((a) => [a.action, a.reason])).toEqual([['match_resume', 'Rain'], ['match_suspend', 'Rain']]);
    await mock.as('referee');
    expect((await must(rally(mock, 'm101', 55))).eventCount).toBe(56);
  });

  it('ORG-066: extending a called match moves both forfeit offers, and the extension is logged', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    await mock.organiser();
    await controls.clock.setVenueTime('12:30');
    await must(api.matches.call({ matchId: 'm104' }));
    await controls.clock.advance(10 * MINUTE);
    expect((await must(api.matches.get({ matchId: 'm104' }))).forfeit?.available).toBe('game_forfeit');
    const extended = await must(api.matches.extendCall({ matchId: 'm104', extendedMinutes: 5, reason: 'Stuck in traffic' }));
    expect([extended.callExtendedMinutes, extended.forfeit?.available]).toEqual([5, 'none']);
    expect(await codeOf(api.matches.awardGameForfeit({ matchId: 'm104', side: 1, reason: 'Not here' }))).toBe('invalid_state');
    await controls.clock.advance(5 * MINUTE);
    expect((await must(api.matches.get({ matchId: 'm104' }))).forfeit?.available).toBe('game_forfeit');
    expect((await must(api.audit.list({ matchId: 'm104', action: 'call_extend' }))).items[0]?.reason).toBe('Stuck in traffic');
    expect(await codeOf(api.matches.extendCall({ matchId: 'm110', extendedMinutes: 5 }))).toBe('invalid_state');
  });

  it('ORG-070: checks entries in for today, shows it on the match, and logs taking it back', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    const today = (await must(api.system.now())).venueDate;
    const list = await must(api.entries.list({ tournamentId: 'kol26', matchDay: today, limit: 100 }));
    expect(list.items.map((e) => e.id)).toEqual(expect.arrayContaining(['kol26-e026', 'kol26-e028']));
    await must(api.entries.checkIn({ entryId: 'kol26-e026', isPresent: true }));
    expect((await must(api.matches.get({ matchId: 'm104' }))).checkIn).toEqual([false, true]);
    await must(api.entries.checkIn({ entryId: 'kol26-e028', isPresent: true }));
    const ready = await must(api.matches.get({ matchId: 'm104' }));
    // Check-in changes no result and starts no clock.
    expect([ready.checkIn, ready.status, ready.calledAt]).toEqual([[true, true], 'scheduled', null]);
    expect((await must(api.entries.checkIn({ entryId: 'kol26-e026', isPresent: false }))).isCheckedIn).toBe(false);
    expect((await must(api.audit.list({ entryId: 'kol26-e026', action: 'check_in' }))).items.map((a) => a.after)).toEqual([{ isPresent: false }, { isPresent: true }]);
    // The next day it reads not here again.
    await mock.controls.clock.advance(24 * 60 * MINUTE);
    expect((await must(api.matches.get({ matchId: 'm104' }))).checkIn).toEqual([false, false]);
  });

  it('approves a lineup, refuses an incomplete one, and marks a lineup incomplete when a picked player leaves (ORG-036 step 5)', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    await mock.owner(AARAV);
    await controls.clock.setVenueTime('14:41:18');
    await must(api.teams.submitLineup({ tieId: 'tie-03', teamId: 'team-sls', picks: { md: ['as', 'km'], wd: ['ab', 'ir'], xd: ['nb', 'kp'] } }));
    await mock.organiser();
    const approved = await must(api.teams.approveLineup({ tieId: 'tie-03', teamId: 'team-sls' }));
    expect(approved.approvedAt).toBe(await controls.clock.now());
    expect((await must(api.entries.listReviews({}))).items.some((i) => i.kind === 'lineup' && i.tieId === 'tie-03')).toBe(false);
    await must(api.teams.addSquadPlayer({ teamId: 'team-sls', name: 'Rishi Kar', mobile: '+919876500041', playsIn: 'mens', photoUrl: null }));
    await must(api.teams.removeSquadPlayer({ teamId: 'team-sls', playerId: 'kp' }));
    const lineup = await must(api.teams.getLineup({ tieId: 'tie-03', teamId: 'team-sls' }));
    expect([lineup?.clearedMatchIds, lineup?.approvedAt]).toEqual([['xd'], null]);
    expect(await refusal(api.teams.approveLineup({ tieId: 'tie-03', teamId: 'team-sls' }))).toMatchObject({ code: 'lineup_invalid', params: { reason: 'player_removed' } });
    await mock.as('owner');
    const alerts = await must(api.alerts.list({ audience: 'owner' }));
    expect(alerts.items[0]?.body).toEqual({ kind: 'lineup_incomplete', tieId: 'tie-03', reason: 'player_removed' });
  });

  it('marks enquiries read, so only new ones are counted', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await must(api.enquiries.create({ clientId: 'enquiry-0001', name: 'Rina Shah', mobile: NEW_MOBILE, email: 'rina@example.com', message: 'A court for our club, please.', pillar: 'builds' }));
    await mock.organiser();
    const [enquiry] = (await must(api.enquiries.list({ isNew: true }))).items;
    expect(enquiry?.isNew).toBe(true);
    expect(await must(api.enquiries.markRead({ enquiryIds: [enquiry?.id ?? ''] }))).toEqual({ newCount: 0 });
    expect((await must(api.enquiries.list({ isNew: true }))).total).toBe(0);
  });

  it('shows the seed referees online with the ticker off', async () => {
    const mock = createTestMock();
    await mock.controls.ticker.disable();
    await mock.organiser();
    await mock.controls.clock.advance(10 * MINUTE);
    expect((await must(mock.api.organiser.getDayBoard({}))).courts.map((c) => c.referee.state)).toEqual(['online', 'online', 'online', 'never']);
  });
});

describe('organiser: tournament creator', () => {
  it('ORG-074: previews and sends an announcement to entered players and followers, as an alert only', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    const outbox = (await must(api.alerts.listOutbox({}))).total;
    const input = { tournamentId: 'kol26', categoryIds: ['kol26-md'], message: 'Play resumes at 2:00 PM after the rain' };
    const { recipientCount } = await must(api.tournaments.previewAnnouncement(input));
    expect(recipientCount).toBeGreaterThan(20);
    expect(await must(api.tournaments.announce(input))).toEqual({ recipientCount, isSent: true });
    expect((await must(api.alerts.listOutbox({}))).total).toBe(outbox);
    expect((await must(api.audit.list({ action: 'announcement' }))).items[0]?.after).toMatchObject({ message: input.message, recipientCount });
    expect(await codeOf(api.tournaments.announce({ ...input, message: '   ' }))).toBe('validation');
    await mock.player(AARAV);
    expect((await must(api.alerts.list({}))).items[0]?.body).toEqual({ kind: 'announcement', message: input.message });
  });

  it('ORG-076: new dates alert everyone entered and every follower; venue changes are in the history', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    const moved = await must(api.tournaments.update({ tournamentId: 'diwali', patch: { startsOn: '2026-11-14', endsOn: '2026-11-15', venueName: 'Flexon Arena, New Town' } }));
    expect([moved.startsOn, moved.venue.name]).toEqual(['2026-11-14', 'Flexon Arena, New Town']);
    const [edit] = (await must(api.audit.list({ tournamentId: 'diwali', action: 'tournament_edit' }))).items;
    expect([edit?.before, edit?.after]).toMatchObject([{ venueName: 'Flexon Arena, Salt Lake' }, { venueName: 'Flexon Arena, New Town', startsOn: '2026-11-14' }]);
    await mock.player(AARAV);
    expect((await must(api.alerts.list({}))).items[0]?.body).toMatchObject({ kind: 'tournament_dates', to: { startsOn: '2026-11-14', endsOn: '2026-11-15' } });
  });

  it('ORG-077: checks the rating ceiling, the age group and the gender; a desk exception is logged', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    const categories = (await must(api.tournaments.get({ tournamentId: 'diwali' }))).categories;
    await must(api.tournaments.saveCategories({ tournamentId: 'diwali', categories: categories.map(({ id, name, discipline, eligibility, maxEntries, feePaise, feeUnit, isOffered, rules }) => ({ id, name, discipline, eligibility, maxEntries, feePaise, feeUnit, isOffered, rules, ...(id === 'diwali-md35' ? { ratingCeiling: 2.5 } : {}), ...(id === 'diwali-xdo' ? { ageGroup: { minAge: 60, maxAge: null } } : {}) })) }));
    await mock.player(AARAV);
    const seen = (await must(api.tournaments.get({ tournamentId: 'diwali' }))).categories;
    expect(seen.find((c) => c.id === 'diwali-md35')?.ineligibleReason).toBe('rating_above_ceiling');
    await mock.organiser();
    // New players start at 3.00, above the 2.50 ceiling.
    await accounts(api, [['Om Rai', '+919876500081'], ['Dev Rai', '+919876500082']]);
    const desk = { tournamentId: 'diwali', categoryId: 'diwali-md35', players: [{ name: 'Om Rai', mobile: '+919876500081' }, { name: 'Dev Rai', mobile: '+919876500082' }], teamName: null, isPaidAtDesk: false };
    expect(await refusal(api.entries.addAtDesk(desk))).toMatchObject({ code: 'not_eligible', params: { reason: 'rating_above_ceiling' } });
    const taken = await must(api.entries.addAtDesk({ ...desk, allowException: true }));
    expect((await must(api.audit.list({ entryId: taken.id, action: 'entry_add' }))).items[0]?.reason).toBe('Eligibility exception: rating_above_ceiling');
    // A mixed category refuses two men.
    expect(await refusal(api.entries.addAtDesk({ ...desk, categoryId: 'diwali-xd30' }))).toMatchObject({ code: 'not_eligible', params: { reason: 'mixed_needs_man_and_woman' } });
  });

  it('format: third place and rest are defaults the draw and the schedule take; rest is 0 to 60 minutes', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    const base = draft().format;
    expect(await codeOf(api.tournaments.create(draft({ format: { ...base, minRestMinutes: 61 } })))).toBe('validation');
    const cup = await must(api.tournaments.create(draft({ format: { ...base, stage: 'ko', thirdPlace: 'match', minRestMinutes: 20 } })));
    const category = cup.categories[0]?.id ?? '';
    const pairs = [['Om Rai', '+919876500011', 'Dev Rai', '+919876500012'], ['Jai Sethi', '+919876500013', 'Ravi Sethi', '+919876500014'], ['Ali Khan', '+919876500015', 'Zain Khan', '+919876500016'], ['Bo Das', '+919876500017', 'Cy Das', '+919876500018']];
    await accounts(api, pairs.flatMap(([a, am, b, bm]) => [[a ?? '', am ?? ''], [b ?? '', bm ?? '']] as const));
    for (const [a, am, b, bm] of pairs) await must(api.entries.addAtDesk({ tournamentId: cup.id, categoryId: category, players: [{ name: a ?? '', mobile: am ?? '' }, { name: b ?? '', mobile: bm ?? '' }], teamName: null, isPaidAtDesk: true }));
    await must(api.tournaments.setEntriesClosed({ tournamentId: cup.id, isClosed: true }));
    expect((await must(api.draw.generate({ categoryId: category, groupCount: 1, qualifiersPerGroup: 1 }))).thirdPlace).toBe('match');
    await must(api.draw.confirm({ categoryId: category }));
    expect((await must(api.schedule.build({ tournamentId: cup.id, firstMatchTime: '09:00', matchMinutes: 30 }))).minRestMinutes).toBe(20);
  });

  it('ORG-068 step 3: golden point set in the wizard reaches the public read of the category rules', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    const rules = { target: 11, winBy: 2, bestOf: 3, format: 'doubles' as const, scoring: 'sideout' as const, timeoutsPerGame: 2, timeoutSeconds: 60, goldenPointAt: 10 };
    const cup = await must(api.tournaments.create(draft({ categories: [{ name: 'Open doubles', discipline: 'doubles', eligibility: 'open', maxEntries: 8, feePaise: 0, feeUnit: 'pair', rules }] })));
    await mock.as(null);
    expect((await must(api.tournaments.get({ tournamentId: cup.id }))).categories[0]?.rules.goldenPointAt).toBe(10);
  });

  it('ORG-071: a seeding change is logged, shows on the entries, and is refused once the draw is confirmed', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    await must(api.tournaments.setEntriesClosed({ tournamentId: 'diwali', isClosed: true }));
    const entered = (await must(api.entries.list({ categoryId: 'diwali-md35', status: 'confirmed', limit: 100 }))).items.map((e) => e.id).slice(0, 3);
    await must(api.draw.setSeeds({ categoryId: 'diwali-md35', entryIds: [...entered].reverse() }));
    expect((await must(api.entries.get({ entryId: entered[2] ?? '' }))).seed).toBe(1);
    const [logged] = (await must(api.audit.list({ tournamentId: 'diwali', action: 'draw_edit' }))).items;
    expect([logged?.actor.name, logged?.after]).toEqual(['S. Mukherjee', { category: "Men's doubles 3.5", seeds: [...entered].reverse() }]);
    await must(api.draw.generate({ categoryId: 'diwali-md35', groupCount: 1, qualifiersPerGroup: 2 }));
    await must(api.draw.confirm({ categoryId: 'diwali-md35' }));
    expect(await codeOf(api.draw.setSeeds({ categoryId: 'diwali-md35', entryIds: entered }))).toBe('invalid_state');
  });

  it('ORG-054: a new league shows its playoffs on the public Bracket tab once its ties exist', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    const league = await must(
      api.tournaments.create(
        draft({
          clientId: 'wizard-league',
          name: 'Winter League',
          type: 'league',
          format: { stage: 'rr_playoffs', groupCount: 1, qualifiersPerGroup: 4, matchMinutes: 30, pointsPerWin: 2, firstMatchTime: '17:00', walkoverAfterMinutes: 10 },
          league: { teamCount: 4, squadMin: 2, squadMax: 6, tieMatches: [{ id: 'md', category: 'mens', players: 2, name: "Men's doubles" }], lineupWindowMinutes: 30, playoffTeamCount: 4 },
          categories: [{ name: 'Team league', discipline: 'team', eligibility: 'open', maxEntries: 4, feePaise: 0, feeUnit: 'team' }],
        }),
      ),
    );
    expect(league.categories[0]?.hasDraw).toBe(false);
    for (const name of ['Garia Giants', 'Lake Town Lobs', 'Behala Blazers', 'Dum Dum Drops']) await must(api.teams.create({ tournamentId: league.id, name, owner: null }));
    await must(api.tournaments.setEntriesClosed({ tournamentId: league.id, isClosed: true }));
    await must(api.teams.generateTies({ tournamentId: league.id }));
    await mock.as(null);
    expect((await must(api.tournaments.get({ tournamentId: league.id }))).categories[0]?.hasDraw).toBe(true);
  });
});

describe('organiser: running tabs', () => {
  it('ORG-064: lists, edits and changes the mobile of a player, logged; others are refused, and a taken mobile is a conflict', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    await mock.player(TANVI);
    expect(await codeOf(api.players.listAll({}))).toBe('forbidden');
    await mock.organiser();
    const found = await must(api.players.listAll({ query: '98300 12345' }));
    expect(found.items.map((p) => [p.player.name, p.contact.mobile])).toEqual([['Aarav Sen', AARAV]]);
    expect((await must(api.players.update({ playerId: 'as', patch: { area: 'New Town' } }))).player.area).toBe('New Town');
    const [edit] = (await must(api.audit.list({ action: 'player_edit' }))).items;
    expect([edit?.before, edit?.after, edit?.actor.name]).toEqual([{ area: 'Salt Lake' }, { area: 'New Town' }, 'S. Mukherjee']);
    expect(await codeOf(api.players.changeMobile({ playerId: 'ts', mobile: AARAV, reason: 'Typo' }))).toBe('conflict');
    expect((await must(api.players.changeMobile({ playerId: 'ts', mobile: '+919876500099', reason: 'New phone' }))).contact.mobile).toBe('+919876500099');
    // Her session ended with the old number; the new one logs in to the same profile.
    expect(await controls.session.call('player', 'auth.getSession')).toEqual({ ok: true, data: null });
    expect((await mock.player('+919876500099')).playerId).toBe('ts');
  });

  it('ORG-064: an organiser leaves a player out of public lists and back; the profile stays and a player cannot hide', async () => {
    const mock = createTestMock();
    const { api } = mock;
    const names = async () => (await must(api.players.list({ limit: 100 }))).items.map((p) => p.id);
    expect(await names()).toContain('as');
    await mock.player(AARAV);
    // A player's own profile edit has no such field: it is dropped, and they stay listed.
    await must(api.players.updateMe({ isHidden: true } as never));
    expect(await names()).toContain('as');
    await mock.organiser();
    const hidden = await must(api.players.update({ playerId: 'as', patch: { isHidden: true } }));
    expect(hidden.contact.isHidden).toBe(true);
    expect(await names()).not.toContain('as');
    expect((await must(api.players.list({ query: 'Aarav' }))).items).toEqual([]);
    expect((await must(api.players.get({ playerId: 'as' }))).name).toBe('Aarav Sen');
    expect((await must(api.players.listAll({ query: 'Aarav' }))).items[0]?.contact.isHidden).toBe(true);
    const [edit] = (await must(api.audit.list({ action: 'player_edit' }))).items;
    expect([edit?.before, edit?.after]).toEqual([{ isHidden: null }, { isHidden: true }]);
    await must(api.players.update({ playerId: 'as', patch: { isHidden: false } }));
    expect(await names()).toContain('as');
  });

  it('teams by owner: the teams a player owns, found by account or registered mobile', async () => {
    const mock = createTestMock();
    await mock.organiser();
    expect((await must(mock.api.teams.listOwnedBy({ playerId: 'as' }))).map((t) => t.id)).toEqual(['team-sls']);
    expect(await must(mock.api.teams.listOwnedBy({ playerId: 'ts' }))).toEqual([]);
  });

  it('ORG-029: desk entries send a confirmation to each player and honour "close when full"', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    const before = (await must(api.alerts.listOutbox({ limit: 100 }))).total;
    await accounts(api, [['Rohit Verma', '+919876511111'], ['Nisha Verma', '+919876522222', 'F'], ['Om Rai', '+919876500071'], ['Ila Rai', '+919876500072', 'F']]);
    await must(api.entries.addAtDesk({ tournamentId: 'diwali', categoryId: 'diwali-xd30', players: [{ name: 'Rohit Verma', mobile: '+919876511111' }, { name: 'Nisha Verma', mobile: '+919876522222' }], teamName: null, isPaidAtDesk: true, allowException: true }));
    const sent = (await must(api.alerts.listOutbox({ limit: 100 }))).items.slice(0, (await must(api.alerts.listOutbox({ limit: 100 }))).total - before);
    expect(sent.filter((m) => m.kind === 'entry_confirmation').map((m) => m.sentTo).sort()).toEqual(['+91 •••••• 1111', '+91 •••••• 2222']);
    const form = await must(api.tournaments.getForm({ tournamentId: 'diwali' }));
    await must(api.tournaments.updateForm({ tournamentId: 'diwali', form: { ...form, controls: { ...form.controls, whenFull: 'close' } } }));
    const categories = (await must(api.tournaments.get({ tournamentId: 'diwali' }))).categories;
    const full = categories.find((c) => c.places.isFull) ?? categories[0];
    await must(api.tournaments.saveCategories({ tournamentId: 'diwali', categories: categories.map(({ id, name, discipline, eligibility, maxEntries, feePaise, feeUnit, isOffered, rules, places }) => ({ id, name, discipline, eligibility, maxEntries: id === full?.id ? Math.max(1, places.taken) : maxEntries, feePaise, feeUnit, isOffered, rules })) }));
    const desk = { tournamentId: 'diwali', categoryId: full?.id ?? '', players: [{ name: 'Om Rai', mobile: '+919876500071' }, { name: 'Ila Rai', mobile: '+919876500072' }], teamName: null, isPaidAtDesk: true, allowException: true };
    expect(await codeOf(api.entries.addAtDesk(desk))).toBe('category_full');
  });

  it('ORG-067: withdrawing an entry in play withdraws its remaining matches and takes it out of the table', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.referee(1);
    expect(await codeOf(api.entries.edit({ entryId: 'kol26-e026', status: 'withdrawn', reason: 'Injury' }))).toBe('forbidden');
    await mock.organiser();
    expect(await codeOf(api.entries.edit({ entryId: 'kol26-e026', status: 'withdrawn' }))).toBe('validation');
    await must(api.entries.edit({ entryId: 'kol26-e026', status: 'withdrawn', reason: 'Injury' }));
    const m104 = await must(api.matches.get({ matchId: 'm104' }));
    expect([m104.status, m104.result?.outcome, m104.result?.winner]).toEqual(['completed', 'withdrawn', 0]);
    expect(await codeOf(api.matches.start({ matchId: 'm104', firstServer: 0 }))).toBe('invalid_state');
    expect((await must(api.organiser.getDayBoard({}))).upNext.some((m) => m.id === 'm104')).toBe(false);
    const rows = (await must(api.draw.getStandings({ categoryId: m104.categoryId }))).groups.flatMap((g) => g.rows);
    expect(rows.find((r) => r.id === 'kol26-e026')).toMatchObject({ removed: true, qualifies: false });
  });
});

describe('team owner', () => {
  it('OWN-016: the receipt names the team and the owner as registered; a new owner is named as registered', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.owner(AARAV);
    const fee = (await must(api.payments.list({}))).items.find((p) => p.entryId === 'league1-e108');
    const receipt = await must(api.payments.getReceipt({ paymentId: fee?.id ?? '' }));
    expect([receipt.teamName, receipt.paidByName]).toEqual(['Salt Lake Smashers', 'Aarav Sen']);
    await mock.organiser();
    const team = await must(api.teams.create({ tournamentId: 'league1', name: 'Behala Bangers', owner: { name: 'Nita Roy', mobile: '+919876500021' } }));
    expect(team.owner?.name).toBe('Nita Roy');
    expect((await mock.owner('+919876500021')).displayName).toBe('Nita Roy');
  });

  it('the moved-tie alert reaches the owner in the owner view and on alerts:{userId}', async () => {
    const [channel, storage] = [createHub(), createMemoryStorage()];
    const owner = createTestMock({ channel, storage });
    await owner.owner(AARAV);
    await owner.controls.flush();
    const desk = createTestMock({ channel, storage });
    const heard: string[] = [];
    owner.api.realtime.subscribe('alerts:u-as', (event) => heard.push(event.type === 'alert' ? `${event.alert.audience}:${event.alert.body.kind}` : event.type));
    await desk.organiser();
    await must(desk.api.teams.moveTie({ tieId: 'tie-03', startsAt: '2026-09-30T13:00:00.000Z', court: 2 }));
    await owner.as('owner');
    expect((await must(owner.api.alerts.list({ audience: 'owner' }))).items[0]?.body.kind).toBe('tie_moved');
    expect(heard).toContain('owner:tie_moved');
  });

  it('a tie move alerts its followers and players too, and an owner who also follows hears it once per view (state machine 2, Move)', async () => {
    const mock = createTestMock();
    const { api } = mock;
    // The clock is frozen: this move's alerts are the ones made now (the seed has an older tie_moved alert).
    const now = await mock.controls.clock.now();
    const moves = async (audience: 'player' | 'owner') => (await must(api.alerts.list({ audience, limit: 100 }))).items.filter((a) => a.body.kind === 'tie_moved' && a.body.tieId === 'tie-03' && a.createdAt === now);
    // Tanvi follows the league; Aarav owns Salt Lake Smashers and follows the league as well.
    await mock.player(TANVI);
    await must(api.alerts.follow({ type: 'tournament', tournamentId: 'league1', categories: 'all' }));
    await mock.player(AARAV);
    await must(api.alerts.follow({ type: 'tournament', tournamentId: 'league1', categories: 'all' }));
    await mock.owner(AARAV);
    await mock.organiser();
    await must(api.teams.moveTie({ tieId: 'tie-03', startsAt: '2026-09-30T13:00:00.000Z', court: 2 }));

    await mock.player(TANVI);
    expect((await moves('player')).map((a) => a.body)).toEqual([expect.objectContaining({ kind: 'tie_moved', to: { startsAt: '2026-09-30T13:00:00.000Z', court: 2 } })]);
    await mock.as('owner');
    expect(await moves('owner')).toHaveLength(1);
    // The same person as a follower: one alert in the Play view too, and only one.
    await mock.player(AARAV);
    expect(await moves('player')).toHaveLength(1);
    // Kabir owns New Town Dinks and is in the Smashers' squad: one alert in each view.
    await mock.owner(KABIR);
    expect(await moves('owner')).toHaveLength(1);
    await mock.player(KABIR);
    expect(await moves('player')).toHaveLength(1);
  });
});

describe('play', () => {
  it('reads the server clock, champions with player refs, newest first, and the tournament status on an entry', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    expect(await must(api.system.now())).toEqual({ now: await controls.clock.now(), venueDate: '2026-09-30', timeZone: 'Asia/Kolkata' });
    const past = (await must(api.tournaments.list({ status: 'completed' }))).items.find((t) => t.champions.length > 0);
    expect(past?.champions[0]?.players.map((p) => p.name).every((name) => name.length > 2)).toBe(true);
    const done = (await must(api.matches.list({ tournamentId: 'kol26', status: 'completed', sort: 'newest', limit: 50 }))).items.map((m) => Date.parse(m.completedAt ?? ''));
    expect(done).toEqual([...done].sort((a, b) => b - a));
    await mock.player(AARAV);
    const mine = await must(api.entries.get({ entryId: 'diwali-e057' }));
    expect([mine.tournamentStatus, mine.mobiles.every((m) => m === null)]).toEqual(['upcoming', true]);
    await mock.organiser();
    expect((await must(api.entries.get({ entryId: 'diwali-e057' }))).mobiles[0]).toBe(AARAV);
  });

  it('alerts.follow with set makes the follow exactly the categories given', async () => {
    const mock = createTestMock();
    await mock.player(TANVI);
    await must(mock.api.alerts.follow({ type: 'tournament', tournamentId: 'kol26', categories: ['kol26-md', 'kol26-wd'] }));
    const narrowed = await must(mock.api.alerts.follow({ type: 'tournament', tournamentId: 'kol26', categories: ['kol26-wd'], mode: 'set' }));
    expect(narrowed.follows.tournaments.find((t) => t.tournamentId === 'kol26')?.categories).toEqual(['kol26-wd']);
  });

  it('a new mobile is told it is new, so the name is asked before the code', async () => {
    const mock = createTestMock();
    expect((await must(mock.api.auth.requestCode({ channel: 'whatsapp', mobile: NEW_MOBILE }))).isNewAccount).toBe(true);
    expect((await must(mock.api.auth.requestCode({ channel: 'whatsapp', mobile: AARAV }))).isNewAccount).toBe(false);
    expect((await mock.player('+919876500091', 'Rina Shah')).displayName).toBe('Rina Shah');
  });

  it('PLAY-032 step 5: an entry waiting for the partner sends an entry-received message, a receipt and the partner link', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.player(AARAV);
    const made = await must(api.entries.create({ tournamentId: 'diwali', categoryId: 'diwali-xd30', answers: { email: 'a@example.com', gender: 'M' }, partner: { name: 'Tanvi Shah', mobile: TANVI }, wantsPartner: false, team: null, acceptsRules: true }));
    await must(api.payments.pay({ orderId: made.order?.id ?? '', method: 'upi' }));
    expect((await must(api.entries.get({ entryId: made.entry.id }))).status).toBe('pending_partner');
    await mock.organiser();
    const sent = (await must(api.alerts.listOutbox({ limit: 10 }))).items.filter((m) => m.entryId === made.entry.id).map((m) => `${m.kind} ${m.sentTo}`);
    expect(sent).toEqual(expect.arrayContaining(['entry_received +91 •••••• 2345', 'receipt +91 •••••• 2345', 'partner_link +91 •••••• 0097']));
  });
});

describe('referee', () => {
  it('D-E26: Undo takes back the last event of any kind, and Undo to accepts any event', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.referee(1);
    await must(rally(mock, 'm101', 55));
    await must(rally(mock, 'm101', 56, { type: 'timeout', side: 1 }));
    const before = await must(api.matches.get({ matchId: 'm101' }));
    const undone = await must(rally(mock, 'm101', 57, { type: 'undo', undoes: `${DEVICE}:m101:56` }));
    // The time-out went, the rally stayed.
    expect([undone.eventCount, undone.score.points]).toEqual([56, before.score.points]);
    expect(await refusal(rally(mock, 'm101', 58, { type: 'undo', undoes: `${DEVICE}:m101:56` }))).toMatchObject({ code: 'invalid_state' });
    await must(rally(mock, 'm101', 58, { type: 'timeout', side: 0 }));
    const preview = await must(api.scoring.describeUndoTo({ matchId: 'm101', from: `${DEVICE}:m101:58` }));
    expect(preview.removedCount).toBe(1);
    expect((await must(rally(mock, 'm101', 59, { type: 'undo_to', from: `${DEVICE}:m101:58` }))).eventCount).toBe(56);
  });

  it('REF-015 step 5: the seed has a category played to 21 with three time-outs a game', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    // Its confirmed draw keeps the Kolkata Open's six steps where they were: only the results are left.
    const progress = (await must(api.tournaments.get({ tournamentId: 'kol26' }))).progress;
    expect([progress.done, progress.next]).toEqual([5, 'results']);
    expect((await must(api.draw.getStandings({ categoryId: 'kol26-md21' }))).groups).toHaveLength(1);
    const match = await must(api.matches.start({ matchId: 'm201', firstServer: 0, court: 4 }));
    expect([match.rules.target, match.rules.timeoutsPerGame, match.score.timeoutsLeft]).toEqual([21, 3, [3, 3]]);
    await playOut(mock, 'm201', 'desk-laptop');
  });
});

describe('the test hook', () => {
  it('calls the API as another role without changing the tab, and flush waits for calls still in flight', async () => {
    const mock = createTestMock();
    const { controls } = mock;
    await mock.organiser();
    await mock.player(AARAV);
    expect(await controls.session.call('referee', 'matches.suspend', { matchId: 'm101', reason: 'Rain' })).toMatchObject({ ok: false, error: { code: 'unauthenticated' } });
    expect(await controls.session.call('player', 'matches.suspend', { matchId: 'm101', reason: 'Rain' })).toMatchObject({ ok: false, error: { code: 'forbidden' } });
    expect((await must(mock.api.auth.getSession()))?.role).toBe('player');
    controls.network.setLatency(30);
    const pending = controls.session.call('organiser', 'matches.suspend', { matchId: 'm101', reason: 'Rain' });
    await controls.flush();
    controls.network.setLatency(0);
    expect((await controls.snapshot.export()).db.matches.find((m) => m.id === 'm101')?.status).toBe('suspended');
    expect((await pending).ok).toBe(true);
  });
});

describe('the last gaps: mobile, partner link, profile photo', () => {
  const codeFor = async (mock: ReturnType<typeof createTestMock>, requestId: string) => (await must(mock.api.auth.demoCodeHint({ kind: 'login_code', requestId }))).code;
  const NEXT_MOBILE = '+919876543219';

  it('PLAY-045 steps 2 to 5: a player changes their own mobile with a code to the new number, and nothing changes without it', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.player(AARAV);
    const entriesBefore = (await must(api.entries.list({}))).total;
    // A number another player has, and the player's own, are refused before any code goes.
    expect(await refusal(api.players.requestMobileChange({ mobile: TANVI }))).toMatchObject({ code: 'conflict', field: 'mobile' });
    expect(await refusal(api.players.requestMobileChange({ mobile: AARAV }))).toMatchObject({ code: 'validation', field: 'mobile' });
    const request = await must(api.players.requestMobileChange({ mobile: NEXT_MOBILE }));
    expect([request.channel, request.sentTo, request.isNewAccount]).toEqual(['whatsapp', '+91 •••••• 3219', false]);
    // A wrong code changes nothing, and counts.
    expect(await refusal(api.players.confirmMobileChange({ requestId: request.id, code: '000000' }))).toMatchObject({ code: 'code_invalid', params: { attemptsLeft: 4 } });
    expect((await must(api.players.getMe())).contact.mobile).toBe(AARAV);
    // The code logs nobody in, and a login request is not a mobile change.
    const code = await codeFor(mock, request.id);
    expect(await codeOf(api.auth.verifyCode({ requestId: request.id, code }))).toBe('not_found');
    expect((await must(api.auth.getSession()))?.playerId).toBe('as');
    const changed = await must(api.players.confirmMobileChange({ requestId: request.id, code }));
    expect([changed.contact.mobile, changed.contact.mobileVerifiedAt !== null, changed.player.isMobileVerified]).toEqual([NEXT_MOBILE, true, true]);
    // Still logged in, with every entry; the team he owns moved with him; both numbers heard of it.
    expect((await must(api.auth.getSession()))?.role).toBe('player');
    expect((await must(api.entries.list({}))).total).toBe(entriesBefore);
    expect(await codeOf(api.players.confirmMobileChange({ requestId: request.id, code }))).toBe('code_expired');
    await mock.organiser();
    expect((await must(api.teams.get({ teamId: 'team-sls' }))).owner?.mobile).toBe(NEXT_MOBILE);
    const sent = (await must(api.alerts.listOutbox({ limit: 5 }))).items.filter((m) => m.kind === 'login_changed').map((m) => m.sentTo);
    expect(sent).toEqual(expect.arrayContaining(['+91 •••••• 2345', '+91 •••••• 3219']));
    expect((await must(api.audit.list({ action: 'player_edit', limit: 1 }))).items[0]?.after).toEqual({ mobile: NEXT_MOBILE });
    // The new number logs in to his account; another player cannot use his request.
    expect((await mock.player(NEXT_MOBILE)).playerId).toBe('as');
    await mock.player(TANVI);
    const mine = await must(api.players.requestMobileChange({ mobile: '+919876543218' }));
    await mock.player(NEXT_MOBILE);
    expect(await codeOf(api.players.confirmMobileChange({ requestId: mine.id, code: await codeFor(mock, mine.id) }))).toBe('not_found');
  });

  it('PLAY-046: the player and the organiser resend a partner link, then wait 10 minutes; not before paying nor after the partner confirmed', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    await mock.player(AARAV);
    const made = await must(api.entries.create({ tournamentId: 'diwali', categoryId: 'diwali-xd30', answers: { email: 'a@example.com', gender: 'M' }, partner: { name: 'Tanvi Shah', mobile: TANVI }, wantsPartner: false, team: null, acceptsRules: true }));
    const ref = { entryId: made.entry.id };
    expect(await codeOf(api.entries.resendPartnerLink(ref))).toBe('invalid_state');
    await must(api.payments.pay({ orderId: made.order?.id ?? '', method: 'upi' }));
    const paid = await must(api.entries.get(ref));
    expect(paid.partnerInvite?.resendAvailableAt).toBeNull();
    const now = Date.parse(await controls.clock.now());
    const resent = await must(api.entries.resendPartnerLink(ref));
    // The hold does not move.
    expect([resent.status, resent.partnerInvite?.resendAvailableAt, resent.partnerInvite?.holdUntil]).toEqual(['pending_partner', new Date(now + 10 * MINUTE).toISOString(), paid.partnerInvite?.holdUntil]);
    expect(await refusal(api.entries.resendPartnerLink(ref))).toMatchObject({ code: 'rate_limited', params: { retryAt: resent.partnerInvite?.resendAvailableAt } });
    // alerts.notify follows the same wait.
    expect(await codeOf(api.alerts.notify({ kind: 'partner_link', entryId: made.entry.id }))).toBe('rate_limited');
    // Not someone else's entry; the organiser may, once the wait is over.
    await mock.player(KABIR);
    expect(await codeOf(api.entries.resendPartnerLink(ref))).toBe('forbidden');
    await controls.clock.advance(10 * MINUTE);
    await mock.organiser();
    await must(api.entries.resendPartnerLink(ref));
    const links = (await must(api.alerts.listOutbox({ limit: 10 }))).items.filter((m) => m.kind === 'partner_link' && m.entryId === made.entry.id);
    expect(links.map((m) => m.sentTo)).toEqual(['+91 •••••• 0097', '+91 •••••• 0097', '+91 •••••• 0097']);
    // Once the partner confirms there is nothing to resend.
    const token = (await controls.links.partner(made.entry.id)) ?? '';
    await mock.player(TANVI);
    await must(api.entries.confirmPartner({ token }));
    await controls.clock.advance(10 * MINUTE);
    await mock.player(AARAV);
    expect(await codeOf(api.entries.resendPartnerLink(ref))).toBe('invalid_state');
  });

  it('PLAY-045: a profile photo by media id, the player for themselves and an organiser for anyone', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.player(AARAV);
    expect(await codeOf(api.media.upload(photo('profile_photo', 'ts')))).toBe('forbidden');
    const face = await must(api.media.upload(photo('profile_photo', 'as')));
    const entryPhoto = await must(api.media.upload(photo('entry_photo', 'as')));
    expect(await refusal(api.players.updateMe({ photoId: entryPhoto.id }))).toMatchObject({ code: 'validation', field: 'photoId' });
    expect(await refusal(api.players.updateMe({ photoId: face.id, photoUrl: null }))).toMatchObject({ code: 'validation', field: 'photoId' });
    expect((await must(api.players.updateMe({ photoId: face.id }))).player.photoUrl).toBe(face.url);
    // Public, as the profile is.
    await mock.as(null);
    expect((await must(api.players.get({ playerId: 'as' }))).photoUrl).toBe(face.url);
    expect((await must(api.media.list({ ownerId: 'as', purpose: 'profile_photo' }))).total).toBe(1);
    // Another player's photo is not theirs to set; an organiser sets one for any player.
    await mock.player(TANVI);
    expect(await refusal(api.players.updateMe({ photoId: face.id }))).toMatchObject({ code: 'validation', field: 'photoId' });
    await mock.organiser();
    const hers = await must(api.media.upload(photo('profile_photo', 'ts')));
    expect((await must(api.players.update({ playerId: 'ts', patch: { photoId: hers.id } }))).player.photoUrl).toBe(hers.url);
    // Removing the photo takes it off the profile; null does too.
    await must(api.media.remove({ mediaId: hers.id }));
    expect((await must(api.players.get({ playerId: 'ts' }))).photoUrl).toBeNull();
    await mock.as('player');
    expect((await must(api.players.updateMe({ photoId: null }))).player.photoUrl).toBeNull();
  });
});
