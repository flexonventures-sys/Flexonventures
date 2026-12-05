/**
 * Resizes a photo on the device before `media.upload` (D-25). Web: the browser decodes the file, a canvas
 * draws the crop at the purpose's longest edge (2048 px for the gallery, 1600 px for covers) and encodes it as
 * WebP, or JPEG where the browser cannot write WebP. Native builds get `resize.native.ts`.
 *
 * Use:
 *   const resized = await resizeImage(file, 'tournament_cover', { crop });
 *   if (resized.ok) upload.mutate({ purpose: 'tournament_cover', ownerId, ...resized.data });
 */
import { MEDIA_MAX_BYTES, type MediaMime, type MediaPurpose, type Result, err, ok } from '../../contract';

import { type CropRect, LONGEST_EDGE, QUALITY, type ResizedImage, checkFile, clampCrop, fitWithin } from './fit';

export { COVER_ASPECT, LONGEST_EDGE, centredCrop, checkFile, fitWithin } from './fit';
export type { CropRect, ResizedImage } from './fit';

/** What the browser does: decode a file, and draw part of it at a size into an encoded file. Tests pass fakes. */
export interface ImageTools {
  decode(file: Blob): Promise<{ width: number; height: number; source: CanvasImageSource }>;
  encode(source: CanvasImageSource, crop: CropRect, size: { width: number; height: number }, mime: MediaMime): Promise<Blob | null>;
}

const browserTools: ImageTools = {
  decode: async (file) => {
    // Applies the camera's EXIF orientation, as browsers do by default.
    const bitmap = await createImageBitmap(file);
    return { width: bitmap.width, height: bitmap.height, source: bitmap };
  },
  encode: (source, crop, size, mime) => {
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');
    if (!context) return Promise.resolve(null);
    // A transparent PNG becomes a photo on white, not on black, when it is written as JPEG.
    context.fillStyle = 'white';
    context.fillRect(0, 0, size.width, size.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, size.width, size.height);
    return new Promise((resolve) => canvas.toBlob(resolve, mime, QUALITY));
  },
};

/**
 * The photo ready for `media.upload`: cropped (a cover's 16:9 crop, from `centredCrop` or the organiser's),
 * fitted to the purpose's longest edge and encoded. A file that is not JPEG, PNG or WebP is
 * `unsupported_type`, as is one the browser cannot read; over 8 MB is `too_large`. Never throws.
 */
export async function resizeImage(file: Blob, purpose: MediaPurpose, options: { crop?: CropRect; tools?: ImageTools } = {}): Promise<Result<ResizedImage>> {
  const refused = checkFile(file.type, file.size);
  if (refused === 'unsupported_type') return err('unsupported_type', 'A photo must be JPEG, PNG or WebP', 'file');
  if (refused === 'too_large') return err('too_large', 'A photo can be at most 8 MB', 'file', { maxBytes: MEDIA_MAX_BYTES });
  const tools = options.tools ?? browserTools;
  try {
    const image = await tools.decode(file);
    const crop = clampCrop(image.width, image.height, options.crop);
    const size = fitWithin(crop.width, crop.height, LONGEST_EDGE[purpose]);
    // A browser that cannot write WebP answers PNG or nothing: JPEG then.
    let encoded = await tools.encode(image.source, crop, size, 'image/webp');
    if (encoded?.type !== 'image/webp') encoded = await tools.encode(image.source, crop, size, 'image/jpeg');
    if (encoded?.type !== 'image/jpeg' && encoded?.type !== 'image/webp') return err('unsupported_type', 'This browser could not write the photo', 'file');
    if (encoded.size > MEDIA_MAX_BYTES) return err('too_large', 'A photo can be at most 8 MB', 'file', { maxBytes: MEDIA_MAX_BYTES });
    return ok({ file: encoded, mime: encoded.type, bytes: encoded.size, ...size });
  } catch {
    return err('unsupported_type', 'This file could not be read as a photo', 'file');
  }
}
