/**
 * ORG-TICKER (D-35): the pure part of the sliding text editor. A message's sheet holds a draft (text, a link as one
 * choice, on or off, a start and an end as a venue date and time); these turn it into the contract's message and back,
 * check it as the backend will, and move an item in the order. No reads, no clock: `now` comes in.
 */
import { TICKER_TEXT_MAX, TickerRouteSchema, type TickerLink, type TickerSlot } from '@/contract';
import { formatDate, formatTime } from '@/lib/format';

export type Slot = TickerSlot;
export type Message = Extract<Slot, { kind: 'message' }>;

/** The venue is in Kolkata (+05:30, no daylight saving): times the organiser picks are the venue's. */
const VENUE_OFFSET = '+05:30';
const OFFSET_MS = 330 * 60_000;

/** Every half hour of the day, "HH:MM", for the time choices. */
export const HALF_HOURS: string[] = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
/** "4:30 PM" for "16:30". */
export const timeLabel = (hhmm: string) => formatTime(new Date(`2026-01-01T${hhmm}:00${VENUE_OFFSET}`).toISOString());

/** The instant of a venue date and time; an empty time is the start of the day (start) or its last minute (end). */
export function toInstant(date: string, time: string, edge: 'start' | 'end'): string | null {
  if (!date) return null;
  return new Date(`${date}T${time || (edge === 'start' ? '00:00' : '23:59')}:00${VENUE_OFFSET}`).toISOString();
}
/** The venue date and time of an instant: a time that is not on the half hour, or the end of day, shows as no time. */
export function fromInstant(instant: string | null): { date: string; time: string } {
  if (!instant) return { date: '', time: '' };
  const local = new Date(Date.parse(instant) + OFFSET_MS).toISOString();
  const time = local.slice(11, 16);
  return { date: local.slice(0, 10), time: HALF_HOURS.includes(time) && time !== '00:00' ? time : '' };
}

/** A link as one choice of the picker: 'none', 'route:/play' or 'tournament:<id>'. */
export function linkValue(link: TickerLink | null): string {
  return link === null ? 'none' : link.type === 'route' ? `route:${link.path}` : `tournament:${link.tournamentId}`;
}
export function linkOf(value: string): TickerLink | null {
  if (value.startsWith('route:')) {
    const path = TickerRouteSchema.safeParse(value.slice('route:'.length));
    return path.success ? { type: 'route', path: path.data } : null;
  }
  if (value.startsWith('tournament:')) return { type: 'tournament', tournamentId: value.slice('tournament:'.length) as Extract<TickerLink, { type: 'tournament' }>['tournamentId'] };
  return null;
}

export type Draft = { id: string; text: string; link: string; enabled: boolean; startDate: string; startTime: string; endDate: string; endTime: string };
export type DraftErrors = { text?: 'empty' | 'long'; startTime?: 'no_date'; endTime?: 'no_date'; endDate?: 'before_start' };

export function draftOf(m: Message): Draft {
  const [s, e] = [fromInstant(m.startsAt), fromInstant(m.endsAt)];
  return { id: m.id, text: m.text, link: linkValue(m.link), enabled: m.enabled, startDate: s.date, startTime: s.time, endDate: e.date, endTime: e.time };
}
export const emptyDraft = (id: string): Draft => ({ id, text: '', link: 'none', enabled: true, startDate: '', startTime: '', endDate: '', endTime: '' });

/** The checks the backend makes, worded per field. */
export function checkDraft(d: Draft): DraftErrors {
  const errors: DraftErrors = {};
  const text = d.text.trim();
  if (!text) errors.text = 'empty';
  else if (text.length > TICKER_TEXT_MAX) errors.text = 'long';
  if (d.startTime && !d.startDate) errors.startTime = 'no_date';
  if (d.endTime && !d.endDate) errors.endTime = 'no_date';
  const [from, to] = [toInstant(d.startDate, d.startTime, 'start'), toInstant(d.endDate, d.endTime, 'end')];
  if (from && to && Date.parse(to) <= Date.parse(from)) errors.endDate = 'before_start';
  return errors;
}

export function messageOf(d: Draft): Message {
  return {
    kind: 'message',
    id: d.id as Message['id'],
    text: d.text.trim(),
    link: linkOf(d.link),
    enabled: d.enabled,
    startsAt: toInstant(d.startDate, d.startTime, 'start') as Message['startsAt'],
    endsAt: toInstant(d.endDate, d.endTime, 'end') as Message['endsAt'],
  };
}

/** A new message id: lowercase, so the contract takes it; made once when the sheet opens. */
export function newMessageId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  const raw = c?.randomUUID ? c.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `msg-${raw.toLowerCase()}`;
}

/** Whether a message shows on the home now: on, off, or outside its time (not yet, or over). */
export function stateOf(m: Message, now: string): 'on' | 'off' | 'scheduled' | 'ended' {
  if (!m.enabled) return 'off';
  const at = Date.parse(now);
  if (m.startsAt && at < Date.parse(m.startsAt)) return 'scheduled';
  if (m.endsAt && at >= Date.parse(m.endsAt)) return 'ended';
  return 'on';
}

/** "24 Oct, 4:30 PM": a schedule bound as the venue reads it. */
export const whenText = (instant: string) => `${formatDate(new Date(Date.parse(instant) + OFFSET_MS).toISOString().slice(0, 10))}, ${formatTime(instant)}`;

/** The order with one item moved one place. */
export function moved<T>(items: readonly T[], index: number, by: -1 | 1): T[] {
  const next = [...items];
  const [item] = next.splice(index, 1);
  if (item === undefined) return next;
  next.splice(Math.max(0, Math.min(next.length, index + by)), 0, item);
  return next;
}
