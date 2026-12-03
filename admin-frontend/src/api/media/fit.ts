/**
 * The sizing rules of a photo before upload (D-25), shared by the web resizer (`resize.ts`) and the native
 * stub (`resize.native.ts`). Pure: no canvas, no file.
 */
import { MEDIA_MAX_BYTES, type MediaMime, MediaMimeSchema, type MediaPurpose } from '../../contract';

/** The longest edge a photo is sent at, by purpose (D-C21). */
export const LONGEST_EDGE: Record<MediaPurpose, number> = {
  tournament_cover: 1600,
  tournament_gallery: 2048,
  entry_photo: 1024,
  squad_photo: 1024,
  profile_photo: 1024,
  site_photo: 1600,
};
/** Encoder quality for WebP and JPEG. */
export const QUALITY = 0.85;
/** The shape of a cover: tiles, the tournament header and share cards (D-25). */
export const COVER_ASPECT = 16 / 9;

/** A part of an image in its own pixels. */
export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What `resizeImage` answers: exactly what `media.upload` takes besides purpose and owner. */
export interface ResizedImage {
  file: Blob;
  mime: MediaMime;
  bytes: number;
  width: number;
  height: number;
}

/** The pixel size that fits `edge` on its longest side, never larger than the image. */
export function fitWithin(width: number, height: number, edge: number): { width: number; height: number } {
  const scale = Math.min(1, edge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** The largest centred part of the image with this aspect ratio: the cover crop before the organiser moves it. */
export function centredCrop(width: number, height: number, aspect = COVER_ASPECT): CropRect {
  const cropWidth = Math.min(width, Math.round(height * aspect));
  const cropHeight = Math.min(height, Math.round(cropWidth / aspect));
  return { x: Math.round((width - cropWidth) / 2), y: Math.round((height - cropHeight) / 2), width: cropWidth, height: cropHeight };
}

/** A crop kept inside the image; the whole image when there is none. */
export function clampCrop(width: number, height: number, crop?: CropRect): CropRect {
  if (!crop) return { x: 0, y: 0, width, height };
  const x = Math.min(Math.max(0, Math.round(crop.x)), width - 1);
  const y = Math.min(Math.max(0, Math.round(crop.y)), height - 1);
  return { x, y, width: Math.max(1, Math.min(width - x, Math.round(crop.width))), height: Math.max(1, Math.min(height - y, Math.round(crop.height))) };
}

/** The checks `media.upload` makes, made on the device first so a refusal is immediate. */
export function checkFile(type: string, bytes: number): 'unsupported_type' | 'too_large' | null {
  if (!MediaMimeSchema.safeParse(type).success) return 'unsupported_type';
  return bytes > MEDIA_MAX_BYTES ? 'too_large' : null;
}
