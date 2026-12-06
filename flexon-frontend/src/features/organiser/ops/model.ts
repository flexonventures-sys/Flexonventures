/**
 * What the organiser operations views work out from API answers: names, the Up next start offers, the
 * slots of the Move sheet and the sentence of an activity-log row. No rules maths: that is the API's.
 */
import type { OutputOf } from '@/api/hooks';
import { orgOps } from '@/copy/organiser-ops';
import { formatTime } from '@/lib/format';
import type { GameScore } from '@/ui';

export type DayBoard = OutputOf<'organiser', 'getDayBoard'>;
export type CourtBoard = DayBoard['courts'][number];
export type NeedsYouItem = DayBoard['needsYou'][number];
export type MatchView = OutputOf<'matches', 'get'>;
export type AuditEntry = OutputOf<'audit', 'list'>['items'][number];
export type AuditAction = AuditEntry['action'];
export type ReviewItem = OutputOf<'entries', 'listReviews'>['items'][number];
export type RefundView = OutputOf<'payments', 'listRefunds'>['items'][number];
export type EntryView = OutputOf<'entries', 'get'>;

/** Asia/Kolkata is UTC+5:30 all year. */
const VENUE_OFFSET_MIN = 330;
const MINUTE = 60_000;

export const sideNames = (m: Pick<MatchView, 'sideNames'>): [string, string] => [m.sideNames[0] ?? orgOps.match.tbd, m.sideNames[1] ?? orgOps.match.tbd];
export const versus = (m: Pick<MatchView, 'sideNames'>): string => sideNames(m).join(' v ');
export const isDecided = (m: { sides: readonly { entryId: string | null }[] }): boolean => m.sides.every((s) => s.entryId !== null);

/** "Men's doubles open, Quarter-final 1". */
export function roundText(round: MatchView['round']): string {
  switch (round.kind) {
    case 'group':
      return round.group === null ? 'Group' : `Group ${String.fromCharCode(65 + round.group)}`;
    case 'quarter_final':
      return round.number ? `Quarter-final ${round.number}` : 'Quarter-final';
    case 'semi_final':
      return round.number ? `Semi-final ${round.number}` : 'Semi-final';
    case 'final':
      return 'Final';
    case 'tie':
      return round.number ? `Round ${round.number}` : 'Tie';
    case 'round':
      return round.number ? `Round ${round.number}` : 'Round';
    default:
      return 'Knockout';
  }
}
export const categoryLine = (m: Pick<MatchView, 'categoryName' | 'round'>): string => `${m.categoryName}, ${roundText(m.round)}`;

export const games = (list: readonly (readonly [number, number])[]): GameScore[] => list.map(([a, b]) => ({ a, b }));
export const gamesText = (list: readonly (readonly [number, number])[]): string => list.map(([a, b]) => `${a}–${b}`).join(', ');

/**
 * Which court each match of Up next may start on now: its own court when that is free, else the first
 * free court no earlier match took. Undecided matches get none.
 */
export function startOffers(courts: readonly { court: number; state: CourtBoard['state'] }[], upNext: readonly { id: string; court: number; sides: readonly { entryId: string | null }[] }[]): Map<string, number> {
  const free = courts.filter((c) => c.state === 'free').map((c) => c.court);
  const offers = new Map<string, number>();
  for (const m of upNext) {
    if (free.length === 0) break;
    if (!isDecided(m)) continue;
    const own = free.indexOf(m.court);
    const at = own >= 0 ? own : 0;
    const court = free[at];
    if (court === undefined) continue;
    offers.set(m.id, court);
    free.splice(at, 1);
  }
  return offers;
}

/** Minutes of the venue day of an instant (0 is midnight in Kolkata). */
export function venueMinutes(instant: string): number {
  const d = new Date(Date.parse(instant) + VENUE_OFFSET_MIN * MINUTE);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

/** The instant of a minute of the venue day of `sameDayAs`. */
export function venueInstant(sameDayAs: string, minutes: number): string {
  const d = new Date(Date.parse(sameDayAs) + VENUE_OFFSET_MIN * MINUTE);
  const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return new Date(midnight + (minutes - VENUE_OFFSET_MIN) * MINUTE).toISOString();
}

/** The Move sheet's times: every quarter hour from 7 AM to 10 PM on the match's day, its own time included. */
export function moveSlots(scheduledAt: string): { value: string; label: string }[] {
  const slots: { value: string; label: string }[] = [];
  for (let m = 7 * 60; m <= 22 * 60; m += 15) {
    const value = venueInstant(scheduledAt, m);
    slots.push({ value, label: formatTime(value) });
  }
  const own = new Date(scheduledAt).toISOString();
  if (!slots.some((s) => s.value === own)) slots.push({ value: own, label: formatTime(own) });
  return slots.sort((a, b) => a.value.localeCompare(b.value));
}

type Json = AuditEntry['before'];
const field = (value: Json, key: string): unknown => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>)[key] : undefined);

function slotText(value: Json): string | null {
  const at = field(value, 'scheduledAt');
  const court = field(value, 'court');
  if (typeof at !== 'string' && typeof court !== 'number') return null;
  if (typeof at !== 'string') return orgOps.match.court(court as number);
  return orgOps.audit.slot(formatTime(at), typeof court === 'number' ? court : null);
}

function gamesOf(value: Json): string | null {
  const list = field(value, 'games');
  if (!Array.isArray(list)) return null;
  const pairs = list.filter((g): g is [number, number] => Array.isArray(g) && g.length === 2 && g.every((n) => typeof n === 'number'));
  return pairs.length ? gamesText(pairs) : null;
}

/** One activity-log row as words: "Moved: 12:30 PM, Court 4 to 1:00 PM, Court 3". */
export function auditSentence(entry: Pick<AuditEntry, 'action' | 'before' | 'after' | 'reason'>): string {
  const what: string = orgOps.audit[entry.action];
  let detail: string | null = null;
  if (entry.action === 'move' || entry.action === 'court_change' || entry.action === 'tie_move') {
    const [a, b] = [slotText(entry.before), slotText(entry.after)];
    detail = a && b ? orgOps.audit.from(a, b) : (b ?? a);
  } else if (entry.action === 'correct') {
    const [a, b] = [gamesOf(entry.before), gamesOf(entry.after)];
    detail = a && b ? orgOps.audit.games(a, b) : null;
  } else if (entry.action === 'match_call') {
    detail = slotText(entry.after);
  } else if (entry.action === 'call_extend') {
    const minutes = field(entry.after, 'extendedMinutes');
    const at = field(entry.after, 'gameForfeitAt') ?? field(entry.after, 'matchForfeitAt');
    detail = typeof minutes === 'number' ? orgOps.audit.extendBy(minutes, typeof at === 'string' ? formatTime(at) : null) : null;
  } else if (entry.action === 'check_in') {
    detail = field(entry.after, 'isPresent') === true ? orgOps.audit.present : orgOps.audit.notPresent;
  } else if (entry.action === 'site_edit') {
    // D-31: the business that changed, or the new order.
    const title = field(entry.after, 'title');
    detail = typeof title === 'string' ? title : field(entry.after, 'order') ? orgOps.audit.siteOrder : null;
  } else if (entry.action === 'forfeit') {
    const kind = field(entry.after, 'kind');
    detail = kind === 'game_forfeit' || kind === 'match_forfeit' ? orgOps.match.outcome[kind] : null;
  }
  const parts = [detail, entry.reason].filter((p): p is string => Boolean(p));
  return parts.length ? `${what}: ${parts.join('. ')}` : what;
}

/** The log filters of the drawer: each is one audit action. */
export const LOG_FILTERS = {
  all: null,
  starts: 'match_start',
  moves: 'move',
  forfeits: 'forfeit',
  corrections: 'correct',
} as const satisfies Record<string, AuditAction | null>;
export type LogFilter = keyof typeof LOG_FILTERS;
