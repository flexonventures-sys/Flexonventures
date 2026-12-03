import type { Schedule, ScheduleConfig, ScheduleFixture, ScheduleSlot } from '@/contract/rules';

const MINUTE = 60_000;

/** Every slot start in the days given, as epoch milliseconds: a match must end by the day's end. */
function slotStarts(config: ScheduleConfig): number[] {
  const length = config.matchMinutes * MINUTE;
  const starts: number[] = [];
  for (const day of config.days) {
    const end = Date.parse(day.endsAt);
    for (let t = Date.parse(day.startsAt); t + length <= end; t += length) starts.push(t);
  }
  return starts;
}

/**
 * Puts fixtures on courts, slot by slot, from the first match time of each day.
 *
 * - Nobody is on two courts at once (the prototype's generator double-booked).
 * - A match whose players have had less than `minRestMinutes` (21.G: 10)
 *   waits when another match can go on; it is played without the rest only
 *   when the court would stay empty.
 * - A fixture with `after` starts only when the fixtures that feed it are over.
 * - Fixtures are taken in the order given; what does not fit is `unscheduled`.
 */
export function buildSchedule(fixtures: readonly ScheduleFixture[], config: ScheduleConfig): Schedule {
  const length = config.matchMinutes * MINUTE;
  const minRest = (config.minRestMinutes ?? 10) * MINUTE;
  const known = new Set(fixtures.map((f) => f.id));
  const endOf = new Map<string, number>();
  const lastEnd = new Map<string, number>();
  let waiting = [...fixtures];
  const slots: ScheduleSlot[] = [];

  for (const start of slotStarts(config)) {
    const playing = new Set<string>();
    // A feeder outside the list was played earlier; one inside it must have ended by now.
    const fed = (f: ScheduleFixture) =>
      (f.after ?? []).every((id) => !known.has(id) || (endOf.get(id) ?? Infinity) <= start);
    const free = (f: ScheduleFixture) => f.participants.every((p) => !playing.has(p));
    const rested = (f: ScheduleFixture) => f.participants.every((p) => start - (lastEnd.get(p) ?? -Infinity) >= minRest);

    for (let court = 1; court <= config.courts; court++) {
      const ready = waiting.filter((f) => fed(f) && free(f));
      const pick = ready.find(rested) ?? ready[0];
      if (!pick) break;
      waiting = waiting.filter((f) => f !== pick);
      pick.participants.forEach((p) => playing.add(p));
      endOf.set(pick.id, start + length);
      slots.push({
        fixtureId: pick.id,
        court,
        startsAt: new Date(start).toISOString(),
        endsAt: new Date(start + length).toISOString(),
        participants: [...pick.participants],
      });
    }
    playing.forEach((p) => lastEnd.set(p, start + length));
  }
  return { slots, unscheduled: waiting.map((f) => f.id) };
}
