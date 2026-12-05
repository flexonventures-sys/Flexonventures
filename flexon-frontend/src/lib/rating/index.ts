import type { MatchResult, RatingOptions, SideRatings } from '@/contract/rules';

/** The rating a side plays at: the player's own in singles, the pair average in doubles. */
export function sideRating(ratings: readonly number[]): number {
  return ratings.reduce((sum, r) => sum + r, 0) / ratings.length;
}

/**
 * The share of games a side is expected to win against an opponent (the Elo
 * curve). Equal ratings give 0.5; one `spread` higher gives 10 games to 1.
 */
export function expectedScore(rating: number, opponent: number, options: RatingOptions = {}): number {
  return 1 / (1 + 10 ** ((opponent - rating) / (options.spread ?? 1)));
}

const clampRound = (rating: number, min: number, max: number) =>
  Math.round(Math.min(max, Math.max(min, rating)) * 100) / 100;

/**
 * New Flexon ratings after a match (L-08, audit question 11). Each side moves
 * by K × (share of games won − share expected); partners move by the same
 * amount; ratings stay within 2.00 to 6.00 and keep two decimals. A walkover
 * changes nothing, because nobody played.
 */
export function rateMatch(
  ratings: SideRatings,
  result: Pick<MatchResult, 'gamesWon' | 'walkover'>,
  options: RatingOptions = {},
): SideRatings {
  const { k = 0.1, min = 2, max = 6 } = options;
  const games = result.gamesWon[0] + result.gamesWon[1];
  if (result.walkover || games === 0) return [[...ratings[0]], [...ratings[1]]];
  const expected = expectedScore(sideRating(ratings[0]), sideRating(ratings[1]), options);
  const change = k * (result.gamesWon[0] / games - expected);
  return [
    ratings[0].map((r) => clampRound(r + change, min, max)),
    ratings[1].map((r) => clampRound(r - change, min, max)),
  ];
}
