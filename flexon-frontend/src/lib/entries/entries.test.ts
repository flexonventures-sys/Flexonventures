import type { EntryStatus, PlaceEntry, ProgressInput } from '@/contract/rules';

import { entryOffer, entryPhase, isFull, places, promotions, tournamentProgress, waitlist } from './index';

let n = 0;
const entry = (categoryId: string, status: EntryStatus, paidAt: string | null = null, id?: string): PlaceEntry => ({
  id: id ?? `e${++n}`,
  categoryId,
  status,
  paidAt,
  createdAt: '2026-10-01T10:00:00+05:30',
});
const many = (count: number, categoryId: string, status: EntryStatus = 'confirmed') =>
  Array.from({ length: count }, () => entry(categoryId, status));

describe('places', () => {
  it('derives Diwali Doubles Bash from its entries: 50 of 80 taken, 30 left (C-13)', () => {
    const categories = ['md', 'wd', 'xd', 'o40'].map((id) => ({ id, max: 20 }));
    const entries = [...many(18, 'md'), ...many(14, 'wd'), ...many(11, 'xd'), ...many(7, 'o40')];
    const summary = places(entries, categories);
    expect(summary.total).toEqual({ max: 80, taken: 50, left: 30, waitlisted: 0, isFull: false });
    expect(summary.byCategory.md).toEqual({ max: 20, taken: 18, left: 2, waitlisted: 0, isFull: false });
    expect(summary.byCategory.o40).toEqual({ max: 20, taken: 7, left: 13, waitlisted: 0, isFull: false });
  });

  it('counts confirmed entries and those waiting for a partner or a review as taken', () => {
    const entries = [
      entry('md', 'confirmed'),
      entry('md', 'pending_partner'),
      entry('md', 'pending_review'),
      entry('md', 'waitlist'),
      entry('md', 'withdrawn'),
      entry('md', 'rejected'),
    ];
    expect(places(entries, [{ id: 'md', max: 4 }]).byCategory.md).toEqual({
      max: 4, taken: 3, left: 1, waitlisted: 1, isFull: false,
    });
  });

  it('takes the statuses that hold a place from the options', () => {
    const entries = [entry('md', 'confirmed'), entry('md', 'pending_partner')];
    const summary = places(entries, [{ id: 'md', max: 4 }], { holding: ['confirmed'] });
    expect(summary.byCategory.md?.taken).toBe(1);
  });

  it('is full at the limit and never shows a negative number of places left', () => {
    expect(places(many(2, 'md'), [{ id: 'md', max: 2 }]).byCategory.md).toMatchObject({ left: 0, isFull: true });
    // "Add an entry" at the desk can go past the limit.
    expect(places(many(3, 'md'), [{ id: 'md', max: 2 }]).byCategory.md).toMatchObject({
      taken: 3, left: 0, isFull: true,
    });
  });

  it('lists a category with no entries and leaves out entries of other categories', () => {
    const summary = places([entry('other', 'confirmed')], [{ id: 'md', max: 8 }]);
    expect(summary.byCategory).toEqual({ md: { max: 8, taken: 0, left: 8, waitlisted: 0, isFull: false } });
    expect(summary.total.taken).toBe(0);
  });

  it('a tournament is full only when every category is', () => {
    const categories = [{ id: 'md', max: 1 }, { id: 'wd', max: 1 }];
    expect(places(many(1, 'md'), categories).total.isFull).toBe(false);
    expect(places([...many(1, 'md'), ...many(1, 'wd')], categories).total.isFull).toBe(true);
  });

  it('a tournament with no categories has no places and is not "full"', () => {
    expect(places([], []).total).toEqual({ max: 0, taken: 0, left: 0, waitlisted: 0, isFull: false });
  });
});

describe('isFull', () => {
  it('says whether a category has reached its limit', () => {
    expect(isFull(many(1, 'md'), { id: 'md', max: 2 })).toBe(false);
    expect(isFull(many(2, 'md'), { id: 'md', max: 2 })).toBe(true);
  });
});

describe('waitlist', () => {
  it('is first come, first served by payment time', () => {
    const entries = [
      entry('md', 'waitlist', '2026-10-03T09:00:00+05:30', 'third'),
      entry('md', 'waitlist', '2026-10-01T09:00:00+05:30', 'first'),
      entry('md', 'confirmed', '2026-09-30T09:00:00+05:30', 'in'),
      entry('md', 'waitlist', '2026-10-02T09:00:00+05:30', 'second'),
      entry('wd', 'waitlist', '2026-09-29T09:00:00+05:30', 'other-category'),
    ];
    expect(waitlist(entries, 'md').map((e) => e.id)).toEqual(['first', 'second', 'third']);
  });

  it('puts unpaid entries after paid ones, by when they were made, then by id', () => {
    const unpaid = (id: string, createdAt: string): PlaceEntry => ({
      id, categoryId: 'md', status: 'waitlist', paidAt: null, createdAt,
    });
    const entries = [
      unpaid('u-late', '2026-10-02T10:00:00+05:30'),
      unpaid('u-b', '2026-10-01T10:00:00+05:30'),
      unpaid('u-a', '2026-10-01T10:00:00+05:30'),
      entry('md', 'waitlist', '2026-10-05T09:00:00+05:30', 'paid'),
    ];
    expect(waitlist(entries, 'md').map((e) => e.id)).toEqual(['paid', 'u-a', 'u-b', 'u-late']);
    expect(waitlist([...entries].reverse(), 'md').map((e) => e.id)).toEqual(['paid', 'u-a', 'u-b', 'u-late']);
  });

  it('orders two entries paid at the same moment by when they were made', () => {
    const paid = '2026-10-05T09:00:00+05:30';
    const entries: PlaceEntry[] = [
      { id: 'x', categoryId: 'md', status: 'waitlist', paidAt: paid, createdAt: '2026-10-04T10:00:00+05:30' },
      { id: 'y', categoryId: 'md', status: 'waitlist', paidAt: paid, createdAt: '2026-10-03T10:00:00+05:30' },
    ];
    expect(waitlist(entries, 'md').map((e) => e.id)).toEqual(['y', 'x']);
  });
});

describe('promotions: who is offered a place when one frees', () => {
  const category = { id: 'md', max: 2 };
  const queue = [
    entry('md', 'waitlist', '2026-10-02T09:00:00+05:30', 'w2'),
    entry('md', 'waitlist', '2026-10-01T09:00:00+05:30', 'w1'),
    entry('md', 'waitlist', '2026-10-03T09:00:00+05:30', 'w3'),
  ];

  it('offers nobody a place while the category is full', () => {
    expect(promotions([...many(2, 'md'), ...queue], category)).toEqual([]);
  });

  it('offers the first on the waitlist the place a withdrawal frees', () => {
    const entries = [entry('md', 'confirmed'), entry('md', 'withdrawn'), ...queue];
    expect(promotions(entries, category)).toEqual(['w1']);
  });

  it('offers as many as there are places', () => {
    expect(promotions(queue, category)).toEqual(['w1', 'w2']);
  });

  it('offers nobody when the waitlist is empty', () => {
    expect(promotions(many(1, 'md'), category)).toEqual([]);
  });

  it('counts places with the statuses the tournament says hold one', () => {
    // One confirmed and one waiting for a partner: 0 places left by default, 1 when only confirmed entries hold one.
    const entries = [entry('md', 'confirmed'), entry('md', 'pending_partner'), ...queue];
    expect(promotions(entries, category)).toEqual([]);
    expect(promotions(entries, category, { holding: ['confirmed'] })).toEqual(['w1']);
    expect(isFull(entries, category)).toBe(true);
    expect(isFull(entries, category, { holding: ['confirmed'] })).toBe(false);
  });
});

describe('promotions with an incomplete entry (D-18)', () => {
  const category = { id: 'md', max: 2 };
  // The 48-hour partner hold of `held` ended: it is first in line (paid first) but its partner has not confirmed.
  const held: PlaceEntry = { ...entry('md', 'waitlist', '2026-10-01T09:00:00+05:30', 'held'), isComplete: false };
  const next = entry('md', 'waitlist', '2026-10-02T09:00:00+05:30', 'next');
  const last = entry('md', 'waitlist', '2026-10-03T09:00:00+05:30', 'last');
  const ids = (list: readonly PlaceEntry[]) => list.map((e) => e.id);

  it('skips an incomplete entry first in line and offers the place to the first complete one', () => {
    expect(promotions([entry('md', 'confirmed'), held, next, last], category)).toEqual(['next']);
  });

  it('keeps the incomplete entry at its position on the waitlist', () => {
    expect(ids(waitlist([last, next, held], 'md'))).toEqual(['held', 'next', 'last']);
  });

  it('offers the incomplete entry the next free place first once its partner confirms', () => {
    const confirmed: PlaceEntry = { ...held, isComplete: true };
    expect(promotions([entry('md', 'confirmed'), next, confirmed, last], category)).toEqual(['held']);
    expect(promotions([next, confirmed, last], category)).toEqual(['held', 'next']);
  });

  it('skips every incomplete entry, wherever it stands', () => {
    const second: PlaceEntry = { ...entry('md', 'waitlist', '2026-10-02T12:00:00+05:30', 'second'), isComplete: false };
    expect(ids(waitlist([held, next, second, last], 'md'))).toEqual(['held', 'next', 'second', 'last']);
    expect(promotions([held, next, second, last], category)).toEqual(['next', 'last']);
  });

  it('offers nobody when no complete entry is waiting, and the place stays free', () => {
    const second: PlaceEntry = { ...entry('md', 'waitlist', '2026-10-02T12:00:00+05:30', 'second'), isComplete: false };
    const entries = [entry('md', 'confirmed'), held, second];
    expect(promotions(entries, category)).toEqual([]);
    expect(places(entries, [category]).byCategory.md).toMatchObject({ left: 1, waitlisted: 2 });
  });

  it('offers nobody when a partner confirms while no place is free; the entry stays first in line', () => {
    const confirmed: PlaceEntry = { ...held, isComplete: true };
    const entries = [...many(2, 'md'), next, confirmed];
    expect(promotions(entries, category)).toEqual([]);
    expect(ids(waitlist(entries, 'md'))).toEqual(['held', 'next']);
  });

  it('reads an entry that does not say as complete', () => {
    expect(promotions([entry('md', 'confirmed'), next], category)).toEqual(['next']);
  });
});

describe('entryPhase (C-36): one state for every view', () => {
  const window = { opensAt: '2026-10-01T00:00:00+05:30', closesAt: '2026-10-18T23:59:59+05:30' };

  it('is not open before the opening date', () => {
    expect(entryPhase('2026-09-30T23:59:59+05:30', window)).toBe('not_open');
  });

  it('is open from the opening date until the closing date', () => {
    expect(entryPhase('2026-10-01T00:00:00+05:30', window)).toBe('open');
    expect(entryPhase('2026-10-18T23:59:58+05:30', window)).toBe('open');
  });

  it('is closed from the closing date', () => {
    expect(entryPhase('2026-10-18T23:59:59+05:30', window)).toBe('closed');
    expect(entryPhase('2026-11-01T12:00:00+05:30', window)).toBe('closed');
  });

  it('is closed as soon as the organiser closes entries by hand', () => {
    expect(entryPhase('2026-10-05T12:00:00+05:30', { ...window, closedByHand: true })).toBe('closed');
  });
});

describe('entryOffer', () => {
  it('offers entry while entries are open and there is a place', () => {
    expect(entryOffer('open', false, 'waitlist')).toBe('enter');
  });

  it('offers the waitlist for a full category when the tournament runs one', () => {
    expect(entryOffer('open', true, 'waitlist')).toBe('waitlist');
  });

  it('says full when the tournament closes a full category', () => {
    expect(entryOffer('open', true, 'close')).toBe('full');
  });

  it('follows the entry dates before anything else', () => {
    expect(entryOffer('not_open', false, 'waitlist')).toBe('not_open');
    expect(entryOffer('closed', true, 'waitlist')).toBe('closed');
  });
});

describe('tournamentProgress: the six steps', () => {
  const at = (over: Partial<ProgressInput>): ProgressInput => ({
    published: true,
    entryPhase: 'not_open',
    drawConfirmed: false,
    schedulePublished: false,
    resultsPublished: false,
    ...over,
  });
  const states = (input: ProgressInput) => tournamentProgress(input).steps.map((s) => s.state);

  it('names the six steps in order', () => {
    expect(tournamentProgress(at({})).steps.map((s) => [s.key, s.label])).toEqual([
      ['published', 'Published'],
      ['entries_open', 'Entries open'],
      ['close_entries', 'Close entries'],
      ['make_draw', 'Make the draw'],
      ['publish_schedule', 'Publish the schedule'],
      ['results', 'Results'],
    ]);
  });

  it('a draft has nothing done and "Published" next', () => {
    const p = tournamentProgress(at({ published: false }));
    expect(p.done).toBe(0);
    expect(p.next).toBe('published');
    expect(p.steps.map((s) => s.state)).toEqual(['current', 'todo', 'todo', 'todo', 'todo', 'todo']);
  });

  it('published before the opening date waits for entries to open', () => {
    expect(tournamentProgress(at({}))).toMatchObject({ done: 1, next: 'entries_open' });
  });

  it('with entries open, "Entries open" is done and "Close entries" is next (C-36)', () => {
    const p = tournamentProgress(at({ entryPhase: 'open' }));
    expect(p).toMatchObject({ done: 2, next: 'close_entries' });
    expect(states(at({ entryPhase: 'open' }))).toEqual(['done', 'done', 'current', 'todo', 'todo', 'todo']);
  });

  it('with entries closed, the draw is next', () => {
    expect(tournamentProgress(at({ entryPhase: 'closed' }))).toMatchObject({ done: 3, next: 'make_draw' });
  });

  it('after the draw the schedule is next, then the results', () => {
    const drawn = at({ entryPhase: 'closed', drawConfirmed: true });
    expect(tournamentProgress(drawn)).toMatchObject({ done: 4, next: 'publish_schedule' });
    expect(tournamentProgress({ ...drawn, schedulePublished: true })).toMatchObject({ done: 5, next: 'results' });
  });

  it('all six done leaves nothing next', () => {
    const p = tournamentProgress(
      at({ entryPhase: 'closed', drawConfirmed: true, schedulePublished: true, resultsPublished: true }),
    );
    expect(p.done).toBe(6);
    expect(p.next).toBeNull();
    expect(p.steps.every((s) => s.state === 'done')).toBe(true);
  });

  it('does not skip a step: a draw confirmed while entries are open still waits for "Close entries"', () => {
    expect(tournamentProgress(at({ entryPhase: 'open', drawConfirmed: true }))).toMatchObject({
      done: 2,
      next: 'close_entries',
    });
  });
});
