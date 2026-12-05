/**
 * Venue clock helpers for the schedule views. Kolkata is UTC+5:30 with no daylight saving; the API sends
 * instants in UTC and local times as "09:00". Pure text and date arithmetic, no rules.
 */
const OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

/** The venue date of an instant: "2026-10-24". */
export const venueDate = (instant: string): string => new Date(Date.parse(instant) + OFFSET_MS).toISOString().slice(0, 10);

/** The venue clock of an instant: "09:30". */
export const venueClock = (instant: string): string => new Date(Date.parse(instant) + OFFSET_MS).toISOString().slice(11, 16);

/** The instant of a venue date and clock. */
export const instantAt = (date: string, clock: string): string => new Date(Date.parse(`${date}T${clock}:00.000Z`) - OFFSET_MS).toISOString();

/** "09:30" as "9:30 AM". */
export function clock12(clock: string): string {
  const [h = 0, m = 0] = clock.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, '0')} ${suffix}`;
}

/** Every calendar date from `start` to `end`, both included. */
export function datesBetween(start: string, end: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(`${start}T00:00:00Z`); t <= Date.parse(`${end}T00:00:00Z`); t += DAY_MS) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

/** Clock times from `from` to before `until`, every `step` minutes. */
export function clocksFrom(from: string, step: number, until = '21:00'): string[] {
  const toMin = (c: string) => {
    const [h = 0, m = 0] = c.split(':').map(Number);
    return h * 60 + m;
  };
  const out: string[] = [];
  for (let m = toMin(from); m < toMin(until); m += Math.max(step, 5)) out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  return out;
}

/** True when two spans overlap. */
export const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) => Date.parse(aStart) < Date.parse(bEnd) && Date.parse(bStart) < Date.parse(aEnd);
