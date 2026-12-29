import type { Href } from 'expo-router';

import { isRated } from '@/contract';
import { play } from '@/copy/play';
import { sportNames } from '@/copy/sports';
import { formatDate, formatDateRange, formatTime, groupLabel } from '@/lib/format';
import { formatInr } from '@/lib/money';
import type { ScoreLinesProps, TournamentTileProps } from '@/ui';

import type { MatchView, Round, TournamentView } from './types';

const DAY_MS = 86_400_000;

/** A calendar date moved by whole days ("2026-09-28" + 2 is "2026-09-30"). */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * The venue's date today, read from the tournament's own day counter (the API has no clock read).
 * Null when the tournament is not on.
 */
export function venueToday(t: Pick<TournamentView, 'startsOn' | 'day'>): string | null {
  return t.day ? addDays(t.startsOn, t.day.number - 1) : null;
}

/** An instant for a venue date at midday, for "Today" and "Tomorrow" labels. */
export const middayOf = (date: string): string => `${date}T06:30:00.000Z`;

/** The venue date of an instant (Asia/Kolkata is UTC+5:30, no daylight saving). */
export function venueDateOf(instant: string, offsetMinutes = 330): string {
  return new Date(Date.parse(instant) + offsetMinutes * 60_000).toISOString().slice(0, 10);
}

export const fee = (paise: number, unit: 'player' | 'pair' | 'team') => (paise <= 0 ? play.money.free : play.money.perUnit(formatInr(paise, { wholeRupees: true }), unit));

export const winRate = (stats: { played: number; won: number }) => (stats.played > 0 ? Math.round((stats.won / stats.played) * 100) : 0);
/** D-28: the Flexon rating as shown, or "Not rated yet" before 5 completed matches. */
export const ratingText = (p: { rating: number; stats: { played: number } }) => (isRated(p) ? p.rating.toFixed(2) : play.player.unrated);

/** "Quarter-final 3", "Group A", "Final", "Round 2". */
export function roundName(round: Round): string {
  switch (round.kind) {
    case 'group':
      return round.group === null ? 'Group' : groupLabel(round.group);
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

/** The headline of a tournament in two lines for the hero: "KOLKATA" / "OPEN" (the year is left out). */
export function heroLines(name: string): [string, string] {
  const words = name.replace(/\s+\d{4}$/, '').split(/\s+/);
  if (words.length < 2) return [words[0] ?? name, ''];
  return [words[0] ?? '', words.slice(1).join(' ')];
}

/** Which tournament the Play hero shows: the live one with most matches on court, else the next one that opens or starts. */
export function pickHeroTournament<T extends Pick<TournamentView, 'status' | 'liveMatchCount' | 'startsOn' | 'entryPhase'>>(list: readonly T[]): { tournament: T; live: boolean } | null {
  const live = list.filter((t) => t.status === 'live').sort((a, b) => b.liveMatchCount - a.liveMatchCount);
  if (live[0]) return { tournament: live[0], live: true };
  const upcoming = list
    .filter((t) => t.status === 'upcoming')
    .sort((a, b) => (a.entryPhase === 'open' ? 0 : 1) - (b.entryPhase === 'open' ? 0 : 1) || a.startsOn.localeCompare(b.startsOn));
  return upcoming[0] ? { tournament: upcoming[0], live: false } : null;
}

/** Status pill of a tournament tile. */
export function tileStatus(t: TournamentView): TournamentTileProps['status'] {
  if (t.status === 'live') return { label: play.status.live, tone: 'live' };
  if (t.status === 'completed') return { label: play.status.completed, tone: 'white' };
  if (t.status === 'cancelled') return { label: play.status.cancelled, tone: 'white' };
  if (t.entryPhase === 'open') return { label: play.status.open, tone: 'open' };
  return { label: t.type === 'league' ? play.status.league : play.status.upcoming, tone: 'white' };
}

/** The line under a tournament's places bar: places left and the closing date while entries are open (C-13). */
export function placesLine(t: TournamentView): string | undefined {
  if (t.entryPhase !== 'open') return undefined;
  if (t.places.isFull) return t.places.waitlisted > 0 ? play.places.waitlist(t.places.waitlisted) : play.places.full;
  return play.places.leftCloses(t.places.left, t.places.max, formatDate(t.entriesCloseAt));
}

export const tournamentHref = (id: string) => `/play/t/${id}` as Href;
export const matchHref = (id: string) => `/play/match/${id}` as Href;
export const playerHref = (id: string) => `/play/p/${id}` as Href;
export const enterHref = (id: string) => `/play/enter/${id}` as Href;

/** The live match on the lowest court of a tournament, for the hero's "Court 1, live" link. */
export function firstLiveCourt(items: readonly Pick<MatchView, 'id' | 'court' | 'status' | 'tournamentId'>[], tournamentId: string): { id: string; court: number } | null {
  const live = items.filter((m) => m.status === 'live' && m.tournamentId === tournamentId).sort((a, b) => a.court - b.court);
  const first = live[0];
  return first ? { id: first.id, court: first.court } : null;
}

/** Everything a tournament tile shows, from the API's tournament. */
export function tileProps(t: TournamentView, onPress: () => void, onEnter: () => void): TournamentTileProps {
  const dates = formatDateRange(t.startsOn, t.endsOn);
  const open = t.entryPhase === 'open';
  const lowest = t.action.kind === 'enter' ? t.action : null;
  const [day, month] = formatDate(t.startsOn).split(' ');
  return {
    name: t.name,
    meta: t.sport === 'pickleball' ? `${dates}, ${t.venue.name}` : `${sportNames[t.sport]} · ${dates}, ${t.venue.name}`,
    status: tileStatus(t),
    stamp: t.status === 'live' && t.day ? { dayOfEvent: String(t.day.number) } : { day: day ?? '', month: month ?? '' },
    art: t.status === 'live' ? 'perspective' : t.type === 'league' ? 'close' : 'full',
    cover: t.coverPhoto?.url,
    video: t.promoVideo?.url,
    places: open && t.places.max > 0 ? t.places.taken / t.places.max : undefined,
    placesLabel: open ? placesLine(t) : t.status === 'live' && t.day ? play.day.ofEvent(t.day.number, t.day.of) : undefined,
    cta: lowest ? { label: lowest.offer === 'waitlist' ? play.tournaments.waitlist : play.tournaments.enter(fee(lowest.feeFromPaise, lowest.feeUnit)), onPress: onEnter } : undefined,
    onPress,
  };
}

type Side = 'a' | 'b';
const sideOf = (n: 0 | 1): Side => (n === 0 ? 'a' : 'b');

/** A match as score lines: live points with the earlier games, the final games, or the start time. */
export function scoreProps(m: MatchView): ScoreLinesProps {
  const a = m.sideNames[0] ?? play.matchCard.tbd;
  const b = m.sideNames[1] ?? play.matchCard.tbd;
  if (m.status === 'scheduled') return { a, b, state: 'next', nextTime: formatTime(m.scheduledAt) };
  if (m.status === 'completed') {
    const games = m.result?.games ?? m.score.games;
    const won = m.result?.gamesWon ?? m.score.gamesWon;
    return { a, b, state: 'final', games: games.map(([ga, gb]) => ({ a: ga, b: gb })), points: { a: won[0], b: won[1] }, winner: m.result ? sideOf(m.result.winner) : null };
  }
  return {
    a,
    b,
    state: 'live',
    games: m.score.games.map(([ga, gb]) => ({ a: ga, b: gb })),
    points: { a: m.score.points[0], b: m.score.points[1] },
    serving: sideOf(m.score.server),
  };
}

/** The line under a live card: "Game 2. Sen / Mehta serving, second server"; else the round. */
export function matchFooter(m: MatchView): string {
  if (m.status !== 'live') return `${roundName(m.round)}${m.status === 'scheduled' ? `, ${formatTime(m.scheduledAt)}` : ''}`;
  const server = m.sideNames[m.score.server] ?? '';
  const doubles = m.rules.format === 'doubles' && m.rules.scoring === 'sideout';
  return `${play.matchCard.game(m.score.gameNumber)}. ${play.matchCard.serving(server, m.score.serverNumber, doubles)}`;
}

export { formatDate, formatDateRange, formatTime };
