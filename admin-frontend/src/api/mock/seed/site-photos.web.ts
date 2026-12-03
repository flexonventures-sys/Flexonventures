/**
 * The FLEXON home's four seed pictures on the web (D-31): files the web app ships (`assets/images/home`), so the
 * mock's store keeps only their rows, never their bytes. A read turns the file into the URL Metro serves it at.
 * Nothing runs until the first read, so rendering pages for the static export never resolves one.
 */
import { Asset } from 'expo-asset';

import type { BusinessKey } from '../../../contract';

import { siteKeyOfPhoto } from './site';

// Metro turns each require of an image into an asset id.
const FILES: Record<BusinessKey, number> = {
  play: require('../../../../assets/images/home/play.webp') as number,
  builds: require('../../../../assets/images/home/builds.webp') as number,
  events: require('../../../../assets/images/home/events.webp') as number,
  venues: require('../../../../assets/images/home/venues.webp') as number,
};

/** The URL of a seed picture by its media id, absolute against the page; null for any other photo. */
export function sitePhotoUrl(mediaId: string): string | null {
  const key = siteKeyOfPhoto(mediaId);
  if (!key) return null;
  const uri = Asset.fromModule(FILES[key]).uri;
  return new URL(uri, typeof location === 'undefined' ? 'https://flexon.invalid/' : location.href).href;
}
