import type { SquadPlayer, TieMatchSpec } from '@/contract/rules';

import { validateLineup } from './index';

const p = (id: string, playsIn: 'mens' | 'womens', extra: Partial<SquadPlayer> = {}): SquadPlayer => ({ id, playsIn, eligible: true, ...extra });
const codes = (errors: ReturnType<typeof validateLineup>) => errors.map((e) => `${e.code}:${e.matchId}:${e.playerId ?? ''}`);

describe('validateLineup: five doubles, ten different players (open, men, veteran, women, mixed)', () => {
  const ties: TieMatchSpec[] = [
    { id: 'open', category: 'open', players: 2 },
    { id: 'md', category: 'mens', players: 2 },
    { id: 'vet', category: 'veteran', players: 2 },
    { id: 'wd', category: 'womens', players: 2 },
    { id: 'xd', category: 'mixed', players: 2 },
  ];
  const squad = [
    p('m1', 'mens'), p('m2', 'mens'), p('m3', 'mens'), p('m4', 'mens'),
    p('w1', 'womens'), p('w2', 'womens'), p('w3', 'womens'),
    p('v1', 'mens', { isVeteran: true }), p('v2', 'womens', { isVeteran: true }), p('w4', 'womens'),
  ];
  const good = { open: ['m3', 'w3'], md: ['m1', 'm2'], vet: ['v1', 'v2'], wd: ['w1', 'w2'], xd: ['m4', 'w4'] };

  it('takes a lineup of ten different players', () => {
    expect(validateLineup(good, squad, ties, { onePlayerOneMatch: true })).toEqual([]);
  });
  it('refuses a player in two matches, the mixed included', () => {
    const twice = { ...good, xd: ['m1', 'w4'] };
    expect(codes(validateLineup(twice, squad, ties, { onePlayerOneMatch: true }))).toEqual(['too_many_matches:xd:m1']);
    // Without the rule the mixed is the one extra match allowed.
    expect(validateLineup(twice, squad, ties)).toEqual([]);
  });
  it('takes only veterans in the veteran doubles, of either gender', () => {
    expect(codes(validateLineup({ ...good, vet: ['v1', 'm3'], open: ['v2', 'w3'] }, squad, ties, { onePlayerOneMatch: true }))).toEqual(['not_veteran:vet:m3']);
  });
});

describe('validateLineup: tiered places (1 A, 4 B, 4 C over A/B, B/C, B/C, C/C and a B singles)', () => {
  const ties: TieMatchSpec[] = [
    { id: 'd1', category: 'open', players: 2, tiers: ['A', 'B'] },
    { id: 'd2', category: 'open', players: 2, tiers: ['B', 'C'] },
    { id: 'd3', category: 'open', players: 2, tiers: ['B', 'C'] },
    { id: 'd4', category: 'open', players: 2, tiers: ['C', 'C'] },
    { id: 's1', category: 'open', players: 1, tiers: ['B'] },
  ];
  const squad = [
    p('a', 'mens', { tier: 'A' }),
    p('b1', 'mens', { tier: 'B' }), p('b2', 'womens', { tier: 'B' }), p('b3', 'mens', { tier: 'B' }), p('b4', 'mens', { tier: 'B' }),
    p('c1', 'mens', { tier: 'C' }), p('c2', 'womens', { tier: 'C' }), p('c3', 'mens', { tier: 'C' }), p('c4', 'womens', { tier: 'C' }),
  ];
  const good = { d1: ['a', 'b1'], d2: ['b2', 'c1'], d3: ['b3', 'c2'], d4: ['c3', 'c4'], s1: ['b4'] };
  const strict = { onePlayerOneMatch: true };

  it('takes every player once in a place of their category', () => {
    expect(validateLineup(good, squad, ties, strict)).toEqual([]);
  });
  it('lets a weaker player play up but never a stronger one down', () => {
    // A C in the B place of D2 and a B in the C place of D4: the B is too strong for C/C.
    expect(codes(validateLineup({ ...good, d2: ['c3', 'c1'], d4: ['b2', 'c4'] }, squad, ties, strict))).toEqual(['wrong_tier:d4:b2']);
    expect(codes(validateLineup({ ...good, d1: ['a', 'c3'], d4: ['b1', 'c4'] }, squad, ties, strict))).toEqual(['wrong_tier:d4:b1']);
  });
  it('refuses a player with no category in a tiered place', () => {
    expect(codes(validateLineup({ ...good, s1: ['x'] }, [...squad, p('x', 'mens')], ties, strict))).toEqual(['wrong_tier:s1:x']);
  });
});
