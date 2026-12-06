import { describe, expect, it } from '@jest/globals';

import { FORMATS, type FormatId } from '../../contract/formats';
import { PARTNER_FORMATS, type PlayedRound, nextRound, roundsStandings } from './rounds';

/** Plays a format to the end: the side with the lower first entry (better seed) wins 11-7. */
function playOut(format: FormatId, n: number, rounds: number | null) {
  const entries = Array.from({ length: n }, (_, i) => `e${String(i + 1).padStart(2, '0')}`);
  const played: PlayedRound[] = [];
  for (let guard = 0; guard < 60; guard++) {
    const plan = nextRound({ format, entries, played, rounds, seed: 7 });
    if (!plan.ok) return { entries, played, end: plan.reason };
    const inRound = new Set<string>();
    plan.matches.forEach((sides, index) => {
      for (const id of sides.flat()) {
        expect(inRound.has(id)).toBe(false);
        inRound.add(id);
      }
      const winner: 0 | 1 = (sides[0][0] ?? '') < (sides[1][0] ?? '') ? 0 : 1;
      played.push({ round: plan.round, index, sides, winner, points: winner === 0 ? [11, 7] : [7, 11], games: winner === 0 ? [1, 0] : [0, 1] });
    });
  }
  throw new Error(`${format} never ended`);
}

const ROUND_FORMATS = FORMATS.filter((f) => f.stage === 'rounds');

describe('round-by-round formats', () => {
  it.each(ROUND_FORMATS.map((f) => [f.id, f.rounds ?? null] as const))('%s plays to an end with no one twice in a round', (format, rounds) => {
    for (const n of [8, 9, 12]) {
      const { entries, played, end } = playOut(format, n, rounds);
      expect(end).toBe('complete');
      expect(played.length).toBeGreaterThan(0);
      const table = roundsStandings(format, entries, played);
      expect(table).toHaveLength(n);
      if (PARTNER_FORMATS.includes(format)) expect(played.every((m) => m.sides[0].length === 2 && m.sides[1].length === 2)).toBe(true);
    }
  });

  it('double elimination ends when one entry has fewer than two losses', () => {
    const { entries, played } = playOut('double_elim', 8, null);
    const losses = (id: string) => played.filter((m) => m.sides[m.winner === 0 ? 1 : 0].includes(id)).length;
    expect(entries.filter((id) => losses(id) < 2)).toEqual(['e01']);
    expect(roundsStandings('double_elim', entries, played)[0]?.id).toBe('e01');
  });

  it('swiss avoids rematches over five rounds of eight', () => {
    const { played } = playOut('swiss', 8, 5);
    const pairs = played.map((m) => [m.sides[0][0], m.sides[1][0]].sort().join('-'));
    expect(new Set(pairs).size).toBeGreaterThanOrEqual(pairs.length - 2);
  });

  it('waits for results and refuses too few entries', () => {
    expect(nextRound({ format: 'americano', entries: ['a', 'b', 'c'], played: [], rounds: 3, seed: 1 })).toEqual({ ok: false, reason: 'too_few' });
    const pending: PlayedRound = { round: 1, index: 0, sides: [['a'], ['b']], winner: null, points: [0, 0], games: [0, 0] };
    expect(nextRound({ format: 'swiss', entries: ['a', 'b'], played: [pending], rounds: 3, seed: 1 })).toEqual({ ok: false, reason: 'pending' });
  });
});
