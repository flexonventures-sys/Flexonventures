import type { DayMatch, DaySummary } from '@/contract/rules';

/**
 * The organiser's Today tiles: played of total, matches on court, the next
 * start, and whether the day is on time. The day is late when the next match
 * that has not started is past its scheduled start, by that many whole minutes.
 */
export function daySummary(matches: readonly DayMatch[], now: string): DaySummary {
  const starts = matches
    .filter((m) => m.status === 'upcoming')
    .map((m) => Date.parse(m.startsAt))
    .sort((a, b) => a - b);
  const next = starts[0];
  const lateMinutes =
    next === undefined ? 0 : Math.max(0, Math.floor((Date.parse(now) - next) / 60_000));
  return {
    played: matches.filter((m) => m.status === 'done').length,
    total: matches.length,
    onCourt: matches.filter((m) => m.status === 'live').length,
    nextStart: next === undefined ? null : new Date(next).toISOString(),
    onTime: lateMinutes === 0,
    lateMinutes,
  };
}
