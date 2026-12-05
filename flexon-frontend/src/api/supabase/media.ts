import { NotImplemented } from './not-implemented';

/**
 * Photos (D-25): Supabase Storage for the bytes, the `media` table for what they are. One row per photo:
 * `media(id, purpose, owner_id, bucket, path, mime, bytes, width, height, created_by, created_at)`. Every bucket
 * is created with `allowed_mime_types = {image/jpeg, image/png, image/webp}` and `file_size_limit = 8 MB`, so
 * Storage itself refuses what the contract refuses (415 is `unsupported_type`, 413 is `too_large`); the Edge
 * Function also checks the file's first bytes against its type.
 *
 * Buckets, paths and row-level security on `storage.objects` (the same rules on `media` rows):
 * - `tournament-media`, path `tournaments/{tournamentId or draft clientId}/{mediaId}.{ext}` (covers and
 *   gallery). Insert and delete: `is_organiser()`. Select: anyone when the tournament's `published_at` is set,
 *   organisers always. `create_tournament` re-points the draft's rows to the new tournament id.
 * - `squad-photos`, path `teams/{teamId}/{mediaId}.{ext}`. Insert and delete: `owns_team(teamId)` with the
 *   team's access on, or `is_organiser()`. Select: anyone (squad photos show on public team pages).
 * - `entry-photos` (private), path `players/{playerId}/{mediaId}.{ext}`. Insert, select and delete: the
 *   player (`my_player_id() = playerId`) or `is_organiser()`. Read through signed URLs only.
 * - `profile-photos`, path `players/{playerId}/{mediaId}.{ext}`. Insert and delete: the player
 *   (`my_player_id() = playerId`) or `is_organiser()`. Select: anyone (profiles are public).
 * - `site-media`, path `site/{business key}/{mediaId}.{ext}` (FLEXON home pictures, D-31). Insert and delete:
 *   `is_organiser()`. Select: anyone (the home is public).
 * URLs: public object URLs for the tournament, squad, profile and site buckets (behind the select policy), signed URLs for entry photos.
 */
export const media = {
  /**
   * Edge Function `media-upload` (multipart: the file and the input): checks type, size (8 MB on the request and
   * the bucket) and magic bytes (never SVG), decodes and re-encodes the image so no EXIF or GPS survives
   * (SEC-13), stores it under a generated name, serves it with the sniffed `Content-Type`, `nosniff` and
   * `Content-Disposition: inline`; entry photos stay in a private bucket behind signed URLs. Writes
   * the object to the purpose's bucket at the path above and inserts the `media` row in one step; answers the
   * row with its URL. Access: per purpose as above (organiser for tournaments, the player for own entry
   * and profile photos, the owner for own team). Realtime: none (the photo is used by passing its id on).
   */
  upload: () => {
    throw new NotImplemented('media.upload');
  },
  /**
   * RPC `remove_media(id)`: deletes the `media` row, clears `tournaments.cover_photo_id`, the row in
   * `tournament_photos` and `players.photo_media_id` that point at it, then removes the Storage object. Access:
   * as `upload` for the same purpose and owner. Realtime: `tournament:{tournamentId}` (`updated`) when a
   * tournament photo goes.
   */
  remove: () => {
    throw new NotImplemented('media.remove');
  },
  /**
   * Table: `media` where `owner_id` (and `purpose`) match, newest first, with URLs made from `bucket` and
   * `path`. Access: RLS select as the bucket's select policy above. Realtime: none.
   */
  list: () => {
    throw new NotImplemented('media.list');
  },
};
