import { actionOf, chipOf, hrefOf, nameOf, statusOf, tickerOf, tilesOf, type SiteTickerItem } from './broadcast';

type B = Parameters<typeof actionOf>[0];
const biz = (key: B['key'], status: B['status'], over: Partial<B> = {}): B => ({ key, status, actionLabel: null, ...over });

describe('tilesOf', () => {
  it('puts the first open business on the big tile and keeps the organiser order for the rest', () => {
    const list = [biz('builds', 'enquire'), biz('play', 'active'), biz('events', 'coming_soon'), biz('venues', 'enquire')];
    expect(tilesOf(list).map((b) => b.key)).toEqual(['play', 'builds', 'events', 'venues']);
    const moved = [biz('play', 'active'), biz('builds', 'enquire'), biz('venues', 'enquire'), biz('events', 'enquire')];
    expect(tilesOf(moved).map((b) => b.key)).toEqual(['play', 'builds', 'venues', 'events']);
  });

  it('falls back to the first business when none is open, and is empty for no businesses', () => {
    expect(tilesOf([biz('builds', 'enquire'), biz('events', 'enquire')]).map((b) => b.key)).toEqual(['builds', 'events']);
    expect(tilesOf([])).toEqual([]);
  });
});

describe('nameOf, statusOf, actionOf', () => {
  it('splits FLEXON off the name as the channel tag', () => {
    expect(nameOf('FLEXON PLAY')).toEqual({ tag: 'FLEXON', word: 'PLAY' });
    expect(nameOf('  flexon  Venues ')).toEqual({ tag: 'FLEXON', word: 'Venues' });
    expect(nameOf('Court hire')).toEqual({ tag: null, word: 'Court hire' });
    expect(nameOf('FLEXON')).toEqual({ tag: null, word: 'FLEXON' });
  });

  it('says the status in the approved words (D-33)', () => {
    expect(statusOf('active')).toBe('Open now');
    expect(statusOf('enquire')).toBe('Taking enquiries');
    expect(statusOf('coming_soon')).toBe('Coming soon');
  });

  it('puts no chip on an Enquire tile: its button says it (D-35)', () => {
    expect(chipOf('active')).toBe('Open now');
    expect(chipOf('coming_soon')).toBe('Coming soon');
    expect(chipOf('enquire')).toBeNull();
  });

  it("uses the organiser's button label, else the status's", () => {
    expect(actionOf(biz('play', 'active'))).toBe('Enter PLAY');
    expect(actionOf(biz('builds', 'active'))).toBe('Find out more');
    expect(actionOf(biz('events', 'enquire'))).toBe('Enquire');
    expect(actionOf(biz('venues', 'coming_soon'))).toBe('Coming soon');
    expect(actionOf(biz('venues', 'enquire', { actionLabel: 'Ask us' }))).toBe('Ask us');
  });
});

const T = (id: string) => id as SiteTickerItem extends { tournamentId: infer I } ? I : never;
const M = (id: string) => id as Extract<SiteTickerItem, { type: 'live_court' }>['matchId'];
const msg = (id: string, text: string, link: Extract<SiteTickerItem, { type: 'message' }>['link']): SiteTickerItem => ({ type: 'message', id: id as Extract<SiteTickerItem, { type: 'message' }>['id'], text, link });

describe('tickerOf', () => {
  it('words each item of site.getTicker in its order: live events, courts, the day so far, what is next, messages', () => {
    const items = tickerOf([
      msg('m-1', 'Courts 5 and 6 open at 4 PM', { type: 'route', path: '/play/matches' }),
      { type: 'live_event', tournamentId: T('kol'), name: 'kol 2026', venueName: 'Flexon Arena, Salt Lake', day: { number: 3, of: 4 } },
      { type: 'live_court', tournamentId: T('kol'), matchId: M('m1'), court: 1, categoryName: "Men's doubles open", round: { kind: 'quarter_final', group: null, number: 1 } },
      { type: 'matches_today', tournamentId: T('kol'), name: 'kol 2026', done: 19, of: 42 },
      { type: 'upcoming', tournamentId: T('diwali'), name: 'diwali 2026', startsInDays: 24 },
      { type: 'entries_open', tournamentId: T('diwali'), name: 'diwali 2026', feeFromPaise: 140_000, feeUnit: 'pair', placesLeft: 30, isFull: false },
      msg('m-2', 'Diwali entries close 18 Oct', { type: 'tournament', tournamentId: T('diwali') }),
    ]);
    expect(items.map((i) => [i.kind, i.title, i.detail, i.href])).toEqual([
      ['message', null, 'Courts 5 and 6 open at 4 PM', '/play/matches'],
      ['event', 'kol 2026', 'Day 3 of 4 · Flexon Arena, Salt Lake', null],
      ['live', 'Live', "Court 1 · Men's doubles open · Quarter-final 1", null],
      ['event', 'Today', '19 of 42 matches played', null],
      ['event', 'Next up', 'diwali 2026 · in 24 days', null],
      ['event', 'Entries open', 'diwali 2026 · ₹1,400 per pair · 30 places left', null],
      ['message', null, 'Diwali entries close 18 Oct', '/play/t/diwali'],
    ]);
    expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
  });

  it('says when entries are full, leaves out an unknown fee, and says tomorrow and today', () => {
    const [full] = tickerOf([{ type: 'entries_open', tournamentId: T('d'), name: 'd 2026', feeFromPaise: null, feeUnit: null, placesLeft: 0, isFull: true }]);
    expect(full?.detail).toBe('d 2026 · Full');
    const next = (startsInDays: number) => tickerOf([{ type: 'upcoming', tournamentId: T('t'), name: 't 2026', startsInDays }])[0]?.detail;
    expect(next(1)).toBe('t 2026 · tomorrow');
    expect(next(0)).toBe('t 2026 · today');
    expect(tickerOf([])).toEqual([]);
    expect(hrefOf(null)).toBeNull();
  });
});
