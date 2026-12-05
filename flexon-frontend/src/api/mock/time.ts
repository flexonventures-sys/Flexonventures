/** Venue wall-clock time and instants, for any IANA zone. The mock's own helpers: text formats are `src/lib/format`. */
import type { Instant, LocalDate } from '../../contract';

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export const iso = (ms: number): Instant => new Date(ms).toISOString();

const formatters = new Map<string, Intl.DateTimeFormat>();
function parts(ms: number, timeZone: string): Record<string, number> {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    formatters.set(timeZone, formatter);
  }
  return Object.fromEntries(formatter.formatToParts(new Date(ms)).map((part) => [part.type, Number(part.value)]));
}

/** The zone's wall clock at `ms`, read as if it were UTC: the difference from `ms` is the zone's offset then. */
function wallAsUtc(ms: number, timeZone: string): number {
  const p = parts(ms, timeZone);
  return Date.UTC(p.year ?? 1970, (p.month ?? 1) - 1, p.day ?? 1, p.hour ?? 0, p.minute ?? 0, p.second ?? 0);
}

/** The calendar day at the venue of an instant. */
export function venueDate(at: number | string, timeZone: string): LocalDate {
  const ms = typeof at === 'number' ? at : Date.parse(at);
  return new Date(wallAsUtc(ms, timeZone)).toISOString().slice(0, 10);
}

/** The instant of a wall-clock time ("15:00" or "14:41:18") on a calendar day at the venue. */
export function venueInstant(date: LocalDate, time: string, timeZone: string): number {
  const [hours = 0, minutes = 0, seconds = 0] = time.split(':').map(Number);
  const wall = Date.parse(`${date}T00:00:00.000Z`) + hours * HOUR + minutes * MINUTE + seconds * 1000;
  // Two passes settle the offset on days when the zone's clocks change.
  let guess = wall - (wallAsUtc(wall, timeZone) - wall);
  guess = wall - (wallAsUtc(guess, timeZone) - guess);
  return guess;
}

/** The calendar day `days` after `date`. */
export const addDays = (date: LocalDate, days: number): LocalDate => new Date(Date.parse(`${date}T00:00:00.000Z`) + days * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: LocalDate, to: LocalDate): number => Math.round((Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / DAY);
