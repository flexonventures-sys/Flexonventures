import { z } from 'zod';

import { InstantSchema, PaiseSchema, UrlSchema } from './common';
import { MatchIdSchema, MediaIdSchema, TournamentIdSchema } from './ids';
import { MediaRefSchema } from './media';
import { RoundSchema } from './round';
import { FeeUnitSchema } from './tournament';

/**
 * FLEXON home (D-31): the four businesses, in the organiser's order. Anyone reads them (`site.getHome`); an
 * organiser edits each one's name, one line, status, picture and action label from Set-up, and the order.
 * FLEXON PLAY is the live product, so its status is always `active` (`play_status_locked`).
 */
export const BusinessKeySchema = z.enum(['play', 'builds', 'events', 'venues']);
export type BusinessKey = z.infer<typeof BusinessKeySchema>;

/**
 * `active`: open now (PLAY opens `/play`). `enquire`: information and an enquiry form (L-01).
 * `coming_soon`: shown, not yet offered: the tile says "Coming soon" and opens nothing.
 */
export const BusinessStatusSchema = z.enum(['active', 'enquire', 'coming_soon']);
export type BusinessStatus = z.infer<typeof BusinessStatusSchema>;

/** The longest one line a business has: one sentence. */
export const BUSINESS_LINE_MAX = 140;
export const BUSINESS_TITLE_MAX = 40;
export const BUSINESS_ACTION_MAX = 30;

export const BusinessTitleSchema = z.string().trim().min(2).max(BUSINESS_TITLE_MAX);
export const BusinessLineSchema = z.string().trim().min(10).max(BUSINESS_LINE_MAX);
/** The tile's own action label; null uses the status's ("Enter PLAY", "Enquire", "Coming soon"). */
export const BusinessActionSchema = z.string().trim().min(2).max(BUSINESS_ACTION_MAX);

/** One business as every read returns it, with its picture ready to show. */
export const BusinessSchema = z.object({
  key: BusinessKeySchema,
  title: BusinessTitleSchema,
  line: BusinessLineSchema,
  status: BusinessStatusSchema,
  photo: MediaRefSchema.nullable(),
  actionLabel: BusinessActionSchema.nullable(),
  updatedAt: InstantSchema,
});
export type Business = z.infer<typeof BusinessSchema>;

/** The home's businesses, in order: always the four, each once. */
export const SiteHomeSchema = z.object({ businesses: z.array(BusinessSchema).length(4) });
export type SiteHome = z.infer<typeof SiteHomeSchema>;

/**
 * One business's fields, all of them: what the editor's sheet saves. `photoId` is a `site_photo` uploaded for
 * this business (`media.upload` with `ownerId` the key), or null for none.
 */
export const UpdateBusinessInputSchema = z.object({
  key: BusinessKeySchema,
  title: BusinessTitleSchema,
  line: BusinessLineSchema,
  status: BusinessStatusSchema,
  photoId: MediaIdSchema.nullable(),
  actionLabel: BusinessActionSchema.nullable().optional(),
});
export type UpdateBusinessInput = z.infer<typeof UpdateBusinessInputSchema>;

/** The new order: each of the four keys exactly once. */
export const ReorderBusinessesInputSchema = z.object({
  keys: z
    .array(BusinessKeySchema)
    .length(4)
    .refine((keys) => new Set(keys).size === keys.length, 'Each business appears once'),
});
export type ReorderBusinessesInput = z.infer<typeof ReorderBusinessesInputSchema>;

/**
 * The home's sliding text (D-35): the ticker under the four tiles. The organiser manages it from Set-up: their own
 * messages (text, an optional link inside the web app, on or off, an optional start and end) and a switch for each
 * automatic fact read from FLEXON PLAY, all in one order. `site.getTicker` answers what the home shows now.
 */
export const TICKER_TEXT_MAX = 120;
/** At most this many of the organiser's own messages. */
export const TICKER_MESSAGES_MAX = 20;

/**
 * The automatic facts, each from real data: `live_courts` (each live tournament with its day and venue, and its
 * live courts), `matches_today` (the busiest live tournament's matches played today), `upcoming` (each upcoming
 * tournament and when it starts) and `entries_open` (each upcoming tournament open for entry, with its fee and places left).
 */
export const TickerFactSchema = z.enum(['live_courts', 'matches_today', 'upcoming', 'entries_open']);
export type TickerFact = z.infer<typeof TickerFactSchema>;

/** The views of the web app a message may link to: public views only. */
export const TickerRouteSchema = z.enum(['/play', '/play/tournaments', '/play/matches', '/play/players', '/play/rules', '/builds', '/events', '/venues']);
export type TickerRoute = z.infer<typeof TickerRouteSchema>;

/** Where a message leads: a view of the web app, or a tournament's page (`/play/t/{id}`). Never another site. */
export const TickerLinkSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('route'), path: TickerRouteSchema }),
  z.object({ type: z.literal('tournament'), tournamentId: TournamentIdSchema }),
]);
export type TickerLink = z.infer<typeof TickerLinkSchema>;

/** A message id: made by the editor when the message is added, so a repeated save never adds it twice. */
export const TickerMessageIdSchema = z.string().regex(/^[a-z0-9-]{4,60}$/).brand<'TickerMessageId'>();
export type TickerMessageId = z.infer<typeof TickerMessageIdSchema>;

/** One line of the ticker's order: an automatic fact with its switch, or one of the organiser's messages. */
export const TickerSlotSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('fact'), fact: TickerFactSchema, enabled: z.boolean() }),
  z.object({
    kind: z.literal('message'),
    id: TickerMessageIdSchema,
    text: z.string().trim().min(1).max(TICKER_TEXT_MAX),
    link: TickerLinkSchema.nullable(),
    enabled: z.boolean(),
    /** Shown from this instant (null: at once) until `endsAt` (null: until switched off). */
    startsAt: InstantSchema.nullable(),
    endsAt: InstantSchema.nullable(),
  }),
]);
export type TickerSlot = z.infer<typeof TickerSlotSchema>;
export type TickerMessage = Extract<TickerSlot, { kind: 'message' }>;

/**
 * The whole order: each of the four facts exactly once, at most `TICKER_MESSAGES_MAX` messages, each message id
 * once, and every end after its start. Problems name the field (`items.3.endsAt`).
 */
const TickerItemsSchema = z.array(TickerSlotSchema).superRefine((items, ctx) => {
  for (const fact of TickerFactSchema.options) {
    const n = items.filter((s) => s.kind === 'fact' && s.fact === fact).length;
    if (n !== 1) ctx.addIssue({ code: 'custom', message: `The fact ${fact} must appear once`, path: [] });
  }
  const messages = items.filter((s): s is TickerMessage => s.kind === 'message');
  if (messages.length > TICKER_MESSAGES_MAX) ctx.addIssue({ code: 'custom', message: `At most ${TICKER_MESSAGES_MAX} messages`, path: [] });
  const ids = new Set<string>();
  items.forEach((s, i) => {
    if (s.kind !== 'message') return;
    if (ids.has(s.id)) ctx.addIssue({ code: 'custom', message: 'Each message appears once', path: [i, 'id'] });
    ids.add(s.id);
    if (s.startsAt && s.endsAt && Date.parse(s.endsAt) <= Date.parse(s.startsAt)) ctx.addIssue({ code: 'custom', message: 'The end must be after the start', path: [i, 'endsAt'] });
  });
});

/** The ticker as the organiser set it (organiser only). */
export const TickerSettingsSchema = z.object({
  items: TickerItemsSchema,
  /** When it was last changed; null while it is the seed's. */
  updatedAt: InstantSchema.nullable(),
});
export type TickerSettings = z.infer<typeof TickerSettingsSchema>;

/** The whole new order, as the editor holds it. Safe to repeat: the same order is no change. */
export const UpdateTickerSettingsInputSchema = z.object({ items: TickerItemsSchema });
export type UpdateTickerSettingsInput = z.infer<typeof UpdateTickerSettingsInputSchema>;

/**
 * One item the home's ticker shows now, as data: the web app words it (`src/copy`). A message's tournament link is
 * left out (null) while that tournament is not published.
 */
export const SiteTickerItemSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('message'), id: TickerMessageIdSchema, text: z.string(), link: TickerLinkSchema.nullable() }),
  z.object({ type: z.literal('live_event'), tournamentId: TournamentIdSchema, name: z.string(), venueName: z.string(), day: z.object({ number: z.number().int().min(1), of: z.number().int().min(1) }).nullable() }),
  z.object({ type: z.literal('live_court'), tournamentId: TournamentIdSchema, matchId: MatchIdSchema, court: z.number().int().min(1), categoryName: z.string(), round: RoundSchema }),
  z.object({ type: z.literal('matches_today'), tournamentId: TournamentIdSchema, name: z.string(), done: z.number().int().min(0), of: z.number().int().min(1) }),
  z.object({ type: z.literal('upcoming'), tournamentId: TournamentIdSchema, name: z.string(), startsInDays: z.number().int() }),
  z.object({
    type: z.literal('entries_open'),
    tournamentId: TournamentIdSchema,
    name: z.string(),
    feeFromPaise: PaiseSchema.nullable(),
    feeUnit: FeeUnitSchema.nullable(),
    placesLeft: z.number().int().min(0),
    isFull: z.boolean(),
  }),
]);
export type SiteTickerItem = z.infer<typeof SiteTickerItemSchema>;

/**
 * What the home's ticker shows now, in the organiser's order: messages on and inside their time, facts switched on.
 * `watch`: the tournaments whose channels change these facts (each live or upcoming one); a home listens to them
 * and to `site:home`, and reads again on any event but a score.
 */
export const SiteTickerSchema = z.object({ items: z.array(SiteTickerItemSchema), watch: z.array(TournamentIdSchema) });
export type SiteTicker = z.infer<typeof SiteTickerSchema>;

/**
 * Live on PLAY: YouTube live videos the organiser shows on FLEXON PLAY's home. The organiser pastes each link,
 * switches each on or off, and switches the whole strip off at once. YouTube picks the picture quality itself
 * (its automatic setting serves the best the viewer's screen and connection carry), so no quality is stored.
 */
export const LIVE_STREAMS_MAX = 6;
export const LIVE_STREAM_TITLE_MAX = 60;

/** What a link plays: one video (a live or a recording), or a channel's current live stream. */
export const YouTubeSourceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('video'), id: z.string().regex(/^[\w-]{11}$/) }),
  z.object({ kind: z.literal('channel'), id: z.string().regex(/^UC[\w-]{22}$/) }),
]);
export type YouTubeSource = z.infer<typeof YouTubeSourceSchema>;

const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtu.be']);
const VIDEO_ID = /^[\w-]{11}$/;
const CHANNEL_ID = /^UC[\w-]{22}$/;

/**
 * What a pasted YouTube link plays, or null: `youtu.be/ID`, `watch?v=ID`, `/live/ID`, `/embed/ID`, `/shorts/ID`,
 * or a channel's `/channel/UC…` (its live stream). A `/@handle` link names no video, so it is null.
 */
export function youtubeSourceOf(link: string): YouTubeSource | null {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || !YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) return null;
  const parts = url.pathname.split('/').filter(Boolean);
  const video = (id: string | undefined | null): YouTubeSource | null => (id && VIDEO_ID.test(id) ? { kind: 'video', id } : null);
  if (url.hostname.toLowerCase().endsWith('youtu.be')) return video(parts[0]);
  if (parts[0] === 'watch') return video(url.searchParams.get('v'));
  if (parts[0] === 'live' || parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'v') return video(parts[1]);
  if (parts[0] === 'channel' && parts[1] && CHANNEL_ID.test(parts[1])) return { kind: 'channel', id: parts[1] };
  return null;
}

/** A pasted link that plays something (`youtubeSourceOf`). */
export const LiveStreamLinkSchema = UrlSchema.refine((link) => youtubeSourceOf(link) !== null, { message: 'Use a YouTube video or live link' });

export const LiveStreamIdSchema = z.string().regex(/^[a-z0-9-]{4,60}$/).brand<'LiveStreamId'>();
export type LiveStreamId = z.infer<typeof LiveStreamIdSchema>;

/** One live video as the organiser set it. `enabled` off keeps the link but takes it off PLAY. */
export const LiveStreamSlotSchema = z.object({
  id: LiveStreamIdSchema,
  title: z.string().trim().min(2).max(LIVE_STREAM_TITLE_MAX),
  url: LiveStreamLinkSchema,
  enabled: z.boolean(),
});
export type LiveStreamSlot = z.infer<typeof LiveStreamSlotSchema>;

const LiveStreamSlotsSchema = z
  .array(LiveStreamSlotSchema)
  .max(LIVE_STREAMS_MAX)
  .superRefine((streams, ctx) => {
    const seen = new Set<string>();
    streams.forEach((s, i) => {
      if (seen.has(s.id)) ctx.addIssue({ code: 'custom', message: 'Each video once', path: [i, 'id'] });
      seen.add(s.id);
    });
  });

/** Live on PLAY as the organiser set it (organiser only). `isOn` off hides every video at once. */
export const LiveStreamSettingsSchema = z.object({
  isOn: z.boolean(),
  streams: LiveStreamSlotsSchema,
  /** When it was last changed; null while nothing was ever saved. */
  updatedAt: InstantSchema.nullable(),
});
export type LiveStreamSettings = z.infer<typeof LiveStreamSettingsSchema>;

/** The whole list, in order, and the switch. Safe to repeat: the same list is no change. */
export const UpdateLiveStreamSettingsInputSchema = z.object({ isOn: z.boolean(), streams: LiveStreamSlotsSchema });
export type UpdateLiveStreamSettingsInput = z.infer<typeof UpdateLiveStreamSettingsInputSchema>;

/** One video PLAY shows now: its title and what to play. Never the organiser's raw link. */
export const SiteLiveStreamSchema = z.object({ id: LiveStreamIdSchema, title: z.string(), source: YouTubeSourceSchema });
export type SiteLiveStream = z.infer<typeof SiteLiveStreamSchema>;

/** What PLAY's home shows now, in the organiser's order: empty while the switch is off or no video is on. */
export const SiteLiveStreamsSchema = z.object({ streams: z.array(SiteLiveStreamSchema) });
export type SiteLiveStreams = z.infer<typeof SiteLiveStreamsSchema>;
