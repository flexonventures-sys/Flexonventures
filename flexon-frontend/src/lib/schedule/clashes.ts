import type { Clash, ClashOptions, MoveResult, ScheduleSlot } from '@/contract/rules';

const MINUTE = 60_000;

/**
 * Every clash in a schedule: two matches on one court at once, one player or
 * team on two courts at once, one player or team with no rest between two
 * matches, or with less than the minimum rest (21.G). Each pair of fixtures
 * is listed once per kind, the earlier first.
 */
export function findClashes(slots: readonly ScheduleSlot[], options: ClashOptions = {}): Clash[] {
  const rest = (options.restMinutes ?? 0) * MINUTE;
  const minRest = (options.minRestMinutes ?? 10) * MINUTE;
  const timed = slots
    .map((slot) => ({ slot, start: Date.parse(slot.startsAt), end: Date.parse(slot.endsAt) }))
    .sort((x, y) => x.start - y.start || (x.slot.fixtureId < y.slot.fixtureId ? -1 : 1));
  const clashes: Clash[] = [];

  timed.forEach((first, i) => {
    for (let j = i + 1; j < timed.length; j += 1) {
      const second = timed[j] as (typeof timed)[number];
      // Sorted by start: from here on every match is far enough away.
      if (second.start - first.end > Math.max(rest, minRest)) break;
      const fixtureIds: [string, string] = [first.slot.fixtureId, second.slot.fixtureId];
      const shared = first.slot.participants.filter((p) => second.slot.participants.includes(p));
      const overlap = second.start < first.end;
      if (overlap && first.slot.court === second.slot.court) {
        clashes.push({ type: 'court', fixtureIds, court: first.slot.court, participants: [] });
      }
      if (shared.length === 0) continue;
      if (overlap) {
        clashes.push({ type: 'participant', fixtureIds, court: null, participants: shared });
      } else if (second.start - first.end <= rest) {
        clashes.push({ type: 'back_to_back', fixtureIds, court: null, participants: shared });
      } else if (second.start - first.end < minRest) {
        clashes.push({ type: 'rest', fixtureIds, court: null, participants: shared });
      }
    }
  });
  return clashes;
}

/**
 * Moves a match to a new start and court, keeping its length, and returns the
 * clashes the match now has. The move is made either way: the organiser sees
 * the clashes and decides.
 */
export function moveSlot(
  slots: readonly ScheduleSlot[],
  fixtureId: string,
  to: { startsAt: string; court: number },
  options: ClashOptions = {},
): MoveResult {
  const current = slots.find((s) => s.fixtureId === fixtureId);
  if (!current) throw new RangeError(`No match "${fixtureId}" in this schedule`);
  const length = Date.parse(current.endsAt) - Date.parse(current.startsAt);
  const start = Date.parse(to.startsAt);
  const moved: ScheduleSlot = {
    ...current,
    court: to.court,
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + length).toISOString(),
  };
  const next = slots.map((s) => (s === current ? moved : s));
  const clashes = findClashes(next, options).filter((c) => c.fixtureIds.includes(fixtureId));
  return { slots: next, clashes };
}
