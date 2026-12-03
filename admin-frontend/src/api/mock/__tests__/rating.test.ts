/** D-28: players are not rated until 5 completed matches; ranking lists put them after every rated player. */
import { RATING_POLICY, isRated } from '../../../contract';

import { createTestMock, must } from './harness';

describe('Not rated yet (D-28)', () => {
  it('rates a player from the fifth completed match', () => {
    expect(RATING_POLICY.ratedAfterMatches).toBe(5);
    expect(isRated({ stats: { played: 4 } })).toBe(false);
    expect(isRated({ stats: { played: 5 } })).toBe(true);
  });

  it.each(['win_rate', 'rating'] as const)('ranks unrated players last by %s', async (sort) => {
    const { api } = createTestMock();
    const items = (await must(api.players.list({ sort, limit: 100 }))).items;
    const firstUnrated = items.findIndex((p) => !isRated(p));
    expect(firstUnrated).toBeGreaterThan(0);
    expect(items.slice(firstUnrated).every((p) => !isRated(p))).toBe(true);
    expect(
      items
        .filter((p) => !isRated(p))
        .map((p) => p.id)
        .sort(),
    ).toEqual(['megha-paul', 'rajat-bagchi', 'soham-kundu']);
  });
});
