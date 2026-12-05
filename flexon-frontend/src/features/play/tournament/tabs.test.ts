import { defaultTab, tabsFor } from './tabs';

const cat = (hasDraw: boolean) => ({ hasDraw }) as Parameters<typeof tabsFor>[0]['categories'][number];

describe('tournament tabs (C-23, NEW-008)', () => {
  it('offers Standings and Bracket only once a draw exists', () => {
    expect(tabsFor({ type: 'doubles', format: { stage: 'groups' }, categories: [cat(false)], schedulePublishedAt: null })).toEqual(['overview', 'schedule', 'rules']);
    expect(tabsFor({ type: 'doubles', format: { stage: 'groups' }, categories: [cat(true), cat(false)], schedulePublishedAt: '2026-09-24T12:30:00.000Z' })).toEqual([
      'overview',
      'schedule',
      'standings',
      'bracket',
      'rules',
    ]);
  });

  it('gives a league its table, and no bracket', () => {
    expect(tabsFor({ type: 'league', format: { stage: 'rr' }, categories: [cat(true)], schedulePublishedAt: '2026-09-25T13:00:00.000Z' })).toEqual(['overview', 'schedule', 'standings', 'rules']);
  });

  it('gives a league with playoffs its Bracket once the API reports one (ORG-054)', () => {
    expect(tabsFor({ type: 'league', format: { stage: 'rr_playoffs' }, categories: [cat(false)], schedulePublishedAt: '2026-09-25T13:00:00.000Z' })).toEqual(['overview', 'schedule', 'standings', 'rules']);
    expect(tabsFor({ type: 'league', format: { stage: 'rr_playoffs' }, categories: [cat(true)], schedulePublishedAt: '2026-09-25T13:00:00.000Z' })).toEqual(['overview', 'schedule', 'standings', 'bracket', 'rules']);
  });

  it('opens on the tab that fits the state', () => {
    expect(defaultTab({ status: 'upcoming' })).toBe('overview');
    expect(defaultTab({ status: 'live' })).toBe('schedule');
    expect(defaultTab({ status: 'completed' })).toBe('overview');
  });
});
