/**
 * What the mock is besides its methods: the rolling matchday clock (D-04), the seeded live-score ticker, sync
 * between tabs and saved snapshots (D-09), and the switches for latency, offline and server errors.
 */
import type { RealtimeStatus } from '../../../contract';
import type { TabChannel } from '..';
import { createMemoryStorage } from '../../../storage/memory';
import { createClock, createMockApi } from '..';

import { AARAV, MINUTE, NOON, ORGANISER_EMAIL, TANVI, type TestClient, codeOf, createHub, createTabMemory, createTestMock, loginWithCode, must } from './harness';

const LIVE = ['m101', 'm102', 'm103'];

describe('the rolling clock (D-04)', () => {
  it.each(['2026-11-27T02:15:00.000Z', '2027-02-28T19:45:00.000Z', '2028-12-31T18:29:59.000Z'])('makes %s day 3 of the Kolkata Open, with Diwali entries open', async (today) => {
    // No frozen time: the store starts from the device's own date, as it does in the browser.
    const { client, controls } = createMockApi({ clock: createClock(() => Date.parse(today)) });
    const api = client as unknown as TestClient;
    const kolkata = await must(api.tournaments.get({ tournamentId: 'kol26' }));
    expect([kolkata.status, kolkata.day]).toEqual(['live', { number: 3, of: 4 }]);
    const diwali = await must(api.tournaments.get({ tournamentId: 'diwali' }));
    expect([diwali.entryPhase, diwali.action.kind, diwali.places.left]).toEqual(['open', 'enter', 30]);
    // 12:06 PM at the venue on that day, with three matches live.
    expect(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(new Date(await controls.clock.now()))).toBe('12:06');
    expect((await must(api.matches.list({ status: 'live' }))).items.map((m) => m.id)).toEqual(LIVE);
    const board = await must(api.tournaments.list({ status: 'live' }));
    expect(board.items.map((t) => t.id).sort()).toEqual(['kol26', 'league1']);
  });

  it('can be frozen, set, advanced, resumed and reset', async () => {
    let device = Date.parse('2026-11-27T05:00:00.000Z');
    const { controls } = createMockApi({ clock: createClock(() => device) });
    const start = await controls.clock.now();
    device += 5 * MINUTE;
    expect(Date.parse(await controls.clock.now()) - Date.parse(start)).toBe(5 * MINUTE);
    await controls.clock.freeze();
    device += 5 * MINUTE;
    expect(Date.parse(await controls.clock.now()) - Date.parse(start)).toBe(5 * MINUTE);
    await controls.clock.advance(MINUTE);
    await controls.clock.setVenueTime('14:41:18');
    expect((await controls.clock.now()).slice(11, 19)).toBe('09:11:18');
    await controls.clock.set('2026-11-27T10:00:00.000Z');
    await controls.clock.resume();
    device += MINUTE;
    expect(await controls.clock.now()).toBe('2026-11-27T10:01:00.000Z');
    await controls.clock.reset();
    expect(await controls.clock.now()).toBe(start);
  });
});

describe('the live-score ticker', () => {
  const logsOf = async (controls: ReturnType<typeof createTestMock>['controls']) => {
    const { db } = await controls.snapshot.export();
    return LIVE.map((id) => (db.logs[id as keyof typeof db.logs] ?? []).map((e) => (e.type === 'rally' ? e.winner : e.type)).join(''));
  };

  it('gives the same rallies for the same seed, and others for another seed', async () => {
    const [a, b, c] = [createTestMock({ tickerSeed: 7 }), createTestMock({ tickerSeed: 7 }), createTestMock({ tickerSeed: 8 })];
    for (const mock of [a, b, c]) await mock.controls.ticker.step(40);
    expect(await logsOf(a.controls)).toEqual(await logsOf(b.controls));
    expect(await logsOf(a.controls)).not.toEqual(await logsOf(c.controls));
    expect(await a.controls.ticker.state()).toEqual({ isOn: true, isPaused: false, seed: 7, step: 40 });
    // A new seed starts the sequence again.
    await a.controls.ticker.setSeed(8);
    expect((await a.controls.ticker.state()).step).toBe(0);
  });

  it('is off under test unless stepped, and goes through the scoring path when it is', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    const before = await logsOf(controls);
    await controls.clock.advance(10 * MINUTE);
    expect(await logsOf(controls)).toEqual(before);
    const heard: string[] = [];
    api.realtime.subscribe('match:m102', (event) => heard.push(event.type));
    api.realtime.subscribe('tournament:kol26', (event) => heard.push(event.type));
    await controls.ticker.step(6);
    const feed = await must(api.matches.getFeed({ matchId: 'm102', limit: 1 }));
    expect(feed.total).toBeGreaterThan(17);
    // Numbered and keyed like a device's events, so a referee can take the match over where it stands.
    expect(feed.items[0]?.event.clientId).toBe(`tick-m102-${feed.items[0]?.event.seq}`);
    expect(heard).toEqual(expect.arrayContaining(['score', 'match']));
  });

  it('leaves a match alone while a referee holds its scorer, and confirms a match nobody is at', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    await mock.referee(1);
    await must(api.scoring.claim({ matchId: 'm101', deviceId: 'ref-phone-1' }));
    await controls.ticker.step(30);
    expect((await must(api.matches.get({ matchId: 'm101' }))).eventCount).toBe(55);
    expect((await must(api.matches.get({ matchId: 'm102' }))).eventCount).toBeGreaterThan(17);
    // Played to the end, a match is confirmed by its court's referee and the court comes free (C-33).
    await must(api.scoring.release({ matchId: 'm101', deviceId: 'ref-phone-1' }));
    await controls.ticker.step(400);
    const done = await must(api.matches.list({ tournamentId: 'kol26', status: 'live' }));
    expect(done.total).toBe(0);
    const m103 = await must(api.matches.get({ matchId: 'm103' }));
    expect([m103.status, m103.result?.confirmedBy, m103.result?.walkover]).toEqual(['completed', m103.refereeName, false]);
    // The winners moved on, through the same path a referee's confirm takes.
    expect((await must(api.matches.get({ matchId: 'm133' }))).sides[0].entryId).not.toBeNull();
    // Switched off, a step by hand still runs; pause holds only this tab.
    await controls.ticker.disable();
    controls.ticker.pause();
    expect(await controls.ticker.state()).toMatchObject({ isOn: false, isPaused: true });
    controls.ticker.resume();
    await controls.ticker.enable();
    expect(await controls.ticker.state()).toMatchObject({ isOn: true, isPaused: false });
  });
});

describe('tabs and snapshots (D-09)', () => {
  it('shows a referee tab, an organiser tab and a public tab the same store, through a BroadcastChannel', async () => {
    const [channel, storage] = [createHub(), createMemoryStorage()];
    const referee = createTestMock({ channel, storage });
    const organiser = createTestMock({ channel, storage });
    const visitor = createTestMock({ channel, storage });
    await referee.referee(1);
    await referee.controls.flush();
    await organiser.organiser();
    await organiser.controls.flush();
    await visitor.as(null);
    expect(await must(visitor.api.auth.getSession())).toBeNull();
    expect((await must(referee.api.auth.getSession()))?.role).toBe('referee');

    const heard: string[] = [];
    const statuses: RealtimeStatus[] = [];
    visitor.api.realtime.subscribe('match:m101', (event) => heard.push(event.type));
    visitor.api.realtime.onStatus((status) => statuses.push(status));
    organiser.api.realtime.subscribe('organiser:today', (event) => heard.push(`organiser ${event.type}`));

    // The referee scores: the public tab hears it and reads the new score; the organiser's board is told.
    await must(referee.api.scoring.claim({ matchId: 'm101', deviceId: 'ref-phone-1' }));
    const scored = await must(referee.api.scoring.submit({ matchId: 'm101', deviceId: 'ref-phone-1', events: [{ type: 'rally', winner: 0, clientId: 'ref-phone-1:m101:55', seq: 55, at: NOON }] }));
    expect(heard).toEqual(['scorer', 'score']);
    expect((await must(visitor.api.matches.get({ matchId: 'm101' }))).score).toEqual(scored.score);
    // The organiser moves a match: the referee's tab has it.
    await must(organiser.api.matches.move({ matchId: 'm110', scheduledAt: '2026-09-30T12:00:00.000Z', court: 4 }));
    expect((await must(referee.api.matches.get({ matchId: 'm110' }))).court).toBe(4);
    expect(heard).toContain('organiser activity');
    // One clock for every tab.
    await organiser.controls.clock.advance(3 * MINUTE);
    expect(await visitor.controls.clock.now()).toBe(await organiser.controls.clock.now());

    // A reset in one tab is a reset in all: back to the seed, and every subscriber reads again.
    await organiser.controls.reset();
    expect((await must(visitor.api.matches.get({ matchId: 'm101' }))).eventCount).toBe(55);
    expect((await must(visitor.api.matches.get({ matchId: 'm110' }))).court).toBe(3);
    expect(statuses).toEqual(['connected', 'reconnecting', 'connected']);
    expect(await must(referee.api.auth.getSession())).toBeNull();
  });

  it('keeps the store through a reload, and starts again on the next matchday', async () => {
    // Nobody has logged in: the reload still finds the store (a part of it holds null then).
    const visited = createMemoryStorage();
    const visitor = createTestMock({ storage: visited });
    await visitor.controls.ticker.step(5);
    await visitor.controls.flush();
    const back = createTestMock({ storage: visited });
    expect(await back.controls.ticker.state()).toMatchObject({ step: 5 });
    expect((await back.controls.snapshot.export()).db.logs).toEqual((await visitor.controls.snapshot.export()).db.logs);

    const storage = createMemoryStorage();
    const tab = createTabMemory();
    const first = createTestMock({ storage, tabMemory: tab });
    await first.player(AARAV);
    await must(first.api.alerts.follow({ type: 'match', matchId: 'm107' }));
    await first.controls.clock.advance(7 * MINUTE);
    await first.controls.flush();

    // The page reloads: the same storage and the same tab, a new adapter.
    const reloaded = createTestMock({ storage, tabMemory: tab });
    expect((await must(reloaded.api.auth.getSession()))?.displayName).toBe('Aarav Sen');
    expect((await must(reloaded.api.alerts.getFollows())).matchIds).toEqual(['m107']);
    // A new tab on the same store starts with nobody logged in.
    expect(await must(createTestMock({ storage }).api.auth.getSession())).toBeNull();
    // Nothing is fetched or opened before the first call (static export: no storage access while rendering).
    const untouched = createMemoryStorage();
    const spy = jest.spyOn(untouched, 'get');
    createTestMock({ storage: untouched });
    expect(spy).not.toHaveBeenCalled();

    // Opened the next day, the saved store is yesterday's tournament: the matchday rolls and the seed returns.
    const tomorrow = createTestMock({ storage, tabMemory: tab, frozenAt: '2026-10-01T06:40:00.000Z' });
    expect(await must(tomorrow.api.auth.getSession())).toBeNull();
    expect((await must(tomorrow.api.tournaments.get({ tournamentId: 'kol26' }))).day).toEqual({ number: 3, of: 4 });
  });

  it('keeps a session per tab: a login or logout in one tab never changes another, and each reload keeps its own', async () => {
    const [hub, storage] = [createHub(), createMemoryStorage()];
    const memories = { organiser: createTabMemory(), referee: createTabMemory(), owner: createTabMemory(), player: createTabMemory() };
    const open = (tab: keyof typeof memories) => createTestMock({ channel: hub, storage, tabMemory: memories[tab] });
    const tabs = { organiser: open('organiser'), referee: open('referee'), owner: open('owner'), player: open('player') };
    const roles = async () => Promise.all(Object.values(tabs).map(async (tab) => (await must(tab.api.auth.getSession()))?.role ?? null));
    // A new tab starts with nobody logged in, whoever logged in elsewhere.
    await tabs.organiser.organiser();
    expect(await roles()).toEqual(['organiser', null, null, null]);
    await tabs.referee.referee(1);
    await tabs.owner.owner(AARAV);
    await tabs.player.player(TANVI);
    expect(await roles()).toEqual(['organiser', 'referee', 'owner', 'player']);
    expect((await must(tabs.player.api.auth.getSession()))?.displayName).toBe('Tanvi Shah');
    await Promise.all(Object.values(tabs).map((tab) => tab.controls.flush()));

    // Every tab reloads: the same storage and its own memory.
    for (const tab of Object.keys(tabs) as (keyof typeof tabs)[]) tabs[tab] = open(tab);
    expect(await roles()).toEqual(['organiser', 'referee', 'owner', 'player']);

    // Another player logs in in a fifth tab, and the referee logs out: the other tabs keep theirs.
    const fifth = createTestMock({ channel: hub, storage, tabMemory: createTabMemory() });
    await fifth.player(AARAV);
    await must(tabs.referee.api.auth.logout());
    expect(await roles()).toEqual(['organiser', null, 'owner', 'player']);
    expect((await must(tabs.player.api.auth.getSession()))?.displayName).toBe('Tanvi Shah');
    expect((await must(fifth.api.auth.getSession()))?.displayName).toBe('Aarav Sen');
  });

  it('never lets a tab that had not heard of another tab’s login write over it (each session is its own cell)', async () => {
    // A channel that holds messages until told: two tabs log in at the same moment, each before hearing the other.
    const ports: { port: TabChannel; held: unknown[] }[] = [];
    const held = (): TabChannel => {
      const entry = { held: [] as unknown[], port: { onmessage: null, close: () => undefined } as unknown as TabChannel };
      entry.port.postMessage = (message) => ports.forEach((other) => other !== entry && other.held.push(JSON.parse(JSON.stringify(message))));
      ports.push(entry);
      return entry.port;
    };
    const deliver = () => ports.forEach((entry) => entry.held.splice(0).forEach((data) => entry.port.onmessage?.({ data })));
    const storage = createMemoryStorage();
    const [orgTab, refTab] = [createTabMemory(), createTabMemory()];
    const organiser = createTestMock({ channel: held, storage, tabMemory: orgTab });
    const referee = createTestMock({ channel: held, storage, tabMemory: refTab });
    await Promise.all([organiser.controls.ready(), referee.controls.ready()]);
    deliver();
    await organiser.organiser();
    await referee.referee(1);
    deliver();
    expect((await must(organiser.api.auth.getSession()))?.role).toBe('organiser');
    expect((await must(referee.api.auth.getSession()))?.role).toBe('referee');
    expect(Object.keys((await referee.controls.snapshot.export()).db.sessions)).toHaveLength(2);
    // What was saved holds both: a reload of either tab keeps its session.
    await Promise.all([organiser.controls.flush(), referee.controls.flush()]);
    expect((await must(createTestMock({ storage, tabMemory: orgTab }).api.auth.getSession()))?.role).toBe('organiser');
    expect((await must(createTestMock({ storage, tabMemory: refTab }).api.auth.getSession()))?.role).toBe('referee');
  });

  it('resets a tab whose store it never saw', async () => {
    const channel = createHub();
    const [old, fresh] = [createTestMock({ channel }), createTestMock({ channel })];
    // The old tab played on before the fresh one opened, and nothing was saved between them.
    await old.organiser();
    await must(old.api.matches.start({ matchId: 'm104', firstServer: 0 }));
    await old.controls.ticker.step(10);
    const seed = await fresh.controls.snapshot.export();
    await fresh.controls.reset();
    const after = await old.controls.snapshot.export();
    expect(after.db).toEqual(seed.db);
    expect(Object.keys(after.db.logs)).not.toContain('m104');
  });

  it('exports a snapshot and imports it again, and resets to the seed', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    const seed = await controls.snapshot.export();
    await mock.organiser();
    await must(api.matches.move({ matchId: 'm110', scheduledAt: '2026-09-30T12:00:00.000Z', court: 4 }));
    await controls.ticker.step(5);
    await controls.clock.advance(MINUTE);
    const saved = JSON.parse(JSON.stringify(await controls.snapshot.export())) as unknown;

    await controls.ticker.step(20);
    await must(api.matches.correctResult({ matchId: 'm092', games: [[11, 6], [11, 4]], reason: 'Second game was 11-4' }));
    expect(await controls.snapshot.export()).not.toEqual(saved);
    await controls.snapshot.import(saved);
    expect(await controls.snapshot.export()).toEqual(saved);
    expect((await must(api.matches.get({ matchId: 'm092' }))).corrections).toEqual([]);
    expect((await must(api.auth.getSession()))?.role).toBe('organiser');
    // Something that is not a snapshot of this version is refused and changes nothing.
    await expect(controls.snapshot.import({ version: 0, db: {} })).rejects.toThrow();
    expect(await controls.snapshot.export()).toEqual(saved);

    await controls.reset();
    const again = await controls.snapshot.export();
    expect(again.db).toEqual(seed.db);
    expect(await must(api.auth.getSession())).toBeNull();
  });
});

describe('latency and failures', () => {
  it('answers `network` while offline and `internal` on a server error, and changes nothing meanwhile', async () => {
    const mock = createTestMock();
    const { api, controls } = mock;
    await mock.organiser();
    const statuses: RealtimeStatus[] = [];
    const heard: string[] = [];
    api.realtime.onStatus((status) => statuses.push(status));
    api.realtime.subscribe('match:m102', (event) => heard.push(event.type));
    const move = { matchId: 'm110', scheduledAt: '2026-09-30T12:00:00.000Z', court: 4 };

    controls.network.setOffline(true);
    expect([await codeOf(api.matches.move(move)), await codeOf(api.matches.get({ matchId: 'm110' }))]).toEqual(['network', 'network']);
    // An offline device hears nothing; what it missed is read again when it is back.
    await controls.ticker.step(5);
    expect(heard).toEqual([]);
    controls.network.setOffline(false);
    expect(statuses).toEqual(['connected', 'offline', 'connected']);

    controls.network.setServerError(true);
    expect(await codeOf(api.matches.move(move))).toBe('internal');
    controls.network.setServerError(false);
    controls.network.failNext('matches.move', 'conflict');
    expect(await codeOf(api.matches.move(move))).toBe('conflict');
    expect((await must(api.matches.get({ matchId: 'm110' }))).court).toBe(3);
    expect((await must(api.matches.move(move))).court).toBe(4);
    expect(controls.network.state()).toEqual({ latencyMs: 0, isOffline: false, isServerError: false });
  });

  it('waits for the latency that is set', async () => {
    const { api, controls } = createTestMock({ latencyMs: 0 });
    await controls.ready();
    controls.network.setLatency(40);
    const started = performance.now();
    await must(api.tournaments.listSports());
    expect(performance.now() - started).toBeGreaterThanOrEqual(35);
  });

  it('logs in once for each role in one browser, and a tab acts in one of them', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    await mock.referee(2);
    await mock.player(AARAV);
    expect((await must(api.auth.getSession()))?.role).toBe('player');
    await mock.as('referee');
    expect((await must(api.auth.getSession()))?.court).toBe(2);
    await mock.as('organiser');
    expect((await loginWithCode(api, { channel: 'email', email: ORGANISER_EMAIL })).role).toBe('organiser');
    // Logging out ends that role's session only.
    await must(api.auth.logout());
    await mock.as('player');
    expect((await must(api.auth.getSession()))?.displayName).toBe('Aarav Sen');
  });
});
