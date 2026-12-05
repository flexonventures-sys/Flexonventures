import { checkDraft, draftOf, emptyDraft, fromInstant, linkOf, linkValue, messageOf, moved, newMessageId, stateOf, timeLabel, toInstant } from './tickerModel';

describe('venue times', () => {
  it('turns a venue date and time into an instant and back', () => {
    expect(toInstant('2026-10-24', '16:30', 'start')).toBe('2026-10-24T11:00:00.000Z');
    expect(toInstant('2026-10-24', '', 'start')).toBe('2026-10-23T18:30:00.000Z');
    expect(toInstant('2026-10-24', '', 'end')).toBe('2026-10-24T18:29:00.000Z');
    expect(toInstant('', '16:30', 'start')).toBeNull();
    expect(fromInstant('2026-10-24T11:00:00.000Z')).toEqual({ date: '2026-10-24', time: '16:30' });
    expect(fromInstant('2026-10-24T18:29:00.000Z')).toEqual({ date: '2026-10-24', time: '' });
    expect(fromInstant(null)).toEqual({ date: '', time: '' });
    expect(timeLabel('16:30')).toBe('4:30 PM');
  });
});

describe('links', () => {
  it('reads and writes the picker value', () => {
    expect(linkValue(null)).toBe('none');
    expect(linkOf('route:/play/matches')).toEqual({ type: 'route', path: '/play/matches' });
    expect(linkOf('tournament:diwali')).toEqual({ type: 'tournament', tournamentId: 'diwali' });
    expect(linkOf('route:https://example.com')).toBeNull();
    expect(linkOf('none')).toBeNull();
    expect(linkValue(linkOf('tournament:diwali'))).toBe('tournament:diwali');
  });
});

describe('a message draft', () => {
  it('checks the text, times without a date, and an end before the start', () => {
    expect(checkDraft(emptyDraft('msg-1'))).toEqual({ text: 'empty' });
    expect(checkDraft({ ...emptyDraft('msg-1'), text: 'x'.repeat(121) })).toEqual({ text: 'long' });
    expect(checkDraft({ ...emptyDraft('msg-1'), text: 'Hi', startTime: '10:00', endTime: '11:00' })).toEqual({ startTime: 'no_date', endTime: 'no_date' });
    expect(checkDraft({ ...emptyDraft('msg-1'), text: 'Hi', startDate: '2026-10-24', startTime: '16:00', endDate: '2026-10-24', endTime: '15:30' })).toEqual({ endDate: 'before_start' });
    expect(checkDraft({ ...emptyDraft('msg-1'), text: ' Courts open at 4 PM ', startDate: '2026-10-24', endDate: '2026-10-24' })).toEqual({});
  });

  it('makes the contract message and reads it back', () => {
    const m = messageOf({ ...emptyDraft('msg-1'), text: ' Courts open ', link: 'route:/play', startDate: '2026-10-24', startTime: '16:00' });
    expect(m).toEqual({ kind: 'message', id: 'msg-1', text: 'Courts open', link: { type: 'route', path: '/play' }, enabled: true, startsAt: '2026-10-24T10:30:00.000Z', endsAt: null });
    expect(draftOf(m)).toEqual({ id: 'msg-1', text: 'Courts open', link: 'route:/play', enabled: true, startDate: '2026-10-24', startTime: '16:00', endDate: '', endTime: '' });
    expect(newMessageId()).toMatch(/^[a-z0-9-]{4,60}$/);
  });

  it('says whether it shows now', () => {
    const m = messageOf({ ...emptyDraft('msg-1'), text: 'Hi', startDate: '2026-10-24', endDate: '2026-10-25' });
    expect(stateOf(m, '2026-10-23T12:00:00.000Z')).toBe('scheduled');
    expect(stateOf(m, '2026-10-24T12:00:00.000Z')).toBe('on');
    expect(stateOf(m, '2026-10-26T12:00:00.000Z')).toBe('ended');
    expect(stateOf({ ...m, enabled: false }, '2026-10-24T12:00:00.000Z')).toBe('off');
  });
});

describe('moved', () => {
  it('moves one item one place, within the list', () => {
    expect(moved(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moved(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moved(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
  });
});
