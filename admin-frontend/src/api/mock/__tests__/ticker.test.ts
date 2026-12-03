/**
 * D-35: the home's sliding text. Anyone reads what the home shows (`site.getTicker`); only an organiser reads and
 * saves the settings; the order is checked; a message shows only inside its start and end by the backend's clock;
 * every change is one `ticker_edit` line and one `site:home` `ticker` event, in this tab and the others.
 */
import { createMemoryStorage } from '../../../storage/memory';

import { MINUTE, NOON, createHub, createTestMock, must, refusal } from './harness';

type Slot = { kind: 'fact'; fact: string; enabled: boolean } | { kind: 'message'; id: string; text: string; link: unknown; enabled: boolean; startsAt: string | null; endsAt: string | null };
const facts = (off: string[] = []): Slot[] => ['live_courts', 'matches_today', 'upcoming', 'entries_open'].map((fact) => ({ kind: 'fact', fact, enabled: !off.includes(fact) }));
const message = (over: Partial<Extract<Slot, { kind: 'message' }>> = {}): Slot => ({ kind: 'message', id: 'msg-test-1', text: 'Courts 5 and 6 open at 4 PM', link: { type: 'route', path: '/play/matches' }, enabled: true, startsAt: null, endsAt: null, ...over });
const at = (minutes: number) => new Date(Date.parse(NOON) + minutes * MINUTE).toISOString();

describe('site.getTicker', () => {
  it('gives anyone the seeded order: the live tournament and its courts, today, next up, entries open, then the Diwali message', async () => {
    const mock = createTestMock();
    await mock.as(null);
    const ticker = await must(mock.api.site.getTicker());
    const types = ticker.items.map((i) => i.type);
    expect(types[0]).toBe('live_event');
    expect(types.slice(1, 4)).toEqual(['live_court', 'live_court', 'live_court']);
    // Then the other live tournament (the league, nothing on court), today's matches of the busiest, and what is next.
    expect(types.slice(4)).toEqual(['live_event', 'matches_today', 'upcoming', 'entries_open', 'message']);
    expect(ticker.items.find((i) => i.type === 'matches_today')).toMatchObject({ name: 'Kolkata Open 2026', done: 19, of: 42 });
    expect(ticker.items[0]).toMatchObject({ name: 'Kolkata Open 2026', venueName: 'Flexon Arena, Salt Lake', day: { number: 3, of: 4 } });
    expect(ticker.items.find((i) => i.type === 'entries_open')).toMatchObject({ name: 'Diwali Doubles Bash 2026', feeFromPaise: 140000, feeUnit: 'pair', placesLeft: 30, isFull: false });
    // The seed's message is its own fact: when Diwali's entries close, linked to its page.
    expect(ticker.items.at(-1)).toEqual({ type: 'message', id: 'seed-diwali-entries', text: 'Diwali Doubles Bash 2026: entries close 18 Oct', link: { type: 'tournament', tournamentId: 'diwali' } });
    expect(ticker.watch).toEqual(['kol26', 'league1', 'diwali']);
  });
});

describe('who may manage the sliding text', () => {
  it.each(['visitor', 'player', 'owner', 'referee'] as const)('refuses a %s the settings and every save, and changes nothing', async (role) => {
    const mock = createTestMock();
    await mock.player();
    await mock.owner();
    await mock.referee(1);
    await mock.as(role === 'visitor' ? null : role);
    const code = role === 'visitor' ? 'unauthenticated' : 'forbidden';
    expect(await refusal(mock.api.site.getTickerSettings())).toMatchObject({ code });
    expect(await refusal(mock.api.site.updateTickerSettings({ items: [...facts(['matches_today'])] as never }))).toMatchObject({ code });
    // The public read stays open to them.
    expect((await must(mock.api.site.getTicker())).items.some((i) => i.type === 'matches_today')).toBe(true);
    await mock.organiser();
    expect((await must(mock.api.audit.list({ action: 'ticker_edit' }))).total).toBe(0);
  });
});

describe('site.updateTickerSettings', () => {
  it('saves the order, logs it with before and after, tells site:home, and a repeat changes nothing', async () => {
    const mock = createTestMock();
    await mock.organiser();
    const heard: string[] = [];
    mock.api.realtime.subscribe('site:home', (event) => heard.push(event.type));
    const items = [message(), ...facts(['matches_today'])];
    const saved = await must(mock.api.site.updateTickerSettings({ items: items as never }));
    expect(saved.items[0]).toMatchObject({ kind: 'message', id: 'msg-test-1' });
    expect(saved.updatedAt).toBe(NOON);
    expect(heard).toEqual(['ticker']);
    const log = await must(mock.api.audit.list({ action: 'ticker_edit' }));
    expect(log.total).toBe(1);
    expect(log.items[0]).toMatchObject({ actor: { role: 'organiser' }, before: { items: expect.arrayContaining([expect.objectContaining({ id: 'seed-diwali-entries' })]) }, after: { items: expect.arrayContaining([expect.objectContaining({ id: 'msg-test-1' })]) } });
    // What the home shows: the message first, and no "matches played today".
    const shown = await must(mock.api.site.getTicker());
    expect(shown.items[0]).toEqual({ type: 'message', id: 'msg-test-1', text: 'Courts 5 and 6 open at 4 PM', link: { type: 'route', path: '/play/matches' } });
    expect(shown.items.some((i) => i.type === 'matches_today')).toBe(false);
    // The same order again: no second line, no event.
    await must(mock.api.site.updateTickerSettings({ items: items as never }));
    expect([(await must(mock.api.audit.list({ action: 'ticker_edit' }))).total, heard.length]).toEqual([1, 1]);
    // The organiser's settings read keeps every message, on or off.
    expect((await must(mock.api.site.getTickerSettings())).items).toHaveLength(5);
  });

  it('checks every message and the order, naming the field', async () => {
    const mock = createTestMock();
    await mock.organiser();
    const save = (items: Slot[]) => refusal(mock.api.site.updateTickerSettings({ items: items as never }));
    expect(await save([message({ text: 'x'.repeat(121) }), ...facts()])).toMatchObject({ code: 'validation', field: 'items.0.text' });
    expect(await save([message({ text: '   ' }), ...facts()])).toMatchObject({ code: 'validation', field: 'items.0.text' });
    expect(await save([...facts(), message({ startsAt: at(60), endsAt: at(30) })])).toMatchObject({ code: 'validation', field: 'items.4.endsAt' });
    expect(await save([message(), message(), ...facts()])).toMatchObject({ code: 'validation', field: 'items.1.id' });
    // Each fact exactly once.
    expect(await save(facts().slice(1))).toMatchObject({ code: 'validation', field: 'items' });
    expect(await save([...facts(), ...facts().slice(0, 1)])).toMatchObject({ code: 'validation', field: 'items' });
    // Links stay inside the web app.
    expect(await save([message({ link: { type: 'route', path: 'https://example.com' } }), ...facts()])).toMatchObject({ code: 'validation' });
    expect(await save([message({ link: { type: 'route', path: '/organiser' } }), ...facts()])).toMatchObject({ code: 'validation' });
    // At most 20 messages.
    const many = Array.from({ length: 21 }, (_, i) => message({ id: `msg-many-${i}` }));
    expect(await save([...many, ...facts()])).toMatchObject({ code: 'validation', field: 'items' });
    expect((await must(mock.api.audit.list({ action: 'ticker_edit' }))).total).toBe(0);
  });

  it('shows a message only while it is on and inside its start and end, by the mock clock', async () => {
    const mock = createTestMock();
    await mock.organiser();
    const ids = async () => (await must(mock.api.site.getTicker())).items.flatMap((i) => (i.type === 'message' ? [i.id] : []));
    await must(
      mock.api.site.updateTickerSettings({
        items: [...facts(), message({ id: 'msg-later', startsAt: at(30), endsAt: at(90) }), message({ id: 'msg-off', enabled: false }), message({ id: 'msg-ended', endsAt: at(-1) })] as never,
      }),
    );
    expect(await ids()).toEqual([]);
    await mock.controls.clock.set(at(30));
    expect(await ids()).toEqual(['msg-later']);
    await mock.controls.clock.set(at(89));
    expect(await ids()).toEqual(['msg-later']);
    await mock.controls.clock.set(at(90));
    expect(await ids()).toEqual([]);
  });

  it('leaves out the link to a tournament that is not published', async () => {
    const mock = createTestMock();
    await mock.organiser();
    await must(mock.api.site.updateTickerSettings({ items: [message({ link: { type: 'tournament', tournamentId: 'no-such-tournament' } }), ...facts()] as never }));
    expect((await must(mock.api.site.getTicker())).items[0]).toMatchObject({ type: 'message', link: null });
  });
});

describe('another tab', () => {
  it('hears the change on site:home and reads the new ticker, logged in or not', async () => {
    const [channel, storage] = [createHub(), createMemoryStorage()];
    const organiser = createTestMock({ channel, storage });
    const visitor = createTestMock({ channel, storage });
    await organiser.organiser();
    await organiser.controls.flush();
    await visitor.as(null);
    const heard: string[] = [];
    visitor.api.realtime.subscribe('site:home', (event) => heard.push(event.type));
    await must(organiser.api.site.updateTickerSettings({ items: [...facts(['live_courts']), message()] as never }));
    expect(heard).toEqual(['ticker']);
    const items = (await must(visitor.api.site.getTicker())).items.map((i) => i.type);
    expect(items).not.toContain('live_court');
    expect(items.at(-1)).toBe('message');
  });
});
