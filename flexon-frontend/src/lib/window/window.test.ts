import type { LineupPicks, SquadPlayer, TieMatchSpec } from '@/contract/rules';

import {
  canRemoveFromSquad,
  lineupStatus,
  lineupWindow,
  removeFromLineup,
  validateLineup,
  walkoverState,
  windowState,
} from './index';

const at = (time: string) => `2026-11-08T${time}+05:30`;
const TIE = at('15:00:00');

describe('lineupWindow', () => {
  it('opens 30 minutes before the tie and closes at its start', () => {
    expect(lineupWindow(at('16:00:00'))).toEqual({
      opensAt: '2026-11-08T10:00:00.000Z',
      closesAt: '2026-11-08T10:30:00.000Z',
    });
  });

  it('moves with the tie: 4:00 PM moved to 3:00 PM gives 2:30 to 3:00 PM', () => {
    expect(lineupWindow(TIE)).toEqual({
      opensAt: '2026-11-08T09:00:00.000Z',
      closesAt: '2026-11-08T09:30:00.000Z',
    });
  });

  it('takes another length from the league settings', () => {
    expect(lineupWindow(TIE, { openMinutes: 45 }).opensAt).toBe('2026-11-08T08:45:00.000Z');
  });
});

describe('windowState', () => {
  it('is not open before the window, counting down to the opening', () => {
    expect(windowState(at('14:10:00'), TIE)).toEqual({
      state: 'not_open',
      opensAt: '2026-11-08T09:00:00.000Z',
      closesAt: '2026-11-08T09:30:00.000Z',
      msUntilOpen: 20 * 60_000,
      msLeft: 50 * 60_000,
      progress: 1,
    });
  });

  it('opens exactly 30 minutes before the start with the ring full', () => {
    const s = windowState(at('14:30:00'), TIE);
    expect(s.state).toBe('open');
    expect(s.msUntilOpen).toBe(0);
    expect(s.msLeft).toBe(30 * 60_000);
    expect(s.progress).toBe(1);
  });

  it('shows 18:42 left as 62% of the ring (walkthrough p.24)', () => {
    const s = windowState(at('14:41:18'), TIE);
    expect(s.state).toBe('open');
    expect(s.msLeft).toBe((18 * 60 + 42) * 1000);
    expect(s.progress).toBeCloseTo(0.6233, 4);
  });

  it('is still open one second before the start', () => {
    const s = windowState(at('14:59:59'), TIE);
    expect(s.state).toBe('open');
    expect(s.msLeft).toBe(1000);
  });

  it('closes at the start', () => {
    expect(windowState(TIE, TIE)).toMatchObject({ state: 'closed', msLeft: 0, msUntilOpen: 0, progress: 0 });
  });

  it('stays closed after the start', () => {
    expect(windowState(at('16:00:00'), TIE)).toMatchObject({ state: 'closed', msLeft: 0, progress: 0 });
  });

  it('reopens when the tie is moved later: the same moment is open again', () => {
    const now = at('15:10:00');
    expect(windowState(now, TIE).state).toBe('closed');
    expect(windowState(now, at('15:30:00')).state).toBe('open');
  });

  it('uses the window length it is given for the ring', () => {
    const s = windowState(at('14:30:00'), TIE, { openMinutes: 60 });
    expect(s.state).toBe('open');
    expect(s.progress).toBe(0.5);
  });

  it('with a zero-length window is never open', () => {
    expect(windowState(at('14:59:59'), TIE, { openMinutes: 0 }).state).toBe('not_open');
    expect(windowState(TIE, TIE, { openMinutes: 0 }).state).toBe('closed');
  });
});

describe('walkoverState', () => {
  const called = at('15:00:00');

  it('is not available before 10 minutes have passed since the call', () => {
    expect(walkoverState(at('15:09:59'), called)).toEqual({
      eligible: false,
      eligibleAt: '2026-11-08T09:40:00.000Z',
      msLeft: 1000,
    });
  });

  it('is available from 10 minutes after the call', () => {
    expect(walkoverState(at('15:10:00'), called)).toMatchObject({ eligible: true, msLeft: 0 });
    expect(walkoverState(at('15:30:00'), called)).toMatchObject({ eligible: true, msLeft: 0 });
  });

  it('takes the wait from the tournament settings', () => {
    expect(walkoverState(at('15:05:00'), called, { afterMinutes: 5 }).eligible).toBe(true);
    expect(walkoverState(at('15:10:00'), called, { afterMinutes: 15 }).eligible).toBe(false);
  });
});

describe('validateLineup', () => {
  const man = (id: string, eligible = true): SquadPlayer => ({ id, playsIn: 'mens', eligible });
  const woman = (id: string, eligible = true): SquadPlayer => ({ id, playsIn: 'womens', eligible });
  const squad = [man('sen'), man('mehta'), man('jain'), man('banerjee'), woman('bose'), woman('roy'), woman('pillai'), woman('gupta')];
  const TIE_MATCHES: TieMatchSpec[] = [
    { id: 'md', category: 'mens', players: 2 },
    { id: 'wd', category: 'womens', players: 2 },
    { id: 'xd', category: 'mixed', players: 2 },
  ];
  const good: LineupPicks = { md: ['sen', 'mehta'], wd: ['bose', 'roy'], xd: ['banerjee', 'pillai'] };
  const check = (picks: LineupPicks, players = squad, matches = TIE_MATCHES) =>
    validateLineup(picks, players, matches);

  it('accepts the walkthrough lineup', () => {
    expect(check(good)).toEqual([]);
  });

  it('accepts a player in one doubles match plus the mixed doubles', () => {
    expect(check({ ...good, xd: ['sen', 'bose'] })).toEqual([]);
  });

  it('needs exactly two players in each doubles match', () => {
    expect(check({ ...good, md: ['sen'] })).toEqual([
      { code: 'wrong_player_count', matchId: 'md', playerId: null },
    ]);
    expect(check({ ...good, md: ['sen', 'mehta', 'jain'] })).toEqual([
      { code: 'wrong_player_count', matchId: 'md', playerId: null },
    ]);
  });

  it('reports a match with no picks at all', () => {
    expect(check({ md: ['sen', 'mehta'], wd: ['bose', 'roy'] })).toEqual([
      { code: 'wrong_player_count', matchId: 'xd', playerId: null },
    ]);
  });

  it('refuses the same player twice in one match', () => {
    expect(check({ ...good, md: ['sen', 'sen'] })).toEqual([
      { code: 'duplicate_player', matchId: 'md', playerId: 'sen' },
    ]);
  });

  it('refuses a player who is not in the squad', () => {
    expect(check({ ...good, md: ['sen', 'stranger'] })).toEqual([
      { code: 'not_in_squad', matchId: 'md', playerId: 'stranger' },
    ]);
  });

  it('refuses a player who has not confirmed yet', () => {
    const players = [...squad, man('newcomer', false)];
    expect(check({ ...good, md: ['sen', 'newcomer'] }, players)).toEqual([
      { code: 'not_eligible', matchId: 'md', playerId: 'newcomer' },
    ]);
  });

  it('refuses a women\'s player in the men\'s doubles and the other way round', () => {
    expect(check({ ...good, md: ['sen', 'gupta'] })).toEqual([
      { code: 'wrong_category', matchId: 'md', playerId: 'gupta' },
    ]);
    expect(check({ ...good, wd: ['jain', 'roy'] })).toEqual([
      { code: 'wrong_category', matchId: 'wd', playerId: 'jain' },
    ]);
  });

  it('needs one man and one woman in the mixed doubles', () => {
    expect(check({ ...good, xd: ['jain', 'banerjee'] })).toEqual([
      { code: 'mixed_needs_man_and_woman', matchId: 'xd', playerId: null },
    ]);
    expect(check({ ...good, xd: ['pillai', 'gupta'] })).toEqual([
      { code: 'mixed_needs_man_and_woman', matchId: 'xd', playerId: null },
    ]);
  });

  it('refuses a player in two doubles matches', () => {
    const matches: TieMatchSpec[] = [
      { id: 'md1', category: 'mens', players: 2 },
      { id: 'md2', category: 'mens', players: 2 },
    ];
    expect(check({ md1: ['sen', 'mehta'], md2: ['sen', 'jain'] }, squad, matches)).toEqual([
      { code: 'too_many_matches', matchId: 'md2', playerId: 'sen' },
    ]);
  });

  it('refuses a player in two mixed matches', () => {
    const matches: TieMatchSpec[] = [
      { id: 'xd1', category: 'mixed', players: 2 },
      { id: 'xd2', category: 'mixed', players: 2 },
    ];
    expect(check({ xd1: ['sen', 'bose'], xd2: ['sen', 'roy'] }, squad, matches)).toEqual([
      { code: 'too_many_matches', matchId: 'xd2', playerId: 'sen' },
    ]);
  });

  it('a singles match takes one player, who may also play the mixed (audit question 4)', () => {
    const matches: TieMatchSpec[] = [
      { id: 'ms', category: 'mens', players: 1 },
      { id: 'md', category: 'mens', players: 2 },
      { id: 'xd', category: 'mixed', players: 2 },
    ];
    expect(check({ ms: ['sen'], md: ['mehta', 'jain'], xd: ['sen', 'bose'] }, squad, matches)).toEqual([]);
    // One singles or doubles match, not both.
    expect(check({ ms: ['sen'], md: ['sen', 'jain'], xd: ['mehta', 'bose'] }, squad, matches)).toEqual([
      { code: 'too_many_matches', matchId: 'md', playerId: 'sen' },
    ]);
    expect(check({ ms: ['sen', 'mehta'], md: ['jain', 'banerjee'], xd: ['sen', 'bose'] }, squad, matches)).toEqual([
      { code: 'wrong_player_count', matchId: 'ms', playerId: null },
    ]);
  });

  it('refuses picks for a match that is not in the tie', () => {
    expect(check({ ...good, legends: ['sen', 'mehta'] })).toEqual([
      { code: 'unknown_match', matchId: 'legends', playerId: null },
    ]);
  });

  it('lists every problem, in the order of the tie matches', () => {
    expect(check({ md: ['sen', 'gupta'], wd: ['bose'], xd: ['stranger', 'pillai'] })).toEqual([
      { code: 'wrong_category', matchId: 'md', playerId: 'gupta' },
      { code: 'wrong_player_count', matchId: 'wd', playerId: null },
      { code: 'not_in_squad', matchId: 'xd', playerId: 'stranger' },
    ]);
  });
});

describe('lineupStatus (audit questions 2 and 3)', () => {
  it('waits while the window has not opened', () => {
    expect(lineupStatus('not_open', false)).toBe('not_open');
  });

  it('asks for a lineup while the window is open and none is in', () => {
    expect(lineupStatus('open', false)).toBe('to_submit');
  });

  it('a submitted lineup is valid at once, with no approval step (C-25)', () => {
    expect(lineupStatus('open', true)).toBe('submitted');
  });

  it('at the start the last submitted lineup stands', () => {
    expect(lineupStatus('closed', true)).toBe('locked');
  });

  it('no lineup at the start is "missing", never a forfeit', () => {
    expect(lineupStatus('closed', false)).toBe('missing');
  });

  it('a lineup entered before the window opened still shows as submitted', () => {
    expect(lineupStatus('not_open', true)).toBe('submitted');
  });
});

describe('removeFromLineup (audit question 32)', () => {
  const picks: LineupPicks = { md: ['sen', 'mehta'], wd: ['bose', 'roy'], xd: ['sen', 'pillai'] };

  it('clears every match the removed player was in and says which', () => {
    expect(removeFromLineup(picks, 'sen')).toEqual({
      picks: { md: [], wd: ['bose', 'roy'], xd: [] },
      clearedMatchIds: ['md', 'xd'],
    });
  });

  it('leaves the lineup as it is when the player is not in it', () => {
    expect(removeFromLineup(picks, 'jain')).toEqual({ picks, clearedMatchIds: [] });
  });

  it('does not change the picks it was given', () => {
    removeFromLineup(picks, 'sen');
    expect(picks).toEqual({ md: ['sen', 'mehta'], wd: ['bose', 'roy'], xd: ['sen', 'pillai'] });
  });

  it('leaves the cleared match incomplete for validateLineup', () => {
    const squad: SquadPlayer[] = ['mehta', 'jain'].map((id) => ({ id, playsIn: 'mens', eligible: true }));
    const cleared = removeFromLineup({ md: ['sen', 'mehta'] }, 'sen').picks;
    expect(validateLineup(cleared, squad, [{ id: 'md', category: 'mens', players: 2 }])).toEqual([
      { code: 'wrong_player_count', matchId: 'md', playerId: null },
    ]);
  });
});

describe('canRemoveFromSquad (audit question 32)', () => {
  it('lets a squad shrink freely before the season starts', () => {
    expect(canRemoveFromSquad(6, 6, false)).toBe(true);
  });

  it('keeps the squad at its minimum once the season has started', () => {
    expect(canRemoveFromSquad(6, 6, true)).toBe(false);
    expect(canRemoveFromSquad(7, 6, true)).toBe(true);
  });
});
