import { auditSentence, moveSlots, startOffers, venueInstant, venueMinutes } from './model';

const decided = [{ entryId: 'a', playerIds: [], source: null }, { entryId: 'b', playerIds: [], source: null }] as never;
const open = [{ entryId: 'a', playerIds: [], source: null }, { entryId: null, playerIds: [], source: null }] as never;

describe('startOffers', () => {
  it('offers the own court when it is free, then the first free court left', () => {
    const courts = [
      { court: 1, state: 'live' as const },
      { court: 3, state: 'free' as const },
      { court: 4, state: 'free' as const },
    ];
    const offers = startOffers(courts, [
      { id: 'm104', court: 4, sides: decided },
      { id: 'm111', court: 1, sides: decided },
      { id: 'm112', court: 4, sides: decided },
    ]);
    expect([...offers]).toEqual([
      ['m104', 4],
      ['m111', 3],
    ]);
  });

  it('offers nothing with no free court, and skips undecided matches', () => {
    expect(startOffers([{ court: 1, state: 'live' }], [{ id: 'x', court: 1, sides: decided }]).size).toBe(0);
    expect([...startOffers([{ court: 2, state: 'free' }], [{ id: 'u', court: 2, sides: open }, { id: 'd', court: 1, sides: decided }])]).toEqual([['d', 2]]);
  });
});

describe('venue time', () => {
  it('reads and writes minutes of the Kolkata day', () => {
    expect(venueMinutes('2026-09-30T07:00:00.000Z')).toBe(12 * 60 + 30);
    expect(venueInstant('2026-09-30T07:00:00.000Z', 13 * 60)).toBe('2026-09-30T07:30:00.000Z');
  });
  it('lists quarter hours with the match time among them', () => {
    const slots = moveSlots('2026-09-30T07:00:00.000Z');
    expect(slots[0]?.label).toBe('7:00 AM');
    expect(slots.some((s) => s.value === '2026-09-30T07:00:00.000Z' && s.label === '12:30 PM')).toBe(true);
  });
});

describe('auditSentence', () => {
  it('names the old and new slot of a move, and the reason', () => {
    expect(
      auditSentence({ action: 'move', before: { court: 4, scheduledAt: '2026-09-30T07:00:00.000Z' }, after: { court: 3, scheduledAt: '2026-09-30T07:30:00.000Z' }, reason: null }),
    ).toBe('Moved: 12:30 PM, Court 4 to 1:00 PM, Court 3');
  });
  it('names the old and new games of a correction', () => {
    expect(
      auditSentence({ action: 'correct', before: { games: [[11, 7], [11, 9]] }, after: { games: [[7, 11], [9, 11]] }, reason: 'Scoresheet check' }),
    ).toBe('Result corrected: 11–7, 11–9 to 7–11, 9–11. Scoresheet check');
  });
  it('names the FLEXON home business that changed, or says the order changed', () => {
    expect(auditSentence({ action: 'site_edit', before: { key: 'events', title: 'FLEXON EVENTS' }, after: { key: 'events', title: 'FLEXON EVENTS' }, reason: null })).toBe('FLEXON home changed: FLEXON EVENTS');
    expect(auditSentence({ action: 'site_edit', before: { order: ['play', 'builds'] }, after: { order: ['builds', 'play'] }, reason: null })).toBe('FLEXON home changed: new order');
  });
  it('is the action alone when there is nothing more', () => {
    expect(auditSentence({ action: 'match_start', before: null, after: null, reason: null })).toBe('Started');
  });
  it('names an extension with the new forfeit time, a check-in, and a suspension with its reason', () => {
    expect(auditSentence({ action: 'call_extend', before: null, after: { extendedMinutes: 10, gameForfeitAt: '2026-09-30T07:00:00.000Z', matchForfeitAt: '2026-09-30T07:05:00.000Z' }, reason: 'Traffic' })).toBe(
      'Late-arrival time extended: 10 min more, forfeit from 12:30 PM. Traffic',
    );
    expect(auditSentence({ action: 'check_in', before: null, after: { isPresent: false }, reason: null })).toBe('Check-in changed: present taken back');
    expect(auditSentence({ action: 'match_suspend', before: null, after: null, reason: 'Rain' })).toBe('Suspended: Rain');
  });
});
