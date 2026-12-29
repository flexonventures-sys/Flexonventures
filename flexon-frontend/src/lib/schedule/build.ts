import type { Schedule, ScheduleConfig, ScheduleFixture, ScheduleSlot } from '@/contract/rules';

const MINUTE = 60_000;

/**
 * Every slot start in the days given, as epoch milliseconds: a match must end by the day's end. A category's own
 * session (`notBefore`) adds slots from its own start, so a 6:15 PM session begins at 6:15 PM whatever the grid.
 */
function slotStarts(config: ScheduleConfig, fixtures: readonly ScheduleFixture[]): number[] {
  const length = config.matchMinutes * MINUTE;
  const anchors = [...new Set(fixtures.flatMap((f) => (f.notBefore ? [Date.parse(f.notBefore)] : [])))];
  const starts = new Set<number>();
  for (const day of config.days) {
    const [open, end] = [Date.parse(day.startsAt), Date.parse(day.endsAt)];
    for (const from of [open, ...anchors.filter((a) => a > open && a < end)]) for (let t = from; t + length <= end; t += length) starts.add(t);
  }
  return [...starts].sort((a, b) => a - b);
}

/**
 * Puts fixtures on courts, slot by slot, from the first match time of each day.
 *
 * - Nobody is on two courts at once (the prototype's generator double-booked).
 * - A match whose players have had less than `minRestMinutes` (21.G: 10)
 *   waits when another match can go on; it is played without the rest only
 *   when the court would stay empty.
 * - A fixture with `after` starts only when the fixtures that feed it are over.
 * - A fixture with a session (`notBefore`, `notAfter`) is played inside it.
 * - Fixtures are taken in the order given; what does not fit is `unscheduled`.
 */
export function buildSchedule(fixtures: readonly ScheduleFixture[], config: ScheduleConfig): Schedule {
  const length = config.matchMinutes * MINUTE;
  const minRest = (config.minRestMinutes ?? 10) * MINUTE;
  const known = new Set(fixtures.map((f) => f.id));
  const endOf = new Map<string, number>();
  const lastEnd = new Map<string, number>();
  const courtFreeAt = new Map<number, number>();
  const window = new Map(fixtures.map((f) => [f.id, [f.notBefore ? Date.parse(f.notBefore) : -Infinity, f.notAfter ? Date.parse(f.notAfter) : Infinity] as const]));
  const waiting = [...fixtures];
  const slots: ScheduleSlot[] = [];

  for (const start of slotStarts(config, fixtures)) {
    if (waiting.length === 0) break;
    // A feeder outside the list was played earlier; one inside it must have ended by now.
    const fed = (f: ScheduleFixture) =>
      (f.after ?? []).every((id) => !known.has(id) || (endOf.get(id) ?? Infinity) <= start);
    const day = config.days.find((d) => start >= Date.parse(d.startsAt) && start < Date.parse(d.endsAt));
    const inSession = (f: ScheduleFixture) => {
      const [from, to] = f.notBefore || f.notAfter ? (window.get(f.id) ?? [-Infinity, Infinity]) : [day?.openFrom ? Date.parse(day.openFrom) : -Infinity, day?.openUntil ? Date.parse(day.openUntil) : Infinity];
      return start >= from && start + length <= to;
    };
    const free = (f: ScheduleFixture) => f.participants.every((p) => (lastEnd.get(p) ?? -Infinity) <= start);
    const rested = (f: ScheduleFixture) => f.participants.every((p) => start - (lastEnd.get(p) ?? -Infinity) >= minRest);

    for (let court = 1; court <= config.courts; court++) {
      if ((courtFreeAt.get(court) ?? -Infinity) > start) continue;
      // The first match that can go on with everyone rested, else the first that can go on at all.
      let pick: ScheduleFixture | undefined;
      for (const f of waiting) {
        if (!inSession(f) || !free(f) || !fed(f)) continue;
        pick ??= f;
        if (!rested(f)) continue;
        pick = f;
        break;
      }
      if (!pick) break;
      waiting.splice(waiting.indexOf(pick), 1);
      endOf.set(pick.id, start + length);
      courtFreeAt.set(court, start + length);
      pick.participants.forEach((p) => lastEnd.set(p, start + length));
      slots.push({
        fixtureId: pick.id,
        court,
        startsAt: new Date(start).toISOString(),
        endsAt: new Date(start + length).toISOString(),
        participants: [...pick.participants],
      });
    }
  }
  return { slots, unscheduled: waiting.map((f) => f.id) };
}
