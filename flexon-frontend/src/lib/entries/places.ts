import type {
  CategoryLimit,
  EntryStatus,
  PlaceEntry,
  Places,
  PlacesOptions,
  PlacesSummary,
} from '@/contract/rules';

const DEFAULT_HOLDING: readonly EntryStatus[] = ['confirmed', 'pending_partner', 'pending_review'];

function countPlaces(
  entries: readonly PlaceEntry[],
  category: CategoryLimit,
  holding: readonly EntryStatus[],
): Places {
  const own = entries.filter((e) => e.categoryId === category.id);
  const taken = own.filter((e) => holding.includes(e.status)).length;
  return {
    max: category.max,
    taken,
    // "Add an entry" at the desk can go past the limit; places left never goes below zero.
    left: Math.max(0, category.max - taken),
    waitlisted: own.filter((e) => e.status === 'waitlist').length,
    isFull: taken >= category.max,
  };
}

/**
 * Places taken and left, for each category and for the tournament (C-13:
 * always derived from the entries, never stored). An entry holds a place while
 * it is confirmed or waiting for a partner or a review; the waitlist does not.
 * The tournament is full only when every category is.
 */
export function places(
  entries: readonly PlaceEntry[],
  categories: readonly CategoryLimit[],
  options: PlacesOptions = {},
): PlacesSummary {
  const holding = options.holding ?? DEFAULT_HOLDING;
  const byCategory: Record<string, Places> = {};
  const total: Places = { max: 0, taken: 0, left: 0, waitlisted: 0, isFull: categories.length > 0 };
  for (const category of categories) {
    const counted = countPlaces(entries, category, holding);
    byCategory[category.id] = counted;
    total.max += counted.max;
    total.taken += counted.taken;
    total.left += counted.left;
    total.waitlisted += counted.waitlisted;
    total.isFull = total.isFull && counted.isFull;
  }
  return { byCategory, total };
}

/** True when a category has reached its limit. */
export function isFull(
  entries: readonly PlaceEntry[],
  category: CategoryLimit,
  options: PlacesOptions = {},
): boolean {
  return countPlaces(entries, category, options.holding ?? DEFAULT_HOLDING).isFull;
}

/**
 * The waitlist of a category in order (audit question 19): first come, first
 * served by payment time. Entries that have not paid come after those that
 * have. Ties go to the entry made first, then to the lower id.
 */
export function waitlist(entries: readonly PlaceEntry[], categoryId: string): PlaceEntry[] {
  const paidAt = (e: PlaceEntry) => (e.paidAt === null ? Number.POSITIVE_INFINITY : Date.parse(e.paidAt));
  return entries
    .filter((e) => e.categoryId === categoryId && e.status === 'waitlist')
    .sort((x, y) => {
      const [px, py] = [paidAt(x), paidAt(y)];
      if (px !== py) return px < py ? -1 : 1;
      return Date.parse(x.createdAt) - Date.parse(y.createdAt) || (x.id < y.id ? -1 : 1);
    });
}

/**
 * Who is offered a place now: the first complete entries of the waitlist, as
 * many as there are places left (D-18). An incomplete entry keeps its position
 * and is passed over until its partner confirms. The organiser confirms each
 * offer; nothing here changes an entry.
 */
export function promotions(
  entries: readonly PlaceEntry[],
  category: CategoryLimit,
  options: PlacesOptions = {},
): string[] {
  const { left } = countPlaces(entries, category, options.holding ?? DEFAULT_HOLDING);
  return waitlist(entries, category.id)
    .filter((e) => e.isComplete !== false)
    .slice(0, left)
    .map((e) => e.id);
}
