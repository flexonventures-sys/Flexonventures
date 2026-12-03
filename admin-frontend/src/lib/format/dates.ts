import type { DateFormatOptions, WhenFormatOptions } from '@/contract/rules';

/** The venue zone when none is passed. Never the device's zone. */
export const DEFAULT_TIME_ZONE = 'Asia/Kolkata';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MS = 86_400_000;
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

interface LocalDate {
  year: number;
  /** 1 to 12. */
  month: number;
  day: number;
}
interface LocalTime extends LocalDate {
  /** 0 to 23. */
  hour: number;
  minute: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/** The wall-clock fields of an instant in a zone. Intl is used for the zone only, never for the text. */
function localTime(instant: string, timeZone: string): LocalTime {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    });
    formatters.set(timeZone, formatter);
  }
  const fields: Record<string, number> = {};
  for (const part of formatter.formatToParts(new Date(instant))) fields[part.type] = Number(part.value);
  return {
    year: fields.year as number,
    month: fields.month as number,
    day: fields.day as number,
    hour: (fields.hour as number) % 24,
    minute: fields.minute as number,
  };
}

/** A calendar date ("2026-10-24") is taken as written; an instant is read in the zone. */
function localDate(value: string, timeZone: string): LocalDate {
  const date = DATE_ONLY.exec(value);
  if (date) return { year: Number(date[1]), month: Number(date[2]), day: Number(date[3]) };
  return localTime(value, timeZone);
}

const monthOf = (d: LocalDate) => MONTHS[d.month - 1] as string;
const dayMonth = (d: LocalDate) => `${d.day} ${monthOf(d)}`;
const yearSuffix = (d: LocalDate, show: boolean) => (show ? ` ${d.year}` : '');

/** Whether to write the year of `d`: as asked, or when it is not the year of `now`. */
function showsYear(d: LocalDate, options: DateFormatOptions, timeZone: string): boolean {
  if (options.year !== undefined) return options.year;
  return options.now !== undefined && d.year !== localTime(options.now, timeZone).year;
}

function clock(t: LocalTime): { time: string; half: 'AM' | 'PM' } {
  const hour = t.hour % 12 === 0 ? 12 : t.hour % 12;
  return { time: `${hour}:${String(t.minute).padStart(2, '0')}`, half: t.hour < 12 ? 'AM' : 'PM' };
}

/** "3:00 PM": 12-hour time in the venue zone. */
export function formatTime(instant: string, timeZone: string = DEFAULT_TIME_ZONE): string {
  const { time, half } = clock(localTime(instant, timeZone));
  return `${time} ${half}`;
}

/** "2:30 to 3:00 PM"; AM or PM is written twice when the range crosses noon or midnight. */
export function formatTimeRange(
  start: string,
  end: string,
  timeZone: string = DEFAULT_TIME_ZONE,
): string {
  const [from, to] = [clock(localTime(start, timeZone)), clock(localTime(end, timeZone))];
  const first = from.half === to.half ? from.time : `${from.time} ${from.half}`;
  return `${first} to ${to.time} ${to.half}`;
}

/** "24 Oct", or "24 Oct 2026" with the year. Takes a calendar date or an instant. */
export function formatDate(value: string, options: DateFormatOptions = {}): string {
  const timeZone = options.timeZone ?? DEFAULT_TIME_ZONE;
  const d = localDate(value, timeZone);
  return `${dayMonth(d)}${yearSuffix(d, showsYear(d, options, timeZone))}`;
}

/** "24 to 25 Oct", "28 Sep to 1 Oct", "5 to 7 Dec 2025", "30 Dec 2026 to 2 Jan 2027". */
export function formatDateRange(start: string, end: string, options: DateFormatOptions = {}): string {
  const timeZone = options.timeZone ?? DEFAULT_TIME_ZONE;
  const [a, b] = [localDate(start, timeZone), localDate(end, timeZone)];
  if (a.year !== b.year) return `${dayMonth(a)} ${a.year} to ${dayMonth(b)} ${b.year}`;
  const year = yearSuffix(b, showsYear(b, options, timeZone));
  if (a.month !== b.month) return `${dayMonth(a)} to ${dayMonth(b)}${year}`;
  if (a.day !== b.day) return `${a.day} to ${dayMonth(b)}${year}`;
  return `${dayMonth(b)}${year}`;
}

/** "Today", "Tomorrow" or "Yesterday" for a date next to `now` in the zone, else null. */
function relativeDay(d: LocalDate, now: string, timeZone: string): string | null {
  const today = localTime(now, timeZone);
  const days = (Date.UTC(d.year, d.month - 1, d.day) - Date.UTC(today.year, today.month - 1, today.day)) / DAY_MS;
  return days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : days === -1 ? 'Yesterday' : null;
}

/** "Today, 3:00 PM, Court 2", "Tomorrow, 10:00 AM", "24 Oct, 3:00 PM". */
export function formatWhen(instant: string, now: string, options: WhenFormatOptions = {}): string {
  const timeZone = options.timeZone ?? DEFAULT_TIME_ZONE;
  const day = relativeDay(localTime(instant, timeZone), now, timeZone) ?? formatDate(instant, { timeZone, now });
  const court = options.court === undefined ? '' : `, Court ${options.court}`;
  return `${day}, ${formatTime(instant, timeZone)}${court}`;
}

/** The heading of a day: "Today, 30 Sep", "Tomorrow, 1 Oct", else "24 Oct". */
export function formatDay(value: string, now: string, timeZone: string = DEFAULT_TIME_ZONE): string {
  const relative = relativeDay(localDate(value, timeZone), now, timeZone);
  if (relative === null) return formatDate(value, { timeZone, now });
  return `${relative}, ${formatDate(value, { timeZone, year: false })}`;
}

/**
 * Time left as "18:42" (minutes and seconds), or "1:05:00" from an hour up.
 * A started second counts as a whole one, so "00:00" shows only at the end.
 */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  const [hours, minutes, seconds] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60];
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds)}` : `${two(minutes)}:${two(seconds)}`;
}
