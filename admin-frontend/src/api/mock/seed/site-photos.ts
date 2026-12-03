/**
 * The URL of a FLEXON home seed picture (D-31) where there is no asset server: unit tests, Node, native. The web
 * build reads `site-photos.web.ts`, which resolves the file Metro serves. The store keeps only the pictures'
 * rows, never their bytes.
 */
import { siteKeyOfPhoto } from './site';

/** The URL of a seed picture by its media id, absolute; null for any other photo. */
export function sitePhotoUrl(mediaId: string): string | null {
  const key = siteKeyOfPhoto(mediaId);
  if (!key) return null;
  const base = typeof location === 'undefined' ? 'https://flexon.invalid/' : location.href;
  return new URL(`/assets/images/home/${key}.webp`, base).href;
}
