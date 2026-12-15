/**
 * The FLEXON home's businesses (D-31): read by anyone, edited and put in order by an organiser, every change logged.
 * And its sliding text (D-35): the organiser's messages and fact switches, and what the home shows from them now.
 */
import type { z } from 'zod';

import { type Business, type LiveStreamSettings, type SiteLiveStream, type SiteTickerItemSchema, type TickerSlot, channels, youtubeSourceOf } from '../../../contract';
import { type Ctx, audit, emit, fail, need } from '../ctx';
import { mediaRefById } from '../domain/media';
import type { BusinessRecord } from '../seed';
import { daysBetween, venueDate } from '../time';
import { matchView, tournamentView } from '../views';

import type { Handlers } from './types';

const businessOf = (ctx: Ctx, record: BusinessRecord): Business => {
  const { photoId, ...rest } = record;
  return { ...rest, photo: mediaRefById(ctx.db, photoId) };
};
const homeOf = (ctx: Ctx) => ({ businesses: ctx.db.site.map((b) => businessOf(ctx, b)) });

/** A message shows while it is on and the clock is inside its start and end. */
type SiteTickerItem = z.input<typeof SiteTickerItemSchema>;

const isShowing = (slot: Extract<TickerSlot, { kind: 'message' }>, at: number) =>
  slot.enabled && (slot.startsAt === null || Date.parse(slot.startsAt) <= at) && (slot.endsAt === null || at < Date.parse(slot.endsAt));

/**
 * The sliding text the home shows now (D-35): in the organiser's order, each showing message, and each fact that is
 * on, from published tournaments only (the same facts the home read itself before, D-33). Nothing is made up: a fact
 * with nothing behind it (no live tournament, nothing upcoming) adds nothing.
 */
function tickerOf(ctx: Ctx) {
  const { db } = ctx;
  const published = db.tournaments.filter((t) => t.publishedAt !== null);
  const live = published.filter((t) => t.status === 'live').map((t) => tournamentView(ctx, t)).sort((a, b) => b.liveMatchCount - a.liveMatchCount);
  const next = published.filter((t) => t.status === 'upcoming').map((t) => tournamentView(ctx, t)).sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  const today = venueDate(ctx.now, db.anchor.timeZone);
  const facts = {
    live_courts: (): SiteTickerItem[] =>
      live.flatMap((t) => [
        { type: 'live_event', tournamentId: t.id, name: t.name, venueName: t.venue.name, day: t.day } satisfies SiteTickerItem,
        ...db.matches
          .filter((m) => m.status === 'live' && m.tournamentId === t.id)
          .sort((a, b) => a.court - b.court)
          .map((m) => {
            const view = matchView(ctx, m);
            return { type: 'live_court', tournamentId: t.id, matchId: m.id, court: m.court, categoryName: view.categoryName, round: m.round } satisfies SiteTickerItem;
          }),
      ]),
    matches_today: (): SiteTickerItem[] => {
      const main = live[0];
      if (!main) return [];
      const day = db.matches.filter((m) => m.tournamentId === main.id && venueDate(m.scheduledAt, main.venue.timeZone) === today);
      return day.length > 0 ? [{ type: 'matches_today', tournamentId: main.id, name: main.name, done: day.filter((m) => m.status === 'completed').length, of: day.length }] : [];
    },
    upcoming: (): SiteTickerItem[] => next.map((t) => ({ type: 'upcoming', tournamentId: t.id, name: t.name, startsInDays: daysBetween(today, t.startsOn) })),
    entries_open: (): SiteTickerItem[] =>
      next
        .filter((t) => t.entryPhase === 'open')
        .map((t) => ({ type: 'entries_open', tournamentId: t.id, name: t.name, feeFromPaise: t.share.feeFromPaise, feeUnit: t.share.feeUnit, placesLeft: t.places.left, isFull: t.places.isFull })),
  };
  const items = db.siteTicker.items.flatMap((slot): SiteTickerItem[] => {
    if (slot.kind === 'fact') return slot.enabled ? facts[slot.fact]() : [];
    if (!isShowing(slot, ctx.now)) return [];
    // A tournament that is not public (or no longer there) is not linked.
    const { link } = slot;
    const hidden = link?.type === 'tournament' && !published.some((t) => t.id === link.tournamentId);
    return [{ type: 'message', id: slot.id, text: slot.text, link: hidden ? null : link }];
  });
  return { items, watch: [...live, ...next].map((t) => t.id) };
}

/** Live on PLAY as set; a store saved before it existed has none, which reads as off. */
const streamsOf = (ctx: Ctx): LiveStreamSettings => ctx.db.siteStreams ?? { isOn: false, streams: [], updatedAt: null };

/** What PLAY's home plays now: nothing while the switch is off, else each video that is on, in order. */
function liveStreamsOf(ctx: Ctx): { streams: SiteLiveStream[] } {
  const settings = streamsOf(ctx);
  if (!settings.isOn) return { streams: [] };
  return {
    streams: settings.streams.flatMap((s) => {
      const source = s.enabled ? youtubeSourceOf(s.url) : null;
      return source ? [{ id: s.id, title: s.title, source }] : [];
    }),
  };
}

export const site: Handlers<'site'> = {
  getHome: (_input, ctx) => homeOf(ctx),

  updateBusiness: (input, ctx) => {
    const record = need(ctx.db.site.find((b) => b.key === input.key), `business ${input.key}`);
    // FLEXON PLAY is the live product: it is never enquiry-only or coming soon.
    if (input.key === 'play' && input.status !== 'active') fail('play_status_locked', 'FLEXON PLAY is the live product and stays active', 'status');
    if (input.photoId !== null) {
      const photo = need(ctx.db.media.find((m) => m.id === input.photoId), `photo ${input.photoId}`);
      if (photo.purpose !== 'site_photo' || photo.ownerId !== input.key) fail('validation', 'That photo is not a picture of this business', 'photoId');
    }
    const before = { title: record.title, line: record.line, status: record.status, photoId: record.photoId, actionLabel: record.actionLabel };
    const after = { title: input.title, line: input.line, status: input.status, photoId: input.photoId, actionLabel: input.actionLabel ?? null };
    // A repeat of the same save changes nothing and logs nothing.
    if (JSON.stringify(before) === JSON.stringify(after)) return businessOf(ctx, record);
    Object.assign(record, after, { updatedAt: ctx.at });
    audit(ctx, 'site_edit', { before: { key: record.key, ...before }, after: { key: record.key, ...after } });
    emit(ctx, channels.siteHome, { type: 'home' });
    return businessOf(ctx, record);
  },

  reorderBusinesses: (input, ctx) => {
    const before = ctx.db.site.map((b) => b.key);
    if (before.join() === input.keys.join()) return homeOf(ctx);
    ctx.db.site = input.keys.map((key) => need(ctx.db.site.find((b) => b.key === key), `business ${key}`));
    audit(ctx, 'site_edit', { before: { order: before }, after: { order: input.keys } });
    emit(ctx, channels.siteHome, { type: 'home' });
    return homeOf(ctx);
  },

  getTicker: (_input, ctx) => tickerOf(ctx),

  getTickerSettings: (_input, ctx) => ctx.db.siteTicker,

  updateTickerSettings: (input, ctx) => {
    const before = ctx.db.siteTicker.items;
    // The same order again changes nothing and logs nothing.
    if (JSON.stringify(before) === JSON.stringify(input.items)) return ctx.db.siteTicker;
    ctx.db.siteTicker = { items: input.items, updatedAt: ctx.at };
    audit(ctx, 'ticker_edit', { before: { items: before }, after: { items: input.items } });
    emit(ctx, channels.siteHome, { type: 'ticker' });
    return ctx.db.siteTicker;
  },

  getLiveStreams: (_input, ctx) => liveStreamsOf(ctx),

  getLiveStreamSettings: (_input, ctx) => streamsOf(ctx),

  updateLiveStreamSettings: (input, ctx) => {
    const before = streamsOf(ctx);
    const was = { isOn: before.isOn, streams: before.streams };
    const next = { isOn: input.isOn, streams: input.streams };
    // The same list again changes nothing and logs nothing.
    if (JSON.stringify(was) === JSON.stringify(next)) return before;
    ctx.db.siteStreams = { ...next, updatedAt: ctx.at };
    audit(ctx, 'site_edit', { before: { liveStreams: was }, after: { liveStreams: next } });
    emit(ctx, channels.siteHome, { type: 'streams' });
    return ctx.db.siteStreams;
  },
};
