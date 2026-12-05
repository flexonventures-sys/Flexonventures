import type { Href } from 'expo-router';

import { play } from '@/copy/play';
import { formatDate, formatDateRange, formatTime } from '@/lib/format';
import { formatInr } from '@/lib/money';

import { roundName } from '../shared/format';
import type { AlertItem } from '../shared/types';

const slot = (s: { startsAt: string; court: number }) => play.alerts.slot(formatTime(s.startsAt), s.court);
const games = (list: readonly (readonly [number, number])[]) => list.map(([a, b]) => `${a}–${b}`).join(', ');

/** The sentence of an alert, written here from its data so times are formatted once and can be translated. */
export function alertText(alert: Pick<AlertItem, 'body'>): string {
  const b = alert.body;
  const t = play.alerts.body;
  switch (b.kind) {
    case 'schedule_change':
      return t.schedule_change(roundName(b.round), slot(b.from), slot(b.to));
    case 'court_change':
      return t.court_change(roundName(b.round), slot(b.from), slot(b.to));
    case 'entries_closing':
      return t.entries_closing(formatDate(b.closesAt), b.placesLeft);
    case 'match_starting':
      return t.match_starting(roundName(b.round), slot(b.at));
    case 'game_won':
      return t.game_won(games(b.games));
    case 'result':
      return t.result(games(b.games), b.isWalkover, b.isCorrection ?? false);
    case 'schedule_published':
      return t.schedule_published;
    case 'entry_update':
      return t.entry_update(play.tournament.entryStatus[b.status] ?? b.status);
    case 'tie_moved':
      return t.tie_moved(slot(b.from), slot(b.to));
    case 'lineup_window':
      return t.lineup_window(formatTime(b.opensAt));
    case 'lineup_rejected':
      return t.lineup_rejected(b.reason);
    case 'lineup_incomplete':
      return t.lineup_incomplete;
    case 'refund_update':
      return t.refund_update(formatInr(b.amountPaise), b.status);
    case 'results_published':
      return t.results_published;
    case 'announcement':
      return t.announcement(b.message);
    case 'tournament_dates':
      return t.tournament_dates(formatDateRange(b.from.startsOn, b.from.endsOn), formatDateRange(b.to.startsOn, b.to.endsOn));
  }
}

/** Where activating an alert goes. */
export function alertHref(alert: Pick<AlertItem, 'link' | 'tournamentId'>): Href | null {
  const link = alert.link;
  if (link?.type === 'match') return `/play/match/${link.matchId}` as Href;
  if (link?.type === 'tournament') return `/play/t/${link.tournamentId}` as Href;
  if (link?.type === 'entry') return '/play/me' as Href;
  if (alert.tournamentId) return `/play/t/${alert.tournamentId}` as Href;
  return null;
}
