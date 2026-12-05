import type { MatchState, ScoringRules } from '@/contract/rules';
import { initialState } from '@/lib/scoring';

import { embedUrlOf, pointFlag, roundText } from './model';

const doubles: ScoringRules = { scoring: 'sideout', target: 11, winBy: 2, bestOf: 3, format: 'doubles', timeoutsPerGame: 2, timeoutSeconds: 60 };
const singles: ScoringRules = { ...doubles, scoring: 'rally', target: 15, bestOf: 1, format: 'singles' };
const at = (patch: Partial<MatchState>, rules = doubles): MatchState => ({ ...initialState(rules), ...patch });

describe('pointFlag', () => {
  it('is the serving side at 10 under side-out scoring, never the receiver', () => {
    expect(pointFlag(at({ points: [10, 4], server: 0 }), doubles).gamePoint).toBe('a');
    expect(pointFlag(at({ points: [10, 4], server: 1 }), doubles).gamePoint).toBeNull();
    expect(pointFlag(at({ points: [10, 10], server: 0 }), doubles).gamePoint).toBeNull();
    expect(pointFlag(at({ points: [11, 10], server: 0 }), doubles).gamePoint).toBe('a');
  });
  it('is either side under rally scoring, and nobody once the match is over', () => {
    expect(pointFlag(at({ points: [7, 14], server: 0 }, singles), singles)).toEqual({ gamePoint: 'b', matchPoint: true });
    expect(pointFlag(at({ points: [7, 14], server: 0, matchOver: true }, singles), singles).gamePoint).toBeNull();
  });
  it('is both sides at a golden point under rally scoring', () => {
    const golden: ScoringRules = { ...singles, winBy: 1, goldenPointAt: 14 };
    expect(pointFlag(at({ points: [14, 14], server: 0 }, golden), golden).gamePoint).toBe('both');
  });
  it('knows a match point', () => {
    expect(pointFlag(at({ points: [10, 4], server: 0, gamesWon: [1, 0] }), doubles).matchPoint).toBe(true);
    expect(pointFlag(at({ points: [10, 4], server: 0, gamesWon: [0, 1] }), doubles).matchPoint).toBe(false);
  });
});

describe('labels and links', () => {
  it('writes rounds', () => {
    expect(roundText({ kind: 'quarter_final', group: null, number: 1 })).toBe('Quarter-final 1');
    expect(roundText({ kind: 'group', group: 1, number: null })).toBe('Group B');
    expect(roundText({ kind: 'final', group: null, number: null })).toBe('Final');
  });
  it('turns a court link into an embeddable player', () => {
    expect(embedUrlOf('https://youtube.com/live/flexon-court-1')).toBe('https://www.youtube-nocookie.com/embed/flexon-court-1?autoplay=1&playsinline=1');
    expect(embedUrlOf('https://www.youtube.com/watch?v=abc123')).toContain('/embed/abc123');
    expect(embedUrlOf('https://youtu.be/xyz')).toContain('/embed/xyz');
    expect(embedUrlOf('https://youtube.com/')).toBeNull();
  });
});
