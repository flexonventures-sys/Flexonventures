import type { ScheduleConfig, ScheduleFixture, ScheduleSlot } from '@/contract/rules';

import { groupFixtures, makeGroups } from '../draw';
import { gen } from '../testing/generate';

import { buildSchedule, daySummary, findClashes, moveSlot } from './index';

/** 24 Oct 2026, 9:00 AM to 6:00 PM IST. */
const DAY1 = { startsAt: '2026-10-24T09:00:00+05:30', endsAt: '2026-10-24T18:00:00+05:30' };
const DAY2 = { startsAt: '2026-10-25T09:00:00+05:30', endsAt: '2026-10-25T18:00:00+05:30' };
const config = (over: Partial<ScheduleConfig> = {}): ScheduleConfig => ({
  days: [DAY1],
  matchMinutes: 30,
  courts: 4,
  ...over,
});
const fx = (id: string, ...participants: string[]): ScheduleFixture => ({ id, participants });
/** IST clock time of an instant: "9:30". */
const ist = (iso: string) => {
  const d = new Date(Date.parse(iso) + 5.5 * 3_600_000);
  return `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
};
const grid = (slots: ScheduleSlot[]) => slots.map((s) => `${ist(s.startsAt)} C${s.court} ${s.fixtureId}`);

describe('buildSchedule', () => {
  it('fills the courts from the first match time, one slot length apart', () => {
    const fixtures = [fx('m1', 'a', 'b'), fx('m2', 'c', 'd'), fx('m3', 'e', 'f'), fx('m4', 'g', 'h')];
    const { slots, unscheduled } = buildSchedule(fixtures, config({ courts: 2 }));
    expect(grid(slots)).toEqual(['9:00 C1 m1', '9:00 C2 m2', '9:30 C1 m3', '9:30 C2 m4']);
    expect(unscheduled).toEqual([]);
  });

  it('gives each slot its end time and its participants', () => {
    const { slots } = buildSchedule([fx('m1', 'a', 'b')], config({ matchMinutes: 40 }));
    expect(slots).toEqual([
      {
        fixtureId: 'm1',
        court: 1,
        startsAt: '2026-10-24T03:30:00.000Z',
        endsAt: '2026-10-24T04:10:00.000Z',
        participants: ['a', 'b'],
      },
    ]);
  });

  it('never puts one pair on two courts at once (the prototype put Sen / Mehta on all four)', () => {
    // The prototype order: 1 v 2, 1 v 3, 1 v 4, 1 v 5, 2 v 3 ...
    const fixtures = [
      fx('1v2', 'p1', 'p2'),
      fx('1v3', 'p1', 'p3'),
      fx('1v4', 'p1', 'p4'),
      fx('1v5', 'p1', 'p5'),
      fx('2v3', 'p2', 'p3'),
      fx('2v4', 'p2', 'p4'),
      fx('2v5', 'p2', 'p5'),
      fx('3v4', 'p3', 'p4'),
      fx('3v5', 'p3', 'p5'),
      fx('4v5', 'p4', 'p5'),
    ];
    const { slots } = buildSchedule(fixtures, config());
    expect(grid(slots).slice(0, 2)).toEqual(['9:00 C1 1v2', '9:00 C2 3v4']);
    expect(slots.filter((s) => ist(s.startsAt) === '9:00')).toHaveLength(2);
    expect(findClashes(slots).filter((c) => c.type !== 'back_to_back')).toEqual([]);
    expect(slots).toHaveLength(10);
  });

  it('prefers a match whose players have rested over one that would be back to back', () => {
    const fixtures = [fx('m1', 'a', 'b'), fx('m2', 'a', 'c'), fx('m3', 'd', 'e')];
    const { slots } = buildSchedule(fixtures, config({ courts: 1 }));
    expect(grid(slots)).toEqual(['9:00 C1 m1', '9:30 C1 m3', '10:00 C1 m2']);
    expect(findClashes(slots)).toEqual([]);
  });

  it('plays back to back rather than leave a court empty when nothing else can go on', () => {
    const fixtures = [fx('ab', 'a', 'b'), fx('ac', 'a', 'c'), fx('bc', 'b', 'c')];
    const { slots } = buildSchedule(fixtures, config({ courts: 1 }));
    expect(grid(slots)).toEqual(['9:00 C1 ab', '9:30 C1 ac', '10:00 C1 bc']);
  });

  it('stops at the end of the day and carries on the next day', () => {
    const short = { startsAt: '2026-10-24T09:00:00+05:30', endsAt: '2026-10-24T10:15:00+05:30' };
    const fixtures = [fx('m1', 'a', 'b'), fx('m2', 'c', 'd'), fx('m3', 'e', 'f')];
    const twoDays = buildSchedule(fixtures, config({ courts: 1, days: [short, DAY2] }));
    expect(twoDays.slots.map((s) => s.startsAt)).toEqual([
      '2026-10-24T03:30:00.000Z',
      '2026-10-24T04:00:00.000Z',
      '2026-10-25T03:30:00.000Z',
    ]);
    expect(twoDays.unscheduled).toEqual([]);
  });

  it('reports what does not fit instead of running into the night', () => {
    const short = { startsAt: '2026-10-24T09:00:00+05:30', endsAt: '2026-10-24T10:00:00+05:30' };
    const fixtures = [fx('m1', 'a', 'b'), fx('m2', 'c', 'd'), fx('m3', 'e', 'f')];
    const result = buildSchedule(fixtures, config({ courts: 1, days: [short] }));
    expect(result.slots).toHaveLength(2);
    expect(result.unscheduled).toEqual(['m3']);
  });

  it('does not count the first match of a day as back to back with the last of the day before', () => {
    const short = { startsAt: '2026-10-24T09:00:00+05:30', endsAt: '2026-10-24T09:30:00+05:30' };
    const fixtures = [fx('m1', 'a', 'b'), fx('m2', 'a', 'c'), fx('m3', 'd', 'e')];
    const { slots } = buildSchedule(fixtures, config({ courts: 1, days: [short, DAY2] }));
    expect(slots.map((s) => s.fixtureId)).toEqual(['m1', 'm2', 'm3']);
  });

  it('schedules a knockout match only after the matches that feed it', () => {
    const fixtures: ScheduleFixture[] = [
      fx('qf1', 'a', 'b'),
      fx('qf2', 'c', 'd'),
      { id: 'sf1', participants: [], after: ['qf1', 'qf2'] },
    ];
    const { slots } = buildSchedule(fixtures, config());
    expect(grid(slots)).toEqual(['9:00 C1 qf1', '9:00 C2 qf2', '9:30 C1 sf1']);
  });

  it('treats a feeder that is not in the list as already played', () => {
    const { slots } = buildSchedule([{ id: 'sf1', participants: [], after: ['played-earlier'] }], config());
    expect(grid(slots)).toEqual(['9:00 C1 sf1']);
  });

  it('leaves a knockout match unscheduled when no slot is left after its feeders', () => {
    const short = { startsAt: '2026-10-24T09:00:00+05:30', endsAt: '2026-10-24T09:30:00+05:30' };
    const fixtures: ScheduleFixture[] = [fx('qf1', 'a', 'b'), { id: 'sf1', participants: [], after: ['qf1'] }];
    const result = buildSchedule(fixtures, config({ courts: 2, days: [short] }));
    expect(result.unscheduled).toEqual(['sf1']);
  });

  it('is empty for no fixtures', () => {
    expect(buildSchedule([], config())).toEqual({ slots: [], unscheduled: [] });
  });

  it('never double-books, whatever the draw, courts and slot length', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const g = gen(seed);
      const entries = Array.from({ length: g.int(3, 18) }, (_, i) => ({ id: `e${i}`, seed: i + 1 }));
      const groups = makeGroups(entries, g.pick([1, 2, 4]), seed);
      const fixtures: ScheduleFixture[] = groupFixtures(groups).map((f) => ({
        id: f.id,
        participants: [...f.sides],
      }));
      if (seed % 2) fixtures.reverse();
      const cfg = config({ courts: g.int(1, 6), matchMinutes: g.pick([20, 30, 40]), days: [DAY1, DAY2] });
      const { slots, unscheduled } = buildSchedule(fixtures, cfg);

      const hard = findClashes(slots).filter((c) => c.type !== 'back_to_back');
      expect({ seed, hard }).toEqual({ seed, hard: [] });
      // Every fixture is placed exactly once or reported.
      expect([...slots.map((s) => s.fixtureId), ...unscheduled].sort()).toEqual(fixtures.map((f) => f.id).sort());
      // Inside a day, on a real court, for the slot length.
      const inDay = (s: ScheduleSlot) =>
        cfg.days.some((d) => Date.parse(s.startsAt) >= Date.parse(d.startsAt) && Date.parse(s.endsAt) <= Date.parse(d.endsAt));
      expect(slots.every((s) => inDay(s) && s.court >= 1 && s.court <= cfg.courts)).toBe(true);
      expect(slots.every((s) => Date.parse(s.endsAt) - Date.parse(s.startsAt) === cfg.matchMinutes * 60_000)).toBe(true);
    }
  });
});

describe('findClashes', () => {
  const slot = (fixtureId: string, court: number, start: string, participants: string[]): ScheduleSlot => ({
    fixtureId,
    court,
    startsAt: `2026-10-24T${start}:00+05:30`,
    endsAt: new Date(Date.parse(`2026-10-24T${start}:00+05:30`) + 30 * 60_000).toISOString(),
    participants,
  });

  it('finds two matches on one court at the same time', () => {
    expect(findClashes([slot('m1', 1, '09:00', ['a', 'b']), slot('m2', 1, '09:15', ['c', 'd'])])).toEqual([
      { type: 'court', fixtureIds: ['m1', 'm2'], court: 1, participants: [] },
    ]);
  });

  it('finds the same player or team on two courts at once', () => {
    expect(findClashes([slot('m2', 2, '09:00', ['a', 'c']), slot('m1', 1, '09:00', ['a', 'b'])])).toEqual([
      { type: 'participant', fixtureIds: ['m1', 'm2'], court: null, participants: ['a'] },
    ]);
  });

  it('finds a player with no rest between two matches', () => {
    expect(findClashes([slot('m1', 1, '09:00', ['a', 'b']), slot('m2', 2, '09:30', ['c', 'a'])])).toEqual([
      { type: 'back_to_back', fixtureIds: ['m1', 'm2'], court: null, participants: ['a'] },
    ]);
  });

  it('accepts a gap by default and flags it when the rest asked for is longer', () => {
    const slots = [slot('m1', 1, '09:00', ['a', 'b']), slot('m2', 1, '10:00', ['a', 'c'])];
    expect(findClashes(slots)).toEqual([]);
    expect(findClashes(slots, { restMinutes: 45 })).toEqual([
      { type: 'back_to_back', fixtureIds: ['m1', 'm2'], court: null, participants: ['a'] },
    ]);
  });

  it('reports both a court clash and a player clash for one pair of matches', () => {
    const clashes = findClashes([slot('m1', 1, '09:00', ['a', 'b']), slot('m2', 1, '09:00', ['a', 'c'])]);
    expect(clashes.map((c) => c.type)).toEqual(['court', 'participant']);
  });

  it('finds nothing for matches one after another on one court with other players', () => {
    expect(findClashes([slot('m1', 1, '09:00', ['a', 'b']), slot('m2', 1, '09:30', ['c', 'd'])])).toEqual([]);
  });
});

describe('moveSlot', () => {
  const fixtures = [fx('m1', 'a', 'b'), fx('m2', 'c', 'd'), fx('m3', 'a', 'e'), fx('m4', 'f', 'g')];
  // 9:00 C1 m1, 9:00 C2 m2, 9:30 C1 m4 (rested), 9:30 C2 ... m3 is back to back for a, so m4 goes first.
  const { slots } = buildSchedule(fixtures, config({ courts: 2 }));

  it('starts from a clean schedule', () => {
    expect(grid(slots)).toEqual(['9:00 C1 m1', '9:00 C2 m2', '9:30 C1 m4', '9:30 C2 m3']);
  });

  it('moves a match to a free time and court, keeping its length', () => {
    const moved = moveSlot(slots, 'm4', { startsAt: '2026-10-24T15:00:00+05:30', court: 2 });
    expect(moved.slots.find((s) => s.fixtureId === 'm4')).toEqual({
      fixtureId: 'm4',
      court: 2,
      startsAt: '2026-10-24T09:30:00.000Z',
      endsAt: '2026-10-24T10:00:00.000Z',
      participants: ['f', 'g'],
    });
    expect(moved.clashes).toEqual([]);
    expect(moved.slots).toHaveLength(4);
  });

  it('returns the clashes the move causes, and still makes the move', () => {
    const moved = moveSlot(slots, 'm3', { startsAt: '2026-10-24T09:00:00+05:30', court: 1 });
    expect(grid(moved.slots)).toContain('9:00 C1 m3');
    expect(moved.clashes).toEqual([
      { type: 'court', fixtureIds: ['m1', 'm3'], court: 1, participants: [] },
      { type: 'participant', fixtureIds: ['m1', 'm3'], court: null, participants: ['a'] },
    ]);
  });

  it('reports only clashes of the moved match', () => {
    const messy = moveSlot(slots, 'm3', { startsAt: '2026-10-24T09:00:00+05:30', court: 1 }).slots;
    const moved = moveSlot(messy, 'm4', { startsAt: '2026-10-24T11:00:00+05:30', court: 1 });
    expect(moved.clashes).toEqual([]);
  });

  it('flags a move that leaves a player back to back, using the rest asked for', () => {
    const moved = moveSlot(slots, 'm3', { startsAt: '2026-10-24T10:00:00+05:30', court: 1 }, { restMinutes: 30 });
    expect(moved.clashes).toEqual([
      { type: 'back_to_back', fixtureIds: ['m1', 'm3'], court: null, participants: ['a'] },
    ]);
  });

  it('does not change the schedule it was given', () => {
    moveSlot(slots, 'm4', { startsAt: '2026-10-24T15:00:00+05:30', court: 2 });
    expect(grid(slots)[2]).toBe('9:30 C1 m4');
  });

  it('refuses a match that is not in the schedule', () => {
    expect(() => moveSlot(slots, 'nope', { startsAt: DAY1.startsAt, court: 1 })).toThrow(RangeError);
  });
});

describe('daySummary', () => {
  const m = (id: string, status: 'upcoming' | 'live' | 'done', time: string, court = 1) => ({
    id,
    status,
    startsAt: `2026-10-24T${time}:00+05:30`,
    court,
  });
  const matches = [
    m('m1', 'done', '09:00'),
    m('m2', 'done', '09:00', 2),
    m('m3', 'live', '09:30'),
    m('m4', 'upcoming', '12:30', 2),
    m('m5', 'upcoming', '10:00'),
  ];

  it('counts played of total and matches on court, and finds the next start', () => {
    expect(daySummary(matches, '2026-10-24T09:45:00+05:30')).toEqual({
      played: 2,
      total: 5,
      onCourt: 1,
      nextStart: '2026-10-24T04:30:00.000Z',
      onTime: true,
      lateMinutes: 0,
    });
  });

  it('is running late by the minutes the next match is overdue', () => {
    const summary = daySummary(matches, '2026-10-24T10:12:40+05:30');
    expect(summary.onTime).toBe(false);
    expect(summary.lateMinutes).toBe(12);
  });

  it('is on time exactly at the scheduled start', () => {
    expect(daySummary(matches, '2026-10-24T10:00:00+05:30').onTime).toBe(true);
  });

  it('has no next start once everything has started', () => {
    const summary = daySummary([m('m1', 'done', '09:00'), m('m2', 'live', '09:30')], '2026-10-24T11:00:00+05:30');
    expect(summary).toEqual({ played: 1, total: 2, onCourt: 1, nextStart: null, onTime: true, lateMinutes: 0 });
  });

  it('is all zeros for a day with no matches', () => {
    expect(daySummary([], '2026-10-24T09:00:00+05:30')).toEqual({
      played: 0, total: 0, onCourt: 0, nextStart: null, onTime: true, lateMinutes: 0,
    });
  });
});
