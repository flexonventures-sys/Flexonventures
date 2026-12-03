/**
 * What the FLEXON home's first screen shows (D-31, D-32, D-33), worked out from the API's answers: the tile
 * order, each business's name, status chip and button, and the ticker's items in words. Pure: no reads, no clock.
 */
import type { OutputOf } from '@/api/hooks';
import { eco } from '@/copy/eco';
import { play } from '@/copy/play';
import { fee, roundName } from '@/features/play/shared/format';

export type Business = OutputOf<'site', 'getHome'>['businesses'][number];

/** The first open business takes the big tile; the others follow in the organiser's order (D-33). */
export function tilesOf<B extends Pick<Business, 'status'>>(list: readonly B[]): B[] {
  const open = list.findIndex((b) => b.status === 'active');
  const hero = list[open < 0 ? 0 : open];
  return hero ? [hero, ...list.filter((b) => b !== hero)] : [];
}

/** "FLEXON PLAY" is drawn as the FLEXON channel tag and the big word PLAY; any other name is the big word. */
export function nameOf(title: string): { tag: string | null; word: string } {
  const m = /^FLEXON\s+(\S.*)$/i.exec(title.trim());
  const word = m?.[1];
  return word ? { tag: 'FLEXON', word } : { tag: null, word: title.trim() };
}

export const statusOf = (status: Business['status']): string => eco.home.status[status];

/**
 * The chip a tile wears (D-35): "Open now" and "Coming soon". An Enquire tile wears none: its Enquire button says it.
 * The home and the editor's preview both follow this.
 */
export const chipOf = (status: Business['status']): string | null => (status === 'enquire' ? null : statusOf(status));

/** The tile's button: the organiser's own label, or the status's (D-31). */
export const actionOf = (b: Pick<Business, 'key' | 'status' | 'actionLabel'>): string =>
  b.actionLabel ??
  (b.status === 'active' ? (b.key === 'play' ? eco.home.action.play : eco.home.action.active) : eco.home.action[b.status]);

export type SiteTickerItem = OutputOf<'site', 'getTicker'>['items'][number];
/** One item of the crawl, in words. A message may lead somewhere inside the web app (`href`). */
export type TickerItem = { key: string; kind: 'event' | 'live' | 'message'; title: string | null; detail: string; href: string | null };

/** Where a message's link goes: a view, or a tournament's page. */
export const hrefOf = (link: Extract<SiteTickerItem, { type: 'message' }>['link']): string | null =>
  link === null ? null : link.type === 'route' ? link.path : `/play/t/${link.tournamentId}`;

/**
 * The ticker's items in words (D-33, D-35), from `site.getTicker`, in the order it answers (the organiser's): each
 * live tournament with its day and venue, its live courts, today's matches played, what is next and when, the
 * tournaments open for entry with their fee and places, and the organiser's own messages. Nothing is added here.
 */
export function tickerOf(items: readonly SiteTickerItem[]): TickerItem[] {
  const t = eco.home.ticker;
  return items.map((x): TickerItem => {
    switch (x.type) {
      case 'message':
        return { key: `msg-${x.id}`, kind: 'message', title: null, detail: x.text, href: hrefOf(x.link) };
      case 'live_event':
        return { key: `t-${x.tournamentId}`, kind: 'event', title: x.name, detail: x.day ? t.day(play.day.ofEvent(x.day.number, x.day.of), x.venueName) : x.venueName, href: null };
      case 'live_court':
        return { key: `m-${x.matchId}`, kind: 'live', title: t.live, detail: t.court(x.court, x.categoryName, roundName(x.round)), href: null };
      case 'matches_today':
        return { key: `d-${x.tournamentId}`, kind: 'event', title: t.today, detail: t.played(x.done, x.of), href: null };
      case 'upcoming':
        return { key: `n-${x.tournamentId}`, kind: 'event', title: t.nextUp, detail: t.startsIn(x.name, x.startsInDays), href: null };
      case 'entries_open': {
        const price = x.feeFromPaise !== null && x.feeUnit ? fee(x.feeFromPaise, x.feeUnit) : null;
        return { key: `e-${x.tournamentId}`, kind: 'event', title: t.entriesOpen, detail: `${x.name} · ${x.isFull ? t.full(price) : t.places(price, x.placesLeft)}`, href: null };
      }
    }
  });
}
