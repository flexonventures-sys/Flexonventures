import fs from 'node:fs';
import path from 'node:path';

import type { MatchEvent, ScoringRules, Side } from '@/contract/rules';

import { summarise } from './summary';

const doubles: ScoringRules = { scoring: 'sideout', target: 11, winBy: 2, bestOf: 3, format: 'doubles', timeoutsPerGame: 2, timeoutSeconds: 60 };
const singles: ScoringRules = { scoring: 'rally', target: 15, winBy: 2, bestOf: 1, format: 'singles', timeoutsPerGame: 2, timeoutSeconds: 60 };
const names = ['Sen / Mehta', 'Rao / Nair'] as const;

function log(winners: string): MatchEvent[] {
  return [...winners].map((w, i) => ({ type: 'rally', winner: Number(w) as Side, clientId: `e${i}`, seq: i, at: `2026-09-30T06:${String(i % 60).padStart(2, '0')}:00.000Z` }));
}

// The seeded m101 log (src/api/mock/seed/kolkata.ts), first server side A.
const M101 = '001001010101010110010110100100000010000101011101111001';

describe('summarise (NEW-027)', () => {
  it('writes the game line of the seeded m101 log', () => {
    const items = summarise(log(M101), doubles, names);
    const game = items.find((i) => i.kind === 'game');
    expect(game?.text).toBe('Game 1 to Sen / Mehta, 11–5');
    // Placed after the rally that ended game 1, so it sits between the rallies of game 1 and game 2.
    expect(game?.afterIndex).toBeGreaterThan(0);
    expect(game?.afterIndex).toBeLessThan(M101.length - 1);
  });

  it('gives one 5-point run for five points in a row, naming the side and the score at its end', () => {
    const items = summarise(log('11111'), singles, names);
    const runs = items.filter((i) => i.kind === 'run');
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ side: 1, length: 5, afterIndex: 4, text: '5-point run for Rao / Nair, 5–0' });
  });

  it('keeps a run below five out, and a longer run is one item at its end', () => {
    expect(summarise(log('1111'), singles, names).filter((i) => i.kind === 'run')).toHaveLength(0);
    const runs = summarise(log('0111111100'), singles, names).filter((i) => i.kind === 'run');
    expect(runs).toEqual([expect.objectContaining({ side: 1, length: 7, afterIndex: 7, text: '7-point run for Rao / Nair, 7–1' })]);
  });

  it('counts a side out but not a second-server rally under side-out scoring', () => {
    // A serves (0-0-2 start). B wins: side out to B (1). B wins four points (5): a 5-point run at 4–0.
    const runs = summarise(log('11111'), doubles, names).filter((i) => i.kind === 'run');
    expect(runs).toEqual([expect.objectContaining({ side: 1, length: 5, text: '5-point run for Rao / Nair, 4–0' })]);
  });

  it('notes a side that takes the lead after trailing by three', () => {
    const lead = summarise(log('000111111'), singles, names).filter((i) => i.kind === 'lead');
    expect(lead).toEqual([expect.objectContaining({ side: 1, afterIndex: 6, text: 'Rao / Nair take the lead, 4–3, after trailing by 3' })]);
  });

  it('is the same for the same log, empty for an empty log, and skips time-outs', () => {
    const events = log(M101);
    expect(summarise(events, doubles, names)).toEqual(summarise(events, doubles, names));
    expect(summarise([], doubles, names)).toEqual([]);
    const withTimeout: MatchEvent[] = [{ type: 'timeout', side: 0, clientId: 't', seq: 0, at: '2026-09-30T06:00:00.000Z' }, ...log('11111').map((e, i) => ({ ...e, seq: i + 1 }))];
    expect(summarise(withTimeout, singles, names).map((i) => i.afterIndex)).toEqual([5]);
  });

  it('reads no clock, makes no network call and uses no text service', () => {
    const source = fs.readFileSync(path.join(__dirname, 'summary.ts'), 'utf8');
    expect(source).not.toMatch(/Date\.now|new Date|fetch\(|XMLHttpRequest|Math\.random/);
  });
});
