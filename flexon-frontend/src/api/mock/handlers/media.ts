/** Photos (D-25): upload, remove and list. The rules for who may are in `domain/media.ts`. */
import { MEDIA_MAX_BYTES, MediaMimeSchema, MediaSchema, channels } from '../../../contract';
import { emit, fail, need, nextId, page, userOf } from '../ctx';
import { maySeePhoto, mediaRef, readDataUrl, requirePhotoOwner, storedPhoto, stripJpegMetadata } from '../domain/media';

import type { Handlers } from './types';

const tooLarge = (field: string): never => fail('too_large', 'A photo can be at most 8 MB', field, { maxBytes: MEDIA_MAX_BYTES });

/** A photo sent as a Blob, read into a data URL before the call (handlers are synchronous). Anything else passes as it is. */
export async function readUpload(input: unknown): Promise<unknown> {
  const file = (input as { file?: unknown } | null)?.file;
  if (typeof Blob === 'undefined' || !(file instanceof Blob) || file.size > MEDIA_MAX_BYTES) return input;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    const mime = (input as { mime?: unknown }).mime;
    return { ...(input as object), file: `data:${file.type || (typeof mime === 'string' ? mime : 'application/octet-stream')};base64,${btoa(binary)}` };
  } catch {
    // A file that cannot be read stays a Blob, and the handler refuses it.
    return input;
  }
}

export const media: Handlers<'media'> = {
  upload: (input, ctx) => {
    const { db } = ctx;
    requirePhotoOwner(ctx, input.purpose, input.ownerId);
    const mime = MediaMimeSchema.safeParse(input.mime);
    if (!mime.success) fail('unsupported_type', 'A photo must be JPEG, PNG or WebP', 'mime');
    if (input.bytes > MEDIA_MAX_BYTES) tooLarge('bytes');
    if (typeof input.file !== 'string') return input.file.size > MEDIA_MAX_BYTES ? tooLarge('file') : fail('validation', 'The file could not be read', 'file');
    const file = readDataUrl(input.file);
    if (file.declared !== mime.data || file.sniffed !== mime.data) fail('unsupported_type', 'The file is not the type it says', 'file');
    if (file.bytes > MEDIA_MAX_BYTES) tooLarge('file');
    if (file.bytes !== input.bytes) fail('validation', 'The size does not match the file', 'bytes');
    // SEC-13: what is kept has no camera metadata, whatever the client sent.
    const kept = mime.data === 'image/jpeg' ? stripJpegMetadata(input.file) : input.file;
    const record = MediaSchema.parse({
      id: nextId(db, 'media'),
      purpose: input.purpose,
      ownerId: input.ownerId,
      mime: mime.data,
      bytes: readDataUrl(kept).bytes,
      width: input.width,
      height: input.height,
      createdBy: userOf(ctx).id,
      createdAt: ctx.at,
    });
    db.media.unshift(record);
    db.mediaData[record.id] = kept;
    return need(mediaRef(db, record), `photo ${record.id}`);
  },

  remove: (input, ctx) => {
    const { db } = ctx;
    const record = need(db.media.find((m) => m.id === input.mediaId), `photo ${input.mediaId}`);
    requirePhotoOwner(ctx, record.purpose, record.ownerId);
    db.media = db.media.filter((m) => m.id !== record.id);
    delete db.mediaData[record.id];
    for (const tournament of db.tournaments) {
      if (tournament.coverPhotoId !== record.id && !tournament.galleryIds.includes(record.id)) continue;
      tournament.coverPhotoId = tournament.coverPhotoId === record.id ? null : tournament.coverPhotoId;
      tournament.galleryIds = tournament.galleryIds.filter((id) => id !== record.id);
      tournament.updatedAt = ctx.at;
      emit(ctx, channels.tournament(tournament.id), { type: 'updated', tournamentId: tournament.id });
    }
    for (const player of db.players) if (player.photoUrl === storedPhoto(record.id)) player.photoUrl = null;
    for (const business of db.site) {
      if (business.photoId !== record.id) continue;
      business.photoId = null;
      business.updatedAt = ctx.at;
      emit(ctx, channels.siteHome, { type: 'home' });
    }
    return { done: true };
  },

  list: (input, ctx) => {
    const { db } = ctx;
    const found = db.media.filter((m) => m.ownerId === input.ownerId && (input.purpose === undefined || m.purpose === input.purpose) && maySeePhoto(ctx, m));
    const { items, ...rest } = page(found, input);
    return { items: items.flatMap((m) => mediaRef(db, m) ?? []), ...rest };
  },
};
