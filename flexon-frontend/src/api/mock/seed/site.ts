import { type BusinessKey, MediaIdSchema, MediaSchema, TickerSettingsSchema } from '../../../contract';

import { venueDate } from '../time';

import type { Builder } from './builder';
import { ORGANISER } from './people';
import type { BusinessRecord } from './schema';

/**
 * The FLEXON home (D-31): the four businesses of `reference/docs/ecosystem.jpg`, in its order, with its lines.
 * PLAY's line drops the image's "App" (L-15) and names live scores. PLAY is active; BUILDS, EVENTS and VENUES
 * take enquiries (L-01). Each has its picture (the night stills of `docs/design/directions/home-v3/photos`, D-33, copied
 * into `assets/images/home`) as a seed photo of the organiser.
 */
const BUSINESSES: { key: BusinessKey; title: string; line: string; status: BusinessRecord['status']; bytes: number }[] = [
  { key: 'play', title: 'FLEXON PLAY', line: 'Tournaments, player profiles, registrations, live scores and rankings.', status: 'active', bytes: 105_184 },
  { key: 'builds', title: 'FLEXON BUILDS', line: 'Sports court construction, design, flooring, lighting and infrastructure.', status: 'enquire', bytes: 168_018 },
  { key: 'events', title: 'FLEXON EVENTS', line: 'Tournament planning, leagues, competitions and sports events.', status: 'enquire', bytes: 143_216 },
  { key: 'venues', title: 'FLEXON VENUES', line: 'Venue listings, court discovery, bookings and venue partnerships.', status: 'enquire', bytes: 122_376 },
];

/** The seed picture of a business is the photo with this id; its URL comes from `site-photos` (the file where it is served). */
const PREFIX = 'media-home-';
export const sitePhotoId = (key: BusinessKey): string => `${PREFIX}${key}`;
/** The business whose seed picture this media id is, or null. */
export function siteKeyOfPhoto(mediaId: string): BusinessKey | null {
  const key = mediaId.startsWith(PREFIX) ? mediaId.slice(PREFIX.length) : '';
  return BUSINESSES.some((b) => b.key === key) ? (key as BusinessKey) : null;
}

export function seedSite(b: Builder): void {
  const { clock, seed } = b;
  const at = clock.at(-30, '10:00');
  for (const { bytes, ...business } of BUSINESSES) {
    const id = MediaIdSchema.parse(sitePhotoId(business.key));
    seed.media.push(MediaSchema.parse({ id, purpose: 'site_photo', ownerId: business.key, mime: 'image/webp', bytes, width: 1024, height: 768, createdBy: ORGANISER.userId, createdAt: at }));
    seed.site.push({ ...business, photoId: id, actionLabel: null, updatedAt: at });
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-10-18" → "18 Oct". */
const dayMonth = (date: string) => `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1] ?? ''}`;

/**
 * The home's sliding text (D-35): every automatic fact on, in the order the home had them (D-33), then one message of
 * the organiser's, from the seed's own facts: the day Diwali Doubles Bash 2026's entries close (its form's `closesAt`,
 * 18 days after the matchday), linked to its page.
 */
export function seedSiteTicker(b: Builder): void {
  const { seed } = b;
  const diwali = seed.tournaments.find((t) => t.id === 'diwali');
  const closes = seed.forms.find((f) => f.tournamentId === 'diwali')?.form.controls.closesAt;
  const facts = (['live_courts', 'matches_today', 'upcoming', 'entries_open'] as const).map((fact) => ({ kind: 'fact' as const, fact, enabled: true }));
  const message =
    diwali && closes
      ? [{ kind: 'message' as const, id: 'seed-diwali-entries', text: `${diwali.name}: entries close ${dayMonth(venueDate(closes, diwali.venue.timeZone))}`, link: { type: 'tournament' as const, tournamentId: diwali.id }, enabled: true, startsAt: null, endsAt: null }]
      : [];
  seed.siteTicker = TickerSettingsSchema.parse({ items: [...facts, ...message], updatedAt: null });
}
