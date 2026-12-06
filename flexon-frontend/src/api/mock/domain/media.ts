/**
 * Photos in the mock (D-25): who may add or remove one, what its bytes are, and the URL a view loads it from.
 * The bytes live in the store as data URLs (`db.mediaData`, one storage cell each: IndexedDB on the web), so
 * they are saved, sent to other tabs, kept in snapshots and cleared by a reset like every other row.
 */
import type { Media, MediaId, MediaMime, MediaPurpose, MediaRef, Tournament } from '../../../contract';
import { type Ctx, fail, isOrganiser, need, playerOf, requireTeamAccess, teamOf } from '../ctx';
import type { Db } from '../db';
import { sitePhotoUrl } from '../seed/site-photos';

/** How a squad or profile photo is kept in `player.photoUrl` inside the mock: read methods turn it into the photo's URL. */
const STORED = 'media:';
export const storedPhoto = (id: MediaId): string => `${STORED}${id}`;

// ---------- URLs ----------

const urls = new Map<string, { data: string; url: string }>();
/** A `blob:` URL for the bytes on the web, made once a tab; the data URL itself where there are no object URLs (tests, native). */
function urlOf(id: string, data: string): string {
  // Production keeps the bytes in file storage and the store holds their public URL; on the server an object URL
  // would only exist inside that process, so a stored URL or data URL goes out as it is.
  if (!data.startsWith('data:') || globalThis.__FX_HASH_PIN__) return data;
  const known = urls.get(id);
  if (known?.data === data) return known.url;
  if (known?.url.startsWith('blob:')) URL.revokeObjectURL(known.url);
  let url = data;
  try {
    const [head = '', body = ''] = data.split(',', 2);
    const binary = atob(body);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    url = URL.createObjectURL(new Blob([bytes], { type: head.slice(5, head.indexOf(';')) }));
  } catch {
    // No object URLs here (React Native's test setup, an old browser): an image element reads the data URL as well.
  }
  // shortcut: an object URL lives until the tab closes, even after its photo is removed or the store is reset; revoke on removal if a long demo ever shows the memory.
  urls.set(id, { data, url });
  return url;
}

export function mediaRef(db: Db, media: Media): MediaRef | null {
  const data = db.mediaData[media.id];
  // The FLEXON home's seed pictures are files the web app ships: the store has their rows, not their bytes.
  const url = data ? urlOf(media.id, data) : sitePhotoUrl(media.id);
  return url ? { id: media.id, url, width: media.width, height: media.height, mime: media.mime, bytes: media.bytes, createdAt: media.createdAt } : null;
}
export const mediaRefById = (db: Db, id: string | null): MediaRef | null => {
  const media = db.media.find((m) => m.id === id);
  return media ? mediaRef(db, media) : null;
};
/** A player's photo as read methods give it: an uploaded squad photo's URL, or the stored URL as it is. */
export const photoUrlOf = (db: Db, stored: string | null): string | null =>
  stored?.startsWith(STORED) ? (mediaRefById(db, stored.slice(STORED.length))?.url ?? null) : stored;

// ---------- the bytes ----------

const MAGIC: [MediaMime, (b: number[]) => boolean][] = [
  ['image/jpeg', (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['image/png', (b) => [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((x, i) => b[i] === x)],
  ['image/webp', (b) => String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP'],
];

/** The type a data URL says, the type its first bytes are, and how many bytes it holds. */
export function readDataUrl(data: string): { declared: string; sniffed: MediaMime | null; bytes: number } {
  const comma = data.indexOf(',');
  const body = data.slice(comma + 1);
  let head: number[] = [];
  try {
    head = [...atob(body.slice(0, 16))].map((c) => c.charCodeAt(0));
  } catch {
    // Not base64: no type matches.
  }
  const padding = body.endsWith('==') ? 2 : body.endsWith('=') ? 1 : 0;
  return {
    declared: data.slice(5, data.indexOf(';')),
    sniffed: MAGIC.find(([, is]) => is(head))?.[0] ?? null,
    bytes: Math.floor((body.length * 3) / 4) - padding,
  };
}

/**
 * SEC-13: a JPEG data URL without its APP1 (EXIF, XMP: camera, time, GPS) and APP13 (IPTC) segments, as the
 * backend's re-encode leaves it. The device's canvas resize already writes none; this covers a client that skips it.
 * Anything that is not a well-formed JPEG comes back as it is.
 */
export function stripJpegMetadata(data: string): string {
  const comma = data.indexOf(',');
  let bytes: string;
  try {
    bytes = atob(data.slice(comma + 1));
  } catch {
    return data;
  }
  if (bytes.charCodeAt(0) !== 0xff || bytes.charCodeAt(1) !== 0xd8) return data;
  let out = bytes.slice(0, 2);
  let i = 2;
  while (i + 4 <= bytes.length && bytes.charCodeAt(i) === 0xff) {
    const marker = bytes.charCodeAt(i + 1);
    // Start of scan: the image data runs to the end.
    if (marker === 0xda) return `${data.slice(0, comma + 1)}${btoa(out + bytes.slice(i))}`;
    const end = i + 2 + ((bytes.charCodeAt(i + 2) << 8) | bytes.charCodeAt(i + 3));
    if (marker !== 0xe1 && marker !== 0xed) out += bytes.slice(i, end);
    i = end;
  }
  return data;
}

// ---------- who may ----------

export const isTournamentPhoto = (purpose: MediaPurpose): boolean => purpose === 'tournament_cover' || purpose === 'tournament_gallery';

/** Who may add or remove a photo, as row-level security on the buckets will (D-25). */
export function requirePhotoOwner(ctx: Ctx, purpose: MediaPurpose, ownerId: string): void {
  const { session } = ctx;
  if (purpose === 'squad_photo') return requireTeamAccess(ctx, teamOf(ctx.db, ownerId));
  if (isOrganiser(ctx)) {
    if (purpose === 'entry_photo' || purpose === 'profile_photo') playerOf(ctx.db, ownerId);
    if (purpose === 'site_photo') need(ctx.db.site.find((b) => b.key === ownerId), `business ${ownerId}`);
    return;
  }
  if (isTournamentPhoto(purpose)) fail('forbidden', 'Only an organiser adds tournament photos');
  if (purpose === 'site_photo') fail('forbidden', 'Only an organiser changes the FLEXON home');
  if (session?.role !== 'player' || session.playerId !== ownerId) fail('forbidden', 'A player adds only their own photo');
}

/** Who may see a photo in `media.list`: tournament photos once published, squad, profile and FLEXON home photos always, entry photos their player. */
export function maySeePhoto(ctx: Ctx, media: Media): boolean {
  if (isOrganiser(ctx) || media.purpose === 'squad_photo' || media.purpose === 'profile_photo' || media.purpose === 'site_photo') return true;
  if (media.purpose === 'entry_photo') return ctx.session?.role === 'player' && ctx.session.playerId === media.ownerId;
  return ctx.db.tournaments.some((t) => t.id === media.ownerId && t.publishedAt !== null);
}

// ---------- tournaments ----------

/**
 * Sets a tournament's cover and gallery from ids; each must be a photo of this tournament for its purpose.
 * Left out (undefined) keeps what is there. `field` is the input path the ids came in at ("patch.").
 */
export function setTournamentPhotos(ctx: Ctx, tournament: Tournament, photos: { coverPhotoId?: MediaId | null | undefined; galleryIds?: MediaId[] | undefined }, field: string): void {
  const check = (id: MediaId, purpose: MediaPurpose, at: string) => {
    const media = need(ctx.db.media.find((m) => m.id === id), `photo ${id}`);
    if (media.purpose !== purpose || media.ownerId !== tournament.id) fail('validation', `That photo is not a ${purpose.replace('tournament_', '')} photo of this tournament`, at);
  };
  const { coverPhotoId, galleryIds } = photos;
  if (coverPhotoId !== undefined) {
    if (coverPhotoId !== null) check(coverPhotoId, 'tournament_cover', `${field}coverPhotoId`);
    tournament.coverPhotoId = coverPhotoId;
  }
  if (galleryIds !== undefined) {
    if (new Set(galleryIds).size !== galleryIds.length) fail('validation', 'A photo is in the gallery twice', `${field}galleryIds`);
    galleryIds.forEach((id, i) => check(id, 'tournament_gallery', `${field}galleryIds.${i}`));
    tournament.galleryIds = [...galleryIds];
  }
}

/** A profile photo of this player, as `player.photoUrl` keeps it (PLAY-045). */
export function profilePhoto(ctx: Ctx, playerId: string, id: MediaId): string {
  const media = need(ctx.db.media.find((m) => m.id === id), `photo ${id}`);
  if (media.purpose !== 'profile_photo' || media.ownerId !== playerId) fail('validation', 'That photo is not a profile photo of this player', 'photoId');
  return storedPhoto(id);
}

/** A squad photo of this team, as `player.photoUrl` keeps it. */
export function squadPhoto(ctx: Ctx, teamId: string, id: MediaId): string {
  const media = need(ctx.db.media.find((m) => m.id === id), `photo ${id}`);
  if (media.purpose !== 'squad_photo' || media.ownerId !== teamId) fail('validation', 'That photo is not a squad photo of this team', 'photoId');
  return storedPhoto(id);
}
