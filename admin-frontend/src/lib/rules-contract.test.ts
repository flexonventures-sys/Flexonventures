import {
  MatchEventSchema,
  MatchResultSchema,
  ScoringRulesSchema,
} from '@/contract/rules';

describe('contract: scoring rules', () => {
  it('fills win by 2 and the timeout allowance when they are left out', () => {
    const rules = ScoringRulesSchema.parse({
      scoring: 'sideout',
      target: 11,
      bestOf: 3,
      format: 'doubles',
    });
    expect(rules).toEqual({
      scoring: 'sideout',
      target: 11,
      winBy: 2,
      bestOf: 3,
      format: 'doubles',
      timeoutsPerGame: 2,
      timeoutSeconds: 60,
    });
  });

  it('refuses an even best-of, which could end level', () => {
    const parsed = ScoringRulesSchema.safeParse({
      scoring: 'rally',
      target: 15,
      bestOf: 2,
      format: 'singles',
    });
    expect(parsed.success).toBe(false);
  });

  it('accepts best of 5', () => {
    const parsed = ScoringRulesSchema.safeParse({
      scoring: 'rally',
      target: 21,
      bestOf: 5,
      format: 'singles',
    });
    expect(parsed.success).toBe(true);
  });

  it('refuses an unknown scoring type', () => {
    const parsed = ScoringRulesSchema.safeParse({
      scoring: 'tiebreak',
      target: 11,
      bestOf: 3,
      format: 'doubles',
    });
    expect(parsed.success).toBe(false);
  });
});

describe('contract: match events', () => {
  const base = { clientId: 'c1', seq: 0, at: '2026-09-30T05:30:00.000Z' };

  it('reads a rally and a timeout by their type', () => {
    expect(MatchEventSchema.parse({ ...base, type: 'rally', winner: 1 })).toEqual({
      ...base,
      type: 'rally',
      winner: 1,
    });
    expect(MatchEventSchema.parse({ ...base, type: 'timeout', side: 0 })).toEqual({
      ...base,
      type: 'timeout',
      side: 0,
    });
  });

  it('refuses a rally without a client id, which offline dedupe needs', () => {
    const parsed = MatchEventSchema.safeParse({ type: 'rally', winner: 0, seq: 0, at: base.at });
    expect(parsed.success).toBe(false);
  });

  it('refuses a side other than 0 or 1', () => {
    expect(MatchEventSchema.safeParse({ ...base, type: 'rally', winner: 2 }).success).toBe(false);
  });

  it('refuses a time that is not an ISO instant', () => {
    const parsed = MatchEventSchema.safeParse({ ...base, type: 'rally', winner: 0, at: '3:00 PM' });
    expect(parsed.success).toBe(false);
  });
});

describe('contract: match result', () => {
  it('marks a result as played unless it says walkover', () => {
    const result = MatchResultSchema.parse({ winner: 0, games: [[11, 5]], gamesWon: [1, 0] });
    expect(result.walkover).toBe(false);
  });
});

describe('contract: official-rules events (D-23)', () => {
  const base = { clientId: 'c1', seq: 0, at: '2026-09-30T05:30:00.000Z' };
  const ok = (event: object) => MatchEventSchema.safeParse({ ...base, ...event }).success;

  it('reads the toss, choice, ends and starting servers (17.C.4, 17.C.5)', () => {
    expect(
      ok({ type: 'setup', tossWinner: 1, choice: 'receive', firstServer: 0, ends: 1, startingServers: [1, 0] }),
    ).toBe(true);
    expect(ok({ type: 'setup', tossWinner: 1, choice: 'coin', firstServer: 0, ends: 1, startingServers: [0, 0] })).toBe(false);
  });

  it('reads a change of starting servers between games (21.F.3) and an end change (21.B)', () => {
    expect(ok({ type: 'game_setup', startingServers: [0, 1] })).toBe(true);
    expect(ok({ type: 'game_setup', startingServers: [0, 2] })).toBe(false);
    expect(ok({ type: 'end_change' })).toBe(true);
  });

  it('reads time-out kinds and the player of a medical time-out (21.A to 21.F)', () => {
    expect(ok({ type: 'timeout', side: 0, kind: 'medical', player: 1 })).toBe(true);
    expect(ok({ type: 'timeout', side: 0, kind: 'injury' })).toBe(false);
  });

  it('reads penalties with a level and a reason (22.B to 22.E)', () => {
    expect(ok({ type: 'penalty', side: 1, level: 'technical_foul', reason: 'Paddle abuse' })).toBe(true);
    expect(ok({ type: 'penalty', side: 1, level: 'technical_warning', reason: 'Profanity', player: 0 })).toBe(true);
    expect(ok({ type: 'penalty', side: 1, level: 'ejection', reason: 'x' })).toBe(false);
    expect(ok({ type: 'penalty', side: 1, level: 'verbal', reason: '' })).toBe(false);
  });

  it('reads retirements and forfeits (23.A, 22.F, 22.I)', () => {
    expect(ok({ type: 'retirement', side: 0, reason: 'Injury', player: 1, partnerContinues: true })).toBe(true);
    expect(ok({ type: 'game_forfeit', side: 1, cause: 'late_arrival', reason: 'Not at court 10 minutes after the call' })).toBe(true);
    expect(ok({ type: 'match_forfeit', side: 1, cause: 'conduct', reason: 'Second technical foul' })).toBe(true);
    expect(ok({ type: 'match_forfeit', side: 1, cause: 'weather', reason: 'Rain' })).toBe(false);
  });

  it('takes the end-change point and the golden point as optional rules', () => {
    const rules = ScoringRulesSchema.parse({
      scoring: 'rally',
      target: 15,
      bestOf: 1,
      format: 'singles',
      winBy: 1,
      goldenPointAt: 14,
      endChangeAt: null,
    });
    expect(rules).toMatchObject({ goldenPointAt: 14, endChangeAt: null });
  });

  it('records how a match was decided, with played as the reading of an older result', () => {
    expect(MatchResultSchema.parse({ winner: 0, games: [[11, 4]], gamesWon: [1, 0] }).outcome).toBeUndefined();
    const retired = MatchResultSchema.parse({ winner: 0, games: [[11, 4]], gamesWon: [1, 0], outcome: 'retired', reason: 'Injury' });
    expect(retired.outcome).toBe('retired');
    expect(MatchResultSchema.safeParse({ winner: 0, games: [], gamesWon: [0, 0], outcome: 'abandoned' }).success).toBe(false);
  });
});
