import type { ScheduleConfig, ScheduleFixture, ScheduleSlot } from '@/contract/rules';

import { buildSchedule, findClashes, moveSlot } from './index';

const DAY = { startsAt: '2026-10-24T09:00:00+05:30', endsAt: '2026-10-24T18:00:00+05:30' };
const config = (over: Partial<ScheduleConfig> = {}): ScheduleConfig => ({ days: [DAY], matchMinutes: 30, courts: 1, ...over });
const fx = (id: string, ...participants: string[]): ScheduleFixture => ({ id, participants });
const slot = (fixtureId: string, court: number, start: string, participants: string[]): ScheduleSlot => ({
  fixtureId,
  court,
  startsAt: `2026-10-24T${start}:00+05:30`,
  endsAt: new Date(Date.parse(`2026-10-24T${start}:00+05:30`) + 30 * 60_000).toISOString(),
  participants,
});
const order = (slots: ScheduleSlot[]) => slots.map((s) => s.fixtureId);

describe('rest between matches (21.G: 10 minutes)', () => {
  it('reports a "rest" clash when a player has less than 10 minutes between matches', () => {
    expect(findClashes([slot('m1', 1, '09:00', ['a', 'b']), slot('m2', 2, '09:35', ['a', 'c'])])).toEqual([
      { type: 'rest', fixtureIds: ['m1', 'm2'], court: null, participants: ['a'] },
    ]);
  });

  it('accepts exactly 10 minutes, and takes another minimum', () => {
    const slots = [slot('m1', 1, '09:00', ['a', 'b']), slot('m2', 2, '09:40', ['a', 'c'])];
    expect(findClashes(slots)).toEqual([]);
    expect(findClashes(slots, { minRestMinutes: 15 }).map((c) => c.type)).toEqual(['rest']);
    expect(findClashes([slot('m1', 1, '09:00', ['a']), slot('m2', 2, '09:35', ['a'])], { minRestMinutes: 0 })).toEqual([]);
  });

  it('calls no gap at all back to back, not rest', () => {
    expect(findClashes([slot('m1', 1, '09:00', ['a']), slot('m2', 2, '09:30', ['a'])]).map((c) => c.type)).toEqual([
      'back_to_back',
    ]);
  });

  it('reports the rest clash a move causes', () => {
    const slots = [slot('m1', 1, '09:00', ['a', 'b']), slot('m2', 1, '11:00', ['a', 'c'])];
    expect(moveSlot(slots, 'm2', { startsAt: '2026-10-24T09:35:00+05:30', court: 2 }).clashes.map((c) => c.type)).toEqual([
      'rest',
    ]);
  });

  it('the builder prefers players who have had the minimum rest', () => {
    const fixtures = [fx('m1', 'a', 'b'), fx('m2', 'a', 'c'), fx('m3', 'd', 'e'), fx('m4', 'f', 'g')];
    expect(order(buildSchedule(fixtures, config()).slots)).toEqual(['m1', 'm3', 'm2', 'm4']);
    expect(order(buildSchedule(fixtures, config({ minRestMinutes: 40 })).slots)).toEqual(['m1', 'm3', 'm4', 'm2']);
  });
});
