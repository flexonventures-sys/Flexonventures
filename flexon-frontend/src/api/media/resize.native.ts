/**
 * Native builds: a stub until the native app is built. It will use `expo-image-manipulator` (not a dependency
 * yet, D-C21): `manipulateAsync(uri, [{ crop }, { resize: { width or height: LONGEST_EDGE[purpose] } }],
 * { compress: QUALITY, format: SaveFormat.WEBP })`, then read the result's size and send the file to
 * `media.upload`. Until then it answers `not_implemented`, typed, and never throws.
 */
import { type MediaPurpose, type Result, err } from '../../contract';

import type { CropRect, ResizedImage } from './fit';

export { COVER_ASPECT, LONGEST_EDGE, centredCrop, checkFile, fitWithin } from './fit';
export type { CropRect, ResizedImage } from './fit';

export async function resizeImage(_file: Blob, _purpose: MediaPurpose, _options: { crop?: CropRect } = {}): Promise<Result<ResizedImage>> {
  return err('not_implemented', 'Resizing photos is not built for native yet', undefined, { method: 'resizeImage' });
}
