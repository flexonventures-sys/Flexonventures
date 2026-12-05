import { z } from 'zod';

import { InstantSchema } from './common';
import { MediaIdSchema, UserIdSchema } from './ids';

/**
 * Photos (D-25). An image is resized on the device (`src/api/media/resize.ts`), then uploaded with
 * `media.upload` for one purpose and one owner, and referred to by its id from then on:
 * - `tournament_cover`, `tournament_gallery`: owner is the tournament, or the wizard draft's `clientId` before
 *   publishing (the photos move to the tournament when it is created). Organiser only.
 * - `entry_photo`: owner is the player who enters (the entry does not exist yet); the id goes in the entry
 *   form's `answers.photo`. The player themselves, or an organiser.
 * - `squad_photo`: owner is the league team; the id goes in `photoId` of a squad player. The team's owner, or an organiser.
 * - `profile_photo`: owner is the player; the id goes in `players.updateMe`'s `photoId` (PLAY-045). The player
 *   themselves, or an organiser (through `players.update`). Public once set, as the profile is.
 * - `site_photo`: owner is a business of the FLEXON home (`play`, `builds`, `events`, `venues`); the id goes in
 *   `site.updateBusiness`'s `photoId` (D-31). Organiser only. Public: the home shows it.
 */
export const MediaPurposeSchema = z.enum(['tournament_cover', 'tournament_gallery', 'entry_photo', 'squad_photo', 'profile_photo', 'site_photo']);
export type MediaPurpose = z.infer<typeof MediaPurposeSchema>;

export const MediaMimeSchema = z.enum(['image/jpeg', 'image/png', 'image/webp']);
export type MediaMime = z.infer<typeof MediaMimeSchema>;

/** The largest file `media.upload` takes, in bytes (8 MB). Bigger is `too_large`. */
export const MEDIA_MAX_BYTES = 8 * 1024 * 1024;
/** A tournament shows one cover and at most this many gallery photos. */
export const GALLERY_MAX = 12;

/** A photo as every read returns it. `url` is ready for an image element: `https:` from the backend, a `blob:` or `data:` URL from the mock. */
export const MediaRefSchema = z.object({
  id: MediaIdSchema,
  url: z.url(),
  width: z.number().int().min(1).max(10_000),
  height: z.number().int().min(1).max(10_000),
  mime: MediaMimeSchema,
  bytes: z.number().int().min(1).max(MEDIA_MAX_BYTES),
  createdAt: InstantSchema,
});
export type MediaRef = z.infer<typeof MediaRefSchema>;

/** A stored photo: the read shape without the URL (made on reading), with what it is for, whose it is and who sent it. */
export const MediaSchema = MediaRefSchema.omit({ url: true }).extend({
  purpose: MediaPurposeSchema,
  ownerId: z.string().min(1).max(80),
  createdBy: UserIdSchema,
});
export type Media = z.infer<typeof MediaSchema>;

/** An image as a base64 data URL: `data:image/webp;base64,...`. */
export const DataUrlSchema = z.string().regex(/^data:[\w.+-]+\/[\w.+-]+;base64,/, 'A base64 data URL');
/** A binary file: a `Blob` (a `File` is one). */
export const BlobSchema = z.custom<Blob>((value) => typeof Blob !== 'undefined' && value instanceof Blob, 'A file').describe('Blob');
export const MediaFileSchema = z.union([BlobSchema, DataUrlSchema]);

/**
 * One photo, as `resizeImage` gives it: the file, its type, its size in bytes and its pixel size. The type
 * and size are checked against the bytes themselves; JPEG, PNG and WebP up to 8 MB.
 */
export const UploadMediaInputSchema = z.object({
  purpose: MediaPurposeSchema,
  ownerId: z.string().min(1).max(80),
  file: MediaFileSchema,
  /** Checked by `media.upload`, not here: anything but JPEG, PNG or WebP is `unsupported_type`. */
  mime: z.string().min(1).max(100),
  /** Checked by `media.upload`: over 8 MB is `too_large`. */
  bytes: z.number().int().min(1),
  width: MediaRefSchema.shape.width,
  height: MediaRefSchema.shape.height,
});
export type UploadMediaInput = z.infer<typeof UploadMediaInputSchema>;

export const MediaRefInputSchema = z.object({ mediaId: MediaIdSchema });
export const MediaFilterSchema = z.object({ ownerId: z.string().min(1).max(80), purpose: MediaPurposeSchema.optional() });
